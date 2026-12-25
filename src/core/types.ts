// Career-first data contracts. Racing code receives a RaceEntry and returns a RaceReport;
// it never reads or writes career state directly.

import type { Assets, Grades, Upkeep } from './parts.ts';
import type { AeroStyle, AssistId, ChassisId, ControlId, EmitterId, EngineId, FrameId } from './models.ts';

export type Mount = 'stacked' | 'central' | 'spaced';
export type { ChassisId, EngineId, ControlId };
export type Finish = 'feeder' | 'league1';
export type RideHeight = 'low' | 'medium' | 'high';
export type PanelClass = 'full' | 'slim' | 'none';

export interface Aero {
  frontWing: boolean; canards: boolean; fenders: boolean;
  rearWing: boolean; winglets: boolean; diffuser: boolean;
}

export interface CarBuild {
  chassis: ChassisId;
  mount: Mount;
  engines: [EngineId, EngineId]; // chosen independently
  emitters: 4 | 5 | 6 | 7 | 8;   // one model for all emitters
  control: ControlId;            // always a matched pair
  aero: Aero;
  finish: Finish;
  /** purchasable grade of each part (absent = standard); see core/parts.ts */
  grades?: Grades;
  /** emitter model (absent = the standard unit, whose quality is `grades.emitter`) */
  emitterModel?: EmitterId;
  /** which style each aero piece is (absent = standard) */
  aeroStyles?: Partial<Record<keyof Aero, AeroStyle>>;
  /** lightweight or reinforced construction (absent = standard) */
  frame?: FrameId;
  /** driver-assist kit (absent = what the car came with) */
  assist?: AssistId;
  /** sponsor names painted on the car: the team's own deals; absent (rivals) = the stock set */
  decals?: string[];
  /** engine maintenance spend (absent = full service) */
  upkeep?: Upkeep;
  livery: string;
  number: number;
}

// Four separate things that must never be merged:
/** What a part can do right now (can drop during a race, restored by servicing). */
export type PerformanceState = number; // 0..1
/** Service life / health. Routine wear here never reduces performance. */
export type MaintenanceState = number; // 0..1
/** Equipment: shapes how commands reach the car (applies to manual and AI driving). */
export interface DriverAssistSpec { response: number; precision: number; stability: number }
/** Race Control catch-up aid. 1 = none. 1.25 is a ceiling, never an automatic bonus. */
export interface CatchUpAssist { multiplier: number }
export const CATCH_UP_CEILING = 1.25;

export type Approach = 'aggressive' | 'balanced' | 'defensive';
/** Public-facing character that drifts to reflect how the player has been driving. */
export interface DriverPersona { aggression: number; discipline: number }
export interface DriverProfile {
  id: string; name: string; pace: number; consistency: number; racecraft: number;
  persona: DriverPersona;
}

/**
 * `adjustableRide`: only the player's team has the proprietary technology (family-developed, never for sale) that lets a car change between
 * Low, Mid and High ride height during a race. Every other team commits to `ride` before the race and cannot change it once racing begins.
 */
export interface CarEntry { /** pit crew time as a share of normal (a sponsor's crew is quicker) */ crew?: number; teamId: string; driverId: string; build: CarBuild; ride?: RideHeight; adjustableRide?: boolean; launchDelay?: number; /** driver skill level 0..1 (race/pace.ts); unset = the reference driver */ level?: number }
export interface Team { id: string; name: string; entries: CarEntry[] } // player: exactly 1; rivals: 1 or 2

export interface RaceFormat { kind: 'sprint' | 'endurance' | 'qualifying'; laps: number; trackId: string }
/** How one driver feels about another (0..1, 0.5 neutral). Rivals consult this when deciding whether to challenge. Filled in by the relationship system later. */
export interface RaceRelation { from: string; to: string; regard: number; respect: number; /** how much air they leave (1 = as for anyone) and how hard they contest every corner (0..1) */ room?: number; fight?: number }
/** cars are in grid order (first = pole). */
export interface RaceEntry { format: RaceFormat; cars: CarEntry[]; drivers: DriverProfile[]; seed: number; relations?: RaceRelation[]; /** two drivers whose time spent running together is counted (the player and their rival) */ watch?: [string, string] }
export interface RaceEvent { time: number; kind: string; cars: string[]; detail?: string; /** for a contact: the car that drove into the other */ by?: string; /** for a contact: how the two stood the instant before (see race/judge.ts) */ snap?: ContactSnap }
/** `gap`: metres the first car is ahead along the road; `side`: metres it is to one side; `v`: speeds; `toward`: how fast each was moving sideways into the other; `loose`: already out of control */
export interface ContactSnap { gap: number; side: number; v: [number, number]; toward: [number, number]; loose: [boolean, boolean] }
export interface RaceReport { order: string[]; events: RaceEvent[] }

export interface CareerState {
  /** id of a league in the world configuration (src/world/config.ts); the world is the source of truth, this mirrors it */
  league: string;
  season: number;
  team: Team;
  driver: DriverProfile;
  memories: RaceEvent[];
  /** adaptive difficulty: the player's pace index (see core/adaptive.ts); absent until they have driven a clean lap */
  adapt?: { index: number };
}

/** Saved only outside races. There is deliberately no race state in here. */
import type { HomesSave } from '../home/grid.ts';
export interface SaveGame {
  /** the player's flat: furniture, colours and room styles (absent until they first decorate) */
  home?: HomesSave;
  /** the player's avatar: hair, skin, eyes, build, clothes (the home's character creator) */
  look?: import('../art/people.ts').AvatarLook;
  /** the opening of the career: how far through it this save is, what the driver raced it in, and what the rival looks like */
  story?: { step: 'setup' | 'race' | 'done'; suit?: import('../art/wardrobe.ts').Wear; rivalLook?: import('../art/people.ts').AvatarLook };
  version: 1 | 2;
  savedAt: number;
  career: CareerState;
  settings: { rideHeight: RideHeight };
  /** the persistent sporting world (added in version 2; older saves get one on load, see world/save.ts) */
  world?: import('../world/types.ts').World;
  /** sponsors, partnership standing and any loan (added with the money system; older saves get an empty one) */
  econ?: import('../world/sponsors.ts').Econ;
  /** testing only: every part can be bought */
  unlockAll?: boolean;
  /** the team's money and parts stock (added with the parts system; older saves get one seeded from their car) */
  assets?: Assets;
}
