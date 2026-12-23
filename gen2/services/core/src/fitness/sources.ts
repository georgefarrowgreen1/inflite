// What each place has given of their training, and of its recordings which are still to come and which couldn't be read.
import type { Handlers } from '@inflite/server';
import { iso } from '@inflite/server';
import type { Env } from '../env.ts';

/** One that was given up on, with no recording of that activity from anywhere, and none on its way. */
const MISSED = "s.file = 'passed' AND a.file IS NULL AND a.streams IS NULL AND NOT EXISTS (SELECT 1 FROM fit_sources o WHERE o.item = s.item AND o.gone IS NULL AND o.file IN ('wanted', 'had'))", FROM = 'FROM fit_sources s JOIN items i ON i.id = s.item JOIN fit_activities a ON a.item = s.item WHERE s.account = ?1 AND s.gone IS NULL AND i.deleted IS NULL', SHOWN = 50;
export const sourceViews: Pick<Handlers<'core', Env>, 'fitness.sources' | 'fitness.sources.again'> = {
  async 'fitness.sources'(c) {
    const db = c.env.DB, me = c.actor.account, [{ results: all }, { results: unread }] = await Promise.all([
      db.prepare(`SELECT s.source, count(*) AS count, max(a.start) AS last, sum(s.file = 'wanted') AS waiting, sum(${MISSED}) AS missed ${FROM} GROUP BY s.source ORDER BY s.source`).bind(me).all<{ source: string; count: number; last: number; waiting: number; missed: number }>(),
      db.prepare(`SELECT source, id, title, day FROM (SELECT s.source, i.id, i.title, a.day, a.start, row_number() OVER (PARTITION BY s.source ORDER BY a.start DESC, i.id) AS n ${FROM} AND ${MISSED}) WHERE n <= ?2 ORDER BY start DESC, id`).bind(me, SHOWN).all<{ source: string; id: string; title: string; day: string }>()]);
    return { sources: all.map((s) => ({ source: s.source, count: s.count, last: iso(s.last), waiting: s.waiting, missed: s.missed, unread: unread.flatMap((u) => u.source === s.source ? [{ id: u.id, title: u.title, day: u.day }] : []) })) };
  },
  async 'fitness.sources.again'(c) {
    const me = c.actor.account, { source } = c.params, { meta } = await c.env.DB.prepare(`UPDATE fit_sources SET file = 'wanted', tries = 0, due = NULL WHERE account = ?1 AND source = ?2 AND ref IN (SELECT s.ref ${FROM} AND s.source = ?2 AND ${MISSED})`).bind(me, source).run();
    if (meta.changes) c.touch(me, 'fitness'); return { asked: meta.changes };
  },
};
