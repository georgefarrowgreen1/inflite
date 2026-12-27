// Many conversations at once, marked as read or unread. It goes by a time given, so that what's come since is left alone.
import { Refused, type AnswerOf } from '@inflite/contract';
import { together, type Context, type Handlers } from '@inflite/server';
import { ownOf } from './addresses.ts';
import * as gen1 from './gen1box.ts';
import { wished, wishes } from './marks.ts';
import { crossedOf, moving, usesGen1 } from './old/index.ts';
import { LED, NEWS, THREADED, atAddress, inboxed } from './store.ts';
import { broke, lower, type Env } from './env.ts';

/** How many at once: here, in the first generation's Mail, and how far through that it looks for them. */
const MOST = 1000, THERE = 100, PAGES = 20;
/** How much is unread among people's and among updates, and who the newest updates are from. Always said of the inbox, since the first generation's is added to it. */
export async function splitOf(env: Env, account: string): Promise<NonNullable<AnswerOf<'mail.list'>['split']>> {
  const now = Date.now(), [unread, from] = await env.DB.batch<{ news: number; n: number; name: string }>([
    env.DB.prepare(`SELECT ${NEWS} AS news, count(*) AS n ${LED} WHERE t.account = ?1 AND ${inboxed('?2')} AND t.unread > 0 GROUP BY 1`).bind(account, now),
    env.DB.prepare(`SELECT coalesce(nullif(h.from_name, ''), h.from_address) AS name, max(t.at) AS at ${LED} WHERE t.account = ?1 AND ${inboxed('?2')} AND ${NEWS} = 1 GROUP BY 1 HAVING name <> '' ORDER BY 2 DESC LIMIT 3`).bind(account, now)]);
  const of = (news: number) => unread!.results.find((r) => r.news === news)?.n ?? 0; return { people: of(0), updates: of(1), from: from!.results.map((r) => r.name) };
}

async function read(c: Context<'mail.read', Env>): Promise<AnswerOf<'mail.read'>> {
  const { env, actor, mine, body: b } = c, db = env.DB, now = +c.now, until = Date.parse(b.until), one = lower(b.mailbox); if (b.unread && !b.threads) throw new Refused('bad_request', 'Say which ones to mark as unread.', { field: 'threads' });
  // (going back, what's marked now would go out with it, and not be marked there)
  if ((!b.threads || b.threads.some(gen1.isGen1)) && (await crossedOf(db, mine))?.state === 'going back') throw moving();
  const [own, first] = await Promise.all([ownOf(env, mine), usesGen1(env, actor)]), box = one ? own.find((o) => o.address === one) : undefined, v: unknown[] = [mine], use = (x: unknown) => { v.push(x); return `?${v.length}`; }, where = [b.unread ? 't.unread = 0 AND t.lead IS NOT NULL' : 't.unread > 0'];
  // (some that were chosen, wherever they are; or the inbox as far as it had been seen)
  if (b.threads) where.push(`t.id IN (SELECT value FROM json_each(${use(JSON.stringify(b.threads))}))`); else where.push(inboxed(use(now)), `t.at <= ${use(until)}`);
  if (b.sort) where.push(`${NEWS} = ${Number(b.sort === 'updates')}`); if (box) where.push(`EXISTS (SELECT 1 FROM messages b ${THREADED} WHERE b.account = ?1 AND b.thread = t.id AND ${atAddress(own, { mailbox: box.mailbox, address: box.address }, use)})`);
  const all = one && !box ? [] : (await db.prepare(`SELECT t.id, EXISTS (SELECT 1 FROM messages n ${THREADED} WHERE n.account = ?1 AND n.thread = t.id AND n.at > ${use(until)} AND n.unread = 1) AS since ${LED} WHERE t.account = ?1 AND ${where.join(' AND ')} ORDER BY t.at DESC, t.id DESC LIMIT ${use(MOST + 1)}`).bind(...v).all<{ id: string; since: number }>()).results, some = all.slice(0, MOST), here = some.map((t) => t.id);
  if (here.length) {
    const ids = JSON.stringify(here), those = 'IN (SELECT value FROM json_each(?2))';
    await together(db, [
      b.unread ? db.prepare(`UPDATE messages SET unread = 1 WHERE account = ?1 AND id IN (SELECT lead FROM threads WHERE account = ?1 AND id ${those} AND unread = 0)`).bind(mine, ids)
        : db.prepare(`UPDATE messages ${THREADED} SET unread = 0 WHERE account = ?1 AND thread ${those} AND unread = 1 AND at <= ?3`).bind(mine, ids, until),
      // (counted again, as one of them may have had something new a moment ago)
      db.prepare(`UPDATE threads SET unread = (SELECT count(*) FROM messages m ${THREADED} WHERE m.account = ?1 AND m.thread = threads.id AND m.state = 'received' AND m.unread = 1) WHERE account = ?1 AND id ${those}`).bind(mine, ids),
      // (a mailbox elsewhere is only told of a whole conversation, so not of one with something in it that's still unread here)
      ...wishes(db, mine, some.filter((t) => b.unread || !t.since).map((t) => t.id), { unread: b.unread }, now),
    ]);
    c.later(wished(env, mine).catch((e) => broke('marks', e)));
  }
  // (its not answering doesn't keep what's here unread: the list says so, and shows none of its)
  const there = first && !box ? await readThere(c, one, Math.min(THERE, MOST - here.length)).catch((e) => { broke('gen1', e); return { ids: [], more: false }; }) : { ids: [], more: false };
  if (here.length || there.ids.length) c.touch(mine, 'mail'); return { threads: [...here, ...there.ids], more: all.length > MOST || there.more };
}
/** The same for what's still in the first generation's Mail, which does one conversation at a time: up to `most` of them now, newest first, and the rest when it's asked again. */
async function readThere({ env, actor, body: b }: Context<'mail.read', Env>, one: string, most: number): Promise<{ ids: string[]; more: boolean }> {
  const chosen = b.threads?.filter(gen1.isGen1), until = Date.parse(b.until), unread: string[] = []; if (chosen && !chosen.length) return { ids: [], more: false }; let after: string | null = null, more = true;
  // (chosen ones are looked for wherever they are, as a search does. What's unread already isn't put back twice, so asking again goes on from there. One's as old as its row says: `sort` is later, for one that's come back from Later)
  for (let page = 0; more && page < PAGES && (b.unread || unread.length <= most); page++) {
    const l = await gen1.list(env, actor, { box: 'inbox', limit: 100, after, ...(chosen ? { q: 'is:unread' } : { show: 'unread', sort: b.sort }) }), last = l.rows.at(-1); more = l.more && !!last; after = last ? `${last.sort}:${last.row.id.slice(3)}` : null;
    unread.push(...l.rows.filter((r) => (chosen ? chosen.includes(r.row.id) : Date.parse(r.row.at) <= until) && (!one || r.row.labels.some((x) => lower(x) === one))).map((r) => r.row.id));
  }
  const all = b.unread ? chosen!.filter((id) => !unread.includes(id)) : unread, now = all.slice(0, most), ids: string[] = []; let failed: unknown;
  for (let i = 0; i < now.length && !failed; i += 10) await Promise.all(now.slice(i, i + 10).map((id) => gen1.change(env, actor, id, { unread: b.unread }).then(() => ids.push(id), (e: unknown) => { failed = e; })));
  // (one that won't be done isn't asked for again and again)
  if (failed) broke('gen1', failed); return { ids, more: !failed && all.length > now.length };
}

export const readAllViews: Pick<Handlers<'mail', Env>, 'mail.read'> = { 'mail.read': read };
