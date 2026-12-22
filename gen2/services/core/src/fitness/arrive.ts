// The only way in for something that was done. A service's list, a file someone adds, a recording live fetched and a copy
// from the first generation all end here, so that one outing is one activity however many places say it.
import { type Detail, type Found, type Recording, type Sport } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';

/** An activity as a connector's list says it. */
export type Listed = Extract<Found, { type: 'activity' }>;
/** One thing arriving: what a list says of it, its recording, or both. Known ever after by its `source` and `ref`. */
export interface Arrival {
  /** strava, garmin, wahoo, apple-health; inflite, for one recorded or added here; older, for the first generation's */
  source: string; ref: string;
  listed?: Listed; recording?: { bytes: Uint8Array; kind: Recording; name?: string };
  /** what the person who added it says of it. With an `id` it's that activity however often it's sent, and what's kept is proved to them */
  own?: { id?: string; title?: string; sport?: Sport; indoor?: boolean; gear?: string; session?: string; route?: string; by: 'file' | 'recorder' | 'astra'; course?: string; ridden?: number };
  /** from the first generation: the item it's already known by, if it is, and its figures whole */
  older?: { item?: string; detail?: Detail; was: unknown; effort?: number; notes?: string };
}
/** What became of one. new: made. joined: another record of one that was here. same: nothing to write. removed: they threw it away, so it stays thrown away. unread: `say` is why, for the person. */
export interface Arrived { source: string; ref: string; id: string | null; how: 'new' | 'joined' | 'changed' | 'same' | 'removed' | 'unread'; name?: string; say?: string; kept?: { id: string; size: number; sha256: string } }
/** Takes in everything given, or what it can of it: a recording holding several activities gives several. `gone`: refs a source no longer has. `quiet`: a first read or a copy, which tells nobody anything. */
export async function arrive(_c: Ctx, _all: Arrival[], _o: { gone?: { source: string; ref: string }[]; quiet?: true } = {}): Promise<{ came: Arrived[]; added: number; changed: number; removed: number }> { return notYet(); }
/** After an activity is made, changed, removed or put back by anyone, anywhere (store.ts calls it): its figures, its session and the plan follow what its item says now. Does nothing while their Fitness isn't here. It mustn't change the item itself, or it would be called again. */
export async function follow(_c: Ctx, _ids: string[]): Promise<void> { /* nothing to bring into step yet */ }

export const arriveViews: Pick<Handlers<'core', Env>, 'fitness.add'> = { 'fitness.add': notYet };
