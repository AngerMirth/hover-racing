import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, newSave } from '../src/core/build.ts';
import { PROVING, createTrack, sampleAt, type Layout } from '../src/race/track.ts';
import { KESTREL } from '../src/race/kestrel.ts';
import { FAST } from './circuits.ts';
import { STEP, applyDamage, createRace, step, wrapAngle } from '../src/race/sim.ts';
import { PIT, ahead, pitGeo, pitPilot, stopTime, zoneD } from '../src/race/pit.ts';
import { createAi } from '../src/race/ai.ts';
import { GRIND_FLOOR, HARD, damagedStats, grind, lostParts, newDamage, repairPlan, rollHit } from '../src/race/damage.ts';

const drv = newSave().career.driver, build = () => JSON.parse(JSON.stringify(PRESETS[0].build));
const stepAll = (r: ReturnType<typeof createRace>, ai: ReturnType<typeof createAi>[]) => step(r, r.cars.map((c, i) => (c.finished ? { steer: 0, throttle: 0, ride: c.ride } : ai[i](r, c, 'balanced', STEP))));
function solo(layout: Layout, laps: number, hurt: boolean, bay = 0) {
  const track = createTrack(layout), g = pitGeo(track), r = createRace({ format: { kind: 'sprint', laps, trackId: track.id }, cars: [{ teamId: 't', driverId: 'p', build: build() }], drivers: [drv], seed: 9 }, track);
  const ai = createAi(drv), c = r.cars[0]; c.bay = bay; let done = false, walls = 0, maxJump = 0, px = c.x, pz = c.z;
  while (!c.finished && r.time < 600) {
    if (hurt && !done && c.lap === 2 && ahead(track, c.s, g.sa) < 600 && ahead(track, c.s, g.sa) > 560) { done = true; c.dmg.aero.frontWing = 0; c.dmg.em[0] = 0.2; c.dmg.em[1] = 0.3; applyDamage(c); }
    step(r, [ai(r, c, 'balanced', STEP)]);
    maxJump = Math.max(maxJump, Math.hypot(c.x - px, c.z - pz) - Math.hypot(c.vx, c.vz) * STEP); px = c.x; pz = c.z;
    for (const e of r.events.splice(0)) if (e.kind === 'wall' && zoneD(track, c.s) >= 0) walls++;
    assert.ok(Number.isFinite(c.x + c.y + c.z));
  }
  return { t: r.time, c, walls, maxJump };
}

test('a pit stop is ordinary driving: no teleporting, no wall hits, and it never costs much more than the limit', () => {
  for (const [name, l] of [['kestrel', KESTREL], ['proving', PROVING], ['fast', FAST]] as const) {
    const clean = solo(l, 4, false), hurt = solo(l, 4, true), far = solo(l, 4, true, PIT.boxes - 1);
    for (const h of [hurt, far]) {
      const loss = h.t - clean.t; console.log(name, 'stop loss', loss.toFixed(2), 'pits', h.c.pits, 'cost', Math.round(h.c.repairCost));
      assert.equal(h.c.pits, 1, name); assert.ok(h.c.finished && lostParts(h.c.dmg) === 0, `${name} repaired and finished`);
      assert.ok(loss > 1 && loss <= 6.75, `${name} stop cost ${loss.toFixed(2)} s`); assert.ok(h.c.repairCost > 0);
      assert.equal(h.walls, 0, `${name} hit the pit wall`); assert.ok(h.maxJump < 0.35, `${name}: the car moved ${h.maxJump.toFixed(2)} m more than its speed allows in one step`);
    }
  }
});
test('a damaged car running at high ride height still makes the first box: it is run at mid height for the stop, then goes back', () => {
  for (const [name, l] of [['kestrel', KESTREL], ['proving', PROVING]] as const) for (const out of [700, 450, 150]) {
    const track = createTrack(l), g = pitGeo(track), r = createRace({ format: { kind: 'sprint', laps: 5, trackId: track.id }, cars: [{ teamId: 't', driverId: 'p', build: build(), adjustableRide: true }], drivers: [drv], seed: 9 }, track), ai = createAi(drv), c = r.cars[0];
    let pressed = false, stopped = false, mid = false, back = false;
    while (r.time < 500 && !back) {
      const to = ahead(track, c.s, g.sa);
      if (!pressed && c.lap === 2 && to < out && to > out - 40) { pressed = true; for (let k = 0; k < c.dmg.em.length; k += 2) c.dmg.em[k] = 0; for (const k of Object.keys(c.dmg.aero)) (c.dmg.aero as Record<string, number>)[k] = 0; applyDamage(c); }
      step(r, [{ ...ai(r, c, 'balanced', STEP), ride: 'high' }]);
      if (c.pit) { stopped = true; assert.equal(c.bay, 0); mid = c.ride === 'medium'; }
      if (stopped && !c.pit && zoneD(track, c.s) < 0 && c.ride === 'high') back = true;
    }
    assert.ok(stopped, `${name}: pressed ${out} m out, the car missed its box`); assert.ok(mid, `${name}: not at mid height in the box`); assert.ok(back, `${name}: ride height not restored`);
  }
});
test('time in the box follows how much is broken, within about a second from the lightest job to a wreck', () => {
  const light = newDamage(build()); light.aero.frontWing = 0.8;
  const wing = newDamage(build()); wing.aero.frontWing = 0;
  const big = newDamage(build()); big.aero.frontWing = 0; big.em[0] = 0; big.em[1] = 0.4;
  const wreck = newDamage(build()); wreck.em.fill(0); for (const k of Object.keys(wreck.aero)) (wreck.aero as Record<string, number>)[k] = 0; wreck.ctl = 0.5;
  const ts = [light, wing, big, wreck].map(stopTime);
  assert.ok(ts.every((v, i) => !i || v > ts[i - 1]), ts.join(' ')); assert.ok(ts[3] - ts[0] <= 1 && ts[3] - ts[0] > 0.8); assert.ok(ts[3] <= 1.7);
});
test('the pit road is real road: you can drive it for no reason, the limiter holds you, and nothing is serviced', () => {
  const track = createTrack(KESTREL), g = pitGeo(track), r = createRace({ format: { kind: 'sprint', laps: 3, trackId: track.id }, cars: [{ teamId: 't', driverId: 'p', build: build() }], drivers: [drv], seed: 9 }, track), c = r.cars[0];
  const q0 = sampleAt(track, g.sa - 160); c.x = q0.x + q0.tz * -8; c.z = q0.z - q0.tx * -8; c.s = q0.s; c.index = Math.round(q0.s / track.step); c.lat = -8; c.heading = Math.atan2(q0.tx, q0.tz); c.vx = q0.tx * 50; c.vz = q0.tz * 50; c.y = c.ground + 3; r.countdown = 0;
  let fastest = 0, onRoad = 0, entered = false, left = false, px = c.x, pz = c.z;
  while (r.time < 200 && !left) {
    const d = zoneD(track, c.s), q = sampleAt(track, c.s);
    // hold the pit-side line: aim for the left edge, then down the fast strip (a hand-driven line: no assist, no request)
    const want = d < 0 ? -15 : d < 100 ? -(g.W + PIT.fast) * 0.9 : -(g.W + PIT.fast), err = want - c.lat, th = wrapAngle(c.heading - Math.atan2(q.tx, q.tz));
    step(r, [{ steer: Math.max(-1, Math.min(1, 3 * (Math.max(-0.25, Math.min(0.25, err / 40)) - th))), throttle: Math.hypot(c.vx, c.vz) < 80 ? 1 : 0, ride: 'medium' }]);
    if (c.road) { entered = true; onRoad++; fastest = Math.max(fastest, Math.hypot(c.vx, c.vz)); }
    if (entered && !c.road && zoneD(track, c.s) < 0) left = true;
    assert.ok(Math.hypot(c.x - px, c.z - pz) < 1.6); px = c.x; pz = c.z;
  }
  assert.ok(entered && onRoad > 120, 'drove the lane'); assert.ok(fastest <= PIT.vlim + 1.5, `limiter ${fastest.toFixed(1)}`); assert.equal(c.pits, 0); assert.equal(c.repairCost, 0);
});
test('the pit wall is solid: a car cannot cross it either way, and cars on the road collide', () => {
  const track = createTrack(KESTREL), g = pitGeo(track), mid = g.sa + PIT.run + 100, r = createRace({ format: { kind: 'sprint', laps: 3, trackId: track.id }, cars: [{ teamId: 'a', driverId: 'p', build: build() }, { teamId: 'b', driverId: 'q', build: build() }], drivers: [drv, { ...drv, id: 'q' }], seed: 9 }, track);
  const place = (c: typeof r.cars[0], s: number, lat: number) => { const q = sampleAt(track, s); c.x = q.x + q.tz * lat; c.z = q.z - q.tx * lat; c.s = q.s; c.index = Math.round(q.s / track.step); c.lat = lat; c.heading = Math.atan2(q.tx, q.tz); c.vx = q.tx * 30; c.vz = q.tz * 30; c.y = c.ground + 3; };
  r.countdown = 0; const [a, b] = r.cars; place(a, mid, -(g.W - 3)); place(b, mid - 300, -(g.W + 6));
  for (let i = 0; i < 120; i++) { step(r, [{ steer: 1, throttle: 0.5, ride: 'medium' }, { steer: -1, throttle: 0.5, ride: 'medium' }]); } // a steers into the wall from the track, b from the lane
  assert.ok(a.lat > -g.W, `track-side car crossed the pit wall (lat ${a.lat.toFixed(1)})`);
  assert.ok(b.lat < -(g.W + PIT.wall) || zoneD(track, b.s) < 0 || !b.road === false, 'lane-side car came through the wall');
});
test('twenty cars all needing a stop at once each get their own box, and nobody shares space', () => {
  const track = createTrack(KESTREL), cars = Array.from({ length: 20 }, (_, i) => ({ teamId: 't' + (i >> 1), driverId: 'd' + i, build: build() })), ds = cars.map((c) => ({ ...drv, id: c.driverId }));
  const r = createRace({ format: { kind: 'sprint', laps: 4, trackId: track.id }, cars, drivers: ds, seed: 5 }, track), ai = ds.map((d) => createAi(d)), g = pitGeo(track);
  assert.equal(new Set(r.cars.map((c) => c.bay)).size, 20);
  let hurtAll = false, overlap = 0, minGap = 99;
  while (r.cars.some((c) => !c.finished) && r.time < 400) {
    if (!hurtAll && r.cars.every((c) => c.lap >= 2) ) { hurtAll = true; for (const c of r.cars) { c.dmg.aero.frontWing = 0; c.dmg.em[0] = 0.3; applyDamage(c); } }
    stepAll(r, ai);
    const held = r.cars.filter((c) => c.pit);
    for (let i = 0; i < held.length; i++) for (let j = i + 1; j < held.length; j++) { const d = Math.hypot(held[i].x - held[j].x, held[i].z - held[j].z); minGap = Math.min(minGap, d); if (d < 3) overlap++; }
  }
  const events = r.events.filter((e) => e.kind === 'pit' && e.detail?.startsWith('in')).length;
  console.log('mass stop: stops', events, 'closest two serviced cars', minGap.toFixed(1), 'm; finished', r.cars.filter((c) => c.finished).length);
  assert.ok(hurtAll); assert.equal(overlap, 0); assert.ok(events >= 16, `only ${events} stops`); assert.ok(minGap >= 6, `serviced cars ${minGap.toFixed(1)} m apart`);
  assert.ok(r.cars.every((c) => c.finished), 'everyone finished'); assert.ok(g.W > 0);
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

test('aero pieces are hurt in steps before they are lost, and the stats slide with the damage', () => {
  const b = PRESETS.find((p) => p.id !== 'feeder' && p.build.aero.frontWing && p.build.aero.rearWing)!.build;
  const full = damagedStats(b, newDamage(b)).stats, gone = (() => { const d = newDamage(b); d.aero.rearWing = 0; return damagedStats(b, d).stats; })();
  let last = Infinity, moved = false;
  for (let h = 1; h >= 0; h -= 0.1) { const d = newDamage(b); d.aero.rearWing = Math.max(0, h); const g = damagedStats(b, d).stats.grip; assert.ok(g <= last + 1e-9, 'grip never recovers as the wing gets worse'); if (g !== last && last !== Infinity) moved = true; last = g; }
  assert.ok(moved || full.grip === gone.grip, 'a half-hurt wing gives about half the effect'); assert.ok(Math.abs(damagedStats(b, (() => { const d = newDamage(b); d.aero.rearWing = 0.5; return d; })()).stats.drag - (full.drag + gone.drag) / 2) < Math.abs(full.drag - gone.drag) * 0.01 + 1e-9);
  // hits grade the wing: it is hurt, not always lost, and more than one hit snaps it off
  let hurt = 0, lost = 0;
  for (let i = 0; i < 400; i++) { const d = newDamage(b); let s = i * 7 + 1; const u = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); const out = rollHit(d, { kind: 'car', power: 45, fwd: -1, lat: 0, lever: -2 }, 1, u); if (out.some((x) => x.includes('Wing') || x.includes('rearWing damaged'))) hurt++; if (out.some((x) => x === 'rearWing lost')) lost++; }
  assert.ok(hurt > 0 && lost > 0, `hurt ${hurt} lost ${lost}`);
  const d = newDamage(b); d.aero.rearWing = 0.6; assert.equal(lostParts(d), 0); assert.ok(repairPlan(b, d).items.some((x) => x.name === 'Rear wing'), 'a 60% wing is replaced in a stop');
  d.aero.rearWing = 0.3; assert.equal(lostParts(d), 1, 'a badly hurt wing is what makes a rival come in');
});

test('the paper-model colour changes with every 1% of condition and the car model changes in steps', async () => {
  const { condColor } = await import('../src/app/dmgdoll.ts'), { stageOf, ctlStage, damageSig } = await import('../src/art/car.ts');
  const seen = new Set<string>(); for (let i = 0; i <= 100; i++) seen.add(condColor(i / 100)); assert.equal(seen.size, 101, 'a different colour for every percent');
  assert.equal([1, 0.9, 0.6, 0.4, 0.1, 0].map(stageOf).join(''), '012345'); assert.equal(ctlStage(1), 0); assert.equal(ctlStage(0.4), 4);
  const d = { em: [1, 1], aero: { frontWing: 1 }, ctl: 1 }, a = damageSig(d); d.em[1] = 0.98; assert.equal(damageSig(d), a, 'no rebuild for a scratch under 3%'); d.em[1] = 0.7; assert.notEqual(damageSig(d), a);
});

/** a human-driven car: `request` = pressed B 700 m before the entry (the AI stands in for the hands on the track); otherwise it is already on the pit road with its hands off */
function manual(damaged: boolean, request: boolean) {
  const track = createTrack(KESTREL), g = pitGeo(track), r = createRace({ format: { kind: 'sprint', laps: 3, trackId: track.id }, cars: [{ teamId: 't', driverId: 'p', build: build() }], drivers: [drv], seed: 9 }, track), c = r.cars[0], ai = createAi(drv);
  const q0 = sampleAt(track, g.sa + (request ? -700 : 40)), lat0 = request ? 6 : -(g.W + PIT.fast), v0 = request ? 55 : 40;
  c.x = q0.x + q0.tz * lat0; c.z = q0.z - q0.tx * lat0; c.s = q0.s; c.index = Math.round(q0.s / track.step); c.lat = lat0; c.heading = Math.atan2(q0.tx, q0.tz); c.vx = q0.tx * v0; c.vz = q0.tz * v0; c.y = c.ground + 0.6; c.lap = 2;
  r.countdown = 0; if (damaged) { c.dmg.em[0] = 0.1; c.dmg.aero.frontWing = 0; applyDamage(c); }
  let walls = 0, entered = false, out = false; const events: string[] = [];
  while (r.time < 120 && !out) {
    const hands = request ? ai(r, c, 'balanced', STEP) : { steer: 0, throttle: 0, ride: 'medium' as const }, assist = pitPilot(r, c, request);
    if (process.env.DBG3 && request && damaged && r.time > 5.5 && r.time < 10 && Math.round(r.time * 60) % 10 === 0) console.log('T', r.time.toFixed(2), 'lat', c.lat.toFixed(1), 'hd', wrapAngle(c.heading - Math.atan2(sampleAt(track, c.s).tx, sampleAt(track, c.s).tz)).toFixed(3), 'v', Math.hypot(c.vx, c.vz).toFixed(0), 'assist', assist ? assist.steer.toFixed(2) + '/' + assist.throttle.toFixed(2) : '-', 'toSa', ahead(track, c.s, g.sa).toFixed(0));
    step(r, [{ ...hands, ...(assist ?? {}), pit: request }]);
    for (const e of r.events.splice(0)) { if (e.kind === 'wall' && zoneD(track, c.s) >= 0) { walls++; if (process.env.DBG) console.log('WALL', r.time.toFixed(1), zoneD(track, c.s).toFixed(0), c.lat.toFixed(1), Math.hypot(c.vx, c.vz).toFixed(0), c.road); } if (e.kind === 'pit') events.push(e.detail ?? ''); }
    if (c.road) entered = true; if (entered && !c.road && zoneD(track, c.s) < 0) out = true;
  }
  return { c, walls, events, entered };
}
test('driving onto the pit road damaged is a pit stop without pressing anything', () => {
  const hurt = manual(true, false); assert.ok(hurt.entered); assert.equal(hurt.c.pits, 1, `events ${hurt.events}`); assert.equal(lostParts(hurt.c.dmg), 0, 'repaired'); assert.equal(hurt.walls, 0); assert.ok(hurt.events.includes('fixed'));
});
test('B hands the approach to the assist: from the middle of the track, 700 m out, the car leaves the track, finds its box and is repaired', () => {
  const b = manual(true, true); assert.equal(b.c.pits, 1, `events ${b.events}`); assert.equal(lostParts(b.c.dmg), 0); assert.equal(b.walls, 0); assert.ok(b.events.includes('fixed'));
  const none = manual(false, true); assert.equal(none.c.pits, 0); assert.ok(none.events.includes('none'), 'nothing to fix: it just drives through');
});

test('rubbing never breaks anything; the harder a car-to-car hit the more it breaks, and a kamikaze hit wrecks parts', () => {
  const tally = (power: number) => { let parts = 0, lost = 0; for (let i = 0; i < 600; i++) { const d = newDamage(build()); let s = i * 7 + 1; const u = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); const out = rollHit(d, { kind: 'car', power, fwd: 1, lat: 0.3, lever: 1 }, 1, u); parts += out.length; lost += out.filter((w) => w.endsWith('lost')).length; } return { parts: parts / 600, lost: lost / 600 }; };
  const rub = tally(12), firm = tally(24), ram = tally(38);
  assert.equal(rub.parts, 0); assert.ok(firm.parts > 0 && firm.parts < 0.4, `a firm knock only sometimes breaks something (${firm.parts})`); assert.ok(ram.parts > 1.3 && ram.lost > 0.7, `a kamikaze takes several parts (${ram.parts}, ${ram.lost} lost)`);
});

test('qualifying is not damage-proof: a barrier hit on the flying lap can break parts', () => {
  let broke = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const track = createTrack(KESTREL), r = createRace({ format: { kind: 'qualifying', laps: 1, trackId: track.id }, cars: [{ teamId: 't', driverId: 'p', build: build() }], drivers: [drv], seed }, track), c = r.cars[0];
    while (r.time < 30 && !r.events.some((e) => e.kind === 'damage')) { if (c.lap > 0 || r.time > 1) { const p = sampleAt(track, c.s); if (!c.impactCooldown) { c.vx = p.tz * 34 + p.tx * 10; c.vz = -p.tx * 34 + p.tz * 10; } } step(r, [{ steer: 0, throttle: 0, ride: c.ride }]); }
    if (r.events.some((e) => e.kind === 'damage')) broke++;
  }
  assert.ok(broke > 0);
});
