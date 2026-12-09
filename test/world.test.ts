import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, newSave, parseSave } from '../src/core/build.ts';
import { DEFAULT_CONFIG, formatDay, roundDays, type WorldConfig } from '../src/world/config.ts';
import { createWorld } from '../src/world/generate.ts';
import { advance, configOf, currentSeason, gridProblems, nextRound, playerLeague, playerTeam, type Action } from '../src/world/advance.ts';
import { leagueStandings, teamStandings } from '../src/world/standings.ts';
import { createBus } from '../src/world/bus.ts';
import { ensureWorld } from '../src/world/save.ts';
import { fieldFromWorld } from '../src/world/field.ts';
import type { World, WorldEvent } from '../src/world/types.ts';
import { createTrack } from '../src/race/track.ts';
import { STEP, createRace, step } from '../src/race/sim.ts';
import { createAi } from '../src/race/ai.ts';

const seat = () => { const c = newSave().career; return { team: c.team, driver: c.driver, leagueId: 'feeder' }; };
const make = (cfg: WorldConfig = DEFAULT_CONFIG, seed = 5, leagueId = 'feeder') => createWorld(seed, cfg, { ...seat(), leagueId });
/** Plays one round for every league with a made-up but valid result (finishing order = grid order rotated by the round index). */
const round = (w: World, k: number): Action => {
  const s = currentSeason(w), id = nextRound(w)!.round.id;
  return { type: 'recordRound', roundId: id, results: Object.fromEntries(Object.entries(s.grids).map(([lid, g]) => [lid, { order: [...g.slice(k % g.length), ...g.slice(0, k % g.length)], dnf: [] }])) };
};
function play(w: World, rounds = Infinity) {
  const events: WorldEvent[] = []; let k = 0;
  while (nextRound(w) && k < rounds) { for (const a of [{ type: 'travelToNext' } as Action, round(w, k)]) { const r = advance(w, a); w = r.world; events.push(...r.events); } k++; }
  return { w, events };
}

test('a new world has five valid 20-car leagues with persistent teams, a mix of main and background teams, and two-car teams only where allowed', () => {
  const w = make();
  assert.deepEqual(gridProblems(w), []);
  const s = currentSeason(w);
  assert.deepEqual(Object.keys(s.grids), ['league1', 'league2', 'league3', 'league4', 'feeder']);
  for (const lg of DEFAULT_CONFIG.leagues) {
    assert.equal(s.grids[lg.id].length, lg.capacity);
    const teams = Object.values(w.teams).filter((t) => t.leagueId === lg.id), two = teams.filter((t) => t.entries.length === 2).length;
    assert.equal(two, lg.twoCarTeams, `${lg.id} two-car teams`);
    assert.ok(teams.some((t) => t.cls === 'main') && teams.some((t) => t.cls === 'background'), `${lg.id} has both classes`);
    assert.ok(Object.values(w.teams).filter((t) => t.reserveFor === lg.id && t.leagueId === null).length === lg.reserveTeams, 'reserve teams exist');
  }
  assert.equal(playerLeague(w), 'feeder'); assert.equal(playerTeam(w).cls, 'main');
  const names = Object.values(w.drivers).map((d) => d.name); assert.equal(new Set(names).size, names.length, 'driver names are unique');
  const teamNames = Object.values(w.teams).map((t) => t.name); assert.equal(new Set(teamNames).size, teamNames.length, 'team names are unique');
  assert.ok(Object.values(w.teams).every((t) => t.rating.oneLap >= 0 && t.rating.racePace <= 1), 'ratings in range');
});
test('world creation is deterministic for a seed and different for another', () => {
  assert.deepEqual(make(DEFAULT_CONFIG, 7), make(DEFAULT_CONFIG, 7)); assert.notDeepEqual(make(DEFAULT_CONFIG, 7).teams, make(DEFAULT_CONFIG, 8).teams);
});
test('a full default season: the date moves only on player actions, terms and championships fire from what happened, history stays intact', () => {
  let w = make(); const c = configOf(w), days = roundDays(c);
  assert.equal(w.day, c.startDay, 'a new world does not run its own clock');
  assert.throws(() => advance(w, round(w, 0)), /not at an event/, 'nothing can be recorded before the player travels to the event');
  w = advance(w, { type: 'travelToNext' }).world; assert.equal(w.day, days[0]);
  assert.throws(() => advance(w, { type: 'travelToNext' }), /already at the event/);
  const before = w.day; w = advance(w, round(w, 0)).world; assert.equal(w.day, before, 'finishing a race does not move the date; travelling does');
  const r = play(w), kinds = (k: string) => r.events.filter((e) => e.kind === k);
  const all = r.w.log, k = (x: string) => all.filter((e) => e.kind === x);
  assert.equal(k('RoundCompleted').length, 12); assert.equal(k('TermCompleted').length, 4); assert.equal(k('ChampionshipCompleted').length, 5); assert.equal(k('SeasonCompleted').length, 1);
  const t1 = all.findIndex((e) => e.kind === 'TermCompleted' && e.term === 't1'); assert.ok(t1 > 0 && all[t1 - 1].kind === 'RoundCompleted' && all[t1 - 1].round === 'r3', 'term 1 completes the moment round 3 does');
  assert.equal(currentSeason(r.w).status, 'complete'); assert.equal(nextRound(r.w), null);
  assert.equal(r.w.day, days[11], 'the date ends on the last event');
  assert.equal(formatDay(c, days[0]), '6 Jan 2140');
  assert.equal(Object.keys(currentSeason(r.w).results).length, 12, 'every round is kept');
});
test('nothing is hard-coded: a different shape of sport (3 leagues of 12 cars, 7 rounds, terms of 2 and 5) works end to end', () => {
  const cfg: WorldConfig = {
    ...DEFAULT_CONFIG,
    leagues: DEFAULT_CONFIG.leagues.slice(2, 5).map((l, i) => ({ ...l, tier: i, capacity: 12, twoCarTeams: i === 0 ? 3 : 0, reserveTeams: 1, reserveDrivers: 1, promotion: i === 0 ? null : l.promotion })),
    calendar: DEFAULT_CONFIG.calendar.slice(0, 7), terms: [{ id: 'a', name: 'A', rounds: ['r1', 'r2'] }, { id: 'b', name: 'B', rounds: ['r3', 'r4', 'r5', 'r6', 'r7'] }],
  };
  const w = make(cfg, 3, 'league4'), s = currentSeason(w);
  assert.deepEqual(gridProblems(w), []); assert.deepEqual(Object.keys(s.grids), ['league3', 'league4', 'feeder']); assert.ok(Object.values(s.grids).every((g) => g.length === 12));
  const { w: end, events } = play(w), count = (k: string) => events.filter((e) => e.kind === k).length;
  assert.equal(count('RoundCompleted'), 7); assert.equal(count('TermCompleted'), 2); assert.equal(count('ChampionshipCompleted'), 3); assert.equal(count('SeasonCompleted'), 1);
  assert.equal(events.find((e) => e.kind === 'TermCompleted')!.term, 'a'); assert.equal(currentSeason(end).status, 'complete');
});
test('standings: points table, countback tie-break, team totals; results must list every car exactly once', () => {
  const w = make(), s = currentSeason(w), g = s.grids.feeder;
  let x = advance(w, { type: 'travelToNext' }).world;
  assert.throws(() => advance(x, { type: 'recordRound', roundId: 'r1', results: { feeder: { order: g.slice(1), dnf: [] } } }), /every car/);
  assert.throws(() => advance(x, { type: 'recordRound', roundId: 'r2', results: { feeder: { order: g, dnf: [] } } }), /scheduled event/);
  x = advance(x, { type: 'recordRound', roundId: 'r1', results: { feeder: { order: g, dnf: [] } } }).world;
  const t1 = leagueStandings(x, currentSeason(x), 'feeder'); assert.deepEqual(t1.slice(0, 3).map((r) => r.points), [25, 18, 15]); assert.equal(t1[0].driverId, g[0]); assert.equal(t1[10].points, 0);
  x = advance(advance(x, { type: 'travelToNext' }).world, { type: 'recordRound', roundId: 'r2', results: { feeder: { order: [g[1], g[0], ...g.slice(2)], dnf: [] } } }).world;
  const t2 = leagueStandings(x, currentSeason(x), 'feeder'); assert.equal(t2[0].points, 43); assert.equal(t2[1].points, 43); assert.equal(t2[0].driverId, g[0], 'level on points and on finishes: the order is stable, not random');
  assert.equal(teamStandings(x, currentSeason(x), 'feeder').reduce((a, t) => a + t.points, 0), t2.reduce((a, r) => a + r.points, 0));
});
test('the event bus lets systems subscribe by kind and leaves the world alone', () => {
  const bus = createBus(), seen: string[] = [], all: string[] = []; bus.on('TermCompleted', (e) => seen.push(e.term!)); bus.on('*', (e) => all.push(e.kind));
  const w = make(), { w: end, events } = play(w, 3); const snap = JSON.stringify(end); bus.dispatch(end, events);
  assert.deepEqual(seen, ['t1']); assert.ok(all.length >= 9); assert.equal(JSON.stringify(end), snap);
});
test('saves: a version-1 save gains a world (idempotent, survives JSON), the career is untouched, and the old validator still accepts it', () => {
  const old = newSave(); assert.equal(old.world, undefined); const career = JSON.stringify(old.career);
  const up = ensureWorld(old, 11); assert.equal(up.version, 2); assert.ok(up.world); assert.equal(JSON.stringify(up.career), career); assert.deepEqual(gridProblems(up.world!), []);
  const again = ensureWorld(up, 99); assert.equal(again.world, up.world);
  const back = parseSave(JSON.stringify(up)); assert.ok(back); assert.deepEqual(back!.world, up.world);
  assert.ok(parseSave(JSON.stringify(newSave())), 'version 1 saves still load');
});
test('a race field comes from the persistent grid and a real sim race records into the championship', { timeout: 120000 }, () => {
  let w = make(); const track = createTrack(), s = currentSeason(w);
  const { entry, field } = fieldFromWorld(w, 'feeder', 1, PRESETS[0].build);
  assert.equal(entry.cars.length, 20); assert.deepEqual([...entry.drivers.map((d) => d.id)].sort(), [...s.grids.feeder].sort(), 'same 20 competitors as the season grid');
  assert.equal(entry.drivers[11].id, 'player'); assert.equal(field[11].name, 'You');
  const again = fieldFromWorld(w, 'feeder', 1, PRESETS[0].build); assert.deepEqual(again.entry.drivers.map((d) => d.id), entry.drivers.map((d) => d.id), 'the same field for the same seed');
  const r = createRace({ format: { kind: 'sprint', laps: 1, trackId: track.id }, ...entry, seed: 1 }, track), ais = entry.drivers.map((d) => createAi(d));
  while (r.cars.some((c) => !c.finished) && r.time < 200) step(r, r.cars.map((c, i) => ais[i](r, c, field[i].approach, STEP)));
  const order = r.finishOrder, dnf = r.cars.filter((c) => !c.finished).map((c) => c.id);
  w = advance(w, { type: 'travelToNext' }).world; w = advance(w, { type: 'recordRound', roundId: 'r1', results: { feeder: { order, dnf } } }).world;
  const table = leagueStandings(w, currentSeason(w), 'feeder'); assert.equal(table[0].driverId, order[0]); assert.equal(table[0].points, 25);
});
