// People's photos: one each, seen by whoever is in a space with them. A photo is a small square JPEG, cut on the device.
// What draws it is all that's kept of it: where it was taken, and anything else said inside it, never gets in.
import { Refused, type Actor } from '@inflite/contract';
import { b64u, background, newId, together, type Context, type Handlers } from '@inflite/server';
import { photo } from './carry/photo.ts';
import { broke, type Ctx, type Env } from './env.ts';
import { visible, within } from './spaces.ts';
import { letGo } from './stored.ts';

/** The most bytes one may be, and the most across or down: a small file can still be enormous to draw, for everyone who sees it. */
const MOST = 400 * 1024, SIDE = 2048;
type Bytes = Uint8Array<ArrayBuffer>;

/* ---- what's inside one ---- */
const says = (b: Uint8Array, at: number, s: string) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
/** A JPEG with only what draws it, and its size: no place, camera, notes or small copies, and nothing after its end.
 *  A colour profile goes too: the app cuts every photo in the colours a browser expects when there isn't one. Null when it isn't a whole one. */
export function bare(b: Uint8Array): { jpeg: Bytes; wide: number; high: number } | null {
  const out = new Uint8Array(b.length), two = (at: number) => b[at]! << 8 | b[at + 1]!; let n = 0, i = 2, wide = 0, high = 0, drawn = false;
  const add = (from: number, to: number) => { out.set(b.subarray(from, to), n); n += to - from; };
  if (two(0) !== 0xffd8) return null; add(0, 2);
  for (;;) {
    if (b[i] !== 0xff) return null; while (b[i + 1] === 0xff) i++;
    const mark = b[i + 1]!; if (mark === 0xd9) { if (!drawn) return null; add(i, i + 2); return { jpeg: out.slice(0, n), wide, high }; }
    // (each part says how long it is; a marker that has no length has no place out here)
    const long = two(i + 2), end = i + 2 + long; if (!(mark >= 0xc0) || (mark >= 0xd0 && mark <= 0xd8) || long < 2 || end > b.length) return null;
    const tables = mark === 0xc4 || mark === 0xcc || (mark >= 0xdb && mark <= 0xdd);
    if (tables) add(i, end);
    // (the first says it's a JPEG and may have a small copy of the picture after that; the other, how its colours are kept)
    else if (mark === 0xe0 && long >= 16 && says(b, i + 4, 'JFIF\0')) { const at = n; add(i, i + 18); out.set([0, 16], at + 2); out.set([0, 0], at + 16); }
    else if (mark === 0xee && long >= 14 && says(b, i + 4, 'Adobe')) { const at = n; add(i, i + 16); out.set([0, 14], at + 2); }
    else if (mark < 0xd0 && mark !== 0xc8) { if (wide || long < 8) return null; high = two(i + 5); wide = two(i + 7); if (!wide || !high) return null; add(i, end); }
    else if (mark === 0xda) {
      // (the picture itself, up to the next marker that isn't part of it)
      if (!wide) return null; let to = b.indexOf(0xff, end); while (to >= 0 && (b[to + 1] === 0 || (b[to + 1]! >= 0xd0 && b[to + 1]! <= 0xd7))) to = b.indexOf(0xff, to + 2);
      if (to < 0) return null; add(i, to); drawn = true; i = to; continue;
    }
    i = end;
  }
}
/** What's kept of a picture, and its hash. Refuses what can't be someone's photo. */
export async function photoFrom(b: Uint8Array): Promise<{ jpeg: Bytes; sha: string }> {
  if (b.length > MOST) throw tooBig(); if (b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) throw new Refused('bad_request', 'That picture isn’t a JPEG. Save it as one, or choose another.');
  const is = b.length < 100 ? null : bare(b), said = (n: number) => n.toLocaleString('en-GB'); if (!is) throw new Refused('bad_request', 'That picture didn’t arrive whole. Try again, or choose another.');
  if (Math.max(is.wide, is.high) > SIDE) throw new Refused('too_big', `That picture is ${said(is.wide)} by ${said(is.high)} pixels. Make it ${said(SIDE)} or less each way.`);
  return { jpeg: is.jpeg, sha: b64u(await crypto.subtle.digest('SHA-256', is.jpeg)) };
}
const tooBig = () => new Refused('too_big', 'That picture is over 400 KB. Make it smaller, or choose another.');
/** What was sent, and no more of it than a photo may be. */
async function read(raw: ReadableStream<Uint8Array> | null, long: string | undefined): Promise<Uint8Array> {
  if (Number(long ?? 0) > MOST) throw tooBig(); const all = new Uint8Array(MOST); let n = 0; if (!raw) return all.subarray(0, 0); const from = raw.getReader();
  for (;;) {
    const got = await from.read().catch(() => { throw new Refused('bad_request', 'That picture didn’t arrive whole. Try again, or choose another.'); }); if (got.done) return all.subarray(0, n);
    if (n + got.value.length > MOST) { from.cancel().catch(() => {}); throw tooBig(); } all.set(got.value, n); n += got.value.length;
  }
}

/* ---- keeping one ---- */
/** `gen1`: when the first generation's was set, as it says. `over`: the `v` that was here when it was looked at (null: there was no row), so that one chosen here since stands. */
export interface Came { gen1: number | null; over: string | null }
/** The one place a photo is set, or taken away (`null`): here, or as `came` from the first generation. Null: nothing was changed, as there was nothing to take away or it has changed since. */
export async function keep(c: Pick<Ctx, 'env' | 'actor' | 'now' | 'touch'>, picture: Uint8Array | null, came?: Came): Promise<{ v: string; owed: boolean } | null> {
  const db = c.env.DB, me = c.actor.account, is = picture && await photoFrom(picture), v = newId('v').slice(2), key = is && `photos/${v}`;
  // (only tidying: what someone asked for is done by then, or has failed for a better reason. A write that seemed to fail may have been made, so it's asked what's named now)
  const free = async (k: string | null | undefined) => { if (k) try { if (await db.prepare('SELECT key FROM photos WHERE account = ?1').bind(me).first<string>('key') !== k) await letGo(c.env, [k]); } catch (e) { broke('photos', e); } };
  if (key) await c.env.FILES.put(key, is.jpeg, { httpMetadata: { contentType: 'image/jpeg' } });
  const [was, now] = await together(db, [
    db.prepare('SELECT key FROM photos WHERE account = ?1').bind(me),
    db.prepare(`INSERT INTO photos (account, key, v, size, sha, at, gen1, owed) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 = 0 AND EXISTS (SELECT 1 FROM crossings WHERE account = ?1 AND area = 'photo' AND state = 'on')
      WHERE (?8 = 0 OR ?9 IS (SELECT v FROM photos WHERE account = ?1)) AND (?2 IS NOT NULL OR EXISTS (SELECT 1 FROM photos WHERE account = ?1 AND key IS NOT NULL))
      ON CONFLICT (account) DO UPDATE SET key = excluded.key, v = excluded.v, size = excluded.size, sha = excluded.sha, at = excluded.at, gen1 = CASE WHEN ?8 THEN excluded.gen1 ELSE photos.gen1 END, owed = excluded.owed RETURNING owed`)
      .bind(me, key, v, is ? is.jpeg.length : 0, is && is.sha, came?.gen1 ?? +c.now, came?.gen1 ?? null, came ? 1 : 0, came?.over ?? null),
  ]).catch(async (e: unknown) => { await free(key); throw e; }) as [D1Result<{ key: string | null }>, D1Result<{ owed: number }>];
  if (!now.results.length) { await free(key); return null; }
  await free(was.results[0]?.key); for (const s of await visible(db, c.actor)) c.touch(s, 'photos');
  // (and whoever's their friend in Chat with no space in common, who sees it too)
  for (const { account } of (await db.prepare('SELECT account FROM ties WHERE other = ?1 AND friends = 1 AND blocked = 0').bind(me).all<{ account: string }>()).results) c.touch(account, 'photos'); return { v, owed: !!now.results[0]!.owed };
}
/** What someone asked for, seen through even if they've gone meanwhile, so that no photo is left with nothing naming it. Then the first generation is told, where they've moved it: what doesn't get there stays owed, and is tried again when live next asks. */
function chosen(c: Context<'photo.put' | 'photo.remove', Env>, picture: Uint8Array | null) {
  const is = keep(c, picture); c.later(is.catch(() => { /* theirs to hear of */ }));
  return is.then((k) => { if (k?.owed) c.later(photo({ ...c, actor: background(c.actor, 'system'), body: { area: 'photo', to: 'here', without: false } }).catch((e: unknown) => broke('photos', e))); return k; });
}

/* ---- seeing one ---- */
/** The photos ?1 may see: their own, and those of everyone in a space with them. */
const seen = (a: Actor) => `FROM photos WHERE key IS NOT NULL AND account IN (SELECT ?1 UNION SELECT m.account FROM members me JOIN members m ON m.space = me.space WHERE me.account = ?1${within(a, 'me.space')})`;
export const photoViews: Pick<Handlers<'core', Env>, 'photo.list' | 'photo.some' | 'photo.put' | 'photo.remove' | 'photo.get'> = {
  async 'photo.list'(c) { return { photos: (await c.env.DB.prepare(`SELECT account, v ${seen(c.actor)} ORDER BY account`).bind(c.actor.account).all<{ account: string; v: string }>()).results }; },
  // (which of them someone may see through Chat is Chat's to say: the front door asks it first)
  async 'photo.some'(c) { return { photos: (await c.env.DB.prepare('SELECT account, v FROM photos WHERE key IS NOT NULL AND account IN (SELECT value FROM json_each(?1)) ORDER BY account').bind(JSON.stringify(c.body.accounts)).all<{ account: string; v: string }>()).results }; },
  async 'photo.put'(c) { return { v: (await chosen(c, await read(c.raw, c.headers['content-length'])))!.v }; },
  async 'photo.remove'(c) { await chosen(c, null); return { ok: true }; },
  async 'photo.get'(c) {
    // (its bytes go as soon as there's a new one: if that was just now, the new one is what they're after)
    for (let had = ''; ;) {
      const p = await c.env.DB.prepare(`SELECT key, v ${seen(c.actor)} AND account = ?2`).bind(c.actor.account, c.params.account).first<{ key: string; v: string }>(); if (!p || p.key === had) throw new Refused('not_found', 'There’s no photo of them here.');
      // (a new one has a new address. Asked for by any other, it's looked at again each time)
      const etag = `"${p.v}"`, h = new Headers({ 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': c.query.v === p.v ? 'private, max-age=86400' : 'private, no-cache', etag });
      if (c.headers['if-none-match']?.includes(etag)) return new Response(null, { status: 304, headers: h });
      const o = await c.env.FILES.get(p.key); if (o) { h.set('content-length', String(o.size)); return new Response(o.body, { headers: h }); } had = p.key;
    }
  },
};
