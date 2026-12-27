// How far each rider has got in a race. It only ever goes forward.
import type { Handlers } from '@inflite/server';
import { together } from '@inflite/server';
import type { Env } from '../env.ts';
import { tellAll } from './events.ts';

export const progressViews: Pick<Handlers<'core', Env>, 'astra.progress'> = {
  /** Late, twice or out of order, it changes nothing that's been said since: how far is the furthest, a sensor that was missing once is missing for good, and a finish is the first there was. */
  async 'astra.progress'(c) {
    const db = c.env.DB, { event } = c.body, rows = JSON.stringify(c.body.rows.map((r) => ({ ...r, stamp: Date.parse(r.stamp), sensor: r.sensor === null ? null : +r.sensor })));
    const said = "(SELECT json_extract(r.value, '$.account') AS account, max(json_extract(r.value, '$.metres')) AS metres, max(json_extract(r.value, '$.stamp')) AS stamp, min(json_extract(r.value, '$.sensor')) AS sensor, min(json_extract(r.value, '$.finish')) AS finish FROM json_each(?2) r GROUP BY 1)";
    const [done] = await together(db, [db.prepare(`SELECT n.account FROM astra_entries n JOIN ${said} s ON s.account = n.account WHERE n.event = ?1 AND n.finish IS NULL AND s.finish IS NOT NULL AND s.stamp >= n.joined`).bind(event, rows),
      db.prepare(`UPDATE astra_entries SET metres = max(astra_entries.metres, s.metres), stamp = max(coalesce(astra_entries.stamp, 0), s.stamp), sensor = min(coalesce(astra_entries.sensor, s.sensor), coalesce(s.sensor, astra_entries.sensor)), finish = coalesce(astra_entries.finish, s.finish) FROM ${said} s WHERE astra_entries.event = ?1 AND astra_entries.account = s.account AND s.stamp >= astra_entries.joined`).bind(event, rows)]);
    // (how far they've got is asked for by whoever's looking. That someone has finished is news)
    if (done!.results.length) await tellAll(c, [event]); return { ok: true };
  },
};
