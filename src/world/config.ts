/** Everything about how the sport is organised is DATA here; no other file may assume a number of leagues, rounds, cars or terms. */
export interface PointsTable { id: string; points: number[] }
export interface LeagueConfig {
  id: string; name: string;
  /** 0 = the top league; promotion goes to tier-1, relegation to tier+1 */
  tier: number;
  capacity: number;
  /** how many of the teams run two cars (the rest run one); each car is its own competitor */
  twoCarTeams: number;
  /** share of the teams that are main teams (the rest are background teams) */
  mainShare: number;
  reserveTeams: number; reserveDrivers: number;
  points: string;
  /** adaptive difficulty: the share of the player's margin the best rivals chase (see core/adaptive.ts) */
  adaptiveK: number;
  /** range of rival driver pace in this league (0..1; placeholder until parts differentiate the cars) */
  pace: [number, number];
  /** null = this league does not promote / relegate (top / bottom tier). Rules are per league and not final. */
  promotion: { eligible: number; offers: number; /** selection pathways in priority order (see PATHWAYS in transition.ts); default sprints, crowd, wildcard */ pathways?: string[] } | null;
  relegation: { places: number } | null;
}
export interface RoundConfig { id: string; name: string; circuit: string; kind: 'sprint' | 'endurance'; laps?: number; durationDays: number; travelDays: number }
/** A financial term ends when every round listed in it has been completed. */
export interface TermConfig { id: string; name: string; rounds: string[] }
export interface WorldConfig {
  version: number;
  epoch: { year: number; month: number; day: number };
  /** the day (since the epoch) on which a season begins */
  startDay: number;
  leagues: LeagueConfig[];
  calendar: RoundConfig[];
  terms: TermConfig[];
  points: PointsTable[];
}
const f1 = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const league = (id: string, name: string, tier: number, o: Partial<LeagueConfig>): LeagueConfig => ({
  id, name, tier, capacity: 20, twoCarTeams: 0, mainShare: 0.5, reserveTeams: 3, reserveDrivers: 4, points: 'f1', adaptiveK: 0.5, pace: [0.5, 0.85],
  promotion: { eligible: 10, offers: 5 }, relegation: { places: 5 }, ...o,
});
// Circuits: only two exist so far, so the default calendar repeats them (PLACEHOLDER order until more circuits are designed).
const rounds = Array.from({ length: 12 }, (_, i): RoundConfig => ({ id: `r${i + 1}`, name: `Round ${i + 1}`, circuit: i % 2 === 0 ? 'kestrel' : 'proving', kind: 'sprint', durationDays: 2, travelDays: 5 }));
export const DEFAULT_CONFIG: WorldConfig = {
  version: 1, epoch: { year: 2140, month: 1, day: 1 }, startDay: 0,
  leagues: [
    league('league1', 'League 1', 0, { twoCarTeams: 6, mainShare: 0.6, adaptiveK: 0.9, pace: [0.62, 0.95], promotion: null }),
    league('league2', 'League 2', 1, { twoCarTeams: 4, mainShare: 0.55, adaptiveK: 0.8, pace: [0.58, 0.9] }),
    league('league3', 'League 3', 2, { adaptiveK: 0.65, pace: [0.54, 0.86] }),
    league('league4', 'League 4', 3, { adaptiveK: 0.58, pace: [0.5, 0.82] }),
    league('feeder', 'Feeder League', 4, { adaptiveK: 0.5, pace: [0.45, 0.78], relegation: null }),
  ],
  calendar: rounds,
  terms: [1, 2, 3, 4].map((n) => ({ id: `t${n}`, name: `Term ${n}`, rounds: rounds.slice((n - 1) * 3, n * 3).map((r) => r.id) })),
  points: [{ id: 'f1', points: f1 }],
};
export const leagueOf = (c: WorldConfig, id: string) => { const l = c.leagues.find((x) => x.id === id); if (!l) throw new Error(`unknown league ${id}`); return l; };
/** The day each round's event begins: the season start, plus travel before it, plus every earlier event. Derived from the calendar, not stored. */
export function roundDays(c: WorldConfig, startDay = c.startDay): number[] {
  const out: number[] = []; let d = startDay;
  c.calendar.forEach((r, i) => { d += r.travelDays; out.push(d); d += r.durationDays; void i; });
  return out;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Display date for a day number (presentation only; there is no running world clock). */
export function formatDay(c: WorldConfig, day: number) {
  const d = new Date(Date.UTC(c.epoch.year, c.epoch.month - 1, c.epoch.day + day));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
