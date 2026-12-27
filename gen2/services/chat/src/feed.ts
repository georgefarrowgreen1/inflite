// What's changed for each person, in their own order, so that a device that asks for what's new since a number is told all of
// it and nothing twice. A thing has one row however often it changes, so the feed never grows past what there is.
//
// Every statement here goes in the same batch as the change it's about: `...spread(...)` after it, `...drop(...)` before what's
// going is deleted, since who's told is read from it. A mark's `id` is markId(msg, by); a person's, their account; what's
// kept, its name; `me` has none, ''. An `out` row says that something isn't there for them any more, and goes after 90 days.
import { DAY } from './env.ts';

export type Kind = 'chat' | 'said' | 'mark' | 'person' | 'ask' | 'later' | 'kept' | 'me';
/** These people; whoever's in this chat now; or whoever has a wrap of this message. */
export type Whom = { accounts: string[] } | { chat: string } | { msg: string };
export interface Change { kind: Kind | 'out'; id: string; chat: string | null; seq: number }
export const markId = (msg: string, by: string) => `${msg} ${by}`;
/** What an `out` row is of. */
export const goneOf = (id: string): { kind: Kind; id: string } => { const i = id.indexOf(' '); return { kind: id.slice(0, i) as Kind, id: id.slice(i + 1) }; };
const OUT = 90 * DAY;

/** `?1` is whom: one value, whatever it is, so that fifty people are as good as one (D1 takes a hundred values). */
const who = (w: Whom): [sql: string, value: string] => 'accounts' in w ? ['SELECT value FROM json_each(?1)', JSON.stringify([...new Set(w.accounts)])]
  : 'chat' in w ? ['SELECT account FROM members WHERE chat = ?1 AND left IS NULL', w.chat] : ['SELECT account FROM wraps WHERE msg = ?1', w.msg];
const some = (ids: string | string[]) => [...new Set(Array.isArray(ids) ? ids : [ids])];

/** These things are new or changed for these people: each goes to the end of their feed. */
export function spread(db: D1Database, kind: Kind, ids: string | string[], chat: string | null, whom: Whom): D1PreparedStatement[] {
  const all = some(ids), [them, v] = who(whom), json = JSON.stringify(all); if (!all.length) return [];
  return [
    db.prepare(`UPDATE people SET seq = seq + ?2 WHERE account IN (${them})`).bind(v, all.length),
    // (someone who's lost sight of it and has it again: only the newer is said)
    db.prepare(`DELETE FROM feed WHERE kind = 'out' AND account IN (${them}) AND id IN (SELECT ?2 || ' ' || value FROM json_each(?3))`).bind(v, kind, json),
    db.prepare(`INSERT INTO feed (account, kind, id, chat, seq) SELECT p.account, ?2, t.value, ?3, p.seq - ?4 + 1 + t.key FROM people p JOIN json_each(?5) t WHERE p.account IN (${them})
      ON CONFLICT (account, kind, id) DO UPDATE SET seq = excluded.seq, chat = excluded.chat`).bind(v, kind, chat, all.length, json),
  ];
}
/** These things aren't there for these people any more. Its marks go with a message, so this comes before they're deleted. */
export function drop(db: D1Database, kind: Exclude<Kind, 'mark' | 'me'>, ids: string | string[], chat: string | null, whom: Whom, now = Date.now()): D1PreparedStatement[] {
  const all = some(ids), [them, v] = who(whom), json = JSON.stringify(all); if (!all.length) return [];
  return [
    db.prepare(`UPDATE people SET seq = seq + ?2 WHERE account IN (${them})`).bind(v, all.length),
    ...(kind === 'said' ? [db.prepare(`DELETE FROM feed WHERE kind = 'mark' AND account IN (${them}) AND id IN (SELECT m.msg || ' ' || m."by" FROM json_each(?2) t JOIN marks m ON m.msg = t.value)`).bind(v, json)] : []),
    db.prepare(`DELETE FROM feed WHERE kind = ?2 AND account IN (${them}) AND id IN (SELECT value FROM json_each(?3))`).bind(v, kind, json),
    db.prepare(`INSERT INTO feed (account, kind, id, chat, seq, "at") SELECT p.account, 'out', ?2 || ' ' || t.value, ?3, p.seq - ?4 + 1 + t.key, ?5 FROM people p JOIN json_each(?6) t WHERE p.account IN (${them})
      ON CONFLICT (account, kind, id) DO UPDATE SET seq = excluded.seq, "at" = excluded."at"`).bind(v, kind, chat, all.length, now, json),
  ];
}

/** Where this person's feed has got to: asked before everything's read whole, so that what changes meanwhile comes again, never not at all. */
export const seqOf = async (db: D1Database, account: string) => await db.prepare('SELECT seq FROM people WHERE account = ?1').bind(account).first<number>('seq') ?? 0;
/** What's changed for them since, oldest first, and where that gets to. `again`: it can't be told from there, so they start afresh. */
export async function changes(db: D1Database, account: string, since: number, limit: number): Promise<{ again: true; seq: number } | { again: false; seq: number; more: boolean; rows: Change[] }> {
  // (one batch, so the number and the rows are of one moment)
  const [p, f] = await db.batch<{ seq: number; floor: number } & Change>([db.prepare('SELECT seq, floor FROM people WHERE account = ?1').bind(account), db.prepare('SELECT kind, id, chat, seq FROM feed WHERE account = ?1 AND seq > ?2 ORDER BY seq LIMIT ?3').bind(account, since, limit + 1)]);
  const at = p!.results[0]; if (!at || since < at.floor || since > at.seq) return { again: true, seq: at?.seq ?? 0 };
  const more = f!.results.length > limit, rows = f!.results.slice(0, limit); return { again: false, seq: more ? rows.at(-1)!.seq : at.seq, more, rows };
}
/** Lets go of what's been gone for ninety days. A device that hasn't asked since then starts afresh, so it never keeps something it wasn't told of. */
export const tidyFeed = (db: D1Database, now: number): D1PreparedStatement[] => [
  db.prepare(`UPDATE people SET floor = max(floor, (SELECT max(f.seq) FROM feed f WHERE f.account = people.account AND f."at" < ?1)) WHERE account IN (SELECT account FROM feed WHERE "at" < ?1)`).bind(now - OUT),
  db.prepare('DELETE FROM feed WHERE "at" < ?1').bind(now - OUT),
];
