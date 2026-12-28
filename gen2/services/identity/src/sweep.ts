// Once a day: tidy up, tell the first generation what it hasn't heard, and look for accounts deleted there. One that has gone
// takes nothing with it: everything here stays, the way in from there is shut, and whoever's it was is told once. Only someone
// who asks for it here is removed, or somebody who never came here and has gone from there, by the front door, from every service (`identity.gone`, then each service's own remove).
import { Refused } from '@inflite/contract';
import { chunks, iso, together } from '@inflite/server';
import { CHANGED, DAY, HOUR, KEPT, type Env } from './env.ts';
import { goneSince } from './first.ts';
import { aliveOf, connected, ownWay, payOwed } from './gen1.ts';
import { dayIn, goingOf, haveCome } from './store.ts';

export interface Swept { tidied: number; back: number; owed: number; asked: number; missing: number; marked: number; held: boolean; /** those whose going was put off, as a night was missed */ late: number }
/** Longer than this since the last one, and a night was missed. */
export const MISSED = 30 * HOUR;
/** How long before anyone goes they're told so. */
export const TOLD = 2 * DAY;
/** Of someone marked as going: they asked to, and were told in time. Anything else is the version before's mark. */
export const GOES = `(leaves IS NOT NULL AND leaves_told <= gone - ${TOLD})`;
/** A copy, `w`, for someone who started again with a new key, once the one it needs isn't kept any more. */
const LOST = "w.kind = 'trusted' AND w.shut IS NOT NULL AND NOT EXISTS (SELECT 1 FROM old_keys o WHERE o.account = w.whose AND o.epoch = w.shut)";
export async function sweep(env: Env, now = Date.now()): Promise<Swept> {
  const db = env.DB, day = (t: number) => iso(t).slice(0, 10), r = await together(db, [
    haveCome(db), db.prepare('DELETE FROM ceremonies WHERE expires < ?').bind(now), db.prepare('DELETE FROM qr WHERE expires < ?').bind(now), db.prepare('DELETE FROM recoveries WHERE expires < ?').bind(now),
    db.prepare("DELETE FROM wraps WHERE kind = 'device' AND whose IN (SELECT id FROM sessions WHERE seen < ?1 OR created < ?2)").bind(now - 180 * DAY, now - 365 * DAY), db.prepare('DELETE FROM sessions WHERE seen < ? OR created < ?').bind(now - 180 * DAY, now - 365 * DAY), db.prepare('DELETE FROM tokens WHERE expires < ?').bind(now),
    db.prepare('DELETE FROM invites WHERE COALESCE(used, expires) < ?').bind(now - 30 * DAY), db.prepare('DELETE FROM events WHERE at < ?').bind(now - 365 * DAY), db.prepare('DELETE FROM once WHERE at < ?').bind(now - DAY),
    db.prepare('DELETE FROM notices WHERE at < ?').bind(now - 2 * DAY), db.prepare('DELETE FROM names WHERE until < ?').bind(now),
    db.prepare('DELETE FROM email_undos WHERE expires < ?').bind(now), db.prepare('DELETE FROM email_changes WHERE expires < ?1 AND day < ?1 - ?2').bind(now, DAY), db.prepare("DELETE FROM reports WHERE state = 'closed' AND closed < ?1 OR at < ?1").bind(now - 365 * DAY),
    // (a way back in stays with the sign-in it made: that's what lets its first passkey be added)
    db.prepare('DELETE FROM backs WHERE expires < ? AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.id = backs.session)').bind(now - DAY), db.prepare('DELETE FROM old_keys WHERE until < ?').bind(now),
    // (what somebody locked to an earlier key goes with it, as nothing can open it now, and the version before 2.5 would take it for a way in. `shut`: which key)
    db.prepare(`INSERT INTO events (account, at, say) SELECT w.account, ?1, h.name || ' can’t help you back in any more' FROM wraps w JOIN accounts h ON h.id = w.whose WHERE ${LOST}`).bind(now), db.prepare(`DELETE FROM wraps AS w WHERE ${LOST}`), db.prepare('DELETE FROM uses WHERE day < ?').bind(day(now - 30 * DAY)),
    // (one that ran out by itself takes what it did with it)
    db.prepare('DELETE FROM did WHERE at < ? OR access NOT IN (SELECT id FROM apps UNION ALL SELECT id FROM tokens)').bind(now - 30 * DAY), db.prepare(`DELETE FROM did WHERE id IN (SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY access, ${CHANGED} ORDER BY at DESC, id DESC) AS nth FROM did) WHERE nth > ?)`).bind(KEPT),
    db.prepare('DELETE FROM letters WHERE at < ?').bind(now - 365 * DAY), db.prepare('DELETE FROM owner_log WHERE at < ?').bind(now - 365 * DAY),
    db.prepare('DELETE FROM paces WHERE minute < ?').bind(Math.floor((now - DAY) / 60e3)),
    db.prepare('DELETE FROM senders WHERE day < ?').bind(day(now)), db.prepare("DELETE FROM settings WHERE k = 'salt' AND at < ?").bind(Date.parse(day(now))),
  ]);
  // (anyone going who didn't ask to, or not until later, was marked by the version before 2.1, for an older account that had gone. They're let back
  //  in, whether or not the first generation answers, and it's looked at afresh. Whoever did ask is signed out)
  const [back] = await db.batch([db.prepare(`UPDATE accounts SET gone = NULL, gone_seen = ? WHERE gone IS NOT NULL AND ${GOES} IS NOT TRUE`).bind(now), ...['sessions', 'tokens', 'apps', 'did'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account IN (SELECT id FROM accounts WHERE gone IS NOT NULL AND leaves IS NOT NULL)`))]);
  const out: Swept = { tidied: r.reduce((n, x) => n + x.meta.changes, 0), back: back!.meta.changes, owed: 0, asked: 0, missing: 0, marked: 0, held: false, late: await putOff(db, now) };
  if (!connected(env)) return out;
  // (one that's failing says nothing about the rest)
  out.owed = await payOwed(env); const seen = await look(env, now); if (!seen) return { ...out, held: true };
  out.asked = seen.asked; out.missing = seen.gone.length; out.held = tooMany(out.missing, out.asked); if (!out.held) out.marked = await believe(env, seen, now);
  if (!out.held) await goneSince(env, now).catch((e: unknown) => { if (!(e instanceof Refused)) throw e; }); return out;
}
/** The version before takes no notice of anyone's date: whoever asked to go uses InFlite as though they hadn't. So if a night was missed, everyone
 *  waiting has at least fourteen days again and hears so, before this one's written down. A day too long can be put right, and a day too short can't.
 *  With nothing written down it's the first night there is, and there's nobody it could have missed. */
async function putOff(db: D1Database, now: number): Promise<number> {
  const last = await db.prepare("SELECT at FROM ran WHERE what = 'sweep'").first<number>('at'), leaves = now + 14 * DAY, ran = db.prepare("INSERT INTO ran (what, at) VALUES ('sweep', ?) ON CONFLICT (what) DO UPDATE SET at = MAX(at, excluded.at)").bind(now);
  const going = last !== null && last < now - MISSED ? (await db.prepare('SELECT id, zone, leaves, leaves_by FROM accounts WHERE leaves IS NOT NULL AND gone IS NULL').all<{ id: string; zone: string; leaves: number; leaves_by: string | null }>()).results : []; if (!going.length) { await ran.run(); return 0; }
  // (someone who's never come doesn't know there's an account here, so they hear nothing of it, and `leaves_told` says that they needn't)
  const list = JSON.stringify(going.map((a) => ({ id: a.id, title: `Your account will now be deleted on ${dayIn(a.zone, Math.max(a.leaves, leaves))}`, body: goingOf(a.leaves_by) }))), which = "(SELECT value ->> 'id' FROM json_each(?1))";
  await db.batch([
    db.prepare(`DELETE FROM notices WHERE tag = 'leaving' AND account IN ${which}`).bind(list),
    db.prepare(`${TELL} SELECT a.id, ?2, j.value ->> 'title', j.value ->> 'body', 'leaving' FROM json_each(?1) j JOIN accounts a ON a.id = j.value ->> 'id' WHERE a.leaves IS NOT NULL AND a.gone IS NULL AND a.waiting IS NULL`).bind(list, now),
    db.prepare(`UPDATE accounts SET leaves = MAX(leaves, ?2), leaves_told = CASE WHEN waiting IS NOT NULL THEN ?3 END WHERE id IN ${which} AND leaves IS NOT NULL AND gone IS NULL`).bind(list, leaves, now), ran,
  ]);
  return going.length;
}

/* ---- accounts deleted in the first generation ---- */
/** The older accounts that are asked about: not one still to be made there, nor one that's known to have gone. */
const ASKED = 'gen1 IS NOT NULL AND gen1_wanted = 0 AND gen1_gone IS NULL AND gone IS NULL';
/** More at once than would leave by themselves: it's a first generation that's broken, or the wrong one. */
const tooMany = (missing: number, asked: number) => missing > 1 && missing * 2 >= asked || missing > Math.max(3, asked / 5);
/** How many couldn't be found the last time it answered, when that's too many to believe. Otherwise none, and none once it's been stopped: nobody can look again. */
export async function unsure(db: D1Database): Promise<number> { const n = (await db.prepare(`SELECT COUNT(*) AS asked, COUNT(gone_seen) AS missing FROM accounts WHERE ${ASKED} AND NOT EXISTS (SELECT 1 FROM settings WHERE k = 'first' AND v = 'shut')`).first<{ asked: number; missing: number }>())!; return tooMany(n.missing, n.asked) ? n.missing : 0; }

interface Seen { asked: number; gone: string[]; deleting: string[] }
const IN = 'gen1 IN (SELECT value FROM json_each(?1))', TELL = 'INSERT INTO notices (account, at, title, body, tag)', NOTE = 'INSERT INTO events (account, at, say)';
const OVER = "DELETE FROM ran WHERE what = 'unsure'", OWNER = "accounts o WHERE o.role = 'owner' AND o.gone IS NULL";
/** Asks who's still there, and writes down since when anyone's been missing. Null: it isn't answering, so nothing's changed.
 *  Too many to believe, whoever runs InFlite is told, and `ran` keeps that they have been until it's over: some may have been missing since before. */
async function look(env: Env, now: number): Promise<Seen | null> {
  const db = env.DB, { results } = await db.prepare(`SELECT gen1 FROM accounts WHERE ${ASKED}`).all<{ gen1: string }>(), s: Seen = { asked: results.length, gone: [], deleting: [] }, alive: string[] = [];
  for (const some of chunks(results.map((x) => x.gen1), 200)) {
    const a = await aliveOf(env, some).catch((e: unknown) => { if (e instanceof Refused) return null; throw e; }); if (!a) return null;
    alive.push(...a.alive); s.deleting.push(...a.deleting); s.gone.push(...a.gone.filter((id) => some.includes(id)));
  }
  await together(db, [
    db.prepare(`UPDATE accounts SET gone_seen = ?2 WHERE ${IN} AND ${ASKED} AND gone_seen IS NULL`).bind(JSON.stringify(s.gone), now), db.prepare(`UPDATE accounts SET gone_seen = NULL WHERE ${IN} AND ${ASKED} AND gone_seen IS NOT NULL`).bind(JSON.stringify([...alive, ...s.deleting])),
    // (called off there, it isn't going any more: that they were told is still in their list, and nothing here waits on it)
    db.prepare(`UPDATE accounts SET gen1_told = NULL WHERE ${IN} AND ${ASKED} AND gen1_told IS NOT NULL`).bind(JSON.stringify(alive)),
    ...tooMany(s.gone.length, s.asked) ? [db.prepare(`${TELL} SELECT o.id, ?1, ?2, ?3, 'running' FROM ${OWNER} AND NOT EXISTS (SELECT 1 FROM ran WHERE what = 'unsure')`).bind(now, `${s.gone.length} of ${s.asked} older accounts couldn’t be found`, 'Nothing’s changed for them here. The older InFlite may be having trouble, or they may have gone. It’s looked at again each night.'), db.prepare("INSERT OR IGNORE INTO ran (what, at) VALUES ('unsure', ?)").bind(now)] : [db.prepare(OVER)],
  ]);
  return s;
}
const GOING = 'Your older InFlite account is being deleted', GONE = 'Your older InFlite account was deleted';
const STAYS = 'Everything in InFlite here stays. If you meant to leave altogether, delete your account in Settings.', ADD = 'Everything in InFlite here stays, but that account was your only way to sign in. Add a passkey in Settings now, so that you can get back in.';
/** Whoever's among the missing, ?1, and was twenty hours before ?2 as well. */
const SURE = `FROM accounts WHERE ${IN} AND ${ASKED} AND gone_seen <= ?2 - ${20 * HOUR}`;
/** Marks whoever's missing and was twenty hours ago, and tells people whose account there has gone, or is going. Answers how many were marked. */
async function believe(env: Env, s: Seen, now: number): Promise<number> {
  const db = env.DB, gone = JSON.stringify(s.gone), going = JSON.stringify(s.deleting), own = ownWay('accounts.id', '?6');
  // (one made there for Chat was never theirs to know of, and someone who's asked to leave has no use for what stays)
  const theirs = 'gen1_made = 0 AND leaves IS NULL AND waiting IS NULL', goes = now + 30 * DAY, unsaid = 'NOT EXISTS (SELECT 1 FROM events e WHERE e.account = accounts.id AND e.say = ?3)', leaving = `FROM accounts WHERE ${IN} AND ${ASKED} AND ${theirs} AND gen1_told IS NULL`;
  const r = await db.batch([
    // (somebody waiting who's deleted theirs there has asked to be deleted, and doesn't know there's a copy. So it goes, with a month for whoever runs InFlite to hear of it)
    db.prepare(`${TELL} SELECT o.id, ?2, w.name || ' deleted their account in the older InFlite', ?3, 'running' FROM (SELECT name, waiting ${SURE} AND waiting IS NOT NULL AND leaves IS NULL) w JOIN ${OWNER}`).bind(gone, now, `They’d never come here, so what was brought across for them goes too, on ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' }).format(goes)}.`),
    db.prepare(`UPDATE accounts SET leaves = ?3, leaves_told = ?2, leaves_by = NULL WHERE id IN (SELECT id ${SURE} AND waiting IS NOT NULL AND leaves IS NULL)`).bind(gone, now, goes),
    // (told already that it was going, they hear again only if there's something for them to do. The version before told some the first time it was missing, and that's in their list)
    db.prepare(`${TELL} SELECT id, ?2, ?3, CASE WHEN ${own} THEN ?4 ELSE ?5 END, 'access' ${SURE} AND ${theirs} AND (gen1_told IS NULL AND ${unsaid} OR NOT ${own})`).bind(gone, now, GONE, STAYS, ADD, env.RP_ID), db.prepare(`${NOTE} SELECT id, ?2, ?3 ${SURE} AND ${theirs} AND ${unsaid}`).bind(gone, now, GONE),
    db.prepare(`${TELL} SELECT o.id, ?2, CASE n WHEN 1 THEN 'A chat account has gone from the older InFlite' ELSE n || ' chat accounts have gone from the older InFlite' END, ?3, 'running' FROM (SELECT COUNT(*) AS n ${SURE} AND gen1_made = 1) JOIN ${OWNER} AND n > 0`).bind(gone, now, 'It was made there when someone joined here, so that they could chat. Everything they have here stays, but Chat won’t work for them.'),
    // (what they're signed in with here rests on nothing there now. `gen1_shut` also keeps them from the version before, which marks nobody whose way in is shut)
    db.prepare(`UPDATE sessions SET lone = 0 WHERE lone = 1 AND account IN (SELECT id ${SURE})`).bind(gone, now), db.prepare(`UPDATE accounts SET gen1_gone = ?2, gen1_shut = 1, gen1_told = CASE WHEN ${theirs} THEN COALESCE(gen1_told, ?2) ELSE gen1_told END WHERE id IN (SELECT id ${SURE})`).bind(gone, now),
    db.prepare(`${TELL} SELECT id, ?2, ?3, ?4, 'access' ${leaving} AND ${unsaid}`).bind(going, now, GOING, STAYS), db.prepare(`${NOTE} SELECT id, ?2, ?3 ${leaving} AND ${unsaid}`).bind(going, now, GOING), db.prepare(`UPDATE accounts SET gen1_told = ?2 WHERE id IN (SELECT id ${leaving})`).bind(going, now),
    // (once they're believed, too many at once is another time)
    db.prepare(OVER),
  ]);
  return r[MARKED]!.meta.changes;
}
/** Which of those statements marks them. */
const MARKED = 6;
/** Whoever runs InFlite says they really have gone, all `n` of them. It's asked once more first, and only those still missing, and missed for twenty hours, are marked. */
export async function agree(env: Env, n: number, now = Date.now()): Promise<number> {
  if (!n || await unsure(env.DB) !== n) throw new Refused('changed_elsewhere', 'That number has changed since you looked. Look again first.', { field: 'n' });
  const seen = connected(env) ? await look(env, now) : null; if (!seen) throw new Refused('source_down', 'The older InFlite isn’t answering, so nothing’s changed. Try again later.');
  if (seen.gone.length && !await env.DB.prepare(`SELECT 1 ${SURE}`).bind(JSON.stringify(seen.gone), now).first()) throw new Refused('cannot', 'They were first missed less than a day ago. Look again tomorrow.'); return believe(env, seen, now);
}
