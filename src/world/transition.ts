import { configOf, currentSeason, emit, playerTeam, startSeason } from './advance.ts';
import { leagueOf, type LeagueConfig } from './config.ts';
import { BASES, LIVERY_IDS, makeRating } from './generate.ts';
import { namer } from './names.ts';
import { hash, rng, shuffle } from './rng.ts';
import { rivalForm, rivalSeason } from './rival.ts';
import { carScore, raceOrder } from './simulate.ts';
import { leagueStandings } from './standings.ts';
import type { DriverRec, PromotionOffer, TeamRec, Transition, World, WorldEvent } from './types.ts';

/**
 * The end-of-season process, in two player-visible steps so the player can see the offers before the moves happen:
 *  1. `prepareTransition`: promotion sprints, promotion offers and relegations are decided from the finished season (deterministic, stored).
 *  2. `completeTransition`: the moves are made (AI main teams accept every offer, the player chooses), every grid is brought back to capacity from the
 *     persistent reserve pools, and the next season starts. Nothing here knows a league name, a league count or a number of cars.
 * Rules (user decisions 2026-12-09): relegation = main teams with a car in the bottom places; background teams never move; promotion offers come from the
 * top half; the player may decline an offer; a relegated player keeps their team (a `TeamRelegated` event with `player: true` is the hook for a later setback).
 */

type Pathway = (ctx: { w: World; league: LeagueConfig; eligible: string[]; sprintPoints: Map<string, number>; taken: Set<string>; r: () => number }) => string[];
const mainTeamOf = (w: World, driverId: string) => { const t = w.drivers[driverId]?.teamId ? w.teams[w.drivers[driverId].teamId!] : undefined; return t && t.cls === 'main' && t.leagueId ? t : undefined; };

/** Modular selection pathways: each returns team ids in priority order. Offer slots beyond the pathways simply stay empty ("five potential offers, not five guaranteed promotions"). */
export const PATHWAYS: Record<string, Pathway> = {
  /** the best performers across the promotion sprints */
  sprints: ({ w, eligible, sprintPoints }) => {
    const best = new Map<string, number>();
    for (const id of eligible) { const t = mainTeamOf(w, id); if (t) best.set(t.id, Math.max(best.get(t.id) ?? -1, sprintPoints.get(id) ?? 0)); }
    return [...best.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id).slice(0, 3);
  },
  /** EXTENSION POINT: the crowd favourite. The popularity system does not exist yet, so this offers nobody. */
  crowd: () => [],
  /** the fastest single qualifying lap among main teams not already offered promotion */
  wildcard: ({ w, eligible, taken, r }) => {
    let best: { id: string; score: number } | null = null;
    for (const id of eligible) { const t = mainTeamOf(w, id); if (!t || taken.has(t.id)) continue; const s = carScore(w, id, r, 'quali').score; if (!best || s > best.score) best = { id: t.id, score: s }; }
    return best ? [best.id] : [];
  },
};
const DEFAULT_PATHWAYS = ['sprints', 'crowd', 'wildcard'];

const maxCars = (lg: LeagueConfig) => (lg.twoCarTeams > 0 ? 2 : 1);
const carsOf = (t: TeamRec) => t.entries.length;
const tiers = (w: World) => [...configOf(w).leagues].sort((a, b) => a.tier - b.tier);

/** Step 1. Needs a completed season. */
export function prepareTransition(world: World): { world: World; events: WorldEvent[] } {
  const w = structuredClone(world), s = currentSeason(w), c = configOf(w, s), out: WorldEvent[] = [];
  if (s.status !== 'complete') throw new Error('the season is not complete'); if (s.transition) throw new Error('the transition has already been prepared');
  const tr: Transition = { sprints: {}, offers: [], relegations: {} };
  for (const lg of c.leagues) {
    const table = leagueStandings(w, s, lg.id);
    if (lg.relegation) { // main teams with a car in the bottom places
      const bottom = table.slice(table.length - lg.relegation.places), ids = new Set<string>();
      for (const row of bottom) { const t = mainTeamOf(w, row.driverId); if (t) ids.add(t.id); }
      tr.relegations[lg.id] = [...ids];
    }
    if (!lg.promotion || lg.tier === 0) continue;
    const eligible = table.slice(0, lg.promotion.eligible).map((x) => x.driverId), r = rng(w.seed, s.year, lg.id, 'promotion');
    // The player has no generated rating, so for the abstract sprints their car is as strong as its neighbours in the table (their real sprints come with the race-weekend stage).
    const strengths: Record<string, number> = {}, pi = table.findIndex((x) => x.teamId === playerTeam(w).id);
    if (pi >= 0 && pi < eligible.length) { const near = [table[pi - 1], table[pi + 1]].filter(Boolean).filter((x) => x.teamId !== playerTeam(w).id).map((x) => carScore(w, x.driverId, () => 0.5, 'race').score); if (near.length) strengths[table[pi].driverId] = near.reduce((a, b) => a + b, 0) / near.length; }
    const sprintPoints = new Map<string, number>(), table2 = c.points.find((p) => p.id === lg.points)?.points ?? [], runs: string[][] = [];
    for (let k = 0; k < 3; k++) { const res = raceOrder(w, eligible, rng(w.seed, s.year, lg.id, 'sprint', k), strengths); runs.push([...res.order, ...res.dnf]); res.order.forEach((id, i) => sprintPoints.set(id, (sprintPoints.get(id) ?? 0) + (table2[i] ?? 0))); }
    tr.sprints[lg.id] = runs;
    const taken = new Set<string>(); let rank = 1;
    for (const name of lg.promotion.pathways ?? DEFAULT_PATHWAYS) for (const teamId of PATHWAYS[name]({ w, league: lg, eligible, sprintPoints, taken, r })) {
      if (taken.has(teamId) || tr.offers.filter((o) => o.leagueId === lg.id).length >= lg.promotion.offers) continue;
      taken.add(teamId); tr.offers.push({ leagueId: lg.id, teamId, pathway: name, rank: rank++ });
      emit(w, out, 'PromotionOffered', { league: lg.id, data: { team: teamId, pathway: name } });
    }
  }
  s.transition = tr; return { world: w, events: out };
}

/** The offer the player's team holds, if any. */
export const playerOffer = (w: World): PromotionOffer | undefined => currentSeason(w).transition?.offers.find((o) => o.teamId === playerTeam(w).id);

/** Step 2. `playerAccepts` is required when the player holds an offer. */
export function completeTransition(world: World, playerAccepts?: boolean): { world: World; events: WorldEvent[] } {
  const w = structuredClone(world), s = currentSeason(w), c = configOf(w, s), out: WorldEvent[] = [], tr = s.transition;
  if (!tr) throw new Error('promotion sprints have not been run'); if (tr.done) throw new Error('the transition is already complete');
  const me = playerTeam(w).id, offer = tr.offers.find((o) => o.teamId === me);
  if (offer && playerAccepts === undefined) throw new Error('the player must accept or decline the promotion offer');
  const form = w.rivalId ? rivalForm(w) : null; // before anyone moves
  const L = tiers(w), movedUp = new Map<string, string>(), movedDown = new Map<string, string>();
  const rankOf = (leagueId: string) => { const m = new Map<string, number>(); leagueStandings(w, s, leagueId).forEach((row, i) => { if (!m.has(row.teamId)) m.set(row.teamId, i); }); return m; };
  const cap = (lg: LeagueConfig, t: TeamRec) => Math.min(carsOf(t), maxCars(lg));
  let promotedFromBelow = 0; // cars that left the league being looked at, upward, at the previous boundary
  let arrivals = 0;
  for (let i = 0; i < L.length - 1; i++) {
    const U = L[i], D = L[i + 1], down = (tr.relegations[U.id] ?? []).map((id) => w.teams[id]);
    for (const t of down) movedDown.set(t.id, D.id);
    const vacancy0 = promotedFromBelow + down.reduce((n, t) => n + carsOf(t), 0) - arrivals; // places in U that D's offers may fill
    let vacancy = Math.max(0, vacancy0), upCars = 0;
    for (const o of tr.offers.filter((x) => x.leagueId === D.id)) {
      const t = w.teams[o.teamId], wants = t.player ? playerAccepts === true : true; // AI main teams are ambitious and accept
      if (!wants) { emit(w, out, 'PromotionDeclined', { league: D.id, data: { team: t.id } }); continue; }
      const n = cap(U, t); if (n > vacancy || movedDown.has(t.id)) continue;
      movedUp.set(t.id, U.id); vacancy -= n; upCars += n;
    }
    arrivals = down.reduce((n, t) => n + cap(D, t), 0); promotedFromBelow = upCars;
  }
  const to = (t: TeamRec, lid: string) => { const lg = leagueOf(c, lid); while (t.entries.length > maxCars(lg)) { const e = t.entries.pop()!; const d = w.drivers[e.driverId]; d.teamId = null; d.reserveFor = lid; } t.leagueId = lid; };
  for (const [id, lid] of movedDown) { to(w.teams[id], lid); emit(w, out, 'TeamRelegated', { league: lid, data: { team: id, player: id === me } }); }
  for (const [id, lid] of movedUp) { to(w.teams[id], lid); emit(w, out, 'TeamPromoted', { league: lid, data: { team: id, player: id === me } }); }
  // bring every grid back to capacity from the persistent reserve pools (and back into them)
  for (const lg of c.leagues) {
    const rank = rankOf(lg.id), mine = () => Object.values(w.teams).filter((t) => t.leagueId === lg.id), size = () => mine().reduce((n, t) => n + carsOf(t), 0);
    while (size() > lg.capacity) { // displace the lowest-ranked background team (arrivals from other leagues are protected)
      const pick = mine().filter((t) => t.cls === 'background').sort((a, b) => (rank.get(b.id) ?? -1) - (rank.get(a.id) ?? -1))[0], excess = size() - lg.capacity;
      if (!pick) throw new Error(`${lg.id} is over capacity with no background team to displace`);
      if (carsOf(pick) > excess) for (let k = 0; k < excess; k++) { const e = pick.entries.pop()!, d = w.drivers[e.driverId]; d.teamId = null; d.reserveFor = lg.id; } // a two-car team gives up one car instead
      else { pick.leagueId = null; pick.reserveFor = lg.id; }
    }
    while (size() < lg.capacity) {
      const pool = Object.values(w.teams).filter((t) => t.leagueId === null && t.reserveFor === lg.id).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
      const team = pool ?? newEntry(w, lg, s.year);
      team.leagueId = lg.id; delete team.reserveFor;
      while (size() > lg.capacity && team.entries.length > 1) { const e = team.entries.pop()!; const d = w.drivers[e.driverId]; d.teamId = null; d.reserveFor = lg.id; }
    }
    // car numbers must be unique inside a league
    const seen = new Set<number>(), free = shuffle(Array.from({ length: 97 }, (_, k) => k + 3), rng(w.seed, s.year, lg.id, 'numbers'));
    const all = mine().flatMap((t) => t.entries.map((e) => ({ t, e }))).sort((a, b) => Number(!!b.t.player) - Number(!!a.t.player));
    for (const x of all) seen.add(x.e.number);
    const used = new Set<number>(); for (const x of all) { if (used.has(x.e.number)) { x.e.number = free.find((n) => !seen.has(n))!; seen.add(x.e.number); } used.add(x.e.number); }
  }
  if (form) rivalSeason(w, form);
  tr.done = true; startSeason(w).forEach((e) => out.push(e));
  return { world: w, events: out };
}

/**
 * Only when a reserve pool has run dry (two-car teams relegated into one-car leagues give up a car, so the pools slowly drain): a new one-car background
 * entry joins the sport, signing a free reserve driver if there is one. Deterministic. PLACEHOLDER names like the rest of the world.
 */
function newEntry(w: World, lg: LeagueConfig, year: number): TeamRec {
  const used = new Set([...Object.values(w.teams).map((t) => t.name), ...Object.values(w.drivers).map((d) => d.name)]);
  const k = Object.keys(w.teams).length, r = rng(w.seed, year, lg.id, 'entry', k), nm = namer(hash(w.seed, year, lg.id, k));
  const fresh = (next: () => string) => { let n = next(); for (let i = 0; i < 4000 && used.has(n); i++) n = next(); return n; };
  let d: DriverRec | undefined = Object.values(w.drivers).find((x) => x.teamId === null && x.reserveFor === lg.id);
  const id = `t-${lg.id}-n${k}`;
  if (!d) {
    const persona = { aggression: 0.15 + 0.8 * r(), discipline: 0.2 + 0.7 * r() };
    d = { id: `d-${lg.id}-n${k}`, name: fresh(nm.driver), pace: lg.pace[0] + (lg.pace[1] - lg.pace[0]) * (0.6 * r() + 0.4 * 0.3), consistency: 0.35 + 0.55 * r(), racecraft: 0.3 + 0.65 * r(), persona, teamId: id }; w.drivers[d.id] = d;
  }
  d.teamId = id; delete d.reserveFor;
  const taken = new Set(Object.values(w.teams).flatMap((t) => t.entries.map((e) => e.number)));
  const t: TeamRec = { id, name: fresh(nm.team), cls: 'background', leagueId: null, livery: LIVERY_IDS[Math.floor(r() * LIVERY_IDS.length)], entries: [{ driverId: d.id, number: Array.from({ length: 97 }, (_, i) => i + 3).find((n) => !taken.has(n)) ?? 99, preset: BASES[Math.floor(r() * BASES.length)] }], rating: makeRating(r, 0.3) };
  w.teams[id] = t; return t;
}
