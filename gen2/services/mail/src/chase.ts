// If nobody answers: a time to say so, kept with the conversation and let go of when someone does.
import { Refused } from '@inflite/contract';
import { NOT_OFF } from './allowed.ts';
import { subjectOf } from './store.ts';
import { DAY, broke, parsed, type Env, type Row, type Who } from './env.ts';

const OWN = 'SELECT address FROM addresses WHERE account = ?1 UNION SELECT address FROM mailboxes WHERE account = ?1 UNION SELECT address FROM home_addresses WHERE account = ?1';
/** Sets when to say that nobody has answered this person's last message there, or lets it go: for the batch that makes the rest of a change. Refuses when the last word isn't theirs. */
export async function chasing(db: D1Database, account: string, thread: string, at: number | null): Promise<D1PreparedStatement[]> {
  // (once it's been said it stays said, until somebody answers)
  if (at === null) return [db.prepare('UPDATE threads SET chase = NULL, chasing = CASE WHEN quiet IS NULL THEN NULL ELSE chasing END WHERE account = ?1 AND id = ?2').bind(account, thread), db.prepare("UPDATE messages SET chase = NULL WHERE account = ?1 AND thread = ?2 AND state = 'sending'").bind(account, thread)];
  // (what a machine sent, and a copy to themselves, aren't anybody's answer)
  const last = await db.prepare(`SELECT id, state FROM messages WHERE account = ?1 AND thread = ?2 AND (state IN ('sending', 'sent') OR (state = 'received' AND bulk = 0 AND from_address NOT IN (${OWN}))) ORDER BY at DESC, id DESC LIMIT 1`).bind(account, thread).first<Pick<Row, 'id' | 'state'>>();
  if (!last || last.state === 'received') throw new Refused('cannot', 'There’s no message of yours waiting for an answer here.', { field: 'chase' });
  // (one that can still be taken back has it to itself until it's gone)
  return [db.prepare("UPDATE messages SET chase = ?3 WHERE account = ?1 AND id = ?2 AND state = 'sending'").bind(account, last.id, at), db.prepare("UPDATE threads SET chase = ?4, chasing = ?3 WHERE account = ?1 AND id = ?2 AND EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?3 AND state = 'sent')").bind(account, thread, last.id, at)];
}
/** One that only left after its time, having had no connection, is given a day. */
export const dueAt = (chase: number, now: number) => chase > now ? chase : now + DAY;
/** One has really gone: from now its conversation waits. For the batch that says so, just before that does, so that it's done once and never without the other. */
export const waits = (db: D1Database, account: string, id: string, now: number) => db.prepare(`UPDATE threads SET chase = (SELECT CASE WHEN chase > ?3 THEN chase ELSE ?4 END FROM messages WHERE account = ?1 AND id = ?2), chasing = ?2, quiet = NULL
  WHERE account = ?1 AND id = (SELECT thread FROM messages WHERE account = ?1 AND id = ?2 AND state = 'sending' AND claimed IS NOT NULL AND chase IS NOT NULL AND mailbox <> 'gen1')`).bind(account, id, now, dueAt(0, now));
/** Someone has written in a conversation: nobody's waited for there any more. For the batch that keeps the message, and only if it was kept. Something older, read in later, is an answer only if it names what they sent. */
export const heard = (db: D1Database, account: string, m: { id: string; thread: string; at: number; answers: string[] }): D1PreparedStatement[] => [
  db.prepare(`UPDATE threads SET chase = NULL, chasing = NULL, quiet = NULL WHERE account = ?1 AND id = ?3 AND (chase IS NOT NULL OR quiet IS NOT NULL) AND EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2)
    AND (?4 >= coalesce((SELECT at FROM messages WHERE account = ?1 AND id = threads.chasing), 0) OR EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = threads.chasing AND message_id IN (SELECT value FROM json_each(?5))))`).bind(account, m.id, m.thread, m.at, JSON.stringify(m.answers)),
  // (answered before the mailbox it left by had said that it's gone)
  db.prepare("UPDATE messages SET chase = NULL WHERE account = ?1 AND thread = ?3 AND state = 'sending' AND claimed IS NOT NULL AND chase IS NOT NULL AND at <= ?4 AND EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2)").bind(account, m.id, m.thread, m.at),
];

/** Each minute: those whose time has come go back in the inbox, and it's said once. Never one in Spam or the Bin. (A reminder, since they chose the time.) */
export async function chased(env: Env, now: number): Promise<void> {
  const db = env.DB, { results } = await db.prepare(`UPDATE threads SET chase = NULL, quiet = ?1, box = 'inbox', later = NULL, woke = ?1, at = max(at, ?1) WHERE (account, id) IN (SELECT account, id FROM threads WHERE chase <= ?1 AND box NOT IN ('spam', 'bin') AND ${NOT_OFF} LIMIT 50) RETURNING account, id, chasing`).bind(now).all<{ account: string; id: string; chasing: string | null }>();
  for (const t of results) try {
    const m = await db.prepare("SELECT subject, to_json, cc_json, bcc_json FROM messages WHERE account = ?1 AND thread = ?2 AND state IN ('sending', 'sent') ORDER BY id = ?3 DESC, at DESC LIMIT 1").bind(t.account, t.id, t.chasing).first<Pick<Row, 'subject' | 'to_json' | 'cc_json' | 'bcc_json'>>();
    await env.FOUND.send({ do: 'found', account: t.account, items: [], touched: [{ space: t.account, kind: 'mail' }], ...(m ? { tell: [{ account: t.account, title: `No answer yet${await whom(db, t.account, m)}`.slice(0, 200), body: subjectOf(m.subject).slice(0, 200), url: `/people/mail/${t.id}`, tag: t.id, kind: 'reminder' as const }] } : {}) });
  } catch (e) {
    // (they asked to be told, so it's said in the next minute instead)
    broke('chase', e); await db.prepare('UPDATE threads SET chase = ?3, quiet = NULL WHERE account = ?1 AND id = ?2 AND quiet = ?3 AND chase IS NULL').bind(t.account, t.id, now).run().catch((x) => broke('chase:again', x));
  }
}
/** Who hasn't answered, by the name they write under, and how many others there were. */
async function whom(db: D1Database, account: string, m: Pick<Row, 'to_json' | 'cc_json' | 'bcc_json'>): Promise<string> {
  const all = [m.to_json, m.cc_json, m.bcc_json].flatMap((x) => parsed<Who[]>(x, [])), one = all[0], n = all.length - 1; if (!one) return '';
  const name = await db.prepare("SELECT from_name FROM messages WHERE account = ?1 AND from_address = ?2 AND state = 'received' AND doubt = 0 AND from_name <> '' ORDER BY at DESC LIMIT 1").bind(account, one.address).first<string>('from_name');
  return ` from ${name || one.name || one.address}${n ? ` and ${n} other${n > 1 ? 's' : ''}` : ''}`;
}
