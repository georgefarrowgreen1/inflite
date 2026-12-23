// Bikes and shoes, how far they've been, and what on them wants looking at. How far is what was done on them, summed when it's asked.
import { Refused, type Gear, type Sport } from '@inflite/contract';
import { together, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { dayAt, zoneOr } from '../views/when.ts';
import { unsaid } from './alone.ts';
import type { Asking } from './form.ts';

type Data = Pick<Gear, 'weight' | 'cda' | 'crr'> & Partial<Pick<Gear, 'usual' | 'began' | 'look'>>; interface Kept { id: string; account: string; kind: Gear['kind']; name: string; data: string; since: string | null; retired: string | null }
const MOST = 100, GONE = 'That isn’t here any more.';
/** All of it, or one: what's in use first, by name, then what's been retired. */
export async function gearOf(c: Asking, id?: string): Promise<Gear[]> {
  const { results } = await c.env.DB.prepare(`SELECT g.*, u.count, u.metres, u.last FROM fit_gear g LEFT JOIN (SELECT a.gear, count(*) AS count, sum(a.metres) AS metres, max(a.day) AS last FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.gear IS NOT NULL AND i.deleted IS NULL${unsaid(c.actor, 'a.item')} GROUP BY a.gear) u ON u.gear = g.id WHERE g.account = ?1 AND (?2 IS NULL OR g.id = ?2) ORDER BY g.retired IS NOT NULL, g.name COLLATE NOCASE, g.id`).bind(c.actor.account, id ?? null).all<Kept & { count: number | null; metres: number | null; last: string | null }>();
  return results.map((g) => { const { usual = [], began = 0, look = [], ...d } = JSON.parse(g.data) as Data, distance = Math.round(began + (g.metres ?? 0)); return { id: g.id, kind: g.kind, name: g.name, ...d, usual, began, look, retired: g.retired, distance, count: g.count ?? 0, last: g.last, due: g.retired ? [] : look.filter((l) => l.every > 0 && distance - l.done >= l.every).map((l) => l.name) }; });
}
export const gearViews: Pick<Handlers<'core', Env>, 'gear.list' | 'gear.set' | 'gear.remove'> = {
  async 'gear.list'(c) { return { gear: await gearOf(c) }; },
  /** The whole of it, as it's to be: what isn't sent, it hasn't got. */
  async 'gear.set'(c) {
    const db = c.env.DB, me = c.actor.account, { id } = c.params, b = c.body, today = dayAt(zoneOr(c.actor.zone), +c.now), { results: all } = await db.prepare('SELECT * FROM fit_gear WHERE account = ?1 OR id = ?2').bind(me, id).all<Kept>(), had = all.find((g) => g.id === id);
    if (had && had.account !== me) throw new Refused('bad_request', 'That id is taken.', { field: 'id' }); if (!had && all.length >= MOST) throw new Refused('cannot', `That’s ${MOST} already. Remove one you don’t need first.`);
    if (b.retired && b.retired > today) throw new Refused('cannot', 'That day hasn’t come yet. Choose today, or one before it.', { field: 'retired' }); if (b.look && new Set(b.look.map((l) => l.id)).size !== b.look.length) throw new Refused('bad_request', 'Two of the things to look after have the same id.', { field: 'look' });
    const usual = [...new Set(b.usual ?? [])], data = JSON.stringify({ weight: b.weight, cda: b.cda, crr: b.crr, usual, began: b.began ?? 0, look: b.look ?? [] } satisfies Data), retired = b.retired ?? null;
    if (!had || had.kind !== b.kind || had.name !== b.name || had.data !== data || had.retired !== retired) {
      // (one thing is used for each sport unless they say otherwise, so what's now for this one isn't for the other)
      const others = retired ? [] : all.filter((g) => g.id !== id).flatMap((g) => { const d = JSON.parse(g.data) as Data, less = (d.usual ?? []).filter((s: Sport) => !usual.includes(s)); return less.length === (d.usual ?? []).length ? [] : [db.prepare('UPDATE fit_gear SET data = ?2, updated = ?3 WHERE id = ?1').bind(g.id, JSON.stringify({ ...d, usual: less }), +c.now)]; });
      const [r] = await together(db, [db.prepare('INSERT INTO fit_gear (id, account, kind, name, data, since, retired, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, name = excluded.name, data = excluded.data, retired = excluded.retired, updated = excluded.updated WHERE account = excluded.account').bind(id, me, b.kind, b.name, data, today, retired, +c.now), ...others]);
      if (!r!.meta.changes) throw new Refused('bad_request', 'That id is taken.', { field: 'id' }); c.touch(me, 'fitness');
    }
    return { gear: (await gearOf(c, id))[0]! };
  },
  async 'gear.remove'(c) {
    const db = c.env.DB, me = c.actor.account, { id } = c.params; if (!await db.prepare('SELECT 1 FROM fit_gear WHERE id = ?1 AND account = ?2').bind(id, me).first()) throw new Refused('not_found', GONE);
    await together(db, [db.prepare('UPDATE fit_activities SET gear = NULL, updated = updated + 1 WHERE account = ?2 AND gear = ?1').bind(id, me), db.prepare('DELETE FROM fit_gear WHERE id = ?1 AND account = ?2').bind(id, me)]); c.touch(me, 'fitness'); return { ok: true as const };
  },
};
