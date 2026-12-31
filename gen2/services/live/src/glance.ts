// The widgets on an iPhone, told that the day has changed. iOS makes them again on the half hour whatever happens here; this is for what changes
// in between. Apple is told that much and nothing else, and the widgets ask for the day themselves, with the pass they already have.
import { Refused, type AnswerOf } from '@inflite/contract';
import { hashText, keep, reveal } from '@inflite/server';
import { appleAt, appleReady, glanceApple } from './apns.ts';
import { dayThere } from './clock.ts';
import type { Sent } from './push.ts';
import { actorOf, asking, broke, type Deps, type Env } from './types.ts';

const MIN = 60e3, DAY = 24 * 60 * MIN;
/** How long after something changes it's looked at, so that a burst of changes is one, and the longest that more of them can put it off. (A widget may show an answer that's less than this old without
 *  asking again, so it's longer than `told` in ios/Widgets/WidgetAnswers.swift: sooner, and one could be made again from before the change) */
export const WAIT = MIN, LONGEST = 5 * MIN;
/** One device: the least from one to the next, the most in a day, and how many of them somebody has. */
export const GAP = 5 * MIN; const MOST = 40, PHONES = 5;

/** What one gives, as Apple's address for it. */
export interface Told { token: string; sandbox?: boolean | undefined }
export async function hear(env: Env, account: string, access: string, t: Told, now: number): Promise<void> {
  if (!appleReady(env)) throw new Refused('cannot', 'Notifications in the app aren’t set up yet.');
  const at = appleAt(t.token, !!t.sandbox), hash = await hashText(at), sub = await keep(env.KEEP_KEY, 'glance', account, at);
  await env.DB.batch([
    // (the same again, with a new pass or on another day: how often Apple's been asked goes on being counted)
    env.DB.prepare('INSERT INTO glances (hash, account, access, sub, made) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hash) DO UPDATE SET print = CASE WHEN account = ?2 THEN print END, wait = CASE WHEN account = ?2 THEN wait END, since = CASE WHEN account = ?2 THEN since END, n = CASE WHEN account = ?2 THEN n ELSE 0 END, account = ?2, access = ?3, sub = ?4, made = ?5').bind(hash, account, access, sub, now),
    env.DB.prepare(`DELETE FROM glances WHERE account = ?1 AND hash NOT IN (SELECT hash FROM glances WHERE account = ?1 ORDER BY made DESC LIMIT ${PHONES})`).bind(account),
  ]);
}
export async function hush(env: Env, account: string, t: Told): Promise<void> { await env.DB.prepare('DELETE FROM glances WHERE account = ?1 AND hash = ?2').bind(account, await hashText(appleAt(t.token, !!t.sandbox))).run(); }
export const anyHear = async (env: Env, account: string) => !!await env.DB.prepare('SELECT 1 x FROM glances WHERE account = ?1 LIMIT 1').bind(account).first();

type Days = AnswerOf<'day.get'>['days'];
/** What the widgets would show of it, and no more: today's and tomorrow's, and what's to be done in the days after. What changes as the clock goes round (that it's over, the weather for it) they see to
 *  themselves; and money, messages and what's only suggested are on none of them (`isPlan` in ios/Widgets/WidgetAnswers.swift). */
const seen = (days: Days) => days.map((d, i) => [d.date, d.moments.filter((m) => m.type !== 'money' && m.type !== 'message' && !m.id.startsWith('pln_') && (i < 2 || m.type === 'task')).map((m) => [m.id, m.title, m.slot, m.at, m.until, m.leave, m.where, m.type === 'task' && !!m.past])]);
/** What core calls the parts of a day that a widget shows (services/core/src/views/day.ts). */
const PARTS = new Set(['events', 'repeats', 'tasks', 'trips', 'people', 'polls']);
interface Row { hash: string; sub: string; print: string | null; wait: number | null; since: number | null; n: number }
/** When Apple may next be asked to tell one. */
const free = (r: Row, now: number) => Math.max(r.wait ?? 0, r.n >= MOST && now - r.since! < DAY ? r.since! + DAY : 0);

/** Something in their day may have changed: tells those that would show something else for it. When to look again: null, unless one couldn't be told now, so that however many changes there are the last of them always gets there. */
export async function glanceTime(env: Env, d: Deps, account: string): Promise<number | null> {
  const now = d.now(), db = env.DB, { results: all } = await db.prepare('SELECT hash, sub, print, wait, since, n FROM glances WHERE account = ?1').bind(account).all<Row>(); if (!all.length) return null;
  // (none may be told yet: core isn't asked for a day that nobody would hear of)
  const soonest = Math.min(...all.map((r) => free(r, now))); if (soonest > now) return soonest;
  const actor = await actorOf(env, account, 'system'); if (!actor) return null;
  const from = dayThere(actor.zone, now), { days, missing } = (await asking(env.CORE, actor, 'day.get', { query: { from, to: new Date(Date.parse(`${from}T00:00:00Z`) + 7 * DAY).toISOString().slice(0, 10) } })).body;
  // (part of it couldn't be read just now, which isn't a change: nobody's told that it's gone)
  if (missing.some((m) => PARTS.has(m.source))) return now + GAP;
  // (hashed with a key of ours, so that nobody with only the table can try what might be in somebody's day)
  const print = await hashText(`${env.KEEP_KEY} ${JSON.stringify(seen(days))}`);
  const again = await Promise.all(all.filter((r) => r.print !== print).map(async (r): Promise<number> => {
    const at = free(r, now); if (at > now) return at; const one = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(r.hash, account, ...v).run(), fresh = r.since === null || now - r.since >= DAY;
    let went: Sent = 'refused'; try { went = await glanceApple(env, d, await reveal(env.KEEP_KEY, 'glance', account, r.sub)); } catch (e) { broke('glance', e); }
    if (went === 'gone') { await one('DELETE FROM glances WHERE hash = ?1 AND account = ?2'); return Infinity; }
    // (every ask counts, whatever Apple says to it: what it won't take is no reason to ask it more often. One it can't take yet goes when it says, and one it refuses waits for the next change)
    const later = typeof went === 'object' ? went.again * 1000 : null, wait = now + Math.max(later ?? 0, GAP);
    await one('UPDATE glances SET print = ?3, wait = ?4, since = ?5, n = ?6 WHERE hash = ?1 AND account = ?2', went === 'sent' ? print : r.print, wait, fresh ? now : r.since, fresh ? 1 : r.n + 1); return later === null ? Infinity : wait;
  }));
  const next = Math.min(Infinity, ...again); return next === Infinity ? null : next;
}
