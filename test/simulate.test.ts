import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSave } from '../src/core/build.ts';
import { DEFAULT_CONFIG } from '../src/world/config.ts';
import { createWorld } from '../src/world/generate.ts';
import { advance, currentSeason, nextRound } from '../src/world/advance.ts';
import { playRound, simulateLeagueRound } from '../src/world/simulate.ts';
import { leagueStandings } from '../src/world/standings.ts';
import type { World } from '../src/world/types.ts';

const make = (seed: number) => { const c = newSave().career; return createWorld(seed, DEFAULT_CONFIG, { team: c.team, driver: c.driver, leagueId: 'feeder' }); };
/** The player's league needs a real result; stand in with the grid order. */
const play = (w: World) => { const s = currentSeason(w); w = advance(w, { type: 'travelToNext' }).world; return playRound(w, { feeder: { order: [...s.grids.feeder], dnf: [] } }); };

test('abstract rounds are deterministic and list every car once', () => {
  const w = make(3); const id = nextRound(w)!.round.id, a = simulateLeagueRound(w, 'league2', id), b = simulateLeagueRound(w, 'league2', id);
  assert.deepEqual(a, b); assert.equal(a.order.length + a.dnf.length, 20); assert.equal(new Set([...a.order, ...a.dnf]).size, 20);
  assert.notDeepEqual(simulateLeagueRound(w, 'league2', 'r2').order, a.order, 'a different round gives a different result');
});

test('a whole season plays out in every league and the season completes', () => {
  let w = make(4); const kinds: string[] = [];
  for (let i = 0; i < 12; i++) { const r = play(w); w = r.world; kinds.push(...r.events.map((e) => e.kind)); }
  assert.equal(currentSeason(w).status, 'complete'); assert.ok(kinds.includes('SeasonCompleted'));
  for (const lg of DEFAULT_CONFIG.leagues) { const t = leagueStandings(w, currentSeason(w), lg.id); assert.equal(t.length, 20, lg.id); assert.ok(t[0].points > t[19].points, lg.id); }
});

test('stronger teams win more, but not every time, and cars do drop out', () => {
  const w = make(5), id = 'r1', grid = currentSeason(w).grids.league3, team = (d: string) => w.teams[w.drivers[d].teamId!];
  const strength = (d: string) => 0.5 * team(d).rating.racePace + 0.15 * team(d).rating.oneLap + 0.35 * w.drivers[d].pace;
  const ranked = [...grid].sort((a, b) => strength(b) - strength(a)), top = new Set(ranked.slice(0, 5)), winners = new Set<string>(); let topWins = 0, dnfs = 0, cars = 0;
  for (let k = 0; k < 300; k++) { const v = structuredClone(w); v.seed = 1000 + k; const r = simulateLeagueRound(v, 'league3', id); winners.add(r.order[0]); if (top.has(r.order[0])) topWins++; dnfs += r.dnf.length; cars += 20; }
  assert.ok(topWins / 300 > 0.5, `the strongest five should win most races (${topWins}/300)`); assert.ok(winners.size >= 6, `upsets happen (${winners.size} different winners)`);
  assert.ok(dnfs / cars > 0.015 && dnfs / cars < 0.12, `retirements are occasional (${(dnfs / cars).toFixed(3)})`);
});

test('every world seed makes a valid grid (no shared car numbers)', () => { for (let s = 1; s <= 80; s++) make(s); });

import { completeTransition, playerOffer, prepareTransition } from '../src/world/transition.ts';
import { gridProblems, playerLeague } from '../src/world/advance.ts';
const season = (w: World) => { for (let i = 0; i < 12; i++) { const lid = playerLeague(w), s = currentSeason(w); w = advance(w, { type: 'travelToNext' }).world; w = playRound(w, { [lid]: simulateLeagueRound(w, lid, nextRound(w)!.round.id) }).world; void s; } return w; };

test('promotion and relegation over several seasons keep every grid valid and only move main teams', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let w = make(seed); const everMoved = new Set<string>();
    for (let y = 0; y < 6; y++) {
      w = season(w); const before = Object.fromEntries(Object.values(w.teams).map((t) => [t.id, t.leagueId]));
      w = prepareTransition(w).world; const tr = currentSeason(w).transition!;
      assert.ok(tr.offers.length > 0 && tr.offers.length <= 5 * 4, 'offers exist');
      for (const o of tr.offers) assert.equal(w.teams[o.teamId].cls, 'main', 'only main teams are offered promotion');
      const o = playerOffer(w); w = completeTransition(w, o ? y % 2 === 0 : undefined).world;
      assert.deepEqual(gridProblems(w), [], `seed ${seed} year ${y + 1}`);
      for (const t of Object.values(w.teams)) if (before[t.id] !== undefined && before[t.id] !== t.leagueId && t.cls === 'background' && t.leagueId !== null && before[t.id] !== null) everMoved.add(t.id);
      assert.equal(currentSeason(w).year, y + 2); assert.equal(currentSeason(w).status, 'active');
    }
    assert.equal(everMoved.size, 0, 'a background team never changes league (it can only be displaced into a reserve pool and back)');
  }
});

test('the player chooses promotion and a relegated player keeps their team', () => {
  let w = season(make(7)); w = prepareTransition(w).world; const o = playerOffer(w), before = playerLeague(w);
  if (o) { assert.throws(() => completeTransition(w), /accept or decline/); const d = completeTransition(w, false).world; assert.equal(playerLeague(d), before, 'declining keeps you in place'); const a = completeTransition(w, true).world; assert.notEqual(playerLeague(a), before); }
  else assert.ok(completeTransition(w).world.teams[Object.values(w.teams).find((t) => t.player)!.id]);
});
