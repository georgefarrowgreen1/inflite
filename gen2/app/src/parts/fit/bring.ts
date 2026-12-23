// Files somebody's adding to Fitness: a list of what's in them, then each one they leave ticked handed to the queue every ride goes by
// (../rides.ts). It lives as long as the page, so closing the sheet doesn't stop it; and what's handed over is safe on this device, so
// closing the page only leaves the rest to be chosen again, which knows what went.
//
//   useEffect(watch, [])                       for as long as a sheet shows it
//   await bring(files)                         Files from the device, or items from the Library, or both. Zips are opened
//   bringing.value                             a line for each: draw them. `doing.value`: what's being done
//   change(id, { title, sport, on }), leave(id), await add({ gear }), clear()
//   listSaid(rows), endSaid(rows)              "35 to add, 3 already here, 2 couldn’t be read", before and after
//   await fileOf(id)                           one that's a route or a workout, for whoever takes those
//
// When the last has landed with no sheet open, this says how it ended, once. With one open, the sheet does.
import { items, me, call, writing } from '../../data.ts';
import { say } from '@inflite/ui';
import { bringer, type Recorded } from './list.ts'; import { readFiles, takeFiles } from './read.ts'; import type { RideDb } from '../ride/db.ts';
export { endSaid, listSaid, type Doing, type Row } from './list.ts';

const day = (ms: number, more = 0) => new Date(ms + more * 864e5).toISOString().slice(0, 10);
export const { bringing, doing, bring, change, leave, add, clear, watch, fileOf } = bringer({
  read: readFiles, take: takeFiles, me, hold: writing, say: (text) => { say(text); }, bytesOf: async (i, s) => (await import('../kept-files.ts')).bytesOf(i, s), send: async (f) => (await import('../rides.ts')).sendFile(f),
  // (without their files, which may be 25 MB each, where it can give them so. One InFlite refused isn't on its way, and choosing it again is another go)
  async waiting(account) { const db = await (await import('../ride/db.ts')).openRides() as RideDb & { waiting?(account: string): Promise<{ sha256: string; state: string }[]> }; return (db.waiting ? await db.waiting(account) : await db.sending(account)).filter((s) => s.state !== 'stopped').map((s) => s.sha256); },
  // (a connection that's there and does nothing isn't waited for: what this device knows will do)
  async known() { await Promise.race([items.fetch().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]); return (await items.all((i) => i.type === 'activity' && !!i.starts && !(i.data.planned && !i.data.done))).flatMap((i) => i.type === 'activity' ? [{ id: i.id, sport: i.data.sport, start: Date.parse(i.starts!), secs: (i.data.minutes ?? 0) * 60, from: [] }] : []); },
  // (a day either side, and `to` is the one after the last: which day it was there isn't known here. Two thousand are enough to look through)
  async recorded(from, to) { const out: Recorded[] = []; const signal = AbortSignal.timeout(15e3); let cursor: string | undefined; for (let i = 0; i < 20; i++) { const r = await call('fitness.activities', { query: { from: day(from, -1), to: day(to, 2), limit: 100, cursor }, signal }).catch(() => null); if (!r) break; out.push(...r.activities); if (!r.next) break; cursor = r.next; } return out; },
});
