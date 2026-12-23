// Saying something, changing it, taking it back, and deleting it for oneself.
//
// A device makes the id, so anything may be sent twice: the same words under the same id are answered as they were the first
// time, however long ago that was and whoever's come or gone since. Every write says in its own batch what it relied on, and
// only when that batch says no is it worked out which of those it was.
import { Refused, type Said } from '@inflite/contract';
import { broke, DAY, type C, type Views } from './env.ts';
import { drop, spread } from './feed.ts';
import { CAN_SAY, canSay, cannotSay, letGo, swept, whyFiles, withFiles } from './files.ts';
import { counted, filled, fits, hadChat, hashSaid, heard, here, homeOf, inChat, MARK_SIZE, must, noBlock, notHere, put, saidFor, saidTo, sees, sizeOf, sure, unsaid, whyFull, type SaidRow } from './store.ts';
import { settle, tellSaid, toTell } from './tell.ts';

type Statement = D1PreparedStatement;
/** Settling some times has longer: it's when they all suit that's being waited for. */
const SETTLE = 60 * DAY;

/* ---- sealed for the right people: what anything said, changed, marked or left to go later shares ---- */
interface Sealed { list?: number; wraps: Record<string, string> }
/** In a batch: it's sealed for exactly who's in the chat now, by the group's own list as it is now. A group's first list may be 0, as one from the older
 *  InFlite's is, so none said isn't that one. */
export const sealedFor = (db: D1Database, chat: string, a: Sealed): Statement => must(db, `SELECT 1 FROM chats c WHERE c.id = ?1 AND (c.list = ?2 OR c.kind = 'pair' AND ?2 IS NULL) AND (SELECT count(*) FROM json_each(?3)) = (SELECT count(*) FROM members m WHERE m.chat = ?1 AND m.left IS NULL)
  AND NOT EXISTS (SELECT 1 FROM members m WHERE m.chat = ?1 AND m.left IS NULL AND m.account NOT IN (SELECT value FROM json_each(?3)))`, chat, a.list ?? null, JSON.stringify(Object.keys(a.wraps)));
/** After a batch that said no: throws if chats have gone back, they aren't in it, can't chat there now, or it was sealed for others. */
export async function whySealed(db: D1Database, me: string, chat: string, a: Sealed): Promise<void> {
  if ((await homeOf(db)).home !== 'here') throw notHere(); const { chat: c } = await inChat(db, me, chat); if (!await canSay(db, me, chat)) throw cannotSay();
  if (c.kind === 'group' && a.list === undefined) throw new Refused('bad_request', 'In a group, say which of its lists it’s sealed for.', { field: 'list' });
  if (!await sure(db, [sealedFor(db, chat, a)])) throw new Refused('changed_elsewhere', 'Someone’s joined or left since. Send it again.', { current: c.list });
}
/** Whoever has it now. */
export const sentTo = async (db: D1Database, msg: string) => (await db.prepare('SELECT account FROM wraps WHERE msg = ?1').bind(msg).all<{ account: string }>()).results.map((r) => r.account);
const rowOf = (db: D1Database, id: string) => db.prepare('SELECT * FROM said WHERE id = ?1').bind(id).first<SaidRow>();
const shown = async (db: D1Database, me: string, id: string): Promise<{ said: Said }> => { const [said] = await saidFor(db, me, 's.id = ?2', [id]); if (!said) throw new Refused('not_found'); return { said }; };
/** It was theirs to see and isn't now: ninety days on, that's forgotten. */
const wentFrom = async (db: D1Database, me: string, chat: string, msg: string) => !!await db.prepare("SELECT 1 FROM feed WHERE account = ?1 AND kind = 'out' AND id = 'said ' || ?2 AND chat = ?3").bind(me, msg, chat).first();
const busy = () => new Refused('busy', undefined, { retry: 2 });

/* ---- said ---- */
async function say(c: C<'chat.say'>): Promise<{ said: Said }> {
  const { env, actor: { account: me }, params: { id: chat, msg }, body: b } = c, db = env.DB, now = +c.now, { chat: at } = await hadChat(db, me, chat), hash = await hashSaid(b.body), size = sizeOf(b.body, b.wraps), going = { chat, msg, by: me, files: b.files };
  const other = () => new Refused('already_done', 'Something else was said under that id.');
  for (let tries = 0; tries < 3; tries++) {
    // (deleted for them since, or for everyone, or faded: a device that never heard its words had got here doesn't bring them back)
    if (await wentFrom(db, me, chat, msg)) throw new Refused('already_done', 'You said that, and it’s been deleted since.');
    const had = await rowOf(db, msg); if (had) { if (had.by !== me || had.chat !== chat || had.hash !== hash || had.note) throw other(); return shown(db, me, msg); }
    // (one that was to go later may be said now instead, under the id it has)
    const later = await db.prepare('SELECT "by", chat FROM later WHERE id = ?1').bind(msg).first<{ by: string; chat: string }>(); if (later && (later.by !== me || later.chat !== chat)) throw other();
    if (await sure(db, [here(db), must(db, CAN_SAY, chat, me), sealedFor(db, chat, b), must(db, 'SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM said WHERE id = ?1) AND (SELECT count(*) FROM later WHERE id = ?1) = ?2', msg, later ? 1 : 0),
      ...counted(db, me, 'said', 1, now), ...counted(db, me, 'words', size, now), fits(env, me, { words: size }), ...withFiles(db, going),
      ...put(db, { id: msg, chat, by: me, now, key: b.key, body: b.body, hash, wraps: b.wraps, ...(at.kind === 'group' ? await forWhom(db, me, chat, b) : {}) }), ...toTell(db, { chat, msg, by: me }, now),
      ...(later ? [...drop(db, 'later', msg, chat, { accounts: [me] }, now), db.prepare('DELETE FROM later WHERE id = ?1').bind(msg)] : [])])) {
      heard(c, await sentTo(db, msg)); for (const n of await tellSaid(env, chat, now).catch((e) => (broke('tell', e), []))) c.tell(n); return shown(db, me, msg);
    }
    if (await rowOf(db, msg)) continue;
    await whySealed(db, me, chat, b); await whyFull(env, me, { room: { words: size }, counts: { said: 1, words: size } }, now); await whyFiles(db, going);
  }
  throw busy();
}
/** Whom it's meant for, of those it's sent to: whoever's named in it, and whoever said what it answers. `answered` is them when they aren't named as well. */
async function forWhom(db: D1Database, me: string, chat: string, b: { named?: string[]; answers?: string; wraps: Record<string, string> }): Promise<{ named: string[]; answered?: string }> {
  const whose = b.answers && await db.prepare(`SELECT s."by" FROM said s WHERE s.id = ?2 AND s.chat = ?3 AND s.note IS NULL AND ${sees('?1')}`).bind(me, b.answers, chat).first<string>('by');
  const named = [...new Set([...b.named ?? [], ...(whose ? [whose] : [])])].filter((a) => a !== me && Object.hasOwn(b.wraps, a)); return { named, ...(whose && named.includes(whose) && !b.named?.includes(whose) ? { answered: whose } : {}) };
}

/* ---- changed ---- */
/** One of their own, that they can still see. */
async function own(db: D1Database, me: string, chat: string, msg: string): Promise<SaidRow> {
  const s = await saidTo(db, me, chat, msg); if (s.by !== me) throw new Refused('not_allowed', 'Only whoever said it can change it.');
  if (s.note) throw new Refused('cannot', 'That can’t be changed.'); if (s.form === 1) throw new Refused('cannot', 'That was sent from the older InFlite, so it can’t be changed here.'); return s;
}
async function edit(c: C<'chat.edit'>): Promise<{ said: Said }> {
  const { env, actor: { account: me }, params: { id: chat, msg }, body: b } = c, db = env.DB, now = +c.now, size = sizeOf(b.body, b.wraps);
  for (let tries = 0; tries < 3; tries++) {
    const s = await own(db, me, chat, msg); if (s.back !== null) throw new Refused('cannot', 'You’ve taken that back, so it can’t be changed.');
    if (s.n === b.n && s.body === b.body && s.key === b.key) return shown(db, me, msg);
    if (b.n !== s.n + 1) throw new Refused('changed_elsewhere', undefined, { current: s.n });
    if (s.at < now - (b.settle ? SETTLE : DAY)) throw new Refused('cannot', b.settle ? 'It’s been more than sixty days, so it can’t be changed now.' : 'It’s been more than a day, so it can’t be changed now.');
    await inChat(db, me, chat); const more = size - s.size;
    // (it goes to whoever has it. Someone who's left since, or who's blocked, or been blocked, can't be given the new words, so they don't keep the old ones as if they stood)
    const { results } = await db.prepare(`SELECT w.account, ${noBlock('w.account', '?2')} AS ok FROM wraps w WHERE w.msg = ?1`).bind(msg, me).all<{ account: string; ok: number }>(), without = results.filter((w) => !w.ok || !Object.hasOwn(b.wraps, w.account)).map((w) => w.account);
    if (await sure(db, [here(db), must(db, CAN_SAY, chat, me), sealedFor(db, chat, b), must(db, 'SELECT 1 FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 WHERE s.id = ?1 AND s.n = ?3 AND s.back IS NULL', msg, me, s.n),
      ...counted(db, me, 'words', size, now), more > 0 ? fits(env, me, { words: more }) : null, filled(db, me, { words: more }),
      ...(without.length ? [...drop(db, 'said', msg, chat, { accounts: without }, now), db.prepare('DELETE FROM wraps WHERE msg = ?1 AND account IN (SELECT value FROM json_each(?2))').bind(msg, JSON.stringify(without)), settle(db, chat, null)] : []),
      db.prepare('UPDATE wraps SET box = (SELECT value FROM json_each(?2) WHERE key = wraps.account) WHERE msg = ?1').bind(msg, JSON.stringify(b.wraps)),
      db.prepare('UPDATE said SET body = ?2, "key" = ?3, n = ?4, size = ?5, edited = ?6 WHERE id = ?1').bind(msg, b.body, b.key, b.n, size, now), unsaid(db, me), ...spread(db, 'said', msg, chat, { msg })])) { heard(c, [...await sentTo(db, msg), ...without]); return shown(db, me, msg); }
    await whySealed(db, me, chat, b); await whyFull(env, me, { room: { words: Math.max(0, more) }, counts: { words: size } }, now);
  }
  throw busy();
}

/* ---- gone ---- */
/** Every mark on something goes, in a batch with what it was on. A device that hears it was taken back lets go of its marks by itself. */
export const unmarked = (db: D1Database, msg: string): D1PreparedStatement[] => [
  db.prepare(`UPDATE room SET words = max(0, words - (SELECT ${MARK_SIZE} FROM marks WHERE msg = ?1 AND "by" = room.account)) WHERE account IN (SELECT "by" FROM marks WHERE msg = ?1)`).bind(msg),
  db.prepare(`DELETE FROM feed WHERE kind = 'mark' AND id IN (SELECT msg || ' ' || "by" FROM marks WHERE msg = ?1)`).bind(msg), db.prepare('DELETE FROM marks WHERE msg = ?1').bind(msg),
];
/** Taken back: the words, the files, the marks and every key go, for everyone. That there was something stays, and that it was taken back. */
async function back(c: C<'chat.back'>): Promise<{ ok: true }> {
  const { env, actor: { account: me }, params: { id: chat, msg } } = c, db = env.DB, now = +c.now;
  for (let tries = 0; tries < 3; tries++) {
    const s = await own(db, me, chat, msg); if (s.back !== null) return { ok: true };
    if (s.at < now - DAY) throw new Refused('cannot', 'It’s been more than a day, so it can’t be taken back now.');
    if (await sure(db, [here(db), must(db, 'SELECT 1 FROM said WHERE id = ?1 AND n = ?2 AND back IS NULL', msg, s.n), ...letGo(db, [msg]), ...unmarked(db, msg), db.prepare("UPDATE wraps SET box = '' WHERE msg = ?1").bind(msg),
      db.prepare('UPDATE said SET back = ?2, body = NULL, "key" = NULL, named = NULL, answered = NULL, edited = NULL, size = 0 WHERE id = ?1').bind(msg, now), filled(db, me, { words: -s.size }), unsaid(db, me), settle(db, chat, null), ...spread(db, 'said', msg, chat, { msg })])) { heard(c, await sentTo(db, msg)); c.later(swept(env, now)); return { ok: true }; }
    if ((await homeOf(db)).home !== 'here') throw notHere();
  }
  throw busy();
}
/** Deleted for whoever asks and nobody else. Once nobody has it, it's gone. */
async function hide(c: C<'chat.hide'>): Promise<{ ok: true }> {
  const { env, actor: { account: me }, params: { id: chat, msg } } = c, db = env.DB, now = +c.now, { chat: { kind } } = await hadChat(db, me, chat);
  for (let tries = 0; tries < 3; tries++) {
    if (await wentFrom(db, me, chat, msg)) return { ok: true };
    const s = await saidTo(db, me, chat, msg); if (s.note) throw new Refused('cannot', 'That can’t be deleted: it’s how everyone here knows who’s in the chat.');
    const has = await sentTo(db, msg), last = has.length === 1;
    if (await sure(db, [here(db), must(db, 'SELECT 1 FROM wraps w WHERE w.msg = ?1 AND w.account = ?2 AND EXISTS (SELECT 1 FROM wraps o WHERE o.msg = ?1 AND o.account <> ?2) = ?3', msg, me, last ? 0 : 1), ...drop(db, 'said', msg, chat, { accounts: [me] }, now),
      db.prepare('DELETE FROM wraps WHERE msg = ?1 AND account = ?2').bind(msg, me), unsaid(db, me), settle(db, chat, me),
      // (its writer sees when the last of the others read it, and one fewer of them may change that. With only one other it'd say that they'd deleted it)
      ...(kind === 'group' && s.fade && s.by !== me && has.includes(s.by) ? spread(db, 'said', msg, chat, { accounts: [s.by] }) : []),
      ...(last ? [...letGo(db, [msg]), ...unmarked(db, msg), filled(db, s.by, { words: -s.size }), db.prepare('DELETE FROM said WHERE id = ?1').bind(msg)] : [])])) { heard(c, [me]); if (last) c.later(swept(env, now)); return { ok: true }; }
    if ((await homeOf(db)).home !== 'here') throw notHere();
  }
  throw busy();
}

export const saidViews: Views<'chat.say' | 'chat.edit' | 'chat.back' | 'chat.hide'> = { 'chat.say': say, 'chat.edit': edit, 'chat.back': back, 'chat.hide': hide };
