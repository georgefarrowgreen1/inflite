// Every minute: what's due to leave leaves, what was put off comes back, and what's had its time goes. For someone whose
// Mail is off, none of it: it waits as it is.
import { marks, tidyOnce } from '@inflite/server';
import { NOT_OFF } from './allowed.ts';
import { forgotten, lookAgain } from './asks.ts';
import { cleared, expired } from './bin.ts';
import { chased } from './chase.ts';
import { publish } from './found.ts';
import { unsaid } from './marks.ts';
import { carriedOn, cleared as emptiedThere, reread, stragglers } from './old/index.ts';
import { waiting } from './receive.ts';
import { flush } from './send.ts';
import { unanswered } from './stop.ts';
import { subjectOf } from './store.ts';
import { DAY, binned, broke, type Env, type Row } from './env.ts';

export async function tick(env: Env, now: number): Promise<void> {
  const each = async (what: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { broke(`timer:${what}`, e); } };
  // (one that fails never holds up the others)
  const tenth = Math.floor(now / 6e4) % 10 === 0;
  await Promise.all([each('bin', async () => { if (tenth) await expired(env, now); await cleared(env); }), each('send', () => flush(env, now)), each('waiting', () => waiting(env, now)), each('later', () => back(env, now)), each('day', () => daily(env, now)), each('chase', () => chased(env, now)), each('asked', () => lookAgain(env, now)), each('crossing', () => carriedOn(env, now)), each('stragglers', () => stragglers(env, now)), each('reread', () => reread(env, now, tenth)),
    ...(tenth ? [each('asks', () => forgotten(env, now)), each('files', () => loose(env, now)), each('once', () => tidyOnce(env.DB)), each('marks', () => unsaid(env, now)), each('stops', () => unanswered(env, now)), each('cleared', () => emptiedThere(env, now))] : [])]);
}
/** Conversations put off until now. (A reminder, since they chose the time.) */
async function back(env: Env, now: number) {
  const { results } = await env.DB.prepare(`UPDATE threads SET woke = later, later = NULL, at = max(at, later) WHERE (account, id) IN (SELECT account, id FROM threads WHERE later <= ?1 AND ${NOT_OFF} LIMIT 50) RETURNING account, id, box, lead, last`).bind(now).all<{ account: string; id: string; box: string; lead: string | null; last: string }>();
  for (const t of results) try {
    const m = await env.DB.prepare('SELECT subject, from_name, from_address, doubt FROM messages WHERE account = ?1 AND id = ?2').bind(t.account, t.lead ?? t.last).first<Pick<Row, 'subject' | 'from_name' | 'from_address' | 'doubt'>>();
    await env.FOUND.send({ do: 'found', account: t.account, items: [], touched: [{ space: t.account, kind: 'mail' }], ...(m && t.box === 'inbox' ? { tell: [{ account: t.account, title: m.from_name || m.from_address || 'Mail', body: `Back from Later: ${m.doubt ? 'Unverified: ' : ''}${subjectOf(m.subject)}`.slice(0, 200), url: `/people/mail/${t.id}`, tag: t.id, kind: 'reminder' as const }] } : {}) });
  } catch (e) { broke('later', e); }
}
/** What core was told moves on with the days: a repeat's next dates, a trip that's grown. A few accounts each minute, each once a day. */
async function daily(env: Env, now: number) {
  const today = new Date(now).toISOString().slice(0, 10), { results } = await env.DB.prepare(`UPDATE accounts SET looked = ?1 WHERE account IN (SELECT account FROM accounts WHERE (looked IS NULL OR looked < ?1) AND ${NOT_OFF} LIMIT 20) RETURNING account`).bind(today).all<{ account: string }>();
  for (const a of results) try { await publish(env, a.account, now); } catch (e) { broke('found', e); }
}
/** Files put up for a message that was never sent. */
async function loose(env: Env, now: number) {
  const { results } = await env.DB.prepare('SELECT account, id, key FROM files WHERE message IS NULL AND at < ?1 LIMIT 90').bind(now - DAY).all<{ account: string; id: string; key: string }>(); if (!results.length) return;
  await binned(env, results.map((f) => f.key)); await env.DB.prepare(`DELETE FROM files WHERE message IS NULL AND id IN (${marks(results.length)})`).bind(...results.map((f) => f.id)).run();
}
