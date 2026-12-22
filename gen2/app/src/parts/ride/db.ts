// Where a ride is while it's being recorded, and until InFlite has it: a database of its own, inflite2-ride, apart from everything
// else this device keeps. When a sign-in runs out that's emptied and this isn't: a ride goes on, and waits here for whose it is.
// Only signing out on purpose takes it away, once they've been told (../../session.ts). ../rides.ts is all that writes `sending`,
// and the recorder all that writes the rest.
//
//   const db = await openRides();  db.lasting             false: this window forgets it when it's closed, so say so before a start
//   await db.write([{ in: 'rows', ride, n, put }])        all of it or none, and on the disk before it answers
import type { SaveRide } from '../rides.ts';

export interface Ride {
  /** rideId() in ../rides.ts, from the moment it starts */ id: string; account: string; sport: string; indoor: boolean; name: string; session?: string; route?: string; zone: string; /** ms */ started: number;
  state: 'on' | 'paused' | 'finished'; /** what's recording it: this page, or the iPhone app */ where: 'page' | 'phone'; /** ms: when it was last heard from */ seen: number; metres: number; secs: number; gear?: string; note?: string; effort?: number; version: 1;
}
/** Something that happened at a moment. `gap`: it couldn't record, with the screen off or no signal. `low`: the battery was. */
export interface Mark { at: number; is: 'start' | 'pause' | 'resume' | 'lap' | 'gap' | 'low' | 'end' }
/** A finished file, and what goes with it. `by` file: one that was chosen, which has no start of its own to be known by. */
export interface Sending extends Partial<Omit<SaveRide, 'by' | 'file' | 'name'>> { id: string; account: string; by: SaveRide['by'] | 'file'; name: string; title?: string; file: ArrayBuffer; size: number; sha256: string; state: 'waiting' | 'sending' | 'stopped'; /** why it stopped */ said?: string; tries: number; at: number }

/** One reading as the sensor said it, before anything's worked out: these eleven, each a little-endian 64-bit number, with NaN for what wasn't there.
 *  The iPhone app writes the same (ios/App/RideRows.swift). */
export const FIELDS = ['ms', 'lat', 'lon', 'acc', 'ele', 'eleAcc', 'spd', 'head', 'hr', 'pwr', 'cad'] as const, READING = FIELDS.length * 8;
export type Reading = { ms: number } & Partial<Record<(typeof FIELDS)[number], number>>;
export function packed(all: Reading[]): ArrayBuffer { const out = new DataView(new ArrayBuffer(all.length * READING)); all.forEach((r, i) => FIELDS.forEach((f, j) => out.setFloat64(i * READING + j * 8, r[f] ?? NaN, true))); return out.buffer as ArrayBuffer; }
/** (one cut short, by a page that went while it was being written, is left out) */
export function unpacked(row: ArrayBuffer): Reading[] { const from = new DataView(row); return Array.from({ length: Math.floor(row.byteLength / READING) }, (_, i) => { const r: Reading = { ms: from.getFloat64(i * READING, true) }; FIELDS.forEach((f, j) => { const v = from.getFloat64(i * READING + j * 8, true); if (j && !Number.isNaN(v)) r[f] = v; }); return r; }); }

/** `n` counts from 0 in each ride. A row or a mark that's there already is never written over: it's refused, and so is all that came with it.
 *  So is one for a ride that isn't here: a page that hadn't heard they'd signed out would leave where they'd been behind, as nobody's. So a ride goes in before its first row. */
export type RideWrite = { in: 'rides'; put: Ride } | { in: 'rows'; ride: string; n: number; put: ArrayBuffer } | { in: 'marks'; ride: string; n: number; put: Mark } | { in: 'sending'; put: Sending } | { in: 'sending'; drop: string } | { /** with its rows and marks */ in: 'rides'; drop: string };
export interface RideDb {
  lasting: boolean;
  /** That account's only, oldest first. Nobody else ever sees them. */
  rides(account: string): Promise<Ride[]>; sending(account: string): Promise<Sending[]>;
  /** In order. `from`: the first wanted. */
  rows(ride: string, from?: number): Promise<ArrayBuffer[]>; marks(ride: string, from?: number): Promise<Mark[]>;
  write(all: RideWrite[]): Promise<void>;
}

/** In localStorage: the open ride's id, and nothing else, so that starting the app costs nothing when there isn't one. */
export const RIDE = 'inflite:ride';
const NAME = 'inflite2-ride', STORES = ['rides', 'rows', 'marks', 'sending'] as const, GONE = 'that ride isn’t here', copy = <T>(v: T): T => structuredClone(v);
/** This page's memory, for a window that isn't let keep anything. */
export function memoryRides(): RideDb {
  let rides = new Map<string, Ride>(), sending = new Map<string, Sending>(), rows = new Map<string, ArrayBuffer[]>(), marks = new Map<string, Mark[]>();
  return {
    lasting: false, rides: async (a) => copy([...rides.values()].filter((r) => r.account === a).sort((x, y) => x.started - y.started)), sending: async (a) => copy([...sending.values()].filter((s) => s.account === a).sort((x, y) => x.at - y.at)),
    rows: async (r, from = 0) => copy((rows.get(r) ?? []).filter((_, n) => n >= from)), marks: async (r, from = 0) => copy((marks.get(r) ?? []).filter((_, n) => n >= from)),
    write: async (all) => {
      const next = { rides: new Map(rides), sending: new Map(sending), rows: new Map(rows), marks: new Map(marks) };
      for (const x of copy(all)) {
        if (x.in === 'rows' || x.in === 'marks') { const to = next[x.in] as Map<string, unknown[]>, had = to.get(x.ride) ?? []; if (!next.rides.has(x.ride)) throw new Error(GONE); if (x.n in had) throw new Error('that’s there already'); const now = had.slice(); now[x.n] = x.put; to.set(x.ride, now); }
        else if ('drop' in x) { next[x.in].delete(x.drop); if (x.in === 'rides') { next.rows.delete(x.drop); next.marks.delete(x.drop); } } else (next[x.in] as Map<string, unknown>).set(x.put.id, x.put);
      }
      ({ rides, sending, rows, marks } = next);
    },
  };
}
const asked = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), all = (ride: string, from = 0) => IDBKeyRange.bound([ride, from], [ride, Infinity]);
function browserRides(name: string): RideDb {
  let open: Promise<IDBDatabase> | null = null; const shut = () => { open = null; };
  const db = () => open ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { for (const s of STORES) r.result.createObjectStore(s, s === 'rides' || s === 'sending' ? { keyPath: 'id' } : undefined); };
    r.onsuccess = () => { const d = r.result; d.onclose = shut; d.onversionchange = () => { d.close(); shut(); }; ok(d); }; r.onerror = () => { shut(); no(r.error); };
  });
  // (a phone may shut it while the app's in the background: once more, on a new one)
  const using = async <T>(go: (d: IDBDatabase) => Promise<T>): Promise<T> => { try { return await go(await db()); } catch (e) { if ((e as Error).name !== 'InvalidStateError') throw e; shut(); return go(await db()); } };
  const read = <T>(s: (typeof STORES)[number], of?: IDBKeyRange) => using((d) => asked(d.transaction(s).objectStore(s).getAll(of) as IDBRequest<T[]>));
  return {
    lasting: true, rides: async (a) => (await read<Ride>('rides')).filter((r) => r.account === a).sort((x, y) => x.started - y.started), sending: async (a) => (await read<Sending>('sending')).filter((s) => s.account === a).sort((x, y) => x.at - y.at),
    rows: (r, from) => read<ArrayBuffer>('rows', all(r, from)), marks: (r, from) => read<Mark>('marks', all(r, from)),
    write: (w) => using((d) => new Promise<void>((ok, no) => {
      if (!w.length) return ok(); const has = (s: string) => w.some((x) => x.in === s || s === 'rides' && 'ride' in x || 'drop' in x && x.in === 'rides' && s !== 'sending');
      // (strict: on the disk by the time it's done, rather than on its way, so that a phone that dies loses nothing it was told is kept)
      const tx = d.transaction(STORES.filter(has), 'readwrite', { durability: 'strict' }); let why: unknown; tx.oncomplete = () => ok(); tx.onabort = () => no(why ?? tx.error ?? new Error('not kept'));
      try { for (const x of w) { if (x.in === 'rows' || x.in === 'marks') { const its = tx.objectStore('rides').getKey(x.ride); its.onsuccess = () => { if (its.result === undefined) { why = new Error(GONE); tx.abort(); } }; tx.objectStore(x.in).add(x.put, [x.ride, x.n]); } else if ('put' in x) tx.objectStore(x.in).put(x.put); else { tx.objectStore(x.in).delete(x.drop); if (x.in === 'rides') for (const s of ['rows', 'marks']) tx.objectStore(s).delete(all(x.drop)); } } } catch (e) { why = e; tx.abort(); }
    })),
  };
}
/** The one on this device, or this page's memory when there can't be one. */
export async function openRides(name = NAME): Promise<RideDb> { try { const d = browserRides(name); await d.rides(''); return d; } catch { return memoryRides(); } }

/* ---- for signing out, and for starting ---- */
/** Whether there's a database of that name here, without making one by looking. Where a browser can't say, it's opened to see. */
export const hasDb = async (name: string): Promise<boolean> => { try { return (await indexedDB.databases()).some((d) => d.name === name); } catch { return true; } };
/** How many rides of that account's InFlite hasn't got: one that's on, paused or not handed over, and what's waiting to go. */
export const unsaved = async (db: RideDb, account: string): Promise<number> => new Set([...await db.rides(account), ...await db.sending(account)].map((r) => r.id)).size;
/** Takes everything of that account's away, and nobody else's. */
export async function forgetRides(db: RideDb, account: string): Promise<void> {
  const rides = await db.rides(account); await db.write([...rides.map((r): RideWrite => ({ in: 'rides', drop: r.id })), ...(await db.sending(account)).map((s): RideWrite => ({ in: 'sending', drop: s.id }))]);
  try { if (rides.some((r) => r.id === localStorage.getItem(RIDE))) localStorage.removeItem(RIDE); } catch { /* storage is off */ }
}
