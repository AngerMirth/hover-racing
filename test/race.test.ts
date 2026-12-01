import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, newSave } from '../src/core/build.ts';
import type { Approach, CarBuild, DriverProfile, RideHeight } from '../src/core/types.ts';
import { createTrack, project } from '../src/race/track.ts';
import { STEP, createRace, step, type Commands } from '../src/race/sim.ts';
import { createAi } from '../src/race/ai.ts';

const track = createTrack();
const driver = newSave().career.driver;
const enter = (build: CarBuild, laps = 2) => createRace({ format: { kind: 'sprint', laps, trackId: track.id }, cars: [{ teamId: 't', driverId: 'player', build }], drivers: [driver], seed: 1 }, track);
function run(build: CarBuild, a: Approach, d: DriverProfile = driver, ride?: RideHeight) {
  const r = enter(build), ai = createAi(d), c = r.cars[0];
  let top = 0;
  while (!c.finished && r.time < 240) { const cmd = ai(r, c, a, STEP); step(r, [ride ? { ...cmd, ride } : cmd]); top = Math.max(top, Math.hypot(c.vx, c.vz)); assert.ok(Number.isFinite(c.x + c.y + c.z)); }
  const n = (k: string) => r.events.filter((e) => e.kind === k).length;
  return { done: c.finished, time: r.time, best: Math.min(...c.lapTimes), top, walls: n('wall'), spins: n('spin'), jumps: n('airborne'), bottomed: n('bottomed') };
}

test('track never overlaps itself and has no impossibly tight corner', () => {
  const s = track.samples;
  for (let i = 0; i < s.length; i += 2) for (let j = 0; j < s.length; j += 2) {
    const along = Math.min(Math.abs(s[i].s - s[j].s), track.length - Math.abs(s[i].s - s[j].s));
    if (along > 90) assert.ok(Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z) > track.half * 2 + 3, `overlap ${s[i].s} ${s[j].s}`);
  }
  assert.ok(Math.max(...s.map((p) => Math.abs(p.k))) < 1 / 20);
  assert.ok(Math.abs(project(track, s[50].x, s[50].z).lat) < 0.01);
});
test('AI finishes cleanly in every example car with every approach', () => {
  console.log('lap length', track.length.toFixed(0), 'max curvature radius', (1 / Math.max(...track.samples.map((p) => Math.abs(p.k)))).toFixed(0));
  for (const p of PRESETS) for (const a of ['aggressive', 'balanced', 'defensive'] as const) {
    const o = run(p.build, a); console.log(p.id, a, JSON.stringify(o, (_, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)));
    assert.ok(o.done, `${p.id} ${a} did not finish`); assert.ok(o.walls <= 4, `${p.id} ${a} walls ${o.walls}`); assert.ok(o.jumps >= 2);
  }
});
test('approach and driver ability change the driving', () => {
  const car = PRESETS[2].build;
  assert.ok(run(car, 'aggressive').time < run(car, 'defensive').time);
  const rookie = { ...driver, pace: 0.4, racecraft: 0.2 };
  assert.ok(run(car, 'aggressive', rookie).time > run(car, 'aggressive').time);
});
test('lower ride height bottoms out harder on jumps than high', () => {
  const car = PRESETS[0].build, low = run(car, 'balanced', driver, 'low'), med = run(car, 'balanced', driver, 'medium'), high = run(car, 'balanced', driver, 'high');
  console.log('bottomed low/med/high', low.bottomed, med.bottomed, high.bottomed);
  assert.ok(low.bottomed > high.bottomed);
});
test('reverse, spins and recovery work; runs are repeatable', () => {
  const drive = (r: ReturnType<typeof enter>, cmd: Commands, seconds: number) => { for (let i = 0; i < seconds * 60; i++) step(r, [cmd]); };
  const r = enter(PRESETS[0].build), c = r.cars[0], start = c.progress;
  drive(r, { steer: 0, throttle: -1, ride: 'medium' }, 5); assert.ok(c.progress < start - 5, 'reversed');
  c.heading += Math.PI; c.vx = c.vz = 0; const ai = createAi(driver);
  for (let i = 0; i < 60 * 12; i++) step(r, [ai(r, c, 'balanced', STEP)]); assert.ok(c.progress > start + 100, `recovered ${c.progress - start}`);
  const a = enter(PRESETS[0].build), b = enter(PRESETS[0].build);
  for (const x of [a, b]) for (let i = 0; i < 900; i++) step(x, [{ steer: Math.sin(i / 40), throttle: 1, ride: 'low' }]);
  assert.deepEqual(a.cars[0], b.cars[0]);
});
