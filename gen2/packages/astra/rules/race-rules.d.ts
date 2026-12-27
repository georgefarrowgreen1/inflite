// What race-rules.js gives: the first generation's rules for races, which the engine, core and live all judge by. Distances are metres, times ms.
export type Format = 'group' | 'race' | 'team' | 'relay' | 'tt' | 'hill' | 'crit' | 'track' | 'endurance' | 'series';
/** A format, or a championship's first round. */
export type Kind = Format | 'qualifier';
export interface Venue { name: string; /** metres */ lap: number; laps: number; /** the course's code: 32 hex digits */ code: string }
export const venues: Readonly<Record<'qualifier' | 'track' | 'crit', Venue>>;
/** The four rounds, in order. */
export const championship: readonly { kind: Kind; course: string }[];
export const enduranceCourses: readonly string[];
/** What each is called. */
export const formats: Readonly<Record<Format, string>>;
export const raceCalls: Readonly<Record<'pull' | 'peel' | 'lead' | 'wheel', string>>;
/** A team's plans, by name, and what each asks of it. */
export const plans: Readonly<Record<'sprint' | 'climb' | 'chase' | 'break' | 'save', string>>;
/** Why a finish may not count. */
export const reviews: Readonly<Record<'course' | 'assistance' | 'equipment', string>>;
export function venueOf(kind: string): Venue | null;
/** How far a rider has to go: half the course, for one of a relay. */
export function eventLength(kind: string, metres: number): number;
export function formatName(kind: string): string;
export function eligibleCourse(kind: string, course: string): boolean;
/** One rider's part in a race. `finish` is ms from the start; `sensor` is 0 when a reading wasn't from one. */
export interface Row { id: string; name: string; mine?: unknown; team: number; joined: number; finish: number | null; ruling?: string | null; sensor?: number | null; round?: number }
/** Those who finished and count, first to last. Two the clock can't tell apart share a place. */
export function classify<R extends Pick<Row, 'finish' | 'joined' | 'ruling' | 'sensor'>>(rows: readonly R[]): (R & { place: number; gap: number })[];
export interface Standing { id: string; name: string; mine?: unknown; team: number; rank: number; points: number; wins: number; starts: number; division: 'Sport' | 'Club' | 'Elite'; change: number; qualifying?: number }
export function championshipTable(rows: readonly Row[]): { ranking: Standing[]; teamTotals: [number, number] };
