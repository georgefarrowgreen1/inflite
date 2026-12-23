// What book.js gives: a career, as it's kept, and as the engine reads it.
export interface Counts { rides: number; metres: number; climb: number; races: number; wins: number; years: Record<string, { rides: number; metres: number; seconds: number; climb: number }> }
/** Tenths of a second from the start, and metres. */
export interface Timed { seconds: number; trace: [tenths: number, metres: number][]; when?: number }
export type Best = Timed & { /** ms */ when: number };
export interface Seen { longest: number; /** the month, from 0, × 32, and the day */ days: number[]; regions: string[]; roads: string[]; peaks: string[] }
export interface Journey { route?: string; progress: number; done?: boolean }
interface Late { effort?: number; rating?: number; form?: number[]; tourStrength?: number; club?: { name?: string }; virtualResults?: Record<string, { position: number; seconds: number; points: number }> }
/** As it's kept. `by` is each device's own totals: `older` is what came from InFlite 1.0. `late` is whole, as whoever wrote it last left it. */
export interface Body { v: 1; by: Record<string, Counts>; roads: string[]; peaks: string[]; honours: string[]; /** a week's challenge, and the course it was done on */ weeks: Record<string, string>; /** by road and way round */ climbs: Record<string, Timed>; years: Record<string, Seen>; tour: object[][]; journeys: Record<string, Journey>; encounters: [id: string | number, count: number, last: number, together: number][]; late: Late & { at?: number } }
/** The engine's own, with everything added up. */
export interface Flat extends Late { records: Record<string, Best>; roads: string[]; peaks: string[]; weeks: Record<string, string>; /** metres */ distance: number; /** metres climbed */ gain: number; rides: number; races?: number; wins?: number; honours?: string[]; climbs?: Record<string, Timed>; years?: Record<string, Seen & { metres: number; seconds: number; ascent: number; rides: number }>; tour?: object[][]; journeys?: Record<string, Journey>; encounters?: Body['encounters'] }
export const journeyStages: { grand: string[]; skyline: string[] };
export function emptyBody(): Body;
export function validBook(body: unknown): body is Body;
/** The order doesn't matter, twice is the same as once, and neither of them is changed. */
export function joinBooks(a: Body, b: Body): Body;
/** `times`: their best on each course, which are kept apart. */
export function bookOf(body: Body, times: Record<string, Best>): Flat;
/** What's grown in `next` since `given` is `device`'s own; the rest is joined to `body`. `times`: those that are new, or faster than they were. */
export function bookFrom(body: Body, given: Flat, next: Flat, by: { device: string; /** ms */ at: number }): { body: Body; times: Record<string, Best> };
/** A whole one that InFlite 1.0 kept. */
export function olderBook(flat: Flat): { body: Body; times: Record<string, Best> };
/** The book with a paused ride added that's being kept as it is. `world` is the engine's own, from the paused record, and `date` when it was ridden. */
export function rideIn(flat: Flat, world: unknown, date: Date): Flat;
