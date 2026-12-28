// Who mail comes from: where each sender's belongs, whether their pictures show, and whom this person writes to.
import { Refused, type AnswerOf } from '@inflite/contract';
import { together, type Context, type Handlers } from '@inflite/server';
import { ownOf } from './addresses.ts';
import { stopFor } from './stop.ts';
import { lower, type Env, type Row } from './env.ts';

/* ---- where their mail belongs ---- */
/** Which of their addresses a message came to. Before that was kept, it's the one its mailbox has. */
const CAME = "coalesce(came, CASE WHEN mailbox = 'inflite' THEN (SELECT address FROM addresses a WHERE a.account = messages.account) ELSE (SELECT address FROM mailboxes b WHERE b.account = messages.account AND b.id = messages.mailbox) END)";
/** From someone. (Named, or this database reads all of a person's messages to find a few: it guesses that's quicker) */
const FROM = 'INDEXED BY messages_sender';
/** Not one that asks a list to stop, which ./stop.ts names so: that isn't writing to someone, nor is what answers it from a person. */
const written = (m: string) => `substr(${m}.id, 1, 4) <> 'ask_'`;
/** Puts a message where it belongs, or all that's come from someone or to one of their addresses: as they've decided for its
 *  sender, or for the address it came to; with people's if it answers something they'd written; otherwise by what it is. It's
 *  the same as it comes and whenever a decision changes, so taking one back puts each where it was. (One from before any of
 *  this was kept goes back to saying nothing, and what it is says.) */
export function placed(db: D1Database, account: string, o: { id: string } | { from: string } | { came: string }): D1PreparedStatement {
  const [which, v] = 'id' in o ? ['id', o.id] : 'from' in o ? ['from_address', o.from] : [CAME, o.came];
  return db.prepare(`UPDATE messages ${'from' in o ? FROM : ''} SET news = CASE coalesce((SELECT sort FROM senders s WHERE s.account = messages.account AND s.address = messages.from_address), (SELECT sort FROM manners n WHERE n.account = messages.account AND n.address = ${CAME})) WHEN 'updates' THEN 1 WHEN 'people' THEN 0
    ELSE CASE WHEN came IS NOT NULL THEN CASE WHEN EXISTS (SELECT 1 FROM messages w WHERE w.account = messages.account AND w.thread = messages.thread AND w.state IN ('sending', 'sent') AND ${written('w')} AND w.at <= messages.at) THEN 0 ELSE bulk END END END WHERE account = ?1 AND state = 'received' AND ${which} = ?2`).bind(account, v);
}

/* ---- what's been decided about one ---- */
type Decided = AnswerOf<'mail.sender'>['before'];
/** What a row says. Someone in Spam has no pictures shown, whatever was decided before that; let back in, it's as it was. */
interface Said { sort: Decided['sort']; pictures: number | null; unwanted: number; known: number | null }
const SAID = 's.sort, s.pictures, s.known, EXISTS (SELECT 1 FROM unwanted u WHERE u.account = ?1 AND u.address = t.address) AS unwanted', decided = (r: Said | null): Decided => ({ sort: r?.sort ?? null, pictures: !!r?.pictures && !r.unwanted, unwanted: !!r?.unwanted, ...(r?.known ? { known: true } : {}) });
const saidOf = (db: D1Database, account: string, address: string) => db.prepare(`SELECT ${SAID} FROM (SELECT ?2 AS address) t LEFT JOIN senders s ON s.account = ?1 AND s.address = t.address`).bind(account, address).first<Said>().then(decided);
/** The name they last used, by a message nothing's wrong with. */
const named = (address: string) => `(SELECT n.from_name FROM messages n ${FROM} WHERE n.account = ?1 AND n.from_address = ${address} AND n.state = 'received' AND n.doubt = 0 AND n.from_name <> '' ORDER BY n.at DESC LIMIT 1)`;
/** Which of these messages show their pictures without being asked: only those proved to be from someone whose they always want. */
export async function pictured(db: D1Database, account: string, rows: Pick<Row, 'id' | 'state' | 'from_address' | 'proved'>[]): Promise<Set<string>> {
  const sure = rows.filter((m) => m.state === 'received' && m.proved === 1); if (!sure.length) return new Set();
  const { results } = await db.prepare('SELECT address FROM senders WHERE account = ?1 AND pictures = 1 AND address IN (SELECT value FROM json_each(?2)) AND address NOT IN (SELECT address FROM unwanted WHERE account = ?1)').bind(account, JSON.stringify([...new Set(sure.map((m) => m.from_address))])).all<{ address: string }>(), who = new Set(results.map((r) => r.address));
  return new Set(sure.filter((m) => who.has(m.from_address)).map((m) => m.id));
}
async function decide(c: Context<'mail.sender', Env>): Promise<AnswerOf<'mail.sender'>> {
  const { env, mine, body: b } = c, db = env.DB, address = lower(b.address); if (!/^\S+@[^\s@]+$/.test(address)) throw new Refused('bad_request', 'That isn’t an email address.', { field: 'address' });
  const [before, own, homes] = await Promise.all([saidOf(db, mine, address), b.unwanted ? ownOf(env, mine) : [], b.unwanted ? db.prepare('SELECT 1 FROM domains WHERE account = ?1 AND domain = ?2').bind(mine, address.split('@').pop()).first() : null]);
  if (homes || own.some((o) => o.address === address)) throw new Refused('cannot', 'That’s your own address, so its mail isn’t sent to Spam.', { field: 'unwanted' });
  // (it would only ever be done for a message that's proved: with none of theirs, saying yes would be a promise that nothing keeps)
  if (b.pictures && !(await db.prepare(`SELECT 1 FROM senders WHERE account = ?1 AND address = ?2 AND pictures = 1 UNION ALL SELECT 1 FROM messages ${FROM} WHERE account = ?1 AND from_address = ?2 AND state = 'received' AND proved = 1 LIMIT 1`).bind(mine, address).first())) throw new Refused('cannot', 'InFlite can’t be sure who sent this, so their pictures only show when you ask.', { field: 'pictures' });
  const to = Object.entries({ sort: b.sort, pictures: b.pictures === undefined ? undefined : Number(b.pictures) }).filter(([, v]) => v !== undefined), ops: (D1PreparedStatement | false)[] = to.length ? [
    db.prepare(`INSERT INTO senders (account, address, name) VALUES (?1, ?2, coalesce(${named('?2')}, '')) ON CONFLICT DO NOTHING`).bind(mine, address),
    db.prepare(`UPDATE senders SET ${to.map(([k], i) => `${k} = ?${i + 3}`).join(', ')} WHERE account = ?1 AND address = ?2`).bind(mine, address, ...to.map(([, v]) => v)),
    // (asked for again, or by two at once, what's here still ends as the last one says)
    b.sort !== undefined && placed(db, mine, { from: address }),
    // (nothing's decided about them any more, and they've never been written to: there's no more to say)
    db.prepare('DELETE FROM senders WHERE account = ?1 AND address = ?2 AND sort IS NULL AND pictures = 0 AND used = 0 AND known = 0').bind(mine, address)] : [];
  if (b.known !== undefined) ops.push(...letIn(db, mine, address, b.known)); if (b.known && b.unwanted === undefined) ops.push(db.prepare('DELETE FROM unwanted WHERE account = ?1 AND address = ?2').bind(mine, address));
  if (b.unwanted !== undefined) ops.push(b.unwanted ? db.prepare('INSERT INTO unwanted (account, address, at) VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING').bind(mine, address, +c.now) : db.prepare('DELETE FROM unwanted WHERE account = ?1 AND address = ?2').bind(mine, address));
  if (ops.length) { await together(db, ops); c.touch(mine, 'mail'); } return { before };
}

/* ---- who a conversation is from ---- */
export type About = NonNullable<AnswerOf<'mail.thread'>['about']>;
/** Who a conversation is from, by the newest message in it that isn't this person's own, and what's been decided about them. Null when nobody else has written in it, or there's no saying who. */
export async function aboutOf(env: Env, account: string, thread: string): Promise<About | null> {
  const db = env.DB, m = await db.prepare("SELECT * FROM messages WHERE account = ?1 AND thread = ?2 AND state = 'received' AND from_address <> '' AND from_address NOT IN (SELECT address FROM addresses WHERE account = ?1 UNION SELECT address FROM mailboxes WHERE account = ?1 UNION SELECT address FROM home_addresses WHERE account = ?1) ORDER BY at DESC, id DESC LIMIT 1").bind(account, thread).first<Row>(); if (!m) return null;
  // (their last six besides these, which are being opened now: whether they opened others is what's worth knowing)
  const [said, stop, seen] = await Promise.all([saidOf(db, account, m.from_address), stopFor(env, account, m), db.prepare(`SELECT count(*) AS n, coalesce(sum(unread = 0), 0) AS opened FROM (SELECT unread FROM messages ${FROM} WHERE account = ?1 AND from_address = ?2 AND state = 'received' AND thread <> ?3 ORDER BY at DESC, id DESC LIMIT 6)`).bind(account, m.from_address, thread).first<{ n: number; opened: number }>()]);
  // (for one from before it was kept, looking for how to stop finds out whether it's proved, too)
  const proved = m.proved ?? await db.prepare('SELECT proved FROM messages WHERE account = ?1 AND id = ?2').bind(account, m.id).first<number>('proved');
  return { address: m.from_address, name: m.from_name, sort: said.sort, pictures: said.pictures, sure: proved === 1, stop, ...(seen?.n ? { opened: { of: seen.n, read: seen.opened } } : {}) };
}

/** They're known from now on, and what's here from them is as anyone's; or that's taken back, and it's as it was. For a batch. */
export const letIn = (db: D1Database, account: string, address: string, known = true): D1PreparedStatement[] => [
  known ? db.prepare('INSERT INTO senders (account, address, known) VALUES (?1, ?2, 1) ON CONFLICT (account, address) DO UPDATE SET known = 1').bind(account, address) : db.prepare('UPDATE senders SET known = 0 WHERE account = ?1 AND address = ?2').bind(account, address),
  db.prepare('UPDATE messages INDEXED BY messages_sender SET fine = ?3 WHERE account = ?1 AND from_address = ?2 AND state = \'received\' AND (stranger = 1 OR wary IS NOT NULL)').bind(account, address, Number(known)),
  ...(known ? [] : [db.prepare('DELETE FROM senders WHERE account = ?1 AND address = ?2 AND sort IS NULL AND pictures = 0 AND used = 0').bind(account, address)])];

/* ---- whom they write to ---- */
const WHO = "lower(json_extract(p.value, '$.address'))", EACH = `${WHO} AS address, max(coalesce(json_extract(p.value, '$.name'), '')) AS name, max(m.at) AS last`;
/** Everyone a message that's gone was to. */
const went = (from: string) => `FROM messages m ${from}, json_each(json_array(json(m.to_json), json(m.cc_json), json(m.bcc_json))) l, json_each(l.value) p WHERE m.account = ?1 AND m.state = 'sent' AND m.state <> 'received' AND ${written('m')} AND ${WHO} LIKE '_%@_%'`, WENT = went('INDEXED BY messages_state');
/** One has gone: whom it went to is remembered, to be suggested even once it's been deleted. For the batch that says it's sent, after that. */
export const wrote = (db: D1Database, account: string, id: string): D1PreparedStatement => db.prepare(`INSERT INTO senders (account, address, name, used, last) SELECT ?1, address, name, 1, last FROM (SELECT ${EACH} ${went('')} AND m.id = ?2 GROUP BY 1) WHERE 1 ON CONFLICT (account, address) DO UPDATE SET used = used + 1, last = max(last, excluded.last), name = CASE WHEN senders.name = '' THEN excluded.name ELSE senders.name END`).bind(account, id);
/** Whoever they've written to isn't new to them. Beside `wrote`. */
export const metNow = (db: D1Database, account: string, id: string): D1PreparedStatement => db.prepare(`UPDATE messages SET stranger = 0 WHERE account = ?1 AND state = 'received' AND stranger = 1 AND from_address IN (SELECT ${WHO} ${went('')} AND m.id = ?2)`).bind(account, id);
/** Whether they've ever written to this address: by what's remembered, or by what's still here from before that, or from another mail app. */
export const writesTo = async (db: D1Database, account: string, address: string): Promise<boolean> => !!(await db.prepare(`SELECT 1 WHERE EXISTS (SELECT 1 FROM senders WHERE account = ?1 AND address = ?2 AND used > 0) OR EXISTS (SELECT 1 ${WENT} AND ${WHO} = ?2)`).bind(account, lower(address)).first());
/** Whom they write to, lately first; or only those they've decided something about, with those who are only in Spam last: there may be more of them than there's room for. */
async function people(c: Context<'mail.known', Env>): Promise<AnswerOf<'mail.known'>> {
  const them = c.query.decided ? "SELECT address, max(name) AS name, max(last) AS last FROM (SELECT address, name, last FROM senders WHERE account = ?1 AND (sort IS NOT NULL OR pictures = 1) UNION ALL SELECT address, '', -1 FROM unwanted WHERE account = ?1) GROUP BY 1"
    : `SELECT address, max(name) AS name, max(last) AS last FROM (SELECT address, name, last FROM senders WHERE account = ?1 AND used > 0 UNION ALL SELECT ${EACH} ${WENT} GROUP BY 1) GROUP BY 1`;
  const { results } = await c.env.DB.prepare(`SELECT t.address, coalesce(${named('t.address')}, t.name) AS name, ${SAID} FROM (${them} ORDER BY last DESC, address LIMIT 500) t LEFT JOIN senders s ON s.account = ?1 AND s.address = t.address ORDER BY t.last DESC, t.address`).bind(c.mine).all<Said & { address: string; name: string }>();
  return { people: results.map((r) => ({ address: r.address, name: r.name, ...decided(r) })) };
}

export const senderViews: Pick<Handlers<'mail', Env>, 'mail.sender' | 'mail.known'> = { 'mail.sender': decide, 'mail.known': people };
