// Every minute: what was to be said later is said, and held notices are told. Every ten: what's had its time goes. Each part by
// itself, so that one failing leaves the rest; and each may be run twice at once, or stopped anywhere, and still be done once.
import { tidyOnce } from '@inflite/server';
import { DAY, KEEPS, MIN, broke, sentOn, type Env } from './env.ts';
import { spread, tidyFeed } from './feed.ts';
import { onceDone, swept } from './files.ts';
import { wiped } from './gone.ts';
import { wrote } from './health.ts';
import { due, overdue } from './later.ts';
import { unseen } from './pictures.ts';
import { dayOf, homeOf, isOld, must, recount, sure, type Home } from './store.ts';
import { tellHeld } from './tell.ts';

/** The older Chat lets go of everything after thirty days, and a little to be sure. */
const STILL_THERE = 35 * DAY;
/** How long a report is kept once it's been dealt with, and at the most, whether it has or not. */
const DEALT = 30 * DAY, REPORTS = 90 * DAY;

export async function tick(env: Env, now: number): Promise<void> {
  const db = env.DB, did: string[] = [], not: string[] = [], each = async (what: string, f: () => Promise<unknown>) => { did.push(what); try { await f(); return true; } catch (e) { broke(`timer:${what}`, e); not.push(what); return false; } };
  const { home, been } = await homeOf(db), tidying = await claimed(db, now);
  // (in this order: what can't go late is known of before anything's said, and what's said is told in the same minute)
  const known = await each('where chats live', () => settled(env, home, now));
  if (home === 'here') { if (known) await each('messages to go later', () => due(env, now)); await each('notices', () => tellHeld(env, now)); }
  else await each('messages to go later', () => overdue(env, now, home, 'back'));
  if (tidying) {
    const heard = new Set<string>(), telling = async (f: Promise<string[]>) => { for (const a of await f) heard.add(a); };
    await Promise.all([
      // (what's come from the older Chat goes when it goes there, wherever chats live. What fades is read there until they've lived here, so that's for it to see to)
      each('messages past their time', () => telling(past(env, now))),
      ...(been ? [each('messages that fade', () => telling(faded(env, now)))] : []), each('photos seen once', () => telling(onceDone(env, now))), each('groups’ pictures', () => unseen(env)), each('answers kept', () => tidyOnce(db)),
      each('old rows', () => db.batch([db.prepare('DELETE FROM links WHERE until < ?1').bind(now), db.prepare('DELETE FROM counts WHERE day < ?1').bind(dayOf(now - 2 * DAY)), db.prepare('DELETE FROM reports WHERE done < ?1 OR "at" < ?2').bind(now - DEALT, now - REPORTS), ...tidyFeed(db, now)])),
      each('room', () => counted(db, now)),
    ]);
    await each('files let go of', () => swept(env, now)); await each('streams', () => hear(env, heard));
  }
  await each('its own record', () => wrote(db, now, did, not, tidying));
}
/** Every ten minutes, whichever minute that comes to, and by one clock. */
const claimed = async (db: D1Database, now: number) => !!await db.prepare("INSERT INTO facts (k, v) VALUES ('tidied', ?1) ON CONFLICT (k) DO UPDATE SET v = excluded.v WHERE CAST(facts.v AS INTEGER) NOT BETWEEN ?2 AND ?1 RETURNING k").bind(String(now), now - 9.5 * MIN).first();
/** An open page asks what's new. */
const hear = (env: Env, accounts: Iterable<string>) => Promise.all([...new Set(accounts)].filter((a) => !isOld(a)).map((account) => env.JOBS.send({ do: 'found', account, items: [], touched: [{ space: account, kind: 'chat' }] })));

/** Everyone's devices hear where chats live now. (tools/move.mjs can only change the fact, for when it's the app that's the trouble.) */
async function settled(env: Env, home: Home, now: number): Promise<void> {
  const db = env.DB, told = await db.prepare("SELECT v FROM facts WHERE k = 'told'").first<string>('v'); if (told === home) return;
  const people = (await db.prepare("SELECT account FROM people WHERE substr(account, 1, 4) <> 'old_'").all<{ account: string }>()).results.map((r) => r.account), so = must(db, "SELECT 1 FROM facts WHERE k = 'home' AND v = ?1", home);
  if (home === 'here' && !await overdue(env, now, home, 'missed')) throw new Error('some that were missed haven’t been seen to');
  // (gone back: the older Chat tells from now on, of all of it)
  if (!await sure(db, [so, ...(people.length ? spread(db, 'me', '', null, { accounts: people }) : []), home === 'gen1' && db.prepare('UPDATE members SET owed = NULL, held = 0 WHERE owed IS NOT NULL OR held > 0')])) return;
  await hear(env, people); await sure(db, [so, db.prepare("UPDATE facts SET v = ?1 WHERE k = 'told'").bind(home)]);
}
/** What fades goes its time after the last of them read it. Where any of them hides whether they've read, it's since it was said, or its going would tell, or since
 *  they began to, so that hiding it doesn't take away what's waited a while. Someone who's left isn't waited for, nor, over what was said before, someone who's come back.
 *  In a group from the older Chat each has only what their own run brought (move/talk.ts), so whoever hasn't come across yet is waited for too, for as long as it's still there to bring. */
async function faded(env: Env, now: number): Promise<string[]> {
  const told = new Set<string>(), OTHERS = 'FROM wraps w WHERE w.msg = s.id AND w.account <> s."by"';
  for (let go = 0; go < 10; go++) {
    const { results } = await env.DB.prepare(`SELECT s.id FROM said s WHERE s.fade IS NOT NULL AND s."at" <= ?1 - s.fade * ${DAY} AND ?1 - s.fade * ${DAY} >= CASE
        WHEN EXISTS (SELECT 1 FROM people p WHERE p.receipts = 0 AND (p.account = s."by" OR p.account IN (SELECT w.account ${OTHERS}))) THEN max(s."at", (SELECT max(coalesce(p.hid, 0)) FROM people p WHERE p.receipts = 0 AND (p.account = s."by" OR p.account IN (SELECT w.account ${OTHERS}))))
        WHEN NOT EXISTS (SELECT 1 ${OTHERS} AND w.read_on IS NULL AND EXISTS (SELECT 1 FROM members m JOIN chats c ON c.id = m.chat WHERE m.chat = s.chat AND m.account = w.account AND m.left IS NULL AND (c.kind = 'pair' OR m.joined <= s."at"))) THEN coalesce((SELECT max(w.read_on) ${OTHERS}), s."at") END
        AND NOT (s.form = 1 AND s."at" > ?1 - ${STILL_THERE} AND EXISTS (SELECT 1 FROM members m JOIN chats c ON c.id = m.chat AND c.kind = 'group' WHERE m.chat = s.chat AND m.account <> s."by" AND m.left IS NULL AND m.joined <= s."at"
          AND NOT EXISTS (SELECT 1 FROM wraps w WHERE w.msg = s.id AND w.account = m.account) AND NOT EXISTS (SELECT 1 FROM moved v WHERE v.account = m.account AND v.state = 'checked')))
      ORDER BY s."at" LIMIT 100`).bind(now).all<{ id: string }>();
    const gone = await wiped(env, results.map((r) => r.id), now); for (const a of gone ?? []) told.add(a); if (results.length < 100) break;
  }
  return [...told];
}
/** How long a group's changes are kept for someone who hasn't been back since. */
const WAITS = 180 * DAY;
/** Everything said goes thirty days after it was sent, read or not. What says who's in a group is its list as well (docs/keys.md): the newest that's sealed, and what's come after it, is how a device knows whom to
 *  lock things for, and one that's been away finds its way there by those it missed. So they stay for as long as they're that, and are never shown as something said (app/src/chat). */
async function past(env: Env, now: number): Promise<string[]> {
  const told = new Set<string>(), IN = 'SELECT 1 FROM members m LEFT JOIN people p ON p.account = m.account WHERE m.chat = s.chat AND m.left IS NULL';
  for (let go = 0; go < 20; go++) {
    const { results } = await env.DB.prepare(`SELECT s.id FROM said s WHERE ${sentOn()} <= ?1 - ${KEEPS} AND NOT (s.note->>'n' IS NOT NULL AND EXISTS (${IN})
        AND (s.note->>'n' >= coalesce((SELECT max(x.note->>'n') FROM said x WHERE x.chat = s.chat AND x.note IS NOT NULL AND x.body IS NOT NULL), 0) OR s."at" > ?1 - ${WAITS} AND EXISTS (${IN} AND m.joined <= s."at" AND coalesce(p.seen, 0) <= s."at")))
      ORDER BY ${sentOn()} LIMIT 100`).bind(now).all<{ id: string }>();
    const gone = await wiped(env, results.map((r) => r.id), now); for (const a of gone ?? []) told.add(a); if (results.length < 100) break;
  }
  return [...told];
}
/** A few people's room counted afresh, each once a day, in case a sum was ever wrong. */
async function counted(db: D1Database, now: number): Promise<void> {
  const { results } = await db.prepare('SELECT account FROM room WHERE looked IS NULL OR looked < ?1 ORDER BY looked LIMIT 20').bind(dayOf(now)).all<{ account: string }>(); if (results.length) await db.batch(results.map((r) => recount(db, r.account, now)));
}
