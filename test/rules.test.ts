import test from 'node:test';
import assert from 'node:assert/strict';
import { PANELS, PRESETS, emitterLayout, newSave, nextRide, parseSave } from '../src/core/build.ts';
import { emitterSide, grind, newDamage } from '../src/race/damage.ts';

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

// ---- camera chase point ---------------------------------------------------------------------
import { startChase, stepChase } from '../src/app/chase.ts';
test('camera chase point: no lag on a straight, a small bounded lag through a fast corner, and no catching up after a jump', () => {
  const dt = 1 / 60, car = { x: 0, z: 0, vx: 0, vz: 60 }, ch = startChase(0, 0, 0, 60); let straight = 0, corner = 0;
  for (let i = 0; i < 300; i++) { car.z += car.vz * dt; stepChase(ch, car, 60, 1.4, dt); straight = Math.max(straight, Math.hypot(car.x - ch.x, car.z - ch.z)); }
  assert.ok(straight < 0.05, `straight-line lag ${straight}`);
  let ang = 0; for (let i = 0; i < 180; i++) { ang += 0.6 * dt; car.vx = 60 * Math.sin(ang); car.vz = 60 * Math.cos(ang); car.x += car.vx * dt; car.z += car.vz * dt; stepChase(ch, car, 60, 1.4, dt); corner = Math.max(corner, Math.hypot(car.x - ch.x, car.z - ch.z)); }
  assert.ok(corner > 0.8 && corner < 4, `corner offset ${corner.toFixed(2)} m`); // noticeable, never floaty
  car.x += 500; stepChase(ch, car, 60, 1.4, dt); assert.ok(Math.hypot(car.x - ch.x, car.z - ch.z) < 1e-9);
});

test('emitter sides agree everywhere: the model, the damage rules and the paper doll all put even indices on the car\'s right', () => {
  // a car heading +z has +x on its LEFT, so the right-hand emitters are the ones at model -x
  for (let n = 4; n <= 8; n++) emitterLayout(n as 4).forEach(([sx], i) => assert.equal(sx, emitterSide(i, n), `n=${n} i=${i}`));
  // wearing the car's right side (negative contact lat, the side the sim calls -lat) must hurt an emitter that is drawn on the right
  for (const n of [4, 6, 8] as const) {
    const d = newDamage({ ...PRESETS[0].build, emitters: n }); grind(d, -1, 1.5, 5);
    const worst = d.em.indexOf(Math.min(...d.em)); assert.ok(emitterLayout(n)[worst][0] < 0, `n=${n}: the hurt emitter is on the right`);
  }
});
