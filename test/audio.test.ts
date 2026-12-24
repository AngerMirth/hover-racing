import { strike, crumble, CONCRETE, HITS, ownTone, rivalNote, engineMix, engineNote, TOP_NOTE, turbineCurve } from '../src/app/recorded.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capRevs, revCeiling, cornerCut, launchRevs, EARSHOT, giveWay, ownPitch, rivalReach, createRevs, doppler, engineVoice, firing, pulling, roadRevs, spoolNote, thrusterNote } from '../src/app/audio.ts';
import { ENGINE_MODELS } from '../src/core/models.ts';

test('engine stats decide the sound: heavy shove is muscle car, long legs are race V6', () => {
  const m = (id: keyof typeof ENGINE_MODELS) => engineVoice(ENGINE_MODELS[id]).muscle;
  for (const id of ['bulldog', 'cyclone', 'salvage', 'arc'] as const) assert.ok(m(id) > 0.8, `${id} ${m(id)}`);
  for (const id of ['stiletto', 'lance', 'zephyr', 'gale'] as const) assert.ok(m(id) < 0.3, `${id} ${m(id)}`);
});

test('revs answer the throttle, and a corner eases them off a little, gradually', () => {
  const revs = createRevs(1), dt = 1 / 30, run = (throttle: number, cut: number, secs: number) => { let r = 0; for (let t = 0; t < secs; t += dt) r = revs(throttle, cut, dt); return r; };
  const flat = run(1, 0, 1.5), lock = cornerCut(1, 0);
  assert.ok(flat > 0.8, `${flat}`);
  assert.ok(run(1, lock, 0.2) > flat - 0.06); // a tap on the stick hardly shows
  const corner = run(1, lock, 2);
  assert.ok(corner < flat - 0.1 && corner > flat - 0.25, `${corner}`); // a long hard corner: clearly eased, nowhere near idle
  assert.ok(cornerCut(0.3, 0) < lock / 2);
  assert.ok(run(0, 0, 2) < 0.2);
  assert.ok(run(-1, 0, 1) < 0.2); // braking is no more power than lifting
});

test('car pitches stay low: high notes hurt', () => {
  assert.ok(firing(false, 1) < 280, `${firing(false, 1)}`); // the race V6 flat out
  assert.ok(firing(true, 1) < 270);
  assert.ok(thrusterNote(1, 1) < 300, `${thrusterNote(1, 1)}`);
  assert.ok(firing(false, 0.88) > firing(true, 0.88)); // the race engine still tops the big block
  assert.ok(firing(true, 0.14) > 75 && firing(true, 0.88) > 220); // a big block at speed must not sound like it is idling
  assert.equal(pulling(0.14), 0);
  assert.equal(pulling(0.88), 1);
});

test('a passing car bends up as it closes and down as it goes, within limits', () => {
  assert.ok(doppler(10) > 1 && doppler(-10) < 1);
  assert.equal(doppler(0), 1);
  assert.ok(doppler(500) <= 1.2 && doppler(-500) >= 0.82);
});

test('flipped: the turbine stays low however hard it is revved, and road revs climb quickly from a standstill', () => {
  assert.ok(spoolNote(5, 1, 1) < 320);
  assert.ok(spoolNote(1, 0.5, 0) > spoolNote(0, 0.5, 0) * 1.6);
  assert.ok(roadRevs(0) < 0.2 && roadRevs(0.3) > 0.4 && roadRevs(1) <= 0.9);
});

test('engines on road speed still rev on the line, and a corner at pace does not sag', () => {
  assert.ok(launchRevs(0.88, 0.14, 0) > 0.85);
  assert.equal(launchRevs(0.88, 0.75, 55), 0.75);
  assert.equal(launchRevs(0.2, 0.75, 55), 0.75);
  assert.equal(launchRevs(0.14, 0.14, 0), 0.14);
});

test('a pedal held down on the line leaves the engine room to climb with speed', () => {
  assert.ok(capRevs(0.88, 0) < 0.55 && capRevs(0.88, 0) > 0.45);
  assert.ok(capRevs(0.88, 0.5) > capRevs(0.88, 0.2) && capRevs(0.88, 0.9) === 0.88);
  assert.ok(capRevs(0.6, 0) > capRevs(0.3, 0) && capRevs(0.14, 0) === 0.14); // the throttle is still heard
  for (let i = 1; i <= 100; i++) assert.ok(revCeiling(i / 100) >= revCeiling((i - 1) / 100));
});

test('other cars carry a long way, fade out smoothly, and are each pitched their own way', () => {
  assert.ok(rivalReach(0) <= 1 && rivalReach(30) > 0.3 && rivalReach(80) > 0.1);
  assert.equal(rivalReach(EARSHOT), 0);
  for (let d = 1; d < EARSHOT; d++) assert.ok(rivalReach(d) <= rivalReach(d - 1));
  assert.ok(new Set(['d1', 'd2', 'd3', 'd4', 'd5'].map(ownPitch)).size > 2);
});

test('your engine gives way to a close car only while you are on the power, and never far', () => {
  assert.equal(giveWay(5, 0), 0);
  assert.equal(giveWay(EARSHOT, 1), 0);
  assert.ok(giveWay(5, 1) > 0.35 && giveWay(5, 1) <= 0.45);
  assert.ok(giveWay(60, 1) < giveWay(20, 1));
  assert.ok(['d1', 'd2', 'd3', 'd4', 'd5'].every((id) => ownPitch(id) > 1.2 && ownPitch(id) < 1.55));
});

test('the recorded engine climbs from a burble to the racing note and never past it', () => {
  let last = 0;
  for (let rpm = 0.14; rpm <= 1.06; rpm += 0.05) { const n = engineNote(rpm, 0.5); assert.ok(n >= last && n <= TOP_NOTE); last = n; }
  assert.ok(engineNote(0.14, 1) < 140 && engineNote(0.88, 0) > 430);
  for (let n = 120; n <= 500; n += 20) { const m = engineMix(n), power = m.low ** 2 + m.mid ** 2 + m.high ** 2; assert.ok(Math.abs(power - 1) < 1e-6, `level dips at ${n}`); }
  assert.ok(engineMix(150).low > 0.99 && engineMix(310).high > 0.99);
  // flat out there is one steady loop and nothing to beat against it
  for (let n = 430; n <= TOP_NOTE; n += 5) assert.deepEqual([engineMix(n).mid, engineMix(n).high, engineMix(n).low], [1, 0, 0]);
});

test('the turbine saves half of its climb for the last quarter of the speed', () => {
  assert.ok(Math.abs(turbineCurve(0.75) - 0.5) < 0.01);
  assert.equal(turbineCurve(0), 0); assert.equal(turbineCurve(1), 1);
  for (let f = 0.05; f <= 1; f += 0.05) assert.ok(turbineCurve(f) > turbineCurve(f - 0.05));
});

test('the other cars sing a step below yours and never past your top note, even closing fast', () => {
  const tones = ['d1', 'd2', 'd3', 'd4', 'd5', 'r0', 'r1'].map(ownTone);
  assert.ok(new Set(tones).size > 2 && tones.every((t) => t >= 0.75 && t <= 0.91));
  assert.ok(rivalNote(0.88, 0, 0.9, 1.2) <= TOP_NOTE);
  assert.ok(rivalNote(0.6, 0.5, 0.83, 1) < engineNote(0.6, 0.5));
});

test('each impact is one blow, never one of the last three, and heavy ones are slower and longer', () => {
  let seed = 1; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const p of [0.2, 0.6, 1.2]) {
    const recent: (keyof typeof HITS)[] = [], used = new Set<string>(), shapes = new Set<string>();
    for (let i = 0; i < 60; i++) { const h = strike(p, rand, recent); assert.ok(!recent.slice(-3).includes(h.name)); recent.push(h.name); used.add(h.name); shapes.add(`${h.rate.toFixed(3)} ${h.length.toFixed(3)}`); assert.ok(h.length <= HITS[h.name].secs / h.rate + 1e-9 || h.length === 0.14); }
    assert.equal(used.size, 6); assert.ok(shapes.size > 55);
  }
  const mean = (p: number, f: (h: ReturnType<typeof strike>) => number) => { let t = 0; for (let i = 0; i < 300; i++) t += f(strike(p, rand, [])); return t / 300; };
  assert.ok(mean(1.2, (h) => h.rate) < mean(0.2, (h) => h.rate) - 0.15);
  assert.ok(mean(1.2, (h) => h.length) > mean(0.2, (h) => h.length) * 2);
});

test('concrete crumbles briefly at a touch and right out in a big wall hit', () => {
  let seed = 3; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mean = (p: number) => { let t = 0; for (let i = 0; i < 300; i++) t += crumble(p, rand).length; return t / 300; };
  assert.ok(mean(1.3) > mean(0.2) * 2.5);
  for (let i = 0; i < 100; i++) { const c = crumble(1.3, rand); assert.ok(c.length <= CONCRETE[c.name].secs / c.rate + 1e-9); }
  assert.equal(new Set(Array.from({ length: 40 }, () => crumble(0.6, rand).name)).size, 2);
});
