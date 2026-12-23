import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRevs, engineVoice } from '../src/app/audio.ts';
import { ENGINE_MODELS } from '../src/core/models.ts';

test('engine stats decide the sound: heavy shove is muscle car, long legs are race V6', () => {
  const m = (id: keyof typeof ENGINE_MODELS) => engineVoice(ENGINE_MODELS[id]).muscle;
  for (const id of ['bulldog', 'cyclone', 'salvage', 'arc'] as const) assert.ok(m(id) > 0.8, `${id} ${m(id)}`);
  for (const id of ['stiletto', 'lance', 'zephyr', 'gale'] as const) assert.ok(m(id) < 0.3, `${id} ${m(id)}`);
});

test('revs climb through the gears and fall back when slowing', () => {
  const revs = createRevs(0, 1, 80), dt = 1 / 30;
  let gear = 0, ups = 0, high = 0;
  for (let v = 0; v <= 78; v += 0.2) { const r = revs(v, 1, dt); if (r.gear > gear) ups++; gear = r.gear; high = Math.max(high, r.rpm); assert.ok(r.rpm >= 0 && r.rpm <= 1.001); }
  assert.ok(ups >= 5 && gear >= 5, `${ups} shifts`);
  assert.ok(high > 0.9);
  for (let v = 78; v >= 0; v -= 0.5) gear = revs(v, 0, dt).gear;
  assert.equal(gear, 0);
});
