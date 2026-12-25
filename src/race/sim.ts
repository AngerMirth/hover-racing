import { PAR_LEVEL } from './pace.ts';
import { engineRisk } from '../core/parts.ts';
// Deterministic race simulation. No graphics, no career access: RaceEntry in, RaceReport out.
import type { ContactSnap, DriverProfile, RaceEntry, RaceEvent, RaceReport, RideHeight, DriverAssistSpec } from '../core/types.ts';
import { GRAVITY, carStats, handlingAt, type CarStats } from '../core/stats.ts';
import { RIDE } from '../core/build.ts';
import type { CarBuild } from '../core/types.ts';
import { FADED, engineSide, type Damage, type Hit, aeroTough, damagedStats, grind, newDamage, repairPlan, rollHit } from './damage.ts';
import { PIT, type PitState, lateralRange, pitNear, pitOnRoad, pitService, zoneD } from './pit.ts';
import { type Track, groundHeight, halfAt, project, roughness, surfaceHeight, elevAt, sampleAt } from './track.ts';

export const STEP = 1 / 60;
export const MIN_CLEARANCE = 0.36;
const HALF_CAR = 1.5;
/** A ride height change must be left selected this long before the emitters start moving: a decision, not a reflex. */
export const SWITCH_DELAY = 0.5;
export const SWITCH_RATE = 0.95; // metres of ride height per second once moving
const CUSHION_FREE = 0.1, CUSHION_DRAG = 110; // share of travel that costs nothing, and the speed lost beyond it (m/s²)
/** Rear slide levels: where it can be felt, and where the control system starts bleeding speed to save it. */
export const SLIDE_FELT = 0.3, SLIDE_CATCH = 0.8;
/** 0 until the slide reaches SLIDE_CATCH, then 1 at a full slide: speed is only lost in this last stretch. */
const slideBleed = (slide: number) => clamp((slide - SLIDE_CATCH) / (1 - SLIDE_CATCH), 0, 1);

/** The only way to control a car, whether it comes from keys, touch or an AI driver. */
export interface Commands { steer: number; throttle: number; ride: RideHeight; /** want a pit stop (a rival asks whenever it has lost a part; the player when they press the button) */ pit?: boolean }
export interface CarState {
  id: string; team: string; stats: CarStats; assist: DriverAssistSpec;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; heading: number; yawRate: number;
  steer: number; throttle: number; ride: RideHeight; target: number; ground: number; index: number; s: number; lat: number;
  pending: RideHeight; arm: number;       // requested height, and time left before it engages
  launch: number;                         // seconds after the lights go out before this driver reacts (the player is human: 0)
  tether?: number;                        // testing only (the rival-only run): extra performance, so that a rival left behind catches back up
  boost: number;                          // race controller assistance now applied (0..ASSIST.cap): a share of extra performance for a car far behind the field
  hit: number; latPrev: number; level: number; tainted: boolean; bestClean: number; // seconds since contact; last |lat|; driver skill level 0..1 (pace.ts); this lap was assisted/penalised/not human; best untainted lap
  outside: number; strikes: number; malus: number; penalty: number; // track limits: seconds beyond the line, infringements so far, seconds of malus left, and the malus now applied (0..1)
  eff: CarStats;                          // the car's stats with that assistance applied: what the physics and the drivers actually use
  adjustable: boolean;                    // can this car change ride height during the race? (only the player's team can)
  power: number;                          // engine output after spool-up, -1..1
  slide: number; slideDir: number;        // how far the rear has stepped out (0..1) and which way
  spin: number;                           // seconds of lost control left
  compression: number;                    // how much of the cushion is currently used up (0..1)
  shake: number;                          // composure lost to contact (0..1.2): momentum persists, the nose wobbles, control is dulled
  airborne: boolean; spinning: boolean; wrongWay: number; impactCooldown: number;
  progress: number; lap: number; lapStart: number; lapTimes: number[]; finished: boolean;
  /** engine trouble rolled before the start (only with skimped maintenance): which unit, how bad, and the distance at which it happens */
  faults?: { i: 0 | 1; to: number; at: number }[];
  build: CarBuild; dmg: Damage;           // the car as built, and what is hurt on it (see race/damage.ts); `stats` is always the damaged car
  pull: number;                           // yaw bias toward the weak side from lopsided emitter damage
  crew?: number; wantPit: boolean; pit: PitState | null; pits: number; repairCost: number; bay: number; road: boolean; // pit stops: asked for, being serviced, how many, what the repairs cost, which box, on the pit road (limiter on)
}
/** recompute a car's stats from its damage */
export function applyDamage(c: CarState) { const d = damagedStats(c.build, c.dmg); c.stats = d.stats; c.pull = d.pull; }
export interface RaceState {
  track: Track; laps: number; flying: boolean; seed: number; time: number; countdown: number; cars: CarState[]; events: RaceEvent[];
  finishOrder: string[]; touch: Map<string, number>; profiles: Record<string, DriverProfile>; relations: Map<string, { regard: number; respect: number; room?: number; fight?: number }>; watch?: [string, string]; watched: number;
  /** a staged race (the opening): nothing breaks, and there is no race control (no catch-up aid, no track limits) */
  exhibition?: boolean;
}
/** How `from` feels about `to`. Neutral when nothing is known. */
export const relation = (r: RaceState, from: string, to: string) => r.relations.get(`${from}>${to}`) ?? { regard: 0.5, respect: 0.5 };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** Repeatable random value 0..1 from a race seed and any counter. */
export function noise(seed: number, n: number) {
  let x = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0; x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
/** Grip is never perfectly even: it varies around the lap and shifts from lap to lap. */
export function surfaceGrip(r: RaceState, s: number, lap: number) {
  return 1 + 0.04 * Math.sin(s * 0.047 + noise(r.seed, 1) * 6.28) * Math.sin(s * 0.013 + noise(r.seed, 2) * 6.28 + lap * 1.7);
}
/** Put a stationary car straight onto a ride height (used on the grid). */
export function setRide(c: CarState, ride: RideHeight) { c.ride = c.pending = ride; c.arm = 0; c.target = RIDE[ride]; c.y = c.ground + RIDE[ride]; }

/** A qualifying lap is a flying lap: the car starts this far (m) before the line and the lap is timed from the line. */
export const QUALI_RUNUP = 220;
export function createRace(entry: RaceEntry, track: Track): RaceState {
  // one box per car, a team's cars side by side
  const boxOf = new Map<number, number>(); let nb = 0; for (const tm of new Set(entry.cars.map((c) => c.teamId))) entry.cars.forEach((c, i) => { if (c.teamId === tm) boxOf.set(i, nb++ % PIT.boxes); });
  const cars = entry.cars.map((c, i): CarState => {
    const s = entry.format.kind === 'qualifying' ? track.length - QUALI_RUNUP : (track.length - 8 - (i >> 1) * 12 - (i % 2) * 5) % track.length, p = track.samples[Math.floor(s / track.step)], lat = entry.cars.length > 1 ? (i % 2 ? -4 : 4) : 0;
    const x = p.x + p.tz * lat, z = p.z - p.tx * lat, at = project(track, x, z);
    return { id: c.driverId, team: c.teamId, stats: carStats(c.build), assist: { response: 0.7, precision: 0.8, stability: 0.5 }, // set from the car's kit below
      x, z, y: elevAt(track, at.s) + RIDE.medium, vx: 0, vy: 0, vz: 0, heading: Math.atan2(p.tx, p.tz), yawRate: 0, steer: 0, throttle: 0, ride: 'medium', target: RIDE.medium, ground: elevAt(track, at.s), index: at.index, s: at.s, lat: at.lat,
      pending: 'medium', arm: 0, boost: 0, hit: 99, latPrev: 0, level: c.level ?? PAR_LEVEL, tainted: false, bestClean: Infinity, outside: 0, strikes: 0, malus: 0, penalty: 0, eff: null as unknown as CarStats, adjustable: !!c.adjustableRide, launch: c.launchDelay ?? 0, power: 0, slide: 0, slideDir: 0, spin: 0, compression: 0, shake: 0, airborne: false, spinning: false, wrongWay: 0, impactCooldown: 0, progress: at.s - track.length, lap: 0, lapStart: 0, lapTimes: [], finished: false, build: c.build, crew: c.crew, dmg: newDamage(c.build), pull: 0, wantPit: false, pit: null, pits: 0, repairCost: 0, bay: boxOf.get(i) ?? 0, road: false };
  });
  cars.forEach((c, i) => { c.eff = c.stats; c.assist = { response: c.stats.response, precision: c.stats.precision, stability: c.stats.steady }; setRide(c, entry.cars[i].ride ?? 'medium'); });
  if (entry.format.kind !== 'qualifying') cars.forEach((c, n) => {
    for (const i of [0, 1] as const) {
      const risk = engineRisk(c.build, i), u = noise(entry.seed, 4100 + n * 10 + i);
      if (u >= risk.fail + risk.fade) continue;
      (c.faults ??= []).push({ i, to: u < risk.fail ? 0 : FADED, at: (0.1 + 0.75 * noise(entry.seed, 4600 + n * 10 + i)) * entry.format.laps * track.length });
    }
  });
  const relations = new Map((entry.relations ?? []).map((x) => [`${x.from}>${x.to}`, { regard: x.regard, respect: x.respect, room: x.room, fight: x.fight }] as const));
  return { flying: entry.format.kind === 'qualifying', track, laps: entry.format.laps, seed: entry.seed, time: 0, countdown: 3.2 + 0.8 * noise(entry.seed, 91), cars, events: [], watch: entry.watch, watched: 0, finishOrder: [], touch: new Map(), profiles: Object.fromEntries(entry.drivers.map((d) => [d.id, d])), relations };
}

/**
 * Race control assistance (established sporting feature, handoff s7): the sport wants close racing and does not want objectively slow
 * cars in the way, so a car that drops out of the competitive part of the field is allowed extra performance, up to 125% of its baseline.
 * The help grows smoothly with how far the car is behind the leader (nothing inside the zone, the full cap at `full`), and the controller
 * eases it in and out rather than flicking it. It multiplies only what the car can still do (drive, top speed, grip, braking), so it
 * cannot mend damage or supply missing hardware; it is applied to the car's current (later: damaged) stats. Gaps are fractions of a lap.
 */
// Retuned 2026-12-08 after a playtest: the old zone (0.15 lap, about 9 s) / full (0.5 lap, about 30 s) let the back of a 20-car field fall 15-28 s behind. Now the help starts about 1.5 s
// behind the leader and reaches the full 125% about 6.5 s back, so the rear of the field settles roughly 6-9 s behind (measured, Kestrel, 3 laps), the front still separates a little.
export const ASSIST = { cap: 0.25, zone: 0.025, full: 0.11, rise: 0.2, fall: 0.2, grace: 12 };
function assist(r: RaceState, dt: number) {
  if (r.exhibition) return; // whoever stages the race sets each car's performance itself
  const lead = r.cars.reduce((m, c) => Math.max(m, c.progress), -Infinity), over = r.cars.some((c) => c.progress >= r.laps * r.track.length && c.finished);
  for (const c of r.cars) {
    const gap = (lead - c.progress) / r.track.length, u = Math.max(0, Math.min(1, (gap - ASSIST.zone) / (ASSIST.full - ASSIST.zone)));
    const want = over || c.finished || r.time < ASSIST.grace ? 0 : ASSIST.cap * u * u * (3 - 2 * u), before = c.boost;
    c.boost += Math.max(-ASSIST.fall * dt * ASSIST.cap / 0.25, Math.min(ASSIST.rise * dt * ASSIST.cap / 0.25, want - c.boost));
    if (c.boost < 1e-4) c.boost = 0;
    if (c.boost > 0 && before === 0) r.events.push({ time: r.time, kind: 'assist', cars: [c.id], detail: 'on' });
    if (c.boost === 0 && before > 0) r.events.push({ time: r.time, kind: 'assist', cars: [c.id], detail: 'off' });
    limits(r, c, dt);
    const b = Math.max(c.boost, c.tether ?? 0), m = 1 - LIMITS.cut * c.penalty, k = c.stats;
    c.eff = b === 0 && m === 1 ? k : { ...k, thrust: k.thrust * (1 + b) * m, topSpeed: k.topSpeed * (1 + 0.6 * b) * m, grip: k.grip * (1 + b) * m, brake: k.brake * (1 + b) * m };
  }
}
/**
 * Track limits: the painted line is the edge of the racing surface (`Track.core`); the paved runoff beyond it is for mistakes, not racing.
 * Instead of a time penalty, race control applies a controller malus, the mirror of the assistance: a warning, a final warning, and then
 * `LIMITS.secs` seconds of `LIMITS.cut` off the car's performance (drive, top speed, grip, braking). It hurts but does not end a race.
 * An excursion counts once, when the whole car has been beyond the line for `LIMITS.grace` seconds; a car that was forced out (spinning,
 * airborne, hit within the last `recover` seconds, so there is time to get back on and the sport rewards fighting; one already heading back toward the line is not counted either) is not penalised, nor is one already serving a malus.
 */
export const LIMITS = { cut: 0.1, secs: 5, grace: 0.6, warnings: 2, ease: 5, recover: 3.5 };
function limits(r: RaceState, c: CarState, dt: number) {
  const t = r.track, beyond = Math.abs(c.lat) - CAR_R > t.core && halfAt(t, c.s) > t.core + 1, returning = (Math.abs(c.lat) - c.latPrev) / dt < -1, forced = (c.lat < 0 && zoneD(t, c.s) >= 0) || c.spinning || c.airborne || c.shake > 0.3 || c.hit < LIMITS.recover || c.finished;
  c.latPrev = Math.abs(c.lat); c.hit += dt;
  if (beyond && !forced && !returning && c.malus <= 0) {
    const before = c.outside; c.outside += dt;
    if (before < LIMITS.grace && c.outside >= LIMITS.grace) {
      c.strikes++;
      if (c.strikes > LIMITS.warnings) { c.malus = LIMITS.secs; c.strikes = LIMITS.warnings; r.events.push({ time: r.time, kind: 'limit', cars: [c.id], detail: 'penalty' }); }
      else r.events.push({ time: r.time, kind: 'limit', cars: [c.id], detail: c.strikes === 1 ? 'warning' : 'final' });
    }
  } else if (!beyond || forced) c.outside = 0;
  if (c.boost > 0.005 || c.penalty > 0) c.tainted = true;
  if (c.malus > 0) c.malus = Math.max(0, c.malus - dt);
  c.penalty += Math.max(-LIMITS.ease * dt * 0.5, Math.min(LIMITS.ease * dt, (c.malus > 0 ? 1 : 0) - c.penalty));
  if (c.penalty < 1e-4) c.penalty = 0;
}
export function step(r: RaceState, commands: Commands[], dt = STEP) {
  if (r.countdown > 0) r.countdown = Math.max(0, r.countdown - dt); else { r.time += dt; assist(r, dt); }
  r.cars.forEach((c, i) => stepCar(r, c, commands[i], dt));
  for (const c of r.cars) if (c.faults?.length && !c.pit && !c.finished) for (let n = c.faults.length - 1; n >= 0; n--) {
    const f = c.faults[n]; if (c.progress < f.at) continue;
    c.faults.splice(n, 1); (c.dmg.eng ??= [1, 1])[f.i] = f.to; applyDamage(c);
    r.events.push({ time: r.time, kind: 'engine', cars: [c.id], detail: `${engineSide(c.build, f.i)} engine ${f.to > 0 ? 'losing power' : 'has failed'}` });
  }
  collide(r, dt);
  if (r.watch && r.countdown <= 0 && r.time > 15) { // time the two spend racing each other, for what they remember afterwards
    const a = r.cars.find((c) => c.id === r.watch![0]), b = r.cars.find((c) => c.id === r.watch![1]);
    if (a && b && !a.finished && !b.finished && !a.pit && !b.pit && Math.abs(a.progress - b.progress) < 12) r.watched += dt;
  }
}

// ---- contact between cars -------------------------------------------------------------
// Each car is three overlapping circles along its length, turning about its centre of gravity (a little ahead of the middle).
// Contact has two separate effects:
//  - destabilising: yaw and lost composure (the nose wobbles, grip and steering dull) while the car's *momentum* carries on.
//    A hit near the tail has the longest lever about the centre of gravity, so it rotates the car most: that is the PIT manoeuvre.
//  - displacing: the emitters absorb much of a sideways knock, so moving a car takes sustained pressure or a big speed difference.
// Both cars always take the equal and opposite push, so shoving costs the shover too.
const CAR_R = 1.05, OFFSETS = [1.55, 0, -1.55], INERTIA = 2.7, BOUNCE = 0.04, RUB = 0.3, ABSORB = 0.5, SHAKE_FROM_HIT = 0.1, SLIDE_FROM_YAW = 0.55;
/** Contact never scripts a spin. It turns the car (a real yaw impulse) and loosens the rear; what happens next is the normal handling:
 *  the nose is no longer where the car is going, the stability system pulls it back, and a driver who overcorrects, or a car left
 *  without grip, can still lose it. Contact alone can only take the rear to the edge of what the control system can catch. */
const CONTACT_SLIDE_CAP = 0.6, LOSS_KICK = 1.2;
/** How much a hit at lever arm `l` (m, + forward of the centre of gravity) upsets a car: the tail is the most sensitive, the nose deflects, the middle mostly just moves. */
const upset = (l: number) => 0.2 + 1.0 * Math.max(0, -l / 1.75) + 0.55 * Math.max(0, l / 1.35);
/** roll for damage from a hard hit and apply it; each break is reported as a 'damage' event */
function hurt(r: RaceState, c: CarState, hit: Hit) {
  if (r.exhibition || c.pit || c.finished) return; // qualifying included: a wall or a bad landing on the flying lap breaks things too
  let k = 0; const base = 7000 + r.events.length * 31 + r.cars.indexOf(c) * 7, what = rollHit(c.dmg, hit, c.stats.mass, () => noise(r.seed, base + k++), c.stats.tough, aeroTough(c.build));
  if (!what.length) return; applyDamage(c);
  for (const w of what) r.events.push({ time: r.time, kind: 'damage', cars: [c.id], detail: w });
}
function snapOf(r: RaceState, a: CarState, b: CarState, v: number[]): ContactSnap {
  const ta = sampleAt(r.track, a.s), tb = sampleAt(r.track, b.s), len = r.track.length, to = Math.sign(b.lat - a.lat) || 1;
  return { gap: ((((a.s - b.s + len / 2) % len) + len) % len) - len / 2, side: a.lat - b.lat, v: [Math.hypot(v[0], v[1]), Math.hypot(v[2], v[3])],
    toward: [(v[0] * ta.tz - v[1] * ta.tx) * to, -(v[2] * tb.tz - v[3] * tb.tx) * to], loose: [a.spin > 0 || a.slide > 0.45, b.spin > 0 || b.slide > 0.45] };
}
function collide(r: RaceState, dt: number) {
  for (const [k, v] of r.touch) { if (v - dt <= 0) r.touch.delete(k); else r.touch.set(k, v - dt); }
  const cs = r.cars, upsetShake = new Float64Array(cs.length), upsetYaw = new Float64Array(cs.length), grindLat = new Float64Array(cs.length), grindLev = new Float64Array(cs.length), grindOn = new Uint8Array(cs.length);
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const a = cs[i], b = cs[j];
    if (Math.abs(a.x - b.x) > 7 || Math.abs(a.z - b.z) > 7 || Math.abs(a.y - b.y) > 1.1) continue;
    const ma = a.stats.mass, mb = b.stats.mass, ia = ma * INERTIA, ib = mb * INERTIA;
    const fax = Math.sin(a.heading), faz = Math.cos(a.heading), fbx = Math.sin(b.heading), fbz = Math.cos(b.heading), before = [a.vx, a.vz, b.vx, b.vz];
    for (const oa of OFFSETS) for (const ob of OFFSETS) {
      let dx = b.x + fbx * ob - (a.x + fax * oa), dz = b.z + fbz * ob - (a.z + faz * oa); const d = Math.hypot(dx, dz);
      if (d >= CAR_R * 2) continue;
      if (d < 1e-4) { dx = Math.cos(a.heading); dz = -Math.sin(a.heading); } else { dx /= d; dz /= d; }
      const pen = CAR_R * 2 - d, wa = mb / (ma + mb);
      a.x -= dx * pen * wa * 0.5; a.z -= dz * pen * wa * 0.5; b.x += dx * pen * (1 - wa) * 0.5; b.z += dz * pen * (1 - wa) * 0.5;
      // lever arms are measured from each car's centre of gravity, not its middle
      const la = oa - a.stats.cg, lb = ob - b.stats.cg, rax = fax * la, raz = faz * la, rbx = fbx * lb, rbz = fbz * lb;
      const vax = a.vx + a.yawRate * raz, vaz = a.vz - a.yawRate * rax, vbx = b.vx + b.yawRate * rbz, vbz = b.vz - b.yawRate * rbx;
      const rvx = vbx - vax, rvz = vbz - vaz, vn = rvx * dx + rvz * dz;
      if (vn >= 0) continue;
      const ca = raz * dx - rax * dz, cb = rbz * dx - rbx * dz, jn = (-(1 + BOUNCE) * vn) / (1 / ma + 1 / mb + (ca * ca) / ia + (cb * cb) / ib);
      // the emitters hold a grounded car against a sideways knock, so only part of the push moves it
      // (a hit near the middle is absorbed least: it moves the car more directly)
      const la2 = 1 - ABSORB * (0.55 + 0.45 * Math.min(1, Math.abs(la) / 1.4)) * (1 - a.slide) * (a.airborne ? 0 : 1), lb2 = 1 - ABSORB * (0.55 + 0.45 * Math.min(1, Math.abs(lb) / 1.4)) * (1 - b.slide) * (b.airborne ? 0 : 1);
      a.vx -= (jn * dx * la2) / ma; a.vz -= (jn * dz * la2) / ma; b.vx += (jn * dx * lb2) / mb; b.vz += (jn * dz * lb2) / mb;
      const dya = (jn * ca) / ia, dyb = (jn * cb) / ib;
      a.yawRate -= dya; b.yawRate += dyb;
      // rubbing: sliding along each other drags speed away and trades some of it
      const tx = rvx - vn * dx, tz = rvz - vn * dz, tl = Math.hypot(tx, tz);
      if (tl > 0.01) { const f = Math.min(tl, RUB * jn) / tl, ux = tx * f, uz = tz * f; a.vx += (ux * mb) / (ma + mb); a.vz += (uz * mb) / (ma + mb); b.vx -= (ux * ma) / (ma + mb); b.vz -= (uz * ma) / (ma + mb); }
      // destabilise both. Several circles can overlap at once, so the effects are gathered here and applied once per car below.
      const power = -vn;
      for (const [idx, c, dy, lev] of [[i, a, -dya, la], [j, b, dyb, lb]] as const) {
        const sp = Math.min(1, Math.hypot(c.vx, c.vz) / 25);
        upsetShake[idx] += power * SHAKE_FROM_HIT * 0.15 * sp;
        // opposite twists from different contact points cancel (a square hit on the tail shoves a car forward rather than spinning it), so only the net turn counts
        const twist = dy * upset(lev) * sp * (1.15 - 0.25 * c.stats.shield);
        upsetYaw[idx] += twist;
      }
      // emitters are what touches when cars run side by side: sustained grinding wears the one on that side, slowly
      for (const [idx, c, nx, nz, ffx, ffz, lv] of [[i, a, dx, dz, fax, faz, la], [j, b, -dx, -dz, fbx, fbz, lb]] as const) { const lat = nx * ffz - nz * ffx; if (Math.abs(lat) > 0.6 && !c.airborne) { grindOn[idx] = 1; grindLat[idx] = lat; grindLev[idx] = lv; } }
      const key = `${i}-${j}`;
      if (power > 1.2 && !r.touch.has(key)) {
        r.touch.set(key, 0.4); r.events.push({ time: r.time, kind: 'contact', cars: [a.id, b.id], detail: power.toFixed(1), snap: snapOf(r, a, b, before), by: (vax + vbx) * dx + (vaz + vbz) * dz > 0 ? a.id : b.id }); // whoever was moving into the other
        for (const [c, nx, nz, ffx, ffz, lv] of [[a, dx, dz, fax, faz, la], [b, -dx, -dz, fbx, fbz, lb]] as const) hurt(r, c, { kind: 'car', power, fwd: nx * ffx + nz * ffz, lat: nx * ffz - nz * ffx, lever: lv });
      }
    }
  }
  for (let n = 0; n < cs.length; n++) {
    const c = cs[n];
    if (grindOn[n] && !c.pit && !r.exhibition) { grind(c.dmg, grindLat[n], grindLev[n], dt); applyDamage(c); }
    if (!upsetYaw[n] && !upsetShake[n]) continue;
    const net = Math.abs(upsetYaw[n]), dir = Math.sign(upsetYaw[n]);
    c.shake = Math.min(1.2, c.shake + Math.min(0.6, upsetShake[n] * 0.5 + net * 0.4)); c.hit = 0;
    if (c.spinning || c.airborne || !net) continue;
    if (c.slide < CONTACT_SLIDE_CAP) { c.slide = Math.min(CONTACT_SLIDE_CAP, c.slide + Math.min(0.3, net * SLIDE_FROM_YAW)); c.slideDir = dir || c.slideDir; }
  }
}

/** The rear has gone past what the control system can hold. Nothing is scripted: the car gets a violent swing (a yaw kick) and loses most of its grip
 *  and steering for a moment while the control system bleeds speed; where the nose ends up comes from the car's own handling, so the swing is
 *  usually a large change of direction rather than a turntable spin. Contact can never start this directly. */
function startSpin(r: RaceState, c: CarState, cause = 'slide') {
  c.spin = 0.9 + 0.3 * noise(r.seed, r.events.length * 7 + 3);
  c.yawRate += (c.slideDir || 1) * LOSS_KICK;
  r.events.push({ time: r.time, kind: 'spin', cars: [c.id], detail: cause });
}
function stepCar(r: RaceState, c: CarState, command: Commands, dt: number) {
  let cmd = command;
  const t = r.track, k = c.eff, live = r.countdown <= 0;
  const event = (kind: string, detail?: string) => r.events.push({ time: r.time, kind, cars: [c.id], detail });

  if (c.pit) cmd = { ...cmd, steer: 0, throttle: 0 }; // being serviced: hands off
  if (cmd.pit !== undefined && !c.pit) c.wantPit = cmd.pit;
  const road = pitOnRoad(t, c.s, c.lat);
  if (road !== c.road) { c.road = road; event('pit', road ? 'lane' : 'out'); }
  // whoever drives onto the pit road with something to repair is stopping for it (B only asks to be driven there): the assist takes the box
  if (road && !c.pit && !c.wantPit && repairPlan(c.build, c.dmg).items.length) c.wantPit = true;
  if (live) pitService(r, c, dt, event);

  // ride height: a request waits, then the emitters travel, and the car's character follows their real position
  // for a stop (from a kilometre out, and down the pit road) the car is run at mid height whatever was asked for: at high it cannot brake or hold the line well enough to make its box
  const asked = !c.finished && (c.pit || (c.wantPit && (road || pitNear(t, c.s)))) ? 'medium' : cmd.ride;
  if (c.adjustable && asked !== c.pending) { c.pending = asked; c.arm = asked === c.ride ? 0 : SWITCH_DELAY; }
  if (c.arm > 0) { c.arm -= dt; if (c.arm <= 0) { c.arm = 0; c.ride = c.pending; event('ride', c.ride); } }
  c.target += clamp(RIDE[c.ride] - c.target, -SWITCH_RATE * dt, SWITCH_RATE * dt);
  const h = handlingAt(c.target);

  // an imprecise kit never gives quite what was asked for
  const slop = 1 + Math.max(0, 0.8 - c.assist.precision) * 0.55 * Math.sin(r.time * 6.3 + c.progress * 0.21);
  c.steer += (clamp(cmd.steer * slop, -1, 1) - c.steer) * approach(h.steer * k.steer * (0.75 + 0.35 * c.assist.response), dt);
  c.throttle = live && (r.time >= c.launch || c.finished) ? (c.finished ? (Math.hypot(c.vx, c.vz) > 14 ? -0.35 : 0.2) : clamp(cmd.throttle, -1, 1)) : 0;
  // engine inertia: drive builds up, while lifting and braking answer faster
  const quick = c.throttle < 0 || c.throttle < c.power;
  c.power += (c.throttle - c.power) * approach(h.spool * k.spool * (quick ? 2.2 : 1), dt);
  c.impactCooldown = Math.max(0, c.impactCooldown - dt);
  c.shake = Math.max(0, c.shake - 1.6 * dt); const sk = Math.min(1, c.shake);

  const fx = Math.sin(c.heading), fz = Math.cos(c.heading), lx = fz, lz = -fx;
  let vf = c.vx * fx + c.vz * fz, vl = c.vx * lx + c.vz * lz;
  const speed = Math.hypot(vf, vl), grounded = !c.airborne, grip = surfaceGrip(r, c.s, c.lap);

  // the rear: cornering, drive and braking all draw on the same grip. Ask for too much and it steps out.
  const turnDir = Math.abs(c.steer) > 0.08 ? Math.sign(c.steer) : 0;
  let load = 0;
  const esc = clamp((1.4 - h.limit) / 0.5, 0, 1); // how strongly a slipping tail escalates: strong on low, mild on mid, absent on high
  const countering = c.slide > 0.1 && turnDir !== 0 && turnDir !== c.slideDir;
  if (c.spin <= 0) {
    const pace = vf > 0 ? clamp((speed - 9) / 17, 0, 1) : 0;
    load = countering || !grounded ? 0 : Math.abs(c.steer) * pace;
    const drive = Math.max(0, c.power) * (1 - 0.35 * clamp(vf / k.topSpeed, 0, 1)), braking = Math.max(0, -c.power);
    const limit = h.limit * grip * (1 - 0.2 * c.compression) * (0.94 + 0.12 * c.assist.stability);
    const excess = load * (0.8 + 0.6 * drive + 0.3 * braking) - limit;
    // once the tail has swung out, the swing itself feeds the slide: a power drift that escalates unless it is caught
    const swing = c.slide > SLIDE_FELT && !countering ? Math.max(0, Math.abs(Math.atan2(vl, Math.abs(vf))) - 0.1) * 1.25 * esc : 0;
    if (excess > 0 || swing > 0.05) { if (c.slide < 0.05) c.slideDir = turnDir || c.slideDir; c.slide += (Math.max(0, excess) * 1.35 + swing) * dt; }
    else c.slide -= (0.8 - excess * 1.4 + (countering ? 1.4 : 0)) * dt;
    if (c.slide > SLIDE_CATCH) { c.slide -= (0.08 + 0.16 * c.assist.stability) * dt; vf *= 1 - 0.5 * slideBleed(c.slide) * dt; } // control system saves it, but only in the last stretch does it cost speed
    c.slide = clamp(c.slide, 0, 1);
    if (c.slide >= 1) startSpin(r, c); // pushed past saving
  }
  c.spinning = c.spin > 0;

  // thrust, braking, reverse
  const air = grounded ? 0 : 1, th = c.spinning ? c.power * 0.3 : c.power;
  let af = 0;
  // thrust always pushes along the nose; the control system trims it in hard cornering, but never to nothing
  const trim = 1 - 0.3 * clamp(load - 0.55, 0, 1);
  if (th > 0) af = vf < -0.5 ? k.brake * h.brake * th : k.thrust * h.accel * th * trim * (1 - clamp(vf / (k.topSpeed * h.top), 0, 1) ** 3) * (air ? 0.35 : 1) * (1 - 0.4 * slideBleed(c.slide));
  else if (th < 0) af = vf > 0.5 ? k.brake * h.brake * th * (air ? 0.15 : 1) : 9 * th * (1 - clamp(-vf / 16, 0, 1));
  af -= vf * Math.abs(vf) * 0.0006 * k.drag + (Math.abs(c.throttle) < 0.05 ? clamp(vf, -1, 1) * 2.2 : 0);
  vf += af * dt;
  if (road && vf > PIT.vlim) vf = Math.max(PIT.vlim, vf - PIT.limDecel * dt); // the pit limiter

  // sideways grip is limited, so cars slide when asked for more than they have
  if (grounded) {
    const maxLat = k.grip * h.grip * grip * (1 - 0.34 * c.slide) * (1 - 0.3 * sk) * (c.spinning ? 0.4 : 1);
    vl += clamp(-vl * h.hold * k.hold * (1 - 0.8 * sk), -maxLat, maxLat) * dt; // after a knock the momentum carries on
    vf *= 1 - Math.min(1, Math.abs(vl) / 40) * 0.25 * slideBleed(c.slide) * dt;
  }

  // heading: control surfaces steer; stability pulls the nose toward the direction of travel
  const slip = Math.atan2(vl, Math.abs(vf));
  const cap = Math.min(2.1, (k.grip * h.grip * 1.2) / Math.max(speed, 8)) * k.turn * h.under * Math.min(1, 0.35 + speed / 18) * (1 - 0.35 * sk);
  const target = c.steer * cap * (c.spinning ? 0.35 : 1) * (vf < -0.5 ? -1 : 1) + (vf < 0 ? 0 : slip * k.stability * (1 + 1.2 * sk) * Math.min(1, speed / 20) * (1 - 0.7 * c.slide)) + (c.spinning ? 0 : c.pull * Math.min(1, speed / 30))
    + c.slideDir * Math.max(0, c.slide - SLIDE_FELT * 0.6) ** 1.3 * 2.1 * (0.3 + 0.7 * esc) * (countering ? 0.25 : 1);
  c.yawRate += (target - c.yawRate) * approach(grounded ? h.yaw : 0.7, dt);

  c.vx = fx * vf + lx * vl; c.vz = fz * vf + lz * vl;
  if (c.spinning) { // the control system bleeds speed and gradually regains the car
    const bleed = Math.exp(-0.9 * dt); c.vx *= bleed; c.vz *= bleed;
    c.slide = Math.max(0.5, c.slide - 0.4 * dt); c.spin -= dt;
    if (c.spin <= 0) { c.spin = 0; c.slide = 0.45; }
  }
  c.heading = wrapAngle(c.heading + c.yawRate * dt);
  const px = c.x, pz = c.z;
  c.x += c.vx * dt; c.z += c.vz * dt;

  let at = project(t, c.x, c.z, c.index);
  // barriers
  const [loLat, hiLat] = lateralRange(t, at.s, c.lat, HALF_CAR);
  if (at.lat > hiLat || at.lat < loLat) {
    const side = at.lat > hiLat ? 1 : -1, nx = at.sample.tz * side, nz = -at.sample.tx * side, over = side > 0 ? at.lat - hiLat : loLat - at.lat;
    c.x -= nx * over; c.z -= nz * over;
    const into = c.vx * nx + c.vz * nz;
    if (into > 0) {
      c.vx -= nx * into * 1.3; c.vz -= nz * into * 1.3;
      const loss = 1 - Math.min(0.45, into * 0.011); c.vx *= loss; c.vz *= loss;
      let along = Math.atan2(at.sample.tx, at.sample.tz);
      if (Math.abs(wrapAngle(along - c.heading)) > Math.PI / 2) along += Math.PI;
      c.yawRate += wrapAngle(along - c.heading) * Math.min(1, into / 18) * 2.6;
      if (into > 6 && !c.impactCooldown) { event('wall', into.toFixed(1)); c.impactCooldown = 0.35; hurt(r, c, { kind: 'wall', power: into, fwd: nx * fx + nz * fz, lat: nx * lx + nz * lz, lever: 1.5 * (nx * fx + nz * fz) }); }
    }
    c.vx *= 1 - 0.35 * dt; c.vz *= 1 - 0.35 * dt;
    at = project(t, c.x, c.z, at.index);
  }

  // hover lift: pushes only, within the emitters' reach. Gravity always applies.
  let ground = groundHeight(t, at.s, at.lat);
  if (ground - c.y > 0.25) { // ran into the tall face of a ramp
    c.x = px; c.z = pz; c.vx *= -0.25; c.vz *= -0.25; at = project(t, c.x, c.z, at.index); ground = groundHeight(t, at.s, at.lat);
    if (!c.impactCooldown) { event('wall', 'ramp face'); c.impactCooldown = 0.35; }
  }
  const rise = ground - c.ground, groundVel = Math.abs(rise) < 0.45 ? rise / dt : 0;
  c.ground = ground;
  const gap = c.y - ground, reach = c.target + 0.55;
  const lift = gap < reach ? clamp(GRAVITY + h.spring * k.spring * (c.target - gap) - 1.5 * Math.sqrt(h.spring * k.spring) * (c.vy - groundVel), 0, k.lift) : 0;
  c.vy += (lift - GRAVITY) * dt; c.y += c.vy * dt;
  const wasAir = c.airborne;
  c.airborne = c.y - ground > reach;
  if (c.airborne && !wasAir) event('airborne');
  if (c.y - ground < MIN_CLEARANCE) {
    const hit = groundVel - c.vy;
    c.y = ground + MIN_CLEARANCE; c.vy = Math.max(c.vy, groundVel);
    if (hit > 2 && !c.impactCooldown) {
      const loss = 1 - Math.min(0.22, hit * 0.025); c.vx *= loss; c.vz *= loss;
      c.yawRate += c.steer * hit * 0.12; // landing crooked unsettles the car
      if (Math.abs(c.steer) > 0.3 && !c.spinning) { c.slideDir = Math.sign(c.steer); c.slide = Math.min(0.9, c.slide + hit * 0.025); }
      event('bottomed', hit.toFixed(1)); c.impactCooldown = 0.35; hurt(r, c, { kind: 'land', power: hit - k.travel * 14, fwd: 0, lat: 0, lever: 0 });
    }
  }

  // anything that eats into the cushion costs a little speed; a tall ride height has travel to spare
  const travel = Math.max(0.15, c.target - MIN_CLEARANCE + k.travel), rough = c.airborne ? 0 : roughness(t, at.s, at.lat);
  // how much of the cushion's travel the surface is using: the bump height set against the room the emitters have
  c.compression = c.airborne ? 0 : clamp(Math.max((c.target - (c.y - ground)) / travel, rough > 0 ? surfaceHeight(t, at.s, at.lat) / travel : 0), 0, 1);
  const moving = Math.hypot(c.vx, c.vz), cost = Math.max(0, c.compression - CUSHION_FREE) * CUSHION_DRAG * dt;
  if (cost > 0 && moving > 6) { const keep = Math.max(0, moving - cost) / moving; c.vx *= keep; c.vz *= keep; }
  // broken surface also nudges the nose about, more so when the cushion is nearly used up
  if (rough > 0) c.yawRate += Math.sin(at.s * 1.37 + noise(r.seed, c.lap) * 6.28) * rough * (0.4 + 3 * c.compression) * Math.min(1, moving / 50) * dt;

  // progress and laps
  c.index = at.index; c.lat = at.lat;
  let ds = at.s - c.s; if (ds > t.length / 2) ds -= t.length; if (ds < -t.length / 2) ds += t.length;
  c.s = at.s; c.progress += ds;
  c.wrongWay = ds < -0.05 && speed > 6 ? c.wrongWay + dt : 0;
  if (live && !c.finished && c.progress >= c.lap * t.length) {
    if (c.lap > 0) { const lt = r.time - c.lapStart; c.lapTimes.push(lt); if (!c.tainted) c.bestClean = Math.min(c.bestClean, lt); event('lap', String(c.lap)); }
    c.tainted = false;
    c.lapStart = c.lap > 0 || r.flying ? r.time : 0; c.lap++;
    if (c.lap > r.laps) { c.finished = true; c.lap = r.laps; event('finish'); r.finishOrder.push(c.id); }
  }
}

/** Race order: finishers in the order they crossed the line, then everyone else by distance covered. */
export function ranking(r: RaceState): string[] {
  const rest = r.cars.filter((c) => !c.finished).sort((a, b) => b.progress - a.progress).map((c) => c.id);
  return [...r.finishOrder, ...rest];
}
export function report(r: RaceState): RaceReport { return { order: ranking(r), events: r.events }; }
