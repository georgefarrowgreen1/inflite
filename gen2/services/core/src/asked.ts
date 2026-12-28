// Events that people were asked to by email, once they've changed: mail tells everyone who was asked. What notices is in the
// database itself (../migrations/0022_asked.sql), so nothing that changes an event has to remember to say so.
import { iso, type Handlers } from '@inflite/server';
import { dataOf, type Row } from './store.ts';
import type { Env } from './env.ts';

const SOME = 50;
export const askedViews: Pick<Handlers<'core', Env>, 'asked.due' | 'asked.told'> = {
  async 'asked.due'(c) {
    const { results } = await c.env.DB.prepare('SELECT i.*, a.due FROM asked a CROSS JOIN items i ON i.id = a.item WHERE a.due <= ?1 ORDER BY a.due LIMIT ?2').bind(+c.now, SOME).all<Row & { due: number }>();
    return { items: results.map((r) => { const d = dataOf<'event'>(r); return { id: r.id, account: r.owner, due: r.due, ...(r.ref ? { ref: r.ref } : {}), gone: r.deleted !== null, title: r.title, ...(r.starts === null ? {} : { starts: iso(r.starts) }), ...(r.ends === null ? {} : { ends: iso(r.ends) }), ...(r.all_day ? { allDay: r.all_day } : {}), ...(r.all_day_until ? { allDayUntil: r.all_day_until } : {}), ...(d.zone ? { zone: d.zone } : {}), ...(d.location ? { place: d.location.slice(0, 300) } : {}) }; }) };
  },
  /** (changed again meanwhile, it's due later than this says, and stays) */
  async 'asked.told'(c) {
    if (c.body.items.length) await c.env.DB.prepare("DELETE FROM asked WHERE (item, due) IN (SELECT json_extract(value, '$.id'), json_extract(value, '$.due') FROM json_each(?1))").bind(JSON.stringify(c.body.items)).run(); return { ok: true };
  },
};
