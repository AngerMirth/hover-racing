import { leagueOf } from './config.ts';
import type { SeasonRec, World } from './types.ts';

export interface Row { driverId: string; teamId: string; points: number; wins: number; played: number; places: number[] }
const pointsFor = (w: World, s: SeasonRec, leagueId: string, place: number) => {
  const cfg = w.configs[s.config], table = cfg.points.find((p) => p.id === leagueOf(cfg, leagueId).points);
  return table?.points[place] ?? 0;
};
/** Championship order for one league in one season, derived from the stored results (never stored itself). Ties break on countback: more wins, then more seconds, and so on. */
export function leagueStandings(w: World, s: SeasonRec, leagueId: string): Row[] {
  const cap = leagueOf(w.configs[s.config], leagueId).capacity, rows = new Map<string, Row>();
  for (const id of s.grids[leagueId] ?? []) rows.set(id, { driverId: id, teamId: w.drivers[id]?.teamId ?? '', points: 0, wins: 0, played: 0, places: Array(cap).fill(0) });
  for (const round of Object.values(s.results)) {
    const res = round[leagueId]; if (!res) continue;
    res.order.forEach((id, place) => { const row = rows.get(id); if (!row) return; row.points += pointsFor(w, s, leagueId, place); row.played++; row.places[place]++; if (place === 0) row.wins++; });
    for (const id of res.dnf) { const row = rows.get(id); if (row) row.played++; }
  }
  const cmp = (a: Row, b: Row) => {
    if (a.points !== b.points) return b.points - a.points;
    for (let i = 0; i < cap; i++) if (a.places[i] !== b.places[i]) return b.places[i] - a.places[i];
    return a.driverId < b.driverId ? -1 : 1;
  };
  return [...rows.values()].sort(cmp);
}
/** Team championship: the sum of a team's cars. */
export function teamStandings(w: World, s: SeasonRec, leagueId: string) {
  const t = new Map<string, { teamId: string; points: number }>();
  for (const r of leagueStandings(w, s, leagueId)) { const e = t.get(r.teamId) ?? { teamId: r.teamId, points: 0 }; e.points += r.points; t.set(r.teamId, e); }
  return [...t.values()].sort((a, b) => b.points - a.points || (a.teamId < b.teamId ? -1 : 1));
}
