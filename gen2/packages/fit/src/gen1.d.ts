// What 1.0's sums take and give, written by hand, since they have no types of their own. gen1.test.ts keeps the names here and the code's the same.
// Times are ms since 1970, and a day is the midnight it begins with: on this device's clock in the app, as a wall (wall.ts) in core.
// Lengths of time are seconds, distances metres, power watts, speeds metres a second, and intensity a share of threshold.

/** By day (that midnight), or by length in seconds. */
export type By<T> = { [key: number]: T | undefined };
type Nums = ArrayLike<number | null>;

/* ---- a recording ---- */
/** One column each, as long as `t`. A sensor that wasn't there has none, and a gap in one is null. */
export interface Samples { t: number[]; lat: (number | null)[] | null; lon: (number | null)[] | null; ele: (number | null)[] | null; hr: (number | null)[] | null; cad: (number | null)[] | null; pwr: (number | null)[] | null; spd: (number | null)[] | null; dist: (number | null)[] | null }
export interface RecordedLap { /** seconds from the start */ start: number; secs: number; dist: number | null }
export interface Activity { id: string; sport: string; /** the file didn't say what sport it was */ guessed: boolean; indoor: boolean; virtual?: boolean; start: number; name: string; device: string | null; file: string | null; s: Samples; laps: RecordedLap[];
  /** how many samples were left out, after a jump of more than a day */ cut?: number; /** the file as it came */ raw?: { name: string; type: string; bytes?: Uint8Array } }
/** What a file is written from: one that was read, or `asActivity`'s. */
export type Finished = Omit<Activity, 'id' | 'guessed' | 'file'>;
/** What the sums need of a recording. */
export type Recording = Pick<Activity, 'sport' | 's'> & { indoor?: boolean; raw?: { type: string }; /** over ten seconds with nothing read is always a stop, as 1.0 has it, however far on it was at the end */ stops?: boolean };
export type SumKind = 'power' | 'hr' | 'pace' | 'time';
/** An activity's figures, worked out with these numbers of theirs. */
export interface Sum { secs: number; moving: number; dist: number; ascent: number; ftp: number; lthr: number; runPace: number; css: number; /** what its stress was found from; null when there was nothing */ kind: SumKind | null;
  avgPwr?: number; maxPwr?: number; kj?: number; np?: number; iF?: number; tss?: number; curve?: By<number>; /** seconds in each of the seven, or null once the zones have moved */ zones?: number[] | null;
  avgHr?: number; maxHr?: number; /** five */ hrZones?: number[] | null; avgCad?: number; maxSpd?: number | null; avgSpd: number | null; kcal: number;
  /** % heart rate drifted against power */ drift?: number; /** best 20 minutes after two hours */ late20?: number;
  /** how a session's efforts went: which family (FAMS), its target in thousandths of FTP, % of it ridden, how many, how many held */ effFam?: number; effFtp?: number; effortPct?: number; efforts?: number; held?: number }
/** One of a list of activities, as the engines and Progress read them. */
export interface Act { id?: string; name?: string; start: number; sport: string; indoor?: boolean; sum?: Partial<Sum> | null }
export interface Thresholds { ftp?: number; lthr?: number; maxHr?: number; /** seconds a kilometre */ runPace?: number; /** seconds a hundred metres */ css?: number }

/* ---- fit.js: the FIT format ---- */
export type FitMessage = { [field: string]: number | string | number[] | null | undefined };
export type FitName = 'fileId' | 'deviceInfo' | 'event' | 'record' | 'lap' | 'session' | 'activity' | 'workout' | 'workoutStep' | 'course' | 'coursePoint';
export const FIT_EPOCH: number;
export const FILE: { activity: number; workout: number; course: number };
export const SPORT: { generic: number; running: number; cycling: number; fitnessEquipment: number; swimming: number; training: number; walking: number; rowing: number; hiking: number; eBiking: number };
export const SUB: { generic: number; treadmill: number; trail: number; track: number; indoorCycling: number; road: number; mountain: number; lapSwimming: number; openWater: number; strength: number; virtual: number; gravel: number };
export const MAKER: { [number: number]: string | undefined };
export const DURATION: { time: number; distance: number; open: number; repeat: number };
export const TARGET: { speed: number; heartRate: number; open: number; cadence: number; power: number };
export const INTENSITY: { active: number; rest: number; warmup: number; cooldown: number; recovery: number; interval: number };
export function crc16(bytes: Uint8Array, from?: number, to?: number, crc?: number): number;
/** Its messages by name, scaled, times in Unix seconds and places in degrees. One cut short gives what came before, and one that's `damaged`, its sum being wrong, what it could. Throws when there's nothing in it. */
export function readFit(input: Uint8Array | ArrayBuffer): { messages: { [N in FitName]?: FitMessage[] }; truncated: boolean; damaged?: true };
export function writeFit(messages: Iterable<readonly [FitName, FitMessage]>): Uint8Array<ArrayBuffer>;

/* ---- formats.js: files in and out. Each reader throws an Error that says what's wrong in words ---- */
// The three that read a recording believe what's in it, and one made badly can keep them for ever. On a server they're reached only through `work` (figures.ts), which looks first (sound.ts).
/** One for each part of a multisport file. Throws an Error with `workout: true` when it's a workout, not a ride. */
export function activityFromFit(bytes: Uint8Array | ArrayBuffer, file?: string): Activity[];
export function activityFromGpx(text: string, file?: string): Activity;
export function activityFromTcx(text: string, file?: string): Activity;
export function fitFromActivity(a: Finished, sum?: Partial<Sum> | null): Uint8Array<ArrayBuffer>;
/** null when it has no places. */
export function gpxFromActivity(a: Finished): string | null;
export function tcxFromActivity(a: Finished, sum?: Partial<Sum> | null): string;
export function guessSport(s: Samples): 'ride' | 'run' | 'walk';
export function defaultName(sport: string, start: number, indoor: boolean): string;
/** Its outline for a small picture, x and y in turn from 0 to 100. */
export function routeShape(s: Pick<Samples, 'lat' | 'lon'>): number[] | null;
export function workoutFromFit(bytes: Uint8Array | ArrayBuffer, file?: string): Workout;
export function workoutFromZwo(text: string, file?: string): Workout;
/** ERG and MRC. */
export function workoutFromCourse(text: string, file: string, ftp?: number): Workout;
export function fitFromWorkout(w: Workout, o?: { /** threshold speed, metres a second */ pace?: number; created?: number }): Uint8Array<ArrayBuffer>;
export function zwoFromWorkout(w: Workout): string;
export function ergFromWorkout(w: Workout, ftp: number): string;
export function mrcFromWorkout(w: Workout): string;
/** Wahoo's .plan. */
export function planFromWorkout(w: Workout): string;
/** Any of them by its name and first bytes, zips too. For one file of the person's own, in the app: it opens a zip with no limit on its size, so core uses `unpack`, then `work`. */
export function readAny(name: string, bytes: Uint8Array | ArrayBuffer): Promise<{ activities: Activity[]; workouts: Workout[]; skipped?: string[] }>;
export type ZipEntry = { name: string; data: Uint8Array | string } | { name: string; blob: Blob; crc: number; size: number };
export function zip(files: readonly { name: string; data: Uint8Array | string }[]): Uint8Array<ArrayBuffer>;
export function zipBlob(files: readonly ZipEntry[]): Blob;
export function crc32(bytes: ArrayLike<number>): number;
export function fileName(name: string, ending: string): string;

/* ---- workouts.js: sessions, programmes and days ---- */
export type StepKind = 'warmup' | 'work' | 'steady' | 'rest' | 'cooldown' | 'free';
export interface Step { kind: StepKind; secs?: number | null; metres?: number; from: number; to?: number; cad?: [number, number]; name?: string | null; note?: string }
export interface Repeat { repeat: number; steps: Step[] }
export interface Workout { id: string; sport: string; kind: string; name: string; about?: string; steps: (Step | Repeat)[]; imported?: boolean; rhythm?: boolean }
/** One after another: `rep` is which of how many. */
export interface FlatStep extends Step { secs: number; to: number; rep: [number, number] | null }
export interface Zone { n: number; name: string; top: number; c: string }
export interface Programme { id: string; sport: string; name: string; weeks: number; about: string; phases: [string, number][] }
export const SPORTS: { [sport in 'ride' | 'run' | 'swim' | 'strength']: { name: string; one: string; threshold: string | null } };
export const ZONES: Zone[];
export const HR_ZONES: { n: number; name: string; top: number }[];
export function zoneOf(share: number): Zone;
/** `pace`: threshold speed, to give steps by distance a time. */
export function flatten(w: Pick<Workout, 'steps'>, pace?: number | null): FlatStep[];
export function measure(w: Pick<Workout, 'steps'>, pace?: number): { secs: number; iF: number; tss: number; avg: number; steps: FlatStep[] };
export const WORKOUTS: Workout[];
export function workoutById(id: string | null | undefined): Workout | undefined;
export const PLANS: Programme[];
/** `id` is a workout's, `event` for the day itself, or null for rest. */
export function layOut(plan: Programme, monday: number): { week: number; phase: string; recovery: boolean; days: { date: number; id: string | null }[] }[];
export const DAY: number;
export function startOfDay(t: number): number;
export function addDays(t: number, n: number): number;
export function mondayOf(t: number): number;

/* ---- load.js: a recording's figures, and fitness from them ---- */
export const CURVE: number[];
export const EASY_IF: { [sport: string]: number | undefined };
/** The samples as one a second, NaN where nothing was read. */
export function perSecond(a: Recording): { moving: Uint8Array; /** where it moved on with nothing read */ unread: Uint8Array } & { [K in 'pwr' | 'hr' | 'cad' | 'spd' | 'ele' | 'dist']?: Float64Array };
export function movingOf(a: Recording): number;
/** Whether anyone goes at that many metres a second, or, for `average`, goes at it from start to finish. */
export function couldBe(mps: number, sport: string | null | undefined, average?: boolean): boolean;
export function summarise(a: Recording, numbers?: Thresholds): Sum;
/** The same figures for new numbers, without the file. */
export function rescale<S extends Partial<Sum> | null | undefined>(sum: S, numbers: Required<Pick<Thresholds, 'ftp' | 'lthr' | 'runPace' | 'css'>>, sport: string): S;
export function tssOf(sum: Partial<Sum> | null | undefined, sport: string): number;
export function stayingOf(a: Recording): { drift?: number; late20?: number };
/** Watts each second in, best by length out. */
export function bestEfforts(watts: ArrayLike<number>): By<number>;
export interface Load { day: number; tss: number; /** fitness */ ctl: number; /** fatigue */ atl: number; /** form, that morning */ tsb: number }
export function fitness(daily: By<number>, from: number, to: number): Load[];
export function formSaid(tsb: number): { word: string; tone: string; line: string };

/* ---- efforts.js: were a session's hard steps held? ---- */
export interface Efforts { n: number; held: number; each: { at: number; secs: number; target: number; got: number; held: boolean }[]; faded: number; ratio: number; target: number }
export function efforts(steps: readonly FlatStep[], watts: Nums | undefined, ftp: number): Efforts | null;
export function effortsSaid(e: Efforts | null): string | null;

/* ---- workout-review.js: the session beside what was ridden ---- */
export interface ReviewedStep { index: number; name: string | null; kind: StepKind; rep: [number, number] | null; plannedSeconds: number | null; plannedMetres: number | null; start: number | null; end: number | null; recordedSeconds: number | null;
  /** watts, or metres a second */ actual: number | null; measuredSeconds: number; target: { from: number; to: number; average: number } | null;
  status: 'no-data' | 'not-recorded' | 'partial' | 'untargeted' | 'below-target' | 'above-target' | 'on-target' }
export interface WorkoutReview { metric: 'power' | 'pace' | null; alignment: 'elapsed' | 'distance' | 'mixed' | null; plannedSeconds: number | null; recordedSeconds: number | null;
  reason: 'missing-recording' | 'recording-limit' | 'invalid-recording' | 'sport-mismatch' | 'unsupported-sport' | 'missing-workout' | 'invalid-plan' | null; intervals: ReviewedStep[] }
export const TARGET_TOLERANCE: number;
export function reviewWorkout(workout: Workout | null | undefined, recording: Recording | null | undefined, numbers?: { ftp?: number; thresholdSpeed?: number }): WorkoutReview;
type Channel = 'hr' | 'cad' | 'pwr' | 'spd';
/** Points to draw: a null is a break in the line. */
export function reviewChannelTrace(samples: Partial<Samples> | null | undefined, key: Channel, columns?: number): { points: ([number, number] | null)[]; min: number | null; max: number | null };
export function reviewChannelAverage(samples: Partial<Samples> | null | undefined, key: Channel, interval: Pick<ReviewedStep, 'start' | 'end' | 'recordedSeconds'>): { average: number | null; /** % of it */ coverage: number | null };

/* ---- workout-review-schedule.js: a hard ride yesterday, and tomorrow's session ---- */
export interface ReviewMove { activityId: string; effort: number; from: number; to: number; workoutId: string; workoutName: string; label: string }
export interface ReviewMoveContext { state: { me: unknown; rhythm: { days?: number[] } | null; chosen?: unknown; own: { id: string; sport: string; start: number }[]; times?: { day: string }[]; offers?: { state: string; start: number }[] };
  today: number; days: PlanDay[]; plannedOn(day: number): string | null; workoutById(id: string): (Workout & { prescriptionId?: string }) | null | undefined; actsOn(day: number): readonly unknown[] }
export function suggestWorkoutReviewMove(o: ReviewMoveContext & { activity: { id: string; sport: string; start: number; sample?: boolean } | null | undefined; effort: number }): ReviewMove | null;
export function currentWorkoutReviewMove(move: ReviewMove, context: ReviewMoveContext): ReviewMove | null;

/* ---- progress.js: years, weeks and records ---- */
export interface Best { w: number; id: string; start: number; name: string }
export interface Split { easy: number; mid: number; hard: number }
export interface Week extends Split { mon: number; secs: number; tss: number; count: number; unknown: number }
export const LENGTHS: [secs: number, short: string, said: string][];
export const CURVE_AT: number[];
export function bests(acts: readonly Act[], from?: number, to?: number): By<Best>;
export function weekly(acts: readonly Act[], today: number, n?: number): Week[];
export function daily(acts: readonly Act[], today: number, n?: number): { from: number; tss: number[] };
export function intensity(acts: readonly Act[], from: number): (Split & { secs: number }) | null;
/** Weeks in a row with two rides or more. */
export function streak(weeks: readonly Pick<Week, 'count'>[]): { now: number; best: number };
export interface Line { slope: number; at(x: number): number }
export function line(xs: readonly number[], ys: readonly number[]): Line;
type EfPoint = { t: number; ef: number; hr: number };
export function efficiency(acts: readonly Act[], from: number): { pts: EfPoint[]; enough: false } | { pts: EfPoint[]; enough: true; line: Line; hr: number; from: number; to: number; pct: number; watts: number };
export function riderType(best: By<Pick<Best, 'w'>>, ftp: number | null | undefined): { scores: { sprint: number; minute: number; five: number; ftp: number }; kind: 'sprint' | 'minute' | 'five' | 'ftp'; name: string; said: string } | null;
export function stayingPower(acts: readonly Act[], from: number, best20?: number | null): { drift: { now: number; was: number | null; n: number } | null; late20: number | null; ofFresh: number | null };
export function yearOf(t: number): number;
export function cumulative(acts: readonly Act[], year: number, upTo?: number): [day: number, metres: number, secs: number][];
export function allTime(acts: readonly Act[], today: number): { secs: number; short: string; ever: Best; year: Best | null; isBest: boolean }[];
export function peaks(series: readonly Load[]): By<{ ctl: number; day: number }>;
export interface YearReview { year: number; count: number; rides: number; dist: number; secs: number; ascent: number; tss: number; days: number; /** seconds in each of the twelve */ months: number[]; longest: { name: string; start: number; secs: number; dist: number } | null; bigWeek: { mon: number; secs: number } | null; best20: Best | null; peak: { ctl: number; day: number } | null }
export function yearReview(acts: readonly Act[], year: number, series?: readonly Load[]): YearReview | null;

/* ---- performance-model.js: two rides compared, wearing well, and drag ---- */
export interface Track { ride: Recording; s: Samples; n: number; distance: Float64Array; gps: { point: LonLat; i: number }[]; bearings: Float32Array; length: number }
export function median(values: readonly (number | null | undefined)[]): number | null;
export function period(rows: readonly Act[], until: number, days: number, ftp: number): { days: number; rides: number; measured: number; hours: number; stress: number; cp: number | null; /** kJ */ reserve: number | null; confidence: 'recent' | 'limited' | 'none'; best20: number | null; efficiency: number | null; drift: number | null; steady: number };
/** Throws when it isn't a ride with samples. */
export function prepare(ride: Recording): Track;
export function indexAt(track: Track, fraction: number): number;
/** From a sample of one to the same place in the other; null when they aren't the same course. */
export function alignTracks(a: Track, b: Track): ((i: number) => number | null) | null;
export function windTrace(track: Track, speed: number, from: number): Float32Array | null;
export function sectionStats(track: { s: Samples & { wind?: Nums | null }; distance: Float64Array }, i: number, j: number): { elapsed: number; metres: number; pwr: number | null; hr: number | null; cad: number | null; spd: number | null; wind: number | null; coverage: number };
export function durability(ride: Recording, ftp: number): { /** best five minutes in each of the first four hours */ byHour: (number | null)[]; zones: ({ cad: number; ratio: number; t: number } | null)[]; efforts: number; repeatability: number | null } | null;
export function estimateDrag(track: Track, o: { mass: number; crr: number; density: number; wind?: number; from?: number }, lo?: number, hi?: number): { cda: number; low: number; high: number; minutes: number; stable: boolean } | null;

/* ---- besttime.js: when to go. `offset` is the place's, in seconds, and an hour's `t` is a real instant, never a wall ---- */
export interface Hour { t: number; /** light */ day?: boolean | number; temp?: number | null; feels?: number | null; wind?: number | null; gust?: number | null; dir?: number | null; pop?: number | null; rain?: number | null; code?: number | null }
export interface Hours { offset?: number; hours: Hour[] }
export interface Comfort { tmin: number; tmax: number; windMax: number; gustMax: number; from: number; to: number }
export type Rating = 'Great' | 'Good' | 'Fair' | 'Poor';
export const LIMITS: { ride: Comfort; run: Comfort };
export function isWet(h: Hour): boolean;
export function hourScore(h: Hour, before: Hour | null | undefined, limits: Comfort): number;
export function ratingOf(score: number): Rating;
export function windWords(kmh: number | null, from: number | null): string;
export function bestWindow(wx: Hours | null | undefined, o?: { secs?: number; now?: number; sport?: string; /** times to keep clear of */ avoid?: readonly (readonly [number, number])[] }): { start: number; end: number; score: number; rating: Rating; temp: number | null; wind: number | null; gust: number; dir: number | null | undefined; pop: number; dry: boolean } | null;
/** YYYY-MM-DD at the place. The engines want theirs by midnight: `wallOf` (wall.ts) in core. */
export function wetDays(wx: Hours | null | undefined): { [day: string]: true | undefined };
type There = { temp: number | null; pop: number };
export function bestTogether(a: Hours | null | undefined, b: Hours | null | undefined, o?: { len?: number; sport?: string; now?: number; after?: number; days?: number; top?: number }): { windows: { start: number; end: number; rating: Rating; dry: boolean; me: There; them: There }[]; hours: { t: number; me: 'dry' | 'wet' | 'off'; them: 'dry' | 'wet' | 'off' }[] };

/* ---- todaycalc.js ---- */
export interface Ready { v: number; tone: 'good' | 'steady' | 'easy'; word: string }
export function weekAvailableSeconds(days: readonly number[] | null | undefined): number | null;
export function readinessOf(tsb: number, feel?: Feel | null, night?: NightRead | null): Ready;
/** What that's made of, in three: `got` add up to it, and `of` to 100. Null where one is past its end, or it was held at either of its own. */
export function partsOf(tsb: number, feel?: Feel | null, night?: NightRead | null): { what: 'sleep' | 'body' | 'legs'; got: number; of: number }[] | null;
export function dayKindOf(o: { day: number; today: number; began?: number; id?: string | null; did?: number }): 'did' | 'missed' | 'plan' | 'rest';
export function toneOfIF(iF: number): 'z2' | 'z3' | 'z4' | 'z6';
/** `give`: what today has instead, null for rest. `take`: today's hard session, for `day`. */
export function adaptiveMove(ready: Ready | null, days: readonly Pick<PlanDay, 'date' | 'id' | 'hard' | 'missed'>[] | null, today: number, swaps?: By<string | null>, ridden?: boolean): { day: number; give: string | null; take: string } | null;

/* ---- rhythm.js and rhythm2.js: the plan ---- */
/** How they said they were that morning: 0 bad, 1 so-so, 2 good. */
export interface Feel { sleep?: number | null; legs?: number | null; mood?: number | null }
/** A night as a watch had it: `sleep` in seconds. */
export interface Night { hrv?: number | null; hrv_lo?: number | null; hrv_hi?: number | null; rhr?: number | null; sleep?: number | null; score?: number | null; /** how fast their heart beat as they slept (body.ts) */ asleep?: number | null }
/** A night read against their usual. */
export interface NightRead { hrv: number | null; rhr: number | null; sleep: number | null; score: number | null; lo: number | null; hi: number | null; rb: number | null; trend: number | null; base: { m: number; sd: number } | null;
  hrvLow: boolean; rhrUp: boolean; short: boolean; trendLow: boolean; debt: boolean; green: boolean; said: string | null }
export type Lean = 'balanced' | 'endurance' | 'punch';
export type Objective = 'balanced' | 'endurance' | 'threshold' | 'topend';
export type Level = 'none' | 'some' | 'regular' | 'lots';
export type Theme = 'aerobic' | 'threshold' | 'topend';
export type EventKind = 'sportive' | 'race' | 'tt';
/** `days`: minutes, Monday first. `start`: the Monday Rhythm began. `at`: the day Rhythm 2 did. */
export interface Prefs { days?: number[]; run?: boolean; swim?: boolean; lean?: Lean; mode?: 'build' | 'hold'; start?: number; at?: number; level?: Level; objective?: Objective; event?: { date: number; kind: EventKind; name?: string } | null }
export interface Block { index: number; theme: Theme; week: number; absorb: boolean }
/** One day of a plan. Rest has no `id`. The last few are Rhythm 2's own. */
export interface PlanDay { date: number; block: Block; id: string | null; kind: string; mins: number; tss: number; hard: boolean; why: string; fuel: string | null; strength: boolean; moved: boolean; done: boolean; missed: boolean;
  feel?: 'good' | 'tired' | 'poor'; event?: boolean; swapped?: boolean; need?: number | null; tsb?: number; night?: string | null; green?: boolean; taper?: boolean;
  confidence?: Confidence; prescriptionId?: string | null; objective?: Objective; provisional?: boolean }
export interface Targets { thr: number; vo2: number; on30: number }
export interface CriticalPower { cp: number; /** joules */ w: number; sure: boolean }
export interface Adjusted extends Targets { said: { key: keyof Targets; name: string; by: number; n: number; allHeld: boolean; last: Act }[] }
export interface PlanInput { prefs?: Prefs | null; acts?: readonly Act[]; feel?: By<Feel>; /** days changed by hand: a session's id, or null for rest */ swaps?: By<string | null>; today: number; ftp?: number; paces?: { run: number; swim: number }; wet?: By<boolean>; well?: By<Night> }
export interface Plan { days: PlanDay[]; today: PlanDay | null; block: Block; ctl: number; atl: number; /** too little of their own to go by, so begun from `level` */ seeded: boolean; line: { date: number; ctl: number; future: boolean }[]; cpw: CriticalPower | null; targets: Targets;
  adjust: Partial<Targets> & Pick<Adjusted, 'said'>; ftpSeen: { ftp: number; from: 'cp' | '20' } | null; event: { date: number; kind: EventKind; name?: string; days: number } | null }
type Rung = { n: number; len: number; rec: number; wu: number; cd: number };
export const THEMES: { [T in Theme]: string };
export const HARD: Set<string>;
export const EVENTS: { [K in EventKind]: { name: string; theme: Theme; mins: number } };
export const DEFAULTS: { days: number[]; run: boolean; swim: boolean; lean: Lean; mode: 'build' | 'hold' };
export const LEANS: { [L in Lean]: string };
export const LEVELS: { [L in Level]: number };
export const LADDERS: { [K in 'tempo' | 'sweet' | 'threshold' | 'vo2' | 'thirty']: { steps: Rung[]; up: number[] } };
export const FAMS: [family: number, key: keyof Targets, name: string][];
/** Watts by length, or `bestsOf`'s with how many days ago each was. */
export function criticalPower(bests: By<number | { w: number; age?: number }>, ftp: number): CriticalPower | null;
export function adjustments(acts: readonly Act[], today: number, base: Targets, tired?: (day: number) => boolean): Adjusted;
export function targets(cpw: CriticalPower | null, ftp?: number): Targets;
export function bestsOf(acts: readonly Act[], from: number, to: number): By<{ w: number; raw: number; age: number }>;
export function ftpSeen(acts: readonly Act[], today: number, ftp: number, cpw: CriticalPower | null): { ftp: number; from: 'cp' | '20' } | null;
export function kindOf(id: string | null | undefined): string | null;
export function withMins(id: string, mins: number): string;
export function session(id: string | null | undefined, targets?: Targets): Workout | null;
export function workoutOf(id: string | null | undefined, targets?: Targets): Workout | null | undefined;
export function classify(a: Pick<Act, 'sport' | 'sum'>): string;
export function nightOf(well: By<Night> | null | undefined, day: number): NightRead | null;
export function sparse(acts: readonly Act[], today: number): boolean;
/** Rhythm: this week and the next seven days. */
export function rhythmPlan(input: PlanInput): Plan;

export type Family = 'threshold' | 'vo2' | 'sprint' | 'durable' | 'long' | 'endurance' | 'recovery';
export type Confidence = 'limited' | 'developing' | 'established';
export interface Dose { reps: number; work: number; recovery: number; intensity: number }
export interface Rhythm2Workout extends Workout { steps: Step[]; family: Family; dose: Dose | null; workSecs: number; engine: string; targetFtp: number; /** what was asked on the day, for one that's recorded */ capturedFtp?: number; prescriptionId?: string; sourceId?: string }
/** Anyone's: Rhythm 2's say more of themselves than the rest. */
export type AnyWorkout = Workout & Partial<Omit<Rhythm2Workout, keyof Workout>>;
export interface Assessment { status: 'held' | 'reduced' | 'uncertain'; why: string; efforts?: number; held?: number; ratio?: number }
export interface Feedback { completion: 'completed' | 'reduced' | 'skipped'; reason: 'none' | 'fatigue' | 'traffic' | 'time' | 'equipment' | 'other'; /** 1 to 10 */ effort: number; assessment?: Assessment | null }
/** A session as it was asked on its day (YYYY-MM-DD), with the FTP of then, and how it went. */
export interface Prescription { id: string; day: string; ftp: number; created?: number; workout: Rhythm2Workout; feedback?: Feedback | null }
export interface Progression { action: 'start' | 'hold' | 'reduce' | 'progress'; why?: string; dose?: Dose }
export interface RiderModel { ftp: number; hours: number; weeksObserved: number; recentRides: number; powerRides: number; confidence: Confidence; profile: { key: string; name: string; value: string; confidence: Confidence }[]; progress: { [F in 'threshold' | 'vo2' | 'sprint' | 'durable']: Progression } }
export interface Recovery { rest: boolean; easy: boolean; until: number | null; why: string }
export interface Rhythm2Input extends PlanInput { records?: readonly Prescription[]; /** what a swap's id is */ resolveWorkout?(id: string | null | undefined): AnyWorkout | null | undefined }
/** With a run, a swim or an event in it, the older engine makes the plan and `betaUnavailable` says so. */
export type Rhythm2Plan = (Plan & { betaUnavailable: string; engine?: undefined }) | (Plan & { betaUnavailable?: undefined; engine: string; label: string; model: RiderModel; objective: Objective; /** each day's, by its id */ workouts: { [id: string]: AnyWorkout | undefined };
  weekly: { minutes: number; availableMinutes: number; tss: number; workMinutes: number; maxHard: number; why: string }; recovery: Recovery; research: typeof RESEARCH; beta: true });
export const ENGINE: string;
export const OBJECTIVES: { [O in Objective]: string };
export const RESEARCH: { title: string; url: string }[];
export function dayKey(t: number): string;
export function progression(records: readonly Prescription[], family: Family, ftp?: number | null, today?: number | null): Progression;
export function riderModel(o: { acts?: readonly Act[]; records?: readonly Prescription[]; today: number; ftp?: number }): RiderModel;
/** null when it can't be done in that time. */
export function compose(family: Family, minutes: number, o?: { model?: RiderModel; ftp?: number; progress?: Progression; target?: number; preserveDose?: boolean }): Rhythm2Workout | null;
export function assessPrescription(record: Pick<Prescription, 'workout' | 'ftp'>, watts: Nums | null | undefined): Assessment;
export function recordedWorkout(record: Prescription, ftp?: number): Rhythm2Workout;
export function recoveryState(o: { well?: By<Night>; feel?: By<Feel>; records?: readonly Prescription[]; today: number }): Recovery;
/** Rhythm 2: this week and a fortnight from today. */
export function rhythm2Plan(input: Rhythm2Input): Rhythm2Plan;
export function workoutFromId(id: string | null | undefined, ftp?: number): Rhythm2Workout | null;

/* ---- model.js: what someone can do, from their best efforts ---- */
export interface Fitted { a: number; b: number; r2: number; n: number }
export interface PowerModel { cp: number; wPrime: number; pmax: number; decay: number; /** an hour's power */ mftp: number; tte: number | null; /** kJ */ frc: number; power(secs: number): number; fit: number; error: number; points: number; sure: boolean; wkg: number | null }
export interface Ability { key: 'sprint' | 'anaerobic' | 'vo2' | 'threshold'; t: number; name: string; sub: string; lo: number; hi: number }
type Scored = Ability & { watts: number; wkg: number; score: number; rank: string };
export interface Phenotype { scores: (Scored | (Ability & { watts?: undefined; wkg: null; score: null; rank: null }))[]; type: string | null; line?: string; strength?: Scored; limiter?: Scored; spread?: number; advice?: string }
export interface Signals { ctl: number; atl: number; tsb: number; ramp: number; acwr: number | null; monotony: number; strain: number; weekTss: number; rampTone: Tone; acwrTone: Tone; monotonyTone: Tone; strainTone: Tone }
export type Tone = 'good' | 'warn' | 'bad' | 'info';
export interface Spread { zones: number[]; three: number[]; pi: number | null; model: 'Base' | 'Threshold' | 'Polarised' | 'Pyramidal'; said: string; hours: number; hrOnly: number }
export interface Engine { pts: { day: number; ef: number; drift: number | null; id: string }[]; trend?: null; fit?: Fitted | null; now?: number; change?: number | null; per?: number; drift?: number | null }
export interface FtpWeek { day: number; mftp: number | null; cp: number | null; wPrime: number | null; pmax: number | null }
export interface NewRecord { t: number; w: number; before: number | null; gain: number | null; id: string; start: number; name: string }
export interface Insight { rank: number; tone: Tone; kind: string; title: string; body: string }
export interface WBalance { bal: Float32Array; min: number; minAt: number; matches: { at: number; depth: number; secs: number; low: number }[]; spent: number; wPrime: number }
export interface Metric { key: string; name: string; unit: string; agg: 'sum' | 'mean'; of(sum: Partial<Sum>): number | null | undefined; dp?: number }
export const DURATIONS: number[];
export const MODEL_AT: number[];
export const PROFILE: Ability[];
export const METRICS: Metric[];
export function bestCurve(acts: readonly Act[], from?: number, to?: number): By<Best>;
export function linear(xs: readonly number[], ys: readonly number[]): Fitted | null;
export function correlation(xs: readonly (number | null)[], ys: readonly (number | null)[]): number | null;
export function powerModel(curve: By<number | { w: number }> | null | undefined, o?: { /** kg */ weight?: number | null }): PowerModel | null;
export function rankOf(score: number): string;
export function phenotype(curve: By<number | { w: number }> | null | undefined, weight: number | null | undefined, mftp?: number | null): Phenotype | null;
export function dailyStress(acts: readonly Act[], tssOf?: (a: Act) => number): By<number>;
export function loadSeries(daily: By<number>, from: number, to: number): Load[];
export function forecast(series: readonly Load[], planned?: By<number>, days?: number): (Load & { ahead: true })[];
export function loadSignals(series: readonly Load[]): Signals | null;
export function peakForm<L extends Load>(ahead: readonly L[]): L | null;
export function modelIntensity(acts: readonly Act[], from?: number, to?: number): Spread | null;
export function weeklyZones(acts: readonly Act[], today: number, n?: number): { week: number; zones: number[]; tss: number; hours: number; km: number; rides: number }[];
export function modelEfficiency(acts: readonly Act[], today: number, days?: number): Engine;
export function ftpHistory(acts: readonly Act[], today: number, weeks?: number, weight?: number | null): FtpWeek[];
export function goalEta(past: readonly Pick<FtpWeek, 'day' | 'mftp'>[], target: number, today: number): { /** watts a week */ rate: number; date: number | null; already: boolean; weeks: number | null; now: number } | null;
export function newRecords(acts: readonly Act[], today: number, days?: number): NewRecord[];
export function readiness(o?: { tsb?: number; feel?: Feel | null; night?: Pick<NightRead, 'hrv' | 'lo' | 'hi' | 'sleep'> | null }): { word: string; line: string; score: number; parts: { key: 'form' | 'feel' | 'hrv' | 'sleep'; name: string; score: number; weight: number; said: string }[] };
export function wPrimeBalance(watts: Nums | null | undefined, cp: number, wPrime: number): WBalance | null;
export function fatigueResistance(watts: Nums | null | undefined, steps?: readonly number[], lengths?: readonly number[]): { kj: number; best: By<number | null> }[] | null;
export function decoupling(watts: Nums | null | undefined, hr: Nums | null | undefined): number | null;
export function rideVerdict(sum: Partial<Sum> | null | undefined, balance: Pick<WBalance, 'matches' | 'min' | 'wPrime'> | null | undefined, ftp: number | null | undefined): { kind: string; line: string } | null;
export function metricBy(key: string): Metric;
export function series(acts: readonly Act[], key: string, o?: { by?: 'week' | 'month'; n?: number; today?: number; /** '' for every one */ sport?: string }): { metric: Metric; pts: { at: number; n: number; v: number | null }[]; roll: (number | null)[]; fit: Fitted | null };
export function scatter(acts: readonly Act[], x: string, y: string, o?: { from?: number }): { x: Metric; y: Metric; pts: { x: number; y: number; id: string; start: number; name: string }[]; fit: Fitted | null; r: number | null };
export function heatmap(daily: By<number>, today: number, weeks?: number): { day: number; tss: number }[];
export function totals(acts: readonly Act[], from: number, to: number, sport?: string): { rides: number; hours: number; km: number; climb: number; tss: number; kj: number };
/** Days in a row. */
export function modelStreak(acts: readonly Pick<Act, 'start'>[], today: number): number;
export function insights(o: { acts?: readonly Act[]; today?: number; weight?: number | null; ftp?: number | null; series?: readonly Load[] | null; records?: readonly NewRecord[] | null; model?: PowerModel | null; profile?: Phenotype | null; eff?: Engine | null; dist?: Spread | null }): Insight[];
export function lenSaid(secs: number): string;

/* ---- geometry.js: a course as points of [lon, lat] or [lon, lat, height] ---- */
export type LonLat = [lon: number, lat: number] | [lon: number, lat: number, ele: number | null];
export interface Course { coords: LonLat[]; distances: number[]; /** in a picture 300 across */ positions: [number, number][]; path: string; metres: number }
export const MAX_POINTS: number;
export function pointOK(p: unknown): p is LonLat;
export function metresBetween(a: readonly (number | null)[], b: readonly (number | null)[]): number;
export function geometry(route: { coords: LonLat[]; start: LonLat }): Course;
export function routePoint(track: Pick<Course, 'coords' | 'distances' | 'metres'>, fraction: number): LonLat;
/** Up to nine places to ask the forecast of, rounded to about a kilometre. No `fractions` when they're the start, the middle and the end. */
export function forecastLocations(track: Pick<Course, 'coords' | 'distances' | 'metres'>): { points: [number, number][]; fractions?: number[] };

/* ---- ride.js: a ride while it's being recorded, and the trainer ---- */
export interface ErgRange { min: number; max: number; step: number }
export interface Simulation { readonly grade: readonly [number, number]; readonly crr: readonly [number, number]; readonly cw: readonly [number, number]; readonly wind: readonly [number, number] }
export interface TrainerTarget { target: number; bytes: Uint8Array<ArrayBuffer> }
/** A step of a ride under way: `to` is always said. */
export interface RideStep { kind: StepKind; name?: string | null; secs: number; from: number; to: number; cad?: [number, number] }
export interface Interval { index: number; name: string; fraction: number; watts: number | null; left: number; progress: number }
export interface GuideBlock { kind: StepKind; secs: number; target: number; end?: number }
export interface Guide extends GuideBlock { step: number; total: number; unit: 'W' | '%'; scale: number; left: number; next?: GuideBlock; cad?: [number, number] }
export interface LiveSamples { t: number[]; dist: (number | null)[]; lat: (number | null)[]; lon: (number | null)[]; ele: (number | null)[]; spd: (number | null)[]; cad: (number | null)[]; pwr: (number | null)[]; hr: (number | null)[] }
/** `world` and the rest are Astra's: which course it was ridden on, and how much of it. */
export interface LiveRide { indoor: boolean; start: number; /** a ride unless it says */ sport?: 'ride' | 'run' | 'walk'; s: LiveSamples; laps: { start: number; secs: number; dist: number }[]; distance: number; world?: unknown; astraRoute?: number[]; astraMap?: boolean; astraRidden?: unknown }
export interface Fix { lat: number; lon: number; time: number; accuracy: number; ele: number | null }
export const FTMS: { readonly service: number; readonly control: number; readonly sizes: { readonly [opcode: number]: number | undefined }; readonly parameters: { readonly [opcode: number]: readonly number[] | undefined }; readonly simulation: Simulation; readonly power: { readonly service: number; readonly control: number; readonly bytes: readonly number[] } };
export function simulationBytes(percent: number, rolling: number, simulation?: Simulation): TrainerTarget;
export function trainerCommand(mode: 'erg' | 'level', value: number, range: ErgRange, rolling?: number): TrainerTarget;
export function trainerCommand(mode: 'terrain', value: number, range: ErgRange | Simulation, rolling?: number): TrainerTarget;
export function quickIntervals(o: { count: number; work: number; recovery: number; /** % of FTP */ intensity: number; easy: number }): RideStep[];
/** Where they are in it. `scale`: % harder or easier than asked. */
export function intervalAt(steps: readonly RideStep[], seconds: number, ftp: number | null | undefined, scale?: number): Interval | null;
export function workoutGuide(steps: readonly RideStep[], interval: Interval | null, ftp: number | null | undefined, scale?: number, ergRange?: ErgRange | null): Guide | null;
export function newRide(indoor: boolean, start: number, sport?: LiveRide['sport']): LiveRide;
export function appendSample(ride: LiveRide, sec: number, values: { [K in Exclude<keyof LiveSamples, 't' | 'dist'>]?: number | null }): void;
export function markLap(ride: LiveRide): void;
/** To be made into a file with `fitFromActivity`. Throws with less than a second recorded. */
export function asActivity(ride: LiveRide, name: string): Finished & { virtual: boolean; astraRoute?: number[]; astraMap?: boolean; astraRidden?: unknown };
export function gpsStep(previous: Fix | null | undefined, position: { coords: { latitude: number; longitude: number; accuracy: number; altitude?: number | null; speed?: number | null }; timestamp: number }): { fix: Fix; distance: number; spd: number | null } | null;
/** Where on a dial of five zones, 0 to 1. */
export function heartAt(share: number): number | null;
export function heartZone(share: number): [name: string, colour: string] | null;
export function averagePower(s: Pick<LiveSamples, 't' | 'pwr'>, from: number, to?: number): number | null;
