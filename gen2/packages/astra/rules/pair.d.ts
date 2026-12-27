// What pair.js gives: what a phone beside the ride may see and ask, and every word that's said between the two (services/live/src/pair.ts passes them on).
/** ms between a ride's frames: with a phone looking, and with none. */
export const WATCHED: number;
export const ALONE: number;
/** ms since the last frame, after which a phone says it's catching up, and then that the ride has gone. */
export const BEHIND: number;
export const GONE: number;
/** ms that what's asked is any use for. */
export function life(kind: Command['kind']): number;
export const ALERT_GAP: number;
export const ALERT_HOURLY: number;

export type Signal = 'wave' | 'wait' | 'nice' | 'regroup' | 'left' | 'right' | 'hazard' | 'slow';
/** What a phone asks. `edge` and `dir` say which road it was looking at, `junction` which fork, and `gear` the one it saw. */
export type Command = { kind: 'lap' | 'pause' | Signal } | { kind: 'turn'; edge: number; dir: 1 | -1; pick: number } | { kind: 'earth'; junction: number; dir: 1 | -1; pick: number } | { kind: 'shift'; gear: number; delta: 1 | -1 };
export interface Block { kind: 'warmup' | 'work' | 'rest' | 'cooldown' | 'steady' | 'free'; secs: number; target: number; end?: number }
/** One moment of a ride. Metres, seconds, metres a second, and per cent for a grade. What the ride hasn't got isn't there. */
export interface Frame {
  /** 4: it knows of a fourth way at a junction */ paths?: 4; /** it knows of the island */ volcano?: true;
  /** which road (24: one of its own), which way, and the way it'll take next */ edge: number; dir: 1 | -1; pick: number; /** along the road, on the open ones */ s?: number;
  seconds: number; metres: number; speed: number; climb: number; /** to the junction, or the end */ remaining: number; grade: number;
  /** the phone may choose the way; they're riding with others; it's worked out, with no trainer */ turns: boolean; social: boolean; sim: boolean;
  /** the road ahead every 25 m, from here: across, along and up */ ahead: [across: number, along: number, up: number][];
  pwr?: number; hr?: number; cad?: number; draftWatts?: number; wheelGap?: true; temperature?: number; headwind?: number; grip?: 'Dry' | 'Wet' | 'Snow' | 'Ice';
  gear?: number; /** a gear may be asked for */ shifting?: true;
  expedition?: { stage: number; left: number; skyline: boolean }; /** a loop */ circuit?: true;
  earth?: { id: number; pick: number; distance: number; angles?: [number, number]; options: { length: number; gain: number; grade: number }[] };
  pack?: { mode: string; count: number; wheels: { gap: number; speed: number; signal?: Signal | 'pull' | 'peel' | 'lead' | 'wheel' }[]; place?: number; left?: number; gate?: { kind: 'Sprint' | 'KOM'; active: boolean; metres: number } };
  homeGuide?: { minutes: number; budget: number; options: { pick: number; minutes: number }[] };
  clubs?: [club: number, wave: number, edge: number, s: number, dir: 1 | -1, pick: number, speed: number, eta: number, joined: 0 | 1][];
  pacing?: { remaining: number; gap?: number; ramp?: { grade: number; distance: number } };
  cue?: Block & { total: number; step: number; unit: 'W' | '%'; scale: number; left: number; cad?: [number, number]; next?: Block };
}
export interface Alert { id: string; kind: 'climb' | 'junction'; title: string; body: string }
/** When one was last said, when this hour began, and how many there have been in it. */
export interface Told { at: number; from: number; n: number }

/** Only what a phone may have of it; or null if it can't be right. What the ride's screen shows (`rideScreen`) goes in as it is. */
export function frame(f: unknown): Frame | null;
export function command(c: unknown): Command | null;
/** Why the ride can't do that now, in words, or null if it can. `old`: ms since `f`. */
export function refused(c: Command, f: Frame | null, old: number): string | null;
export function rideAlert(a: unknown): Alert | null;
/** What to keep if an alert may be said now, or null. */
export function due(told: Told | null, now: number): Told | null;

/* ---- what's said, each as JSON, over /v2/astra/pair?as=ride and ?as=phone ---- */
/** `data`: what the ride's screen shows, with its `alert`, if there is one. `did` and `no` answer a `do`, by its `n`. */
export type FromRide = { t: 'f'; data: object } | { t: 'did'; n: number } | { t: 'no'; n: number };
/** `phones`: how many are looking, which says how often to send. `do` is to be done at once, or refused: `age` is how long ago it was pressed, in ms, when it was sent on. */
export type ToRide = { t: 'phones'; n: number } | { t: 'do'; n: number; age: number } & Command | Bye;
/** `n` is the phone's own, and comes back with the answer. `age`: ms since it was pressed, if it had to wait. `away`: its screen's locked, and it wants to be told on it; said again each time it opens, as one that opens is looking. */
export type FromPhone = { t: 'do'; n: number; age?: number } & Command | { t: 'away'; on: boolean };
/** `ride`: whether there's one, on opening and whenever that changes. `f`: how it is, `age` ms ago. Every `do` is answered, within its `life`, with `did` or with `no` and why. */
export type ToPhone = { t: 'ride'; on: boolean } | { t: 'f'; age: number; data: Frame } | { t: 'did'; n: number } | { t: 'no'; n: number; message: string } | Bye;
/** It's closing. `taken`: another screen has the ride now. `signed-out`: this sign-in has ended. `many`: four phones opened after this one. None of those opens again by itself, or the two would take it from each other for ever. `again`: it's been open for half a day, and is to be opened again. */
export interface Bye { t: 'bye'; why: 'taken' | 'signed-out' | 'many' | 'again' }
