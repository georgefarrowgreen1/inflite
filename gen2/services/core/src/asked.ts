// Events that people were asked to by email, once they've changed: mail tells everyone who was asked. What notices is in the
// database itself (../migrations/0022_asked.sql), so nothing that changes an event has to remember to say so.
import { iso, type Handlers } from '@inflite/server';
import { dataOf, type Row, type Write } from './store.ts';
import type { Env } from './env.ts';

const SOME = 50;
type Part = 'title' | 'place' | 'when' | 'gone';
/** The emails go from its owner's address, so they say only what its owner has changed. What anyone else in the space has is kept back, a part at a time,
 *  until its owner changes that part themselves. */
export function keptBack(db: D1Database, writes: Write[]): D1PreparedStatement[] {
  return writes.flatMap(({ was, now, entry }) => {
    if (!was || now.type !== 'event') return []; const a = dataOf<'event'>(was), b = dataOf<'event'>(now); if (!a.asked && !b.asked) return [];
    const parts = ([['title', was.title !== now.title], ['place', a.location !== b.location], ['when', was.starts !== now.starts || was.ends !== now.ends || was.all_day !== now.all_day || was.all_day_until !== now.all_day_until || a.zone !== b.zone], ['gone', (was.deleted === null) !== (now.deleted === null)]] as [Part, boolean][]).flatMap(([k, yes]) => yes ? [k] : []);
    if (!parts.length) return []; const all = JSON.stringify(Object.fromEntries(parts.map((k) => [k, 1])));
    return (entry?.account ?? now.owner) === now.owner ? [db.prepare("DELETE FROM asked_kept WHERE item = ?1 AND NOT EXISTS (SELECT 1 FROM json_each(kept) k WHERE k.key NOT IN (SELECT key FROM json_each(?2)))").bind(now.id, all), db.prepare("UPDATE asked_kept SET kept = (SELECT json_group_object(k.key, 1) FROM json_each(kept) k WHERE k.key NOT IN (SELECT key FROM json_each(?2))) WHERE item = ?1").bind(now.id, all)]
      : [db.prepare('INSERT INTO asked_kept (item, kept) VALUES (?1, ?2) ON CONFLICT (item) DO UPDATE SET kept = json_patch(kept, excluded.kept)').bind(now.id, all)];
  });
}
export const askedViews: Pick<Handlers<'core', Env>, 'asked.due' | 'asked.told'> = {
  async 'asked.due'(c) {
    const { results } = await c.env.DB.prepare('SELECT i.*, a.due, k.kept FROM asked a CROSS JOIN items i ON i.id = a.item LEFT JOIN asked_kept k ON k.item = a.item WHERE a.due <= ?1 ORDER BY a.due LIMIT ?2').bind(+c.now, SOME).all<Row & { due: number; kept: string | null }>();
    return { items: results.map((r) => { const d = dataOf<'event'>(r); return { id: r.id, account: r.owner, due: r.due, ...(r.ref ? { ref: r.ref } : {}), gone: r.deleted !== null, title: r.title, ...(r.starts === null ? {} : { starts: iso(r.starts) }), ...(r.ends === null ? {} : { ends: iso(r.ends) }), ...(r.all_day ? { allDay: r.all_day } : {}), ...(r.all_day_until ? { allDayUntil: r.all_day_until } : {}), ...(d.zone ? { zone: d.zone } : {}), ...(d.location ? { place: d.location.slice(0, 300) } : {}), ...(r.kept ? { kept: Object.keys(JSON.parse(r.kept) as object) as Part[] } : {}) }; }) };
  },
  /** (changed again meanwhile, it's due later than this says, and stays) */
  async 'asked.told'(c) {
    if (c.body.items.length) await c.env.DB.prepare("DELETE FROM asked WHERE (item, due) IN (SELECT json_extract(value, '$.id'), json_extract(value, '$.due') FROM json_each(?1))").bind(JSON.stringify(c.body.items)).run(); return { ok: true };
  },
};
