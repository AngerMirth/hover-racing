import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave } from '../src/core/build.ts';
import { ensureWorld } from '../src/world/save.ts';
import { advance, gridProblems, currentSeason, playerTeam, nextRound } from '../src/world/advance.ts';
import { playRound, simulateLeagueRound } from '../src/world/simulate.ts';
import { completeTransition, prepareTransition, playerOffer } from '../src/world/transition.ts';
import { fieldFromWorld } from '../src/world/field.ts';
import { knownTies } from '../src/world/ties.ts';
import { CLASH, FEUD, RUMOUR, grudgeOf, noteClashes, seatOf } from '../src/world/rival.ts';
import type { World } from '../src/world/types.ts';

const fresh = (seed = 5) => ensureWorld(newSave(), seed);
const tier = (w: World, id: string) => w.configs[0].leagues.find((l) => l.id === seatOf(w, id)!.leagueId)!.tier;
/** a season in which the player finishes first every time and the rival always finishes `at` */
function season(w: World, at: number) {
  const me = playerTeam(w).entries[0].driverId;
  while (nextRound(w)) {
    const lid = playerTeam(w).leagueId!, rival = w.rivalId!, round = nextRound(w)!.round.id, results: Record<string, { order: string[]; dnf: string[] }> = {};
    for (const lg of w.configs[0].leagues) {
      const base = simulateLeagueRound(w, lg.id, round), all = [...base.order, ...base.dnf], order = all.filter((id) => id !== me && id !== rival);
      if (all.includes(rival)) order.splice(at, 0, rival);
      if (lg.id === lid) order.unshift(me);
      results[lg.id] = { order, dnf: [] };
    }
    w = playRound(advance(w, { type: 'travelToNext' }).world, results).world;
  }
  return w;
}
/** the change of season; with `up`, the player is given a place in the league above */
const turn = (w: World, up = false) => {
  const p = prepareTransition(w).world, t = playerTeam(p), tr = currentSeason(p).transition!;
  if (up) tr.offers = [{ leagueId: t.leagueId!, teamId: t.id, pathway: 'sprints', rank: 1 }, ...tr.offers.filter((o) => o.leagueId !== t.leagueId && o.teamId !== t.id)];
  return completeTransition(p, playerOffer(p) ? up : undefined).world;
};

test('a childhood rival exists from the start, in your league, and older saves are given one', () => {
  const s = fresh(), w = s.world!, id = w.rivalId!;
  assert.equal(seatOf(w, id)!.leagueId, playerTeam(w).leagueId);
  assert.ok(!seatOf(w, id)!.team.player);
  delete w.rivalId;
  assert.equal(ensureWorld(s).world!.rivalId, id);
  const card = knownTies(s).find((g) => g.id === 'paddock')!.ties[0];
  assert.equal(card.b, w.drivers[id].name); assert.match(card.word, /Childhood rival/); assert.match(card.note, /in your league/);
});

test('the rival goes after you harder than anyone', () => {
  const s = fresh(), w = s.world!, f = fieldFromWorld(w, 'feeder', 9, s.career.team.entries[0].build);
  const rel = f.entry.relations!, mine = rel.find((x) => x.from === w.rivalId)!;
  assert.ok(rel.every((x) => x === mine || x.regard > mine.regard));
});

test('a rival who keeps up follows you up the leagues; one who does not stays and pushes harder', () => {
  let w = turn(season(fresh().world!, 1), true);
  assert.equal(currentSeason(w).year, 2); assert.equal(playerTeam(w).leagueId, 'league4');
  assert.equal(seatOf(w, w.rivalId!)!.leagueId, 'league4');
  assert.deepEqual(gridProblems(w), []);
  w = turn(season(w, 18), true);
  assert.ok(tier(w, w.rivalId!) > tier(w, playerTeam(w).entries[0].driverId), 'left behind');
  assert.ok(w.rivalDrive! > 0); assert.deepEqual(gridProblems(w), []);
  const was = tier(w, w.rivalId!);
  w = turn(season(w, 1));
  assert.ok(tier(w, w.rivalId!) <= was);
  assert.deepEqual(gridProblems(w), []);
});

test('a grudge needs repeated heavy contact, and fades if left alone', () => {
  const s = fresh(), w = s.world!, me = s.career.driver.id, them = currentSeason(w).grids.feeder.find((id) => id !== me && id !== w.rivalId)!;
  const hit = (p: number) => ({ kind: 'contact', cars: [me, them], detail: String(p) });
  assert.equal(noteClashes(w, me, [hit(15)]), null);
  assert.equal(noteClashes(w, me, [hit(4), hit(5), hit(6)]), null);
  assert.equal(noteClashes(w, me, [hit(12), hit(10)]), them);
  assert.equal(grudgeOf(w, them), 0, 'one scrappy race is not a grudge');
  noteClashes(w, me, [hit(12), hit(10)]);
  assert.ok(w.heat![them] >= RUMOUR); assert.equal(grudgeOf(w, them), 1);
  const paddock = () => knownTies(s).find((g) => g.id === 'paddock')!.ties;
  assert.equal(paddock()[1].how, 'rumour');
  noteClashes(w, me, [hit(12), hit(10)]); noteClashes(w, me, [hit(12), hit(10)]);
  assert.ok(w.heat![them] >= FEUD); assert.equal(paddock()[1].how, 'public');
  for (let i = 0; i < CLASH * 4; i++) noteClashes(w, me, []);
  assert.equal(paddock().length, 1);
});
