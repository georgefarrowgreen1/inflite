// Mail's part of the Bin: put back where it was, or removed for good, one at a time, all at once, or after thirty days. One
// statement says what's been removed, so it has gone from every list the moment it's asked for and can't be put back from under
// it. What's stored of it goes straight after, and if that's stopped halfway the timer finishes it.
import { Refused, type Actor, type AnswerOf } from '@inflite/contract';
import { iso, type Context } from '@inflite/server';
import { dropped } from './account.ts';
import { NOT_OFF } from './allowed.ts';
import * as gen1 from './gen1box.ts';
import { usesGen1 } from './old/index.ts';
import { gone, threadOf, type MailRow, type Thread } from './store.ts';
import { DAY, broke, type Env } from './env.ts';

const BIN = 30 * DAY, SLICE = 20_000;
/** Something still on its way out isn't lost with the rest: it all waits until that's gone. */
const LEFT = `NOT ${gone()} AND (account, id) NOT IN (SELECT account, thread FROM messages WHERE state = 'sending')`;
/** Where one in the Bin goes back to. For one that went before that was kept, the likeliest. */
export const wasIn = (t: Pick<Thread, 'was' | 'lead'>): Thread['box'] => t.was ?? (t.lead ? 'inbox' : 'sent');
/** How many emptying it would take. */
export const countOf = async (env: Env, account: string, box: 'bin' | 'spam') => (await env.DB.prepare(`SELECT count(*) AS n FROM threads WHERE account = ?1 AND box = ?2 AND ${LEFT}`).bind(account, box).first<number>('n')) ?? 0;

const grouped = <T>(all: T[], of: (x: T) => string) => { const by = new Map<string, T[]>(); for (const x of all) { const some = by.get(of(x)); if (some) some.push(x); else by.set(of(x), [x]); } return by; };

/* ---- for good ---- */
const taken = async (db: D1Database, where: string, ...v: unknown[]) => (await db.prepare(`UPDATE threads SET box = 'bin', binned = 0, later = NULL WHERE ${where} RETURNING id`).bind(...v).all()).results.length;
/** What's still stored of everything that's been removed for good, for as long as one run should go on. */
export async function cleared(env: Env, account?: string): Promise<void> {
  const db = env.DB, until = Date.now() + SLICE, mine = account === undefined ? '' : ' AND account = ?1';
  for (let ok = true; ok && Date.now() < until;) {
    const { results } = await db.prepare(`SELECT account, id FROM threads WHERE box = 'bin' AND binned = 0${mine} LIMIT 200`).bind(...(account === undefined ? [] : [account])).all<{ account: string; id: string }>(); if (!results.length) return;
    for (const [who, some] of grouped(results, (t) => t.account)) try {
      const ids = JSON.stringify(some.map((t) => t.id)), those = 'IN (SELECT value FROM json_each(?2))'; await dropped(env, who, `thread ${those} AND state NOT IN ('draft', 'sending')`, ids);
      // (an answer sent in the meantime is all that's left of its conversation)
      const over = `account = ?1 AND id ${those} AND box = 'bin' AND binned = 0`; await db.batch([db.prepare(`DELETE FROM threads WHERE ${over} AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.account = threads.account AND m.thread = threads.id AND m.state <> 'draft')`).bind(who, ids), db.prepare(`UPDATE threads SET box = 'sent', binned = NULL, was = NULL WHERE ${over}`).bind(who, ids)]);
    } catch (e) { broke('bin', e); ok = false; }
  }
}
/** Thirty days are up. */
export async function expired(env: Env, now: number): Promise<void> { await taken(env.DB, `(account, id) IN (SELECT account, id FROM threads WHERE box = 'bin' AND binned < ?1 AND ${NOT_OFF} AND ${LEFT} LIMIT 1000)`, now - BIN); }

const FIRST = 'Put it in the Bin first. Then it can be removed for good.';
export async function erase(c: Context<'mail.erase', Env>): Promise<AnswerOf<'mail.erase'>> {
  const { env, actor, mine, params: { id } } = c, t = await threadOf(env.DB, mine, id);
  if (!t) { if (!gen1.isGen1(id) || !await usesGen1(env, actor)) throw new Refused('not_found'); await eraseThere(env, actor, id); }
  else {
    if (t.box !== 'bin' && t.box !== 'spam') throw new Refused('cannot', FIRST);
    // (what it was a moment ago isn't what decides)
    if (!await taken(env.DB, `account = ?1 AND id = ?2 AND box IN ('bin', 'spam') AND ${LEFT}`, mine, id)) { if (!await threadOf(env.DB, mine, id)) throw new Refused('not_found'); throw new Refused('cannot', 'Something in it is still being sent. Try again in a minute.'); }
    c.later(cleared(env, mine).catch((e) => broke('bin', e)));
  }
  c.touch(mine, 'mail'); return { ok: true };
}
/** What was in the Bin, or in Spam, at a time: here, and in the first generation's Trash. `failed` says why one that isn't answering kept what it had. */
export async function empty(c: Context<'mail.empty', Env>, failed: (e: unknown) => AnswerOf<'mail.empty'>['missing'][number]): Promise<AnswerOf<'mail.empty'>> {
  const { env, actor, mine, body: { box, until } } = c, at = Date.parse(until), here = await taken(env.DB, `account = ?1 AND box = ?2 AND coalesce(binned, at) <= ?3 AND ${LEFT}`, mine, box, at), missing: AnswerOf<'mail.empty'>['missing'] = [];
  if (here) c.later(cleared(env, mine).catch((e) => broke('bin', e)));
  const there = box === 'bin' && await usesGen1(env, actor) ? await emptyThere(env, actor, at).catch((e) => { missing.push(failed(e)); return null; }) : null;
  if (here || there?.count || missing.length) c.touch(mine, 'mail'); return { count: here + (there?.count ?? 0), more: !!there?.more, missing };
}

/* ---- the first generation's ---- */
// It keeps when something went in its Trash, and from where, to itself. What was put there from here is written down here.
// Anything else is written down when it's first seen there, so that emptying takes only what there's been a chance to look at.
interface Known { id: string; at: number; was: MailRow['was'] | null; later: number | null }
const known = async (env: Env, account: string, ids: string[]) => new Map((await env.DB.prepare('SELECT id, at, was, later FROM older_bin WHERE account = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(account, JSON.stringify(ids)).all<Known>()).results.map((k) => [k.id, k]));
const forget = (env: Env, account: string, ids: string[]) => env.DB.prepare('DELETE FROM older_bin WHERE account = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(account, JSON.stringify(ids)).run();
/** Rows from its Trash, with what's known here of when each went in and where it was. */
export async function said(env: Env, account: string, rows: MailRow[]): Promise<MailRow[]> {
  if (!rows.length) return rows; const all = await known(env, account, rows.map((r) => r.id)), now = Date.now();
  return rows.map((r) => { const k = all.get(r.id); if (!k?.was) return r; const off = k.was === 'later' && k.later !== null && k.later > now; return { ...r, binned: iso(k.at), was: k.was === 'later' && !off ? 'inbox' : k.was, ...(off ? { later: iso(k.later!) } : {}) }; });
}
/** Writes down what's there now, and forgets what no longer is. */
export async function looked(env: Env, a: Actor, now: number): Promise<void> {
  const { all, whole } = await gen1.trash(env, a), ids = JSON.stringify([...new Set(all.map((m) => m.thread))]), db = env.DB;
  await db.batch([db.prepare('INSERT INTO older_bin (account, id, at) SELECT ?1, value, ?3 FROM json_each(?2) WHERE true ON CONFLICT DO NOTHING').bind(a.account, ids, now), ...(whole ? [db.prepare('DELETE FROM older_bin WHERE account = ?1 AND at < ?3 AND id NOT IN (SELECT value FROM json_each(?2))').bind(a.account, ids, now)] : [])]);
}
export async function changeThere(c: Context<'mail.change', Env>): Promise<AnswerOf<'mail.change'>> {
  const { env, actor, mine, params: { id }, body: b } = c, now = +c.now, k = b.box === 'back' ? (await known(env, mine, [id])).get(id) : undefined;
  const { was, ...r } = await gen1.change(env, actor, id, k?.later && k.later > now && b.later === undefined ? { ...b, later: iso(k.later) } : b);
  if (r.box !== 'bin') await forget(env, mine, [id]); else if (was !== 'bin') await env.DB.prepare('INSERT INTO older_bin (account, id, at, was, later) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (account, id) DO UPDATE SET at = ?3, was = ?4, later = ?5').bind(mine, id, now, was, r.before.later ? Date.parse(r.before.later) : null).run();
  return { ...r, thread: r.box === 'bin' ? (await said(env, mine, [r.thread]))[0]! : r.thread };
}
async function eraseThere(env: Env, a: Actor, id: string) {
  const its: string[] = []; let t = await gen1.asked(env, a, id);
  if (t.trashed) for (;;) { its.push(...(t.messages ?? []).map((m) => m.id)); if (!t.nextAfter) break; t = await gen1.asked(env, a, id, t.nextAfter); }
  // (only what's in the Trash of it: an answer that's come since is still in the inbox)
  else its.push(...(await gen1.trash(env, a)).all.filter((m) => m.thread === id).map((m) => m.id));
  if (!its.length) throw new Refused('cannot', FIRST); await gen1.erase(env, a, its); await forget(env, a.account, [id]);
}
async function emptyThere(env: Env, a: Actor, until: number): Promise<{ count: number; more: boolean }> {
  const { all, whole } = await gen1.trash(env, a), by = grouped(all, (m) => m.thread), seen = await known(env, a.account, [...by.keys()]), those = [...by].filter(([id]) => (seen.get(id)?.at ?? Infinity) <= until), now: string[] = [], ids: string[] = [];
  // (each message there is several things to let go of, so there's an end to how many one answer waits for)
  for (const [id, its] of those) { if (ids.length && ids.length + its.length > 500) break; now.push(id); ids.push(...its.map((m) => m.id)); }
  if (ids.length) { await gen1.erase(env, a, ids); await forget(env, a.account, now); } return { count: now.length, more: now.length < those.length || (!whole && now.length > 0) };
}
