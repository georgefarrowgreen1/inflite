// What's been joined is in the Day of whoever joined it: an event of source `astra` whose ref is the ride's id, so /astra/event/<ref> is
// where it leads. Its time and its reminder are then the Day's own, and it goes when they leave or the ride does.
import { formatName } from '@inflite/astra/rules/race-rules.js';
import { newId } from '@inflite/server';
import type { Ctx } from '../env.ts';
import { laid, type Row, type Write } from '../store.ts';

/** Minutes before, to get a bike and a trainer ready. Theirs to change, as in any event. */
const REMIND = 30;
/** For the batch that puts someone in: what's new in their Day. One that was there before they left comes back as itself. */
export async function inDay(c: Ctx, rides: { id: string; title: string; kind: string; starts: number }[]): Promise<Write[]> {
  const me = c.actor.account, { results } = await c.env.DB.prepare("SELECT * FROM items WHERE owner = ?1 AND source = 'astra' AND ref IN (SELECT value FROM json_each(?2))").bind(me, JSON.stringify(rides.map((r) => r.id))).all<Row>(), had = new Map(results.map((r) => [r.ref, r]));
  return rides.flatMap((e) => {
    // (one that's in it already is as they've made it)
    const was = had.get(e.id) ?? null; if (was?.deleted === null) return []; const now: Row = { ...laid(c, { type: 'event', title: e.title, starts: new Date(e.starts).toISOString(), data: { notes: `${formatName(e.kind)}, in Astra.`, alerts: [REMIND] } } as Parameters<typeof laid>[1], was?.id ?? newId('itm'), me), source: 'astra', ref: e.id, readonly: 1 };
    return { was, now: was ? { ...now, version: was.version + 1, created: was.created } : now };
  });
}
const JOINED = "astra_entries n JOIN items i ON i.owner = n.account AND i.source = 'astra' AND i.ref = n.event WHERE i.deleted IS NULL";
/** Every space with one of those in it, for telling: someone may have shown theirs to others. */
export const daysOf = async (db: D1Database, which: string, ...binds: unknown[]): Promise<string[]> => (await db.prepare(`SELECT DISTINCT i.space FROM ${JOINED} AND (${which})`).bind(...binds).all<{ space: string }>()).results.map((r) => r.space);
/** Takes rides out of the Days they're in: those of the entries (`n`) that `which` picks, so it goes before the entries do. As the source took them away, they aren't in anyone's Bin. */
export function outOfDays(db: D1Database, which: string, binds: unknown[], now: number): D1PreparedStatement[] {
  const those = `SELECT i.id, i.n, i.space, row_number() OVER (PARTITION BY i.space ORDER BY i.seq) AS k, count(*) OVER (PARTITION BY i.space) AS t FROM ${JOINED} AND (${which})`, run = (sql: string, ...more: unknown[]) => db.prepare(sql).bind(...binds, ...more), at = `?${binds.length + 1}`;
  return [run(`INSERT INTO spaces_seq (space, seq) SELECT space, count(*) FROM (${those}) GROUP BY space ON CONFLICT (space) DO UPDATE SET seq = seq + excluded.seq`),
    run(`DELETE FROM found WHERE rowid IN (SELECT n FROM (${those}))`), run(`DELETE FROM links WHERE item IN (SELECT id FROM (${those}))`),
    run(`UPDATE items SET version = version + 1, updated = ${at}, deleted = ${at}, gone = ${at}, because = NULL, seq = (SELECT s.seq FROM spaces_seq s WHERE s.space = r.space) - r.t + r.k FROM (${those}) r WHERE items.id = r.id`, now)];
}
