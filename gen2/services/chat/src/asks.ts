// Asking someone to chat, and links that ask for you. Being blocked, told no and not being there all look the same to whoever asks:
// they're told it's been asked, and theirs goes on waiting for as long as they leave it.
//
// `asks.no`: none while it's waiting; when it was turned down; or the same below nothing, once it's been taken back since. A no
// lasts thirty days whatever the one who asked does, so that taking it back and asking again doesn't get round it.
import { Refused, type AnswerOf } from '@inflite/contract';
import { hashText, iso, newId, secret } from '@inflite/server';
import { DAY, type C, type Views } from './env.ts';
import { drop, spread } from './feed.ts';
import { MOST, again, asksFor, befriend, canChat, chatFor, counted, faces, heard, here, homeOf, must, noBlock, pairKey, peopleAround, personOf, sure, whyFull } from './store.ts';
import { tellOf, type Notice } from './tell.ts';

type Row = { id: string; no: number | null };
const NO = 30 * DAY, WEEK = 7 * DAY, LINKS = 5, done = { ok: true as const };
const USED = 'This link has been used, or has run out. Ask for another.', ANSWERED = 'They’ve taken it back, or it’s been answered already.';
const mine = () => new Refused('cannot', 'You’ve blocked them. Unblock them first, in Settings.');
/** As someone types it: with an @ or without. */
const asHandle = (s: string) => s.trim().replace(/^@/, '');
const byHandle = async (db: D1Database, h: string) => await db.prepare('SELECT account, name, handle FROM people WHERE handle = ?1').bind(asHandle(h)).first<{ account: string; name: string; handle: string }>();
export const isBlocked = async (db: D1Database, by: string, who: string) => !!await db.prepare('SELECT 1 AS x FROM blocks WHERE "by" = ?1 AND who = ?2').bind(by, who).first();
const askOf = (db: D1Database, by: string, to: string) => db.prepare('SELECT id, no FROM asks WHERE "by" = ?1 AND "to" = ?2').bind(by, to).first<Row>();
const still = (db: D1Database, a: Row) => must(db, 'SELECT 1 FROM asks WHERE id = ?1 AND no IS ?2', a.id, a.no);
/** What `by` asked of `to` is turned down. Only whoever was asked hears of it. */
export async function turnDown(db: D1Database, by: string, to: string, now: number): Promise<D1PreparedStatement[]> { const a = await askOf(db, by, to); return a && a.no === null ? turned(db, a, to, now) : []; }
const turned = (db: D1Database, a: Row, to: string, now: number) => [still(db, a), db.prepare('UPDATE asks SET no = ?2 WHERE id = ?1').bind(a.id, now), ...drop(db, 'ask', a.id, null, { accounts: [to] }, now)];
/** What `by` asked of `to` is taken back. One that's been turned down goes from their list, and the no stands. */
export async function takeBack(db: D1Database, by: string, to: string, now: number): Promise<D1PreparedStatement[]> { const a = await askOf(db, by, to); return a && (a.no ?? 0) >= 0 ? taken(db, a, by, to, now) : []; }
const taken = (db: D1Database, a: Row, by: string, to: string, now: number) => [still(db, a), a.no === null ? db.prepare('DELETE FROM asks WHERE id = ?1').bind(a.id) : db.prepare('UPDATE asks SET no = -no WHERE id = ?1').bind(a.id), ...drop(db, 'ask', a.id, null, { accounts: a.no === null ? [by, to] : [by] }, now)];

type Asked = AnswerOf<'chat.ask'>;
/** Tells them, if there's anything they want telling. */
export const say = (c: { tell(n: Notice): void }, n: Notice | null) => { if (n) c.tell(n); };
/** They can chat now: both hear of it, and `them` is told. */
async function friends(c: C<'chat.ask'> | C<'chat.answer'>, chat: string, them: string) { const { env, actor } = c; heard(c, [actor.account, them]); say(c, await tellOf(env.DB, them, { is: 'yes', by: actor.account, chat })); return chatFor(env.DB, actor.account, chat); }
/** Someone who's got a link has been asked by whoever made it, so it's a yes. It's used up with that, and not by two at once. */
async function byLink(c: C<'chat.ask'>, code: string): Promise<Asked> {
  const db = c.env.DB, me = c.actor.account, now = c.now.getTime(), hash = await hashText(code), l = await linkOf(db, hash, me, now), LIVE = 'SELECT 1 FROM links WHERE hash = ?1 AND until > ?2';
  if (l.by === me) throw new Refused('cannot', 'This is your own link. Send it to a friend.'); if (await isBlocked(db, me, l.by)) throw mine(); if (l.chat) return { state: 'friends', chat: await chatFor(db, me, l.chat) };
  const chat = await befriend(db, me, l.by, now, [here(db), must(db, LIVE, hash, now), db.prepare('DELETE FROM links WHERE hash = ?1').bind(hash)]); if (!chat) throw new Refused('not_found', USED);
  return { state: 'friends', chat: await friends(c, chat, l.by) };
}
/** Whose a link is, and the chat they have if there's one. A block by whoever made it is a link that isn't there. */
async function linkOf(db: D1Database, hash: string, me: string, now: number) {
  const l = await db.prepare(`SELECT l."by", p.name, (SELECT id FROM chats c WHERE c.pair = CASE WHEN l."by" < ?2 THEN l."by" || ' ' || ?2 ELSE ?2 || ' ' || l."by" END AND c.ended IS NULL) AS chat FROM links l JOIN people p ON p.account = l."by" WHERE l.hash = ?1 AND l.until > ?3 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b."by" = l."by" AND b.who = ?2)`).bind(hash, me, now).first<{ by: string; name: string; chat: string | null }>();
  if (!l) throw new Refused('not_found', USED); return l;
}
/** Asks somebody, or doesn't, and answers the same either way. */
async function askThem(c: C<'chat.ask'>, account: string | undefined, handle: string | undefined): Promise<Asked> {
  const db = c.env.DB, me = c.actor.account, now = c.now.getTime(), them = account !== undefined ? await personOf(db, account) : await byHandle(db, handle ?? ''), who = them?.account;
  if (who === me) throw new Refused('cannot', 'That’s you.'); if (who && await isBlocked(db, me, who)) throw mine();
  return again<Asked>(db, async () => {
    const s = who ? await db.prepare(`SELECT ${canChat('?1', '?2')} AS friends, (SELECT id FROM chats WHERE pair = CASE WHEN ?1 < ?2 THEN ?1 || ' ' || ?2 ELSE ?2 || ' ' || ?1 END) AS chat, ${noBlock('?1', '?2')} AS free, EXISTS (SELECT 1 FROM asks WHERE "by" = ?2 AND "to" = ?1 AND coalesce(no, 0) >= 0) AS wants`).bind(me, who).first<{ friends: number; chat: string | null; free: number; wants: number }>() : null;
    if (who && s?.friends) return { state: 'friends', chat: await chatFor(db, me, s.chat!) };
    // (they've asked too, and may have been told no since: they still want to)
    if (who && s?.free && s.wants) { const chat = await befriend(db, me, who, now, [here(db), must(db, 'SELECT 1 FROM asks WHERE "by" = ?2 AND "to" = ?1 AND coalesce(no, 0) >= 0', me, who)]); return chat ? { state: 'friends', chat: await friends(c, chat, who) } : null; }
    const had = who ? await askOf(db, me, who) : null, waits = !!had && (had.no ?? 0) >= 0, open = !had || (had.no !== null && Math.abs(had.no) <= now - NO);
    // Somebody it doesn't reach, for a block, is in the list of who's been asked if that's someone they can see is there, or its not
    // being there would say why. By a name alone it's as if nobody goes by it, which is what looking for them says too.
    const reaches = !!s?.free, listed = !!who && (reaches || account !== undefined || (await peopleAround(db, me)).includes(who)), makes = listed && reaches && open, shows = listed && !waits;
    // (in their own list it's as it was if it's there, and new if it isn't, or how it changed would say that it had been turned down)
    const id = waits ? had.id : newId('ask'), hear = [...waits || !listed ? [] : [me], ...makes ? [who!] : []];
    const ok = await sure(db, [
      here(db), ...counted(db, me, 'asks', 1, now), waits ? null : must(db, `SELECT 1 WHERE (SELECT count(*) FROM asks WHERE "by" = ?1 AND coalesce(no, 0) >= 0) < ?2`, me, MOST.asks),
      // (as it was looked at: neither's blocked the other since, nor asked)
      ...(who ? [must(db, `SELECT 1 WHERE ${noBlock('?1', '?2')} = ?3 AND (?3 = 0 OR NOT EXISTS (SELECT 1 FROM asks WHERE "by" = ?2 AND "to" = ?1 AND coalesce(no, 0) >= 0))`, me, who, Number(reaches)), had ? still(db, had) : must(db, 'SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM asks WHERE "by" = ?1 AND "to" = ?2)', me, who)] : []),
      makes ? db.prepare('INSERT INTO asks (id, "by", "to", "at") VALUES (?1, ?2, ?3, ?4) ON CONFLICT ("by", "to") DO UPDATE SET id = excluded.id, "at" = CASE WHEN no > 0 THEN "at" ELSE excluded."at" END, no = NULL').bind(id, me, who!, now)
        : shows ? db.prepare('INSERT INTO asks (id, "by", "to", "at", no) VALUES (?1, ?2, ?3, ?4, ?4) ON CONFLICT ("by", "to") DO UPDATE SET id = excluded.id, "at" = excluded."at", no = abs(no)').bind(id, me, who!, now) : null,
      ...(hear.length ? spread(db, 'ask', id, null, { accounts: hear }) : []),
    ]);
    if (!ok) { await whyFull(c.env, me, { counts: { asks: 1 } }, now); if (!waits && (await asksFor(db, me)).filter((a) => a.dir === 'out').length >= MOST.asks) throw new Refused('cannot', `${MOST.asks} people haven’t answered you yet. Take one back first.`); return null; }
    heard(c, hear); if (makes) faces(c, [who!]); if (makes) say(c, await tellOf(db, who!, { is: 'ask', by: me })); return { state: 'asked' };
  });
}

export const askViews: Views<'chat.find' | 'chat.ask' | 'chat.answer' | 'chat.unask' | 'chat.link' | 'chat.link.read' | 'chat.pair'> = {
  async 'chat.find'(c: C<'chat.find'>) {
    const db = c.env.DB, me = c.actor.account, p = await byHandle(db, c.body.handle); if (!p) return null;
    return p.account === me || await db.prepare(`SELECT 1 AS x WHERE ${noBlock('?1', '?2')}`).bind(me, p.account).first() ? p : null;
  },
  'chat.ask': (c: C<'chat.ask'>) => c.body.code !== undefined ? byLink(c, c.body.code) : askThem(c, c.body.account, c.body.handle),
  async 'chat.answer'(c: C<'chat.answer'>) {
    const db = c.env.DB, me = c.actor.account, now = c.now.getTime(), id = c.params.id;
    return again(db, async () => {
      const a = await db.prepare(`SELECT id, no, "by" FROM asks a WHERE id = ?1 AND "to" = ?2 AND no IS NULL AND ${noBlock('a."by"', 'a."to"')}`).bind(id, me).first<Row & { by: string }>(); if (!a) throw new Refused('not_found', ANSWERED);
      if (c.body.yes) { const chat = await befriend(db, me, a.by, now, [here(db), still(db, a)]); return chat ? { chat: await friends(c, chat, a.by) } : null; }
      if (!await sure(db, [here(db), ...turned(db, a, me, now)])) return null; heard(c, [me]); faces(c, [me]); return {};
    });
  },
  async 'chat.unask'(c: C<'chat.unask'>) {
    const db = c.env.DB, me = c.actor.account, now = c.now.getTime(), id = c.params.id;
    return again(db, async () => {
      const a = await db.prepare('SELECT id, no, "to" FROM asks WHERE id = ?1 AND "by" = ?2 AND coalesce(no, 0) >= 0').bind(id, me).first<Row & { to: string }>(); if (!a) throw new Refused('not_found', 'They’ve answered, or you’ve taken it back already.');
      if (!await sure(db, [here(db), ...taken(db, a, me, a.to, now)])) return null; heard(c, a.no === null ? [me, a.to] : [me]); if (a.no === null) faces(c, [a.to]); return done;
    });
  },
  // (kept only as what it comes to, so nobody who reads the database could use one. What's after # is never sent to a server or logged)
  async 'chat.link'(c: C<'chat.link'>) {
    const db = c.env.DB, me = c.actor.account, now = c.now.getTime(), code = secret(24), until = now + WEEK, hash = await hashText(code);
    return again(db, async () => {
      if ((await db.prepare('SELECT count(*) AS n FROM links WHERE "by" = ?1 AND until > ?2').bind(me, now).first<number>('n'))! >= LINKS) throw new Refused('cannot', 'Five of your links haven’t been used yet. Send one of those, or wait: each runs out after a week.');
      const ok = await sure(db, [here(db), db.prepare('DELETE FROM links WHERE "by" = ?1 AND until <= ?2').bind(me, now), must(db, 'SELECT 1 WHERE (SELECT count(*) FROM links WHERE "by" = ?1) < ?2', me, LINKS), db.prepare('INSERT INTO links (hash, "by", until) VALUES (?1, ?2, ?3)').bind(hash, me, until)]);
      return ok ? { url: `${c.origin}/people/ask#${code}`, until: iso(until) } : null;
    });
  },
  async 'chat.link.read'(c: C<'chat.link.read'>) { const l = await linkOf(c.env.DB, await hashText(c.body.code), c.actor.account, c.now.getTime()); return { account: l.by, name: l.name }; },
  // (someone who came by another's invitation. It may be before chats live here, so nobody's told until they do)
  async 'chat.pair'(c: C<'chat.pair'>) {
    const db = c.env.DB, me = c.actor.account, now = c.now.getTime();
    // (asked again, as the first time may have stopped before this. One of them has ended it since)
    if (c.body.again && await db.prepare('SELECT 1 FROM chats WHERE pair = ?1 AND ended > ?2').bind(pairKey(me, c.body.other), now - 36e5).first()) throw new Refused('cannot', 'They can’t chat.');
    const chat = await befriend(db, me, c.body.other, now); if (!chat) throw new Refused('cannot', 'They can’t chat.');
    heard(c, [me, c.body.other]); if ((await homeOf(db)).home === 'here') say(c, await tellOf(db, c.body.other, { is: 'yes', by: me, chat })); return { chat };
  },
};
