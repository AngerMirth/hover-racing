import type { Aero, CarBuild } from './types.ts';
import { PRESETS, clone } from './build.ts';
import { required, CATALOGUE } from './parts.ts';

/**
 * The cars the rest of the grid turns up in: each leans on a maker or two, and uses only what its league can buy.
 * They are tuned to lap within a few percent of one another (test/range.test.ts checks it), so the grid varies in looks and character rather than in raw speed.
 */
const aero = (...on: (keyof Aero)[]): Aero => ({ frontWing: false, canards: false, fenders: false, rearWing: false, winglets: false, diffuser: false, ...Object.fromEntries(on.map((k) => [k, true])) });
type Spec = Omit<CarBuild, 'finish' | 'livery' | 'number'>;
const rival = (s: Spec): CarBuild => ({ ...s, finish: 'feeder', livery: 'ember', number: 1 });

export const RIVAL_BUILDS: CarBuild[] = [
  // Feeder level
  clone(PRESETS[0].build),
  clone(PRESETS[4].build),
  rival({ chassis: 'kite', mount: 'central', engines: ['salvage', 'salvage'], emitters: 4, control: 'plank', aero: aero('frontWing', 'diffuser'), aeroStyles: { diffuser: 'bodge' }, emitterModel: 'reclaimed' }),
  rival({ chassis: 'maul', mount: 'central', engines: ['cyclone', 'cyclone'], emitters: 4, control: 'plank', aero: aero('frontWing', 'fenders', 'diffuser') }),
  rival({ chassis: 'needle', mount: 'stacked', engines: ['lance', 'lance'], emitters: 4, control: 'delta', aero: aero('frontWing', 'canards'), grades: { e0: 'club', e1: 'club' } }),
  // League 4 and 3
  rival({ chassis: 'mako', mount: 'central', engines: ['snap', 'snap'], emitters: 5, control: 'fork', aero: aero('frontWing', 'canards', 'diffuser'), assist: 'anchor' }),
  rival({ chassis: 'ampere', mount: 'spaced', engines: ['monsoon', 'monsoon'], emitters: 6, control: 'blade', aero: aero('frontWing', 'rearWing', 'diffuser'), aeroStyles: { rearWing: 'sliver' }, emitterModel: 'slip' }),
  rival({ chassis: 'anvil', mount: 'central', engines: ['bulldog', 'arc'], emitters: 6, control: 'fork', aero: aero('frontWing', 'fenders', 'diffuser'), aeroStyles: { frontWing: 'guard', fenders: 'guard' }, emitterModel: 'piston' }),
  rival({ chassis: 'manta', mount: 'stacked', engines: ['gale', 'gale'], emitters: 6, control: 'delta', aero: aero('frontWing', 'rearWing', 'diffuser', 'fenders'), emitterModel: 'skate', assist: 'gyro' }),
  rival({ chassis: 'lancet', mount: 'stacked', engines: ['stiletto', 'stiletto'], emitters: 5, control: 'scythe', aero: aero('frontWing', 'winglets', 'diffuser'), aeroStyles: { winglets: 'sliver' }, emitterModel: 'slip' }),
  rival({ chassis: 'warden', mount: 'central', engines: ['arc', 'arc'], emitters: 6, control: 'ring', aero: aero('frontWing', 'canards', 'rearWing'), aeroStyles: { rearWing: 'stack' }, emitterModel: 'coil', assist: 'livewire' }),
  // League 2 and 1
  rival({ chassis: 'wisp', mount: 'stacked', engines: ['seraph', 'seraph'], emitters: 6, control: 'delta', aero: aero('frontWing', 'rearWing'), emitterModel: 'halo', assist: 'concierge' }),
  rival({ chassis: 'manta', mount: 'central', engines: ['seraph', 'arc'], emitters: 7, control: 'ring', aero: aero('frontWing', 'fenders', 'rearWing', 'diffuser'), aeroStyles: { rearWing: 'stack' }, emitterModel: 'halo', frame: 'light' }),
];

/** the league level at which every part on a build is on sale (sponsor parts are never used here) */
export const buildLevel = (b: CarBuild) => Math.max(...Object.keys(required(b)).map((id) => CATALOGUE[id].lvl));
/** the cars a league's grid may use: what the league can buy, the newest two levels of it */
export function rivalPool(level: number): CarBuild[] {
  const on = RIVAL_BUILDS.filter((b) => buildLevel(b) <= level), recent = on.filter((b) => buildLevel(b) >= level - 2);
  return recent.length >= 4 ? recent : on;
}
