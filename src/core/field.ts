// A starting grid for a race. Pure data: later the career decides who is in the field; for now it is generated.
import type { Approach, CarBuild, CarEntry, DriverProfile, RaceEntry, RaceRelation, RideHeight } from './types.ts';
import { LIVERIES, clone } from './build.ts';
import { rivalPool } from './rivals.ts';
import { rivalPace } from './adaptive.ts';
import { styleOf } from './style.ts';
import { levelFor, rideFor } from '../race/pacetable.ts';
import { noise } from '../race/sim.ts';

const FIRST = ['Ines', 'Kofi', 'Mara', 'Teodor', 'Yuki', 'Rafa', 'Delia', 'Oskar', 'Priya', 'Benno', 'Lucia', 'Anders', 'Naomi', 'Cass', 'Viktor', 'Soraya', 'Hale', 'Mirela', 'Jun'];
const LAST = ['Okafor', 'Brandt', 'Valdez', 'Nakamura', 'Ferreira', 'Holm', 'Duarte', 'Sato', 'Lindqvist', 'Mbeki', 'Rosen', 'Quill', 'Arden', 'Voss', 'Kerr', 'Novak', 'Sims', 'Tanaka', 'Wray'];
const TEAMS = ['Halverson', 'Okka', 'Meridian', 'Vanta', 'Nova', 'Corvid', 'Brasa', 'Tallow', 'Ridgeline', 'Quill'];
const TEAM_LIVERY = ['crimson', 'ember', 'glacier', 'nightjar', 'verdant', 'cobalt', 'orchid', 'slate', 'saffron', 'marigold'];
// rivals on the test track drive feeder-level cars (core/rivals.ts), so the field is close before the race controller helps.

export interface FieldCar { entry: CarEntry; driver: DriverProfile; approach: Approach; name: string }

/**
 * A grid of `size` cars with the player in `slot` (0 = pole). Rivals come in two-car teams.
 * Placeholder compromises: rival cars are re-skinned example builds, and their regard for the player is drawn from their personality.
 */
export function makeField(player: CarEntry, playerDriver: DriverProfile, seed: number, size = 20, slot = 11, index = 0, trackId = 'kestrel') {
  const rnd = (n: number) => noise(seed, 5000 + n);
  const rivals: FieldCar[] = [];
  for (let i = 0; i < size - 1; i++) {
    const team = i >> 1, id = `r${i + 1}`, n = i * 7;
    const pool = rivalPool(0), b: CarBuild = clone(pool[Math.floor(rnd(n) * pool.length)]);
    b.livery = TEAM_LIVERY[team % TEAM_LIVERY.length]; b.number = 3 + ((i * 11 + team * 5) % 96);
    if (!(b.livery in LIVERIES)) b.livery = 'ember';
    const aggression = 0.15 + 0.8 * rnd(n + 1), discipline = 0.2 + 0.7 * rnd(n + 2);
    const driver: DriverProfile = { id, name: `${FIRST[i % FIRST.length]} ${LAST[(i * 5 + 3) % LAST.length]}`, pace: 0.5 + 0.38 * rnd(n + 3), consistency: 0.35 + 0.55 * rnd(n + 4), racecraft: 0.3 + 0.65 * rnd(n + 5), persona: { aggression, discipline } };
    const approach: Approach = aggression > 0.65 ? 'aggressive' : aggression < 0.35 ? 'defensive' : 'balanced';
    // rivals commit to one ride height before the race (they cannot change it); teammates may choose differently
    const pick = rnd(n + 6), pace = rivalPace(index, 'feeder', (driver.pace - 0.5) / 0.38);
    const ride: RideHeight = rideFor(trackId, pick < 0.35 ? 'low' : pick < 0.8 ? 'medium' : 'high', pace);
    // reaction to the lights going out: steadier, more experienced drivers are quicker and more consistent off the line
    const launchDelay = 0.16 + (1 - driver.consistency) * 0.55 * rnd(n + 7) + (1 - driver.racecraft) * 0.12 - styleOf(driver).launch * 0.06;
    rivals.push({ entry: { teamId: `team-${team}`, driverId: id, build: b, ride, launchDelay, level: levelFor(trackId, ride, pace) }, driver, approach, name: TEAMS[team % TEAMS.length] });
  }
  // grid order: rivals fill every slot but the player's, ordered by pace with a little qualifying luck
  const order = [...rivals].sort((a, b) => b.driver.pace + rnd(900 + rivals.indexOf(b)) * 0.25 - (a.driver.pace + rnd(900 + rivals.indexOf(a)) * 0.25));
  order.splice(Math.min(slot, order.length), 0, { entry: { ...player, adjustableRide: true, level: levelFor(trackId, 'medium', 1 / (1 + index)) }, driver: playerDriver, approach: 'balanced', name: 'You' });
  // placeholder relations: rivals with an aggressive streak start out thinking less of the player. The relationship system replaces this.
  const relations: RaceRelation[] = rivals.map((r) => ({ from: r.driver.id, to: playerDriver.id, regard: Math.max(0.1, Math.min(0.9, 0.55 - (r.driver.persona.aggression - 0.5) * 0.5 + (rnd(+r.driver.id.slice(1) * 7 + 6) - 0.5) * 0.3)), respect: 0.35 + 0.3 * rnd(+r.driver.id.slice(1) * 7 + 6) }));
  const entry: Pick<RaceEntry, 'cars' | 'drivers' | 'relations'> = { cars: order.map((o) => o.entry), drivers: order.map((o) => o.driver), relations };
  return { entry, field: order };
}
