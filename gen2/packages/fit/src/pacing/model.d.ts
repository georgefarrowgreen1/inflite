// A race paced over its course, from 1.0's pacing/model.js. Not in the package's own front, and only for a worker made for it: loaded in any
// other worker, the file takes over `self.onmessage`. Each function throws an Error in words when a number or a course won't do.
import type { LonLat } from '../gen1.js';
/** The weather at each of `stations` places along it, hour by hour: km/h, degrees it comes from, and kg/m³. */
export interface CourseWind { start: number; stations: { t: number; speed: number; from?: number | null; density?: number | null }[][]; /** how far along each is, 0 to 1; evenly when it isn't said */ fractions?: number[] }
export interface Turn { /** metres along */ at: number; kind: 'corner' | 'turnaround' }
export interface PaceOptions { ftpWatts: number; riderKg: number; /** with kit */ bikeKg?: number; /** m² */ cda?: number; crr?: number; airDensity?: number; wind?: CourseWind; /** how open it is to the wind: 1 as forecast */ exposure?: number; turns?: Turn[];
  /** critical power and the work above it, where their rides say */ capacity?: { cp: number; joules: number }; startKph?: number }
export interface Segment { startM: number; endM: number; gradePct: number; targetWatts: number; speedKph: number; timeS: number; elapsedS: number; /** joules */ work: number; /** against them; only with wind */ headKph?: number; crossKph?: number }
export interface TracePoint { endM: number; elapsedS: number; gradePct: number; speedKph: number; targetWatts: number; headKph: number; crossKph: number; /** seconds ahead of riding it evenly */ gainS?: number }
/** What to be told on the way: segments alike, joined. */
export interface Cue extends Segment { min: number; max: number; kind?: Turn['kind'] }
/** The course ridden to a list of watts. */
export interface Simulated { segments: Segment[]; trace: TracePoint[]; timeS: number; averageWatts: number; effortWatts: number }
export interface PacePlan extends Simulated { /** at the one power throughout */ evenTimeS: number; evenWatts: number; budgetWatts: number; distanceM: number; ascentM: number; elevationMode: 'flat' | 'partial' | 'measured'; turns: Turn[]; /** the turns it found by itself */ detected: Turn[]; cues: Cue[]; step: number;
  wind?: { start: number; stillTimeS: number; lowS: number; highS: number; locations: number; densitySections: number } }
export function planTimeTrial(coords: LonLat[], options: PaceOptions & { recorded?: undefined }): PacePlan;
/** The same course and wind, ridden with the power that was recorded. */
export function planTimeTrial(coords: LonLat[], options: PaceOptions & { recorded: { endM: number; watts: number }[] }): Simulated;
/** The FTP that would do it in `goal` seconds, or null when none up to 650 W would. */
export function targetPower(coords: LonLat[], options: Omit<PaceOptions, 'ftpWatts'> & { ftpWatts?: number }, goal: number): { ftpWatts: number; timeS: number } | null;
/** 10 miles, 25 miles, 40 km and 50 miles on the flat, in still air. */
export function flatTrials(options: PaceOptions): { distanceM: number; timeS: number }[];
