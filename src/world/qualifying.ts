import { currentSeason } from './advance.ts';
import { driverPace } from './field.ts';
import { rng } from './rng.ts';
import type { World } from './types.ts';

/**
 * One flying lap for every rival in a league, as times in seconds. Each is the reference lap in that rival's own car (`parFor`) at the pace the
 * driver is capable of (adaptive difficulty, `driverPace`; qualifying specialists find a little extra) give or take their day: the steadier the
 * driver, the smaller the swing. Deterministic for the world seed, season, round and league.
 */
export function rivalQualifying(w: World, leagueId: string, roundId: string, parFor: (driverId: string) => number, index: number, exclude: string): Record<string, number> {
  const s = currentSeason(w), r = rng(w.seed, s.year, roundId, leagueId, 'quali'), out: Record<string, number> = {};
  for (const id of s.grids[leagueId].filter((x) => x !== exclude)) out[id] = parFor(id) * driverPace(w, leagueId, id, index, 'quali') * (1 + (r() + r() - 1) * (0.006 + 0.016 * (1 - w.drivers[id].consistency)));
  return out;
}
/** The starting grid from lap times: quickest first; a car with no time (did not complete its lap) starts behind everyone who has one. */
export function gridFromTimes(ids: string[], times: Record<string, number>): string[] {
  const has = ids.filter((id) => Number.isFinite(times[id])).sort((a, b) => times[a] - times[b] || (a < b ? -1 : 1));
  return [...has, ...ids.filter((id) => !Number.isFinite(times[id]))];
}
