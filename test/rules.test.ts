import test from 'node:test';
import assert from 'node:assert/strict';
import { PANELS, PRESETS, emitterLayout, newSave, nextRide, parseSave } from '../src/core/build.ts';

test('emitter layouts are mirrored for every count', () => {
  for (const n of [4, 5, 6, 7, 8] as const) {
    const l = emitterLayout(n); assert.equal(l.length, n);
    for (const [x, z] of l) assert.ok(l.some(([a, b]) => a === -x && b === z), `${n} emitters`);
  }
});
test('wider engine layouts give less side protection', () => {
  assert.ok(PANELS.stacked.sideProtection > PANELS.central.sideProtection && PANELS.central.sideProtection > PANELS.spaced.sideProtection);
  assert.equal(PANELS.spaced.panels, 'none'); assert.ok(PANELS.spaced.hood && !PANELS.stacked.hood && !PANELS.central.hood);
});
test('ride height cycles through three presets', () => assert.equal(nextRide(nextRide(nextRide('low'))), 'low'));
test('saves round-trip, reject junk and hold no race state', () => {
  const s = newSave(); assert.deepEqual(parseSave(JSON.stringify(s)), s);
  for (const p of PRESETS) { s.career.team.entries[0].build = p.build; assert.ok(parseSave(JSON.stringify(s)), p.id); }
  assert.equal(parseSave('{"version":1}'), null); assert.equal(parseSave('nonsense'), null);
  assert.ok(!('race' in s)); assert.equal(s.career.team.entries.length, 1);
});
