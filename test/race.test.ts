import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, newSave } from '../src/core/build.ts';
import type { Approach, CarBuild, DriverProfile, RideHeight } from '../src/core/types.ts';
import { createTrack, project, sampleAt as sampleAtHeading0 } from '../src/race/track.ts';
import { ASSIST, STEP, SWITCH_DELAY, createRace, setRide, step, wrapAngle, type Commands } from '../src/race/sim.ts';
import { createAi } from '../src/race/ai.ts';
import { makeField } from '../src/core/field.ts';
import { ADAPT, rivalPace, paceIndex, updateIndex } from '../src/core/adaptive.ts';
import { parLap } from '../src/race/par.ts';

const track = createTrack(), sampleAtHeading = (s: number) => sampleAtHeading0(track, s);
const aiForTests = createAi(newSave().career.driver);
const createAiOnce = (r: ReturnType<typeof enter>, c: ReturnType<typeof enter>['cars'][0]) => aiForTests(r, c, 'balanced', STEP);
const driver = newSave().career.driver;
const enter = (build: CarBuild, laps = 2, adjustableRide = true) => createRace({ format: { kind: 'sprint', laps, trackId: track.id }, cars: [{ teamId: 't', driverId: 'player', build, adjustableRide }], drivers: [driver], seed: 1 }, track);
function run(build: CarBuild, a: Approach, d: DriverProfile = driver, ride?: RideHeight) {
  const r = enter(build), ai = createAi(d), c = r.cars[0]; if (ride) setRide(c, ride);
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
test('all three approaches aim at the same lap time; driver ability still matters', () => {
  const car = PRESETS[2].build, fast = run(car, 'aggressive').best, slow = run(car, 'defensive').best;
  assert.ok(Math.abs(fast - slow) < 0.6, `approaches differ by ${Math.abs(fast - slow)}`);
  // ability is the skill level a driver races at (pace.ts), which the field sets from where they stand among their peers (adaptive.ts)
  const at = (level: number) => { const r = enter(car), c = r.cars[0], ai = createAi(driver); c.level = level; while (!c.finished && r.time < 240) step(r, [ai(r, c, 'aggressive', STEP)]); return Math.min(...c.lapTimes); };
  assert.ok(at(0.2) > at(0.6) + 1.5, 'a better driver is clearly quicker');
});
test('every ride height is a viable way to race; low bottoms out more than high', () => {
  const car = PRESETS[0].build, low = run(car, 'balanced', driver, 'low'), med = run(car, 'balanced', driver, 'medium'), high = run(car, 'balanced', driver, 'high');
  console.log('best lap low/med/high', low.best.toFixed(1), med.best.toFixed(1), high.best.toFixed(1), 'bottomed', low.bottomed, med.bottomed, high.bottomed);
  for (const o of [low, med, high]) { assert.ok(o.done); assert.ok(o.walls <= 4); }
  assert.ok(low.bottomed > high.bottomed);
  assert.ok(Math.max(low.best, med.best, high.best) - Math.min(low.best, med.best, high.best) < 2.5, 'ride heights should be within a couple of seconds a lap');
});
test('ride height changes wait before they start, then take time', () => {
  const r = enter(PRESETS[0].build), c = r.cars[0]; r.countdown = 0; setRide(c, 'low');
  const go = (n: number) => { for (let i = 0; i < n; i++) step(r, [{ steer: 0, throttle: 0, ride: 'high' }]); };
  go(Math.floor((SWITCH_DELAY - 0.1) / STEP)); assert.equal(c.ride, 'low'); assert.equal(c.target, 0.62);
  go(Math.ceil(0.3 / STEP)); assert.equal(c.ride, 'high'); assert.ok(c.target > 0.62 && c.target < 1.18, 'still travelling');
  go(60); assert.ok(Math.abs(c.target - 1.18) < 1e-9);
  // changing your mind inside the delay cancels it
  setRide(c, 'low'); for (let i = 0; i < 20; i++) step(r, [{ steer: 0, throttle: 0, ride: 'high' }]);
  for (let i = 0; i < 120; i++) step(r, [{ steer: 0, throttle: 0, ride: 'low' }]); assert.equal(c.ride, 'low'); assert.equal(c.target, 0.62);
});
test('holding left on low spins the car quickly, mid holds on longer, high is stable', () => {
  const hold = (ride: RideHeight) => {
    const r = enter(PRESETS[2].build), c = r.cars[0]; setRide(c, ride); let spun = 99, slide = 0;
    for (let i = 0; i < 480; i++) step(r, [{ steer: 0, throttle: 1, ride }]);
    for (let i = 0; i < 360; i++) { step(r, [{ steer: 1, throttle: 1, ride }]); if (c.spinning && spun === 99) spun = i / 60; slide = Math.max(slide, c.slide); }
    return { spun, slide };
  };
  const low = hold('low'), med = hold('medium'), high = hold('high');
  console.log('hold left', JSON.stringify({ low, med, high }));
  assert.ok(low.spun < 3.5, 'low spins within a few seconds'); assert.ok(high.spun === 99 && high.slide < 0.1, 'high stays stable'); assert.ok(med.slide > 0.3 && med.spun > low.spun + 1, 'medium slides but holds on much longer');
});
test('rough sections cost low ride height more than high', () => {
  const car = PRESETS[0].build, drive = (ride: RideHeight) => { const r = enter(car), c = r.cars[0]; setRide(c, ride); r.countdown = 0; let worst = 0;
    while (!c.finished && r.time < 90) { const cmd = createAiOnce(r, c); step(r, [{ ...cmd, ride }]); worst = Math.max(worst, c.compression); } return worst; };
  const lo = drive('low'), hi = drive('high'); console.log('compression low/high', lo, hi); assert.ok(lo > hi + 0.1 && lo > 0.95, 'low bottoms out on broken ground, high rides it');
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

/** A full grid with everyone on the AI. force = every driver uses one approach; regard = how every rival feels about the player. */
function grid(seed: number, force?: Approach, regard?: number, laps = 2) {
  const { entry, field } = makeField({ teamId: 'player-team', driverId: 'player', build: PRESETS[0].build }, driver, seed);
  const relations = regard === undefined ? entry.relations : entry.relations!.map((x) => ({ ...x, regard, respect: regard }));
  const r = createRace({ format: { kind: 'sprint', laps, trackId: track.id }, ...entry, relations, seed }, track);
  const ais = entry.drivers.map((d) => createAi(d)), approaches = field.map((f) => force ?? f.approach);
  while (r.cars.some((c) => !c.finished) && r.time < 400) { step(r, r.cars.map((c, i) => ais[i](r, c, approaches[i], STEP))); for (const c of r.cars) assert.ok(Number.isFinite(c.x + c.y + c.z)); }
  const n = (k: string, id?: string) => r.events.filter((e) => e.kind === k && (!id || e.cars.includes(id))).length;
  return { r, finished: r.cars.filter((c) => c.finished).length, time: r.time, contacts: n('contact'), dives: n('dive'), onPlayer: r.events.filter((e) => e.kind === 'contact' && e.cars.includes('player')).length, walls: n('wall'), spins: n('spin'), startContacts: r.events.filter((e) => e.kind === 'contact' && e.time < 20).length, startWalls: r.events.filter((e) => e.kind === 'wall' && e.time < 20).length, divesOnPlayer: r.events.filter((e) => e.kind === 'dive' && e.cars[1] === 'player').length };
}
test('a 20-car grid races to the flag in every approach, without getting stuck', () => {
  const sizes = new Set<number>();
  for (const a of [undefined, 'aggressive', 'balanced', 'defensive'] as const) {
    const o = grid(3, a); sizes.add(o.r.cars.length); console.log('grid', a ?? 'mixed', JSON.stringify({ ...o, r: undefined }));
    assert.ok(o.spins <= 40, `${a} grid had ${o.spins} spins`); // contact no longer spins cars, so spins come only from handling
    assert.equal(o.finished, 20, `${a} finished`); assert.ok(o.time < 200, `${a} took ${o.time}`);
  }
  assert.deepEqual([...sizes], [20]);
});
test('aggressive fields make far more contact than defensive ones; dislike makes rivals dive on you more', () => {
  const agg = grid(3, 'aggressive'), def = grid(3, 'defensive');
  assert.ok(agg.contacts > def.contacts * 1.25, `contacts ${agg.contacts} vs ${def.contacts}`); assert.ok(def.dives === 0 && agg.dives > 20);
  let hostile = 0, friendly = 0; for (const seed of [5, 6, 7]) { hostile += grid(seed, 'balanced', 0.05).divesOnPlayer; friendly += grid(seed, 'balanced', 0.95).divesOnPlayer; }
  console.log('dives on the player, hostile vs friendly', hostile, friendly); assert.ok(hostile > friendly, 'rivals who dislike you challenge you more');
});
test('a race with the same seed plays out identically, a different seed does not', () => {
  const a = grid(9, undefined, undefined, 1), b = grid(9, undefined, undefined, 1), c = grid(10, undefined, undefined, 1);
  assert.deepEqual(a.r.events, b.r.events); assert.notDeepEqual(a.r.events, c.r.events);
});

// ---- contact physics: destabilise vs displace, contact location, PIT ----------------------
import { lab } from './contact-lab.ts';
const V = 55;
test('a light touch unsettles both cars but does not send the other car sliding away', () => {
  const o = lab({ s: 0, lat: -2.6, v: V }, { s: 0, lat: 0, v: V }, (t) => (t > 0.5 && t < 0.75 ? { steer: 0.5 } : {})).out;
  assert.ok(o.contacts >= 1); assert.ok(o.bSlide > 0.1 && o.aSlide > 0.1, 'both cars are unsettled');
  assert.ok(o.bLatMax < 1.6, `target displaced ${o.bLatMax} m by a touch`); assert.ok(!o.bSpun && !o.aSpun);
});
test('sustained side pressure gradually pushes a car off its line, and costs the pusher too', () => {
  const o = lab({ s: 0, lat: -2.6, v: V }, { s: 0, lat: 0, v: V }, (t) => (t > 0.5 ? { steer: 0.12 } : {}), 4).out;
  assert.ok(o.bFinalLat > 1.5, `pushed only ${o.bFinalLat} m`); assert.ok(!o.bSpun); assert.ok(o.aYawMax > 0.05, 'the pusher is disturbed as well');
});
test('where a car is hit matters: the tail rotates it, the middle moves it', () => {
  const hit = (trig: number) => lab({ s: -16, lat: -3.0, v: V + 6 }, { s: 0, lat: 0, v: V }, (_t, A, B) => { const rel = A.s - B.s; return rel > trig && rel < trig + 2.2 ? { steer: 0.5 } : {}; }, 5).out;
  const rear = hit(-4), mid = hit(-1);
  assert.ok(rear.bSlide > mid.bSlide + 0.2, `rear ${rear.bSlide} vs middle ${mid.bSlide}`);
  assert.ok(mid.bLatMax > rear.bLatMax + 1.5, `middle ${mid.bLatMax} vs rear ${rear.bLatMax}`);
});
test('a hard rear-quarter hit swings a car more than a tap, but contact never scripts a spin', () => {
  const rear = (steer: number, dv: number) => lab({ s: -16, lat: -3.0, v: V + dv }, { s: 0, lat: 0, v: V }, (_t, A, B) => { const rel = A.s - B.s; return rel > -4.8 && rel < 1 ? { steer } : {}; }, 6);
  const gentle = rear(0.6, 3), hard = rear(1, 3);
  assert.ok(hard.out.bYawMax > gentle.out.bYawMax * 1.3, `swing ${hard.out.bYawMax} vs ${gentle.out.bYawMax}`);
  assert.ok(hard.out.bYawMax < 1.4, 'a shunt is a change of direction, not a turntable'); assert.ok(!hard.out.bSpun && !hard.out.aSpun);
  assert.ok(hard.out.bSpeed > 40, 'the car carries on');
  // a contact can raise the rear slide at most to the edge of what the control system catches
  assert.ok(hard.out.bSlide <= 0.6 + 1e-9);
});
test('losing the car is a short violent swing and recovery, not a turntable spin', () => {
  const r = enter(PRESETS[2].build), c = r.cars[0]; setRide(c, 'low'); let start = -1, h0 = 0, swing = 0, ended = false;
  for (let i = 0; i < 480; i++) step(r, [{ steer: 0, throttle: 1, ride: 'low' }]);
  for (let i = 0; i < 600; i++) { step(r, [{ steer: i < 240 ? 1 : 0, throttle: 1, ride: 'low' }]); if (c.spinning && start < 0) { start = i; h0 = c.heading; } if (start >= 0 && c.spinning) swing = Math.max(swing, Math.abs(wrapAngle(c.heading - h0))); if (start >= 0 && !c.spinning) ended = true; }
  assert.ok(start >= 0 && ended, 'control is lost and regained'); assert.ok(swing > 0.8 && swing < 2.6, `swing ${(swing * 57.3).toFixed(0)} deg`);
});
test('ordinary contact does not spin cars: rear-end shunts and low-speed rubbing only unsettle', () => {
  for (const dv of [2, 6, 12]) { const o = lab({ s: -14, lat: 0, v: V + dv }, { s: 0, lat: 0, v: V }, () => ({}), 5).out; assert.ok(!o.aSpun && !o.bSpun, `rear-end at +${dv} spun a car`); assert.ok(o.bYawMax < 0.9 && o.aYawMax < 0.9, `rear-end at +${dv} turned a car ${(o.bYawMax * 57.3).toFixed(0)} deg`); }
  const o = lab({ s: 0, lat: -2.2, v: 15 }, { s: 0, lat: 0, v: 15 }, (t) => (t > 0.3 ? { steer: 0.5 } : {}), 4).out; assert.ok(!o.aSpun && !o.bSpun);
  // sustained rubbing for several seconds must not accumulate into a spin either
  const rub = lab({ s: 0, lat: -2.0, v: V }, { s: 0, lat: 0, v: V }, (t) => (t > 0.3 ? { steer: 0.12 } : {}), 8).out; assert.ok(!rub.aSpun && !rub.bSpun, 'long rubbing spun a car');
});

// ---- the team's proprietary ride-height technology ----------------------------------------
test('only the player\'s team can change ride height during a race; every rival is committed to one', () => {
  // a car without the technology ignores ride requests once racing
  const r = enter(PRESETS[0].build, 2, false), c = r.cars[0]; setRide(c, 'low'); r.countdown = 0;
  for (let i = 0; i < 180; i++) step(r, [{ steer: 0, throttle: 0.5, ride: 'high' }]);
  assert.equal(c.ride, 'low'); assert.equal(c.pending, 'low'); assert.equal(c.target, 0.62);
  // in a full grid only the player's car has it; rivals hold their committed height for the whole race
  const g = grid(4, undefined, undefined, 1), adjustable = g.r.cars.filter((x) => x.adjustable).map((x) => x.id);
  assert.deepEqual(adjustable, ['player']);
  assert.equal(g.r.events.filter((e) => e.kind === 'ride' && e.cars[0] !== 'player').length, 0, 'a rival changed ride height');
  const heights = new Set(g.r.cars.filter((x) => x.id !== 'player').map((x) => x.ride)); assert.ok(heights.size >= 2, 'rivals commit to different heights');
});
test('switching heights is a flexibility edge, not a blanket advantage: static heights stay close and none is a free win', () => {
  const lap = (mode: RideHeight | 'switch') => { const r = enter(PRESETS[0].build, 3, mode === 'switch'), c = r.cars[0], ai = createAi(driver); if (mode !== 'switch') setRide(c, mode);
    while (!c.finished && r.time < 240) step(r, [ai(r, c, 'balanced', STEP)]); return Math.min(...c.lapTimes); };
  const low = lap('low'), med = lap('medium'), high = lap('high'), sw = lap('switch'), best = Math.min(low, med, high);
  console.log('static low/med/high, switching', [low, med, high, sw].map((x) => x.toFixed(2)).join(' '));
  assert.ok(Math.max(low, med, high) - best < 1.3, 'every height is a real choice'); assert.ok(low > best || med > best || high > best);
  assert.ok(sw < best + 0.3 && sw > best - 1.2, `switching should help a little (${sw.toFixed(2)} vs best static ${best.toFixed(2)})`);
});

test('standing start: lights-out hold varies, nobody moves before it, and each driver reacts in their own time', () => {
  const holds = new Set([1, 2, 3, 4, 5, 6].map((seed) => createRace({ format: { kind: 'sprint', laps: 1, trackId: track.id }, ...makeField({ teamId: 'p', driverId: 'player', build: PRESETS[0].build }, driver, seed).entry, seed }, track).countdown.toFixed(2)));
  assert.ok(holds.size >= 4); for (const h of holds) assert.ok(Number(h) >= 3.2 && Number(h) <= 4.0);
  const { entry } = makeField({ teamId: 'p', driverId: 'player', build: PRESETS[0].build }, driver, 2), r = createRace({ format: { kind: 'sprint', laps: 1, trackId: track.id }, ...entry, seed: 2 }, track);
  const launches = r.cars.filter((c) => c.id !== 'player').map((c) => c.launch); assert.equal(r.cars.find((c) => c.id === 'player')!.launch, 0);
  assert.ok(Math.min(...launches) >= 0.1 && Math.max(...launches) <= 0.8 && new Set(launches.map((x) => x.toFixed(2))).size > 8, 'rivals react at different times');
  const ais = entry.drivers.map((d) => createAi(d)); let moved = false;
  while (r.countdown > 0) { step(r, r.cars.map((c, i) => ais[i](r, c, 'balanced', STEP))); if (r.cars.some((c) => Math.hypot(c.vx, c.vz) > 0.5)) moved = true; }
  assert.ok(!moved, 'a car moved before the lights went out');
  for (let i = 0; i < 60 * 0.09; i++) step(r, r.cars.map((c, j) => ais[j](r, c, 'balanced', STEP)));
  const rival = r.cars.find((c) => c.id !== 'player')!; assert.equal(rival.throttle, 0, 'rivals are still reacting');
  for (let i = 0; i < 60 * 0.7; i++) step(r, r.cars.map((c, j) => ais[j](r, c, 'balanced', STEP)));
  assert.ok(r.cars.every((c) => c.throttle > 0 || c.id === 'player' || c.finished) || r.cars.filter((c) => c.throttle > 0).length > 15);
});

test('the grid launches from its slots: cars point down the track, stay put in the lights, and are not merged into single file', () => {
  const { entry, field } = makeField({ teamId: 'player-team', driverId: 'player', build: PRESETS[0].build }, driver, 3);
  const r = createRace({ format: { kind: 'sprint', laps: 2, trackId: track.id }, ...entry, seed: 3 }, track);
  const ais = entry.drivers.map((d) => createAi(d)), approaches = field.map((f) => f.approach);
  const aimed = r.cars.map((c) => Math.abs(wrapAngle(Math.atan2(sampleAtHeading(c.s).tx, sampleAtHeading(c.s).tz) - c.heading)));
  assert.ok(Math.max(...aimed) < 0.05, 'every car starts pointing along the track');
  const slot = r.cars.map((c) => ({ x: c.x, z: c.z, lat: project(track, c.x, c.z).lat })); let go = -1;
  while (r.time < 30) {
    step(r, r.cars.map((c, i) => ais[i](r, c, approaches[i], STEP)));
    if (r.countdown > 0) r.cars.forEach((c, i) => assert.ok(Math.hypot(c.x - slot[i].x, c.z - slot[i].z) < 0.01, 'nobody moves during the lights'));
    else if (go < 0) go = r.time;
  }
  const lat = r.cars.map((c) => project(track, c.x, c.z).lat);
  // 3 s after the lights go out: nobody has been swept sideways into a different lane, and nobody is crawling behind the rest
  const early = (() => { const r2 = createRace({ format: { kind: 'sprint', laps: 2, trackId: track.id }, ...entry, seed: 3 }, track), a2 = entry.drivers.map((d) => createAi(d)); while (r2.countdown > 0 || r2.time < go + 3) step(r2, r2.cars.map((c, i) => a2[i](r2, c, approaches[i], STEP))); return r2.cars.map((c, i) => ({ shift: Math.abs(project(track, c.x, c.z).lat - slot[i].lat), v: Math.hypot(c.vx, c.vz) })); })();
  const shifts = early.map((e) => e.shift).sort((a, b) => a - b), speeds = early.map((e) => e.v).sort((a, b) => a - b);
  assert.ok(shifts[Math.floor(shifts.length * 0.8)] < 3, `most cars stay in their lane (80th percentile shift ${shifts[16].toFixed(1)} m)`);
  assert.ok(speeds[2] > 8, `no stalled cars after the start (third slowest ${speeds[2].toFixed(1)} m/s)`);
  assert.ok(lat.every(Number.isFinite));
});
test('the driver chooses ride height from what is coming: high for a straight with room to build speed, never low for the long straight, lower into corners', () => {
  const build = PRESETS[0].build, r = enter(build, 3), c = r.cars[0], ai = createAi(driver);
  const picks: { s: number; v: number; ride: RideHeight; k: number }[] = []; let flips = 0, last = c.pending;
  while (!c.finished && r.time < 240) {
    const cmd = ai(r, c, 'balanced', STEP); step(r, [cmd]);
    if (r.countdown <= 0 && c.lap >= 1) { picks.push({ s: c.s, v: Math.hypot(c.vx, c.vz), ride: cmd.ride, k: Math.abs(sampleAtHeading(c.s + 120).k) }); if (cmd.ride !== last) flips++; }
    last = cmd.ride;
  }
  const fast = picks.filter((p) => p.v > 60 && p.k < 0.002), lowOnStraight = fast.filter((p) => p.ride === 'low').length / Math.max(1, fast.length);
  assert.ok(fast.length > 50, 'there is a stretch fast and straight enough to test');
  assert.ok(lowOnStraight < 0.1, `driver sits in low on ${(lowOnStraight * 100).toFixed(0)}% of fast straights`);
  assert.ok(picks.some((p) => p.ride === 'high'), 'the driver uses high somewhere');
  assert.ok(picks.some((p) => p.ride !== 'high'), 'the driver does not stay high everywhere');
  assert.ok(flips / (picks.length / 60) < 12, `${flips} switches is too many`);
});

// ---- Kestrel Ridge, the first proper circuit ----
import { KESTREL } from '../src/race/kestrel.ts';
import { halfAt, elevAt } from '../src/race/track.ts';
const kestrel = createTrack(KESTREL);
test('Kestrel Ridge: a sound circuit with the brief\'s ingredients (two straights, varied corners, elevation, jumps, runoff)', () => {
  const s = kestrel.samples, radius = (p: { k: number }) => 1 / Math.max(1e-6, Math.abs(p.k));
  for (let i = 0; i < s.length; i += 2) for (let j = 0; j < s.length; j += 2) {
    const along = Math.min(Math.abs(s[i].s - s[j].s), kestrel.length - Math.abs(s[i].s - s[j].s));
    if (along > 90) assert.ok(Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z) > (halfAt(kestrel, s[i].s) + halfAt(kestrel, s[j].s)) + 8, `overlap ${s[i].s.toFixed(0)} ${s[j].s.toFixed(0)}`);
  }
  assert.ok(kestrel.length > 3300 && kestrel.length < 4000, `length ${kestrel.length}`);
  assert.ok(Math.min(...s.map(radius)) > 30, 'no impossibly tight corner');
  // straights: runs of road with almost no curvature
  const runs: number[] = []; let run = 0; for (const p of s) { if (Math.abs(p.k) < 0.0015) run += kestrel.step; else { if (run) runs.push(run); run = 0; } } if (run) runs.push(run);
  assert.ok(runs.filter((x) => x > 350).length >= 2, `two substantial straights, got ${runs.filter((x) => x > 350).map(Math.round)}`);
  const corners = s.filter((p) => Math.abs(p.k) > 0.002).map(radius);
  assert.ok(corners.some((x) => x < 55) && corners.some((x) => x > 80 && x < 160) && corners.some((x) => x > 200), 'slow, medium and fast corners');
  const elev = kestrel.elev; assert.ok(Math.max(...elev) - Math.min(...elev) > 5, 'real elevation change');
  assert.ok(kestrel.jumps.length >= 2 && kestrel.jumps.length <= 4 && kestrel.rough.length >= 3, 'a few deliberate jumps and some broken surface');
  assert.ok(Math.min(...kestrel.widths) > 17 && Math.max(...kestrel.widths) > 22, 'wide: runoff everywhere, wider on the straights');
  assert.ok(Number.isFinite(elevAt(kestrel, 12)));
});
test('Kestrel Ridge: every jump has a reason, a way round it, and a landing that costs the car something', () => {
  for (const j of kestrel.jumps) {
    assert.ok(kestrel.rough.some((z) => Math.abs(((z.s - j.s + kestrel.length) % kestrel.length)) < 80 || Math.abs(((j.s - z.s + kestrel.length) % kestrel.length)) < 80), 'a ramp sits beside broken ground it bypasses');
    assert.ok(j.latMax - j.latMin < halfAt(kestrel, j.s) * 2 - 4, 'the ramp lane does not fill the track: there is always a normal way round');
  }
});
test('Kestrel Ridge: Mid is the best fixed height for the standard car, Low and High pay for their strengths, switching is a modest edge', { timeout: 600000 }, () => {
  const lapK = (mode: RideHeight | 'switch') => {
    const r = createRace({ format: { kind: 'sprint', laps: 2, trackId: kestrel.id }, cars: [{ teamId: 't', driverId: 'player', build: PRESETS[2].build, adjustableRide: true }], drivers: [driver], seed: 1 }, kestrel);
    const c = r.cars[0], ai = createAi(driver); let sw = 0, last = c.pending; if (mode !== 'switch') setRide(c, mode);
    while (!c.finished && r.time < 300) { const cmd = ai(r, c, 'balanced', STEP); step(r, [mode === 'switch' ? cmd : { ...cmd, ride: mode }]); if (cmd.ride !== last) { sw++; last = cmd.ride; } }
    assert.ok(c.finished, `${mode} finished`); return { best: Math.min(...c.lapTimes), sw: sw / 2 };
  };
  const L = lapK('low'), M = lapK('medium'), H = lapK('high'), S = lapK('switch');
  console.log('kestrel dart', 'L', L.best.toFixed(2), 'M', M.best.toFixed(2), 'H', H.best.toFixed(2), 'S', S.best.toFixed(2), 'changes/lap', S.sw);
  assert.ok(M.best < Math.min(L.best, H.best) + 0.3, 'mid is (about) the best fixed height on a circuit designed around it');
  assert.ok(Math.abs(L.best - M.best) < M.best * 0.03 && Math.abs(H.best - M.best) < M.best * 0.04, 'low and high are close enough to stay a real choice');
  assert.ok(S.best < M.best - 0.1 && S.best > M.best * 0.97, 'switching beats every fixed height, but modestly');
  assert.ok(S.sw <= 6, `${S.sw} changes a lap is too many`);
});
test('Kestrel Ridge: a 20-car grid starts, races and finishes with no one stuck', { timeout: 300000 }, () => {
  const { entry, field } = makeField({ teamId: 'player-team', driverId: 'player', build: PRESETS[0].build }, driver, 4);
  const r = createRace({ format: { kind: 'sprint', laps: 2, trackId: kestrel.id }, ...entry, seed: 4 }, kestrel);
  const ais = entry.drivers.map((d) => createAi(d));
  while (r.cars.some((c) => !c.finished) && r.time < 400) step(r, r.cars.map((c, i) => ais[i](r, c, field[i].approach, STEP)));
  assert.equal(r.cars.filter((c) => c.finished).length, 20); assert.ok(r.time < 220, `took ${r.time}`);
  const n = (k: string) => r.events.filter((e) => e.kind === k).length;
  console.log('kestrel grid', JSON.stringify({ time: Math.round(r.time), contacts: n('contact'), walls: n('wall'), spins: n('spin'), airborne: n('airborne') }));
  assert.ok(n('spin') <= 40);
});

// ---- race control assistance (handoff s7) ----
test('race control assistance: nothing inside the competitive zone, grows smoothly with the gap, capped at 125%, eased in and out, never for the leader', () => {
  const two = () => createRace({ format: { kind: 'sprint', laps: 5, trackId: kestrel.id }, cars: [{ teamId: 'a', driverId: 'a', build: PRESETS[0].build }, { teamId: 'b', driverId: 'b', build: PRESETS[0].build }], drivers: [{ ...driver, id: 'a' }, { ...driver, id: 'b' }], seed: 1 }, kestrel);
  const at = (gapLaps: number, seconds = 40) => {
    const r = two(); r.countdown = 0; r.time = ASSIST.grace + 1; const [lead, back] = r.cars; lead.progress = 2 * kestrel.length; back.progress = lead.progress - gapLaps * kestrel.length;
    const first = (step(r, [{ steer: 0, throttle: 0, ride: 'medium' }, { steer: 0, throttle: 0, ride: 'medium' }]), back.boost);
    for (let i = 0; i < seconds * 60; i++) { lead.progress = 2 * kestrel.length; back.progress = lead.progress - gapLaps * kestrel.length; step(r, [{ steer: 0, throttle: 0, ride: 'medium' }, { steer: 0, throttle: 0, ride: 'medium' }]); }
    return { first, boost: back.boost, lead: lead.boost, stats: back.eff, base: back.stats };
  };
  const b = [0.015, 0.025, 0.05, 0.075, ASSIST.full, 0.2].map((g) => at(g));
  assert.equal(b[0].boost, 0, 'no help inside the competitive zone'); assert.equal(b[0].lead, 0, 'the leader never gets any');
  assert.equal(b[1].boost, 0); assert.ok(b[2].boost > 0 && b[2].boost < b[3].boost && b[3].boost < b[4].boost, 'more help the further behind');
  assert.ok(Math.abs(b[4].boost - ASSIST.cap) < 1e-6 && b[5].boost <= ASSIST.cap + 1e-9, '125% is the ceiling');
  assert.ok(b[2].boost < ASSIST.cap * 0.3, 'a car that has only fallen back a little gets only a little');
  assert.ok(b[4].first < 0.01, 'help eases in, it does not snap on');
  const e = b[4].stats, base = b[4].base; assert.ok(e.thrust > base.thrust && e.grip > base.grip && e.mass === base.mass && e.cg === base.cg && e.shield === base.shield, 'only what the car can still do is boosted, not its structure');
});
test('race control assistance keeps an objectively slow car in the race instead of getting lapped, without making the race meaningless', { timeout: 300000 }, () => {
  const run = (cap: number) => {
    const save = ASSIST.cap; ASSIST.cap = cap;
    const { entry, field } = makeField({ teamId: 'player-team', driverId: 'player', build: PRESETS[0].build }, driver, 7);
    const r = createRace({ format: { kind: 'sprint', laps: 4, trackId: kestrel.id }, ...entry, seed: 7 }, kestrel);
    const slow = r.cars[5], weak = { ...slow.stats, thrust: slow.stats.thrust * 0.5, topSpeed: slow.stats.topSpeed * 0.7, grip: slow.stats.grip * 0.7 }; slow.stats = slow.eff = weak;
    const ais = entry.drivers.map((d) => createAi(d));
    // wear from contact rebuilds a car's stats from its parts, so the handicap is put back before every step
    while (r.cars.some((c) => !c.finished) && r.time < 400) { slow.stats = weak; step(r, r.cars.map((c, i) => ais[i](r, c, field[i].approach, STEP))); }
    ASSIST.cap = save; const lead = Math.max(...r.cars.map((c) => c.progress));
    return { behind: (lead - slow.progress) / kestrel.length, order: r.cars.filter((c) => c.finished).length, assisted: r.events.filter((e) => e.kind === 'assist' && e.detail === 'on' && e.cars[0] === slow.id).length, boostedCars: new Set(r.events.filter((e) => e.kind === 'assist' && e.detail === 'on').map((e) => e.cars[0])).size };
  };
  const off = run(0), on = run(ASSIST.cap);
  console.log('assist off', JSON.stringify(off), 'on', JSON.stringify(on));
  assert.ok(off.behind > 0.25, `without help the slow car is well adrift (${off.behind.toFixed(2)} laps)`);
  assert.ok(on.behind < off.behind - 0.04 && on.assisted >= 1, `with help it stays closer (${on.behind.toFixed(2)} laps) but is not rescued: a weak car is still a weak car`); assert.ok(on.behind > off.behind * 0.5, 'help is not enough to erase a big deficit');
  assert.equal(on.order, 20, 'everyone still finishes');
});
test('the field stays compact: the rear of a 20-car Kestrel race finishes within seconds of the front, and the front still separates', { timeout: 300000 }, () => {
  const { entry, field } = makeField({ teamId: 'player-team', driverId: 'player', build: PRESETS[0].build }, driver, 3);
  const r = createRace({ format: { kind: 'sprint', laps: 3, trackId: kestrel.id }, ...entry, seed: 3 }, kestrel), ais = entry.drivers.map((d) => createAi(d));
  while (r.cars.some((c) => !c.finished) && r.time < 400) step(r, r.cars.map((c, i) => ais[i](r, c, field[i].approach, STEP)));
  const t = r.events.filter((e) => e.kind === 'finish').map((e) => e.time).sort((a, b) => a - b), gap = (n: number) => t[n - 1] - t[0];
  console.log('finish gaps to the winner: P2', gap(2).toFixed(1), 'P10', gap(10).toFixed(1), 'P15', gap(15).toFixed(1), 'last', gap(20).toFixed(1));
  assert.equal(t.length, 20); assert.ok(gap(10) < 9, `10th was ${gap(10).toFixed(1)} s back`); assert.ok(gap(20) < 13, `last was ${gap(20).toFixed(1)} s back`); assert.ok(gap(20) > 3, 'the field is not squashed into a single clump');
});

// ---- track limits: controller malus ----
test('track limits: warning, final warning, then a 5 s malus of 10%; forced-off and already-penalised cars are spared; the AI keeps to the line', () => {
  const one = () => { const r = createRace({ format: { kind: 'sprint', laps: 5, trackId: kestrel.id }, cars: [{ teamId: 'a', driverId: 'a', build: PRESETS[0].build }], drivers: [{ ...driver, id: 'a' }], seed: 1 }, kestrel); r.countdown = 0; r.time = 20; return r; };
  const r = one(), c = r.cars[0], idle = { steer: 0, throttle: 0, ride: 'medium' as RideHeight };
  const goBeyond = (secs: number) => { for (let i = 0; i < secs * 60; i++) { c.lat = kestrel.core + 3; step(r, [idle]); c.lat = kestrel.core + 3; } c.lat = 0; for (let i = 0; i < 30; i++) step(r, [idle]); };
  const kinds = () => r.events.filter((e) => e.kind === 'limit').map((e) => e.detail);
  goBeyond(0.3); assert.deepEqual(kinds(), [], 'a brief brush with the line is nothing');
  goBeyond(1); goBeyond(1); assert.deepEqual(kinds(), ['warning', 'final'], 'two warnings first');
  const base = c.stats.grip; goBeyond(1); assert.deepEqual(kinds(), ['warning', 'final', 'penalty']);
  for (let i = 0; i < 60; i++) step(r, [idle]); // mid-malus
  assert.ok(c.malus > 0 && Math.abs(c.eff.grip - base * 0.9) < 1e-6 && c.eff.mass === c.stats.mass, `10% off what the car can do (grip ${c.eff.grip.toFixed(3)} vs ${base.toFixed(3)})`);
  goBeyond(1); assert.equal(kinds().length, 3, 'no stacking while serving the malus');
  for (let i = 0; i < 6 * 60; i++) step(r, [idle]); assert.ok(c.malus === 0 && c.penalty === 0 && c.eff.grip === c.stats.grip, 'the malus ends after 5 s');
  const f = one(), d = f.cars[0]; d.spin = 1; d.spinning = true; for (let i = 0; i < 120; i++) { d.lat = kestrel.core + 3; d.spin = 1; d.spinning = true; step(f, [idle]); } assert.equal(f.events.filter((e) => e.kind === 'limit').length, 0, 'a car out of control is not penalised');
  // the AI does not take the runoff
  const a = one(), ai = createAi(driver), m = a.cars[0]; a.time = 0; a.countdown = 3; while (!m.finished && a.time < 120) step(a, [ai(a, m, 'balanced', STEP)]);
  assert.ok(a.events.filter((e) => e.kind === 'limit' && e.detail === 'penalty').length === 0, 'the AI does not earn penalties on a clean solo run');
});

test('track limits leeway: a car shoved out, or heading back to the line, is never counted', () => {
  const r = createRace({ format: { kind: 'sprint', laps: 5, trackId: kestrel.id }, cars: [{ teamId: 'a', driverId: 'a', build: PRESETS[0].build }], drivers: [{ ...driver, id: 'a' }], seed: 1 }, kestrel); r.countdown = 0; r.time = 20;
  const c = r.cars[0], idle = { steer: 0, throttle: 0, ride: 'medium' as RideHeight }, n = () => r.events.filter((e) => e.kind === 'limit').length;
  for (let i = 0; i < 180; i++) { c.hit = 0; c.lat = kestrel.core + 3; step(r, [idle]); c.lat = kestrel.core + 3; } // 3 s beyond the line, in contact the whole time
  assert.equal(n(), 0, 'pushed off by another car: no warning');
  for (let i = 0; i < 120; i++) { c.hit = 99; c.lat = kestrel.core + 4 - i * 0.025; step(r, [idle]); c.lat = kestrel.core + 4 - i * 0.025; } // 3 m back over 2 s (1.5 m/s)
  assert.equal(n(), 0, 'a car rejoining the track is given the time');
  for (let i = 0; i < 120; i++) { c.hit = 99; c.lat = kestrel.core + 3; step(r, [idle]); c.lat = kestrel.core + 3; }
  assert.equal(n(), 1, 'staying out after the leeway still earns the warning');
});

// ---- adaptive difficulty ----
test('adaptive pace index: ratchet only rises quickly, never below baseline; the field follows the player from a step behind', () => {
  assert.equal(paceIndex(60, NaN), null); assert.equal(paceIndex(60, Infinity), null); assert.ok(Math.abs(paceIndex(60, 55)! - (60 / 55 - 1)) < 1e-9);
  assert.equal(updateIndex(0.03, null), 0.03, 'no clean lap, no change');
  const up = updateIndex(0, 0.1), down = updateIndex(0.1, 0);
  assert.ok(up > 0.05 && up <= ADAPT.cap && 0.1 - down < 0.1 * 0.2 && down > 0.08, `fast up (${up.toFixed(3)}), slow down (${down.toFixed(3)})`);
  assert.equal(updateIndex(0, -0.2), 0, 'a slow player never takes the field below baseline'); assert.equal(updateIndex(0, 5), ADAPT.cap * ADAPT.rise);
  for (const l of ['feeder', 'league4', 'league3', 'league2', 'league1']) {
    let prev = Infinity; for (let i = 0; i <= 26; i++) { const p = rivalPace(i * 0.01, l, 1); assert.ok(p <= prev, 'a quicker player never meets a slower field'); prev = p; }
    assert.equal(rivalPace(0, l, 1), ADAPT.base[l]); assert.equal(rivalPace(-1, l, 1), ADAPT.base[l]);
    // the best rival never aims to be quicker than the player, once the player has shown more than the league's baseline
    for (let i = 0; i <= 26; i++) { const p = rivalPace(i * 0.01, l, 1); assert.ok(p === ADAPT.base[l] || p > 1 / (1 + i * 0.01), `${l} ${i}`); }
    assert.ok(rivalPace(0.1, l, 0) > rivalPace(0.1, l, 1), 'the weaker driver is slower');
  }
  assert.ok(rivalPace(0, 'league1', 1) < rivalPace(0, 'feeder', 1), 'higher leagues are quicker from the start');
});
test('adaptive: clean-lap tracking ignores AI-driven or assisted laps; par lap is sensible and cached; edge sharpens rivals without breaking them', { timeout: 300000 }, () => {
  const solo = (level: number, taint: boolean) => {
    const r = createRace({ format: { kind: 'sprint', laps: 3, trackId: kestrel.id }, cars: [{ teamId: 'a', driverId: 'a', build: PRESETS[0].build, ride: 'high', level }], drivers: [{ ...driver, id: 'a' }], seed: 1 }, kestrel), c = r.cars[0], ai = createAi({ ...driver, id: 'a' });
    while (!c.finished && r.time < 300) { if (taint) c.tainted = true; step(r, [ai(r, c, 'balanced', STEP)]); }
    return { best: Math.min(...c.lapTimes), clean: c.bestClean, walls: r.events.filter((e) => e.kind === 'wall').length };
  };
  const base = solo(0.1, false), hard = solo(1, false), mid = solo(0.5, false), dirty = solo(0.1, true);
  console.log('level .1/.5/1 best', base.best.toFixed(2), mid.best.toFixed(2), hard.best.toFixed(2));
  assert.equal(dirty.clean, Infinity, 'a lap that was assisted or driven by the AI never counts');
  assert.ok(mid.best < base.best - 3 && hard.best < mid.best - 2, 'skill is worth real time');
  assert.ok(hard.best < 53.8, `the best rival can do Kestrel in the low fifties in the starter car (${hard.best.toFixed(2)})`);
  assert.ok(base.walls === 0 && hard.walls <= 2, 'and does it without bouncing off the barriers');
  const p = parLap(kestrel, PRESETS[0].build); assert.ok(p > 40 && p < 90 && parLap(kestrel, PRESETS[0].build) === p, `par lap ${p.toFixed(1)}`);
  const { entry, field } = makeField({ teamId: 'player-team', driverId: 'player', build: PRESETS[0].build }, driver, 7, 20, 11, ADAPT.cap);
  assert.ok(entry.cars.filter((c) => c.driverId !== 'player' && c.level! > 0.7).length >= 15, 'a flat-out player meets a sharp field');
  const r = createRace({ format: { kind: 'sprint', laps: 3, trackId: kestrel.id }, ...entry, seed: 7 }, kestrel), ais = entry.drivers.map((d) => createAi(d));
  while (r.cars.some((c) => !c.finished) && r.time < 400) step(r, r.cars.map((c, i) => ais[i](r, c, field[i].approach, STEP)));
  assert.equal(r.cars.filter((c) => c.finished).length, 20, 'a full grid of sharp drivers still finishes');
});
