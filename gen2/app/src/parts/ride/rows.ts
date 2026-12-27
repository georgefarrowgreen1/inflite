// What's kept of a ride while it goes on: each few seconds of readings as one new row, and every mark at once, on the disk before
// anything's said to be safe. Nothing that's written is written again. What can't be written is held, and tried until it can.
import { GONE, READING, packed, unpacked, type Mark, type Reading, type Ride, type RideDb, type RideWrite } from './db.ts';

/** Milliseconds: a reading's held for less than 5 seconds, the writing of it included; and how long till another go at what couldn't be. */
const HELD = 4000, AGAIN = 5000;
/** How many readings in one row of a ride that comes all at once, from the iPhone app. */
const TOGETHER = 3600;
export interface KeeperDeps {
  db: RideDb; /** gives what calls it off */ later(go: () => void, ms: number): () => void;
  /** They've signed out, or it's been handed over, somewhere else. Nothing more is written. */ gone(): void;
  /** Whether it may go in at all, before it has: with nobody signed in, they may have signed out on purpose, and nothing's left behind of someone who has. */ may?(): boolean;
  /** Readings and marks that couldn't be written, each time that changes: nought once they all are. */ unkept(n: number): void;
}
/** `had`: how many rows and marks are there already, for one that's carried on with. Without it, the ride goes in with the first of them. */
export function keeper(d: KeeperDeps, ride: Ride, had?: { rows: number; marks: number }) {
  let rows = had?.rows ?? 0, marks = had?.marks ?? 0, begun = !!had, held: Reading[] = [], told: Mark[] = [], dirty = false, over = false, bad = 0, timer: (() => void) | null = null, going: Promise<boolean> | null = null, more = false;
  const soon = (ms: number) => { timer?.(); timer = d.later(() => { timer = null; void flush(); }, ms); }, say = (n: number) => { if (n !== bad) d.unkept(bad = n); };
  async function write(): Promise<boolean> {
    if (over) return false; const r = held.length, m = told.length; if (begun && !r && !m && !dirty) return true; dirty = false;
    const all: RideWrite[] = [{ in: 'rides', ...(begun ? { put: { ...ride } } : { start: { ...ride } }) }, ...(r ? [{ in: 'rows', ride: ride.id, n: rows, put: packed(held) } as const] : []), ...told.map((put, i) => ({ in: 'marks', ride: ride.id, n: marks + i, put } as const))];
    try { if (!begun && d.may?.() === false) throw new Error('nobody’s here'); await d.db.write(all); } catch (e) {
      if ((e as Error).message === GONE) { over = true; timer?.(); d.gone(); return false; }
      // (all of it's still here, and goes as one the next time)
      dirty = true; say(held.length + told.length || 1); if (!over) soon(AGAIN); return false;
    }
    begun = true; held = held.slice(r); told = told.slice(m); rows += Number(r > 0); marks += m; say(0); if (held.length && !timer) soon(HELD); return true;
  }
  /** Everything there is, on the disk by the time it answers. False when it couldn't be, or there's nowhere for it to be any more. */
  function flush(): Promise<boolean> {
    if (going) { more = true; return going; } timer?.(); timer = null;
    return going = (async () => { let ok; do { more = false; ok = await write(); } while (more && ok); return ok; })().finally(() => { going = null; });
  }
  return {
    /** `sure`: written now, for a phone that may stop at any moment. */
    add(r: Reading, sure = false): void { if (over) return; held.push(r); if (sure || r.ms - held[0]!.ms >= HELD) void flush(); else if (!timer && !going) soon(HELD); },
    mark(m: Mark, now: Partial<Ride>): Promise<boolean> { if (over) return Promise.resolve(false); told.push(m); Object.assign(ride, now); return flush(); },
    /** What's become of the ride itself: it goes with the next row, or with `flush`. */
    is(now: Partial<Ride>): void { Object.assign(ride, now); dirty = true; },
    flush, /** Nothing more is written, whatever's still held. */ stop(): void { over = true; timer?.(); timer = null; }, /** what isn't on the disk */ get held() { return { readings: held, marks: told }; }, /** it's in the store, and isn't only here */ get begun() { return begun; },
  };
}
export type Keeper = ReturnType<typeof keeper>;

/** What the iPhone app kept, as rows for here. */
export const inRows = (bytes: Uint8Array): ArrayBuffer[] => Array.from({ length: Math.ceil(bytes.length / READING / TOGETHER) }, (_, i) => bytes.slice(i * READING * TOGETHER, (i + 1) * READING * TOGETHER).buffer as ArrayBuffer);
/** Read back: every whole reading, in order. (Half of one, from a page that went while it was being written, is left out.) */
export const readingsOf = (rows: ArrayBuffer[]): Reading[] => rows.flatMap(unpacked);
