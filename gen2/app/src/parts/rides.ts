// The one way a ride or a training file gets to InFlite: the recorder, Astra, and files that were chosen all hand it over here. It's
// on this device's disk (./ride/db.ts) before anyone's told it's kept, and is only let go of once InFlite has answered that it
// has the same bytes. The shell fetches this whenever it's opened with something waiting. The shapes are final; the queue isn't made yet.
import { signal, type Signal } from '@preact/signals';

/** A finished ride. `start`: ms. `course`, `ridden`: a public course of Astra's, and how many metres of it. `effort`: 1 to 10. */
export interface SaveRide { by: 'recorder' | 'astra'; start: number; name: string; sport: string; indoor: boolean; minutes: number; distance?: number; climb?: number; /** the FIT */ file: ArrayBuffer; session?: string; gear?: string; route?: string; course?: string; ridden?: number; effort?: number; notes?: string }
/** What isn't up yet: for lists to show. `say`: why it stopped, when it has. */
export const saving: Signal<{ item: string | null; name: string; start: number; minutes: number; say: string | null }[]> = signal([]);
/** A ride's id from the moment it starts, so that saving it twice, from anywhere, makes one. (Ids are one list for everyone, so the start alone won't do.) */
export async function rideId(account: string, start: number): Promise<string> { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(account))); return `itm_ride-${Math.round(start)}-${[...h.subarray(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('')}`; }
/** Whether it's that person's. An open one's id is all that's kept where every tab can see it, and it may be waiting for somebody else. */
export const isRideOf = async (id: string, account: string): Promise<boolean> => id === await rideId(account, Number(id.split('-')[1]));
const notYet = () => { throw new Error('nothing keeps a ride yet: parts/rides.ts'); };
/** Keeps a finished ride on this device, then answers. It goes up by itself, as often as it takes. */
export async function saveRide(_ride: SaveRide): Promise<{ item: string }> { return notYet(); }
/** One FIT, GPX or TCX that was chosen or dropped. */
export async function sendFile(_file: { name: string; file: ArrayBuffer; title?: string; sport?: string; gear?: string }): Promise<void> { return notYet(); }
/** Tries everything that's waiting, now. Settles once each has been tried: for signing out, which then counts what's left. */
export async function flush(): Promise<void> {}
