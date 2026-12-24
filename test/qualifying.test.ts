import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, clone, newSave } from '../src/core/build.ts';
import { DEFAULT_CONFIG } from '../src/world/config.ts';
import { createWorld } from '../src/world/generate.ts';
import { advance, currentSeason, nextRound, playerLeague, weekendOf } from '../src/world/advance.ts';
import { gridFromTimes, rivalQualifying } from '../src/world/qualifying.ts';
import { forfeitRound } from '../src/world/simulate.ts';
import { fieldFromWorld } from '../src/world/field.ts';
import { KESTREL } from '../src/race/kestrel.ts';
import { createTrack } from '../src/race/track.ts';
import { QUALI_RUNUP, STEP, createRace, step } from '../src/race/sim.ts';
import { createAi } from '../src/race/ai.ts';
import { parLap } from '../src/race/par.ts';
import type { World } from '../src/world/types.ts';

const make = (seed = 5): World => { const c = newSave().career; return createWorld(seed, DEFAULT_CONFIG, { team: c.team, driver: c.driver, leagueId: 'feeder' }); };
const atEvent = (w: World) => advance(w, { type: 'travelToNext' }).world;
const me = (w: World) => w.drivers[Object.keys(w.drivers).find((id) => w.teams[w.drivers[id].teamId!]?.player)!].id;

test('a weekend runs garage, qualifying, garage, race in order, and the round clears it', () => {
  let w = atEvent(make()); const id = nextRound(w)!.round.id, s = () => currentSeason(w);
  assert.equal(weekendOf(s(), id)!.stage, 'garageQ');
  w = advance(w, { type: 'approveCar' }).world; assert.equal(weekendOf(s(), id)!.stage, 'qualifying');
  assert.throws(() => advance(w, { type: 'approveCar' }), /not in the garage/);
  const grid = s().grids.feeder, times = Object.fromEntries(grid.map((g, i) => [g, 60 + i])), order = gridFromTimes(grid, times);
  assert.throws(() => advance(w, { type: 'recordQualifying', roundId: id, order: order.slice(1), times }), /every car/);
  w = advance(w, { type: 'recordQualifying', roundId: id, order, times }).world; assert.equal(weekendOf(s(), id)!.stage, 'garageR');
  assert.throws(() => advance(w, { type: 'recordQualifying', roundId: id, order, times }), /not the current event/);
  w = advance(w, { type: 'approveCar' }).world; assert.equal(weekendOf(s(), id)!.stage, 'race');
  w = advance(w, { type: 'recordRound', roundId: id, results: Object.fromEntries(Object.entries(s().grids).map(([l, g]) => [l, { order: g, dnf: [] }])) }).world;
  assert.equal(s().weekend, undefined); assert.equal(weekendOf(s(), id), null);
  assert.ok(w.log.some((e) => e.kind === 'QualifyingCompleted'));
});

test('an old save at an event with no weekend record starts at the first garage stage', () => {
  const w = atEvent(make()); delete currentSeason(w).weekend; assert.equal(weekendOf(currentSeason(w), nextRound(w)!.round.id)!.stage, 'garageQ');
});

test('rival qualifying is deterministic, spread about par, and the grid puts no-time cars last', () => {
  const w = make(), lid = playerLeague(w), id = nextRound(w)!.round.id, par = () => 60, a = rivalQualifying(w, lid, id, par, 0, me(w)), b = rivalQualifying(w, lid, id, par, 0, me(w));
  assert.deepEqual(a, b); assert.equal(Object.keys(a).length, 19);
  const ts = Object.values(a).sort((x, y) => x - y); assert.ok(ts[0] > 60 * 0.97 && ts[0] < 60 * 1.01, `pole ${ts[0]}`); assert.ok(ts[18] < 60 * 1.09 && ts[18] > 60 * 1.03, `last ${ts[18]}`);
  const fast = rivalQualifying(w, lid, id, par, 0.2, me(w)); assert.ok(Object.keys(a).every((k) => fast[k] < a[k]), 'a quicker player meets a quicker field');
  const ids = Object.keys(a).concat('x'); assert.equal(gridFromTimes(ids, a).at(-1), 'x');
  const other = rivalQualifying(w, lid, 'r2', par, 0, me(w)); assert.notDeepEqual(other, a);
});

test('qualifying sets the grid: pole first, the player where the lap put them', () => {
  const w = atEvent(make()), s = currentSeason(w), lid = playerLeague(w), grid = s.grids[lid], order = [...grid].reverse();
  const f = fieldFromWorld(w, lid, 3, clone(PRESETS[0].build), 0, 11, order);
  assert.deepEqual(f.entry.drivers.map((d) => d.id), order); assert.equal(f.field[order.indexOf(me(w))].name, 'You');
});

test('a qualifying lap is a flying lap: timed from the line, one lap, close to the baseline lap', () => {
  const track = createTrack(KESTREL), build = clone(PRESETS[0].build), d = { id: 'q', name: 'Q', pace: 0.7, consistency: 0.7, racecraft: 0.7, persona: { aggression: 0.5, discipline: 0.5 } };
  const r = createRace({ format: { kind: 'qualifying', laps: 1, trackId: track.id }, cars: [{ teamId: 't', driverId: 'q', build, ride: 'medium' }], drivers: [d], seed: 1 }, track), c = r.cars[0], ai = createAi(d);
  assert.ok(c.progress < -QUALI_RUNUP + 5, `starts the run-up before the line: ${c.progress}`);
  while (!c.finished && r.time < 300) step(r, [ai(r, c, 'balanced', STEP)]);
  assert.ok(c.finished && c.lapTimes.length === 1, 'one lap, then the flag');
  assert.ok(r.time - c.lapTimes[0] > 3, 'the run-up is not part of the lap time');
  const par = parLap(track, build); assert.ok(c.lapTimes[0] > par * 0.93 && c.lapTimes[0] < par * 1.08, `flying lap ${c.lapTimes[0]} vs par ${par}`);
});

test('forfeiting the weekend records the round with the player not starting, moves the season on, and leaves the other leagues racing', () => {
  const w0 = make(), id = nextRound(w0)!.round.id, driver = me(w0);
  let w = atEvent(w0); const day = w.day, grid = currentSeason(w).grids.feeder, times = Object.fromEntries(grid.map((g, i) => [g, 60 + i]));
  w = advance(w, { type: 'approveCar' }).world; w = advance(w, { type: 'recordQualifying', roundId: id, order: gridFromTimes(grid, times), times }).world;
  w = forfeitRound(w, driver).world; const s = currentSeason(w);
  assert.equal(s.phase, 'between'); assert.equal(s.weekend, undefined); assert.equal(s.next, 1); assert.equal(w.day, day, 'the date stays at the round');
  const r = s.results[id].feeder; assert.ok(!r.order.includes(driver) && r.dnf[r.dnf.length - 1] === driver, 'the player did not start');
  assert.equal(r.order.length + r.dnf.length, grid.length); assert.ok(Object.keys(s.results[id]).length > 1, 'the other leagues raced');
  assert.notEqual(nextRound(w)?.round.id, id);
});
