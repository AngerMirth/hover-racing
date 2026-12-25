import type { DriverProfile } from '../core/types.ts';
import type { WorldConfig } from './config.ts';

export type TeamClass = 'main' | 'background';
/** What a team is good at, 0..1. Kept as separate numbers on purpose: one-lap pace, race pace, reliability, consistency and risk are different things. */
export interface Rating { oneLap: number; racePace: number; reliability: number; consistency: number; risk: number }
/** One car: its own competitor. `preset` is the placeholder car design (-1 = the player's own build, held in the career). */
export interface EntryRec { driverId: string; number: number; preset: number }
/** Teams and drivers are persistent. Main and background are classifications of the SAME record, so a background team can be upgraded. */
export interface TeamRec {
  id: string; name: string; cls: TeamClass;
  /** null = in the reserve pool (see `reserveFor`) */
  leagueId: string | null; reserveFor?: string;
  livery: string; entries: EntryRec[]; rating: Rating; player?: true;
}
export interface DriverRec extends DriverProfile { teamId: string | null; reserveFor?: string }

export type EventKind = 'SeasonStarted' | 'RoundStarted' | 'RaceCompleted' | 'RoundCompleted' | 'TermCompleted' | 'ChampionshipCompleted' | 'SeasonCompleted' | 'PromotionOffered' | 'PromotionDeclined' | 'TeamPromoted' | 'TeamRelegated' | 'QualifyingCompleted';
/** The world event log: what actually happened, with a simulated timestamp. News, finance and (later) relationships read it; none of them change it. */
export interface WorldEvent { id: number; day: number; season: number; kind: EventKind; league?: string; round?: string; term?: string; data?: Record<string, unknown> }

/** Finishing order of one league's round, as driver ids (each car's driver is its competitor). Cars that did not finish are in `dnf`. */
export interface LeagueRound { order: string[]; dnf: string[] }
export interface SeasonRec {
  year: number;
  /** index into `World.configs`: the configuration this season started with (editing the config later never changes it) */
  config: number;
  startDay: number;
  grids: Record<string, string[]>;
  results: Record<string, Record<string, LeagueRound>>;
  /** index of the next scheduled round */
  next: number;
  phase: 'between' | 'atEvent';
  /** the race weekend in progress (set on arrival, cleared when the round is recorded); a save from before the weekend stage is read as stage 'garageQ' */
  weekend?: Weekend;
  status: 'active' | 'complete';
  emitted: { terms: string[]; champs: string[] };
  /** the end-of-season process: promotion sprints and offers (set once the season is complete), then the moves when the next season begins */
  transition?: Transition;
}
/** Race weekend stages in the championship's order: approve the car, qualify (one flying lap), review and approve again, race. The player chooses when each is done; the order is fixed. */
export type WeekendStage = 'garageQ' | 'qualifying' | 'garageR' | 'race';
export interface Weekend { round: string; stage: WeekendStage; quali?: { /** driver ids, pole first; a car with no time starts behind everyone with one */ order: string[]; /** lap times in seconds; absent = no time set */ times: Record<string, number> } }
/** Where an offer came from: the promotion pathways are modular (see `PATHWAYS` in transition.ts). */
export interface PromotionOffer { leagueId: string; teamId: string; pathway: string; rank: number }
export interface Transition {
  /** abstract promotion sprint orders per league (driver ids); the player's own sprints become real races with the race-weekend stage */
  sprints: Record<string, string[][]>;
  offers: PromotionOffer[];
  /** main teams relegated per league, decided from the final table */
  relegations: Record<string, string[]>;
  done?: true;
}
export interface World {
  version: 1; seed: number;
  configs: WorldConfig[];
  /** the player's date: only ever changed by explicit player actions */
  day: number;
  teams: Record<string, TeamRec>; drivers: Record<string, DriverRec>;
  seasons: SeasonRec[]; log: WorldEvent[]; nextEventId: number;
  /** the childhood rival's driver id, and how much extra they are pushing to keep up (see rival.ts) */
  rivalId?: string; rivalDrive?: number;
  /** grudges: driver id -> how hot it is between them and the player */
  heat?: Record<string, number>;
  /** what people feel and remember about the player (see people.ts) */
  bonds?: Record<string, import('./people.ts').Bond>;
}
