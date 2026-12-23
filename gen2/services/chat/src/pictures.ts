// A group's picture, for whoever's in it. Unlike what's said it isn't locked, as its name isn't, so nothing that a camera wrote
// inside it is kept: not where it was taken, nor when.
import { Refused } from '@inflite/contract';
import { b64u } from '@inflite/server';
import { broke, keyOf, type Env, type Views } from './env.ts';
import { spread } from './feed.ts';
import { read } from './files.ts';
import { heard, inChat, membersOf, must, sure } from './store.ts';

/** The most bytes one may be, and the most across or down: a small file can still be enormous to draw. */
const MOST = 400 * 1024, SIDE = 2048;
const whole = () => new Refused('bad_request', 'That picture didn’t arrive whole. Try again, or choose another.');
/** A JPEG with only what draws it: it's made of parts that each say what they are and how long, and nothing after its end is part of it. */
export function plain(b: Uint8Array): Uint8Array<ArrayBuffer> {
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Refused('bad_request', 'That picture isn’t a JPEG. Save it as one, or choose another.');
  const out = new Uint8Array(b.length), two = (at: number) => b[at]! << 8 | b[at + 1]!; let n = 0, i = 2, wide = 0, high = 0, drawn = false; const add = (from: number, to: number) => { out.set(b.subarray(from, to), n); n += to - from; }; add(0, 2);
  for (;;) {
    if (b[i] !== 0xff) throw whole(); if (b[i + 1] === 0xff) { i++; continue; } const mark = b[i + 1]!; if (mark === 0xd9 && drawn) { add(i, i + 2); break; }
    let to = i + 2 + two(i + 2); if (!(mark >= 0xc0) || (mark >= 0xd0 && mark <= 0xd9) || !(to >= i + 4 && to < b.length)) throw whole();
    if (mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) { high = two(i + 5); wide = two(i + 7); }
    // (the picture itself, up to the next part)
    if (mark === 0xda) { if (!wide || !high) throw whole(); drawn = true; while (to < b.length && (b[to] !== 0xff || b[to + 1] === 0 || (b[to + 1]! >= 0xd0 && b[to + 1]! <= 0xd7))) to++; }
    // (what's said about it is left behind: all but that it's a JPEG, and how its colours are kept, when they say no more than that)
    if (mark < 0xe0 || (mark === 0xe0 && to - i <= 18) || (mark === 0xee && to - i <= 16)) add(i, to); i = to;
  }
  if (Math.max(wide, high) > SIDE) throw new Refused('too_big', `That picture is ${wide.toLocaleString('en-GB')} by ${high.toLocaleString('en-GB')} pixels. Make it 2,048 or less each way.`); return out.slice(0, n);
}
/** Pictures of groups that nobody's in any more. */
export async function unseen(env: Env): Promise<void> {
  const { results } = await env.DB.prepare('SELECT id, picture FROM chats c WHERE picture IS NOT NULL AND NOT EXISTS (SELECT 1 FROM members m WHERE m.chat = c.id AND m.left IS NULL) LIMIT 100').all<{ id: string; picture: string }>(); if (!results.length) return;
  await env.FILES.delete(results.map((c) => keyOf.picture(c.id, c.picture))); await env.DB.prepare('UPDATE chats SET picture = NULL WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(results.map((c) => c.id))).run();
}

export const pictureViews: Views<'chat.picture' | 'chat.picture.get'> = {
  async 'chat.picture'(c) {
    const { env, actor: { account: me }, params: { id } } = c, db = env.DB, tooBig = () => new Refused('too_big', 'That picture is over 400 KB. Make it smaller, or choose another.'); let { chat } = await inChat(db, me, id);
    if (chat.kind !== 'group') throw new Refused('cannot', 'Only a group has a picture of its own.');
    const b = await read(c.raw, c.headers['content-length'], MOST); if (!b) throw tooBig(); const jpeg = plain(b), hash = b64u(await crypto.subtle.digest('SHA-256', jpeg)), key = keyOf.picture(id, hash); if (chat.picture === hash) return { picture: hash };
    await env.FILES.put(key, jpeg);
    for (let tries = 0; ; tries++) {
      if (await sure(db, [must(db, 'SELECT 1 FROM chats c JOIN members m ON m.chat = c.id AND m.account = ?2 AND m.left IS NULL WHERE c.id = ?1 AND c.picture IS ?3', id, me, chat.picture), db.prepare('UPDATE chats SET picture = ?2 WHERE id = ?1').bind(id, hash), ...spread(db, 'chat', id, id, { chat: id })])) break;
      // (someone else changed it at the same moment: this is after theirs)
      try { ({ chat } = await inChat(db, me, id)); if (tries > 3) throw new Refused('busy'); } catch (e) { if (chat.picture !== hash) await env.FILES.delete(key); throw e; }
    }
    // (only tidying: it's theirs by now)
    try { if (chat.picture && chat.picture !== hash) await env.FILES.delete(keyOf.picture(id, chat.picture)); if ((await inChat(db, me, id)).chat.picture === hash && !await env.FILES.head(key)) await env.FILES.put(key, jpeg); } catch (e) { broke('picture', e); }
    heard(c, await membersOf(db, id)); return { picture: hash };
  },
  async 'chat.picture.get'(c) {
    const { chat } = await inChat(c.env.DB, c.actor.account, c.params.id), gone = () => new Refused('not_found', 'That picture isn’t here any more.'), etag = `"${c.params.hash}"`; if (chat.picture !== c.params.hash) throw gone();
    // (another picture has another address)
    const headers: Record<string, string> = { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=31536000, immutable', 'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin', etag };
    if (c.headers['if-none-match']?.includes(etag)) return new Response(null, { status: 304, headers }); const o = await c.env.FILES.get(keyOf.picture(chat.id, chat.picture)); if (!o) throw gone(); return new Response(o.body, { headers: { ...headers, 'content-length': String(o.size) } });
  },
};
