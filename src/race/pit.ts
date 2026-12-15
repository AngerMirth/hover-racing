import type { CarState, RaceState } from './sim.ts';
import { halfAt, sampleAt, type Track } from './track.ts';
import { applyDamage } from './sim.ts';
import { repairAll, repairPlan } from './damage.ts';

/**
 * The pit lane. It runs beside the start/finish straight (the strip the venue draws: 200 m, ten bays, on the left of the line) and is deliberately a kind of shortcut: a car that
 * pits is taken over and carried along a fixed path (it blends off the track 150 m before the line, runs the lane at the limiter, stops at its bay, then blends back on 150 m after the
 * line), and the time that costs is kept to a few seconds: the lane limit is fast and the crew is quick, so a stop never costs more than `maxLoss` in race time. Cars in the lane do not
 * collide with the racing cars and are not subject to track limits, and the lap still counts as the car crosses the line in the lane.
 */
export const PIT = { vlim: 55, decel: 40, accel: 40, lead: 150, tail: 150, blend: 50, exitV: 65, maxLoss: 6, bays: 10, bayW: 20 };
export type PitStage = 'run' | 'brake' | 'stop' | 'go';
export interface PitState { d: number; v: number; stage: PitStage; hold: number; box: number; lat0: number; stop: number }
/** how long the crew takes: quick, and parts are changed in parallel */
export const stopTime = (parts: number) => (parts ? Math.min(2.6, 0.9 + 0.45 * parts) : 0);

export function pitLane(t: Track) { const W = halfAt(t, 0); return { lat: -(W + 7), exitLat: -Math.max(2, t.core - 4), s0: (t.length - PIT.lead) % t.length, len: PIT.lead + PIT.tail }; }
const sm = (u: number) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };
const latAt = (p: PitState, L: ReturnType<typeof pitLane>, d: number) => (d < PIT.blend ? p.lat0 + (L.lat - p.lat0) * sm(d / PIT.blend) : d > L.len - PIT.blend ? L.lat + (L.exitLat - L.lat) * sm((d - (L.len - PIT.blend)) / PIT.blend) : L.lat);

/** begin a stop if the car wants one and is at the entry (called every step) */
export function pitEntry(r: RaceState, c: CarState, dt: number, event: (kind: string, detail?: string) => void) {
  if (c.pit || !c.wantPit || c.finished || r.flying || c.lap < 1 || c.lap >= r.laps) return;
  const L = pitLane(r.track), speed = Math.hypot(c.vx, c.vz);
  if (c.s < L.s0 || c.s >= L.s0 + Math.max(3, speed * dt * 2)) return;
  const plan = repairPlan(c.build, c.dmg), n = plan.items.length;
  c.pit = { d: 0, v: speed, stage: 'run', hold: 0, box: PIT.lead - PIT.bays * PIT.bayW / 2 + PIT.bayW * (c.bay % PIT.bays + 0.5), lat0: Math.max(-r.track.core, Math.min(r.track.core, c.lat)), stop: stopTime(n) };
  c.repairCost += plan.cost; c.pits++; c.wantPit = false; event('pit', `in:${n}:${Math.round(plan.cost)}`);
}

/** carry a pitting car along the lane (called after the normal physics, overriding where it ended up) */
export function pitDrive(r: RaceState, c: CarState, dt: number, event: (kind: string, detail?: string) => void) {
  const p = c.pit!, t = r.track, L = pitLane(t), toBox = p.box - p.d;
  if (p.stage === 'run' || p.stage === 'go') {
    p.v += Math.max(-PIT.decel * dt, Math.min(PIT.accel * dt, (p.d >= L.len - PIT.blend ? PIT.exitV : PIT.vlim) - p.v));
    if (p.stage === 'run' && p.stop > 0 && toBox <= (p.v * p.v) / (2 * PIT.decel) + 0.3) p.stage = 'brake';
  } else if (p.stage === 'brake') {
    p.v = Math.min(p.v, Math.sqrt(2 * PIT.decel * Math.max(0, toBox)));
    if (toBox <= 0.05 || p.v < 0.4) { p.v = 0; p.stage = 'stop'; p.hold = p.stop; }
  } else {
    p.hold -= dt;
    if (p.hold <= 0) { repairAll(c.build, c.dmg); applyDamage(c); p.stage = 'go'; event('pit', 'fixed'); }
  }
  p.d += p.v * dt;
  const at = (dd: number) => { const q = sampleAt(t, (L.s0 + dd) % t.length), l = latAt(p, L, dd); return { x: q.x + q.tz * l, z: q.z - q.tx * l }; };
  const a = at(p.d), b = at(p.d + 1), dx = b.x - a.x, dz = b.z - a.z, m = Math.hypot(dx, dz) || 1;
  c.x = a.x; c.z = a.z; c.heading = Math.atan2(dx, dz); c.vx = (dx / m) * p.v; c.vz = (dz / m) * p.v; c.yawRate = 0; c.steer = 0; c.slide = 0; c.spin = 0; c.shake = 0; c.power = Math.min(1, p.v / 55);
  if (p.d >= L.len) { c.pit = null; c.hit = 99; event('pit', 'out'); }
}
