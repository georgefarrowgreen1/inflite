// Every minute: what's due to leave leaves, what was put off comes back, and what's had its time goes.
import { marks, tidyOnce } from '@inflite/server';
import { dropped } from './account.ts';
import { chased } from './chase.ts';
import { publish } from './found.ts';
import { unsaid } from './marks.ts';
import { carriedOn, cleared, reread, stragglers } from './old/index.ts';
import { waiting } from './receive.ts';
import { flush } from './send.ts';
import { unanswered } from './stop.ts';
import { BIN, subjectOf } from './store.ts';
import { DAY, binned, broke, type Env, type Row } from './env.ts';

export async function tick(env: Env, now: number): Promise<void> {
  const each = async (what: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { broke(`timer:${what}`, e); } };
  // (one that fails never holds up the others)
  await Promise.all([each('send', () => flush(env, now)), each('waiting', () => waiting(env, now)), each('later', () => back(env, now)), each('day', () => daily(env, now)), each('chase', () => chased(env, now)), each('crossing', () => carriedOn(env, now)), each('stragglers', () => stragglers(env, now)),
    ...(Math.floor(now / 6e4) % 10 === 0 ? [each('bin', () => emptied(env, now)), each('files', () => loose(env, now)), each('once', () => tidyOnce(env.DB)), each('marks', () => unsaid(env, now)), each('stops', () => unanswered(env, now)), each('cleared', () => cleared(env, now)), each('reread', () => reread(env, now))] : [])]);
}
/** Conversations put off until now. (A reminder, since they chose the time.) */
async function back(env: Env, now: number) {
  const { results } = await env.DB.prepare("UPDATE threads SET woke = later, later = NULL, at = max(at, later) WHERE (account, id) IN (SELECT account, id FROM threads WHERE later <= ?1 LIMIT 50) RETURNING account, id, box, lead, last").bind(now).all<{ account: string; id: string; box: string; lead: string | null; last: string }>();
  for (const t of results) try {
    const m = await env.DB.prepare('SELECT subject, from_name, from_address FROM messages WHERE account = ?1 AND id = ?2').bind(t.account, t.lead ?? t.last).first<Pick<Row, 'subject' | 'from_name' | 'from_address'>>();
    await env.FOUND.send({ do: 'found', account: t.account, items: [], touched: [{ space: t.account, kind: 'mail' }], ...(m && t.box === 'inbox' ? { tell: [{ account: t.account, title: m.from_name || m.from_address || 'Mail', body: `Back from Later: ${subjectOf(m.subject)}`.slice(0, 200), url: `/people/mail/${t.id}`, tag: t.id, kind: 'reminder' as const }] } : {}) });
  } catch (e) { broke('later', e); }
}
/** What core was told moves on with the days: a repeat's next dates, a trip that's grown. A few accounts each minute, each once a day. */
async function daily(env: Env, now: number) {
  const today = new Date(now).toISOString().slice(0, 10), { results } = await env.DB.prepare("UPDATE accounts SET looked = ?1 WHERE account IN (SELECT account FROM accounts WHERE looked IS NULL OR looked < ?1 LIMIT 20) RETURNING account").bind(today).all<{ account: string }>();
  for (const a of results) try { await publish(env, a.account, now); } catch (e) { broke('found', e); }
}
async function emptied(env: Env, now: number) {
  const { results } = await env.DB.prepare("SELECT account, id FROM threads WHERE box = 'bin' AND binned < ?1 LIMIT 40").bind(now - BIN).all<{ account: string; id: string }>();
  for (const t of results) try { await dropped(env, t.account, "thread = ?2 AND state <> 'draft'", t.id); } catch (e) { broke('bin', e); }
}
/** Files put up for a message that was never sent. */
async function loose(env: Env, now: number) {
  const { results } = await env.DB.prepare('SELECT account, id, key FROM files WHERE message IS NULL AND at < ?1 LIMIT 90').bind(now - DAY).all<{ account: string; id: string; key: string }>(); if (!results.length) return;
  await binned(env, results.map((f) => f.key)); await env.DB.prepare(`DELETE FROM files WHERE message IS NULL AND id IN (${marks(results.length)})`).bind(...results.map((f) => f.id)).run();
}
