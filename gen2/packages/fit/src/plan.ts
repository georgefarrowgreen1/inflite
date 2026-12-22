// The plan: chooses which of 1.0's engines makes it, gives that engine the days that are already taken, and says what changed since last time.
// Days here are YYYY-MM-DD, the person's own. Turning them into the engines' midnights and back is done in here, with wall.ts, and nowhere else.
import type { Act, Feel, Level, Objective, Prescription, StepKind } from './gen1.js';
import type { Sport } from './load.ts';
import type { Used } from './numbers.ts';

export interface SessionStep { kind: StepKind; secs?: number; metres?: number; from: number; to?: number; cad?: [number, number]; name?: string; note?: string }
/** A workout as it's kept: 1.0's, without its nulls and what only the engines read. */
export interface SessionWorkout { id: string; sport: Sport; kind: string; name: string; about: string; steps: (SessionStep | { repeat: number; steps: SessionStep[] })[] }
export type Programmed = 'sportive' | 'ftp' | 'base' | '10k' | 'tri';
export interface PlanSettings { /** minutes, Monday first */ days: number[]; run: boolean; swim: boolean; aim: Objective; mode: 'build' | 'hold'; level: Level; plan: { is: 'rhythm'; since: string } | { is: 'programme'; id: Programmed; from: string } | { is: 'none' } }
/** Everything the plan goes by. `acts` start at walls (wall.ts), so that a ride falls on the day it was for them. */
export interface PlanAsk {
  today: string; settings: PlanSettings; numbers: Used; acts: readonly Act[];
  /** how they said they were, by day */ checks: { [day: string]: Feel | undefined }; nights: readonly { day: string; hrv?: number; low?: number; high?: number; rest?: number; minutes?: number; score?: number }[]; wet: readonly string[];
  /** days that aren't the plan's to choose: moved, chosen or taken out by hand, or agreed with someone. Null is a rest day */ held: readonly { day: string; workout: SessionWorkout | null }[];
  race?: { day: string; kind: 'sportive' | 'race' | 'tt'; name: string }; /** what was asked on each day, and how it went */ records: readonly Prescription[];
  /** the plan as it was, to say what changed */ before?: readonly Pick<PlannedSession, 'day' | 'sport' | 'workout'>[] }
export interface PlannedSession { day: string; sport: Sport; workout: SessionWorkout; is: { minutes: number; load: number; /** of threshold */ intensity: number; hard: boolean }; why: string;
  /** made easier because of how they are: what it was, and what to tell them. Never made harder */ eased: { was: string; say: string } | null; held: boolean; /** past the first week, and likely to change */ light: boolean }
export type Phase = 'base' | 'build' | 'race' | 'taper' | 'easier';
export interface PlanMade { sessions: PlannedSession[]; /** from each Monday */ weeks: { from: string; phase: Phase | null }[]; /** day by day, from today on; `was` and `now` are names, and null is rest */ changed: { day: string; was: string | null; now: string | null; say: string }[] }

/** A fortnight from today, or to the end of a programme. The same things given make the same plan, so nothing is written when nothing changed. */
export function planOf(_ask: PlanAsk): PlanMade { throw new Error('not yet'); }
