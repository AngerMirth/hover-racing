import { LIVERIES, clone } from '../core/build.ts';
import { rivalPool } from '../core/rivals.ts';
import { leagueOf } from './config.ts';
import type { Approach, CarBuild, CarEntry, DriverProfile, RaceEntry, RaceRelation, RideHeight } from '../core/types.ts';
import type { FieldCar } from '../core/field.ts';
import { rng } from './rng.ts';
import { regardFor } from './rival.ts';
import { currentSeason } from './advance.ts';
import type { World } from './types.ts';

/**
 * The race field for one league's round, built from the PERSISTENT teams and drivers of the season (the grid never changes mid-season).
 * Same shape as `makeField`, which stays for the Test track sandbox. With `gridOrder` (from qualifying) the grid is that order; without it the player sits at `slot`.
 * Placeholder compromises: rival cars are example builds; regard for the player comes from personality unless there is a rivalry or grudge (rival.ts).
 */
export function fieldFromWorld(w: World, leagueId: string, seed: number, playerBuild: CarBuild, edge = 0, slot = 11, gridOrder?: string[]) {
  const s = currentSeason(w), rivals: FieldCar[] = [], relations: RaceRelation[] = [];
  let me: FieldCar | null = null;
  const pool = rivalPool(Math.max(0, 4 - leagueOf(w.configs[s.config], leagueId).tier));
  for (const id of s.grids[leagueId]) {
    const d = w.drivers[id], team = w.teams[d.teamId!], rec = team.entries.find((e) => e.driverId === id)!, r = rng(seed, id);
    const profile: DriverProfile = { id: d.id, name: d.name, pace: d.pace, consistency: d.consistency, racecraft: d.racecraft, persona: d.persona };
    if (team.player) { me = { entry: { teamId: team.id, driverId: id, build: playerBuild, adjustableRide: true }, driver: profile, approach: 'balanced', name: 'You' }; continue; }
    // the car a team runs is its own for the whole season (drawn from the world's seed, not the round's), from what its league can buy
    const pick0 = rng(w.seed, `car:${s.year}:${team.id}`)(), b = clone(pool[Math.floor(pick0 * pool.length)]); b.livery = team.livery in LIVERIES ? team.livery : 'ember'; b.number = rec.number;
    const approach: Approach = d.persona.aggression > 0.65 ? 'aggressive' : d.persona.aggression < 0.35 ? 'defensive' : 'balanced';
    const pick = r(), ride: RideHeight = pick < 0.35 ? 'low' : pick < 0.8 ? 'medium' : 'high';
    const launchDelay = 0.1 + (1 - d.consistency) * 0.55 * r() + (1 - d.racecraft) * 0.12;
    rivals.push({ entry: { teamId: team.id, driverId: id, build: b, ride, launchDelay, edge } as CarEntry, driver: profile, approach, name: team.name });
    const regard = Math.max(0.1, Math.min(0.9, 0.55 - (d.persona.aggression - 0.5) * 0.5 + (r() - 0.5) * 0.3)), respect = 0.35 + 0.3 * r();
    relations.push({ from: id, to: '', ...regardFor(w, id, regard, respect) });
  }
  if (!me) throw new Error(`the player is not on the ${leagueId} grid`);
  let order: FieldCar[];
  if (gridOrder) { const all = [...rivals, me], pos = new Map(gridOrder.map((id, i) => [id, i] as const)); order = all.sort((a, b) => (pos.get(a.driver.id) ?? 99) - (pos.get(b.driver.id) ?? 99)); } // set by qualifying
  else { const luck = (f: FieldCar) => f.driver.pace + rng(seed, 'grid', f.driver.id)() * 0.25; order = [...rivals].sort((a, b) => luck(b) - luck(a)); order.splice(Math.min(slot, order.length), 0, me); }
  for (const x of relations) x.to = me.driver.id;
  const entry: Pick<RaceEntry, 'cars' | 'drivers' | 'relations'> = { cars: order.map((o) => o.entry), drivers: order.map((o) => o.driver), relations };
  return { entry, field: order };
}
