// What there is on each side, counted, and why any of it differs. Only numbers and states, and for the owner, who isn't here yet.
import { DAY, HOUR, type Views } from '../env.ts';
import { iso } from '@inflite/server';
import { NOT_COME, isOld } from '../store.ts';
import { factsOf, movedOf } from './place.ts';

/** Counted within the last day, near enough: someone who's away for months is looked at once a day, and not to the minute. */
export const LATELY = 26 * HOUR; const USED = 30 * DAY;
/** Everyone chats would be moved for who isn't ready: whoever's written or been written to in the older Chat this last month, whoever shares a chat with
 *  one of them, the one who's asking, and anyone here whose copy isn't whole. (A chat that's over is nobody's to wait for.) ?1 is now, ?2 who's asking. */
const NEEDED = `active AS (SELECT DISTINCT m.account FROM said s JOIN chats c ON c.id = s.chat AND c.ended IS NULL JOIN members m ON m.chat = s.chat AND m.left IS NULL WHERE s.form = 1 AND s.note IS NULL AND s.was->>'held' IS NULL AND s."at" >= ?1 - ${USED}),
  needed AS (SELECT account FROM active UNION SELECT o.account FROM active a JOIN members m ON m.account = a.account AND m.left IS NULL JOIN chats c ON c.id = m.chat AND c.ended IS NULL JOIN members o ON o.chat = c.id AND o.left IS NULL
    UNION SELECT ?2 UNION SELECT p.account FROM people p LEFT JOIN moved v ON v.account = p.account WHERE p.account NOT LIKE 'old\\_%' ESCAPE '\\' AND p.gen1 IS NOT NULL AND coalesce(v.state, '') <> 'checked')`;
/** Theirs is all here, and they've opened InFlite 2: someone whose chats were only brought for them would go on in the older one, and never see an answer. */
const READY = `EXISTS (SELECT 1 FROM moved v WHERE v.account = n.account AND v.state = 'checked' AND v."at" >= ?1 - ${LATELY}) AND (n.account = ?2 OR NOT EXISTS (SELECT 1 FROM people p WHERE p.account = n.account AND ${NOT_COME}))`;
/** True, in a batch, when nobody's missing. */
export const NOBODY_MISSING = `WITH ${NEEDED} SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM needed n WHERE NOT ${READY})`;

export interface Everyone { ready: number; missing: { name: string; came: boolean; mine: boolean }[] }
export async function everyone(db: D1Database, me: string, now: number): Promise<Everyone> {
  const { results } = await db.prepare(`WITH ${NEEDED} SELECT n.account, coalesce(p.name, '') AS name, ${READY} AS ready, coalesce(${NOT_COME}, 0) AS out FROM needed n LEFT JOIN people p ON p.account = n.account ORDER BY p.name, n.account`).bind(now, me).all<{ account: string; name: string; ready: number; out: number }>();
  return { ready: results.filter((r) => r.ready).length, missing: results.filter((r) => !r.ready).map((r) => ({ name: r.name.trim().split(/\s+/)[0] || (r.account === me ? 'You' : 'Someone'), came: r.account === me || !isOld(r.account) && !r.out, mine: r.account === me })) };
}

export const countViews: Views<'chat.moving'> = {
  'chat.moving': async (c) => {
    const { DB: db } = c.env, me = c.actor.account, [{ home, since }, m] = await Promise.all([factsOf(db), movedOf(db, me)]), all = c.actor.role === 'owner' ? await everyone(db, me, +c.now) : null;
    return { home, ...(home === 'here' && since !== null ? { since: iso(since) } : {}), state: m?.state ?? 'new', there: m?.there ?? null, here: m?.here ?? null, apart: Object.entries(m?.apart ?? {}).map(([why, n]) => ({ why: why as 'air', n })), ...(m?.trouble ? { trouble: m.trouble } : {}), ...(all ? { everyone: { ready: all.ready, missing: all.missing.map((x) => x.name) } } : {}) };
  },
};
