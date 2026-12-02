// Scripted two-car contact scenarios used by tests (and for tuning). Straight section of the Proving Loop.
import { PRESETS } from '../src/core/build.ts';
import { createTrack, project, sampleAt } from '../src/race/track.ts';
import { STEP, createRace, setRide, step, wrapAngle, type CarState, type Commands } from '../src/race/sim.ts';

export const track = createTrack();
const S0 = 1890; track.rough = []; track.jumps = []; // a clean, straight stretch
export interface Spot { s: number; lat: number; v: number }
/** Run two cars. `a` and `b` are start spots; `cmdA` may push; B simply holds its line and speed. */
export function lab(a: Spot, b: Spot, cmdA: (t: number, A: CarState, B: CarState) => Partial<Commands>, secs = 3, cmdB?: (t: number, A: CarState, B: CarState) => Partial<Commands>) {
  const r = createRace({ format: { kind: 'sprint', laps: 3, trackId: track.id }, cars: [0, 1].map((i) => ({ teamId: 't' + i, driverId: 'c' + i, build: PRESETS[0].build })), drivers: [], seed: 5 }, track);
  r.countdown = 0;
  const place = (c: CarState, p: Spot) => {
    const q = sampleAt(track, S0 + p.s), h = Math.atan2(q.tx, q.tz);
    c.x = q.x + q.tz * p.lat; c.z = q.z - q.tx * p.lat; c.heading = h; c.vx = Math.sin(h) * p.v; c.vz = Math.cos(h) * p.v; c.power = 0.6; setRide(c, 'medium');
    const at = project(track, c.x, c.z); c.s = at.s; c.index = at.index; c.lat = at.lat; c.progress = at.s;
  };
  const [A, B] = r.cars; place(A, a); place(B, b);
  const hold = (c: CarState, lat: number, v: number, extra: Partial<Commands> = {}): Commands => {
    const q = sampleAt(track, c.s), err = wrapAngle(Math.atan2(q.tx, q.tz) - c.heading);
    const want = Math.max(-0.07, Math.min(0.07, (lat - c.lat) * 0.04));
    return { steer: Math.max(-1, Math.min(1, (err + want) * 3 - c.yawRate * 0.35)), throttle: Math.hypot(c.vx, c.vz) < v ? 0.7 : 0.1, ride: 'medium', ...extra };
  };
  const lat0 = B.lat, h0 = B.heading, lat0A = A.lat, h0A = A.heading;
  const out = { bLat: 0, bLatMax: 0, bYaw: 0, bYawMax: 0, bSlide: 0, bSpun: false, aYawMax: 0, aSlide: 0, aSpun: false, contacts: 0, bFinalLat: 0, aFinalLat: 0, bSpeed: 0, aSpeed: 0, bHeadErr: 0, aHeadErr: 0, bKnock: 0, aKnock: 0 };
  for (let i = 0; i < secs * 60; i++) {
    const t = i * STEP, ea = cmdA(t, A, B), eb = cmdB ? cmdB(t, A, B) : {};
    step(r, [{ ...hold(A, lat0A, a.v), ...ea }, { ...hold(B, lat0, b.v), ...eb }]);
    out.bLatMax = Math.max(out.bLatMax, Math.abs(B.lat - lat0)); out.bYawMax = Math.max(out.bYawMax, Math.abs(wrapAngle(B.heading - h0)));
    out.aYawMax = Math.max(out.aYawMax, Math.abs(wrapAngle(A.heading - h0A))); out.bSlide = Math.max(out.bSlide, B.slide); out.aSlide = Math.max(out.aSlide, A.slide);
    { const q = sampleAt(track, B.s), w = sampleAt(track, A.s); out.bKnock = Math.max(out.bKnock, Math.abs(B.vx * q.tz - B.vz * q.tx)); out.aKnock = Math.max(out.aKnock, Math.abs(A.vx * w.tz - A.vz * w.tx)); }
    out.bSpun ||= B.spinning; out.aSpun ||= A.spinning;
  }
  out.contacts = r.events.filter((e) => e.kind === 'contact').length; out.bFinalLat = B.lat - lat0; out.aFinalLat = A.lat - lat0A;
  out.bHeadErr = Math.abs(wrapAngle(B.heading - sampleAt(track, B.s).tz * 0 - Math.atan2(sampleAt(track, B.s).tx, sampleAt(track, B.s).tz)));
  out.aHeadErr = Math.abs(wrapAngle(A.heading - Math.atan2(sampleAt(track, A.s).tx, sampleAt(track, A.s).tz)));
  out.bSpeed = Math.hypot(B.vx, B.vz); out.aSpeed = Math.hypot(A.vx, A.vz);
  return { out, r, A, B };
}
export const round = (o: Record<string, number | boolean>) => JSON.stringify(o, (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
