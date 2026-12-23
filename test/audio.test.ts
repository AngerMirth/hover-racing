import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cornerCut, createRevs, engineVoice, firing, thrusterNote } from '../src/app/audio.ts';
import { ENGINE_MODELS } from '../src/core/models.ts';

test('engine stats decide the sound: heavy shove is muscle car, long legs are race V6', () => {
  const m = (id: keyof typeof ENGINE_MODELS) => engineVoice(ENGINE_MODELS[id]).muscle;
  for (const id of ['bulldog', 'cyclone', 'salvage', 'arc'] as const) assert.ok(m(id) > 0.8, `${id} ${m(id)}`);
  for (const id of ['stiletto', 'lance', 'zephyr', 'gale'] as const) assert.ok(m(id) < 0.3, `${id} ${m(id)}`);
});

test('revs answer the throttle and a hard corner, with no gears', () => {
  const revs = createRevs(1), dt = 1 / 30, run = (throttle: number, cut: number, secs: number) => { let r = 0; for (let t = 0; t < secs; t += dt) r = revs(throttle, cut, dt); return r; };
  const flat = run(1, 0, 1.5);
  assert.ok(flat > 0.8, `${flat}`);
  const corner = run(1, cornerCut(1, 0), 1.5);
  assert.ok(corner < flat - 0.3 && corner > 0.3, `${corner}`);
  assert.ok(run(0, 0, 1.5) < 0.2);
  assert.ok(run(-1, 0, 1) < 0.2); // braking is no more power than lifting
  assert.equal(cornerCut(0.3, 0), 0); // a gentle turn costs nothing
});

test('car pitches stay low: high notes hurt', () => {
  assert.ok(firing(false, 1) < 280, `${firing(false, 1)}`); // the race V6 flat out
  assert.ok(firing(true, 1) < 200);
  assert.ok(thrusterNote(1, 1) < 300, `${thrusterNote(1, 1)}`);
  assert.ok(firing(false, 0.88) > firing(true, 0.88) * 1.3); // the two still sit apart
});
