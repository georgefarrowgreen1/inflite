// Files somebody was still sending from a browser that another person has signed in to since. Like the rest of what they hadn't sent (./left-unsent.ts) they're
// locked to their own account key, and go on their way once that's open here again. They may be big, so it's done a piece at a time.
//
// Whatever it's closed in the middle of, a file's here whole: as it was, until every piece of its locked copy is on the disk, and locked, until
// the file it opens to is. It's given the stores it works on, so it can be tested without a browser; ./left-files-here.ts joins it to this page.
import { PIECE_MORE, lockPiece, lockUnsent, openPiece, openUnsent, type Unsent } from '@inflite/crypto';
import { MONTH, dropLocked, keyFor, lostOf, tidyOwn, type FilesDb, type Put } from './files-db.ts';
import type { Going } from './files-going.ts';

/** What says a locked copy is whole. It's written last. `parts` 0: the browser hadn't kept the file itself, and they're told which it was. */
export interface Whole { parts: number; row: Unsent }
export interface Away {
  db: FilesDb; /** where what's locked is */ away: FilesDb; /** who's signed in in this browser, as it is on the disk */ who(): Promise<string | undefined>;
  /** the public half of what opens somebody's, if it's here */ box(account: string): Promise<string | undefined>; /** how much more this device will take, in bytes */ room(): Promise<number>; now(): number; piece?: number;
}
const PIECE = 4 * 1024 ** 2, /** left free, so that whoever's here isn't out of room for it */ SPARE = 20 * 1024 ** 2;
const of = (k: string) => k.split(' ', 1)[0]!, full = (e: unknown) => (e as Error | null)?.name === 'QuotaExceededError', unread = (e: unknown) => ['NotReadableError', 'NotFoundError'].includes((e as Error | null)?.name ?? '');
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer()), alike = (a: Uint8Array, b: Uint8Array) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

/** Locks what's waiting here of anybody but who's in, the smallest first. Someone whose key was never open here has nothing to lock it to: theirs stays as it is, shown to nobody.
 *  Where there isn't room for both copies of one it stays as it is too, and it's tried again the next time; after a month only word of it does. */
export async function lockFiles(d: Away): Promise<void> {
  const who = await d.who(); if (!who) return; const still = async () => await d.who() === who;
  for (const [key, g] of (await d.db.all<Going>('going')).filter(([k, g]) => of(k) !== who && !g.lost).sort(([, a], [, b]) => a.size - b.size)) {
    const account = of(key), box = await d.box(account); if (!box) continue;
    try { if (!await lockOne(d, key, g, box, still)) return; }
    catch (e) {
      // (tried again from the piece it was at)
      if (!full(e)) continue;
      await dropLocked(d.away, account, g.id); if (d.now() - g.at >= MONTH && await still()) await d.db.write([{ in: 'going', key, put: lostOf(g) }, { in: 'bytes', key }]);
    }
  }
}
/** False: somebody else is here now, so it's stopped where it was. */
async function lockOne(d: Away, key: string, g: Going, box: string, still: () => Promise<boolean>): Promise<boolean> {
  const account = of(key), piece = d.piece ?? PIECE; let blob = await d.db.get<Blob>('bytes', key), parts = blob ? Math.max(1, Math.ceil(blob.size / piece)) : 0; const had = new Set(await d.away.keys('bytes', key));
  if (blob && blob.size + SPARE > await d.room() + had.size * piece) throw new DOMException('no room', 'QuotaExceededError');
  for (let n = 0; blob && n < parts; n++) {
    if (!await still()) return false; const at = `${key} ${n}`, size = Math.min(piece, blob.size - n * piece) + PIECE_MORE; if (had.has(at) && (await d.away.get<Blob>('bytes', at))?.size === size) continue;
    let plain; try { plain = await bytesOf(blob.slice(n * piece, (n + 1) * piece)); } catch (e) { if (!unread(e)) throw e; blob = undefined; parts = 0; break; }
    const locked = await lockPiece(box, account, { id: g.id, n, of: parts }, plain); await d.away.write([{ in: 'bytes', key: at, put: new Blob([locked]) }], true);
    // (read again from the disk: what it was made from goes on the strength of it)
    const kept = await d.away.get<Blob>('bytes', at); if (!kept || !alike(await bytesOf(kept), locked)) throw new Error('not kept as it was written');
  }
  const row: Whole = { parts, row: await lockUnsent(box, account, g, d.now()) }; await d.away.write([{ in: 'going', key, put: row }], true);
  if (!await still()) return false; await d.db.write([{ in: 'going', key }, { in: 'bytes', key }]); return true;
}

export interface Opened { /** back on their way */ files: number; /** still locked, for want of room to open them */ stuck: number }
/** Their key's open here: each is put back as it was, to be sent. One that takes a key they don't have here stays locked. */
export async function openFiles(d: Omit<Away, 'box' | 'now'>, who: string, box: CryptoKeyPair[]): Promise<Opened> {
  const out: Opened = { files: 0, stuck: 0 }, still = async () => await d.who() === who; if (!await still()) return out; await tidyOwn(d.db, d.away, who);
  for (const [key, w] of await d.away.all<Whole>('going', who)) {
    const g = await openUnsent<Going>(box, who, w.row).catch(() => null); if (!g || keyFor(who, g.id) !== key) continue; const temp = Array.from({ length: w.parts }, (_, n) => `${key} ${n}`), clear = temp.map((k): Put => ({ in: 'bytes', key: k }));
    try {
      // (it's here three times over for a moment: locked, in pieces, and whole)
      if (g.size * 2 + SPARE > await d.room()) throw new DOMException('no room', 'QuotaExceededError'); let good = w.parts > 0;
      for (const [n, k] of temp.entries()) {
        if (!await still()) return out; const x = await d.away.get<Blob>('bytes', k), its = x && await bytesOf(x).catch((e) => { if (!unread(e)) throw e; }), plain = its && await openPiece(box, who, { id: g.id, n, of: w.parts }, its).catch(() => undefined);
        // (the browser let go of some of it. Put back without the file, they're told which it was as it's to be sent)
        if (!plain) { good = false; break; } await d.db.write([{ in: 'bytes', key: k, put: new Blob([plain]) }]);
      }
      const blob = good ? new Blob(await Promise.all(temp.map(async (k) => (await d.db.get<Blob>('bytes', k))!)), { type: g.mime }) : undefined; if (!await still()) return out;
      await d.db.write([{ in: 'going', key, put: g }, ...blob ? [{ in: 'bytes', key, put: blob } as Put] : [], ...clear], true);
      if (blob && (await d.db.get<Blob>('bytes', key))?.size !== g.size) { await d.db.write([{ in: 'going', key }, { in: 'bytes', key }]); throw new Error('not kept as it was written'); } await dropLocked(d.away, who, g.id); out.files++;
    } catch (e) { if (!await still()) return out; await d.db.write(clear).catch(() => {}); if (full(e)) out.stuck++; }
  }
  return out;
}
