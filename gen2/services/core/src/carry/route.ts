// The one route someone had planned in the first generation, which comes with their Fitness. Fitness's own copy calls these
// and nothing else does: it's counted, switched and gone back from with the rest. They write nothing themselves. Each gives
// what to write and the row to keep, for one commit of the caller's, and with neither done it can be asked again.
import { Refused, type NewItem } from '@inflite/contract';
import { NotARoute } from '@inflite/fit/route/check.ts';
import { minutesOf } from '@inflite/fit/route/climb.ts';
import { alongs, decode, flat, lengthOf, type Line, type Point } from '@inflite/fit/route/line.ts';
import { routeOf, words, type By, type NewRoute, type Through } from '@inflite/fit/route/route.ts';
import { gen1Json, hashText, iso } from '@inflite/server';
import type { Ctx } from '../env.ts';
import { canEdit } from '../spaces.ts';
import { dataOf, findAll, laid, visible, type Row, type Write } from '../store.ts';
import { distanceOf } from '../views/say.ts';
import { MIN, addDays, dayAt, instantOn, isDay, startOf, zoneOr } from '../views/when.ts';
import type { Carried } from './run.ts';

/** What's there: a point is [lon, lat, height], the other way round from ours. */
interface Older { id: string; name?: unknown; surface?: unknown; roadPreference?: unknown; source?: unknown; start?: unknown; coords?: unknown; pins?: unknown; pinIndices?: unknown; returnToStart?: unknown }
/** A row's `more`: the ride that day, the version it was left at, and whether it was made for the route or only given it. `rideOut`: the version going back left it at. */
interface More { ride?: string; rideHere?: number; madeRide?: boolean; rideOut?: number }
interface Became { item: NewItem & NewRoute; day: string; time: string; tz: string; name: string }
const UNREAD = 'The route there can’t be read.', AWAY = 'The older InFlite didn’t say whether there’s a planned route.';
const rec = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null, word = (v: unknown, most = 100) => typeof v === 'string' && v.length > 0 && v.length <= most;
const pointOf = (v: unknown): Point | null => Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1]) ? [v[1], v[0]] : null, lineOf = (v: unknown): Line | null => { if (!Array.isArray(v)) return null; const all = v.map(pointOf); return all.includes(null) ? null : all as Line; };
/** Which way it goes, whatever it's called and whenever it's for. */
const shapeOf = (raw: string) => { try { return JSON.stringify(lineOf((JSON.parse(raw) as { route: Older }).route.coords)); } catch { return null; } };
const heightsOf = (coords: unknown) => (coords as unknown[][]).map((p) => typeof p[2] === 'number' && Number.isFinite(p[2]) ? p[2] : null);

/** What's there, asked as the person. null: no plan. It throws when the first generation didn't answer, which isn't the same. */
export async function readRoute(c: Ctx): Promise<{ ref: string; version: string; raw: string } | null> {
  if (!c.actor.gen1) throw new Refused('source_signed_out');
  // (one that was never saved again may have no version. With whose it's meant to be, it's refused when the sign-in is somebody else's)
  const said = rec(await gen1Json<unknown>(c.env, c.actor, 'fitness', '/api/fitness/routes/plan', { headers: { 'x-inflite-route-owner': c.actor.gen1.id } })); if (said?.plan === null) return null;
  const plan = rec(said?.plan), route = rec(plan?.route), version = plan?.version ?? ''; if (!plan || !route || !word(route.id) || (version !== '' && !word(version))) throw new Refused('source_down', AWAY);
  return { ref: route.id as string, version: version as string, raw: JSON.stringify(plan) };
}
/** A new row for what was read. */
export const rowOf = (c: Ctx, read: { ref: string; version: string; raw: string }): Carried => ({ account: c.actor.account, area: 'fitness', ref: read.ref, part: read.version, item: null, kind: 'route', there: 0, key: null, size: 0, sha: null, raw: read.raw, more: '{}', state: 'found', here: null, out: null, error: null, tries: 0, at: +c.now });

/* ---- what it becomes ---- */
/** The places it was planned through, with how far along each is. One from a file wasn't planned here; null when they can't be read. */
function placesOf(r: Older, along: number[]): Through[] | null {
  if (r.source === 'imported-gpx') return []; const start = pointOf(r.start); if (!start) return null;
  const pins = r.source === 'map-pins' ? lineOf(r.pins) : [], at = r.source === 'map-pins' ? r.pinIndices : []; if (!pins || !Array.isArray(at) || at.length !== pins.length || (r.source === 'map-pins' && !pins.length)) return null;
  const all = [[start, 0], ...pins.map((p, i) => [p, along[at[i] as number]]), ...(r.returnToStart === true ? [[start, along.at(-1)]] : [])] as [Point, number | undefined][];
  return all.some(([, m], i) => m === undefined || m < (all[i - 1]?.[1] ?? 0)) ? null : all.map(([[lat, lon], m]) => ({ lat, lon, at: m! }));
}
function became(raw: string): Became | { say: string } {
  let plan: Record<string, unknown> | null; try { plan = rec(JSON.parse(raw)); } catch { plan = null; }
  const r = rec(plan?.route) as Older | null, line = lineOf(r?.coords), { day, time, tz } = plan ?? {}; if (!r || !line || typeof day !== 'string' || !isDay(day) || typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { say: UNREAD };
  const name = (typeof r.name === 'string' && words(r.name, 100)) || 'Planned route', by: By = r.surface === 'gravel' || r.surface === 'mtb' ? r.surface : r.roadPreference === 'quiet' ? 'quiet' : 'road'; let item: NewRoute;
  try {
    const parts = { title: name, line, heights: heightsOf(r.coords), by, made: 'older' as const }; item = routeOf(parts); const through = placesOf(r, alongs(line)); if (!through) return { say: 'The places the route there goes through can’t be read.' };
    item = routeOf({ ...parts, title: /\d\s*(km|mi|miles)\b/i.test(name) ? name : `${name}, ${distanceOf(item.data.distance)}`, through });
  } catch (e) { if (e instanceof NotARoute) return { say: e.message }; throw e; }
  const differs = compared(r, item); return differs ? { say: differs } : { item, day, time, tz: typeof tz === 'string' ? tz : '', name };
}
/** What it would become, compared with the original. Writes nothing. `say` is why it can't come, and never where it goes. */
export function checkRoute(raw: string): { item: NewItem; day: string; time: string; tz: string } | { say: string } { const b = became(raw); return 'say' in b ? b : { item: b.item, day: b.day, time: b.time, tz: b.tz }; }

/** Every point of one line within `metres` of the other, in the same order. Each is looked for from where the last one was, so a long line takes no longer than it has points. */
function follows(points: Line, line: Line, metres: number): boolean {
  let i = 1; const off = (p: Point) => { const [x, y] = flat(p, line[i - 1]!), [u, v] = flat(p, line[i]!), dx = u - x, dy = v - y, l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, -(x * dx + y * dy) / l)) : 0; return Math.hypot(x + t * dx, y + t * dy); };
  return line.length > 1 && points.every((p) => { while (i < line.length && off(p) > metres) i++; return i < line.length; });
}
/** What would be kept, read back and held against the original: null when it's the same way, and else how it isn't. */
export function compared(from: { coords?: unknown; source?: unknown; pins?: unknown; returnToStart?: unknown }, item: NewItem): string | null {
  const d = item.data as NewRoute['data'], was = lineOf(from.coords) ?? [], now = decode(d.line ?? ''), long = lengthOf(was), tall = heightsOf(from.coords ?? []), known = tall.filter((h) => h !== null).length >= tall.length * .9;
  if (!follows(now, was, 2) || !follows(was, now, 2)) return 'The line came out differently here, so it wasn’t brought.';
  if ([d.distance, lengthOf(now)].some((m) => Math.abs(m - long) > long / 100)) return 'Its length came out differently here, so it wasn’t brought.';
  if (known && !d.heights?.length || [0, -1].some((i) => { const h = tall.at(i), kept = d.heights?.at(i); return h !== null && h !== undefined && kept !== undefined && Math.abs(h - kept) > 1; })) return 'Its heights came out differently here, so it wasn’t brought.';
  const places = from.source === 'imported-gpx' ? 0 : 1 + (from.source === 'map-pins' && Array.isArray(from.pins) ? from.pins.length : 0) + (from.returnToStart === true ? 1 : 0);
  return (d.through?.length ?? 0) === places ? null : 'It has more or fewer places on the way here, so it wasn’t brought.';
}

/* ---- putting it in place ---- */
/** The same thing there has the same id here, however often it's brought. It doesn't say whose it was, or what it was called. */
const idFor = async (c: Ctx, what: 'rt1' | 'rr1', ...of: string[]) => { if (!c.actor.gen1) throw new Refused('source_signed_out'); return `itm_${what}-${(await hashText(JSON.stringify([c.actor.gen1.id, ...of]))).slice(0, 32)}`; };
const moreOf = (row: Carried) => JSON.parse(row.more) as More, live = (r: Row | undefined): r is Row => !!r && r.deleted === null, rideOf = (r: Row) => dataOf<'activity'>(r);
/** The next version of something that's here. */
const next = (c: Ctx, was: Row, o: Partial<Row>): Write => ({ was, now: { ...was, ...o, version: was.version + 1, updated: +c.now } });
const routed = (c: Ctx, was: Row, route: string | null) => { const { route: _, ...d } = rideOf(was); return next(c, was, { data: JSON.stringify(route ? { ...d, route } : d) }); };
/** Made, or put back from the Bin with everything it had, as what's been there for thirty days is empty. */
const placed = (c: Ctx, id: string, item: NewItem, was: Row | undefined): Write => { const now = laid(c, item as Parameters<typeof laid>[1], id, c.actor.account); return was ? { was, now: { ...now, version: was.version + 1, created: was.created } } : { was: null, now }; };

/** The rides out of doors they've planned for a day. */
async function plannedOn(c: Ctx, zone: string, day: string): Promise<Row[]> {
  const { results } = await c.env.DB.prepare("SELECT * FROM items WHERE owner = ?1 AND type = 'activity' AND deleted IS NULL AND ((starts >= ?2 AND starts < ?3) OR all_day = ?4)").bind(c.actor.account, startOf(zone, day), startOf(zone, addDays(day, 1)), day).all<Row>();
  return results.filter((r) => { const d = rideOf(r); return d.sport === 'ride' && d.planned && !d.done && !d.indoor; });
}
/** The ride a route is for, if that's still to come: the one that's planned that day, or one that's made. */
async function rideFor(c: Ctx, row: Carried, route: string, b: Became, { gone, others }: { gone: boolean; others: Carried[] }): Promise<{ write?: Write; more: More; hold?: string }> {
  const { rideOut, ...had } = moreOf(row), zone = zoneOr(b.tz, c.actor.zone), d = b.item.data, starts = instantOn(zone, b.day, b.time), minutes = Math.min(2880, minutesOf(d.distance, d.climb, d.by)), ends = starts + minutes * MIN;
  const make = (id: string, was?: Row) => { const write = placed(c, id, { type: 'activity', title: b.name, starts: iso(starts), ends: iso(ends), data: { sport: 'ride', planned: true, minutes, distance: d.distance, ...(d.climb === undefined ? {} : { climb: d.climb }), route } }, was); return { write, more: { ride: id, rideHere: write.now.version, madeRide: true }, hold: id }; };
  const give = (r: Row) => { const write = routed(c, r, route); return { write, more: { ride: r.id, rideHere: write.now.version, madeRide: false }, hold: r.id }; }, holds = (r: Row | undefined) => live(r) && rideOf(r).route === route ? { hold: r.id } : {};
  // (one that's been here before gets back what going back took from it, and never a ride it didn't have)
  if (row.here !== null) {
    // (there's one plan there at a time. When a newer one is coming, or has just come with its ride, this one's was for a day it isn't on any more)
    if (others.some((o) => o.state === 'copied' ? o.here === null : o.state === 'here' && moreOf(o).ride)) return { more: {} };
    const r = had.ride ? (await findAll(c.env.DB, [had.ride])).get(had.ride) : undefined; if (!r || rideOut === undefined) return { more: had, ...holds(r) };
    if (had.madeRide) return r.deleted !== null && r.version === rideOut && ends > +c.now ? make(r.id, r) : { more: had, ...holds(r) };
    return !gone && live(r) && rideOf(r).planned && !rideOf(r).route && await canEdit(c.env.DB, c.actor, r.space) ? give(r) : { more: had, ...holds(r) };
  }
  const id = await idFor(c, 'rr1', row.ref, row.part), made = (await findAll(c.env.DB, [id])).get(id); if (made) return live(made) ? { more: { ride: id, rideHere: 1, madeRide: true }, ...holds(made) } : { more: {} };
  if (b.day < dayAt(zone, +c.now)) return { more: {} }; const all = await plannedOn(c, zone, b.day), one = all.length === 1 ? all[0]! : null;
  // (a route they've chosen for it here is theirs to keep, and a second ride that day would only be the same one twice)
  // (nor is one given it where they may only look, as it would be changed for everyone there)
  if (one) { const its = rideOf(one).route; return !its ? await canEdit(c.env.DB, c.actor, one.space) ? give(one) : { more: {} } : its === route ? { more: { ride: one.id, rideHere: one.version, madeRide: false }, hold: one.id } : { more: {} }; }
  return ends > +c.now ? make(id) : { more: {} };
}
/** At the switch: the route, and the ride it's for if that's still to come, for the caller's own commit. `hold`: the ride the plan must leave alone.
 *  What's been removed here stays removed, unless it was going back that did it (`out`). It looks up the other rows by itself, so that a plan saved
 *  again there while they were back is the same route when it goes the same way and one more when it doesn't, whichever of them is brought first. */
export async function bringRoute(c: Ctx, asked: Carried): Promise<{ writes: Write[]; row: Carried; hold?: string }> {
  const { results: all } = await c.env.DB.prepare("SELECT * FROM carried WHERE account = ?1 AND area = 'fitness' AND kind = 'route'").bind(c.actor.account).all<Carried>(), is = (r: Carried) => r.ref === asked.ref && r.part === asked.part, others = all.filter((r) => !is(r));
  // (one that's been put in place since it was read is as it is now)
  const row = all.find((r) => is(r) && r.state === 'here') ?? asked, b = became(row.raw); if ('say' in b) return { writes: [], row: { ...row, state: 'stuck', error: b.say, at: +c.now } };
  if (row.state === 'here') { const { ride } = moreOf(row), r = ride ? (await findAll(c.env.DB, [ride])).get(ride) : undefined; return { writes: [], row, ...(live(r) && rideOf(r).route === row.item ? { hold: r.id } : {}) }; }
  const made = row.item ? [] : others.filter((r) => r.item), way = made.length ? shapeOf(row.raw) : null, alike = made.filter((r) => shapeOf(r.raw) === way), same = alike.find((r) => r.out !== null) ?? alike[0];
  const id = row.item ?? same?.item ?? await idFor(c, 'rt1', row.ref, ...(made.some((r) => r.ref === row.ref) ? [row.part] : [])), had = (await findAll(c.env.DB, [id])).get(id), gone = !!had && had.deleted !== null && had.version !== (row.out ?? same?.out ?? null);
  // (one that's here already, with no word of what it was at: at 1 nobody has touched it)
  const write = gone || live(had) ? null : placed(c, id, b.item, had), ride: Awaited<ReturnType<typeof rideFor>> = gone && row.here === null ? { more: moreOf(row) } : await rideFor(c, row, id, b, { gone, others });
  return { writes: [write, ride.write].filter((w) => !!w), row: { ...row, item: id, state: 'here', here: write?.now.version ?? row.here ?? (gone ? 0 : same?.here ?? 1), out: null, more: JSON.stringify(ride.more), error: null, at: +c.now }, ...(ride.hold && { hold: ride.hold }) };
}
/** After the switch, from the hourly look: another route planned there since, or null. `had`: every row of this kind they have. It only ever adds
 *  a route: with the same line only its time was changed, and its ride here is theirs now. One that couldn't be brought is looked at again once a day, as
 *  it's read there now; and one they've saved here themselves since is that one. */
export async function laterRoute(c: Ctx, had: Carried[]): Promise<{ writes: Write[]; row: Carried } | null> {
  const read = await readRoute(c); if (!read) return null; const old = had.find((r) => r.ref === read.ref && r.part === read.version); if (old && !((old.state === 'left' || old.state === 'stuck') && old.error && old.at + 24 * 60 * MIN <= +c.now)) return null;
  const row = { ...rowOf(c, read), tries: old ? old.tries + 1 : 0 }, b = became(read.raw); if ('say' in b) return { writes: [], row: { ...row, state: old?.state ?? 'stuck', error: b.say } }; if (old) had = had.filter((r) => r !== old);
  const way = shapeOf(read.raw); if (had.some((r) => shapeOf(r.raw) === way)) return { writes: [], row: { ...row, state: 'left' } };
  const id = await idFor(c, 'rt1', read.ref, ...(had.some((r) => r.ref === read.ref) ? [read.version] : [])), was = (await findAll(c.env.DB, [id])).get(id);
  if (!was) { const spaces = await visible(c.env.DB, c.actor), own = await c.env.DB.prepare("SELECT id FROM items WHERE space IN (SELECT value FROM json_each(?2)) AND type = 'document' AND deleted IS NULL AND owner = ?1 AND json_extract(data, '$.line') = ?3 ORDER BY created, id").bind(c.actor.account, JSON.stringify(spaces), (b.item.data as NewRoute['data']).line).first<string>('id'); if (own) return { writes: [], row: { ...row, item: own, state: 'here', here: 0 } }; }
  return { writes: was ? [] : [placed(c, id, b.item, undefined)], row: { ...row, item: id, state: 'here', here: was && was.deleted !== null ? 0 : 1 } };
}

/* ---- going back ---- */
/** What was brought goes to the Bin if nobody has touched it since, and so does a ride that was made for it. One that was only given it has it taken
 *  off, if it's still the same one. Anything they've changed is theirs, and stays. */
export async function backRoute(c: Ctx, row: Carried): Promise<{ writes: Write[]; row: Carried }> {
  if (row.state !== 'here' || !row.item) return { writes: [], row }; const more = moreOf(row), now = await findAll(c.env.DB, [row.item, ...(more.ride ? [more.ride] : [])]), route = now.get(row.item), ride = more.ride ? now.get(more.ride) : undefined, bin = (r: Row) => next(c, r, { deleted: +c.now, gone: null, because: null });
  const its = live(route) && route.version === row.here ? bin(route) : null, rides = !live(ride) ? null : more.madeRide ? ride.version === more.rideHere ? bin(ride) : null : rideOf(ride).route === row.item && await canEdit(c.env.DB, c.actor, ride.space) ? routed(c, ride, null) : null;
  return { writes: [its, rides].filter((w) => !!w), row: { ...row, state: 'copied', out: its?.now.version ?? null, more: JSON.stringify({ ...more, ...(rides && { rideOut: rides.now.version }) }), at: +c.now } };
}
