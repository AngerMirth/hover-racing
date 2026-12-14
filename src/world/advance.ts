import { leagueOf, roundDays } from './config.ts';
import type { LeagueRound, Weekend, SeasonRec, TeamRec, World, WorldEvent, EventKind } from './types.ts';

export const currentSeason = (w: World): SeasonRec => { const s = w.seasons[w.seasons.length - 1]; if (!s) throw new Error('no season'); return s; };
export const configOf = (w: World, s = currentSeason(w)) => w.configs[s.config];
export const playerTeam = (w: World): TeamRec => { const t = Object.values(w.teams).find((x) => x.player); if (!t) throw new Error('no player team'); return t; };
export const playerLeague = (w: World) => playerTeam(w).leagueId!;
const playerTeamDriver = (w: World) => playerTeam(w).entries[0].driverId;
/** The next scheduled event (the championship decides it, not the player), or null when the calendar is finished. */
export function nextRound(w: World) {
  const s = currentSeason(w), c = configOf(w, s), i = s.next, round = c.calendar[i];
  return round ? { index: i, round, day: roundDays(c, s.startDay)[i] } : null;
}

/** Problems with the grids a season would start with; an empty list means valid. A season must never begin with an invalid grid. */
export function gridProblems(w: World): string[] {
  const c = w.configs[w.configs.length - 1], out: string[] = [];
  for (const lg of c.leagues) {
    const teams = Object.values(w.teams).filter((t) => t.leagueId === lg.id), cars = teams.flatMap((t) => t.entries.map((e) => ({ t, e })));
    if (cars.length !== lg.capacity) out.push(`${lg.id} has ${cars.length} cars, needs ${lg.capacity}`);
    const maxCars = lg.twoCarTeams > 0 ? 2 : 1;
    for (const t of teams) { if (t.entries.length > maxCars || t.entries.length < 1) out.push(`${t.id} runs ${t.entries.length} cars in ${lg.id}`); }
    const ids = cars.map((x) => x.e.driverId), nums = cars.map((x) => x.e.number);
    if (new Set(ids).size !== ids.length) out.push(`${lg.id} has a driver in two cars`);
    if (new Set(nums).size !== nums.length) out.push(`${lg.id} has duplicate car numbers`);
    for (const x of cars) if (w.drivers[x.e.driverId]?.teamId !== x.t.id) out.push(`${x.e.driverId} is not registered to ${x.t.id}`);
  }
  return out;
}

export function emit(w: World, out: WorldEvent[], kind: EventKind, extra: Partial<WorldEvent> = {}) {
  const e: WorldEvent = { id: w.nextEventId++, day: w.day, season: currentSeason(w).year, kind, ...extra };
  w.log.push(e); out.push(e);
}
/** Begins a new season from the current teams. Mutates `w` (used when creating a world and, later, at season transition). */
export function startSeason(w: World): WorldEvent[] {
  const bad = gridProblems(w); if (bad.length) throw new Error(`cannot start a season with an invalid grid: ${bad.join('; ')}`);
  const c = w.configs[w.configs.length - 1], prev = w.seasons[w.seasons.length - 1];
  const grids: Record<string, string[]> = {};
  for (const lg of c.leagues) grids[lg.id] = Object.values(w.teams).filter((t) => t.leagueId === lg.id).flatMap((t) => t.entries.map((e) => e.driverId));
  const s: SeasonRec = { year: prev ? prev.year + 1 : 1, config: w.configs.length - 1, startDay: prev ? w.day : c.startDay, grids, results: {}, next: 0, phase: 'between', status: 'active', emitted: { terms: [], champs: [] } };
  w.seasons.push(s); w.day = Math.max(w.day, s.startDay);
  const out: WorldEvent[] = []; emit(w, out, 'SeasonStarted'); return out;
}

/** Everything that can happen comes from an explicit player action: there is no tick and no clock. */
export type Action =
  | { type: 'travelToNext' }
  | { type: 'approveCar' }
  | { type: 'abandonWeekend' }
  | { type: 'recordQualifying'; roundId: string; order: string[]; times: Record<string, number> }
  | { type: 'recordRound'; roundId: string; results: Record<string, LeagueRound> };

/** The stage of the weekend in progress (an old save at an event with no record starts at the first garage stage). */
export const weekendOf = (s: SeasonRec, roundId: string): Weekend | null => s.phase !== 'atEvent' ? null : s.weekend && s.weekend.round === roundId ? s.weekend : { round: roundId, stage: 'garageQ' };

export function advance(world: World, action: Action): { world: World; events: WorldEvent[] } {
  const w = structuredClone(world), s = currentSeason(w), c = configOf(w, s), out: WorldEvent[] = [];
  if (s.status !== 'active') throw new Error('the season is complete');
  const nr = nextRound(w);
  if (action.type === 'travelToNext') {
    if (!nr) throw new Error('no event left on the calendar'); if (s.phase !== 'between') throw new Error('already at the event');
    const fromDay = w.day; w.day = Math.max(w.day, nr.day); s.phase = 'atEvent'; s.weekend = { round: nr.round.id, stage: 'garageQ', fromDay }; emit(w, out, 'RoundStarted', { round: nr.round.id });
    return { world: w, events: out };
  }
  if (!nr || s.phase !== 'atEvent') throw new Error('not at an event');
  if (action.type === 'abandonWeekend') {
    // leave the event without racing or simulating anything: no results, the round stays on the calendar, any qualifying lap is discarded, and the date goes back to before the trip
    const fd = s.weekend?.round === nr.round.id ? s.weekend.fromDay : undefined; if (fd !== undefined && fd < w.day) w.day = fd;
    s.phase = 'between'; delete s.weekend; return { world: w, events: out };
  }
  const wk = weekendOf(s, nr.round.id)!;
  if (action.type === 'approveCar') {
    if (wk.stage === 'garageQ') s.weekend = { ...wk, stage: 'qualifying' }; else if (wk.stage === 'garageR') s.weekend = { ...wk, stage: 'race' }; else throw new Error('the car is not in the garage');
    return { world: w, events: out };
  }
  if (action.type === 'recordQualifying') {
    if (wk.stage !== 'qualifying') throw new Error('qualifying is not the current event'); if (action.roundId !== nr.round.id) throw new Error('wrong event');
    const grid = new Set(s.grids[Object.keys(s.grids).find((l) => s.grids[l].includes(playerTeamDriver(w)))!]);
    if (action.order.length !== grid.size || new Set(action.order).size !== grid.size || action.order.some((id) => !grid.has(id))) throw new Error('the grid order must list every car exactly once');
    s.weekend = { ...wk, stage: 'garageR', quali: { order: action.order, times: action.times } }; emit(w, out, 'QualifyingCompleted', { round: nr.round.id, league: playerLeague(w), data: { pole: action.order[0] } });
    return { world: w, events: out };
  }
  if (action.type !== 'recordRound') throw new Error('unknown action');
  if (action.roundId !== nr.round.id) throw new Error(`the scheduled event is ${nr.round.id}, not ${action.roundId}`);
  const ids = Object.keys(action.results); if (!ids.length) throw new Error('no results');
  for (const lid of ids) {
    leagueOf(c, lid); const res = action.results[lid], all = [...res.order, ...res.dnf], grid = new Set(s.grids[lid]);
    if (all.length !== grid.size || new Set(all).size !== all.length || all.some((id) => !grid.has(id))) throw new Error(`${lid}: results must list every car on the grid exactly once`);
  }
  s.results[nr.round.id] = { ...(s.results[nr.round.id] ?? {}), ...action.results };
  for (const lid of ids) emit(w, out, 'RaceCompleted', { league: lid, round: nr.round.id });
  s.next++; s.phase = 'between'; delete s.weekend; emit(w, out, 'RoundCompleted', { round: nr.round.id });
  for (const t of c.terms) if (!s.emitted.terms.includes(t.id) && t.rounds.every((r) => s.results[r])) { s.emitted.terms.push(t.id); emit(w, out, 'TermCompleted', { term: t.id }); }
  for (const lg of c.leagues) if (!s.emitted.champs.includes(lg.id) && c.calendar.every((r) => s.results[r.id]?.[lg.id])) { s.emitted.champs.push(lg.id); emit(w, out, 'ChampionshipCompleted', { league: lg.id }); }
  if (c.leagues.every((lg) => s.emitted.champs.includes(lg.id))) { s.status = 'complete'; emit(w, out, 'SeasonCompleted'); }
  return { world: w, events: out };
}
