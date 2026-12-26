// A private road of their own. New bytes go under a new key before the row changes, so a failure leaves something to tidy and never a road that's missing.
import { maxRoadBytes, valid } from '@inflite/astra/rules/road.js';
import { Refused } from '@inflite/contract';
import { newId, type Handlers } from '@inflite/server';
import { broke, type Env } from '../env.ts';
import { shaOf } from '../fitness/bytes.ts';
import { Stale, commit } from '../store.ts';
import { going, letGo } from '../stored.ts';

/** Packed. (What a road may be unpacked is its own rules' to say) */
const MOST = 2 * 1024 * 1024, NONE = 'There’s no road of yours here.';
interface Kept { version: number; key: string | null }
const kept = (db: D1Database, account: string) => db.prepare('SELECT version, key FROM astra_roads WHERE account = ?1').bind(account).first<Kept>();
const long = () => new Refused('too_big', 'That road’s too long to keep.'), wrong = () => new Refused('bad_request', 'That isn’t a road Astra can ride, so it wasn’t kept.');
/** All of a stream, unless it's more than that: then no more of it is read. */
async function upTo(from: ReadableStream<Uint8Array>, most: number): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Uint8Array[] = [], r = from.getReader(); let size = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; size += value.length; if (size > most) { await r.cancel().catch(() => {}); throw long(); } parts.push(value); }
  const all = new Uint8Array(size); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all;
}
/** The road's own hash, unpacked, as no two devices need pack it alike. Refuses what isn't one. */
async function checked(z: Uint8Array<ArrayBuffer>): Promise<string> {
  try {
    const raw = await upTo(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>), maxRoadBytes);
    if (!valid(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)))) throw wrong(); return await shaOf(raw);
  } catch (e) { throw e instanceof Refused ? e : wrong(); }
}
/** The row as it's to be, if it's still at this version, and whatever its old bytes were let go of with it. */
function turned(db: D1Database, account: string, was: Kept | null, now: { key: string | null; size: number; hash: string | null }, at: number) {
  return commit(db, [], [db.prepare('INSERT INTO guard (ok) SELECT coalesce((SELECT version FROM astra_roads WHERE account = ?1), 0) = ?2').bind(account, was?.version ?? 0),
    db.prepare('INSERT INTO astra_roads (account, version, key, size, hash, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (account) DO UPDATE SET version = excluded.version, key = excluded.key, size = excluded.size, hash = excluded.hash, at = excluded.at').bind(account, (was?.version ?? 0) + 1, now.key, now.size, now.hash, at),
    ...(was?.key ? going(db, [was.key], at) : [])]);
}
const moved = async (db: D1Database, account: string) => new Refused('changed_elsewhere', undefined, { current: (await kept(db, account))?.version ?? 0 });

export const roadViews: Pick<Handlers<'core', Env>, 'astra.road' | 'astra.road.keep' | 'astra.road.drop'> = {
  async 'astra.road'(c) {
    // (one replaced between the two questions is looked for again, under its new key)
    for (let last: string | null = null; ;) {
      const r = await kept(c.env.DB, c.actor.account); if (!r?.key || r.key === last) throw new Refused('not_found', NONE);
      const etag = `"${r.version}"`, headers = new Headers({ 'content-type': 'application/gzip', 'cache-control': 'private, no-cache', etag, 'x-content-type-options': 'nosniff' }); if (c.headers['if-none-match'] === etag) return new Response(null, { status: 304, headers });
      const o = await c.env.FILES.get(r.key); if (o && 'body' in o) { headers.set('content-length', String(o.size)); return new Response(o.body as ReadableStream, { headers }); } last = r.key;
    }
  },
  async 'astra.road.keep'(c) {
    const db = c.env.DB, me = c.actor.account, was = await kept(db, me); if ((was?.version ?? 0) !== c.query.version) throw await moved(db, me); if (!c.raw) throw wrong();
    const z = await upTo(c.raw, MOST), hash = await checked(z), version = c.query.version + 1, key = newId(`astra/${me}/road/${version}`);
    try { await c.env.FILES.put(key, z); } catch (e) { broke('astra:road', e); throw new Refused('busy', 'Your road couldn’t be kept just now. Try again in a moment.', { retry: 30 }); }
    // (anything else that goes wrong may yet have been written: the day's tidying knows, and leaves what's named)
    try { await turned(db, me, was, { key, size: z.length, hash }, +c.now); } catch (e) { if (!(e instanceof Stale)) throw e; await c.env.FILES.delete(key).catch((x: unknown) => broke('astra:road', x)); throw await moved(db, me); }
    c.touch(me, 'astra'); if (was?.key) await letGo(c.env, [was.key], +c.now); return { version };
  },
  async 'astra.road.drop'(c) {
    const db = c.env.DB, me = c.actor.account, was = await kept(db, me); if (!was?.key) return { version: was?.version ?? 0 }; if (was.version !== c.query.version) throw await moved(db, me);
    try { await turned(db, me, was, { key: null, size: 0, hash: null }, +c.now); } catch (e) { if (e instanceof Stale) throw await moved(db, me); throw e; }
    c.touch(me, 'astra'); await letGo(c.env, [was.key], +c.now); return { version: was.version + 1 };
  },
};
