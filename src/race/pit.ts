import type { CarState, RaceState } from './sim.ts';
import { applyDamage, wrapAngle } from './sim.ts';
import { halfAt, sampleAt, type Track } from './track.ts';
import { repairAll, type Damage, repairPlan } from './damage.ts';
import { handlingAt } from '../core/stats.ts';

/**
 * The pit lane is ordinary road. It is a second carriageway that runs beside the left-hand edge of the track around the start line (the same offset on every circuit, so the garages
 * and the lane keep their place relative to the line): an open entry road that peels off the track, a pit wall with a nose at each end, a lane with one box for every car, and an open
 * exit road that merges back. Cars drive it with the normal physics and collide with the wall and with each other. The only special rules are the speed limiter (a car on the pit road is
 * slowed to `vlim`), track limits not applying there, and the crew: a car that stops in its own box is serviced. A driver can use the lane for no reason at all.
 *
 * Geometry is in the track's own frame (s along the centreline, lat across it, negative to the left). From the start of the zone (`sa`): `run` metres of entry road, the box row
 * (`boxes` x `boxW`), then `run` metres of exit road. Across: the track barrier line `lh`, the pit wall (`wall` thick) beyond it, then the lane (`lane` wide, close to the width of the
 * racing surface). Across the lane from the wall: a wide fast lane, the row of boxes (`boxD` deep, centred `col` beyond the wall line; one per car) and an apron for the crews, so a car
 * being serviced never blocks one driving through.
 */
export const PIT = { vlim: 66, limDecel: 40, boxes: 20, boxW: 14, boxD: 8, wall: 2, lane: 22, run: 110, start: -150, nose: 100, ease: 110, open: 60, fast: 6.5, col: 16, brake: 28, turnIn: 26 };
export interface PitState { hold: number; stop: number; /** where it stands: the box's pad holds a car still while the crew works, so passing traffic cannot knock it out of its box */ x: number; z: number; h: number }
/** how long the crew takes: quick, and parts are changed in parallel */
/** Seconds in the box: 0.7 for the lightest job up to 1.7 for a wreck. It follows how much is broken (every part's lost health added up; four parts' worth is the most). */
export const stopTime = (d: Damage) => 0.7 + Math.min(1, [...d.em, ...Object.values(d.aero), d.ctl].reduce((a, h) => a + (1 - Math.max(0, h)), 0) / 4);

export interface PitGeo { /** the widest the left half-width gets across the zone: the pit wall's line */ W: number; /** distance along the lap where the zone starts */ sa: number; /** length of the zone */ span: number }
const cache = new WeakMap<Track, PitGeo>();
export function pitGeo(t: Track): PitGeo {
  let g = cache.get(t); if (g) return g;
  const span = 2 * PIT.run + PIT.boxes * PIT.boxW, sa = (((PIT.start) % t.length) + t.length) % t.length;
  let W = 0; for (let d = 0; d <= span; d += 5) W = Math.max(W, halfAt(t, sa + d));
  g = { W, sa, span }; cache.set(t, g); return g;
}
const sm = (u: number) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };
/** how far into the pit zone `s` is, or -1 outside it */
export function zoneD(t: Track, s: number) { if (t.noPit) return -1; const g = pitGeo(t), d = (((s - g.sa) % t.length) + t.length) % t.length; return d <= g.span ? d : -1; }
/** signed distance from `a` along the lap to `b` (+ = b is ahead) */
export const ahead = (t: Track, a: number, b: number) => ((((b - a) % t.length) + 1.5 * t.length) % t.length) - t.length / 2;
/** Left barrier line: the track's own half-width, widened through the zone to the pit wall's line. */
export function leftHalf(t: Track, s: number) { const h = halfAt(t, s), d = zoneD(t, s); if (d < 0) return h; const g = pitGeo(t); return h + (g.W - h) * sm(d / 80) * sm((g.span - d) / 80); }
/** The far edge of the pit road: the lane's outer edge where the wall runs, narrowing to the track's edge at each end. */
export function laneOuter(t: Track, s: number) { const lh = leftHalf(t, s), d = zoneD(t, s); if (d < 0) return lh; const g = pitGeo(t); return lh + (PIT.wall + PIT.lane) * sm(d / PIT.open) * sm((g.span - d) / PIT.open); }
/** Thickness of the pit wall at `s` (0 on the open entry and exit roads, tapering to a nose at each end). */
export function wallT(t: Track, s: number) { const d = zoneD(t, s); if (d < 0) return 0; const g = pitGeo(t); return PIT.wall * sm((d - PIT.nose) / 8) * sm((g.span - PIT.nose - d) / 8); }
/** On the pit road: past the track's barrier line, inside the zone. The limiter applies here and track limits do not. */
export const pitOnRoad = (t: Track, s: number, lat: number) => zoneD(t, s) >= 0 && lat < -(leftHalf(t, s) - 0.5);
/** The lateral range a car's centre may occupy: the pit wall splits the carriageway, so a car stays on the side it was on. */
export function lateralRange(t: Track, s: number, latPrev: number, half: number): [number, number] {
  const hi = halfAt(t, s) - half, d = zoneD(t, s);
  if (d < 0) return [-hi, hi];
  const lh = leftHalf(t, s), T = wallT(t, s), LO = laneOuter(t, s);
  if (T < 0.05) return [-(LO - half), hi];
  if (latPrev > -(lh + T / 2)) return [-(lh - half), hi];
  return [-(LO - half), -(lh + T + half)];
}
/** Centre of box `bay` along the lap. */
export const boxS = (t: Track, bay: number) => (pitGeo(t).sa + PIT.run + ((bay % PIT.boxes) + 0.5) * PIT.boxW) % t.length;
/** Lateral offsets (positive, from the track centre line to the left) of the fast strip and of a car standing in its box. */
export const fastLat = (t: Track) => pitGeo(t).W + PIT.fast;
export const boxLat = (t: Track) => pitGeo(t).W + PIT.col;

/** anything standing or crawling just ahead of this car in the same strip of lane? (a car does not leave its box into one) */
function pitClear(r: RaceState, c: CarState) {
  const fast = -fastLat(r.track);
  for (const o of r.cars) {
    if (o === c) continue; const a = ahead(r.track, c.s, o.s), v = Math.hypot(o.vx, o.vz);
    if (a > 0 && a < 16 && Math.abs(o.lat - c.lat) < 2.8 && v < 6) return false; // a car standing or crawling just ahead
    if (a > -22 && a < 8 && Math.abs(o.lat - fast) < 3.5 && v > 4) return false; // someone coming down the fast strip, which is where this car is about to pull out
  }
  return true;
}

/** The crew: a car that stands still in its own box is serviced; it is released when the work is done and the lane ahead is clear. */
export function pitService(r: RaceState, c: CarState, dt: number, event: (kind: string, detail?: string) => void) {
  if (c.pit) {
    c.x = c.pit.x; c.z = c.pit.z; c.heading = c.pit.h; c.vx = c.vz = c.yawRate = 0;
    c.pit.hold -= dt;
    if (c.pit.hold <= 0 && pitClear(r, c)) { repairAll(c.build, c.dmg); applyDamage(c); c.wantPit = false; c.pit = null; event('pit', 'fixed'); }
    return;
  }
  if (r.flying || c.finished || !pitOnRoad(r.track, c.s, c.lat)) return;
  const t = r.track, v = Math.hypot(c.vx, c.vz), short = -c.lat - boxLat(t);
  // held up or nudged on the way in, a car can reach its box off the mark: it is a hover car, so at a crawl it glides the rest of the way onto it
  const off = ahead(t, c.s, boxS(t, c.bay));
  if (c.wantPit && v < 7 && Math.abs(off) < PIT.boxW / 2 && (Math.abs(short) > 1 || Math.abs(off) > 2)) {
    const q = sampleAt(t, c.s), step = 7 * dt, dl = Math.max(-step, Math.min(step, short)), ds = v < 1.5 ? Math.max(-step, Math.min(step, off)) : 0; // what is still needed, across (dl) and along (ds)
    c.x += q.tz * dl + q.tx * ds; c.z += -q.tx * dl + q.tz * ds; c.heading += wrapAngle(Math.atan2(q.tx, q.tz) - c.heading) * Math.min(1, 4 * dt);
  }
  if (v > 1.5) return;
  const m = -c.lat - pitGeo(t).W;
  if (Math.abs(off) > 3 || Math.abs(m - PIT.col) > 3) return; // properly inside its own box, not just somewhere alongside it
  const plan = repairPlan(c.build, c.dmg), n = plan.items.length;
  if (!n) { if (c.wantPit) { c.wantPit = false; event('pit', 'none'); } return; }
  const hold = stopTime(c.dmg) * (c.crew ?? 1); c.pit = { hold, stop: hold, x: c.x, z: c.z, h: c.heading }; c.repairCost += plan.cost; c.pits++; c.wantPit = false; event('pit', `in:${n}:${Math.round(plan.cost)}`);
}

/** Where on the road a car heading for the pits wants to be (a positive distance to the left of the centre line) at `s`. */
function targetM(t: Track, g: PitGeo, c: CarState, s: number, goal: boolean) {
  const d = zoneD(t, s), fast = g.W + PIT.fast, col = g.W + PIT.col, a0 = Math.min(halfAt(t, g.sa) - 6, 14), a1 = Math.min(halfAt(t, g.sa + g.span) - 6, 14), rowEnd = PIT.run + PIT.boxes * PIT.boxW;
  if (d < 0) return a0;
  const lane = d < PIT.run ? a0 + (fast - a0) * sm((d + 30) / PIT.ease) : d > rowEnd ? fast - (fast - a1) * sm((d - rowEnd) / PIT.ease) : fast;
  if (!goal) return lane;
  const db = ahead(t, s, boxS(t, c.bay)); return lane + (col - lane) * sm((PIT.turnIn - db) / (PIT.turnIn - 2)); // a diagonal peel into the box, past whoever is stopped before it
}
export interface Pilot { steer: number; throttle: number }
/**
 * Driving a car along the pit road to its box: the same hands the rivals use. The player gets it only once they are on the pit road with a stop requested (they choose where to leave the track);
 * `full` (a rival) also takes the car from just before the entry. After the stop it steers out along the exit road. Returns null when the driver keeps the car.
 */
export function pitPilot(r: RaceState, c: CarState, full: boolean): Pilot | null {
  if (c.finished) return null;
  const t = r.track, g = pitGeo(t), d = zoneD(t, c.s), road = pitOnRoad(t, c.s, c.lat), toSa = ahead(t, c.s, g.sa);
  const entering = full && c.wantPit && ((d < 0 && toSa >= 0 && toSa < 40) || (d >= 0 && d < PIT.nose - 10));
  if (!road && !entering) return null;
  if (!full && !c.wantPit && !c.pit) return null;
  if (c.pit) return { steer: 0, throttle: 0 };
  const dBox = ahead(t, c.s, boxS(t, c.bay)), goal = c.wantPit && dBox > -6;
  const h = handlingAt(c.target), speed = Math.hypot(c.vx, c.vz), lag = 1 / h.steer + 1 / h.yaw;
  // steering: a lateral position loop sets the heading to hold relative to the road, and a heading loop turns the car to it (the road's own curvature added as feed-forward)
  const cap = Math.min(2.1, (c.eff.grip * h.grip * 1.2) / Math.max(speed, 8)) * c.eff.turn * h.under * Math.min(1, 0.35 + speed / 18);
  // the lane is an offset of the centre line, so a bend is tighter on the inside and gentler on the outside: the curvature of the path actually being driven
  const bendAt = (sx: number, latPath: number) => { const q = sampleAt(t, sx); return q.k / Math.max(0.25, 1 - q.k * latPath); };
  const sT = c.s + Math.max(8, speed * 0.35), lat = -targetM(t, g, c, sT, goal), q0 = sampleAt(t, c.s);
  // turning into the box the path crosses most of the lane, so the car follows its slope (and corrects what is left) instead of drifting towards a point
  const peel = goal && d >= 0 && dBox < PIT.turnIn + 4;
  let thDes = Math.max(-0.28, Math.min(0.28, (lat - c.lat) / 40));
  if (peel) { const at = (x: number) => -targetM(t, g, c, x, true), l = Math.max(2, speed * 0.2); thDes = Math.max(-0.62, Math.min(0.62, Math.atan((at(c.s + l + 2) - at(c.s + l)) / 2) + (at(c.s) - c.lat) / 7)); }
  const thRel = wrapAngle(c.heading - Math.atan2(q0.tx, q0.tz));
  const yawDes = 4 * (thDes - thRel) + speed * bendAt(c.s + speed * lag, lat);
  const steer = Math.max(-1, Math.min(1, yawDes / Math.max(0.2, cap)));
  // speed: the limiter once on the road (with the braking done before it), and a stop at the box
  let vdes = PIT.vlim;
  if (!road && toSa > 0) vdes = Math.sqrt(PIT.vlim ** 2 + 2 * 20 * toSa);
  if (goal) vdes = Math.min(vdes, dBox <= 0.3 ? 0 : Math.min(dBox < 14 ? 13 : dBox < 32 ? 19 : 99, Math.sqrt(2 * PIT.brake * (dBox - 0.3))));
  // keep a safe gap to a car ahead in the same strip of road (a car stopping for its box is slow; the one behind it must not run into it)
  for (const o of r.cars) {
    if (o === c || o.finished) continue; const a = ahead(t, c.s, o.s);
    if (a > 0 && a < 90 && Math.abs(o.lat - c.lat) < 3.2) vdes = Math.min(vdes, Math.hypot(o.vx, o.vz) + Math.sqrt(2 * 16 * Math.max(0, a - 7)));
  }
  // never faster than the bends ahead allow (the road here can be curved on some circuits), braking in time for them
  for (let dd = 0; dd <= 200; dd += 6) {
    const k = Math.abs(bendAt(c.s + dd, -(g.W + PIT.fast))); if (k < 0.002) continue;
    vdes = Math.min(vdes, Math.sqrt((c.eff.grip * h.grip * 0.8) / k + 2 * c.eff.brake * h.brake * 0.55 * Math.max(0, dd - speed * 0.15)));
  }
  const vf = c.vx * Math.sin(c.heading) + c.vz * Math.cos(c.heading);
  return { steer, throttle: Math.max(-1, Math.min(1, (vdes - vf) * 0.9)) };
}
/** On the run in to the pits: close enough for a car that wants to stop to be setting itself up for it. */
export const pitNear = (t: Track, s: number) => !t.noPit && (zoneD(t, s) >= 0 || ahead(t, s, pitGeo(t).sa) < 1000);
/** For a rival still on the racing line well before the entry: where to be (a positive distance to the left) and the most speed it can carry to arrive at the limiter speed. */
export function pitApproach(r: RaceState, c: CarState): { lat: number; vmax: number; w: number } | null {
  const t = r.track, g = pitGeo(t), toSa = ahead(t, c.s, g.sa);
  if (!c.wantPit || c.finished || pitOnRoad(t, c.s, c.lat) || zoneD(t, c.s) >= 0 || toSa < 40 || toSa > 520) return null;
  return { lat: -Math.min(halfAt(t, g.sa) - 6, 14), vmax: Math.sqrt(PIT.vlim ** 2 + 2 * 20 * toSa), w: sm((520 - toSa) / 400) };
}
