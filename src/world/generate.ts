import { LIVERIES } from '../core/build.ts';
import type { DriverProfile, Team } from '../core/types.ts';
import { DEFAULT_CONFIG, leagueOf, type LeagueConfig, type WorldConfig } from './config.ts';
import { namer } from './names.ts';
import { clamp01, rng, shuffle } from './rng.ts';
import type { DriverRec, EntryRec, Rating, TeamRec, World } from './types.ts';
import { startSeason } from './advance.ts';
import { ensureRival } from './rival.ts';

/** Placeholder car designs rivals start from (indexes into PRESETS): a matched pool until the parts catalogue differentiates teams. */
export const BASES = [0, 1, 4];
export const LIVERY_IDS = Object.keys(LIVERIES).filter((id) => !LIVERIES[id].company); // sponsor colours are earned
export interface PlayerSeat { team: Team; driver: DriverProfile; leagueId: string }

export function makeRating(r: () => number, strength: number): Rating {
  return { oneLap: clamp01(strength + (r() - 0.5) * 0.5), racePace: clamp01(strength + (r() - 0.5) * 0.5), reliability: 0.5 + 0.5 * r(), consistency: 0.4 + 0.6 * r(), risk: r() };
}

/** Builds the whole persistent world: every league's teams and drivers, the reserve pools and the first season. Deterministic for a seed. */
export function createWorld(seed: number, config: WorldConfig = DEFAULT_CONFIG, player: PlayerSeat): World {
  leagueOf(config, player.leagueId);
  const w: World = { version: 1, seed, configs: [config], day: config.startDay, teams: {}, drivers: {}, seasons: [], log: [], nextEventId: 1 };
  const names = namer(seed);
  for (const lg of config.leagues) populate(w, lg, names, seed, lg.id === player.leagueId ? player : null);
  startSeason(w);
  ensureRival(w);
  return w;
}

function populate(w: World, lg: LeagueConfig, names: ReturnType<typeof namer>, seed: number, player: PlayerSeat | null) {
  const r = rng(seed, 'league', lg.id), singles = lg.capacity - 2 * lg.twoCarTeams;
  if (singles < 0) throw new Error(`${lg.id}: ${lg.twoCarTeams} two-car teams do not fit in ${lg.capacity} cars`);
  const plan = [...Array(lg.twoCarTeams).fill(2), ...Array(singles).fill(1)] as number[];
  if (player) { const i = plan.lastIndexOf(1); if (i < 0) throw new Error(`${lg.id} has no one-car slot for the player`); plan.splice(i, 1); }
  const total = plan.length + (player ? 1 : 0), mainCount = Math.min(total, Math.round(lg.mainShare * total)) - (player ? 1 : 0);
  const taken = player ? player.team.entries[0].build.number : -1; // the player's number is theirs: no rival may share it (a duplicate-number grid was found by seed 3)
  const numbers = shuffle(Array.from({ length: 97 }, (_, i) => i + 3).filter((n) => n !== taken), r);
  const driver = (teamId: string | null, n: number, strength: number, reserveFor?: string): DriverRec => {
    const persona = { aggression: 0.15 + 0.8 * r(), discipline: 0.2 + 0.7 * r() };
    const d: DriverRec = { id: `d-${lg.id}-${n}`, name: names.driver(), pace: lg.pace[0] + (lg.pace[1] - lg.pace[0]) * (0.6 * r() + 0.4 * strength), consistency: 0.35 + 0.55 * r(), racecraft: 0.3 + 0.65 * r(), persona, teamId, ...(reserveFor ? { reserveFor } : {}) };
    w.drivers[d.id] = d; return d;
  };
  let dn = 0, tn = 0;
  const team = (cars: number, strength: number, cls: 'main' | 'background', leagueId: string | null, reserveFor?: string) => {
    const id = `t-${lg.id}-${tn++}`, entries: EntryRec[] = [];
    for (let c = 0; c < cars; c++) entries.push({ driverId: driver(id, dn++, strength, reserveFor).id, number: numbers.pop()!, preset: BASES[Math.floor(r() * BASES.length)] });
    w.teams[id] = { id, name: names.team(), cls, leagueId, ...(reserveFor ? { reserveFor } : {}), livery: LIVERY_IDS[Math.floor(r() * LIVERY_IDS.length)], entries, rating: makeRating(r, strength) };
  };
  // the well-funded (two-car) teams and the stronger teams are the main teams
  const drafts = plan.map((cars) => ({ cars, strength: r() })).sort((a, b) => b.cars - a.cars || b.strength - a.strength);
  drafts.forEach((d, i) => team(d.cars, d.strength, i < mainCount ? 'main' : 'background', lg.id));
  for (let i = 0; i < lg.reserveTeams; i++) team(1, r(), 'background', null, lg.id);
  for (let i = 0; i < lg.reserveDrivers; i++) driver(null, dn++, r(), lg.id);
  if (player) {
    const b = player.team.entries[0].build;
    w.drivers[player.driver.id] = { ...player.driver, teamId: player.team.id };
    w.teams[player.team.id] = { id: player.team.id, name: player.team.name, cls: 'main', leagueId: lg.id, livery: b.livery, entries: [{ driverId: player.driver.id, number: b.number, preset: -1 }], rating: { oneLap: 0.5, racePace: 0.5, reliability: 0.7, consistency: 0.6, risk: 0.5 }, player: true };
  }
}
