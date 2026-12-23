// How far someone's read, that they're looking, and that they're typing, which is written nowhere.
import { ms } from '@inflite/server';
import { MIN, type C, type Views } from './env.ts';
import { spread } from './feed.ts';
import { ALWAYS_QUIET, canChat, hadChat, heard, here, inChat, noBlock, notHere, personOf, sure } from './store.ts';
import { settle } from './tell.ts';

/** Someone who's asked anything this lately may be looking at whether their friends are here. */
const ABOUT = 2 * MIN;

/** Up to here, and never back. Only that it's moved is told, and only between two who both let the other see, with no block between them. */
async function read(c: C<'chat.read'>): Promise<{ ok: true }> {
  const { env: { DB: db }, actor: { account: me }, params: { id: chat }, body: b } = c, now = +c.now, { chat: at, mine: m } = await hadChat(db, me, chat);
  // (nobody's read what hasn't been said, whatever a device's clock makes of it)
  const last = m.left ?? at.last, upto = b.upto ? Math.min(ms(b.upto), last) : 0, to = Math.max(m.read, upto), got = Math.max(m.got, to, b.got ? Math.min(ms(b.got), last) : 0);
  if (to === m.read && got === m.got && !(b.upto && m.again)) return { ok: true };
  const [others, fades, wrote] = await db.batch([
    db.prepare(`SELECT o.account FROM members o JOIN people p ON p.account = o.account AND p.receipts = 1 JOIN people i ON i.account = ?2 AND i.receipts = 1 WHERE o.chat = ?1 AND o.account <> ?2 AND o.left IS NULL AND ?3 IS NULL AND ${noBlock('o.account', '?2')}`).bind(chat, me, m.left),
    db.prepare(`SELECT s.id, s."by", (o.left IS NULL OR o.left >= ?5) AND (SELECT min(receipts) FROM people WHERE account IN (?2, s."by")) AND EXISTS (SELECT 1 FROM wraps b WHERE b.msg = s.id AND b.account = s."by") AND ${noBlock('s."by"', '?2')} AS sees FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 AND w.read_on IS NULL JOIN members o ON o.chat = s.chat AND o.account = s."by" WHERE s.chat = ?1 AND s."at" > ?3 AND s."at" <= ?4 AND s."by" <> ?2 AND s.fade IS NOT NULL`).bind(chat, me, m.read, to, now),
    db.prepare('SELECT DISTINCT s."by" FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 WHERE s.chat = ?1 AND s."at" > ?3 AND s."at" <= ?4').bind(chat, me, m.read, got),
  ]) as [D1Result<{ account: string }>, D1Result<{ id: string; by: string; sees: number }>, D1Result<{ by: string }>];
  const see = new Set(others.results.map((o) => o.account)), all = fades.results.map((s) => s.id), still = fades.results.filter((s) => s.sees), by = [...new Set(still.map((s) => s.by))];
  if (!await sure(db, [here(db),
    db.prepare('UPDATE members SET read_on = CASE WHEN ?3 > "read" THEN ?5 ELSE read_on END, "read" = max("read", ?3), got = max(got, ?4), again = CASE WHEN ?6 THEN 0 ELSE again END WHERE chat = ?1 AND account = ?2').bind(chat, me, to, got, now, b.upto ? 1 : 0), settle(db, chat, me),
    // (when each was read matters only for what fades, which goes so long after the last of them did. A writer who's deleted it for themselves hears nothing of it)
    ...(all.length ? [db.prepare('UPDATE wraps SET read_on = ?3 WHERE account = ?2 AND read_on IS NULL AND msg IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(all), me, now), ...spread(db, 'said', all, chat, { accounts: [me] }), ...by.flatMap((a) => spread(db, 'said', still.filter((s) => s.by === a).map((s) => s.id), chat, { accounts: [a] }))] : []),
    ...spread(db, 'chat', chat, chat, { accounts: [me, ...see] })])) throw notHere();
  // (everyone's told when they next ask. Only whoever wrote what's just been read is told now, or a big group would never be quiet)
  heard(c, [me, ...by, ...wrote.results.map((w) => w.by).filter((a) => see.has(a))]); return { ok: true };
}

/** Looking at a chat, or not any more. Friends see when someone was last here, to the minute, where both let it. */
async function look(c: C<'chat.here'>): Promise<{ ok: true }> {
  const { env: { DB: db }, actor: { account: me }, params: { id: chat }, body: b } = c, now = +c.now; await inChat(db, me, chat); const p = await personOf(db, me); if (!p) return { ok: true };
  const moved = Math.floor(now / MIN) > Math.floor((p.seen ?? 0) / MIN);
  const friends = !moved || !p.about ? [] : (await db.prepare(`SELECT o.account, o.seen FROM members m JOIN chats f ON f.id = m.chat AND f.kind = 'pair' JOIN members n ON n.chat = m.chat AND n.account <> ?1 JOIN people o ON o.account = n.account AND o.about = 1 WHERE m.account = ?1 AND ${canChat('?1', 'o.account')}`).bind(me).all<{ account: string; seen: number | null }>()).results;
  if (!await sure(db, [here(db), db.prepare('UPDATE members SET here = ?3 WHERE chat = ?1 AND account = ?2').bind(chat, me, b.open ? now : null), moved ? db.prepare('UPDATE people SET seen = max(coalesce(seen, 0), ?2) WHERE account = ?1').bind(me, now) : null, ...(friends.length ? spread(db, 'person', me, null, { accounts: friends.map((f) => f.account) }) : [])])) throw notHere();
  heard(c, friends.filter((f) => (f.seen ?? 0) > now - ABOUT).map((f) => f.account));
  if (b.typing === undefined || !p.typing) return { ok: true };
  const { results } = await db.prepare(`SELECT o.account FROM members o JOIN people p ON p.account = o.account AND p.typing = 1 WHERE o.chat = ?1 AND o.account <> ?2 AND o.left IS NULL AND substr(o.account, 1, 4) <> 'old_' AND ${noBlock('o.account', '?2')} AND EXISTS (SELECT 1 FROM chats WHERE id = ?1 AND ended IS NULL)`).bind(chat, me).all<{ account: string }>();
  for (const o of results) c.touch(o.account, 'chat', undefined, { chat, who: me, typing: b.typing }); return { ok: true };
}

/** How it is for them alone. */
async function mine(c: C<'chat.mine'>): Promise<{ ok: true }> {
  const { env: { DB: db }, actor: { account: me }, params: { id: chat }, body: b } = c, now = +c.now, { mine: m } = await hadChat(db, me, chat);
  const quiet = b.quiet === undefined ? m.quiet : b.quiet === null ? null : b.quiet === 'always' ? ALWAYS_QUIET : ms(b.quiet), to = { pinned: b.pinned === undefined ? m.pinned : b.pinned ? m.pinned ?? now : null, quiet, only: b.only === undefined ? m.only : b.only, again: b.again === undefined ? m.again : Number(b.again) };
  if (to.pinned === m.pinned && to.quiet === m.quiet && to.only === m.only && to.again === m.again) return { ok: true };
  if (!await sure(db, [here(db), db.prepare('UPDATE members SET pinned = CASE WHEN ?3 THEN ?4 ELSE pinned END, quiet = CASE WHEN ?5 THEN ?6 ELSE quiet END, only = CASE WHEN ?7 THEN ?8 ELSE only END, again = CASE WHEN ?9 THEN ?10 ELSE again END WHERE chat = ?1 AND account = ?2')
    .bind(chat, me, b.pinned !== undefined, to.pinned, b.quiet !== undefined, to.quiet, b.only !== undefined, to.only, b.again !== undefined, to.again), ...spread(db, 'chat', chat, chat, { accounts: [me] })])) throw notHere();
  heard(c, [me]); return { ok: true };
}

export const readViews: Views<'chat.read' | 'chat.here' | 'chat.mine'> = { 'chat.read': read, 'chat.here': look, 'chat.mine': mine };
