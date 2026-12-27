// Files, sealed on the device before they're sent up, and those to be seen once. The service never knows what one is: only
// whose, in which chat, how big, and who's opened one that's to be seen once.
//
// Bytes and rows can't be changed together, so each goes the way that leaves nothing behind. Going up, the row is first, its hash
// marked as on its way until the bytes are there. Going, the row is let go of in the batch that takes the words (`letGo`), and
// `swept` takes the bytes, then the row: straight after, or by the clock if that didn't finish.
import { Refused } from '@inflite/contract';
import { b64u } from '@inflite/server';
import { DAY, HOUR, MB, MIN, keyOf, type C, type Env, type Views } from './env.ts';
import { spread } from './feed.ts';
import { counted, filled, fits, heard, inChat, must, noBlock, saidTo, sure, whyFull, type FileRow } from './store.ts';

type Statement = D1PreparedStatement;
/** 25 MB, and what sealing one puts round it: its length, a lock, and enough nothing to hide how long it was. */
const MOST = 25 * MB + 16 * 1024 + 64;
/** Opened again within this, one to be seen once is still being looked at. */
const GRACE = 5 * MIN, ONCE = 14 * DAY;
/** On its way up still: before the hash until the bytes are kept. If they aren't by now, whoever sent them has stopped. */
const COMING = '~', STOPPED = 5 * MIN;
const tooBig = () => new Refused('too_big', 'A file sent in a chat can be up to 25 MB.'), gone = () => new Refused('not_found', 'That isn’t here any more.');
/** Bytes that mean nothing to anyone but whoever has the key: never shown by a browser as they are. */
const SEALED = { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin' };

/** What was sent, up to this much of it. Null: there's more. */
export async function read(raw: ReadableStream<Uint8Array> | null, said: string | undefined, most: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const long = Number(said); if (long > most) return null; if (!raw) return new Uint8Array();
  // (as big as it says it is, so that a file of 25 MB isn't held twice over)
  let all = new Uint8Array(Number.isInteger(long) && long > 0 ? long : 64 * 1024), n = 0; const from = raw.getReader();
  for (;;) {
    const got = await from.read().catch(() => { throw new Refused('bad_request', 'That didn’t arrive whole. Send it again.'); }); if (got.done) return all.subarray(0, n);
    if (n + got.value.length > most) { from.cancel().catch(() => {}); return null; }
    if (n + got.value.length > all.length) { const more = new Uint8Array(Math.min(most, Math.max(all.length * 2, n + got.value.length))); more.set(all.subarray(0, n)); all = more; }
    all.set(got.value, n); n += got.value.length;
  }
}

/** Whether they can say something there now: in it, it hasn't ended, and with two people neither's blocked the other. For `must`, or to ask. */
export const CAN_SAY = `SELECT 1 FROM chats c JOIN members m ON m.chat = c.id AND m.account = ?2 AND m.left IS NULL WHERE c.id = ?1 AND c.ended IS NULL
  AND (c.kind = 'group' OR NOT EXISTS (SELECT 1 FROM members o WHERE o.chat = c.id AND o.account <> ?2 AND NOT ${noBlock('o.account', '?2')}))`;
export const canSay = async (db: D1Database, me: string, chat: string) => !!await db.prepare(CAN_SAY).bind(chat, me).first();
export const cannotSay = () => new Refused('not_found', 'You can’t chat with them now.');

/* ---- going with what's said ---- */
/** Whole, theirs, in this chat, and not in anything said yet. ?1 the files, ?2 the chat, ?3 whose. */
const LOOSE = `id IN (SELECT value FROM json_each(?1)) AND chat = ?2 AND "by" = ?3 AND msg IS NULL AND "at" > 0 AND gone IS NULL AND substr(hash, 1, 1) <> '${COMING}'`;
interface Going { chat: string; by: string; files: string[] }
/** In a batch: every one of these can go with something they say here. */
export const ready = (db: D1Database, a: Going): Statement[] => a.files.length ? [must(db, `SELECT 1 WHERE (SELECT count(*) FROM files WHERE ${LOOSE}) = ?4`, JSON.stringify(a.files), a.chat, a.by, new Set(a.files).size)] : [];
/** Those of these that can go with this message do. */
export const attached = (db: D1Database, a: Going & { msg: string }): Statement => db.prepare(`UPDATE files SET msg = ?4 WHERE ${LOOSE}`).bind(JSON.stringify(a.files), a.chat, a.by, a.msg);
/** Every one of these goes with this message: in the batch that says it. */
export const withFiles = (db: D1Database, a: Going & { msg: string }): Statement[] => a.files.length ? [...ready(db, a), attached(db, a)] : [];
/** After a batch that said no: whether it was their files. */
export async function whyFiles(db: D1Database, a: Going): Promise<void> {
  if (!await sure(db, ready(db, a))) throw new Refused('cannot', 'One of those files isn’t here any more. Add it again.', { field: 'files' });
}

/* ---- going ---- */
/** The files of these messages go, in the batch that takes the messages' words: they're nobody's room and nobody's to open from
 *  that moment. Then `swept`, for the bytes. */
export function letGo(db: D1Database, msgs: string[]): Statement[] {
  const those = JSON.stringify(msgs), of = 'msg IN (SELECT value FROM json_each(?1))';
  return msgs.length ? [
    db.prepare(`UPDATE room SET files = max(0, files - (SELECT coalesce(sum(size), 0) FROM files f WHERE f.${of} AND f."by" = room.account AND f.gone IS NULL)) WHERE account IN (SELECT "by" FROM files WHERE ${of})`).bind(those),
    db.prepare(`DELETE FROM opened WHERE file IN (SELECT id FROM files WHERE ${of})`).bind(those),
    db.prepare(`UPDATE files SET msg = NULL, "at" = 0, size = 0 WHERE ${of}`).bind(those),
  ] : [];
}
/** Files that were to go with something that isn't going now: an hour, in case it's being said instead, and then they've had their time. */
export const spare = (db: D1Database, files: string[], now: number): Statement[] => files.length
  ? [db.prepare(`UPDATE files SET "at" = max("at", ?2) WHERE id IN (SELECT value FROM json_each(?1)) AND msg IS NULL AND "at" > 0`).bind(JSON.stringify(files), now - DAY + HOUR)] : [];
/** Takes the bytes of what's been let go of, and of what was sent up a day ago and never said. */
export async function swept(env: Env, now: number, most = 500): Promise<void> {
  const db = env.DB;
  // (claimed first, so that nothing can be said with one whose bytes are about to go. What's waiting to go later isn't left over)
  await db.prepare(`UPDATE files SET "at" = 0 WHERE id IN (SELECT id FROM files WHERE msg IS NULL AND "at" > 0 AND "at" < ?1 AND id NOT IN (SELECT j.value FROM later l JOIN json_each(l.files) j) LIMIT ?2)`).bind(now - DAY, most).run();
  const { results } = await db.prepare('SELECT id, chat, "by", size FROM files WHERE msg IS NULL AND "at" = 0 LIMIT ?1').bind(most).all<Pick<FileRow, 'id' | 'chat' | 'by' | 'size'>>(); if (!results.length) return;
  await env.FILES.delete(results.map((f) => keyOf.file(f.chat, f.id)));
  const those = JSON.stringify(results.map((f) => f.id)), of = 'msg IS NULL AND "at" = 0 AND id IN (SELECT value FROM json_each(?1))';
  await db.batch([
    db.prepare(`UPDATE room SET files = max(0, files - (SELECT coalesce(sum(size), 0) FROM files f WHERE f."by" = room.account AND f.${of})) WHERE account IN (SELECT "by" FROM files WHERE ${of})`).bind(those),
    db.prepare(`DELETE FROM files WHERE ${of}`).bind(those),
  ]);
}
/** Those to be seen once that everyone's seen, or that nobody has for a fortnight: the bytes go, and the message says so. */
export async function onceDone(env: Env, now: number): Promise<string[]> {
  const db = env.DB, told = new Set<string>();
  const { results } = await db.prepare(`SELECT f.id, f.chat, f."by", f.msg, f.size FROM files f JOIN said s ON s.id = f.msg WHERE f.once = 1 AND f.gone IS NULL AND (s."at" < ?1
    OR EXISTS (SELECT 1 FROM wraps w WHERE w.msg = f.msg AND w.account <> f."by") AND NOT EXISTS (SELECT 1 FROM wraps w WHERE w.msg = f.msg AND w.account <> f."by" AND NOT EXISTS (SELECT 1 FROM opened o WHERE o.file = f.id AND o.account = w.account AND o."at" < ?2))) LIMIT 100`).bind(now - ONCE, now - GRACE).all<{ id: string; chat: string; by: string; msg: string; size: number }>();
  if (!results.length) return []; await env.FILES.delete(results.map((f) => keyOf.file(f.chat, f.id)));
  for (const f of results) if (await sure(db, [must(db, 'SELECT 1 FROM files WHERE id = ?1 AND gone IS NULL AND msg = ?2', f.id, f.msg), db.prepare('UPDATE files SET gone = ?2 WHERE id = ?1').bind(f.id, now), filled(db, f.by, { files: -f.size }), ...spread(db, 'said', f.msg, f.chat, { msg: f.msg })]))
    for (const r of (await db.prepare('SELECT account FROM wraps WHERE msg = ?1').bind(f.msg).all<{ account: string }>()).results) told.add(r.account);
  return [...told];
}

/* ---- the routes ---- */
const rowOf = (db: D1Database, id: string) => db.prepare('SELECT * FROM files WHERE id = ?1').bind(id).first<FileRow>();
/** One that's here, for someone who may have it: whoever was sent the message it came with, or, before it's said, whoever sent it up. */
async function mayHave(db: D1Database, me: string, chat: string, id: string): Promise<FileRow> {
  const f = await rowOf(db, id); if (!f || f.chat !== chat || !f.at || f.hash.startsWith(COMING)) throw gone();
  if (f.msg) await saidTo(db, me, chat, f.msg); else if (f.by !== me) throw gone(); return f;
}
async function bytes(env: Env, f: FileRow, headers: Record<string, string>): Promise<Response> {
  const o = f.gone === null ? await env.FILES.get(keyOf.file(f.chat, f.id)) : null; if (!o) throw gone();
  return new Response(o.body, { headers: { ...SEALED, ...headers, 'content-length': String(o.size) } });
}
/** One going up. Its id is the device's, so sending it again is the same file, whether or not the first got here. */
async function put(c: C<'chat.file.put'>): Promise<{ id: string; size: number }> {
  const { env, actor: { account: me }, params: { id: chat, file: id } } = c, db = env.DB, now = +c.now, once = c.query.once ? 1 : 0, long = Number(c.headers['content-length'] ?? 0), other = () => new Refused('already_done', 'Something else was sent up under that id.');
  await inChat(db, me, chat); if (!await canSay(db, me, chat)) throw cannotSay();
  // (said before it's all come up, when it says how big it is and there's no room for it)
  if (long > MOST) throw tooBig(); if (long && !await rowOf(db, id)) await whyFull(env, me, { room: { files: long }, counts: { filed: 1, files: long } }, now);
  const b = await read(c.raw, c.headers['content-length'], MOST); if (!b) throw tooBig(); if (!b.length) throw new Refused('bad_request', 'That file’s empty.');
  const hash = b64u(await crypto.subtle.digest('SHA-256', b)), size = b.length;
  for (let tries = 0; ; tries++) {
    const had = await rowOf(db, id); if (had && (had.by !== me || had.chat !== chat || !had.at)) throw other();
    if (had?.hash === hash && had.once === once) return { id, size }; if (had && !had.hash.startsWith(COMING)) throw other();
    if (had?.hash === COMING + hash && had.once === once) break;
    if ((had && had.at > now - STOPPED) || tries > 2) throw new Refused('busy', 'That file’s still being sent up.', { retry: 5 });
    if (await sure(db, [
      must(db, CAN_SAY, chat, me),
      must(db, `SELECT 1 WHERE (SELECT hash FROM files WHERE id = ?1) IS ?2`, id, had?.hash ?? null), had ? filled(db, me, { files: -had.size }) : null, had ? db.prepare('DELETE FROM files WHERE id = ?1').bind(id) : null,
      fits(env, me, { files: size }), ...counted(db, me, 'filed', 1, now), ...counted(db, me, 'files', size, now),
      db.prepare('INSERT INTO files (id, chat, "by", size, hash, once, "at") VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(id, chat, me, size, COMING + hash, once, now), filled(db, me, { files: size }),
    ])) break;
    await whyFull(env, me, { room: { files: size }, counts: { filed: 1, files: size } }, now); if (!await canSay(db, me, chat)) throw cannotSay();
  }
  await env.FILES.put(keyOf.file(chat, id), b);
  // (its place may have gone while they were being kept: whoever sent it has deleted their account, or something else has it. Then nothing's left that no row says is there)
  if (!(await db.prepare('UPDATE files SET hash = ?2, "at" = ?4 WHERE id = ?1 AND hash = ?3').bind(id, hash, COMING + hash, now).run()).meta.changes) { const is = await rowOf(db, id); if (!is) await env.FILES.delete(keyOf.file(chat, id)); if (is?.hash !== hash) throw is ? other() : gone(); }
  return { id, size };
}
async function open(c: C<'chat.file.once'>): Promise<Response> {
  const { env, actor: { account: me }, params: { id: chat, file: id } } = c, db = env.DB, now = +c.now, f = await mayHave(db, me, chat, id);
  if (!f.once) throw new Refused('cannot', 'That isn’t one to be seen once.'); if (f.by === me || !f.msg) throw new Refused('cannot', 'Only whoever you sent it to can open it.');
  // (written before anything's sent, so that however it goes wrong it's never seen twice. Two of their devices at once are one opening)
  const first = f.gone === null && await sure(db, [must(db, 'SELECT 1 FROM files f WHERE f.id = ?1 AND f.gone IS NULL AND f.msg = ?3 AND NOT EXISTS (SELECT 1 FROM opened WHERE file = ?1 AND account = ?2)', id, me, f.msg), db.prepare('INSERT INTO opened (file, account, "at") VALUES (?1, ?2, ?3)').bind(id, me, now), ...spread(db, 'said', f.msg, chat, { msg: f.msg })]);
  if (first) heard(c, (await db.prepare('SELECT account FROM wraps WHERE msg = ?1').bind(f.msg).all<{ account: string }>()).results.map((r) => r.account));
  else { const at = await db.prepare('SELECT "at" FROM opened WHERE file = ?1 AND account = ?2').bind(id, me).first<number>('at'); if (at === null) throw gone(); if (at < now - GRACE) throw new Refused('cannot', 'You’ve already opened this photo.'); }
  return bytes(env, f, { 'cache-control': 'no-store' });
}

export const fileViews: Views<'chat.file.put' | 'chat.file.get' | 'chat.file.once'> = {
  'chat.file.put': put, 'chat.file.once': open,
  async 'chat.file.get'(c) {
    const f = await mayHave(c.env.DB, c.actor.account, c.params.id, c.params.file); if (f.once) throw new Refused('cannot', 'That can only be opened once, from the chat.');
    // (what's under an id never changes, so a device asks once a year)
    const etag = `"${f.hash}"`, keep = { 'cache-control': 'private, max-age=31536000, immutable', etag }; if (c.headers['if-none-match']?.includes(etag) && f.gone === null) return new Response(null, { status: 304, headers: keep }); return bytes(c.env, f, keep);
  },
};
