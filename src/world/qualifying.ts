import { currentSeason } from './advance.ts';
import { carScore } from './simulate.ts';
import { rng } from './rng.ts';
import type { World } from './types.ts';

/**
 * One flying lap for every rival in a league, as times in seconds. Qualifying is its own discipline: it ranks cars by one-lap pace first (`carScore(..., 'quali')`, with
 * more luck than a race, so pole is harder to take than a win), then turns the scores into lap times around the baseline lap `par` (the baseline driver alone in the player's car
 * at Mid ride height: `parLap`). Deterministic for the world seed, season, round and league. `edge` (adaptive difficulty, 0..1) makes the whole field a little quicker, up to 3.6%
 * (the same ceiling the race edge reaches), so a player who is much faster than the baseline still has to find a lap.
 * Placeholder calibration: a score difference of 0.1 is 1% of `par`, so the field spreads roughly 3% either side of `par`.
 */
export const QUALI_SPREAD = 0.1;
export function rivalQualifying(w: World, leagueId: string, roundId: string, par: number, edge: number, exclude: string): Record<string, number> {
  const s = currentSeason(w), r = rng(w.seed, s.year, roundId, leagueId, 'quali'), ids = s.grids[leagueId].filter((id) => id !== exclude);
  const rows = ids.map((id) => ({ id, score: carScore(w, id, r, 'quali').score })), mean = rows.reduce((a, x) => a + x.score, 0) / rows.length, out: Record<string, number> = {};
  for (const x of rows) out[x.id] = par * (1 - QUALI_SPREAD * (x.score - mean)) * (1 - 0.036 * edge);
  return out;
}
/** The starting grid from lap times: quickest first; a car with no time (did not complete its lap) starts behind everyone who has one. */
export function gridFromTimes(ids: string[], times: Record<string, number>): string[] {
  const has = ids.filter((id) => Number.isFinite(times[id])).sort((a, b) => times[a] - times[b] || (a < b ? -1 : 1));
  return [...has, ...ids.filter((id) => !Number.isFinite(times[id]))];
}
