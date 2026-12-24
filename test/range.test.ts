import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, clone, newSave, parseSave } from '../src/core/build.ts';
import { carStats } from '../src/core/stats.ts';
import { CATALOGUE, buyMissing, engineRisk, lockReason, newAssets, required, runningPerRace, TEST_CASH, type Part } from '../src/core/parts.ts';
import { AERO_STYLES, ASSIST_MODELS, CHASSIS_MODELS, CONTROL_MODELS, EMITTER_MODELS, ENGINE_MODELS } from '../src/core/models.ts';
import { createRace, step } from '../src/race/sim.ts';
import { RIVAL_BUILDS, buildLevel, rivalPool } from '../src/core/rivals.ts';
import { createAi } from '../src/race/ai.ts';
import { createTrack, PROVING } from '../src/race/track.ts';

const AERO_BASE: Record<string, [number, number, number, number]> = { frontWing: [1.2, 0.04, 0, 0.016], canards: [0.6, 0.035, 0, 0.01], fenders: [0.4, 0, 0.05, -0.006], rearWing: [1.8, 0, 0.25, 0.026], winglets: [0.4, 0.01, 0.12, 0.006], diffuser: [1.2, 0, 0.08, 0.004] };
/** everything a part offers, each number turned so that more is better */
function virtues(p: Part): number[] {
  const g = p.mods, cost = [-p.price, -p.lvl, p.partner ? -2 : p.sponsor ? -1 : 0]; // a Partner-only part asks the biggest favour of all
  if (p.slot === 'chassis') { const m = CHASSIS_MODELS[p.model as keyof typeof CHASSIS_MODELS]; return [...cost, -m.mass * (g.massMul ?? 1), -m.drag * (g.drag ?? 1), m.stability, m.tough, m.turn, m.grip]; }
  if (p.slot === 'engine') { const m = ENGINE_MODELS[p.model as keyof typeof ENGINE_MODELS]; return [...cost, m.thrust * (g.thrust ?? 1), m.top * (g.top ?? 1), -(m.mass + (g.massAdd ?? 0)), m.spool, -m.teu, -m.risk * (g.risk ?? 1), -p.service!, -m.drag]; }
  if (p.slot === 'control') { const m = CONTROL_MODELS[p.model as keyof typeof CONTROL_MODELS]; return [...cost, m.turn * (g.turn ?? 1), m.stability + (g.stab ?? 0), -m.drag * (g.drag ?? 1), m.steer, m.tough, -m.mass]; }
  if (p.slot === 'emitter') { const m = EMITTER_MODELS[p.model as keyof typeof EMITTER_MODELS]; return [...cost, -p.price / p.life!, p.life!, m.lift * (g.lift ?? 1), m.travel + (g.travel ?? 0), m.hold * (g.hold ?? 1), -m.drag, -m.mass, m.tough]; }
  if (p.slot === 'aero') { const s = AERO_STYLES[p.grade as keyof typeof AERO_STYLES], [grip, turn, stab, drag] = AERO_BASE[p.model]; return [...cost, grip * s.grip, turn * s.turn, stab * s.stability, -drag * (drag < 0 ? 2 - s.drag : s.drag), -s.mass, s.tough]; }
  if (p.slot === 'assist') { const m = ASSIST_MODELS[p.model as keyof typeof ASSIST_MODELS]; return [...cost, m.response, m.precision, m.stability, -m.mass]; }
  return [...cost, p.model === 'light' ? 1 : 0, p.model === 'reinforced' ? 1 : 0];
}

test('the range: every part is the right answer to something (none is at least as good as another in every way for no more money, league or favour)', () => {
  const all = Object.values(CATALOGUE), bad: string[] = [];
  for (const a of all) for (const b of all) {
    if (a === b || a.slot !== b.slot || (a.slot === 'aero' && a.model !== b.model)) continue;
    const x = virtues(a), y = virtues(b);
    if (x.every((v, i) => v >= y[i] - 1e-9) && x.some((v, i) => v > y[i] + 1e-9)) bad.push(`${a.id} beats ${b.id}`);
  }
  assert.deepEqual(bad, []);
});

test('the range is large, every car figure is sane, and old saves still read', () => {
  assert.ok(Object.keys(CATALOGUE).length >= 140, `${Object.keys(CATALOGUE).length} parts`);
  const base = clone(PRESETS[0].build);
  for (const p of Object.values(CATALOGUE)) {
    const b = clone(base); b.grades = {};
    if (p.slot === 'chassis') { b.chassis = p.model as never; b.grades.chassis = p.grade as never; }
    else if (p.slot === 'engine') { b.engines = [p.model as never, p.model as never]; b.grades.e0 = b.grades.e1 = p.grade as never; }
    else if (p.slot === 'control') { b.control = p.model as never; b.grades.control = p.grade as never; }
    else if (p.slot === 'emitter') { if (p.model === 'emitter') b.grades.emitter = p.grade as never; else b.emitterModel = p.model as never; }
    else if (p.slot === 'aero') { b.aero = { ...b.aero, [p.model]: true }; b.aeroStyles = { [p.model]: p.grade } as never; }
    else if (p.slot === 'frame') b.frame = p.model as never;
    else b.assist = p.model as never;
    assert.ok(required(b)[p.id], `${p.id} is what the build asks for`);
    const s = carStats(b); for (const [k, v] of Object.entries(s)) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${p.id} ${k}`);
    assert.ok(s.thrust > 8 && s.thrust < 45 && s.topSpeed > 55 && s.topSpeed < 100 && s.mass > 0.7 && s.mass < 1.8, `${p.id}: thrust ${s.thrust.toFixed(1)} top ${s.topSpeed.toFixed(1)} mass ${s.mass.toFixed(2)}`);
  }
  const save = newSave(); assert.ok(parseSave(JSON.stringify(save)));
  save.career.team.entries[0].build.emitterModel = 'nope' as never; assert.equal(parseSave(JSON.stringify(save)), null);
});

test('locks: league and sponsor parts cannot be bought until earned', () => {
  const b = clone(PRESETS[0].build), a = newAssets(b); a.cash = TEST_CASH;
  b.chassis = 'wisp';
  assert.equal(lockReason(CATALOGUE['chassis:wisp:std'], { lvl: 0, sponsors: [] }), 'league');
  assert.ok(buyMissing(a, b, 0, { lvl: 0, sponsors: [] }).locked?.length); assert.equal(a.cash, TEST_CASH);
  assert.equal(lockReason(CATALOGUE['chassis:sovereign:std'], { lvl: 4, sponsors: [] }), 'sponsor');
  assert.equal(lockReason(CATALOGUE['chassis:sovereign:std'], { lvl: 4, sponsors: ['aurelle'] }), null);
  assert.ok(buyMissing(a, b, 0, { lvl: 3, sponsors: [] }).ok);
});

test('maintenance: full service never gives trouble; skimping saves money, and sometimes costs an engine', () => {
  const b = clone(PRESETS[0].build), full = runningPerRace(b);
  assert.deepEqual(engineRisk(b, 0), { fade: 0, fail: 0 });
  b.upkeep = 'minimum'; assert.ok(runningPerRace(b) < full && engineRisk(b, 0).fail > 0);
  b.upkeep = 'none';
  const track = createTrack(PROVING), driver = { id: 'player', name: 'P', pace: 0.7, consistency: 0.7, racecraft: 0.7, persona: { aggression: 0.5, discipline: 0.5 } };
  const run = (build: typeof b, seed: number) => createRace({ format: { kind: 'sprint', laps: 2, trackId: track.id }, cars: [{ teamId: 't', driverId: 'player', build }], drivers: [driver], seed }, track);
  let seed = 1; while (!run(b, seed).cars[0].faults?.length) seed++;
  const r = run(b, seed), c = r.cars[0], ai = createAi(driver), thrust = c.stats.thrust;
  while (!c.finished && r.time < 300) step(r, [ai(r, c, 'balanced', 1 / 120)], 1 / 120);
  assert.ok(c.finished, 'it limps home'); assert.ok(r.events.some((e) => e.kind === 'engine')); assert.ok(c.stats.thrust < thrust);
  for (let s = 1; s < 40; s++) assert.ok(!run(PRESETS[0].build, s).cars[0].faults, 'a serviced car never draws trouble');
});

test('rivals: every car is a real set of parts, and a league only meets what it can buy', () => {
  for (const b of RIVAL_BUILDS) { for (const id of Object.keys(required(b))) assert.ok(CATALOGUE[id] && !CATALOGUE[id].sponsor, id); const save = newSave(); save.career.team.entries[0].build = b; assert.ok(parseSave(JSON.stringify(save))); }
  for (let lvl = 0; lvl <= 4; lvl++) { const pool = rivalPool(lvl); assert.ok(pool.length >= 4, `level ${lvl}: ${pool.length}`); assert.ok(pool.every((b) => buildLevel(b) <= lvl)); }
});
