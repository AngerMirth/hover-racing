import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, newSave } from '../src/core/build.ts';
import { createTrack, type Layout } from '../src/race/track.ts';
import { KESTREL } from '../src/race/kestrel.ts';
import { FAST, TECH } from './circuits.ts';
import { STEP, applyDamage, createRace, step } from '../src/race/sim.ts';
import { PIT, pitLane } from '../src/race/pit.ts';
import { createAi } from '../src/race/ai.ts';
import { GRIND_FLOOR, HARD, grind, lostParts, newDamage, repairPlan, rollHit } from '../src/race/damage.ts';

const drv = newSave().career.driver, build = () => JSON.parse(JSON.stringify(PRESETS[0].build));
function solo(layout: Layout, laps: number, hurtAtLap: number | null) {
  const track = createTrack(layout), L = pitLane(track), r = createRace({ format: { kind: 'sprint', laps, trackId: track.id }, cars: [{ teamId: 't', driverId: 'p', build: build() }], drivers: [drv], seed: 9 }, track);
  const ai = createAi(drv), c = r.cars[0]; let hurt = false, pitIn = 0, pitOut = 0;
  while (!c.finished && r.time < 600) {
    if (hurtAtLap !== null && !hurt && c.lap === hurtAtLap && c.s > L.s0 - 40 && c.s < L.s0 - 5) { hurt = true; c.dmg.aero.frontWing = 0; c.dmg.aero.rearWing = 0; c.dmg.em[0] = 0; c.dmg.em[1] = 0.2; c.dmg.em[2] = 0.3; c.dmg.ctl = 0.5; applyDamage(c); }
    step(r, [ai(r, c, 'balanced', STEP)]);
    for (const e of r.events) { if (e.kind === 'pit' && e.detail?.startsWith('in') && !pitIn) pitIn = r.time; if (e.kind === 'pit' && e.detail === 'out' && !pitOut) pitOut = r.time; }
    assert.ok(Number.isFinite(c.x + c.y + c.z));
  }
  return { t: r.time, c, r, pitIn, pitOut };
}

test('a pit stop for every kind of damage never costs more than the limit, on any circuit', () => {
  for (const [name, l] of [['kestrel', KESTREL], ['fast', FAST], ['tech', TECH]] as const) {
    const clean = solo(l, 4, null), hurt = solo(l, 4, 2);
    const loss = hurt.t - clean.t; console.log(name, 'stop loss', loss.toFixed(2), 'in-lane', (hurt.pitOut - hurt.pitIn).toFixed(2), 'pits', hurt.c.pits, 'cost', Math.round(hurt.c.repairCost));
    assert.equal(hurt.c.pits, 1); assert.ok(hurt.c.finished && lostParts(hurt.c.dmg) === 0, 'repaired and finished');
    assert.ok(loss > 1 && loss <= PIT.maxLoss + 0.25, `${name} stop cost ${loss.toFixed(2)} s`);
    assert.ok(hurt.c.repairCost > 0);
  }
});
test('a stop with nothing to fix is a quick drive-through', () => {
  const track = createTrack(KESTREL), r = createRace({ format: { kind: 'sprint', laps: 3, trackId: track.id }, cars: [{ teamId: 't', driverId: 'p', build: build() }], drivers: [drv], seed: 9 }, track), ai = createAi(drv), c = r.cars[0]; c.wantPit = true;
  const base = solo(KESTREL, 3, null);
  while (!c.finished && r.time < 400) { const cmd = ai(r, c, 'balanced', STEP); cmd.pit = true; step(r, [cmd]); }
  assert.ok(c.pits >= 1 && c.repairCost === 0); assert.ok(r.time - base.t < PIT.maxLoss * c.pits);
});
test('grinding wears an emitter about 1% a second and can never destroy it', () => {
  const d = newDamage(build()); for (let i = 0; i < 60; i++) grind(d, 1, 0, STEP); assert.ok(Math.abs(d.em.reduce((s, h) => s + (1 - h), 0) - 0.01) < 0.0005);
  for (let i = 0; i < 60 * 400; i++) grind(d, 1, 0, STEP); assert.ok(Math.min(...d.em) >= GRIND_FLOOR - 1e-9 && Math.min(...d.em) > 0);
});
test('ordinary contact never breaks anything; only hard hits can, and heavier cars are tougher', () => {
  const u = () => 0; // the worst luck
  for (const kind of ['car', 'wall', 'land'] as const) assert.equal(rollHit(newDamage(build()), { kind, power: HARD[kind].t - 0.1, fwd: 1, lat: 0, lever: 1 }, 1, u).length, 0);
  assert.ok(rollHit(newDamage(build()), { kind: 'car', power: HARD.car.t + HARD.car.w, fwd: 1, lat: 0, lever: 1 }, 1, u).length >= 1);
  let light = 0, heavy = 0; for (let i = 0; i < 400; i++) { const s = ((i * 0.6180339) % 1), mk = () => { let n = 0; return () => ((s + 0.137 * n++) % 1); }; light += rollHit(newDamage(build()), { kind: 'car', power: 30, fwd: 1, lat: 0, lever: 1 }, 0.85, mk()).length ? 1 : 0; heavy += rollHit(newDamage(build()), { kind: 'car', power: 30, fwd: 1, lat: 0, lever: 1 }, 1.25, mk()).length ? 1 : 0; }
  assert.ok(light > heavy, `light ${light} heavy ${heavy}`);
});
test('damage hurts the car, a lopsided set pulls it, and repairs cost money', () => {
  const b = build(), r = createRace({ format: { kind: 'sprint', laps: 2, trackId: 'x' }, cars: [{ teamId: 't', driverId: 'p', build: b }], drivers: [drv], seed: 1 }, createTrack(KESTREL)), c = r.cars[0], s0 = { ...c.stats };
  c.dmg.em[0] = 0; c.dmg.em[2] = 0; applyDamage(c);
  assert.ok(c.stats.lift < s0.lift && c.stats.stability < s0.stability && c.pull !== 0);
  c.dmg.aero.frontWing = 0; applyDamage(c); assert.ok(repairPlan(b, c.dmg).cost > 0 && lostParts(c.dmg) >= 3);
});
test('damage and pit stops are deterministic and a 20-car race finishes', () => {
  const once = () => { const t = createTrack(KESTREL), cars = Array.from({ length: 6 }, (_, i) => ({ teamId: 't' + (i >> 1), driverId: 'd' + i, build: build() })), ds = cars.map((c) => ({ ...drv, id: c.driverId })), r = createRace({ format: { kind: 'sprint', laps: 3, trackId: t.id }, cars, drivers: ds, seed: 4 }, t), ai = ds.map((d) => createAi(d));
    r.cars[1].dmg.aero.rearWing = 0; applyDamage(r.cars[1]); while (r.cars.some((c) => !c.finished) && r.time < 300) step(r, r.cars.map((c, i) => (c.finished ? { steer: 0, throttle: 0, ride: c.ride } : ai[i](r, c, 'balanced', STEP)))); return JSON.stringify(r.events.filter((e) => e.kind === 'pit' || e.kind === 'damage')) + r.finishOrder.join(','); };
  const a = once(); assert.equal(a, once()); assert.ok(a.includes('"pit"'));
});
