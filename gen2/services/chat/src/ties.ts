// What core has still to hear of: who's friends, and who has blocked whom. store.ts writes a row each way with whatever changed it
// (`tie`), and the front door takes them to core straight after. One stays here until core's heard, so none is lost.
import type { C, Views } from './env.ts';

const HERE = "substr(t.account, 1, 4) <> 'old_' AND substr(t.other, 1, 4) <> 'old_'";

export const tieViews: Views<'chat.ties' | 'chat.ties.told'> = {
  // (only between two who have an account here: the others' go once they've come across. What the person asking has just done comes first, however many there are)
  async 'chat.ties'(c: C<'chat.ties'>) {
    const { results } = await c.env.DB.prepare(`SELECT t.account, t.other, t.friends, t.blocked, t."at", p.name FROM ties t LEFT JOIN people p ON p.account = t.other WHERE t.told IS NULL AND ${HERE} ORDER BY t.account = ?1 OR t.other = ?1 DESC, t.blocked DESC, t."at", t.account, t.other LIMIT 100`).bind(c.actor.account).all<{ account: string; other: string; friends: number; blocked: number; at: number; name: string | null }>();
    return { ties: results.map((t) => ({ account: t.account, other: t.other, name: t.name ?? '', friends: !!t.friends, blocked: !!t.blocked, at: t.at })) };
  },
  // (one that's changed since it was given is still owed)
  async 'chat.ties.told'(c: C<'chat.ties.told'>) {
    const db = c.env.DB, told = JSON.stringify(c.body.told), THESE = `(account, other, "at") IN (SELECT value ->> 'account', value ->> 'other', value ->> 'at' FROM json_each(?1))`;
    // (and once it's heard that somebody who's deleted their account is nobody's friend, there's nothing to keep of them)
    if (c.body.told.length) await db.batch([db.prepare(`UPDATE ties SET told = "at" WHERE ${THESE}`).bind(told), db.prepare(`DELETE FROM ties WHERE ${THESE} AND friends = 0 AND blocked = 0 AND other NOT IN (SELECT account FROM people)`).bind(told)]);
    return { ok: true as const };
  },
};
