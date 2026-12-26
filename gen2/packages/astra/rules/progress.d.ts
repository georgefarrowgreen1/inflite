// What progress.js gives: how far someone has got in a race. Distances are metres, times ms, and `now` is always the server's.
import type { Kind } from './race-rules.js';

/** How far one rider had got. `stamp` is when that was heard, and `finish` ms from the start. `sensor`: false once any reading wasn't from a power meter or trainer. */
export interface Entry { team: number; joined: number; metres: number; stamp: number | null; sensor?: boolean | null; finish: number | null }
/** `series` is there for a round of a championship. `entries` is everyone in it, which a relay goes by. */
export interface Race { kind: Kind; course: string; starts: number; series?: string | null; entries: readonly Pick<Entry, 'team' | 'joined' | 'finish'>[] }
/** What a ride says: where it is, how far it's been in the race, and whether that came from a sensor. */
export interface Pulse { edge?: unknown; s?: unknown; dir?: unknown; progress?: unknown; sensor?: unknown }
export interface Reading { metres: number; finish?: number; stamp: number; sensor: boolean | null }
/** Null when it changes nothing. Throws NotSo (position.js) for one that can't be true. Where the pulse is has been through validPosition already. */
export function score(race: Race, entry: Entry, pulse: Pulse, now: number): Reading | null;
/** The code of the road a race is ridden on, or '' for the open ones. */
export function courseCode(race: { kind: string; course: string }): string;
