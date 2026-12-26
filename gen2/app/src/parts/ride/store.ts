// The rides on this device, for the recorder: one that's going, one the page went away from, one that's finished and isn't saved yet.
// ./db.ts says what they're kept in. What's written here is by ./rows.ts while a ride goes on, and by this when it's over.
import type { Mark, Reading, Ride, RideDb } from './db.ts';
import { inRows, readingsOf } from './rows.ts';

/** Where the open ride's id is kept, for the line at the top of every screen: RIDE in ./db.ts. */
export interface Key { get(): string | null; set(id: string | null): void }
/** That one's the open one, and what was there before (`under`) comes back once it isn't: a ride of somebody else's may be waiting for them. */
export function opener(key: Key, under: Key) {
  return { open(id: string): void { const now = key.get(); if (now !== id) { if (now) under.set(now); key.set(id); } }, shut(id: string): void { const was = under.get(); if (key.get() === id) key.set(was === id ? null : was); else if (was !== id) return; under.set(null); } };
}
export interface Kept { ride: Ride; readings: Reading[]; marks: Mark[]; /** how many rows and marks that is */ n: { rows: number; marks: number } }
/** All there is of one, in order. */
export async function whole(db: RideDb, ride: Ride): Promise<Kept> { const [rows, marks] = await Promise.all([db.rows(ride.id), db.marks(ride.id)]); return { ride, readings: readingsOf(rows), marks, n: { rows: rows.length, marks: marks.length } }; }
/** Theirs, the one to show first: what's open before what's finished, and the newest of either. Nobody else's is ever given. */
export async function theirs(db: RideDb, account: string): Promise<Ride[]> { return (await db.rides(account)).sort((a, b) => Number(a.state === 'finished') - Number(b.state === 'finished') || b.started - a.started); }
/** The last thing it heard: where one that was cut off ends. */
export const lastOf = ({ ride, readings, marks }: Kept): number => Math.max(ride.started, readings.at(-1)?.ms ?? 0, marks.at(-1)?.at ?? 0);
/** Puts in one the iPhone app recorded, all of it or none. Done again, it's only what's said of the ride. */
export async function takeIn(db: RideDb, ride: Ride, bytes: Uint8Array, marks: Mark[]): Promise<void> {
  const { id } = ride, known = (await db.rides(ride.account)).some((r) => r.id === id); if (known && await tookIn(db, id)) return db.write([{ in: 'rides', put: ride }]);
  await db.write([{ in: 'rides', ...(known ? { put: ride } : { start: ride }) }, ...inRows(bytes).map((put, n) => ({ in: 'rows', ride: id, n, put } as const)), ...marks.map((put, n) => ({ in: 'marks', ride: id, n, put } as const))]);
}
/** Whether the app's is all here already: its marks go in with its readings, so there are either both or neither. */
export const tookIn = async (db: RideDb, id: string): Promise<boolean> => (await db.marks(id)).some((m) => m.is === 'end');
export const drop = (db: RideDb, id: string): Promise<void> => db.write([{ in: 'rides', drop: id }]);

/** Bytes: with less than this left, a long ride may not fit. */
const LITTLE = 20 * 1024 * 1024;
/** What to say of this device before a start: what's kept goes when the window does, or there's hardly room. */
export async function roomFor(db: RideDb, left: () => Promise<number | null>): Promise<'forgets' | 'full' | null> { if (!db.lasting) return 'forgets'; const n = await left().catch(() => null); return n !== null && n < LITTLE ? 'full' : null; }
