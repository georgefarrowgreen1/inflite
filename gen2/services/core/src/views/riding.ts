// Whether someone is out on a ride: live holds back what can wait until they're home. It goes by what they planned with a
// time on it, so one that's only down for a day never holds anything back, and by what they've recorded since.
import type { Actor } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { within } from '../spaces.ts';
import { DAY, HOUR, MIN } from './when.ts';

/** How soon before it starts they're as good as out; how early they may have set off; how long one is taken to last at the least, and how long after its own length they may still be on their way. */
const READY = 10 * MIN, EARLY = 40 * MIN, LEAST = 2 * HOUR, SLOW = 30 * MIN;
/** Everywhere theirs could be. (A list, and `+owner`, so that it's found by when it starts and not by reading all they have) */
const seen = (a: Actor) => `(SELECT ?1 UNION ALL SELECT space FROM members WHERE account = ?1${within(a, 'space')})`;
export const ridingViews: Pick<Handlers<'core', Env>, 'day.riding'> = {
  async 'day.riding'(c) {
    // (theirs alone, and one they've agreed to with someone is: a club's is in their day, whether or not they go. It's over once what they did has come)
    const now = +c.now, { results } = await c.env.DB.prepare(`SELECT starts, ends, json_extract(data, '$.minutes') AS minutes FROM items AS p WHERE deleted IS NULL AND space IN ${seen(c.actor)} AND type = 'activity' AND +owner = ?1 AND json_extract(data, '$.planned') = 1 AND json_extract(data, '$.done') IS NOT 1 AND starts > ?2 AND starts <= ?3
      AND NOT EXISTS (SELECT 1 FROM items AS d WHERE d.deleted IS NULL AND d.space IN ${seen(c.actor)} AND d.type = 'activity' AND +d.owner = ?1 AND json_extract(d.data, '$.planned') = 0 AND d.starts >= p.starts - ?4 AND d.starts <= ?5)`).bind(c.actor.account, now - 3 * DAY, now + READY, EARLY, now).all<{ starts: number; ends: number | null; minutes: number | null }>();
    const until = Math.max(0, ...results.map((r) => r.starts + Math.max(LEAST, Math.max((r.minutes ?? 0) * MIN, (r.ends ?? 0) - r.starts) + SLOW)));
    return { until: until > now ? iso(until) : null };
  },
};
