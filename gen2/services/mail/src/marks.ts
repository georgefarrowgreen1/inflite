// A connected mailbox kept in step: what's read and archived here waits in `marks` until it's done there too, and what's
// done there is done here. What's done here wins, and Later, Spam and the Bin stay in InFlite.
import { Refused, type AnswerOf, type Mark } from '@inflite/contract';
import { together, type Context, type Handlers } from '@inflite/server';
import { NOT_OFF, hasMail } from './allowed.ts';
import { DAY, HOUR, MIN, broke, type Env } from './env.ts';

/** What's just been done to some conversations, as a mailbox would know it. */
export interface Wish { unread?: boolean; box?: 'inbox' | 'archive' }
/** `n` says which wish it was, and when, as a time that only goes up. `tries` is how often it's come to nothing; TOLD is one that's been done there, kept a moment. */
const TOLD = -1, SOON = 20, TRIES = 8, LONG = 30 * DAY, IN = 'IN (SELECT value FROM json_each(?3))';
/** Writes down what their mailboxes have to be told, for the batch that makes the change here, before it or after. Nothing for a mailbox that isn't kept in step. */
export function wishes(db: D1Database, account: string, threads: string[], wish: Wish, now: number): D1PreparedStatement[] {
  const seen = wish.unread === undefined ? null : Number(!wish.unread), box = wish.box ?? null; if (!threads.length || (seen === null && !box)) return [];
  // (unread is only ever its newest message. One in Spam or the Bin here is left as it is there, until it's put back)
  return [db.prepare(`INSERT INTO marks (account, mailbox, uid, seen, box, n, at) SELECT m.account, m.mailbox, m.uid, CASE WHEN ?3 = 1 OR m.id = t.lead THEN ?3 END, ?4, ?5, ?5
    FROM messages m JOIN threads t ON t.account = m.account AND t.id = m.thread JOIN mailboxes b ON b.account = m.account AND b.id = m.mailbox AND b.mirror = 1
    WHERE m.account = ?1 AND m.thread IN (SELECT value FROM json_each(?2)) AND m.state = 'received' AND m.uid IS NOT NULL AND (?4 IS NOT NULL OR (t.box NOT IN ('spam', 'bin') AND (?3 = 1 OR m.id = t.lead)))
    ON CONFLICT (account, mailbox, uid) DO UPDATE SET seen = CASE WHEN tries < 0 THEN excluded.seen ELSE coalesce(excluded.seen, seen) END, box = CASE WHEN tries < 0 THEN excluded.box ELSE coalesce(excluded.box, box) END, n = max(n + 1, excluded.n), tries = 0, at = excluded.at`)
    .bind(account, JSON.stringify(threads), seen, box, now)];
}
const waits = "FROM marks k JOIN mailboxes b ON b.account = k.account AND b.id = k.mailbox AND b.mirror = 1 AND b.state = 'on' WHERE k.tries >= 0";
/** Asks live to tell them, one job for each mailbox, a little later so that a quick Undo costs nothing. */
export async function wished(env: Env, account: string): Promise<void> {
  const { results } = await env.DB.prepare(`SELECT DISTINCT k.mailbox ${waits} AND k.account = ?1`).bind(account).all<{ mailbox: string }>();
  for (const { mailbox } of results) await env.FOUND.send({ do: 'mark', account, mailbox }, { delaySeconds: SOON });
}
/** Every ten minutes: any still waiting after an hour are asked for again, less and less often if it comes to nothing, and in the end let go. */
export async function unsaid(env: Env, now: number): Promise<void> {
  const db = env.DB; await db.prepare(`DELETE FROM marks WHERE ${NOT_OFF} AND ((tries < 0 AND at < ?1) OR tries >= ?2 OR n < ?3 OR NOT EXISTS (SELECT 1 FROM mailboxes b WHERE b.account = marks.account AND b.id = marks.mailbox AND b.mirror = 1))`).bind(now - MIN, TRIES, now - LONG).run();
  const { results } = await db.prepare(`SELECT DISTINCT k.account, k.mailbox ${waits} AND k.at <= ?1 - (${HOUR} << k.tries) AND k.${NOT_OFF} LIMIT 200`).bind(now).all<{ account: string; mailbox: string }>();
  for (const k of results) try { await env.FOUND.send({ do: 'mark', ...k }); await db.prepare('UPDATE marks SET at = ?3 WHERE account = ?1 AND mailbox = ?2 AND tries >= 0').bind(k.account, k.mailbox, now).run(); } catch (e) { broke('marks', e); }
}
/** The same message, met again in its mailbox by another id: it was moved there, or they were all numbered again. It's known by the new one from now on. */
export async function renamed(env: Env, account: string, mailbox: string, message: string, uid: string): Promise<void> {
  await together(env.DB, [env.DB.prepare('UPDATE OR REPLACE marks SET uid = ?4 WHERE account = ?1 AND mailbox = ?2 AND uid = (SELECT uid FROM messages WHERE account = ?1 AND mailbox = ?2 AND id = ?3)').bind(account, mailbox, message, uid),
    env.DB.prepare('UPDATE OR IGNORE messages SET uid = ?4 WHERE account = ?1 AND mailbox = ?2 AND id = ?3').bind(account, mailbox, message, uid)]);
}

/** A mailbox by the name of one that was here, but somebody else's: its numbers mean other messages there, so what came from the old one is let go of. For the batch that writes it down, before it does. */
export function replaced(db: D1Database, account: string, mailbox: string, address: string): D1PreparedStatement[] {
  const other = "account = ?1 AND mailbox = ?2 AND EXISTS (SELECT 1 FROM mailboxes b WHERE b.account = ?1 AND b.id = ?2 AND b.address NOT IN ('', ?3))";
  return address ? [`UPDATE messages SET uid = NULL WHERE uid IS NOT NULL AND ${other}`, `DELETE FROM marks WHERE ${other}`].map((sql) => db.prepare(sql).bind(account, mailbox, address)) : [];
}

const mirrored = async (env: Env, account: string, mailbox: string) => await hasMail(env, account) && !!await env.DB.prepare('SELECT 1 FROM mailboxes WHERE account = ?1 AND id = ?2 AND mirror = 1').bind(account, mailbox).first();
async function waiting(c: Context<'mail.marks', Env>): Promise<AnswerOf<'mail.marks'>> {
  const { id } = c.params, mirror = await mirrored(c.env, c.mine, id); if (!mirror) return { mirror, marks: [] };
  const { results } = await c.env.DB.prepare('SELECT uid, seen, box, n FROM marks WHERE account = ?1 AND mailbox = ?2 AND tries >= 0 ORDER BY n, uid LIMIT ?3').bind(c.mine, id, c.query.limit).all<{ uid: string; seen: number | null; box: 'inbox' | 'archive' | null; n: number }>();
  return { mirror, marks: results.map((k) => ({ uid: k.uid, n: k.n, ...(k.seen === null ? {} : { seen: !!k.seen }), ...(k.box ? { box: k.box } : {}) })) };
}
/** Done there, though a wish made since still waits. A new id there is what it's known by from now on, whichever wish that was. */
async function told(c: Context<'mail.marked', Env>): Promise<{ ok: true }> {
  const db = c.env.DB, { id } = c.params, { done, failed } = c.body, now = +c.now, given = (rows: object[]) => JSON.stringify(rows), moved = done.filter((d) => d.now && d.now !== d.uid), of = (k: string) => `json_extract(d.value, '$.${k}')`;
  await together(db, [
    done.length > 0 && db.prepare(`UPDATE marks SET tries = ${TOLD}, at = ?4 FROM json_each(?3) d WHERE account = ?1 AND mailbox = ?2 AND uid = ${of('uid')} AND n = ${of('n')} AND tries >= 0`).bind(c.mine, id, given(done), now),
    ...moved.length ? ['OR REPLACE marks', 'OR IGNORE messages'].map((t) => db.prepare(`UPDATE ${t} SET uid = ${of('now')} FROM json_each(?3) d WHERE account = ?1 AND mailbox = ?2 AND uid = ${of('uid')}`).bind(c.mine, id, given(moved))) : [],
    failed !== undefined && db.prepare('UPDATE marks SET tries = tries + 1, at = ?3 WHERE account = ?1 AND mailbox = ?2 AND tries >= 0').bind(c.mine, id, now),
  ]); return { ok: true };
}
/** What's been read or put away there. One not known here is left as it is, and so is whichever of the two is still waiting to be told; and nothing said here is ever sent back there. */
async function seen(c: Context<'mail.seen', Env>): Promise<{ ok: true }> {
  const { env, mine, params: { id } } = c, db = env.DB; if (!c.body.changes.length || !await mirrored(env, mine, id)) return { ok: true };
  const last = new Map<string, Mark>(); for (const x of c.body.changes) last.set(x.uid, { ...last.get(x.uid), ...x }); const all = [...last.values()], uids = (f: (m: Mark) => boolean) => JSON.stringify(all.filter(f).map((m) => m.uid));
  // (it was looked at as we told it something else, perhaps just before: so it's looked at again, rather than either being believed)
  const { results } = await db.prepare(`SELECT uid, seen, box FROM marks WHERE account = ?1 AND mailbox = ?2 AND tries < 0 AND at > ?4 AND uid ${IN}`).bind(mine, id, uids(() => true), +c.now - MIN).all<{ uid: string; seen: number | null; box: string | null }>();
  if (results.some((k) => { const m = last.get(k.uid)!; return (m.seen !== undefined && k.seen !== null && Number(m.seen) !== k.seen) || (m.box && k.box && m.box !== k.box); })) throw new Refused('busy', undefined, { retry: 60 });
  const those = `m.account = ?1 AND m.mailbox = ?2 AND m.uid ${IN} AND m.state = 'received'`, free = (what: 'seen' | 'box') => `NOT EXISTS (SELECT 1 FROM marks k WHERE k.account = m.account AND k.mailbox = m.mailbox AND k.uid = m.uid AND k.tries >= 0 AND k.${what} IS NOT NULL)`, ops: D1PreparedStatement[] = [];
  const put = (sql: string, f: (m: Mark) => boolean) => { if (all.some(f)) ops.push(db.prepare(sql).bind(mine, id, uids(f))); }, count = "(SELECT count(*) FROM messages r WHERE r.account = threads.account AND r.thread = threads.id AND r.state = 'received' AND r.unread = 1)";
  for (const read of [true, false]) put(`UPDATE messages AS m SET unread = ${Number(!read)} WHERE ${those} AND m.unread = ${Number(read)} AND ${free('seen')}`, (m) => m.seen === read);
  put(`UPDATE threads SET unread = ${count} WHERE account = ?1 AND id IN (SELECT m.thread FROM messages m WHERE ${those}) AND unread <> ${count}`, (m) => m.seen !== undefined);
  // (a conversation's put away when the newest that came has been: one older message gone from it isn't that. One that's in Later comes back when they said)
  put(`UPDATE threads SET box = 'archive' WHERE account = ?1 AND box = 'inbox' AND later IS NULL AND lead IN (SELECT m.id FROM messages m WHERE ${those} AND ${free('box')})`, (m) => m.box === 'archive');
  put(`UPDATE threads SET box = 'inbox' WHERE account = ?1 AND box = 'archive' AND id IN (SELECT m.thread FROM messages m WHERE ${those} AND ${free('box')})`, (m) => m.box === 'inbox');
  if (ops.length && (await db.batch(ops)).some((r) => r.meta.changes > 0)) c.touch(mine, 'mail'); return { ok: true };
}
export const markViews: Pick<Handlers<'mail', Env>, 'mail.marks' | 'mail.marked' | 'mail.seen'> = { 'mail.marks': waiting, 'mail.marked': told, 'mail.seen': seen };
