/**
 * The people the player is at odds with. One childhood rival exists from the start and climbs the leagues alongside them (or tries very hard to),
 * and repeated heavy contact with anyone else builds a grudge: first something you hear about, then a public feud.
 */
import { configOf, currentSeason, playerTeam } from './advance.ts';
import { leagueOf } from './config.ts';
import { rng } from './rng.ts';
import { leagueStandings } from './standings.ts';
import type { World } from './types.ts';

/** how hard a hit counts (closing speed, m/s); a race only counts as a clash with someone after two such hits with them */
export const HEAVY = 9;
/** heat: a clash adds CLASH, every other race takes one away; so it takes repeats close together */
export const CLASH = 4, RUMOUR = 6, FEUD = 11, HEAT_MAX = 16;
export type Grudge = 0 | 1 | 2;
export const grudgeOf = (w: World, driverId: string): Grudge => { const h = w.heat?.[driverId] ?? 0; return h >= FEUD ? 2 : h >= RUMOUR ? 1 : 0; };

/** How the rival and the player's own team feel about each other in the car. */
export function regardFor(w: World, driverId: string, regard: number, respect: number) {
  const g = grudgeOf(w, driverId);
  if (driverId === w.rivalId) return { regard: [0.15, 0.08, 0][g], respect: 0.55 };
  return g ? { regard: Math.min(regard, g === 2 ? 0.15 : 0.35), respect: Math.min(respect, g === 2 ? 0.3 : 0.45) } : { regard, respect };
}

/** The league a driver has a car in, or null if they are without a drive. */
export function seatOf(w: World, driverId: string) {
  const id = w.drivers[driverId]?.teamId, team = id ? w.teams[id] : undefined;
  return team?.leagueId && team.entries.some((e) => e.driverId === driverId) ? { team, leagueId: team.leagueId } : null;
}
function setPace(w: World, leagueId: string) {
  const [lo, hi] = leagueOf(configOf(w), leagueId).pace;
  w.drivers[w.rivalId!].pace = lo + (hi - lo) * 0.8 + (w.rivalDrive ?? 0); // always a front runner for where they are
}

/** Chooses the rival, once: a driver from a serious team in the player's own league. Also upgrades a world saved before rivals existed. */
export function ensureRival(w: World) {
  if (w.rivalId && w.drivers[w.rivalId]) return;
  const lid = playerTeam(w).leagueId!, others = Object.values(w.teams).filter((t) => t.leagueId === lid && !t.player);
  const main = others.filter((t) => t.cls === 'main'), ids = (main.length ? main : others).flatMap((t) => t.entries.map((e) => e.driverId)).sort();
  const d = w.drivers[ids[Math.floor(rng(w.seed, 'rival')() * ids.length)]];
  d.persona = { aggression: 0.7, discipline: 0.55 }; d.consistency = Math.max(d.consistency, 0.7); d.racecraft = Math.max(d.racecraft, 0.7);
  w.rivalId = d.id; w.rivalDrive = 0; setPace(w, lid);
}

export interface RivalForm { behind: boolean; earned: boolean }
/** How the season just ended went for the rival. Read this before any team moves. */
export function rivalForm(w: World): RivalForm {
  const s = currentSeason(w), c = configOf(w, s), me = playerTeam(w).entries[0].driverId;
  const place = (id: string) => {
    const lid = Object.keys(s.grids).find((l) => s.grids[l].includes(id));
    return lid ? { tier: leagueOf(c, lid).tier, rank: leagueStandings(w, s, lid).findIndex((x) => x.driverId === id), size: s.grids[lid].length } : null;
  };
  const r = place(w.rivalId!), p = place(me)!;
  return { behind: !r || r.tier > p.tier || (r.tier === p.tier && r.rank > p.rank), earned: !!r && r.rank < r.size / 2 };
}

/** Puts a driver in the car of the slowest driver in a league (preferring a serious team); that driver takes their old place. */
function takeSeat(w: World, driverId: string, leagueId: string) {
  const d = w.drivers[driverId], teams = Object.values(w.teams).filter((t) => t.leagueId === leagueId && !t.player);
  const main = teams.filter((t) => t.cls === 'main');
  const [seat] = (main.length ? main : teams).flatMap((t) => t.entries.map((e) => ({ t, e }))).filter((x) => x.e.driverId !== driverId)
    .sort((a, b) => w.drivers[a.e.driverId].pace - w.drivers[b.e.driverId].pace || (a.e.driverId < b.e.driverId ? -1 : 1));
  if (!seat) return;
  const old = d.teamId ? w.teams[d.teamId] : undefined, oldSeat = old?.entries.find((e) => e.driverId === driverId), out = w.drivers[seat.e.driverId];
  seat.e.driverId = driverId; d.teamId = seat.t.id; delete d.reserveFor;
  if (old && oldSeat) { oldSeat.driverId = out.id; out.teamId = old.id; if (old.reserveFor) out.reserveFor = old.reserveFor; else delete out.reserveFor; }
  else { out.teamId = null; out.reserveFor = leagueId; }
}

/**
 * At the change of season, after every grid has been rebalanced and before the new one starts. Behind you, the rival works harder.
 * Below you after a good season, they get a drive one league up. Ahead of you, they stay there. They are never left without a car.
 */
export function rivalSeason(w: World, form: RivalForm) {
  const id = w.rivalId!, L = [...configOf(w).leagues].sort((a, b) => a.tier - b.tier), mine = leagueOf(configOf(w), playerTeam(w).leagueId!).tier;
  w.rivalDrive = Math.max(0, Math.min(0.1, (w.rivalDrive ?? 0) + (form.behind ? 0.025 : -0.01)));
  const seat = seatOf(w, id), tier = seat ? leagueOf(configOf(w), seat.leagueId).tier : null;
  const target = tier === null ? (form.earned ? mine : Math.min(mine + 1, L[L.length - 1].tier)) : tier > mine && form.earned ? tier - 1 : null;
  if (target !== null) takeSeat(w, id, L.find((l) => l.tier === target)!.id);
  const now = seatOf(w, id); if (now) setPace(w, now.leagueId);
}

/**
 * After a race the player's car was in. Whoever they hit hardest most often (at least twice) is one clash hotter; everyone else cools a little.
 * Returns that driver, or null for a race without a clash.
 */
export function noteClashes(w: World, me: string, events: readonly { kind: string; cars: string[]; detail?: string }[]) {
  const hits = new Map<string, { n: number; power: number }>();
  for (const e of events) {
    if (e.kind !== 'contact' || !e.cars.includes(me) || !(Number(e.detail) >= HEAVY)) continue;
    const other = e.cars.find((x) => x !== me)!, h = hits.get(other) ?? { n: 0, power: 0 };
    hits.set(other, { n: h.n + 1, power: h.power + Number(e.detail) });
  }
  const worst = [...hits].filter(([id, h]) => h.n >= 2 && w.drivers[id]).sort((a, b) => b[1].n - a[1].n || b[1].power - a[1].power)[0]?.[0] ?? null;
  const heat = w.heat ?? {};
  for (const id of Object.keys(heat)) if (id !== worst && --heat[id] <= 0) delete heat[id];
  if (worst) heat[worst] = Math.min(HEAT_MAX, (heat[worst] ?? 0) + CLASH);
  w.heat = heat;
  return worst;
}
