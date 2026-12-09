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

export type EventKind = 'SeasonStarted' | 'RoundStarted' | 'RaceCompleted' | 'RoundCompleted' | 'TermCompleted' | 'ChampionshipCompleted' | 'SeasonCompleted';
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
  status: 'active' | 'complete';
  emitted: { terms: string[]; champs: string[] };
}
export interface World {
  version: 1; seed: number;
  configs: WorldConfig[];
  /** the player's date: only ever changed by explicit player actions */
  day: number;
  teams: Record<string, TeamRec>; drivers: Record<string, DriverRec>;
  seasons: SeasonRec[]; log: WorldEvent[]; nextEventId: number;
}
