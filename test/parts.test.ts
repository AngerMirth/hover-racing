import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, clone, newSave, ENGINES } from '../src/core/build.ts';
import { carStats } from '../src/core/stats.ts';
import { CATALOGUE, START_CASH, buyMissing, buyOne, costOf, newAssets, required, runningPerRace, shortfall, TEST_CASH } from '../src/core/parts.ts';
import { DEFAULT_CONFIG } from '../src/world/config.ts';
import { createWorld } from '../src/world/generate.ts';
import { advance, configOf, currentSeason, nextRound } from '../src/world/advance.ts';
import { forfeitRound } from '../src/world/simulate.ts';
import { addRepairs, ensureAssets, settleTerms } from '../src/world/finance.ts';

const teu = (id: string) => ENGINES[id as keyof typeof ENGINES].teuPerEngine;

test('stock parts change nothing: grades absent and grades all std give identical stats', () => {
  for (const p of PRESETS) { const a = carStats(p.build), b = clone(p.build); b.grades = { chassis: 'std', e0: 'std', e1: 'std', control: 'std', emitter: 'std' }; assert.deepEqual(carStats(b), a); }
});

test('every required part exists in the catalogue, and grades are real trade-offs', () => {
  for (const p of PRESETS) for (const id of Object.keys(required(p.build))) assert.ok(CATALOGUE[id], id);
  const b = clone(PRESETS[0].build), base = carStats(b);
  b.grades = { chassis: 'pro' }; assert.ok(carStats(b).topSpeed >= base.topSpeed && carStats(b).thrust > base.thrust, 'a carbon tub is lighter and quicker');
  assert.ok(CATALOGUE[`chassis:${b.chassis}:pro`].price > CATALOGUE[`chassis:${b.chassis}:std`].price * 1.5, '...and much dearer');
  const c = clone(PRESETS[0].build); c.grades = { emitter: 'endure' }; const d = clone(PRESETS[0].build); d.grades = { emitter: 'stiff' };
  assert.ok(CATALOGUE['emitter:emitter:endure'].price > CATALOGUE['emitter:emitter:stiff'].price, 'endurance costs more up front');
  assert.ok(runningPerRace(c, teu) < runningPerRace(d, teu), '...and less per race than the stiff race emitter');
  assert.ok(carStats(d).lift > carStats(c).lift, 'the stiff one lifts more');
});

test('buying: the team owns its starting car; a new grade needs buying, and cash decides', () => {
  const s = newSave(), b = s.career.team.entries[0].build, a = newAssets(b);
  assert.equal(shortfall(b, a.owned).length, 0, 'nothing missing at the start'); assert.equal(a.cash, START_CASH);
  b.grades = { e0: 'pro' }; const list = shortfall(b, a.owned); assert.equal(list.length, 1); assert.equal(list[0].qty, 1);
  const cost = costOf(list); assert.ok(cost > a.cash, 'a works engine is out of reach on the opening balance');
  assert.equal(buyMissing(a, b).ok, false); assert.equal(a.cash, START_CASH, 'nothing was taken');
  a.cash += TEST_CASH; const r = buyMissing(a, b); assert.ok(r.ok && r.bought === 1); assert.equal(a.cash, START_CASH + TEST_CASH - cost); assert.equal(shortfall(b, a.owned).length, 0);
  b.grades = { e0: 'std' }; assert.equal(shortfall(b, a.owned).length, 0, 'the old engine is still owned (a spare)');
  assert.ok(buyOne(a, 'aero:frontWing:std') && a.owned['aero:frontWing:std'] >= 1);
});

test('quarterly tick: running costs are billed once per finished term, not retroactively, and forfeits still cost', () => {
  const c = newSave().career, w0 = createWorld(5, DEFAULT_CONFIG, { team: c.team, driver: c.driver, leagueId: 'feeder' });
  const save = { ...newSave(), world: w0 }; ensureAssets(save); const a = save.assets!; assert.equal(settleTerms(save), 0);
  let w = save.world!; const per = runningPerRace(save.career.team.entries[0].build, teu);
  for (let i = 0; i < 3; i++) { w = advance(w, { type: 'travelToNext' }).world; w = forfeitRound(w, c.driver.id).world; save.world = w; if (i < 2) assert.equal(settleTerms(save), 0, 'a term is not billed until it is complete'); }
  const t1 = configOf(w, w.seasons[0]).terms[0]; addRepairs(save, w.seasons[0].year, t1.rounds[1], 300_000); addRepairs(save, w.seasons[0].year, t1.rounds[1], 100_000);
  assert.equal(settleTerms(save), 1); assert.equal(a.cash, START_CASH - per * 3 - 400_000, 'repairs are billed with the term'); assert.equal(settleTerms(save), 0, 'charged once');
  assert.equal(a.ledger.filter((l) => l.kind === 'repair').length, 1, 'one line per race, not per stop'); assert.equal(a.ledger.find((l) => l.kind === 'repair')!.amount, -400_000);
  assert.ok(currentSeason(w).next === 3 && nextRound(w));
  const old = { ...newSave(), world: w }; ensureAssets(old); assert.equal(settleTerms(old), 0, 'a save made mid-season is not billed for terms already played');
});

