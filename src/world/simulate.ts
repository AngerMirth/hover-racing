import { advance, configOf, currentSeason, nextRound, playerLeague, type Action } from './advance.ts';
import { rng } from './rng.ts';
import type { LeagueRound, World, WorldEvent } from './types.ts';

/**
 * Abstract race for a league the player is not racing in. No physics: each car's day is its team's race pace and one-lap pace, its driver's pace,
 * and luck that grows with the team's inconsistency and risk; reliability decides who does not finish. Pure and deterministic for the world seed,
 * season, round and league, so the same world always plays out the same way. Only the finishing order is produced (no lap times yet).
 */
export type Kind = 'race' | 'quali';
/** One car's performance on one day. Qualifying is its own discipline (one-lap pace first, wider luck, so pole is harder to win than a race) and is NOT the race score times a factor. `strength` overrides the rated strength (used for the player's car, which has no generated rating). */
export function carScore(w: World, id: string, r: () => number, kind: Kind = 'race', strength?: number) {
  const gauss = () => (r() + r() + r() + r() - 2) * 1.2; // roughly normal, sd ~0.7
  const d = w.drivers[id], t = d?.teamId ? w.teams[d.teamId] : undefined, q = t?.rating ?? { oneLap: 0.5, racePace: 0.5, reliability: 0.7, consistency: 0.6, risk: 0.5 };
  const steady = 0.5 * q.consistency + 0.5 * d.consistency, wild = (0.06 + 0.16 * (1 - steady) + 0.08 * q.risk) * (kind === 'quali' ? 1.25 : 1);
  const base = strength ?? (kind === 'quali' ? 0.55 * q.oneLap + 0.1 * q.racePace + 0.35 * d.pace : 0.5 * q.racePace + 0.15 * q.oneLap + 0.35 * d.pace);
  const dnf = kind === 'race' && r() < 0.01 + 0.09 * (1 - q.reliability) + 0.03 * q.risk * (1 - d.consistency);
  return { score: base + gauss() * wild, dnf };
}
/** A finishing order for any set of cars (used for league rounds and promotion sprints). */
export function raceOrder(w: World, ids: string[], r: () => number, strengths: Record<string, number> = {}): LeagueRound {
  const rows = ids.map((id) => ({ id, ...carScore(w, id, r, 'race', strengths[id]) }));
  return { order: rows.filter((x) => !x.dnf).sort((a, b) => b.score - a.score).map((x) => x.id), dnf: rows.filter((x) => x.dnf).map((x) => x.id) };
}
export function simulateLeagueRound(w: World, leagueId: string, roundId: string): LeagueRound {
  const s = currentSeason(w);
  return raceOrder(w, s.grids[leagueId], rng(w.seed, s.year, roundId, leagueId, 'abstract'));
}

/**
 * Records a round for the player's league (the real race) and simulates every other league's same round, so the whole world moves together.
 * Leagues already in `results` are left alone. This is the call the game uses; `advance` stays strict.
 */
export function playRound(w: World, results: Record<string, LeagueRound>): { world: World; events: WorldEvent[] } {
  const s = currentSeason(w), c = configOf(w, s), nr = nextRound(w);
  if (!nr) throw new Error('no event left on the calendar');
  const all = { ...results };
  for (const lg of c.leagues) if (!all[lg.id]) all[lg.id] = simulateLeagueRound(w, lg.id, nr.round.id);
  return advance(w, { type: 'recordRound', roundId: nr.round.id, results: all } as Action);
}

/**
 * The player's team forfeits this round: their car does not start (listed last among the non-finishers, no points), every other car and league is simulated as normal,
 * the round is recorded and the season moves on one week. Only valid at an event.
 */
export function forfeitRound(w: World, driverId: string): { world: World; events: WorldEvent[] } {
  const nr = nextRound(w); if (!nr) throw new Error('no event left on the calendar');
  const lid = playerLeague(w), base = simulateLeagueRound(w, lid, nr.round.id);
  return playRound(w, { [lid]: { order: base.order.filter((id) => id !== driverId), dnf: [...base.dnf.filter((id) => id !== driverId), driverId] } });
}
