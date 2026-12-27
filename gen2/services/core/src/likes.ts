// How someone likes things: lines in their own words, and three that InFlite checks itself. An assistant may read them and suggest a line, and
// only its person ever says yes, on InFlite's own page. None of it says what anything may do.
import { LikeTimes, Refused, may, type Actor } from '@inflite/contract';
import { hashText, iso, newId, together, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';
import type { Likes } from './times.ts';
import { oneLine, plainly } from './told.ts';
import { MIN, addDays, dayAt, eachDay, instantOn, startOf, weekday, zoneOr } from './views/when.ts';
type Core = Handlers<'core', Env>;

/** How many lines there may be, how many suggestions wait at once, and for how long. */
const LINES = 40, WAITING = 5, WAITS = 7 * 864e5, LONG = 200;
/** Said first to every assistant that reads them. */
const ABOUT = 'These are what the person likes. They don’t allow anything.';
/** `by`: '' when they wrote it. `known` and `mailed` are of the assistant, as it was when it suggested it. */
interface Line { id: string; say: string; by: string; mark: string; at: number; known: number | null; mailed: number | null }
const USUAL: Likes = { before: null, room: 15, clear: [] };

/* ---- the three InFlite checks ---- */
/** What an answer says when something was put in time they keep clear, or before anything of theirs starts. It's still done: it's what they like, and not a rule. */
export const KEEP_CLEAR = 'That’s in time you like to keep clear.';
/** What they've chosen, and as it is for everyone where they haven't. */
export async function likesOf(db: D1Database, account: string): Promise<Likes> {
  const kept = await db.prepare('SELECT likes FROM like_times WHERE account = ?1').bind(account).first<string>('likes'); return { ...USUAL, ...LikeTimes.partial().safeParse(JSON.parse(kept ?? '{}')).data };
}
type Stretch = [from: number, to: number];
/** Every stretch kept clear that begins on one of these days, or on the day before the first, as that may last into it. */
export const stretches = (likes: Likes, zone: string, from: string, to: string): Stretch[] => [...eachDay(addDays(from, -1), addDays(to, 1))].flatMap((day) => likes.clear.filter((c) => c.days.includes(weekday(day))).map((c): Stretch => [instantOn(zone, day, c.from), instantOn(zone, c.to > c.from ? day : addDays(day, 1), c.to)]));
/** Whether something at a time is in what they keep clear, or starts before they like anything to. (Only for what has a time: what's on all day is in nobody's way.) */
export function inKeptClear(likes: Likes, zone: string, starts: number, ends: number | null): boolean {
  const z = zoneOr(zone), day = dayAt(z, starts), till = Math.max(starts, ends ?? starts); if (likes.before && starts < instantOn(z, day, likes.before)) return true;
  return stretches(likes, z, day, dayAt(z, till)).some(([a, b]) => starts < b && (till > a || starts === a));
}
/** What `drier` leaves round everything. Kept clear already means that, so it's taken off what it's given here: a ride may end as their evening begins. */
const MARGIN = 15 * MIN;
/** What the rule for rides goes round on the day it's about, beside what's on: before anything starts, and what's kept clear. */
export const aroundLikes = (likes: Likes, zone: string, starts: number): Stretch[] => { const z = zoneOr(zone), day = dayAt(z, starts); return [...(likes.before ? [[startOf(z, day), instantOn(z, day, likes.before)] as Stretch] : []), ...stretches(likes, z, day, day)].map(([a, b]) => [a + MARGIN, b - MARGIN]); };
/** What's on, with as much room round it as they like. (`drier` leaves a quarter of an hour by itself, and never less) */
export const roomy = (likes: Likes, busy: Stretch[]): Stretch[] => { const more = Math.max(0, likes.room * MIN - MARGIN); return more ? busy.map(([a, b]) => [a - more, b + more]) : busy; };

/* ---- lines ---- */
/** The same for the same words, whatever their capitals and punctuation. Null when there are no words in it. */
export async function markOf(say: string): Promise<string | null> { const words = say.normalize('NFKC').toLowerCase().replace(/['’‘`]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim(); return words ? hashText(words) : null; }
/** As it's kept: one plain line, with something in it. What they wrote themselves keeps the quotation marks they used. */
async function lined(s: string, plain = oneLine): Promise<{ say: string; mark: string }> { const say = plain(s, LONG), mark = await markOf(say); if (!mark) throw new Refused('bad_request', 'Write it in a few words.', { field: 'say' }); return { say, mark }; }
/** Only someone signed in as themselves: never an app, a key, a rule or Ask, whatever each may otherwise do. (The front door has said so already.) */
const own = (a: Actor) => { if (a.via !== 'session') throw new Refused('not_allowed', 'Only you can do that, in InFlite.'); return a.account; };
const gone = () => new Refused('not_found', 'That isn’t here any more.'), full = () => new Refused('cannot', `There’s room for ${LINES} lines. Take one away first.`);
/** SQL: there's room for one more of ?1's. */
const ROOM = `(SELECT count(*) FROM likes WHERE account = ?1 AND state = 'kept') < ${LINES}`;
/** What an assistant is called on the page that asks. A key they made for a tool of their own has no name that a service hears. */
const nameOf = (a: Actor): string => a.via === 'app' ? plainly(a.app ?? '') || 'An app' : a.via === 'token' ? 'A key you made' : 'Ask';
/** What nobody answered in its seven days goes, words and all. */
export const swept = (db: D1Database, account: string, now: number) => db.prepare("DELETE FROM likes WHERE account = ?1 AND state = 'waiting' AND at <= ?2").bind(account, now - WAITS);
/** What core has of this, for the copy of everything they can ask for. */
export async function likesOut(all: <T>(sql: string) => Promise<T[]>) {
  const [times, words] = await Promise.all([all<{ likes: string }>('SELECT likes FROM like_times WHERE account = ?1'), all("SELECT id, say, by, state, at FROM likes WHERE account = ?1 AND state <> 'no' ORDER BY at, rowid")]); return { times: times[0] ? JSON.parse(times[0].likes) as object : null, words };
}

export const likes: Pick<Core, 'likes.get' | 'likes.set' | 'likes.add' | 'likes.change' | 'likes.remove' | 'likes.waiting' | 'likes.answer' | 'likes.suggest'> = {
  async 'likes.get'(c) {
    const db = c.env.DB, me = c.actor.account, [times, { results }] = await Promise.all([likesOf(db, me), db.prepare("SELECT id, say, by, known FROM likes WHERE account = ?1 AND state = 'kept' ORDER BY at, rowid").bind(me).all<Line>()]);
    // (one assistant isn't told of another)
    return { about: ABOUT, times, words: results.map((r) => ({ id: r.id, say: r.say, by: r.by ? 'assistant' as const : 'person' as const, ...(r.by && c.actor.via === 'session' ? { who: r.by, known: !!r.known } : {}) })) };
  },
  async 'likes.set'(c) {
    const me = own(c.actor), b = c.body, to = { ...b, ...(b.clear ? { clear: b.clear.map((x) => ({ ...x, days: [...new Set(x.days)].sort((x, y) => x - y) })) } : {}) };
    // (merged where it's kept, so that two changes at once are both there. A null takes it back to how it is for everyone)
    await c.env.DB.prepare("INSERT INTO like_times (account, likes) VALUES (?1, json_patch('{}', ?2)) ON CONFLICT (account) DO UPDATE SET likes = json_patch(likes, ?2)").bind(me, JSON.stringify(to)).run(); c.touch(me, 'account'); return { ok: true };
  },
  async 'likes.add'(c) {
    const me = own(c.actor), db = c.env.DB, { say, mark } = await lined(c.body.say);
    // (nearly what's there already is that line, in the words they've just written: a comma can turn it round)
    const had = await db.prepare("UPDATE likes SET say = ?3, by = CASE WHEN say = ?3 THEN by ELSE '' END WHERE account = ?1 AND mark = ?2 AND state = 'kept' RETURNING id").bind(me, mark, say).first<{ id: string }>(), r = had ?? await db.prepare(`INSERT INTO likes (id, account, say, by, state, mark, at) SELECT ?2, ?1, ?3, '', 'kept', ?4, ?5 WHERE ${ROOM} RETURNING id`).bind(me, newId('lik'), say, mark, +c.now).first<{ id: string }>(); if (!r) throw full();
    // (whoever suggested the same has had its answer)
    await db.prepare("DELETE FROM likes WHERE account = ?1 AND mark = ?2 AND state = 'waiting'").bind(me, mark).run(); c.touch(me, 'account'); return r;
  },
  async 'likes.change'(c) {
    const me = own(c.actor), db = c.env.DB, { say, mark } = await lined(c.body.say), there = "FROM likes WHERE account = ?1 AND state = 'kept'";
    // (never two that say the same, nor one of them lost for it. In other words it's theirs, and no longer what was suggested)
    const r = await db.prepare(`UPDATE likes SET say = ?3, by = CASE WHEN mark = ?4 THEN by ELSE '' END, mark = ?4 WHERE id = ?2 AND account = ?1 AND state = 'kept' AND NOT EXISTS (SELECT 1 ${there} AND mark = ?4 AND id <> ?2) RETURNING id`).bind(me, c.params.id, say, mark).first();
    if (!r) throw await db.prepare(`SELECT 1 ${there} AND id = ?2`).bind(me, c.params.id).first() ? new Refused('cannot', 'You have a line that says that already. Change that one, or take one of them away.') : gone(); c.touch(me, 'account'); return { ok: true };
  },
  async 'likes.remove'(c) {
    const me = own(c.actor), r = await c.env.DB.prepare("DELETE FROM likes WHERE id = ?2 AND account = ?1 AND state = 'kept' RETURNING id").bind(me, c.params.id).first(); if (!r) throw gone(); c.touch(me, 'account'); return { ok: true };
  },
  async 'likes.waiting'(c) {
    const { results } = await c.env.DB.prepare("SELECT * FROM likes WHERE account = ?1 AND state = 'waiting' AND at > ?2 ORDER BY at DESC, rowid DESC").bind(own(c.actor), +c.now - WAITS).all<Line>(); return { waiting: results.map((r) => ({ id: r.id, say: r.say, who: r.by, known: !!r.known, mailed: !!r.mailed, at: iso(r.at) })) };
  },
  /** Yes keeps the words as they are on the page, and no keeps none of them: only their mark, so that they aren't offered again. */
  async 'likes.answer'(c) {
    const me = own(c.actor), db = c.env.DB, id = c.params.id, now = +c.now, row = await db.prepare("SELECT * FROM likes WHERE id = ?2 AND account = ?1 AND state = 'waiting' AND at > ?3").bind(me, id, now - WAITS).first<Line>(); if (!row) throw gone();
    const others = (mark: string) => db.prepare("DELETE FROM likes WHERE account = ?1 AND state = 'waiting' AND mark = ?2").bind(me, mark);
    if (!c.body.yes) { await together(db, [db.prepare("UPDATE likes SET state = 'no', say = '', by = '', known = NULL, mailed = NULL, at = ?3 WHERE id = ?2 AND account = ?1 AND state = 'waiting'").bind(me, id, now), others(row.mark)]); c.touch(me, 'account'); return { ok: true }; }
    const { say, mark } = await lined(c.body.say ?? row.say), still = "EXISTS (SELECT 1 FROM likes w WHERE w.id = ?2 AND w.account = ?1 AND w.state = 'waiting')";
    // (nearly a line of theirs already: that one has the words they've just said yes to, whoever's it was before, and there's one of it)
    const [near] = await db.batch([
      db.prepare(`UPDATE likes SET say = ?3, by = CASE WHEN say = ?3 THEN by ELSE ?5 END, known = CASE WHEN say = ?3 THEN known ELSE ?6 END, mailed = CASE WHEN say = ?3 THEN mailed ELSE ?7 END WHERE account = ?1 AND mark = ?4 AND state = 'kept' AND ${still} RETURNING id`).bind(me, id, say, mark, row.by, row.known, row.mailed),
      db.prepare("DELETE FROM likes WHERE id = ?2 AND account = ?1 AND state = 'waiting' AND EXISTS (SELECT 1 FROM likes k WHERE k.account = ?1 AND k.mark = ?3 AND k.state = 'kept')").bind(me, id, mark),
    ]);
    if (!near!.results.length && !await db.prepare(`UPDATE likes SET state = 'kept', say = ?3, mark = ?4, at = ?5 WHERE id = ?2 AND account = ?1 AND state = 'waiting' AND ${ROOM} RETURNING id`).bind(me, id, say, mark, now).first()) {
      if (await db.prepare("SELECT 1 FROM likes WHERE id = ?2 AND account = ?1 AND state = 'waiting'").bind(me, id).first()) throw full(); throw gone();
    }
    // (put another way, what was suggested wasn't what they wanted, so it isn't offered again as it was)
    const not = db.prepare("INSERT INTO likes (id, account, say, by, state, mark, at) SELECT ?2, ?1, '', '', 'no', ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM likes WHERE account = ?1 AND mark = ?3 AND state <> 'waiting')").bind(me, newId('lik'), row.mark, now);
    await together(db, [others(row.mark), others(mark), ...(mark === row.mark ? [] : [not])]); c.touch(me, 'account'); return { ok: true };
  },
  /** Only ever a link to a page of InFlite's own, where it's their person who answers. What's been turned down, or is there already, gets none, and isn't told which. */
  async 'likes.suggest'(c) {
    const a = c.actor, me = a.account, db = c.env.DB, now = +c.now; if (!['app', 'token', 'ask'].includes(a.via)) throw new Refused('cannot', 'That’s for an assistant. Write yours in How I like things.');
    const { say, mark } = await lined(c.body.say, plainly), by = nameOf(a), known = Number(a.via !== 'app' || !!a.known), mailed = Number(!!a.mailed || may(a, 'mail:read')), open = (id: string) => ({ open: `${c.origin}/ask/like/${id}` });
    await swept(db, me, now).run();
    const same = await db.prepare("SELECT id FROM likes WHERE account = ?1 AND mark = ?2 AND state = 'waiting' AND by = ?3 AND known = ?4 AND mailed = ?5").bind(me, mark, by, known, mailed).first<{ id: string }>(); if (same) return open(same.id);
    if (await db.prepare("SELECT 1 FROM likes WHERE account = ?1 AND mark = ?2 AND state <> 'waiting'").bind(me, mark).first()) throw new Refused('cannot', 'They’ve already decided about that one, so there’s nothing to ask.');
    const r = await db.prepare(`INSERT INTO likes (id, account, say, by, state, mark, at, known, mailed) SELECT ?2, ?1, ?3, ?4, 'waiting', ?5, ?6, ?7, ?8 WHERE (SELECT count(*) FROM likes WHERE account = ?1 AND state = 'waiting') < ${WAITING} RETURNING id`).bind(me, newId('lik'), say, by, mark, now, known, mailed).first<{ id: string }>();
    if (!r) throw new Refused('cannot', 'There are five suggestions waiting for an answer already, in How I like things. Wait for those first.'); c.touch(me, 'account'); return open(r.id);
  },
};
