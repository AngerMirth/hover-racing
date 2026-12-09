import { advance, configOf, currentSeason, nextRound, type Action } from './advance.ts';
import { rng } from './rng.ts';
import type { LeagueRound, World, WorldEvent } from './types.ts';

/**
 * Abstract race for a league the player is not racing in. No physics: each car's day is its team's race pace and one-lap pace, its driver's pace,
 * and luck that grows with the team's inconsistency and risk; reliability decides who does not finish. Pure and deterministic for the world seed,
 * season, round and league, so the same world always plays out the same way. Only the finishing order is produced (no lap times yet).
 */
export function simulateLeagueRound(w: World, leagueId: string, roundId: string): LeagueRound {
  const s = currentSeason(w), r = rng(w.seed, s.year, roundId, leagueId, 'abstract');
  const gauss = () => (r() + r() + r() + r() - 2) * 1.2; // roughly normal, sd ~0.7
  const owner = (driverId: string) => { const d = w.drivers[driverId]; return d?.teamId ? w.teams[d.teamId] : undefined; };
  const rows = s.grids[leagueId].map((id) => {
    const d = w.drivers[id], t = owner(id), q = t?.rating ?? { oneLap: 0.5, racePace: 0.5, reliability: 0.7, consistency: 0.6, risk: 0.5 };
    const steady = 0.5 * q.consistency + 0.5 * d.consistency, wild = 0.06 + 0.16 * (1 - steady) + 0.08 * q.risk;
    const score = 0.5 * q.racePace + 0.15 * q.oneLap + 0.35 * d.pace + gauss() * wild;
    const dnf = r() < 0.01 + 0.09 * (1 - q.reliability) + 0.03 * q.risk * (1 - d.consistency);
    return { id, score, dnf };
  });
  const finished = rows.filter((x) => !x.dnf).sort((a, b) => b.score - a.score).map((x) => x.id);
  return { order: finished, dnf: rows.filter((x) => x.dnf).map((x) => x.id) };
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
