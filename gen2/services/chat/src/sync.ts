// What a device asks to be right again: what's changed since, or all of it. A page never parts one thing.
//
// A row in the feed says only that something changed. What it is now is read afresh, so a thing that changed ten times is sent
// once, as it is. A message brings every mark there is on it and its chat's own row (what's unread there and what's newest change
// with it), and something that happened in a chat brings everyone's names. What was changed and isn't theirs to see any more is
// `out`. So following the numbers always comes to the same as asking for everything.
import type { AnswerOf, MarkRow, Said } from '@inflite/contract';
import { ms } from '@inflite/server';
import { MB, type C, type Views } from './env.ts';
import { changes, goneOf } from './feed.ts';
import { asksFor, chatsFor, hadChat, homeOf, keptFor, laterFor, marksFor, marksOn, peopleAround, peopleFor, personOf, saidFor, sees, showMe } from './store.ts';

type Sync = AnswerOf<'chat.sync'>; type Heavy = { id: string; big: number };
/** With no `since`: this many of the newest chats come with this many of their newest messages. */
const CHATS = 20, NEWEST = 40;
/** About as much as is worth waiting for at once: a page stops here, however few that is. */
const PAGE = 2 * MB, WHOLE = 4 * MB;
const nothing = (): Pick<Sync, 'chats' | 'people' | 'said' | 'marks' | 'asks' | 'later' | 'kept' | 'out'> => ({ chats: [], people: [], said: [], marks: [], asks: [], later: [], kept: [], out: { chats: [], said: [], asks: [], later: [] } });
/** How big a message is with the marks on it (`s`). */
const BIG = `length(coalesce(s.body, '')) + coalesce((SELECT sum(length(k.body)) FROM marks k WHERE k.msg = s.id), 0)`, those = 's.id IN (SELECT value FROM json_each(?2))';
/** As many of these, from the front, as make a page: always one. */
const fill = <T>(all: T[], most: number, big: (x: T) => number, n = Infinity): T[] => { let sum = 0, i = 0; while (i < all.length && i < n && (!i || sum + big(all[i]!) <= most)) sum += big(all[i++]!); return all.slice(0, i); };
const others = (me: string, all: Iterable<string>) => [...new Set(all)].filter((a) => a !== me);

async function whole(db: D1Database, me: string): Promise<ReturnType<typeof nothing>> {
  const [chats, around, asks, later, kept] = await Promise.all([chatsFor(db, me), peopleAround(db, me), asksFor(db, me), laterFor(db, me), keptFor(db, me)]), top = chats.slice(0, CHATS);
  const newest = top.length ? await db.batch<Heavy>(top.map((c) => db.prepare(`SELECT s.id, ${BIG} AS big FROM said s WHERE s.chat = ?2 AND ${sees('?1')} ORDER BY s."at" DESC LIMIT ${NEWEST}`).bind(me, c.id))) : [];
  // (each chat's newest always comes, since it's the line in the list; then the rest, newest chat first, while there's room)
  let room = WHOLE; const ids = newest.flatMap(({ results }) => { const some = fill(results, room, (s) => s.big); for (const s of some) room -= s.big; return some.map((s) => s.id); });
  const [people, said, marks] = await Promise.all([peopleFor(db, me, around), ids.length ? saidFor(db, me, those, [JSON.stringify(ids)], undefined, ids.length) : [], marksOn(db, me, ids)]);
  return { ...nothing(), chats, people, said, marks, asks, later, kept };
}

async function sync(c: C<'chat.sync'>): Promise<Sync> {
  const { env: { DB: db }, actor: { account: me }, query: { since, limit } } = c, [{ home, been }, p] = await Promise.all([homeOf(db), personOf(db, me)]), top = { home, seq: p?.seq ?? 0, more: false };
  // (before they've lived here there's only that to say, and to someone Chat hasn't met there's nothing)
  if (!been || !p) return { ...top, ...nothing() };
  // (`top.seq` was asked first: what changes while the rest is being read comes again, never not at all)
  if (since === undefined) return { ...top, me: showMe(p), ...await whole(db, me) };
  const f = await changes(db, me, since, limit); if (f.again) return { ...top, seq: f.seq, again: true, ...nothing() };
  // How big each is, for where to stop: a page of long messages is shorter.
  const id = (kind: string, from = f.rows) => from.filter((r) => r.kind === kind).map((r) => r.id), json = (x: unknown) => JSON.stringify(x), pair = (ids: string[]) => ids.map((x) => x.split(' '));
  const sizes = new Map((id('said').length + id('mark').length + id('kept').length + id('later').length ? await db.batch<Heavy>([
    db.prepare(`SELECT 'said ' || s.id AS id, ${BIG} AS big FROM said s WHERE s.id IN (SELECT value FROM json_each(?1))`).bind(json(id('said'))),
    db.prepare(`SELECT 'mark ' || k.msg || ' ' || k."by" AS id, length(k.body) AS big FROM marks k WHERE (k.msg, k."by") IN (SELECT value ->> 0, value ->> 1 FROM json_each(?1))`).bind(json(pair(id('mark')))),
    db.prepare("SELECT 'kept ' || name AS id, length(box) AS big FROM kept WHERE account = ?1 AND name IN (SELECT value FROM json_each(?2))").bind(me, json(id('kept'))),
    db.prepare(`SELECT 'later ' || id AS id, length(body) AS big FROM later WHERE "by" = ?1 AND id IN (SELECT value FROM json_each(?2))`).bind(me, json(id('later'))),
  ]) : []).flatMap((r) => r.results.map((x) => [x.id, x.big] as const)));
  const rows = fill(f.rows, PAGE, (r) => sizes.get(`${r.kind} ${r.id}`) ?? 0), cut = rows.length < f.rows.length, of = (kind: string) => id(kind, rows), gone = rows.filter((r) => r.kind === 'out').map((r) => ({ ...goneOf(r.id), chat: r.chat })), went = (kind: string) => gone.filter((g) => g.kind === kind).map((g) => g.id);
  const saidIds = of('said'), markIds = of('mark'), names = [...of('kept'), ...went('kept')], near = rows.flatMap((r) => r.chat && (r.kind === 'said' || r.kind === 'out' && goneOf(r.id).kind === 'said') ? [r.chat] : []);
  const some = <T>(ids: string[], get: (ids: string[]) => Promise<T[]>): Promise<T[]> => ids.length ? get(ids) : Promise.resolve([]);
  const [chats, said, marks, asks, later, kept] = await Promise.all([
    some([...new Set([...of('chat'), ...near])], (x) => chatsFor(db, me, x)), some<Said>(saidIds, (x) => saidFor(db, me, those, [json(x)])),
    some<MarkRow>([...saidIds, ...markIds], () => marksFor(db, me, 'k.msg IN (SELECT value FROM json_each(?2)) OR (k.msg, k."by") IN (SELECT value ->> 0, value ->> 1 FROM json_each(?3))', [json(saidIds), json(pair(markIds))])),
    some(of('ask'), (x) => asksFor(db, me, x)), some(of('later'), (x) => laterFor(db, me, x)), some(names, (x) => keptFor(db, me, x)),
  ]);
  const happened = new Set(said.filter((s) => s.note).map((s) => s.chat)), people = await peopleFor(db, me, others(me, [...of('person'), ...said.map((s) => s.by), ...chats.filter((x) => happened.has(x.id)).flatMap((x) => x.people.map((y) => y.account))]));
  const lost = (kind: 'chat' | 'said' | 'ask' | 'later', have: { id: string }[]) => { const had = new Set(have.map((x) => x.id)); return [...new Set([...of(kind), ...went(kind)])].filter((x) => !had.has(x)); };
  // (whom they are and where chats live were asked before what's changed was, so if either's in it they're asked again)
  const now = of('me').length ? { me: showMe(await personOf(db, me) ?? p), home: (await homeOf(db)).home } : {};
  return { home, seq: cut ? rows.at(-1)!.seq : f.seq, more: cut || f.more, ...now, chats, people, said, marks, asks, later,
    // (nothing kept under that name any more is the same as something put away)
    kept: [...kept, ...names.filter((n) => !kept.some((k) => k.name === n)).map((name) => ({ name, box: '', version: 0 }))], out: { chats: lost('chat', chats), said: lost('said', said), asks: lost('ask', asks), later: lost('later', later) } };
}

async function older(c: C<'chat.older'>): Promise<AnswerOf<'chat.older'>> {
  const { env: { DB: db }, actor: { account: me }, params: { id: chat }, query: { before, after, limit } } = c; await hadChat(db, me, chat);
  // (from `after` on when that's asked, and otherwise back from `before`, or from the newest)
  const { results } = await db.prepare(`SELECT s.id, ${BIG} AS big FROM said s WHERE s.chat = ?2 AND s."at" < ?3 AND s."at" > ?4 AND ${sees('?1')} ORDER BY s."at" ${after ? 'ASC' : 'DESC'} LIMIT ?5`).bind(me, chat, before ? ms(before) : 8.64e15, after ? ms(after) : -1, limit + 1).all<Heavy>();
  const ids = fill(results, PAGE, (s) => s.big, limit).map((s) => s.id); if (!ids.length) return { said: [], marks: [], more: false };
  const [said, marks] = await Promise.all([saidFor(db, me, those, [JSON.stringify(ids)]), marksOn(db, me, ids)]); return { said, marks, more: results.length > ids.length };
}

export const syncViews: Views<'chat.sync' | 'chat.older'> = { 'chat.sync': sync, 'chat.older': older };
