// Who someone rides with, and the race they're in: what live asks before anyone sees anyone.
import { Refused } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { OVER, seen } from './events.ts';
import { ANOTHER, circle, riding } from './together.ts';

export const companyViews: Pick<Handlers<'core', Env>, 'astra.company'> = {
  async 'astra.company'(c) {
    const db = c.env.DB, me = c.actor.account, name = c.actor.name; if (!c.query.event) return { name, with: riding(await circle(db, c.actor)) };
    const { e, near } = await seen(c, c.query.event); if (e.starts <= +c.now - OVER) throw new Refused('not_found', 'That’s over.');
    // (every rider is here by their account, as live scores them all. One this person isn't near has no name, and isn't in `with`: they may be counted, and no more. `team` 0 is someone who's only watching)
    const { results } = await db.prepare('SELECT account, name, team, joined, metres, stamp, finish FROM astra_entries WHERE event = ?1 ORDER BY joined, account').bind(e.id).all<{ account: string; name: string; team: number; joined: number; metres: number; stamp: number | null; finish: number | null }>();
    return { name, with: riding(near), race: { id: e.id, kind: e.kind, course: e.course, starts: iso(e.starts), ...(e.series === null ? {} : { series: e.series, round: e.round ?? 0 }), team: e.team ?? 0, entries: results.map((r) => ({ ...r, name: r.account === me ? name : near.get(r.account)?.name ?? ANOTHER, joined: iso(r.joined), stamp: r.stamp === null ? null : iso(r.stamp) })) } };
  },
};
