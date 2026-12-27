// Who may see whom, in one place: a road, a race, a board or a time to ride against all ask this and nothing else.
import type { Actor } from '@inflite/contract';
import type { Env } from '../env.ts';
import { within } from '../spaces.ts';

/** Someone near enough to be named. `here`: they have Astra in this InFlite. */
export interface Near { name: string; here: boolean }
/** What anyone else is called. In a race they still count, so that places add up. */
export const ANOTHER = 'Another rider';
/** Everyone who shares a space with them or is their friend in Chat, less anyone either of the two has blocked, whatever else they share. It reads the same from both sides:
 *  a friend is one only while both are down as it. A name is theirs from a space, or whatever this person has them down as. An app that was given only some of their spaces knows of nobody
 *  who's only in the others. */
export async function circle(db: D1Database, actor: Actor): Promise<Map<string, Near>> {
  const { results } = await db.prepare(`WITH near AS (SELECT o.account AS account, o.name AS name FROM members me JOIN members o ON o.space = me.space WHERE me.account = ?1${within(actor, 'me.space')}
      UNION ALL SELECT t.other, NULL FROM ties t JOIN ties b ON b.account = t.other AND b.other = t.account AND b.friends = 1 WHERE t.account = ?1 AND t.friends = 1)
    SELECT n.account, coalesce(max(n.name), (SELECT i.title FROM items i WHERE i.space = ?1 AND i.type = 'person' AND i.deleted IS NULL AND json_extract(i.data, '$.account') = n.account LIMIT 1), 'A friend') AS name,
      EXISTS (SELECT 1 FROM crossings x WHERE x.account = n.account AND x.area = 'astra' AND x.state = 'on') AS here FROM near n
    WHERE n.account <> ?1 AND NOT EXISTS (SELECT 1 FROM ties t WHERE t.account = ?1 AND t.other = n.account AND t.blocked = 1) AND NOT EXISTS (SELECT 1 FROM ties t WHERE t.account = n.account AND t.other = ?1 AND t.blocked = 1) GROUP BY n.account`).bind(actor.account).all<{ account: string; name: string; here: number }>();
  return new Map(results.map((r) => [r.account, { name: r.name, here: !!r.here }]));
}
export const riding = (near: Map<string, Near>): string[] => [...near].flatMap(([a, n]) => n.here ? [a] : []);
/** Everyone who shares a space with them or is their friend in Chat, and has Astra here, less anyone either of the two has blocked. */
export async function together(env: Env, actor: Actor): Promise<Set<string>> { return new Set(riding(await circle(env.DB, actor))); }
