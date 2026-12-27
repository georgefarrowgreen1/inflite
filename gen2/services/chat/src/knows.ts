// Whose photo someone may see: one piece of SQL, for one person and for the list of them, so that the two can't disagree. Core has
// the photos, and rules of its own for people who share a space.
import type { C, Views } from './env.ts';
import { noBlock } from './store.ts';

/** Everyone ?1 may see: they chat; they're both in a group now; or that person's asked them, and is waiting. Never the other way round:
 *  asking somebody shows you nothing of theirs. And nobody across a block. */
const KNOWN = `SELECT k.account FROM (
    SELECT o.account FROM members m JOIN chats c ON c.id = m.chat JOIN members o ON o.chat = m.chat AND o.account <> ?1 WHERE m.account = ?1 AND CASE c.kind WHEN 'pair' THEN c.ended IS NULL ELSE m.left IS NULL AND o.left IS NULL END
    UNION SELECT "by" FROM asks WHERE "to" = ?1 AND no IS NULL
  ) k WHERE ${noBlock('?1', 'k.account')} AND substr(k.account, 1, 4) <> 'old_'`;

export const knowViews: Views<'chat.knows' | 'chat.known'> = {
  async 'chat.knows'(c: C<'chat.knows'>) { return { yes: !!await c.env.DB.prepare(`SELECT 1 AS yes FROM (${KNOWN}) WHERE account = ?2`).bind(c.actor.account, c.params.account).first() }; },
  async 'chat.known'(c: C<'chat.known'>) { return { accounts: (await c.env.DB.prepare(`${KNOWN} ORDER BY 1`).bind(c.actor.account).all<{ account: string }>()).results.map((r) => r.account) }; },
};
