// Who's told of what, and in what words. A notice holds names, a group's name and counts, and never a word of what was said
// nor which mark: the service couldn't, since it can't read them. When it may come is live's to say.
//
// Something said marks who's owed a notice in the batch it goes in by, so none is ever lost: whoever's owed one now is told
// at once, and the clock tells the rest. In `members`, `held` is how many there have been since they last read, `owed` when
// they're to be told of them, and `told` when they last were. Whether they still want to be is asked again as it's told.
import type { FoundJob, Telling } from '@inflite/contract';
import { MIN, broke, type Env } from './env.ts';
import { here, isOld, noBlock, noticesOf, parsed, personOf, surely, type ChatRec, type MemberRow } from './store.ts';

/** What every notice of Chat's is. `chat` is which one, so that a device that can open it may say the words itself: only on what was said. */
export type Notice = Telling & { kind: 'chat' | 'account' };
type Which = Pick<ChatRec, 'id' | 'kind'>;
/** How long a chat counts as looked at after a device says so; how long what's said there meanwhile waits to be read; how often one chat may say something new. */
const OPEN = 75e3, WAIT = 5 * MIN, BURST = 10e3;
/** One that couldn't be handed on is told again after this. */
const AGAIN = 2 * MIN;
const SOME = 200, NEWEST = 100;

/* ---- the words ---- */
const first = (name: string | null) => name?.trim().split(/\s+/)[0] || 'Someone';
export const linkTo = (c: Which, msg?: string) => `/people/${c.kind === 'group' ? 'group' : 'chat'}/${encodeURIComponent(c.id)}${msg ? `?at=${encodeURIComponent(msg)}` : ''}`;
/** `plain` is what's said instead by someone who'd rather a notice didn't say who it's from. */
const notice = (account: string, names: boolean, n: { title: string; body: string; plain: string; url: string; tag: string; chat?: string }): Notice =>
  ({ account, title: (names ? n.title : 'InFlite').slice(0, 200), body: names ? n.body : n.plain, url: n.url, tag: n.tag.slice(0, 80), kind: 'chat', ...(n.chat ? { chat: n.chat } : {}) });
const several = (n: number, one: string) => n === 1 ? one : `${n} messages`;

/* ---- something said ---- */
/** In the batch that says something, after it's in: everyone it was sent to who wants to hear of it is owed a notice. Someone looking at
 *  the chat may read it first, and many at once are told as one. A bare note, or a group's list, tells nobody. */
export const toTell = (db: D1Database, m: { chat: string; msg: string; by: string }, now: number): D1PreparedStatement[] => [
  db.prepare(`UPDATE members SET held = held + 1, owed = min(coalesce(owed, ?4 + ${WAIT}), CASE WHEN here > ?4 - ${OPEN} THEN ?4 + ${WAIT} WHEN told > ?4 - ${BURST} THEN told + ${BURST} ELSE ?4 END)
    WHERE chat = ?1 AND account <> ?3 AND left IS NULL AND substr(account, 1, 4) <> 'old_' AND coalesce(quiet, 0) <= ?4 AND only IS NOT 'none'
      AND EXISTS (SELECT 1 FROM said s JOIN wraps w ON w.msg = s.id AND w.account = members.account WHERE s.id = ?2 AND s.note IS NULL AND (members.only IS NULL OR members.account IN (SELECT value FROM json_each(s.named))))`).bind(m.chat, m.msg, m.by, now),
];

/** What's owed by now, claimed, so that however many ask at once each is told once. `until`: when it's owed again unless `settled` says it went. */
async function owed(db: D1Database, now: number, chat: string | null, until: number | null): Promise<{ all: number; notices: Notice[]; who: [chat: string, account: string][] }> {
  type Row = Pick<MemberRow, 'chat' | 'account' | 'held' | 'quiet' | 'only' | 'left'> & Pick<ChatRec, 'kind' | 'name'> & { notices: string; unread: string };
  const DUE = `FROM members m WHERE m.owed <= ?1 AND (?2 IS NULL OR m.chat = ?2) ORDER BY m.owed, m.chat, m.account LIMIT ${SOME}`;
  const r = await surely<Row>(db, [here(db),
    db.prepare(`SELECT m.chat, m.account, m.held, m.quiet, m.only, m.left, c.kind, c.name, coalesce(p.notices, '{}') AS notices,
        (SELECT json_group_array(json_array(x.id, x."by", x.name, x.you)) FROM (SELECT s.id, s."by", o.name, CASE WHEN s.answered = m.account THEN 2 ELSE m.account IN (SELECT value FROM json_each(s.named)) END AS you FROM said s JOIN wraps w ON w.msg = s.id AND w.account = m.account LEFT JOIN people o ON o.account = s."by"
          WHERE s.chat = m.chat AND s."at" > m."read" AND s."by" <> m.account AND s.back IS NULL AND s.note IS NULL AND ${noBlock('s."by"', 'm.account')} ORDER BY s."at" DESC LIMIT ${NEWEST}) x) AS unread
      FROM (SELECT m.* ${DUE}) m JOIN chats c ON c.id = m.chat LEFT JOIN people p ON p.account = m.account`).bind(now, chat),
    db.prepare(`UPDATE members SET told = ?1, owed = ?3 WHERE (chat, account) IN (SELECT m.chat, m.account ${DUE})`).bind(now, chat, until)]);
  const rows = r?.[1]!.results ?? [];
  return { all: rows.length, who: rows.map((m) => [m.chat, m.account]), notices: rows.flatMap((m) => {
    if (m.left !== null || (m.quiet ?? 0) > now || m.only === 'none') return [];
    const fresh = parsed<[id: string, by: string, name: string | null, you: number][]>(m.unread, []).filter((s) => !m.only || s[3]), n = fresh.length < NEWEST ? Math.min(m.held, fresh.length) : m.held; if (!n) return [];
    const told = fresh.slice(0, n), c = { id: m.chat, kind: m.kind }, by = [...new Map(told.map((s) => [s[1], s[2]])).values()], you = m.kind === 'group' ? told.find((s) => s[3]) : undefined, { names } = noticesOf(m);
    const all = { tag: m.chat, chat: m.chat, title: (m.kind === 'group' ? m.name : by[0]) || 'Chat' };
    if (you) { const did = you[3] === 2 ? 'answered you' : 'mentioned you'; return [notice(m.account, names, { ...all, body: `${first(you[2])} ${did}`, plain: `Someone ${did}`, url: linkTo(c, you[0]) })]; }
    const who = by.length > 2 ? `${by.length} people` : by.map(first).reverse().join(' and ');
    return [notice(m.account, names, { ...all, body: m.kind === 'group' ? `${who} sent ${several(n, 'a message')}` : `Sent you ${several(n, 'a message')}`, plain: `You have ${n === 1 ? 'a new message' : `${n} new messages`}`, url: linkTo(c) })];
  }) };
}
/** Straight after something's been said in a chat: whoever's to be told of it now. */
export const tellSaid = async (env: Pick<Env, 'DB'>, chat: string, now: number): Promise<Notice[]> => (await owed(env.DB, now, chat, null)).notices;
/** The clock's: everything owed by now, handed to live. One that can't be is owed again, so a notice may come twice (it takes its own place) and never not at all. */
export async function tellHeld(env: Pick<Env, 'DB' | 'JOBS'>, now: number): Promise<void> {
  for (let go = 0; go < 10; go++) {
    const until = now + AGAIN, { all, notices, who } = await owed(env.DB, now, null, until), of = new Map<string, Notice[]>(), lost = new Set<string>();
    for (const n of notices) (of.get(n.account) ?? of.set(n.account, []).get(n.account)!).push(n);
    await Promise.all([...of].map(async ([account, tell]) => { try { await env.JOBS.send({ do: 'found', account, items: [], tell } satisfies FoundJob); } catch (e) { lost.add(account); broke('tell', e); } }));
    // (one that's been owed something newer meanwhile keeps that)
    const went = who.filter(([, a]) => !lost.has(a)); if (went.length) await env.DB.prepare('UPDATE members SET owed = NULL WHERE owed = ?2 AND (chat, account) IN (SELECT value ->> 0, value ->> 1 FROM json_each(?1))').bind(JSON.stringify(went), until).run();
    if (all < SOME) return;
  }
}

/* ---- everything else ---- */
/** Someone's put a mark on what they said, or answered their plan or times; asked to chat; said yes, or used their link or invitation; put them in a group. `report`: for whoever runs InFlite. */
export type What = { is: 'mark' | 'answer'; by: string; msg: string; chat: Which } | { is: 'ask'; by: string } | { is: 'yes'; by: string; chat: string } | { is: 'added'; by: string; chat: string } | { is: 'report' };
/** What this person's to be told of it: nothing when they've turned it off, one of the two has blocked the other, or they're still in the older InFlite. */
export async function tellOf(db: D1Database, account: string, what: What, now = Date.now()): Promise<Notice | null> {
  if (isOld(account)) return null;
  if (what.is === 'report') return { account, title: 'Someone’s reported a chat', body: 'Have a look when you can', url: '/settings/running', tag: 'chat-reports', kind: 'account' };
  const to = await personOf(db, account), by = await personOf(db, what.by); if (!to || !by || account === what.by || !await db.prepare(`SELECT 1 AS ok WHERE ${noBlock('?1', '?2')}`).bind(account, what.by).first()) return null;
  const { names, asks, marks } = noticesOf(to), say = (n: Parameters<typeof notice>[2]) => notice(account, names, n);
  if (what.is === 'ask') return asks ? say({ title: 'Someone wants to chat', body: by.name, plain: 'Someone wants to chat', url: '/people', tag: `ask ${what.by}` }) : null;
  if (what.is === 'yes') return say({ title: by.name, body: 'You can chat now', plain: 'There’s someone new to chat with', url: linkTo({ id: what.chat, kind: 'pair' }), tag: what.chat });
  if (what.is === 'added') { const c = await db.prepare('SELECT name FROM chats WHERE id = ?1').bind(what.chat).first<{ name: string | null }>(); return c && say({ title: c.name || 'Chat', body: `${first(by.name)} added you`, plain: 'You’ve been added to a group', url: linkTo({ id: what.chat, kind: 'group' }), tag: what.chat }); }
  // (someone who's looking at the chat has just seen it, and one that's quiet stays so. An answer to what they asked is meant for them, as their name is)
  const m = await db.prepare('SELECT * FROM members WHERE chat = ?1 AND account = ?2 AND left IS NULL').bind(what.chat.id, account).first<MemberRow>(), answer = what.is === 'answer';
  if (!m || (m.quiet ?? 0) > now || m.only === 'none' || (m.here ?? 0) > now - OPEN || (!answer && (!marks || m.only === 'named'))) return null;
  return say({ title: by.name, body: answer ? 'Answered your plan' : 'Reacted to your message', plain: answer ? 'Someone answered your plan' : 'Someone reacted to your message', url: linkTo(what.chat, what.msg), tag: what.msg });
}
/** Something they wrote to go later couldn't. `chat` null: everyone's back in the older InFlite, so it's asked about where that is. */
export const didntGo = (account: string, chat: Which | null): Notice => ({ account, title: 'A message didn’t go', body: 'Open it to send it again', url: chat ? linkTo(chat) : '/settings/moved', tag: chat ? `later ${chat.id}`.slice(0, 80) : 'later', kind: 'chat' });

/** In a batch that changes what they've read, or hides or takes back what they hadn't: with nothing left to read, nothing's owed. `who`: them, or null for everyone in it. */
export const settle = (db: D1Database, chat: string, who: string | null): D1PreparedStatement => db.prepare(`UPDATE members SET held = min(held, n), owed = CASE WHEN n > 0 AND held > 0 THEN owed END FROM (SELECT o.account AS a, (SELECT count(*) FROM said s JOIN wraps w ON w.msg = s.id AND w.account = o.account WHERE s.chat = o.chat AND s."at" > o."read" AND s."by" <> o.account AND s.back IS NULL AND s.note IS NULL) AS n FROM members o WHERE o.chat = ?1 AND (?2 IS NULL OR o.account = ?2) AND o.held > 0) WHERE members.chat = ?1 AND members.account = a`).bind(chat, who);
