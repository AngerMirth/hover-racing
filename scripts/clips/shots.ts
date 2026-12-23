/**
 * The four racing lessons as filmed runs of the real simulation on Kestrel Ridge. Each shot is a generator that steps the sim and
 * yields one frame at a time (30 a second): where to film from and what to write over the picture. No rendering here, so it also runs in node.
 */
import { newSave } from '../../src/core/build.ts';
import { createAi } from '../../src/race/ai.ts';
import { KESTREL } from '../../src/race/kestrel.ts';
import { pitGeo, pitPilot, zoneD, boxS, ahead } from '../../src/race/pit.ts';
import { STEP, createRace, step, wrapAngle, type CarState, type Commands, type RaceState } from '../../src/race/sim.ts';
import { createTrack, sampleAt } from '../../src/race/track.ts';
import type { RideHeight } from '../../src/core/types.ts';

export const TRACK = createTrack(KESTREL);
export const PLAYER = newSave().career.team.entries[0].build;
export interface Look {
  view: 'top' | 'side';
  /** metres: the width of ground in shot (top) or the distance to the car (side) */ size: number;
  /** top view: the direction on the ground that points to the top of the picture */ up?: [number, number];
  /** start the camera here again rather than easing from the last frame */ cut?: boolean;
  caption: string; keys?: { w: boolean; a: boolean; s: boolean; d: boolean }; ride?: { now: RideHeight; space: boolean }; pit?: { b: boolean }; banner?: { text: string; bad: boolean }; fade?: number;
}
export interface Frame { race: RaceState; car: CarState; look: Look; dt: number }

function setup() {
  const driver = newSave().career.driver;
  const race = createRace({ format: { kind: 'sprint', laps: 3, trackId: TRACK.id }, cars: [{ teamId: 'player-team', driverId: driver.id, build: structuredClone(PLAYER), adjustableRide: true }], drivers: [driver], seed: 7, relations: [] }, TRACK);
  const car = race.cars[0], pilot = createAi(driver);
  const ai = () => pilot(race, car, 'balanced', STEP);
  return { race, car, ai };
}
/** the box the filmed car is given, so the scene can paint it as yours */
export const PIT_BAY = setup().car.bay;
const speedOf = (c: CarState) => Math.hypot(c.vx, c.vz);
/** metres from the car forward to a point of the lap (negative = already past) */
const to = (c: CarState, s: number) => ahead(TRACK, c.s, s);
const up = (heading: number): [number, number] => [Math.cos(heading), -Math.sin(heading)]; // puts that heading toward the right of the picture
/** hold a line `lat` metres off the centre at about `v` m/s */
function hold(c: CarState, lat: number, v: number, ride: RideHeight = 'medium'): Commands {
  const p = sampleAt(TRACK, c.s), th = Math.atan2(p.tx, p.tz), want = Math.max(-0.22, Math.min(0.22, (lat - c.lat) * 0.04));
  const steer = Math.max(-1, Math.min(1, 3.2 * wrapAngle(th + want - c.heading) - 0.9 * c.yawRate + p.k * speedOf(c) * 0.9));
  return { steer, throttle: speedOf(c) < v ? 1 : 0, ride };
}
/** drive there with the AI, nothing filmed */
function until(race: RaceState, cmd: () => Commands, done: () => boolean) { for (let i = 0; i < 60 * 240 && !done(); i++) step(race, [cmd()]); }
const tick = (race: RaceState, cmd: () => Commands) => { let c: Commands = { steer: 0, throttle: 0 }; for (let i = 0; i < 2; i++) { c = cmd(); step(race, [c]); } return c; };
/** a key stays lit until the input is well released, so it does not flicker */
function keys() {
  const on = { w: false, a: false, s: false, d: false };
  const age = { w: 99, a: 99, s: 99, d: 99 };
  const h = (k: keyof typeof on, v: number, hi: number, lo: number) => { age[k]++; const want = on[k] ? v > lo : v > hi; if (want !== on[k] && age[k] >= 6) { on[k] = want; age[k] = 0; } };
  return (c: Commands) => { h('w', c.throttle, 0.25, 0.05); h('s', -c.throttle, 0.15, 0.03); h('a', c.steer, 0.28, 0.1); h('d', -c.steer, 0.28, 0.1); return { ...on }; };
}

/** the tightest corner near a point of the lap */
function apexNear(s: number) { let best = s, k = 0; for (let x = s - 150; x < s + 200; x += 2) { const q = Math.abs(sampleAt(TRACK, x).k); if (q > k) { k = q; best = x; } } return best; }

/** The hairpin, from above: braking, turning in, powering out. */
function* drive(): Generator<Frame> {
  const { race, car, ai } = setup(), apex = apexNear(2933 - KESTREL.start), lit = keys();
  until(race, ai, () => to(car, apex) > 0 && to(car, apex) < 230);
  const q = sampleAt(TRACK, apex - 150), view = up(Math.atan2(q.tx, q.tz));
  let phase = 0;
  for (let i = 0; i < 300 && to(car, apex) > -110; i++) {
    const c = tick(race, ai), k = lit(c), d = to(car, apex);
    phase = Math.max(phase, d < -30 ? 3 : d < 45 && (k.a || k.d) ? 2 : k.s ? 1 : 0);
    yield { race, car, dt: 1 / 30, look: { view: 'top', size: 62, up: view, cut: i === 0, keys: k, caption: ['Full power', 'Brake before the corner', 'Steer into the bend', 'Power away'][phase] } };
  }
}

/** The same rough patch three times, from the side: low, mid, high. */
function* ride(): Generator<Frame> {
  const patch = TRACK.rough![1], heights: RideHeight[] = ['low', 'medium', 'high'];
  const say: Record<RideHeight, string> = { low: 'LOW: sharp, but rough ground shakes it and slows it', medium: 'MID: the balance', high: 'HIGH: stable over bumps, but steers late' };
  let before: RideHeight = 'high';
  for (const [n, h] of heights.entries()) {
    const { race, car, ai } = setup();
    let cur = before;
    until(race, () => (to(car, patch.s) > 0 && to(car, patch.s) < 230 ? hold(car, 0, 32, cur) : { ...ai(), ride: cur }), () => to(car, patch.s) > 0 && to(car, patch.s) < 62);
    for (let i = 0; i < 108; i++) {
      if (i === 14) cur = h;
      tick(race, () => hold(car, 0, 32, cur));
      const fade = Math.max(0, 1 - i / 6, (i - 101) / 6);
      yield { race, car, dt: 1 / 30, look: { view: 'side', size: 15, cut: i === 0, ride: { now: cur, space: i >= 14 && i < 26 }, caption: i < 14 ? 'Space changes ride height' : say[h], fade: n === 0 && i < 6 ? 0 : fade } };
    }
    before = h;
  }
}

/** A damaged car comes in: in from the pit entry, the stop in its box, and away again. */
function* pit(): Generator<Frame> {
  const { race, car, ai } = setup(), g = pitGeo(TRACK), lit = { b: false };
  let want = false;
  const cmd = (): Commands => { const a = ai(), p = pitPilot(race, car, want); return { ...a, ...(p ?? {}), ride: a.ride, pit: want }; };
  until(race, cmd, () => to(car, g.sa) > 0 && to(car, g.sa) < 90 && race.time > 20);
  car.dmg.em[0] = 0.25; car.dmg.em[1] = 0.45;
  const p = sampleAt(TRACK, g.sa + g.span / 2), view = up(Math.atan2(p.tx, p.tz));
  const look = (caption: string, cut: boolean, fade: number): Look => ({ view: 'top', size: 58, up: view, cut, fade, caption, pit: { b: lit.b } });
  // coming in
  for (let i = 0; i < 135; i++) {
    if (i === 20) want = true; lit.b = i >= 20 && i < 34;
    tick(race, cmd);
    yield { race, car, dt: 1 / 30, look: look(i < 20 ? 'Damaged? Press B' : 'The car takes itself into the pit lane', i === 0, Math.max(0, (i - 128) / 6)) };
  }
  until(race, cmd, () => { const d = to(car, boxS(TRACK, car.bay)); return zoneD(TRACK, car.s) >= 0 && d < 38 && d > 0; });
  let stopped = false, left = 0, first = true;
  for (let i = 0; i < 240 && left < 60; i++) {
    tick(race, cmd);
    if (car.pit) stopped = true; else if (stopped) { left++; want = false; }
    yield { race, car, dt: 1 / 30, look: look(car.pit ? 'Repairs: the more damage, the longer the stop' : stopped ? 'Back out to race' : 'It stops in your box', first, Math.max(0, 1 - i / 6, (left - 53) / 6)) };
    first = false;
  }
}

/** Running over the edge line three times on the main straight: warning, final warning, penalty. */
function* limits(): Generator<Frame> {
  const { race, car, ai } = setup();
  until(race, ai, () => race.time > 30 && car.s > 30 && car.s < 60);
  until(race, () => hold(car, 0, 46), () => car.s > 110);
  car.strikes = 0; car.malus = 0; car.penalty = 0; car.outside = 0;
  const p = sampleAt(TRACK, car.s + 200), view = up(Math.atan2(p.tx, p.tz)), out = TRACK.core + 4;
  let seen = race.events.length, banner: Look['banner'], bannerFor = 0, t = 0;
  const WARN: Record<string, string> = { warning: 'TRACK LIMITS · WARNING', final: 'TRACK LIMITS · FINAL WARNING', penalty: 'TRACK LIMITS · PENALTY −10% FOR 5 s' };
  // out and back three times: 1.5 s out, 1.6 s back in
  for (let i = 0; i < 330; i++) {
    t = i / 30; const wide = t > 0.6 && (t - 0.6) % 3.3 < 1.7 && t < 9.9;
    tick(race, () => hold(car, wide ? -0 + out : out - 14, 46));
    for (; seen < race.events.length; seen++) { const e = race.events[seen]; if (e.kind === 'limit') { banner = { text: WARN[e.detail!], bad: e.detail === 'penalty' }; bannerFor = 2; } }
    bannerFor -= 1 / 30;
    yield { race, car, dt: 1 / 30, look: { view: 'top', size: 48, up: view, cut: i === 0, banner: bannerFor > 0 ? banner : undefined, caption: 'Stay inside the yellow edge lines', fade: Math.max(0, (i - 323) / 6) } };
  }
}

export const SHOTS = { drive, ride, pit, limits };
/** the frame shown before the clip plays */
export const POSTER: Record<keyof typeof SHOTS, number> = { drive: 120, ride: 60, pit: 60, limits: 75 };
