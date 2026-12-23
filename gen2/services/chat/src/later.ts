// What's to be said later: locked now, for whoever's in the chat now, and said by the clock. The service can't lock it again, so when
// it can't go as it is (the chat's ended, nobody's left who could open it) it stays, says why, and its writer's told. It's never
// said late without their being asked, and never not said without their hearing of it.
import { Refused, type LaterRow } from '@inflite/contract';
import { iso, ms } from '@inflite/server';
import { DAY, MIN, broke, type C, type Env, type Views } from './env.ts';
import { drop, spread } from './feed.ts';
import { CAN_SAY, attached, canSay, ready, spare, whyFiles } from './files.ts';
import { sealedFor, whySealed } from './said.ts';
import { counted, fits, hadChat, hashSaid, heard, here, homeOf, isOld, laterFor, MOST, must, parsed, put, sizeOf, sure, unsaid, whyFull } from './store.ts';
import { didntGo, toTell } from './tell.ts';

type Statement = D1PreparedStatement; type Stuck = NonNullable<LaterRow['stuck']>;
interface Row { id: string; chat: string; by: string; due: number; key: string; body: string; wraps: string; files: string; named: string | null; hash: string; stuck: Stuck | null; version: number; kind: 'pair' | 'group' }
/** A minute ahead, less what it takes to get here; and a year, leap or not. */
const SOON = 50e3, FAR = 366 * DAY + MIN;
/** Due this long ago while everyone was back in the older InFlite: it isn't going. */
const OVERDUE = 5 * MIN, MANY = 500;
const row = (db: D1Database, id: string) => db.prepare('SELECT l.*, c.kind FROM later l JOIN chats c ON c.id = l.chat WHERE l.id = ?1').bind(id).first<Row>();
/** In a batch: it's just as it was when it was looked at. */
const same = (db: D1Database, l: Row) => must(db, 'SELECT 1 FROM later WHERE id = ?1 AND version = ?2 AND stuck IS ?3', l.id, l.version, l.stuck);
const off = (db: D1Database, l: Row, now: number): Statement[] => [db.prepare('DELETE FROM later WHERE id = ?1').bind(l.id), ...drop(db, 'later', l.id, l.chat, { accounts: [l.by] }, now)];
const said = (db: D1Database, id: string) => db.prepare('SELECT "by" FROM said WHERE id = ?1').bind(id).first<{ by: string }>();

async function set(c: C<'chat.later.put'>): Promise<{ later: LaterRow }> {
  const { env, actor: { account: me }, params: { id: chat, msg: id }, body: b } = c, db = env.DB, now = +c.now, due = ms(b.due), files = [...new Set(b.files)], hash = await hashSaid(b.body), wraps = JSON.stringify(b.wraps), size = sizeOf(b.body, b.wraps), a = { chat, by: me, files };
  for (let tries = 0; tries < 4; tries++) {
    const had = await row(db, id); if (had && (had.by !== me || had.chat !== chat)) throw new Refused('already_done');
    // (it got here, and the answer didn't get back)
    if (had && !had.stuck && had.hash === hash && had.due === due && had.files === JSON.stringify(files)) return { later: (await laterFor(db, me, [id]))[0] ?? await Promise.reject(new Refused('not_found')) };
    if (had && b.version === undefined) throw new Refused('already_done'); if (had && b.version !== had.version) throw new Refused('changed_elsewhere', 'That was changed on another device.', { current: had.version });
    if (!had) { if (await said(db, id)) throw new Refused('already_done', 'That’s already been sent.'); if (b.version !== undefined) throw new Refused('not_found', 'That isn’t waiting to go any more.');
      // (put away on another device: one that never heard it had got here doesn't bring it back)
      if (await db.prepare("SELECT 1 AS x FROM feed WHERE account = ?1 AND kind = 'out' AND id = 'later ' || ?2").bind(me, id).first()) throw new Refused('already_done', 'You deleted that, so it isn’t waiting to go any more.'); }
    if (!(due >= now + SOON && due <= now + FAR)) throw new Refused('bad_request', 'Choose a time from a minute to a year from now.', { field: 'due' });
    const ok = await sure(db, [
      here(db), must(db, CAN_SAY, chat, me), sealedFor(db, chat, b),
      had ? same(db, had) : must(db, 'SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM later WHERE id = ?1) AND NOT EXISTS (SELECT 1 FROM said WHERE id = ?1) AND (SELECT count(*) FROM later WHERE "by" = ?2) < ?3', id, me, MOST.later),
      ...ready(db, a), fits(env, me, { words: size }), ...(had ? [] : counted(db, me, 'said', 1, now)), ...counted(db, me, 'words', size, now),
      db.prepare(`INSERT INTO later (id, chat, "by", due, "key", body, wraps, files, named, hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
        ON CONFLICT (id) DO UPDATE SET due = excluded.due, "key" = excluded."key", body = excluded.body, wraps = excluded.wraps, files = excluded.files, named = excluded.named, hash = excluded.hash, stuck = NULL, version = version + 1`)
        .bind(id, chat, me, due, b.key, b.body, wraps, JSON.stringify(files), b.named?.length ? JSON.stringify(b.named) : null, hash),
      ...(had ? [...spare(db, parsed<string[]>(had.files, []).filter((f) => !files.includes(f)), now), unsaid(db, me)] : []), ...spread(db, 'later', id, chat, { accounts: [me] }),
    ]);
    if (ok) { heard(c, [me]); return { later: { id, chat, due: iso(due), key: b.key, body: b.body, wrap: b.wraps[me]!, files, version: (had?.version ?? 0) + 1 } }; }
    await whySealed(db, me, chat, b); await whyFiles(db, a); await whyFull(env, me, { room: { words: size }, counts: { said: had ? 0 : 1, words: size } }, now);
    if (!had && (await db.prepare('SELECT count(*) AS n FROM later WHERE "by" = ?1').bind(me).first<number>('n'))! >= MOST.later) throw new Refused('cannot', `${MOST.later} messages are waiting to go. Delete one first.`);
  }
  throw new Refused('busy');
}

export const laterViews: Views<'chat.later.put' | 'chat.later.drop'> = {
  'chat.later.put': set,
  async 'chat.later.drop'(c) {
    const db = c.env.DB, me = c.actor.account, now = +c.now; await hadChat(db, me, c.params.id);
    for (let tries = 0; tries < 4; tries++) {
      const l = await row(db, c.params.msg);
      if (!l || l.by !== me || l.chat !== c.params.id) { if (!l && (await said(db, c.params.msg))?.by === me) throw new Refused('cannot', 'That’s already been sent.'); return { ok: true }; }
      if (await sure(db, [same(db, l), ...off(db, l, now), ...spare(db, parsed<string[]>(l.files, []), now), unsaid(db, me)])) { heard(c, [me]); return { ok: true }; }
    }
    throw new Refused('busy');
  },
};

/* ---- the clock's half ---- */
const changed = (accounts: string[]) => [...new Set(accounts)].filter((a) => !isOld(a)).map((space) => ({ space, kind: 'chat' as const }));
/** It isn't going as it is. Whoever wrote it is told, or it's tried again: never neither. */
async function stop(env: Env, l: Row, why: Stuck): Promise<void> {
  const db = env.DB; if (!await sure(db, [here(db), same(db, l), db.prepare('UPDATE later SET stuck = ?2 WHERE id = ?1').bind(l.id, why), ...spread(db, 'later', l.id, l.chat, { accounts: [l.by] })])) return;
  try { await env.JOBS.send({ do: 'found', account: l.by, items: [], touched: changed([l.by]), tell: [didntGo(l.by, { id: l.chat, kind: l.kind })] }); }
  catch (e) { await db.prepare('UPDATE later SET stuck = NULL WHERE id = ?1 AND version = ?2 AND stuck = ?3').bind(l.id, l.version, why).run(); throw e; }
}
async function say(env: Env, l: Row, now: number): Promise<void> {
  const db = env.DB, wraps = parsed<Record<string, string>>(l.wraps, {});
  for (let tries = 0; tries < 3; tries++) {
    // (said already: their device sent it at once instead, and stopped before it could say so)
    if (await said(db, l.id)) { if (await sure(db, [same(db, l), ...off(db, l, now)])) await env.JOBS.send({ do: 'found', account: l.by, items: [], touched: changed([l.by]) }); return; }
    if (!await canSay(db, l.by, l.chat)) return stop(env, l, 'ended');
    const { results } = await db.prepare('SELECT account FROM members WHERE chat = ?1 AND left IS NULL AND account IN (SELECT key FROM json_each(?2))').bind(l.chat, l.wraps).all<{ account: string }>(), to = results.map((r) => r.account);
    if (!to.some((a) => a !== l.by)) return stop(env, l, 'people');
    // (it's either waiting or said, whatever happens: `due` is asked again, in case it was put off while this looked)
    const ok = await sure(db, [
      here(db), same(db, l), must(db, 'SELECT 1 FROM later WHERE id = ?1 AND due <= ?2', l.id, now), must(db, CAN_SAY, l.chat, l.by), must(db, 'SELECT 1 WHERE (SELECT count(*) FROM members WHERE chat = ?1 AND left IS NULL AND account IN (SELECT value FROM json_each(?2))) = ?3', l.chat, JSON.stringify(to), to.length),
      ...put(db, { id: l.id, chat: l.chat, by: l.by, now, form: 3, key: l.key, body: l.body, hash: l.hash, wraps: Object.fromEntries(to.map((a) => [a, wraps[a]!])), named: l.kind === 'group' ? parsed<string[]>(l.named, []).filter((a) => a !== l.by && to.includes(a)) : [] }),
      attached(db, { chat: l.chat, msg: l.id, by: l.by, files: parsed<string[]>(l.files, []) }), ...toTell(db, { chat: l.chat, msg: l.id, by: l.by }, now), ...off(db, l, now),
    ]);
    // (who's told is in that batch too, for `tellHeld`. This is only so that an open page shows it now)
    if (ok) return env.JOBS.send({ do: 'found', account: l.by, items: [], touched: changed(to) }).then(() => {});
    const now_ = await row(db, l.id); if (!now_ || now_.version !== l.version || now_.stuck || now_.due > now || (await homeOf(db)).home !== 'here') return;
  }
}
/** Says what's due, in the order it's due. Fifty at a time: there's another minute. */
export async function due(env: Env, now: number): Promise<void> {
  const { results } = await env.DB.prepare('SELECT l.*, c.kind FROM later l JOIN chats c ON c.id = l.chat WHERE l.stuck IS NULL AND l.due <= ?1 ORDER BY l.due, l.id LIMIT 50').bind(now).all<Row>();
  for (const l of results) try { await say(env, l, now); } catch (e) { broke('later', e); }
}
/** Everyone's back in the older InFlite, and its time has been and gone. Its writer's told once however many there are, and it's asked about if everyone comes here again. True: that's all of them. */
export async function overdue(env: Env, now: number, home: 'gen1' | 'here', why: 'back' | 'missed'): Promise<boolean> {
  const db = env.DB, { results } = await db.prepare('SELECT l.id, l."by", l.chat, c.kind FROM later l JOIN chats c ON c.id = l.chat WHERE l.stuck IS NULL AND l.due <= ?1 ORDER BY l."by", l.due LIMIT ?2').bind(now - OVERDUE, MANY).all<Pick<Row, 'id' | 'by' | 'chat' | 'kind'>>();
  const of = new Map<string, typeof results>(); let whole = results.length < MANY; for (const l of results) (of.get(l.by) ?? of.set(l.by, []).get(l.by)!).push(l);
  for (const [by, all] of of) try {
    const those = JSON.stringify(all.map((l) => l.id)), them = 'id IN (SELECT value FROM json_each(?1))';
    if (!await sure(db, [must(db, "SELECT 1 FROM facts WHERE k = 'home' AND v = ?1", home), must(db, `SELECT 1 WHERE (SELECT count(*) FROM later WHERE ${them} AND stuck IS NULL AND due <= ?2) = ?3`, those, now - OVERDUE, all.length), db.prepare(`UPDATE later SET stuck = ?2 WHERE ${them}`).bind(those, why), ...spread(db, 'later', all.map((l) => l.id), null, { accounts: [by] })])) { whole = false; continue; }
    try { await env.JOBS.send({ do: 'found', account: by, items: [], touched: changed([by]), tell: [didntGo(by, why === 'back' ? null : { id: all[0]!.chat, kind: all[0]!.kind })] }); }
    catch (e) { await db.prepare(`UPDATE later SET stuck = NULL WHERE ${them} AND stuck = ?2`).bind(those, why).run(); throw e; }
  } catch (e) { whole = false; broke('later', e); }
  return whole;
}
