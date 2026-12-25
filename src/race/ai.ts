import { racingLine } from './line.ts';
import { PLAIN, fastFor, type Fast } from './lines.ts';
import { PAR_LEVEL, paceAt } from './pace.ts';
import { styleOf } from '../core/style.ts';
import type { Approach, DriverProfile, RideHeight } from '../core/types.ts';
import { handlingAt, HANDLING } from '../core/stats.ts';
import { RIDE } from '../core/build.ts';
import { type CarState, type Commands, type RaceState, SWITCH_DELAY, SWITCH_RATE, noise, relation, wrapAngle } from './sim.ts';
import { halfAt, sampleAt } from './track.ts';
import { lostParts } from './damage.ts';
import { pitApproach, pitOnRoad, pitPilot } from './pit.ts';

/**
 * How this driver carries out an instruction. Their skill level (pace.ts) sets how close they get to the car's limit, in the manner found
 * by the lap search (lines.ts); their habits (style.ts) shape where they spend it; consistency is how much it wavers corner to corner.
 */
export function driverPlan(d: DriverProfile, _a: Approach, level = PAR_LEVEL, F: Fast = PLAIN) {
  const p = paceAt(level), st = styleOf(d), loose = 1 - d.consistency;
  return {
    corner: 0.9 * F.corner * p.corner * (0.97 + 0.043 * d.pace), brake: 0.68 * F.brake * p.brake * (1 + 0.08 * st.late), line: p.line * (0.9 + 0.1 * d.racecraft),
    // late brakers are ragged with it
    moods: (0.02 + 0.13 * loose) * (1 - 0.5 * level) * (1 + 0.5 * Math.max(0, st.late)),
    wobble: loose * 0.09 * (1 - 0.7 * level),
    // how early the driver notices the rear getting loose (share of the limit)
    caution: F.caution * (0.92 + 0.1 * d.racecraft),
    // taste in corners: tips the speed toward fast bends or slow ones without changing the middle
    taste: F.kexp - 0.05 * st.sweep,
  };
}

/**
 * The controller's numbers for this driver: a beginner drives every car at every height the same plain way, and grows into the particular
 * technique that the lap search found for each (lines.ts) as their level rises. The line's shape itself is the circuit's.
 */
const mixed = new WeakMap<Fast, Map<number, Fast>>();
function paramsFor(trackId: string, ride: RideHeight, level: number): Fast {
  const best = fastFor(trackId, ride); let by = mixed.get(best); if (!by) mixed.set(best, (by = new Map()));
  const hit = by.get(level); if (hit) return hit;
  const out: Fast = { ...best }, v = clamp(level, 0, 1);
  for (const k of ['corner', 'brake', 'coast', 'caution', 'over', 'kp', 'kf', 'look', 'lead', 'band', 'kexp'] as const) out[k] = PLAIN[k] + (best[k] - PLAIN[k]) * v;
  if (best.seg) out.seg = best.seg.map((x) => 1 + (x - 1) * v * v); // corner-by-corner knowledge is the last thing a driver learns
  by.set(level, out); return out;
}

/** How much of a car's steering limit a driver counts on (the racing line's curve is only an estimate of the path actually driven).
 *  A car that turns less well than average needs a bigger margin in hand. */
const allowance = (turn: number) => (turn >= 1.1 ? 1.25 : Math.max(0.75, Math.min(1.1, 0.85 + (turn - 0.97) * 1.4)));
/** A floaty car drifts wide before the grip catches it, so its driver leaves more margin in the corners. */
export const margin = (hw: { hold: number }) => 1 - 0.25 * (1 - Math.min(1, hw.hold / 6.3));
const RIDES: RideHeight[] = ['low', 'medium', 'high'];
// What each ride costs on broken ground (share of speed kept over a 120 m section) and over a ramp (seconds lost), measured by
// running every height over both in the simulation (test/calibrate.ts), not guessed.
const ROUGH_KEEP: Record<RideHeight, number> = { low: 0.905, medium: 0.973, high: 0.995 }, JUMP_COST: Record<RideHeight, number> = { low: 0.4, medium: 0.4, high: 0.33 };
const PLAN_STEP = 10, PLAN_LEN = 800, TAIL = 300;
/** A change must save at least this long over keeping the current height, and a height is held for at least this long. */
const MIN_GAIN = 0.25, MIN_DWELL = 3;

/**
 * Estimated time to cover the road ahead if the car keeps its current height for `lead` metres (the switch delay), then runs `first`
 * until `x` metres from now and `then` afterwards. The emitters then take real time to travel, so the car's character blends from
 * one height to the other exactly as in the simulation; each height has its own corner speeds, braking distances, acceleration and
 * top speed. A long straight rewards the high ride, a braking zone or tight section the low or middle one, and a change that
 * arrives late or leaves too soon simply costs the time it was in the wrong state.
 */
function planTime(r: RaceState, c: CarState, speed: number, now: RideHeight, lead: number, first: RideHeight, x: number, then: RideHeight, plan: ReturnType<typeof driverPlan>) {
  const t = r.track, n = Math.floor(PLAN_LEN / PLAN_STEP), vref = Math.max(speed, 30), cmd = (i: number): RideHeight => (i * PLAN_STEP < lead ? now : i * PLAN_STEP < x ? first : then);
  // emitter height at each step: travels toward the commanded height at the real rate
  const hs: ReturnType<typeof handlingAt>[] = [], hr: RideHeight[] = []; let y = c.target;
  for (let i = 0; i <= n; i++) { const want = RIDE[cmd(i)], dt = PLAN_STEP / vref; y += Math.max(-SWITCH_RATE * dt, Math.min(SWITCH_RATE * dt, want - y)); hs.push(handlingAt(y)); hr.push(y < (RIDE.low + RIDE.medium) / 2 ? 'low' : y < (RIDE.medium + RIDE.high) / 2 ? 'medium' : 'high'); }
  const cap: number[] = [];
  let cost = 0;
  for (let i = 0; i <= n; i++) {
    const hw = hs[i], s = c.s + i * PLAN_STEP, k = Math.abs(sampleAt(t, s).k);
    let v = c.eff.topSpeed * hw.top;
    if (k > 0.002) v = Math.min(v, Math.sqrt((c.eff.grip * hw.grip * plan.corner * Math.min(1.1, c.eff.turn) * Math.min(1, hw.under) * margin({ ...hw, hold: hw.hold * c.eff.hold }) ** 2) / k));
    for (const z of t.rough) if ((s - z.s + t.length) % t.length < z.length) v *= ROUGH_KEEP[hr[i]];
    cap.push(v);
  }
  for (const j of t.jumps) { const d = (j.s - c.s + t.length) % t.length; if (d < PLAN_LEN) cost += JUMP_COST[hr[Math.floor(d / PLAN_STEP)]]; }
  // braking: never arrive at a corner faster than it can be shed
  for (let i = n - 1; i >= 0; i--) cap[i] = Math.min(cap[i], Math.sqrt(cap[i + 1] ** 2 + 2 * c.eff.brake * hs[i].brake * plan.brake * PLAN_STEP * 0.85));
  let v = Math.min(speed, cap[0]);
  for (let i = 0; i < n; i++) {
    const hw = hs[i], room = Math.max(0.05, 1 - (v / (c.eff.topSpeed * hw.top)) ** 3), a = c.eff.thrust * hw.accel * room;
    const nv = Math.min(cap[i + 1], Math.sqrt(v * v + 2 * a * PLAN_STEP));
    cost += PLAN_STEP / Math.max(3, (v + nv) / 2); v = nv;
  }
  // speed at the end of the window is worth something: it carries into the road beyond, so charge for the time the next stretch will take at it
  return cost + TAIL / Math.max(3, v);
}

/**
 * Which ride height the driver wants right now. Rather than a rule per feature, the driver weighs plans for the road ahead
 * (stay as they are, or change at some point on the way) and picks the quickest, so the choice follows current speed,
 * how hard the car can still accelerate, the straights and corners coming, how much braking the next corner needs, and the rough
 * ground and jumps. Changing costs a little (the delay and the handling in between), which stops the driver flicking back and forth.
 */
function wantedRide(r: RaceState, c: CarState, speed: number, profile: DriverProfile, plan: ReturnType<typeof driverPlan>, sinceChange: number): RideHeight {
  if (!c.adjustable) return c.ride; // every other team committed to its height before the race
  if (profile.racecraft < 0.35) return 'medium';
  if (c.airborne) return c.pending;
  const now = c.pending, lead = speed * SWITCH_DELAY + 4;
  let best = now, bestCost = Infinity, keepCost = Infinity;
  for (const first of RIDES) {
    for (const then of RIDES) {
      for (const x of first === then ? [0] : [lead + 20, 90, 150, 220, 300, 400, 550, 700].filter((x) => x < PLAN_LEN - 40)) {
        const cost = planTime(r, c, speed, now, lead, first, x, then, plan);
        // the command to give right now: the first height, unless the change to the second is already due
        const cmd = first === then || x <= lead + PLAN_STEP ? then : first;
        if (cmd === now) keepCost = Math.min(keepCost, cost);
        if (cost < bestCost - 1e-6) { bestCost = cost; best = cmd; }
      }
    }
  }
  // changing is only worth it when it clearly pays for itself, and not straight after the last change
  return best !== now && (keepCost - bestCost < MIN_GAIN || sinceChange < MIN_DWELL) ? now : best;
}

/**
 * How willing `me` is to dive on `target` (above 0.5 = goes for it). This is where approach, personality, how they feel about the
 * target and the race situation come together. Nobody wants to wipe themselves out, so a tight squeeze or a loose car counts against it.
 */
export function challengeScore(r: RaceState, me: CarState, target: CarState, approach: Approach, squeeze: number) {
  const p = r.profiles[me.id], q = r.profiles[target.id];
  if (!p || !q) return 0;
  const rel = relation(r, me.id, target.id), base = { aggressive: 0.62, balanced: 0.36, defensive: 0.06 }[approach], outlook = styleOf(p).outlook;
  const ownTeam = me.team === target.team ? (outlook === 'teamman' ? -1.5 : -0.45) : 0;
  // what they are racing for: the hunter goes for it (all the more at the end), the showman any time, the earner only when there is nothing yet to protect, the survivor hardly ever
  const after = outlook === 'hunter' ? 0.07 + (me.lap >= r.laps ? 0.1 : 0) : outlook === 'showman' ? 0.13 : outlook === 'earner' ? (place(r, me) > 10 ? 0.05 : -0.15) : outlook === 'survivor' ? -0.2 : 0;
  const confidence = (p.pace - q.pace) * 0.45 + (me.stats.mass < target.stats.mass ? 0.04 : -0.02) + (me.stats.shield > target.stats.shield ? 0.05 : 0);
  const grudge = (0.5 - rel.regard) * 0.34 + (0.5 - rel.respect) * 0.34 + (rel.fight ?? 0) * 0.12;
  const lateLap = me.lap >= r.laps ? 0.08 : 0;
  // a car already hurt, or a hit that would break things, is a reason not to go for it
  const hurtCar = damaged(me) ? 0.25 : 0, closing = Math.hypot(me.vx, me.vz) - Math.hypot(target.vx, target.vz), tooFast = closing > safeClosing(p, approach, me) + (rel.fight ?? 0) * 4 ? 0.3 : 0;
  const selfPreservation = hurtCar + tooFast + squeeze * 0.3 + (me.slide > 0.25 ? 0.3 : 0) + (p.persona.discipline - 0.5) * 0.3;
  return base + (approach === 'defensive' ? Math.min(0, after) : after) + (p.persona.aggression - 0.5) * 0.5 + grudge + confidence + ownTeam + lateLap - selfPreservation;
}

/** Where this car is running (1 = leading). */
const place = (r: RaceState, c: CarState) => 1 + r.cars.reduce((n, o) => n + (o !== c && o.progress > c.progress ? 1 : 0), 0);
const damaged = (c: CarState) => c.dmg.ctl < 0.95 || c.dmg.em.some((h) => h < 0.8) || Object.values(c.dmg.aero).some((h) => h < 0.8);
/** How fast (m/s) this driver is prepared to be closing on the car in front when they could touch it. Hits start to break things a little above 17 m/s:
 *  careful drivers keep well under it, a hot-head will go right up to it (and, misjudging, past it), and nobody with a hurt car pushes their luck. */
export function safeClosing(p: DriverProfile, a: Approach, c: CarState) {
  return { aggressive: 14, balanced: 10, defensive: 7 }[a] + (p.persona.aggression - 0.5) * 8 - (damaged(c) ? 4 : 0);
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export function createAi(profile: DriverProfile) {
  let lastRide: RideHeight | '' = '', planned: RideHeight = 'medium', planAt = -9, lastChange = -9, stuck = 0, backing = 0, diving = '', diveUntil = 0, guard = 0, strayed = false;
  // stretches of the lap this driver has run wide on: they take them more carefully from then on (metres along the lap / 60 -> how much of the usual corner speed)
  const wary = new Map<number, number>();
  const salt = [...profile.id].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const drive = function drive(r: RaceState, c: CarState, a: Approach, dt: number, pre: { lat: number; vmax: number; w: number } | null): Commands {
    const t = r.track, speed = Math.hypot(c.vx, c.vz), at = sampleAt(t, c.s);
    const F = paramsFor(t.id, c.adjustable ? planned : c.ride, c.level), L = racingLine(t, F.width, F.short, F.delta), plan = driverPlan(profile, a, c.level, F), pace = paceAt(c.level), st = styleOf(profile);
    // closers come on as the race goes, fast starters fade
    const spent = clamp(c.progress / Math.max(1, r.laps * t.length), 0, 1), form = 1 + st.finisher * 0.04 * (spent - 0.5);
    // the plan only needs re-weighing a few times a second
    if (r.time - planAt >= 0.1 || r.time < planAt) { planAt = r.time; planned = wantedRide(r, c, speed, profile, plan, r.time - lastChange); }
    const ride = c.adjustable ? planned : c.ride;
    if (ride !== lastRide) { lastRide = ride; lastChange = r.time; }
    const h = handlingAt(c.target), hw = HANDLING[ride];

    const out = c.outside > 0.3 || Math.abs(c.lat) > t.core + 5; // far enough over, or long enough, to be a real mistake
    if (out && !strayed && !pre && !c.spinning && c.shake < 0.1 && r.countdown <= 0) {
      for (let back = 0; back <= 4; back++) { const key = Math.floor((((c.s - back * 60) % t.length) + t.length) % t.length / 60); wary.set(key, Math.max(0.7, (wary.get(key) ?? 1) * 0.9)); }
    }
    strayed = out;

    // steering: aim at a point ahead, drifting toward the inside of the coming bend. A heavier, floatier car needs a longer look.
    const wheel = 1 / (h.steer * c.eff.steer * ((0.75 + 0.35 * c.assist.response) / 0.995)) + 1 / h.yaw, // how long this car takes to answer the wheel (a car with little self-straightening turns in sooner)
     lag = wheel * (1 - 0.5 * Math.max(0, 1.2 - c.eff.stability)),
      look = 10 * F.look + speed * (0.2 + lag) * F.look, aim = sampleAt(t, c.s + look), bend = sampleAt(t, c.s + look + 22 + speed * lag).k;
    const edge = Math.min(halfAt(t, c.s) - 3.2, t.core - 1.6), clampLat = (v: number) => Math.max(-edge, Math.min(edge, v));
    // off the grid a driver stays in their lane (so a two-wide grid launches two-wide); once away they take the racing line, as much of it as they are good enough to find
    const settle = clamp((r.time - 4) / 6, 0, 1), toBend = clamp((Math.abs(bend) * 55 - 0.12) * 1.8, 0, 1), toLine = Math.max(settle, toBend);
    const wide = Math.min(halfAt(t, c.s + look) - 2.2, F.width + 0.5, t.core - 0.3);
    let offset = clampLat(c.lat) * (1 - toLine) + clamp(L.off(c.s + look) * plan.line, -wide, wide) * toLine;
    if (pre) offset += (pre.lat - offset) * pre.w * (1 - toBend); // heading for the pits: get over to the pit side of the track, still watching for other cars below

    // other cars: stay out of their way, or go for them, depending on the approach and how this driver feels about them
    let target: CarState | null = null, targetGap = 99, targetSide = 0, rear: CarState | null = null, rearSide = 0, rearGap = 99, alongside = 0, beside: CarState | null = null;
    for (const o of r.cars) {
      if (o === c || (o.finished && !c.finished)) continue;
      const dx = o.x - c.x, dz = o.z - c.z, ahead = dx * at.tx + dz * at.tz, side = dx * at.tz - dz * at.tx;
      if (Math.abs(ahead) < 5 && Math.abs(side) < 4.2) { alongside = Math.sign(side) || 1; beside = o; }
      if (ahead > 0 && ahead < 42 && Math.abs(side) < 5 && ahead - 4.4 < targetGap) { targetGap = ahead - 4.4; target = o; targetSide = side; }
      if (ahead < -2 && ahead > -16 && Math.abs(side) < 4 && -ahead < rearGap) { rearGap = -ahead; rear = o; rearSide = side; }
    }
    // how sharp the road ahead is for this driver: the racing line where they are on it, the plain centreline (and a bit worse) when pushed off it
    const astray = clamp((Math.abs(c.lat - L.off(c.s) * plan.line) - 1.5) / 8, 0, 1);
    const bendAt = (s: number) => { const mid = sampleAt(t, s).k, on = mid + (L.k(s) - mid) * plan.line; return on + ((Math.abs(mid) > Math.abs(on) ? mid : on * 1.1) - on) * astray; };
    // a car filling the mirrors: some drivers raise their game, others tighten up
    const rearClose = !!rear && rearGap < 12, composure = rearClose && r.time > 10 ? 1 + st.nerve * 0.035 : 1;
    let diveNow = false, followGap = 0;
    const live = r.countdown <= 0;
    if (target && live) {
      const wallRoom = halfAt(t, c.s) - Math.abs(c.lat) - 1.5, squeeze = Math.max(0, 1 - Math.max(0, wallRoom) / 6);
      // how it is between these two: someone with a score to settle goes for it sooner, from further back and for longer; a friend picks their moments
      const rel = relation(r, c.id, target.id), fight = rel.fight ?? 0, giving = Math.max(0, (rel.room ?? 1) - 1), keen = Math.min(0.95, (st.outlook === 'showman' ? 0.8 : 0.55) * (1 + fight * 0.8)) * Math.max(0.06, 1 - giving * 2.4);
      if (diving === target.id && r.time < diveUntil) diveNow = true;
      else if (r.time > 18 && targetGap < 20 + fight * 12 && speed > Math.hypot(target.vx, target.vz) - 3 && challengeScore(r, c, target, a, squeeze) > 0.5 && noise(r.seed + salt, Math.floor(r.time * 2)) < keen) {
        diveNow = true; diving = target.id; diveUntil = r.time + 2.2 + fight * 1.5;
        r.events.push({ time: r.time, kind: 'dive', cars: [c.id, target.id], detail: a });
      }
      if (diveNow) { // take the inside of the next corner, straight at the gap, and accept the contact
        const inside = Math.abs(bend) > 0.004 ? Math.sign(bend) : -Math.sign(targetSide || 1);
        offset = inside * edge;
      } else {
        // give way: swing to the side with more room, earlier and wider for a careful driver
        const early = a === 'defensive' ? 34 : a === 'balanced' ? 26 : 18, push = Math.max(0, Math.min(1, 1 - targetGap / early)) * clamp((r.time - 3) / 5, 0, 1); // off the line, a grid-mate ahead is not an obstacle to swerve around: launch in your lane
        const dir = Math.abs(targetSide) > 0.6 ? -Math.sign(targetSide) : (c.lat > 0 ? -1 : 1), yields = push * (1 - fight * 0.6); // nobody moves far for someone they are furious with
        offset = clampLat(offset * (1 - yields * 0.7) + dir * 4.4 * yields * (a === 'defensive' ? 1.25 : 1));
        followGap = (1 + st.room * 0.3) * (5 + Math.max(0, speed - Math.hypot(target.vx, target.vz)) * (a === 'defensive' ? 1.5 : 0.9)) * (Math.abs(targetSide) < 3 ? 1 : 0.2) * (r.time < 18 ? 1.5 : 1) * (rel.room ?? 1);
      }
    }
    // keep a car's width of air to anything alongside; a careful driver leaves more, an aggressive one only just enough (and none when diving)
    if (alongside && live && !diveNow) offset = clampLat(offset - alongside * (a === 'defensive' ? 2.6 : a === 'balanced' ? 1.8 : 1.0) * (beside ? relation(r, c.id, beside.id).room ?? 1 : 1));
    // cover the line against a car closing from behind (balanced does so only if the driver has an edge)
    // a team player waves a team-mate through, and a survivor gets out of a faster car's way
    const letBy = !!rear && (st.outlook === 'survivor' || (st.outlook === 'teamman' && rear.team === c.team)) && Math.hypot(rear.vx, rear.vz) > speed - 1;
    if (letBy && live && !diveNow && rearGap < 12) offset = clampLat(offset - (rearSide || 1) * 3);
    if (rear && !letBy && !diveNow && live && r.time > 6 && ((relation(r, c.id, rear.id).fight ?? 0) > 0.35 || st.block > 0.72 || (st.block > 0.22 && (a === 'aggressive' || (a === 'balanced' && profile.persona.aggression > 0.55)))) && Math.hypot(rear.vx, rear.vz) > speed - 1 && rearGap < 11) {
      offset = clampLat(offset * 0.3 + rearSide * 0.9);
    }
    if (guard) offset = clampLat(-guard * 3.5);
    // nearing the edge and still drifting out: aim back inside
    const drift = Math.abs(c.lat) + Math.max(0, (c.vx * at.tz - c.vz * at.tx) * (Math.sign(c.lat) || 1)) * 0.55 - t.core;
    if (drift > 0 && !pre) offset -= Math.sign(c.lat) * Math.min(7, drift * 1.6);
    const want = Math.atan2(aim.x + aim.tz * offset - c.x, aim.z - aim.tx * offset - c.z);
    const err = wrapAngle(want - c.heading);
    // feed-forward: start turning early enough that a slow-responding car still arrives on the line
    const cap = Math.min(2.1, (c.eff.grip * h.grip * 1.2) / Math.max(speed, 8)) * c.eff.turn * h.under * Math.min(1, 0.35 + speed / 18);
    const feed = (speed * bendAt(c.s + speed * lag)) / Math.max(0.2, cap);
    const steer = Math.max(-1, Math.min(1, feed * F.kf + err * (1.4 + 0.6 * h.yaw / 11) * F.kp - c.yawRate * (0.12 + 0.2 * (1 - Math.min(1, h.yaw / 11))) + Math.sin(r.time * 2.3 + profile.pace * 9) * plan.wobble * (rearClose && st.nerve < 0 ? 1 - st.nerve : 1)));

    // recovery: facing the wrong way or wedged
    const facing = Math.abs(wrapAngle(Math.atan2(at.tx, at.tz) - c.heading));
    stuck = r.countdown <= 0 && speed < 2.5 && !c.spinning ? stuck + dt : 0;
    if (stuck > 1.2 || (facing > 2.1 && speed < 8 && !c.spinning)) backing = 1.1;
    if (backing > 0) { backing -= dt; stuck = 0; return { steer: -Math.sign(err || 1), throttle: -1, ride }; }

    // braking points from the curvature ahead. Each corner is taken a touch differently, more so by a less consistent driver.
    let limit = c.eff.topSpeed * h.top;
    const respond = clamp(0.4 + 0.6 * Math.min(h.yaw, hw.yaw) / 7.8, 0.55, 1); // a sluggish car needs more room to turn in, so the driver brakes earlier
    const corners = F.seg, here = (s: number) => (corners ? corners[Math.floor(((((s % t.length) + t.length) % t.length) / t.length) * corners.length)] : 1);
    const see = Math.max(200, (speed * speed) / (c.eff.brake * 0.9)); // a fast car has to look further down the road to stop in time
    for (let d = 0; d <= see; d += 6) {
      const s = c.s + d, k = Math.abs(bendAt(s));
      if (k < 0.002) continue;
      const care = wary.size ? wary.get(Math.floor((((s % t.length) + t.length) % t.length) / 60)) ?? 1 : 1;
      const corner = Math.floor(s / 45), mood = (1 + (noise(r.seed + salt, corner + c.lap * 131) - 0.5) * plan.moods) * (diveNow ? 1.04 : 1);
      const v2 = (c.eff.grip * Math.min(hw.grip, h.grip) * plan.corner * here(s) * form * composure * (k / 0.01) ** plan.taste * mood * Math.min(1.1, c.eff.turn) * care * Math.min(1, hw.under) * margin({ ...hw, hold: hw.hold * c.eff.hold }) ** 2) / k;
      // however brave, no faster than this car's steering can actually hold the bend
      const turnable = (c.eff.grip * Math.min(hw.grip, h.grip) * 1.2 * c.eff.turn * Math.min(1, hw.under) * allowance(c.eff.turn - Math.max(0, 0.8 - c.assist.precision)) * care) / k;
      limit = Math.min(limit, Math.sqrt(Math.min(v2, turnable) + 2 * c.eff.brake * hw.brake * plan.brake * respond * Math.max(0, d - speed * 0.15 * F.lead)));
    }
    if (pre) limit = Math.min(limit, pre.vmax);
    // an earner sitting in clear air late on brings it home rather than push
    const bank = st.outlook === 'earner' && c.lap >= r.laps && place(r, c) <= 10 && !rear && !target ? 0.95 : 1;
    let throttle = speed < limit * bank - 0.5 ? pace.power : speed > limit + F.band ? -1 : F.coast * pace.power;
    if (followGap > 0 && target && targetGap < followGap) { // hold a gap: match the car ahead, never stopping dead
      const vT = Math.hypot(target.vx, target.vz), des = Math.max(3, Math.min(vT + (targetGap - followGap * 0.6) * 0.9, diveNow ? 99 : vT + Math.sqrt(2 * 0.55 * c.eff.brake * Math.max(0, targetGap - 1.5)))); // never closer than the car can stop in
      throttle = Math.min(throttle, speed > des + 1 ? (speed > 5 ? -0.7 : 0) : speed < des - 1 ? 0.7 : 0.25);
    }
    // closing fast on something in the way (a slow, spun or stopped car above all): brake in time, so that any touch is below what this driver will risk. Dive or not.
    if (target && live && Math.abs(targetSide) < 2.4 && targetGap < 40) {
      const closing = (c.vx - target.vx) * at.tx + (c.vz - target.vz) * at.tz, most = Math.sqrt(safeClosing(profile, a, c) ** 2 + 2 * 0.55 * c.eff.brake * Math.max(0, targetGap));
      if (closing > most) throttle = Math.min(throttle, speed > 5 ? -1 : 0);
    }
    // wall guard: heading for a barrier faster than the car can turn away from it? Brake and aim back toward the middle.
    {
      const side = Math.sign(c.lat) || 1, vOut = (c.vx * at.tz - c.vz * at.tx) * side, room = halfAt(t, c.s) - 1.5 - Math.abs(c.lat);
      const crowded = c.shake > 0.15 || c.slide > 0.25 || r.cars.some((o) => o !== c && Math.abs(o.x - c.x) < 30 && Math.abs(o.z - c.z) < 30); // alone, a car only needs to avoid the very worst
      if (vOut > 3.5 && room / vOut < (0.3 + speed * 0.004) * (crowded ? 1 : 0.6) && !c.spinning) {
        throttle = Math.min(throttle, speed > 20 ? -0.8 : 0); guard = side;
      } else if (vOut < 0.5 || Math.abs(c.lat) < halfAt(t, c.s) - 4) guard = 0;
    }
    // track limits: running out toward the edge of the racing surface, a driver gives up some speed to stay inside it (the less disciplined leave it later)
    {
      const side = Math.sign(c.lat) || 1, vOut = (c.vx * at.tz - c.vz * at.tx) * side, over = Math.abs(c.lat) + Math.max(0, vOut) * 0.55 - (t.core + 0.2 + (1 - profile.persona.discipline) * 0.8);
      if (over > 0 && vOut > -0.5 && !c.spinning && !pre) throttle = Math.min(throttle, over > 2.5 && speed > 25 ? -0.7 : over > 1 ? 0.1 : 0.45);
    }
    // feel the rear: ease off when the steering load is close to what the rear can hold, and while it is already sliding
    const load = Math.abs(steer) * Math.min(1, Math.max(0, (speed - 9) / 17)) * (0.8 + 0.6 * Math.max(0, throttle));
    if (throttle > 0 && (load > h.limit * plan.caution || c.slide > 0.3)) throttle = Math.min(throttle, F.over);
    return { steer, throttle, ride };
  };
  // a rival always comes into the pits (when it can) as soon as it has lost a part: it gets over to the pit side, brakes to the limiter, drives the lane to its own box, and leaves by the exit road.
  // It does not stop on the last lap (unless it is already in the lane).
  return (r: RaceState, c: CarState, a: Approach, dt: number): Commands => {
    const want = lostParts(c.dmg) > 0 && !r.flying && (c.lap < r.laps || pitOnRoad(r.track, c.s, c.lat)), pilot = pitPilot(r, c, true);
    if (pilot) return { steer: pilot.steer, throttle: pilot.throttle, ride: c.pending, pit: want };
    const cmd = drive(r, c, a, dt, pitApproach(r, c)); cmd.pit = want; return cmd;
  };
}
