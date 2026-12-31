// What every handler in Chat is made of: where chats live, who may see what, how a row becomes an answer, and the few writes
// that several of them make. A rule that more than one route keeps is here once, so that they can't come to disagree.
import { Refused, type AnswerOf, type ChatAsk, type ChatMe, type ChatNote, type ChatPerson, type ChatRow, type LaterRow, type MarkRow, type RouteName, type Said } from '@inflite/contract';
import { hashText, iso, newId, together, type Handlers } from '@inflite/server';
import { KEEPS, MB, MIN, mostOf, sentOn, type Env } from './env.ts';
import { spread, drop, type Whom } from './feed.ts';

type Statement = D1PreparedStatement; type Maybe = Statement | null | undefined | false;

/* ---- writing: one batch, that says what must still be so ---- */
/** In a batch: this must be so when the batch runs, or none of it happens. */
export const must = (db: D1Database, sql: string, ...v: unknown[]) => db.prepare(`INSERT INTO guard (ok) SELECT EXISTS (${sql})`).bind(...v);
/** A batch with `must` in it. False: something it relied on had changed. */
export const sure = async (db: D1Database, all: Maybe[]): Promise<boolean> => !!await surely(db, all);
/** The same, with what each statement answered. Null: something it relied on had changed. */
export async function surely<T = unknown>(db: D1Database, all: Maybe[]): Promise<D1Result<T>[] | null> {
  try { return await together(db, [...all, db.prepare('DELETE FROM guard')]) as D1Result<T>[]; } catch (e) { if (/\bstale\b/.test(String(e))) return null; throw e; }
}
/** Looks, and writes with what it saw still so. `f` gives null when that had changed by then, and it's looked at again, so that whoever
 *  asked is told what's so now and not that something went wrong. */
export async function again<T>(db: D1Database, f: () => Promise<T | null>): Promise<T> {
  for (let i = 0; i < 4; i++) { const got = await f(); if (got !== null) return got; }
  if ((await homeOf(db)).home !== 'here') throw notHere(); throw new Refused('busy');
}
export const parsed = <T>(s: string | null | undefined, or: T): T => { if (!s) return or; try { return JSON.parse(s) as T; } catch { return or; } };

/* ---- where chats live ---- */
export type Home = 'gen1' | 'here';
/** `been`: they've lived here, so what was said can be read, even if everyone's gone back since. */
export async function homeOf(db: D1Database): Promise<{ home: Home; been: boolean }> {
  const { results } = await db.prepare("SELECT k, v FROM facts WHERE k IN ('home', 'been')").all<{ k: string; v: string }>(), of = (k: string) => results.find((r) => r.k === k)?.v;
  const home = of('home') === 'here' ? 'here' : 'gen1'; return { home, been: home === 'here' || of('been') === '1' };
}
/** In every batch that says or tells something: chats live here at that moment. Nothing's written where nobody looks. */
export const here = (db: D1Database) => must(db, "SELECT 1 FROM facts WHERE k = 'home' AND v = 'here'");
/** The one way of moving everyone. */
export const goHome = (db: D1Database, home: Home): Statement[] => [db.prepare("INSERT INTO facts (k, v) VALUES ('home', ?1) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(home), ...(home === 'here' ? [db.prepare("INSERT INTO facts (k, v) VALUES ('been', '1') ON CONFLICT (k) DO UPDATE SET v = '1'")] : [])];
/** Answered wherever chats live. `chat.sync` says only so much until they've been here: it asks for itself. */
const ALWAYS = new Set<RouteName>(['chat.start', 'chat.sync', 'chat.held', 'chat.keep', 'chat.report', 'chat.reports', 'chat.report.done', 'chat.health', 'chat.enter', 'chat.pair', 'chat.knows', 'chat.known', 'chat.ties', 'chat.ties.told', 'chat.moving', 'chat.bring', 'chat.home', 'chat.stands', 'chat.export', 'chat.remove']);
/** Answered once they've been here, though everyone's gone back: reading what was said, and taking back what was to go later. */
const SINCE = new Set<RouteName>(['chat.older', 'chat.file.get', 'chat.picture.get', 'chat.room', 'chat.later.drop']);
export const notHere = () => new Refused('cannot', 'Chats haven’t moved here yet.');
/** Every handler, with that asked first, so that no file has to remember it. */
export const gated = (all: Handlers<'chat', Env>): Handlers<'chat', Env> => Object.fromEntries(Object.entries(all).map(([n, f]) => [n, ALWAYS.has(n as RouteName) ? f : async (c: { env: Env }) => {
  const { home, been } = await homeOf(c.env.DB); if (home !== 'here' && !(been && SINCE.has(n as RouteName))) throw notHere(); return (f as (c: unknown) => unknown)(c);
}])) as unknown as Handlers<'chat', Env>;

/* ---- rows ---- */
export interface PersonRow { account: string; name: string; handle: string | null; key: string | null; kem: string | null; gen1: string | null; receipts: number; hid: number | null; about: number; typing: number; notices: string; seen: number | null; seq: number; floor: number; made: number }
export interface ChatRec { id: string; kind: 'pair' | 'group'; pair: string | null; name: string | null; picture: string | null; runs: string | null; list: number; fade: 1 | 7 | 30 | null; fade_by: string | null; was: string | null; made: number; last: number; ended: number | null }
export interface MemberRow { chat: string; account: string; joined: number; left: number | null; read: number; read_on: number | null; got: number; pinned: number | null; quiet: number | null; only: 'named' | 'none' | null; again: number; here: number | null; told: number | null; owed: number | null; held: number; name: string | null }
export interface SaidRow { id: string; chat: string; by: string; at: number; form: 1 | 2 | 3; key: string | null; n: number; body: string | null; size: number; hash: string; edited: number | null; back: number | null; fade: 1 | 7 | 30 | null; named: string | null; answered: string | null; was: string | null; note: string | null }
export interface FileRow { id: string; chat: string; by: string; msg: string | null; size: number; hash: string; once: number; form: number; at: number; gone: number | null }
interface MarkRec { msg: string; by: string; chat: string; id: string; form: 1 | 2; key: string | null; body: string; was: string | null; at: number; wrap: string | null }
interface LaterRec { id: string; chat: string; due: number; key: string; body: string; wrap: string; files: string; stuck: LaterRow['stuck'] | null; version: number }

/** `members.quiet` at this is for good. */
export const ALWAYS_QUIET = 8.64e15;
/** Still in the older InFlite only. */
export const isOld = (account: string) => account.startsWith('old_');
/** Of the person `p`, in SQL: they've an account in the older InFlite and have never opened this one, though their chats may have been brought for them. Until they have, what they write is written there. */
export const NOT_COME = "(p.gen1 IS NOT NULL AND (p.seen IS NULL OR substr(p.account, 1, 4) = 'old_'))";
/** What two people have between them is under this, whichever of them asks. */
export const pairKey = (a: string, b: string) => a < b ? `${a} ${b}` : `${b} ${a}`;
export const otherOf = (pair: string | null, me: string) => { const [a, b] = (pair ?? '').split(' '); return a === me ? b! : a!; };
/** What a body's hash is, for telling the same message sent twice from another under its id. */
export const hashSaid = (body: string) => hashText(body);

/* ---- who may ---- */
/** Neither ?a nor ?b has blocked the other: two columns or values, put in as they are, never something someone sent. */
export const noBlock = (a: string, b: string) => `NOT EXISTS (SELECT 1 FROM blocks b WHERE (b."by" = ${a} AND b.who = ${b}) OR (b."by" = ${b} AND b.who = ${a}))`;
const PAIRED = (a: string, b: string) => `CASE WHEN ${a} < ${b} THEN ${a} || ' ' || ${b} ELSE ${b} || ' ' || ${a} END`;
/** These two can chat now: they've a chat of their own that hasn't ended, and no block. */
export const canChat = (a: string, b: string) => `(EXISTS (SELECT 1 FROM chats f WHERE f.pair = ${PAIRED(a, b)} AND f.ended IS NULL) AND ${noBlock(a, b)})`;
/** `s`, a row of `said`, is there for the account that `me` is: it was sent them, or it's a bare note from while they were in. */
export const sees = (me: string, s = 's') => `(EXISTS (SELECT 1 FROM wraps w WHERE w.msg = ${s}.id AND w.account = ${me}) OR (${s}.note IS NOT NULL AND ${s}.body IS NULL AND ${s}.back IS NULL AND EXISTS (SELECT 1 FROM members i WHERE i.chat = ${s}.chat AND i.account = ${me} AND ${s}."at" >= i.joined AND (i.left IS NULL OR ${s}."at" <= i.left))))`;
const gone = () => new Refused('not_found');
export interface Mine { chat: ChatRec; mine: MemberRow }
async function memberOf(db: D1Database, me: string, id: string): Promise<Mine | null> {
  const [c, m] = await db.batch([db.prepare('SELECT * FROM chats WHERE id = ?1').bind(id), db.prepare('SELECT * FROM members WHERE chat = ?1 AND account = ?2').bind(id, me)]);
  const chat = c!.results[0] as ChatRec | undefined, mine = m!.results[0] as MemberRow | undefined; return chat && mine ? { chat, mine } : null;
}
/** A chat they're in now. One they aren't in is refused just as one that never was. */
export async function inChat(db: D1Database, me: string, id: string): Promise<Mine> { const got = await memberOf(db, me, id); if (!got || got.mine.left !== null) throw gone(); return got; }
/** One they're in or were in, for reading what they had. */
export async function hadChat(db: D1Database, me: string, id: string): Promise<Mine> { const got = await memberOf(db, me, id); if (!got) throw gone(); return got; }
/** Something said that's there for them to see. */
export async function saidTo(db: D1Database, me: string, chat: string, msg: string): Promise<SaidRow> {
  const s = await db.prepare(`SELECT s.* FROM said s WHERE s.id = ?2 AND s.chat = ?3 AND ${sees('?1')}`).bind(me, msg, chat).first<SaidRow>(); if (!s) throw gone(); return s;
}
/** Whoever's in it now, for telling. */
export const membersOf = async (db: D1Database, chat: string) => (await db.prepare('SELECT account FROM members WHERE chat = ?1 AND left IS NULL ORDER BY joined, account').bind(chat).all<{ account: string }>()).results.map((r) => r.account);
/** Tells each of these people's devices that something in Chat changed for them. (Nobody's listening for someone who hasn't come across.) */
export const heard = (c: { touch(space: string, kind: 'chat'): void }, accounts: Iterable<string>) => { for (const a of new Set(accounts)) if (!isOld(a)) c.touch(a, 'chat'); };
/** And that whose photo they may see has changed with it (knows.ts), as their list of those has it. */
export const faces = (c: { touch(space: string, kind: 'photos'): void }, accounts: Iterable<string>) => { for (const a of new Set(accounts)) if (!isOld(a)) c.touch(a, 'photos'); };

/* ---- rows as they're answered ---- */
const ids = (all: string[] | null) => all && JSON.stringify(all), list = (n: number, col: string) => `(?${n} IS NULL OR ${col} IN (SELECT value FROM json_each(?${n})))`;
const NOTICES = { marks: false, asks: true, names: true };
export const noticesOf = (p: Pick<PersonRow, 'notices'>): ChatMe['notices'] => ({ ...NOTICES, ...parsed<Partial<ChatMe['notices']>>(p.notices, {}) });
export const personOf = (db: D1Database, account: string) => db.prepare('SELECT * FROM people WHERE account = ?1').bind(account).first<PersonRow>();
export const showMe = (p: PersonRow): ChatMe => ({ account: p.account, name: p.name, ...(p.handle ? { handle: p.handle } : {}), key: p.key, ...(p.key && p.kem ? { kem: p.kem } : {}), receipts: !!p.receipts, about: !!p.about, typing: !!p.typing, notices: noticesOf(p) });
/** These people as this one may see them: when they were last here only between two who can chat and both allow it, to the minute. */
export async function peopleFor(db: D1Database, me: string, accounts: string[]): Promise<ChatPerson[]> {
  if (!accounts.length) return [];
  const { results } = await db.prepare(`SELECT p.*, p.about AND (SELECT m.about FROM people m WHERE m.account = ?1) AND ${canChat('?1', 'p.account')} AS shows FROM people p WHERE p.account IN (SELECT value FROM json_each(?2)) ORDER BY p.account`).bind(me, JSON.stringify(accounts)).all<PersonRow & { shows: number }>();
  return results.map((p) => ({ account: p.account, name: p.name, ...(p.handle ? { handle: p.handle } : {}), key: p.key, ...(p.key && p.kem ? { kem: p.kem } : {}), ...(p.shows && p.seen ? { seen: iso(Math.floor(p.seen / MIN) * MIN) } : {}), came: !isOld(p.account) && !(p.gen1 && p.seen === null), ...(p.gen1 ? { gen1: p.gen1 } : {}) }));
}
/** Everyone whose name they need: in a chat while they were, or who wrote something there that they still have, or asked either way. (Someone who's come back
 *  into a group has only the latest time they joined, so when each was there doesn't say whose messages the other has.) */
export const peopleAround = async (db: D1Database, me: string) => (await db.prepare(`SELECT o.account FROM members m JOIN members o ON o.chat = m.chat AND ((m.left IS NULL OR o.joined <= m.left) AND (o.left IS NULL OR o.left >= m.joined) OR EXISTS (SELECT 1 FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?1 WHERE s.chat = m.chat AND s."by" = o.account)) WHERE m.account = ?1 UNION SELECT "to" FROM asks WHERE "by" = ?1 AND coalesce(no, 0) >= 0 UNION SELECT "by" FROM asks WHERE "to" = ?1 AND no IS NULL`).bind(me).all<{ account: string }>()).results.map((r) => r.account).filter((a) => a !== me);
/** Of `o`, someone else in a chat, as ?1 may see it: how far they've read, or across a block how far they had when it was made. (Left out, or going on, it'd tell of
 *  the block, or of them. One brought from the older Chat has nothing written down, and goes by what had been said.) `n`: which it is in blocks.reads. */
const upTo = (col: '"read"' | 'got', n: 0 | 1) => `min(o.${col}, coalesce((SELECT min(coalesce(json_extract(b.reads, '$."' || o.chat || '"[' || (CASE b."by" WHEN ?1 THEN ${n + 2} ELSE ${n} END) || ']'), (SELECT max(s."at") FROM said s WHERE s.chat = o.chat AND s."at" <= b."at"), o.joined))
  FROM blocks b WHERE (b."by" = ?1 AND b.who = o.account) OR (b."by" = o.account AND b.who = ?1)), o.${col})) AS ${col}`;
/** And when they had. (Across a block with nothing written down, it isn't said.) */
const THEN = `CASE WHEN ${noBlock('?1', 'o.account')} THEN o.read_on ELSE (SELECT json_extract(b.reads, '$."' || o.chat || '"[' || (CASE b."by" WHEN ?1 THEN 5 ELSE 4 END) || ']') FROM blocks b WHERE (b."by" = ?1 AND b.who = o.account) OR (b."by" = o.account AND b.who = ?1) ORDER BY b."at" LIMIT 1) END AS read_on`;
/** Their chats, or these of them, as they'd see each. When the others read only shows where both let it. One they've left is as it was
 *  then: what it's called since, who's come or gone and who's read what isn't theirs to know. */
export async function chatsFor(db: D1Database, me: string, only: string[] | null = null, now = Date.now()): Promise<ChatRow[]> {
  type Seen = ChatRec & { called: string | null; unread: number; newest: number | null };
  const [mine, all, us] = await db.batch([
    db.prepare(`SELECT c.*, m.joined, m.left, m."read", m.again, m.pinned, m.quiet, m.only, m.name AS called,
        (SELECT count(*) FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?1 WHERE s.chat = c.id AND s."at" > m."read" AND s."by" <> ?1 AND s.back IS NULL AND s.note IS NULL AND ${sentOn()} > ?3) AS unread,
        (SELECT s."at" FROM said s WHERE s.chat = c.id AND ${sees('?1')} ORDER BY s."at" DESC LIMIT 1) AS newest
      FROM members m JOIN chats c ON c.id = m.chat WHERE m.account = ?1 AND ${list(2, 'c.id')} ORDER BY coalesce(m.left, c.last) DESC, c.id`).bind(me, ids(only), now - KEEPS),
    db.prepare(`SELECT o.chat, o.account, o.joined, ${upTo('"read"', 0)}, ${upTo('got', 1)}, ${THEN}, p.receipts, m.left AS went FROM members m JOIN members o ON o.chat = m.chat AND CASE WHEN m.left IS NULL THEN o.left IS NULL ELSE o.joined <= m.left AND (o.left IS NULL OR o.left >= m.left) END LEFT JOIN people p ON p.account = o.account WHERE m.account = ?1 AND ${list(2, 'm.chat')} ORDER BY o.joined, o.account`).bind(me, ids(only)),
    db.prepare('SELECT receipts FROM people WHERE account = ?1').bind(me),
  ]);
  const says = !!(us!.results[0] as { receipts: number } | undefined)?.receipts, people = new Map<string, ChatRow['people']>();
  for (const o of all!.results as { chat: string; account: string; joined: number; read: number; got: number; read_on: number | null; receipts: number | null; went: number | null }[]) {
    const both = o.account === me || (says && !!o.receipts && o.went === null), to = people.get(o.chat) ?? people.set(o.chat, []).get(o.chat)!;
    to.push({ account: o.account, joined: iso(o.joined), ...(both && o.read ? { read: iso(o.read), /* (what was read in the older Chat since has nothing to say when) */ ...(o.read_on && o.read_on >= o.read ? { readOn: iso(o.read_on) } : {}) } : {}), ...(both && o.got ? { got: iso(o.got) } : {}) });
  }
  return (mine!.results as unknown as (Seen & Omit<MemberRow, 'name'>)[]).map((c) => c.left === null ? c : { ...c, name: c.called, picture: null, runs: null, list: 0, fade: null }).map((c) => ({
    id: c.id, kind: c.kind, ...(c.name ? { name: c.name } : {}), ...(c.picture ? { picture: c.picture } : {}), ...(c.runs ? { runs: c.runs } : {}), list: c.list, people: people.get(c.id) ?? [], ...(c.fade ? { fade: c.fade } : {}), ended: c.ended !== null,
    ...(c.left === null ? {} : { left: iso(c.left) }), ...(c.was ? { was: c.was } : {}), ...(c.newest ? { last: iso(c.newest) } : {}),
    mine: { read: iso(c.read), unread: c.left === null ? c.unread : 0, again: !!c.again, pinned: c.pinned !== null, ...(c.quiet !== null && c.quiet > now ? { quiet: c.quiet >= ALWAYS_QUIET ? 'always' as const : iso(c.quiet) } : {}), ...(c.only ? { only: c.only } : {}) },
  }));
}
/** One of them, which they're in or were in. */
export async function chatFor(db: D1Database, me: string, id: string): Promise<ChatRow> { const [c] = await chatsFor(db, me, [id]); if (!c) throw gone(); return c; }

/** Who's opened one that's to be seen once is told to whoever sent it. Anyone else hears only that they have themselves. */
const filesOf = async (db: D1Database, me: string, msgs: string[]) => {
  const { results } = await db.prepare(`SELECT f.*, (SELECT json_group_array(o.account) FROM opened o WHERE o.file = f.id AND ?2 IN (f."by", o.account)) AS seen FROM files f WHERE f.msg IN (SELECT value FROM json_each(?1)) ORDER BY f."at", f.id`).bind(JSON.stringify(msgs), me).all<FileRow & { seen: string }>();
  const out = new Map<string, Said['files']>(); for (const f of results) (out.get(f.msg!) ?? out.set(f.msg!, []).get(f.msg!)!).push({ id: f.id, size: f.size, once: !!f.once, opened: parsed<string[]>(f.seen, []), gone: f.gone !== null }); return out;
};
/** What's been said that they may see and `where` is true of (`s` is the row; its values from ?2), in the order given. Everything
 *  that answers a message comes through here, so who may see one is said once.
 *  `readOn` of one of theirs: when the last of the others read it, if they all have, nobody hides it, none of them did across a block, and it wasn't since they left. Of anyone else's: when they did. */
export async function saidFor(db: D1Database, me: string, where: string, v: unknown[], order = 's."at"', limit = 500): Promise<Said[]> {
  const { results } = await db.prepare(`SELECT s.*, w.box, CASE WHEN s."by" <> ?1 THEN w.read_on ELSE (SELECT CASE WHEN count(*) = count(o.read_on) AND min(p.receipts) = 1 AND min(NOT EXISTS (SELECT 1 FROM blocks b WHERE b."at" < o.read_on AND ((b."by" = ?1 AND b.who = o.account) OR (b."by" = o.account AND b.who = ?1)))) AND max(o.read_on) <= coalesce((SELECT i.left FROM members i WHERE i.chat = s.chat AND i.account = ?1), 9e15) THEN max(o.read_on) END FROM wraps o JOIN people p ON p.account IN (o.account, ?1) WHERE o.msg = s.id AND o.account <> ?1) END AS read_on
    FROM said s LEFT JOIN wraps w ON w.msg = s.id AND w.account = ?1 WHERE ${sees('?1')} AND (${where}) ORDER BY ${order} LIMIT ${Math.floor(limit)}`).bind(me, ...v).all<SaidRow & { box: string | null; read_on: number | null }>();
  const files = results.length ? await filesOf(db, me, results.map((s) => s.id)) : new Map<string, Said['files']>();
  return results.map((s) => ({
    id: s.id, chat: s.chat, by: s.by, at: iso(s.at), form: s.form, ...(s.key ? { key: s.key } : {}), n: s.n, ...(s.body === null ? {} : { body: s.body }), ...(s.box ? { wrap: s.box } : {}), ...(s.edited ? { edited: iso(s.edited) } : {}), ...(s.back === null ? {} : { back: true as const }),
    ...(s.fade ? { fade: s.fade } : {}), ...(s.read_on ? { readOn: iso(s.read_on) } : {}), ...(s.named ? { named: parsed<string[]>(s.named, []) } : {}), ...(s.was ? { was: parsed<Said['was']>(s.was, undefined) } : {}), ...(s.note ? { note: parsed<ChatNote | undefined>(s.note, undefined) } : {}), files: files.get(s.id) ?? [],
  }));
}
/** The marks on these messages that they may see: `where` as above, with `k` the mark. One of ours with no key for them is one they had and have
 *  no more (marks.ts), so to them it's been taken off. */
export async function marksFor(db: D1Database, me: string, where: string, v: unknown[]): Promise<MarkRow[]> {
  const { results } = await db.prepare(`SELECT k.msg, k."by", k.chat, k.id, k.form, k."key", k.body, k.was, k."at", j.value AS wrap FROM marks k JOIN json_each(k.wraps) j ON j.key = ?1 JOIN said s ON s.id = k.msg WHERE ${sees('?1')} AND (${where}) ORDER BY k."at", k.id`).bind(me, ...v).all<MarkRec>();
  return results.map((k) => ({ msg: k.msg, chat: k.chat, by: k.by, id: k.id, form: k.form, ...(k.key ? { key: k.key } : {}), body: k.form === 2 && !k.wrap ? '' : k.body, ...(k.wrap ? { wrap: k.wrap } : {}), ...(k.was ? { was: parsed<MarkRow['was']>(k.was, undefined) } : {}), at: iso(k.at) }));
}
export const marksOn = (db: D1Database, me: string, msgs: string[]) => msgs.length ? marksFor(db, me, 'k.msg IN (SELECT value FROM json_each(?2))', [JSON.stringify(msgs)]) : Promise.resolve([]);
/** What they've written to go later: theirs alone. */
export async function laterFor(db: D1Database, me: string, only: string[] | null = null): Promise<LaterRow[]> {
  const { results } = await db.prepare(`SELECT l.*, (SELECT value FROM json_each(l.wraps) WHERE key = ?1) AS wrap FROM later l WHERE l."by" = ?1 AND ${list(2, 'l.id')} ORDER BY l.due, l.id`).bind(me, ids(only)).all<LaterRec>();
  return results.map((l) => ({ id: l.id, chat: l.chat, due: iso(l.due), key: l.key, body: l.body, wrap: l.wrap, files: parsed<string[]>(l.files, []), ...(l.stuck ? { stuck: l.stuck } : {}), version: l.version }));
}
/** Who's asked them, and whom they've asked. Someone who's been told no isn't told so: theirs goes on waiting, until they take it back. The no
 *  outlasts that, as `no` below nothing (asks.ts), and it's in nobody's list. */
export async function asksFor(db: D1Database, me: string, only: string[] | null = null): Promise<ChatAsk[]> {
  const { results } = await db.prepare(`SELECT a.id, a."by", a."to", a."at" FROM asks a WHERE ((a."by" = ?1 AND coalesce(a.no, 0) >= 0) OR (a."to" = ?1 AND a.no IS NULL AND ${noBlock('a."by"', 'a."to"')})) AND ${list(2, 'a.id')} ORDER BY a."at", a.id`).bind(me, ids(only)).all<{ id: string; by: string; to: string; at: number }>();
  const people = new Map((await peopleFor(db, me, results.map((a) => a.by === me ? a.to : a.by))).map((p) => [p.account, p]));
  return results.flatMap((a) => { const who = people.get(a.by === me ? a.to : a.by); return who ? [{ id: a.id, who, at: iso(a.at), dir: a.by === me ? 'out' as const : 'in' as const }] : []; });
}
export const keptFor = async (db: D1Database, me: string, only: string[] | null = null): Promise<AnswerOf<'chat.sync'>['kept']> => (await db.prepare(`SELECT name, box, version FROM kept WHERE account = ?1 AND ${list(2, 'name')} ORDER BY name`).bind(me, ids(only)).all<{ name: string; box: string; version: number }>()).results;

/* ---- the most there may be ---- */
/** In a day. `words` and `files` are in bytes. */
export const DAILY = { said: 3000, marks: 3000, filed: 300, asks: 40, reports: 20, words: 20 * MB, files: 2048 * MB } as const;
export type Counted = keyof typeof DAILY;
/** Groups each, chats waiting to be answered, and messages waiting to go later. */
export const MOST = { groups: 100, asks: 50, later: 200 } as const;
export const dayOf = (now: number) => iso(now).slice(0, 10);
const NOTHING = "SELECT 'x'";
/** So many more today, in the batch with what's counted: too many, and none of it happens. */
export const counted = (db: D1Database, account: string, what: Counted, n: number, now: number): Statement[] => [
  must(db, `${NOTHING} WHERE coalesce((SELECT n FROM counts WHERE account = ?1 AND what = ?2 AND day = ?3), 0) + ?4 <= ?5`, account, what, dayOf(now), n, DAILY[what]),
  db.prepare('INSERT INTO counts (account, what, day, n) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (account, what, day) DO UPDATE SET n = n + excluded.n').bind(account, what, dayOf(now), n),
];
type Size = { words?: number; files?: number };
/** There's room for this much more of theirs, or none of the batch happens. (What's copied from the first generation is never refused.) */
export const fits = (env: Env, account: string, z: Size): Statement => { const most = mostOf(env); return must(env.DB, `${NOTHING} WHERE coalesce((SELECT words FROM room WHERE account = ?1), 0) + ?2 <= ?3 AND coalesce((SELECT files FROM room WHERE account = ?1), 0) + ?4 <= ?5`, account, z.words ?? 0, z.words ? most.words : Number.MAX_SAFE_INTEGER, z.files ?? 0, z.files ? most.files : Number.MAX_SAFE_INTEGER); };
/** So much more, or less, of someone's room is filled: in the batch with what it counts. */
export const filled = (db: D1Database, account: string, z: Size): Statement => db.prepare('INSERT INTO room (account, words, files) VALUES (?1, max(0, ?2), max(0, ?3)) ON CONFLICT (account) DO UPDATE SET words = max(0, words + ?2), files = max(0, files + ?3)').bind(account, z.words ?? 0, z.files ?? 0);
/** What a body takes with its wraps, as `said.size` and `room` have it; a mark's is the same, by MARK_SIZE. */
export const sizeOf = (body: string | null, wraps: Record<string, string> = {}) => (body?.length ?? 0) + Object.values(wraps).reduce((n, w) => n + w.length, 0);
export const MARK_SIZE = 'length(body) + (SELECT coalesce(sum(length(j.value)), 0) FROM json_each(wraps) j)';
/** Someone's room counted afresh from what's there, in case a sum was ever wrong. */
export const recount = (db: D1Database, account: string, now: number): Statement => db.prepare(`INSERT INTO room (account, words, files, looked) SELECT ?1,
  (SELECT coalesce(sum(size), 0) FROM said WHERE "by" = ?1) + (SELECT coalesce(sum(${MARK_SIZE}), 0) FROM marks WHERE "by" = ?1), (SELECT coalesce(sum(size), 0) FROM files WHERE "by" = ?1 AND gone IS NULL), ?2 WHERE true
  ON CONFLICT (account) DO UPDATE SET words = excluded.words, files = excluded.files, looked = excluded.looked`).bind(account, dayOf(now));
/** After a batch that said no: which of these it was, in its own words. Nothing's thrown if it was none of them. */
export async function whyFull(env: Env, account: string, a: { counts?: Partial<Record<Counted, number>>; room?: Size }, now: number): Promise<void> {
  const most = mostOf(env), [r, c] = await env.DB.batch([env.DB.prepare('SELECT words, files FROM room WHERE account = ?1').bind(account), env.DB.prepare('SELECT what, n FROM counts WHERE account = ?1 AND day = ?2').bind(account, dayOf(now))]);
  const room = (r!.results[0] ?? { words: 0, files: 0 }) as { words: number; files: number }, had = new Map((c!.results as { what: string; n: number }[]).map((x) => [x.what, x.n]));
  if ((['words', 'files'] as const).some((k) => a.room?.[k] && room[k] + a.room[k] > most[k])) throw new Refused('too_big', 'Your chats have filled their room. Delete some photos or files first.');
  if (Object.entries(a.counts ?? {}).some(([k, n]) => (had.get(k) ?? 0) + n > DAILY[k as Counted])) throw new Refused('cannot', 'That’s all for today. Try again tomorrow.');
}

/* ---- the writes that several make ---- */
/** What core has to know of these two, worked out from what's so now: last in any batch that makes or ends a friendship or a block. One row
 *  each way, and nothing's written where nothing's different. */
export const tie = (db: D1Database, a: string, b: string, now: number): Statement[] => [[a, b], [b, a]].map(([x, y]) => db.prepare(`INSERT INTO ties (account, other, friends, blocked, "at") SELECT ?1, ?2, EXISTS (SELECT 1 FROM chats WHERE pair = ?3 AND ended IS NULL), EXISTS (SELECT 1 FROM blocks WHERE "by" = ?1 AND who = ?2), ?4 WHERE true
  ON CONFLICT (account, other) DO UPDATE SET friends = excluded.friends, blocked = excluded.blocked, "at" = max(excluded."at", ties."at" + 1), told = NULL WHERE ties.friends <> excluded.friends OR ties.blocked <> excluded.blocked`).bind(x!, y!, pairKey(a, b), now));
/** Still to be done in the first generation as this person, when they've an account there: move/bring.ts does it, and takes the row away.
 *  Lifting a block takes the place of one that hasn't been made there yet, and the other way round. An ending stands beside either. */
export const owe = (db: D1Database, by: string, who: string, what: 'block' | 'unblock' | 'end', now: number): Statement[] => [
  ...(what === 'end' ? [] : [db.prepare(`DELETE FROM to_gen1 WHERE "by" = ?1 AND who = ?2 AND what = ?3`).bind(by, who, what === 'block' ? 'unblock' : 'block')]),
  db.prepare(`INSERT INTO to_gen1 ("by", who, what, "at") SELECT ?1, ?2, ?3, ?4 WHERE (SELECT count(*) FROM people WHERE account IN (?1, ?2) AND gen1 IS NOT NULL) = 2 ON CONFLICT ("by", who, what) DO UPDATE SET "at" = excluded."at"`).bind(by, who, what, now),
];
/** The answers kept for a call that's sent twice (once.ts) have what was said in them. In any batch that takes some of someone's away,
 *  so that it's gone from there too: what they ask again is known by the id their device gave it. */
export const unsaid = (db: D1Database, account: string): Statement => db.prepare("DELETE FROM once WHERE account = ?1 AND reply IS NOT NULL AND route IN ('chat.say', 'chat.edit', 'chat.later.put')").bind(account);

/** Puts something in a chat: said, or a note of what happened. Its place is after everything there. The caller's `must`s come first in the
 *  batch, and it's told to everyone who has a wrap, or for a bare note to whoever's in the chat once it's in. */
export function put(db: D1Database, m: { id: string; chat: string; by: string; now: number; form?: 2 | 3; key?: string | null; body?: string | null; hash?: string; wraps?: Record<string, string>; named?: string[]; answered?: string; note?: ChatNote }): Statement[] {
  const wraps = m.wraps ?? {}, size = sizeOf(m.body ?? null, wraps), whom: Whom = m.body ? { msg: m.id } : { chat: m.chat };
  return [
    db.prepare('UPDATE chats SET last = max(?2, last + 1) WHERE id = ?1').bind(m.chat, m.now),
    db.prepare(`INSERT INTO said (id, chat, "by", "at", form, "key", body, size, hash, fade, named, note, answered) SELECT ?1, id, ?3, last, ?4, ?5, ?6, ?7, ?8, CASE WHEN ?10 IS NULL THEN fade END, ?9, ?10, ?11 FROM chats WHERE id = ?2`)
      .bind(m.id, m.chat, m.by, m.form ?? 2, m.key ?? null, m.body ?? null, size, m.hash ?? '', m.named?.length ? JSON.stringify(m.named) : null, m.note ? JSON.stringify(m.note) : null, m.answered ?? null),
    // (someone who's blocked the writer, or been blocked by them, isn't sent what's said. A group's own list still reaches everyone in it, or it would look tampered with)
    m.body ? db.prepare(`INSERT INTO wraps (msg, account, box) SELECT ?1, w.key, w.value FROM json_each(?2) w WHERE ?3 OR ${noBlock('w.key', '?4')}`).bind(m.id, JSON.stringify(wraps), m.note ? 1 : 0, m.by) : null,
    size ? filled(db, m.by, { words: size }) : null, ...spread(db, 'said', m.id, m.chat, whom),
  ].filter((x): x is Statement => !!x);
}
/** A bare note: something the service itself has to say happened. */
export const note = (db: D1Database, chat: string, by: string, what: ChatNote, now: number) => put(db, { id: newId('msg'), chat, by, now, note: what });

/** They're out of it, from the last thing put in it: straight after the note that says so, which is the last they see. */
export const leave = (db: D1Database, chat: string, account: string): Statement => db.prepare('UPDATE members SET (left, name) = (SELECT last, name FROM chats WHERE id = ?1), here = NULL, owed = NULL, held = 0 WHERE chat = ?1 AND account = ?2 AND left IS NULL').bind(chat, account);

/** Makes these two friends: their chat, made or taken up again, both ways told, anything asked between them answered. `more` goes in the same
 *  batch. Null: they can't be (one isn't here, or has blocked the other), or `more` refused. */
export async function befriend(db: D1Database, a: string, b: string, now: number, more: Maybe[] = []): Promise<string | null> {
  if (a === b) return null; const pair = pairKey(a, b), both = { accounts: [a, b] }, between = '("by" = ?1 AND "to" = ?2) OR ("by" = ?2 AND "to" = ?1)', CHAT = '(SELECT id FROM chats WHERE pair = ?3)', ASKS = `(SELECT json_group_array(id) FROM (SELECT id FROM asks WHERE ${between} ORDER BY id))`;
  const look = async () => (await db.prepare(`SELECT ${CHAT} AS chat, ${ASKS} AS asks`).bind(a, b, pair).first<{ chat: string | null; asks: string }>())!; let had = await look();
  for (let tries = 0; tries < 3; tries++) {
    const id = had.chat ?? newId('cht'), ok = await sure(db, [
      must(db, `${NOTHING} WHERE (SELECT count(*) FROM people WHERE account IN (?1, ?2)) = 2 AND ${noBlock('?1', '?2')}`, a, b), ...more,
      // (the other of them, doing the same this moment, may have made it first, or just asked)
      must(db, `${NOTHING} WHERE ${CHAT} IS ?4 AND ${ASKS} = ?5`, a, b, pair, had.chat, had.asks),
      db.prepare("INSERT INTO chats (id, kind, pair, made, last) VALUES (?1, 'pair', ?2, ?3, ?3) ON CONFLICT (id) DO UPDATE SET ended = NULL").bind(id, pair, now),
      db.prepare('INSERT INTO members (chat, account, joined, "read") SELECT ?1, value, ?3, ?3 FROM json_each(?2) WHERE true ON CONFLICT (chat, account) DO NOTHING').bind(id, JSON.stringify([a, b]), now),
      ...drop(db, 'ask', parsed<string[]>(had.asks, []), null, both, now), db.prepare(`DELETE FROM asks WHERE ${between}`).bind(a, b),
      // (an ending that never got to the older Chat isn't wanted there now)
      db.prepare(`DELETE FROM to_gen1 WHERE what = 'end' AND (("by" = ?1 AND who = ?2) OR ("by" = ?2 AND who = ?1))`).bind(a, b),
      ...spread(db, 'chat', id, id, both), ...spread(db, 'person', b, null, { accounts: [a] }), ...spread(db, 'person', a, null, { accounts: [b] }), ...tie(db, a, b, now),
    ]);
    if (ok) return id; const was = had; had = await look(); if (had.chat === was.chat && had.asks === was.asks) return null;
  }
  return null;
}
