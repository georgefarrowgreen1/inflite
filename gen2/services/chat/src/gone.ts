// What goes for good: messages that have faded, and everything of someone who's deleted their account. (Something taken back
// stays, and says so: said.ts.)
import type { Env } from './env.ts';
import { drop, spread } from './feed.ts';
import { letGo } from './files.ts';
import { MARK_SIZE, must, sure, unsaid } from './store.ts';
import { settle } from './tell.ts';

type Statement = D1PreparedStatement;
export const THOSE = '(SELECT value FROM json_each(?1))';
export interface Lot { chat: string; ids: string[]; accounts: string[] }
/** These messages by who has them: most of a chat's are the same people's, so there are few lots however many messages. (A bare note is whoever's was there.) */
export async function lots(db: D1Database, msgs: string[]): Promise<Lot[]> {
  const { results } = await db.prepare(`SELECT s.id, s.chat, coalesce((SELECT group_concat(account, ' ') FROM (SELECT account FROM wraps WHERE msg = s.id ORDER BY account)), CASE WHEN s.note IS NOT NULL AND s.body IS NULL THEN (SELECT group_concat(account, ' ') FROM (SELECT account FROM members WHERE chat = s.chat AND joined <= s."at" AND (left IS NULL OR left >= s."at") ORDER BY account)) END, '') AS who
    FROM said s WHERE s.id IN ${THOSE} ORDER BY s.chat, s."at"`).bind(JSON.stringify(msgs)).all<{ id: string; chat: string; who: string }>();
  const out = new Map<string, Lot>(); for (const r of results) { const k = `${r.chat} ${r.who}`; (out.get(k) ?? out.set(k, { chat: r.chat, ids: [], accounts: r.who.split(' ').filter(Boolean) }).get(k)!).ids.push(r.id); } return [...out.values()];
}
/** Takes these messages away, and all that's on them, from everyone who has them. The files' bytes go with the next `swept`. Null: something about
 *  them changed meanwhile, and nothing's gone. Otherwise, whoever had one. */
export async function wiped(env: Env, msgs: string[], now: number, still: Statement[] = []): Promise<string[] | null> {
  if (!msgs.length) return []; const db = env.DB, those = JSON.stringify(msgs), all = await lots(db, msgs);
  const [n, by] = await db.batch<{ n: number; by: string }>([db.prepare(`SELECT count(*) AS n FROM wraps WHERE msg IN ${THOSE}`).bind(those), db.prepare(`SELECT DISTINCT "by" FROM said WHERE id IN ${THOSE}`).bind(those)]);
  const off = (what: string, of: string) => db.prepare(`UPDATE room SET words = max(0, words - (SELECT coalesce(sum(${what}), 0) FROM ${of} AND "by" = room.account)) WHERE account IN (SELECT "by" FROM ${of})`).bind(those);
  const ok = await sure(db, [
    // (nobody's been given one since it was looked at, or their device would never hear that it's gone)
    must(db, `SELECT 1 WHERE (SELECT count(*) FROM wraps WHERE msg IN ${THOSE}) = ?2`, those, n!.results[0]!.n), ...still,
    ...all.flatMap((l) => [...drop(db, 'said', l.ids, l.chat, { accounts: l.accounts }, now), ...spread(db, 'chat', l.chat, l.chat, { accounts: l.accounts })]),
    // (and out of the lists of those who'd deleted one for themselves)
    db.prepare(`DELETE FROM feed WHERE kind = 'mark' AND id IN (SELECT msg || ' ' || "by" FROM marks WHERE msg IN ${THOSE})`).bind(those), db.prepare(`DELETE FROM feed WHERE kind = 'said' AND id IN ${THOSE}`).bind(those),
    off('size', `said WHERE id IN ${THOSE}`), off(MARK_SIZE, `marks WHERE msg IN ${THOSE}`), ...letGo(db, msgs), ...by!.results.map((r) => unsaid(db, r.by)),
    ...['marks', 'wraps'].map((t) => db.prepare(`DELETE FROM ${t} WHERE msg IN ${THOSE}`).bind(those)), db.prepare(`DELETE FROM said WHERE id IN ${THOSE}`).bind(those),
    // (and nobody's told of something that isn't there any more)
    ...[...new Set(all.map((l) => l.chat))].map((chat) => settle(db, chat, null)),
  ]);
  return ok ? [...new Set(all.flatMap((l) => l.accounts))] : null;
}
