import { COMPANIES } from '../world/sponsors.ts';
import { AERO_STYLES, ASSIST_MODELS, CHASSIS_MODELS, CONTROL_MODELS, EMITTER_MODELS, ENGINE_MODELS, FRAME_MODELS } from './models.ts';
import type { Aero, CarBuild, ChassisId, ControlId, EngineId, Mount, PanelClass, RideHeight, SaveGame } from './types.ts';

// Names and numbers below are working placeholders, open to the designer's changes.
const names = <K extends string>(o: Record<K, { name: string }>) => Object.fromEntries(Object.entries<{ name: string }>(o).map(([k, v]) => [k, v.name])) as Record<K, string>;
export const CHASSIS: Record<ChassisId, string> = names(CHASSIS_MODELS);
export const ENGINES = Object.fromEntries(Object.entries(ENGINE_MODELS).map(([k, v]) => [k, { name: v.name, teuPerEngine: v.teu }])) as Record<EngineId, { name: string; teuPerEngine: 2 | 4 | 6 }>;
export const CONTROLS: Record<ControlId, string> = names(CONTROL_MODELS);
export const MOUNTS: Record<Mount, string> = { stacked: 'Stacked central', central: 'Side-by-side central', spaced: 'Side-by-side spaced' };

/** Wider engine layouts leave less room for side protection. */
export const PANELS: Record<Mount, { panels: PanelClass; hood: boolean; sideProtection: number; text: string }> = {
  stacked: { panels: 'full', hood: false, sideProtection: 1, text: 'Full side panels. Best protection in long side contact.' },
  central: { panels: 'slim', hood: false, sideProtection: 0.6, text: 'Slim side panels. Reduced protection in long side contact.' },
  spaced: { panels: 'none', hood: true, sideProtection: 0.2, text: 'Hood panels only. Engine flanks exposed to side contact.' },
};

export const LIVERIES: Record<string, { name: string; base: string; second: string; accent: string; ink: string; /** a sponsor's colours, worn only by its Partner */ company?: string }> = {
  ember: { name: 'Ember', base: '#d93a1f', second: '#14171d', accent: '#ffc233', ink: '#fff6e8' },
  glacier: { name: 'Glacier', base: '#e9eef2', second: '#0b5cad', accent: '#19d3c5', ink: '#0b1a2b' },
  nightjar: { name: 'Nightjar', base: '#15172b', second: '#6a3df0', accent: '#c8ff3d', ink: '#f2f3ff' },
  marigold: { name: 'Marigold', base: '#f2a900', second: '#1d3b34', accent: '#f4efe2', ink: '#14201c' },
  verdant: { name: 'Verdant', base: '#2f8f4e', second: '#f1ead6', accent: '#ff7a45', ink: '#f6fff4' },
  cobalt: { name: 'Cobalt', base: '#1f4fd8', second: '#f1f3f6', accent: '#ffd23d', ink: '#f4f7ff' },
  orchid: { name: 'Orchid', base: '#c04fb2', second: '#251a35', accent: '#7ff4ff', ink: '#fff2fb' },
  slate: { name: 'Slate', base: '#5b6573', second: '#f2a900', accent: '#e9eef2', ink: '#fffdf5' },
  saffron: { name: 'Saffron', base: '#ff8a1f', second: '#f4efe2', accent: '#162a52', ink: '#1a1208' },
  crimson: { name: 'Crimson', base: '#8e1830', second: '#e9e6dc', accent: '#ffb21e', ink: '#fff3ee' },
  'co-okabe': { name: 'Okabe colours', base: '#e9eef3', second: '#14121f', accent: '#b3362b', ink: '#14121f', company: 'okabe' },
  'co-brannoch': { name: 'Brannoch colours', base: '#b5713f', second: '#3a2a20', accent: '#f1e3d0', ink: '#fff3e4', company: 'brannoch' },
  'co-halberd': { name: 'Halberd colours', base: '#17181d', second: '#ffb21e', accent: '#f4f1ea', ink: '#fff6e0', company: 'halberd' },
  'co-aurelle': { name: 'Aurelle colours', base: '#f3eee2', second: '#2a2418', accent: '#b8973f', ink: '#2a2418', company: 'aurelle' },
  'co-voltaic': { name: 'Voltaic colours', base: '#24123d', second: '#b06bff', accent: '#4fe0e6', ink: '#f4ecff', company: 'voltaic' },
  'co-strake': { name: 'Strake colours', base: '#0f2b2c', second: '#19d3c5', accent: '#e6fffb', ink: '#e6fffb', company: 'strake' },
  'co-vesper': { name: 'Vesper colours', base: '#8e1f27', second: '#14121f', accent: '#ffd9a0', ink: '#fff3e8', company: 'vesper' },
  'co-ferrow': { name: 'Ferrow colours', base: '#8fdc3c', second: '#10210c', accent: '#f0ffe4', ink: '#10210c', company: 'ferrow' },
  'co-ferro': { name: 'Ferro Grid colours', base: '#2f6fe0', second: '#10213f', accent: '#ffc23d', ink: '#fff3d6', company: 'ferro' },
  'co-skyline': { name: 'Skyline colours', base: '#cfe8f7', second: '#2f6fe0', accent: '#12243a', ink: '#12243a', company: 'skyline' },
  'co-prism': { name: 'Prism colours', base: '#4b2a78', second: '#14c4b8', accent: '#ff6b3d', ink: '#fff3d6', company: 'prism' },
  'co-nightingale': { name: 'Nightingale colours', base: '#1c2745', second: '#e9c46a', accent: '#f4efe0', ink: '#f4efe0', company: 'nightingale' },
  'co-riot': { name: 'Riot colours', base: '#e0245e', second: '#1a1020', accent: '#ffe14a', ink: '#fff6e6', company: 'riot' },
  'co-bramble': { name: 'Bramble colours', base: '#1f4a35', second: '#c9e4a6', accent: '#f3f6e8', ink: '#f3f6e8', company: 'bramble' },
  'co-zenko': { name: 'Zenko colours', base: '#d8432f', second: '#2b1a14', accent: '#f6ead2', ink: '#fff6e8', company: 'zenko' },
  'co-lumen': { name: 'Lumen colours', base: '#101a2b', second: '#4fe0e6', accent: '#e8fbff', ink: '#e8fbff', company: 'lumen' },
  'co-harbour': { name: 'Harbourline colours', base: '#f08a24', second: '#14233b', accent: '#f4f1ea', ink: '#14233b', company: 'harbour' },
  'co-copperpot': { name: 'Copperpot colours', base: '#f3e3cd', second: '#b5653a', accent: '#4a2a1a', ink: '#4a2a1a', company: 'copperpot' },
};

export const RIDE: Record<RideHeight, number> = { low: 0.62, medium: 0.88, high: 1.18 };
export const nextRide = (r: RideHeight): RideHeight => (r === 'low' ? 'medium' : r === 'medium' ? 'high' : 'low');

/** Left/right symmetrical layout; odd counts use one centreline emitter. [x, z] */
export function emitterLayout(n: CarBuild['emitters']): [number, number][] {
  const perSide = Math.floor(n / 2);
  const zs = { 2: [1.35, -1.5], 3: [1.55, -0.1, -1.7], 4: [1.75, 0.6, -0.65, -1.8] }[perSide as 2 | 3 | 4];
  const out: [number, number][] = [];
  // even index = the car's RIGHT (model -x: a car heading +z has +x on its left), odd = left: the same convention as emitterSide() in race/damage.ts, which a test pins
  for (const z of zs) out.push([-1, z], [1, z]);
  if (n % 2) out.push([0, n === 5 ? -0.1 : n === 7 ? 0.75 : 0]);
  return out;
}

const aero = (on: boolean, over: Partial<Aero> = {}): Aero =>
  ({ frontWing: on, canards: on, fenders: on, rearWing: on, winglets: on, diffuser: on, ...over });

export const PRESETS: { id: string; name: string; note: string; build: CarBuild }[] = [
  { id: 'feeder', name: 'Feeder hand-me-down', note: 'Old parts, kept running. Tape, primer and bare hardware.',
    build: { chassis: 'warden', mount: 'central', engines: ['cyclone', 'cyclone'], emitters: 4, control: 'plank', aero: aero(false, { frontWing: true, diffuser: true }), finish: 'feeder', livery: 'marigold', number: 47 } },
  { id: 'same-l1', name: 'Same parts, League One', note: 'Identical hardware with League One bodywork and paint.',
    build: { chassis: 'warden', mount: 'central', engines: ['cyclone', 'cyclone'], emitters: 4, control: 'plank', aero: aero(false, { frontWing: true, diffuser: true }), finish: 'league1', livery: 'marigold', number: 47 } },
  { id: 'dart', name: 'League One dart', note: 'Stacked engines, long nose, six emitters.',
    build: { chassis: 'needle', mount: 'stacked', engines: ['lance', 'lance'], emitters: 6, control: 'blade', aero: aero(true, { fenders: false }), finish: 'league1', livery: 'ember', number: 7 } },
  { id: 'bruiser', name: 'Spaced bruiser', note: 'Wide engines, hood panels, eight emitters.',
    build: { chassis: 'maul', mount: 'spaced', engines: ['cyclone', 'cyclone'], emitters: 8, control: 'delta', aero: aero(true, { canards: false }), finish: 'league1', livery: 'nightjar', number: 23 } },
  { id: 'odd', name: 'Odd couple', note: 'Two different engines and seven emitters.',
    build: { chassis: 'needle', mount: 'spaced', engines: ['lance', 'cyclone'], emitters: 7, control: 'delta', aero: aero(false, { rearWing: true, canards: true }), finish: 'feeder', livery: 'glacier', number: 88 } },
];
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function newSave(): SaveGame {
  const driver = { id: 'player', name: 'Driver', pace: 0.8, consistency: 0.6, racecraft: 0.5, persona: { aggression: 0.5, discipline: 0.5 } };
  return {
    version: 1, savedAt: 0, settings: { rideHeight: 'medium' },
    career: { league: 'feeder', season: 1, driver, memories: [],
      team: { id: 'player-team', name: 'Your team', entries: [{ teamId: 'player-team', driverId: 'player', build: clone(PRESETS[0].build) }] } },
  };
}

/** Rejects anything that isn't a well-formed save, so a bad import can't break the game. */
export function parseSave(text: string): SaveGame | null {
  try {
    const s = JSON.parse(text) as SaveGame;
    const b = s.career.team.entries[0].build;
    const ok = (s.version === 1 || s.version === 2) && Number.isFinite(s.savedAt) && b.chassis in CHASSIS && b.mount in MOUNTS &&
      b.engines.length === 2 && b.engines.every((e) => e in ENGINES) && [4, 5, 6, 7, 8].includes(b.emitters) &&
      b.control in CONTROLS && b.livery in LIVERIES && ['feeder', 'league1'].includes(b.finish) &&
      (b.emitterModel === undefined || b.emitterModel in EMITTER_MODELS) && (b.frame === undefined || b.frame in FRAME_MODELS) && (b.assist === undefined || b.assist in ASSIST_MODELS) &&
      Object.values(b.aeroStyles ?? {}).every((s) => s in AERO_STYLES) && ['full', 'minimum', 'none', undefined].includes(b.upkeep) &&
      typeof b.aero.frontWing === 'boolean' && Number.isInteger(b.number) && s.settings.rideHeight in RIDE &&
      (b.decals === undefined || (Array.isArray(b.decals) && b.decals.every((x) => typeof x === 'string'))) &&
      (s.econ === undefined || (Array.isArray(s.econ.contracts) && s.econ.contracts.every((c) => c.company in COMPANIES && Number.isFinite(c.fee)) && Array.isArray(s.econ.paid) && Array.isArray(s.econ.gone)));
    return ok ? s : null;
  } catch { return null; }
}
