// Outings someone has said yes to there, and that are still to come: each is a date, so it's in their diary here. It's an
// event and theirs alone, since who else is going can't be turned into people here, and it has its way round when there's one.
import { NotARoute } from '@inflite/fit/route/check.ts';
import { routeOf, type NewRoute } from '@inflite/fit/route/route.ts';
import { hashText } from '@inflite/server';
import type { Ctx } from '../env.ts';
import { canEdit } from '../spaces.ts';
import { findAll, laid, linksOf, type Row, type Write } from '../store.ts';
import { cap, clip, dayName } from '../views/say.ts';
import { dayAt, daysFrom, zoneOr } from '../views/when.ts';
import { blank, moreOf, rawOf } from './fit-rows.ts';
import { socialThere, trackThere, type C, type OldOuting } from './fit-there.ts';
import type { Carried } from './run.ts';

/** What was done about one: `made`: its event was made for it, this time; `route`: its way round, `routeHere` the version that was made at, if it was, and `routeOut` the one it was taken out again at. */
export interface OutingMore { made?: true; route?: string; routeHere?: number; routeOut?: number }
const LONGEST = 5000, idFor = async (c: Ctx, kind: string, ref: string) => `itm_${kind}-${(await hashText(JSON.stringify([c.actor.gen1!.id, ref]))).slice(0, 32)}`;
const live = (r: Row | undefined) => !!r && r.deleted === null, group = (o: OldOuting) => clip(o.clubName ?? '', 80);

/** What they've joined or arranged there with a start ahead of now, each as its row in `carried`. Throws when it didn't answer. */
export async function readOutings(c: Ctx): Promise<Carried[]> {
  const { events } = await socialThere(c as unknown as C); return (events ?? []).filter((e) => (e.mine || e.joined) && Number.isFinite(e.start) && e.start > +c.now).map((e) => blank(c, 'outing', e.id, e, { there: e.start }));
}
/** What's just been read, with what became of it the last time. */
export const onto = (r: Carried, was: Carried | undefined): Carried => was ? { ...r, item: was.item, here: was.here, out: was.out, more: was.more } : r;
/** "Sunday’s ride with Southdown Riders is in your diary." */
export function outingSaid(c: Pick<Ctx, 'actor' | 'now'>, o: OldOuting, after = 'is in your diary. Changes to it in the older InFlite won’t reach here.'): string {
  const zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), day = dayAt(zone, o.start), n = daysFrom(today, day), what = o.sport === 'run' ? 'run' : o.sport === 'swim' ? 'swim' : o.sport === 'walk' ? 'walk' : 'ride'; return `${n >= 0 && n < 7 ? `${cap(dayName(day, today))}’s ${what}` : `The ${what} on ${dayName(day, today)}`}${group(o) ? ` with ${group(o)}` : ''} ${after}`;
}
/** Its way round, as a saved route. None when there's no line to be had, or when it isn't one that can be ridden. */
async function wayRound(c: Ctx, o: OldOuting): Promise<NewRoute | null> {
  const line = await trackThere(c as unknown as C, o.id); if (!line) return null;
  try { return routeOf({ title: clip(o.title, 200) || 'Outing', line: line.map(([lon, lat]) => [lat, lon]), ...(o.distance ? { distance: o.distance } : {}), ...(typeof o.ascent === 'number' ? { climb: o.ascent } : {}), made: 'older' }); } catch (e) { if (e instanceof NotARoute) return null; throw e; }
}
/** At the switch: an event for each that isn't in the diary already, for the caller's own commit. What was brought before and taken out here stays out, unless it was going back that did it (`out`). */
export async function bringOutings(c: Ctx, rows: Carried[]): Promise<{ writes: Write[]; rows: Carried[] }> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, writes: Write[] = [], out: Carried[] = [], used = new Set<string>();
  for (const r of rows) {
    if (r.state === 'here' && r.out === null) { out.push(r); continue; } const o = rawOf<OldOuting>(r), id = await idFor(c, 'out1', o.id), rid = await idFor(c, 'or1', o.id), had = await findAll(db, [id, rid]), was = had.get(id), road = had.get(rid);
    // (joining may have put it in the calendar there, which came here with the rest of the diary)
    const { results } = o.inCalendar ? await db.prepare("SELECT * FROM items WHERE owner = ?1 AND type = 'event' AND deleted IS NULL AND starts = ?2 AND title = ?3 ORDER BY created").bind(me, o.start, o.title).all<Row>() : { results: [] }, own = results.find((x) => !used.has(x.id)), at = own ?? was;
    if (!own && was && was.deleted !== null && was.version !== r.out) { out.push({ ...r, item: id, state: 'here', here: 0, out: null }); continue; }
    const more = moreOf<OutingMore>(r), put = (n: Row, w: Row | undefined): Row => { if (w) Object.assign(n, { version: w.version + 1, created: w.created }); writes.push({ was: w ?? null, now: n }); return n; }; let route: Row | null = null, way: NewRoute | null = null;
    if (live(road)) route = road!; else if (!road || road.version === more.routeOut) { way = await wayRound(c, o); if (way) route = put(laid(c, way, rid, me), road); }
    let event: Row; if (at && live(at)) { event = at; if (route && !linksOf(at).includes(route.id) && !at.sealed && await canEdit(db, c.actor, at.space)) event = put({ ...at, links: JSON.stringify([...linksOf(at), route.id].slice(0, 200)), updated: now }, at); }
    else event = put(laid(c, { type: 'event', title: clip(o.title, 500) || 'Outing', starts: new Date(o.start).toISOString(), ends: new Date(Math.max(o.start, o.end ?? o.start)).toISOString(), ...(route ? { links: [route.id] } : {}), data: { ...(o.place ? { location: clip(o.place, 300) } : {}), notes: [clip(o.description ?? '', LONGEST), `${group(o) ? `With ${group(o)}. ` : ''}Arranged in the older InFlite.`].filter(Boolean).join('\n\n') } }, id, me), at);
    used.add(event.id); out.push({ ...r, item: event.id, state: 'here', here: event.version, out: null, error: outingSaid(c, o), at: now, more: JSON.stringify({ ...(at && live(at) ? {} : { made: true }), ...(route ? { route: route.id, ...(way ? { routeHere: route.version } : {}) } : {}) } satisfies OutingMore) });
  }
  return { writes, rows: out };
}
