// Planning a ride for an assistant. It says where in words, as its person did, and InFlite finds the places, plans the way and says how it is. Where it
// goes is never sent: that's drawn in InFlite, and kept only by a plan with the route in it, which is planned again here and so is never the assistant's own.
import { Instant, Refused, RouteBy, may, type Actor, type AnswerOf, type Item, type Plan as PlanOut } from '@inflite/contract';
import { decode, simpler } from '@inflite/fit/route/line.ts';
import { hourAt, spots as spotsOf, wind, type Wind } from '@inflite/fit/route/sample.ts';
import { z } from 'zod';
import { asSystem, perform, send } from './calls.ts';
import type { World } from './env.ts';

type Step = z.infer<typeof PlanOut>['steps'][number]; type Said = AnswerOf<'routes.said'>; type Found = AnswerOf<'weather.find'>['places'][number];
const place = z.string().trim().min(1).max(100);
const asked = {
  start: place.describe('where it starts: a town or village, `home`, or a latitude and longitude as `52.9,1.1`. Where there are several of that name, put the county after it: `Holt, Norfolk`'),
  through: z.array(place).max(20).optional().describe('places to ride through, in order'), end: place.optional().describe('where it ends. Left out, it comes back to where it starts'),
  km: z.number().min(1).max(300).optional().describe('how far they want to ride. With nowhere to go through, it finds loops this long. With places, it goes by those and says how far that is from this'),
  by: RouteBy.default('quiet').describe('road: the quickest for a road bike; quiet: quiet roads; gravel; mtb'), rough: z.boolean().optional().describe('unpaved roads are all right, on road or quiet'), again: z.int().min(0).max(1000).optional().describe('another number finds other loops'),
};
export const Ask = z.strictObject({ ...asked, starts: Instant.optional().describe('when they’d set off, with its offset, to hear of the wind and rain on each way then: as 2027-01-05T09:00:00+00:00') });
export const Keep = z.strictObject({ ...asked, choice: z.int().min(1).max(3).default(1).describe('which of the ways plan_route found'), title: z.string().trim().min(1).max(200).optional().describe('what to call it'), starts: Instant.optional().describe('to plan a ride on it as well: when, with its offset, as 2027-01-05T09:00:00+00:00'), session: z.string().min(1).max(60).optional().describe('to put it on a ride that’s planned already, in place of `starts`: the id of that ride') });
type Ask = z.infer<typeof Ask>; type Keep = z.infer<typeof Keep>;
export const Answer = z.object({
  say: z.string(), places: z.array(z.object({ asked: z.string(), found: z.string() })).describe('what each was taken to be. Check them: there may be another of that name'),
  ways: z.array(z.object({ choice: z.int().describe('for add_route'), like: z.string().optional(), km: z.number(), climb: z.int().describe('metres'), minutes: z.int().describe('about how long it would take: `say` has whether that’s at their own usual speed'), unpaved: z.number().describe('km'), main_roads: z.number().describe('km'), at: z.array(z.object({ place: z.string(), km: z.number() })).describe('how far along each place is'),
    climbs: z.array(z.object({ from_km: z.number(), km: z.number(), up: z.int().describe('metres'), percent: z.number(), steepest: z.number().describe('per cent, the hardest 100 m') })).describe('the climbs worth knowing of, in the order they come'),
    weather: z.object({ say: z.string(), against_km: z.number(), across_km: z.number(), behind_km: z.number(), wind: z.int().describe('km/h'), gust: z.int(), rain: z.boolean(), temp: z.array(z.int()).describe('the coldest and the warmest') }).optional().describe('with `starts`, for when they’d be out on it') })),
  credit: z.string(),
});

/* ---- where ---- */
interface Spot { said: string; name: string; full: string; lat: number; lon: number }
const plain = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase(), apart = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180));
/** The planner's roads are the United Kingdom's, so a place of that name anywhere else is another place. */
const near = (p: { lat: number; lon: number }) => p.lat > 49.8 && p.lat < 61 && p.lon > -8.7 && p.lon < 1.9;
const wrong = (message: string, field: string): never => { throw new Refused('bad_request', message, { field }); };
/** Each place as one there is. Of several with a name, it's the ones that are closest together: whoever says Holt and then Blakeney means the Holt that's by Blakeney. */
async function spots(w: World, a: Actor, all: { said: string; field: string }[]): Promise<Spot[]> {
  const words = all.map((x) => plain(x.said)), known = may(a, 'weather:read') ? (await send(w, 'weather.places', asSystem(a))).places : [], names = [...new Set(all.map((x) => x.said))];
  const could = new Map(await Promise.all(names.map(async (said): Promise<[string, Omit<Spot, 'said'>[]]> => {
    const word = plain(said), at = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(said); if (at) return [said, [{ name: '', full: said, lat: Number(at[1]), lon: Number(at[2]) }]];
    if (word === 'home') { const h = known.find((p) => p.home); return [said, h ? [{ name: 'Home', full: 'Home', lat: h.lat, lon: h.lon }] : []]; }
    const own = known.find((p) => plain(p.label) === word); if (own) return [said, [{ name: own.label, full: `${own.label}, saved in Weather`, lat: own.lat, lon: own.lon }]];
    const [first, ...rest] = said.split(',').map((s) => s.trim()), county = plain(rest.join(' ')); if (!first || first.length < 2) return [said, []]; const found = (await send(w, 'weather.find', asSystem(a), { query: { q: first } })).places.filter(near);
    const within = county ? found.filter((p) => plain([p.area, p.detail].join(' ')).includes(county)) : found; return [said, (within.length ? within : county ? [] : found).map((p: Found) => ({ name: p.label, full: [p.label, p.area ?? p.detail].filter(Boolean).join(', '), lat: p.lat, lon: p.lon }))];
  })));
  for (const [i, x] of all.entries()) if (!could.get(x.said)!.length) wrong(words[i] === 'home' ? may(a, 'weather:read') ? `InFlite doesn’t know where home is. ${a.name} can say in Weather, or give the name of the place.` : 'You can’t see where home is. Ask for the name of the place.' : `There’s no place called “${x.said}” that InFlite knows in the UK. Try a town or village near it, or its latitude and longitude.`, x.field);
  const lists = all.map((x) => could.get(x.said)!), closest = (to: Omit<Spot, 'said'>, list: Omit<Spot, 'said'>[]) => list.reduce((b, p) => apart(p, to) < apart(b, to) ? p : b);
  const start = lists[0]!.map((s) => [lists.reduce((n, l) => n + apart(closest(s, l), s), 0), s] as const).reduce((b, x) => x[0] < b[0] - 1e-9 ? x : b)[1]; let last = start;
  return all.map((x, i) => ({ said: x.said, ...(last = i ? closest(last, lists[i]!) : start) }));
}

/* ---- the way ---- */
interface Planned extends Said { spots: Spot[]; loop: boolean; back: boolean; /** the times go by their own usual speed */ theirs: boolean }
async function find(w: World, a: Actor, i: Ask, keep?: { pick: number; title?: string }, line?: true): Promise<Planned> {
  const loop = !i.through?.length && !i.end; if (loop && !i.km) wrong('Say how far, for a loop, or where to go through.', 'km');
  const said = [{ said: i.start, field: 'start' }, ...(i.through ?? []).map((s, n) => ({ said: s, field: `through.${n}` })), ...(i.end ? [{ said: i.end, field: 'end' }] : [])], at = await spots(w, a, said), back = !loop && !i.end, all = back ? [...at, at[0]!] : at;
  // (a route's no worse for not knowing how fast they ride)
  const pace = await send(w, 'fitness.get', asSystem(a), { query: { look: '1' } }).then((f) => f.pace, () => null), own = i.by === 'gravel' || i.by === 'mtb' ? pace?.offroad ?? pace?.road : pace?.road;
  try {
    const said = await send(w, 'routes.said', asSystem(a), { body: { points: all.map(({ lat, lon, name }) => ({ lat, lon, ...(name ? { label: name } : {}) })), ...(loop ? { loop: Math.round(i.km! * 1000) } : {}), by: i.by, rough: i.rough ?? false, again: i.again ?? 0, ...(keep ? { keep } : {}), ...(own && pace ? { pace } : {}), ...(line ? { line } : {}) } }); return { spots: all, loop, back, theirs: !!own, ...said };
  } catch (e) {
    // (the planner knows them by number, and whoever asked by name)
    if (!(e instanceof Refused)) throw e; const n = /^points\.(\d+)$/.exec(e.extra.field ?? '')?.[1]; throw new Refused(e.code, n ? `${all[Number(n)]?.name || all[Number(n)]?.said || 'One of those'}: ${e.message}` : e.message, { retry: e.extra.retry });
  }
}
const kms = (m: number) => Math.round(m / 100) / 10;
/** What a card draws of each way besides what's said of it: no more than the model's told, but more than it needs to read. */
export interface Drawn { heights: number[]; wind: { to: number; is: Wind['is'] }[] }
export const drawn = new WeakMap<object, Drawn[]>();
const dayIn = (zone: string, at: number) => new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(at);
/** The weather someone would meet on it, setting off then. It's asked for by a few places along it, to about a kilometre; and what's said is how it blows on them, never where. */
async function skyOf(w: World, a: Actor, way: Said['ways'][number], start: number): Promise<{ weather?: z.infer<typeof Answer>['ways'][number]['weather']; wind: Drawn['wind'] }> {
  const line = simpler(decode(way.line!), 15), at = spotsOf(line); if (!at.length) return { wind: [] };
  const along = await send(w, 'routes.along', asSystem(a), { body: { day: dayIn(a.zone, start), spots: at.map(({ lat, lon }) => ({ lat, lon })) } }).catch(() => null), all = at.map((s, i) => ({ at: s.at, hours: along?.spots[i]?.hours ?? [] }));
  const n = Math.max(2, Math.ceil(way.minutes / 15) + 1), hours = Array.from({ length: n }, (_, i) => hourAt(all, way.distance * i / (n - 1), start + way.minutes * 60e3 * i / (n - 1))).filter((h) => h !== null), blows = wind(line, all, start, way.minutes); if (hours.length * 2 < n || !blows.length) return { wind: [] };
  const far = (is: Wind['is']) => kms(blows.reduce((m, x) => x.is === is ? m + x.to - x.from : m, 0)), long = blows.reduce((m, x) => m + x.to - x.from, 0), speed = Math.round(blows.reduce((m, x) => m + x.wind * (x.to - x.from), 0) / long), gust = Math.round(Math.max(...hours.map((h) => h.gust ?? h.wind))), temp = [Math.round(Math.min(...hours.map((h) => h.temp))), Math.round(Math.max(...hours.map((h) => h.temp)))], wet = hours.filter((h) => h.rain).length, chance = Math.max(...hours.map((h) => h.chance ?? 0));
  const [against, across, behind] = [far('against'), far('across'), far('behind')], half = blows.filter((x) => x.from >= way.distance / 2), home = half.reduce((m, x) => m + x.against * (x.to - x.from), 0) / (half.reduce((m, x) => m + x.to - x.from, 0) || 1), parts: Drawn['wind'] = []; for (const x of blows) if (parts.at(-1)?.is === x.is) parts.at(-1)!.to = x.to; else parts.push({ to: x.to, is: x.is });
  const say = `${!wet ? chance >= 40 ? 'It may rain' : 'Dry' : wet === hours.length ? 'Rain all the way' : 'Some rain'}, ${temp[0] === temp[1] ? `${temp[0]}°` : `${temp[0]} to ${temp[1]}°`}. ${speed < 8 ? 'Little wind.' : `Wind of about ${speed} km/h: against them for ${against} km, across for ${across} km and behind for ${behind} km.${home > 4 ? ' The second half is mostly into it.' : home < -4 ? ' It’s mostly behind them in the second half.' : ''}`}${hours.length < n ? ' There’s no forecast for all of it.' : ''}`;
  return { weather: { say, against_km: against, across_km: across, behind_km: behind, wind: speed, gust, rain: wet > 0, temp }, wind: parts };
}
export async function planned(w: World, a: Actor, i: Ask): Promise<z.infer<typeof Answer>> {
  const { starts, ...ask } = i, start = starts === undefined ? null : Date.parse(starts), sees = may(a, 'weather:read'); if (start !== null && start < Date.now()) wrong('That time has gone. Choose a later one.', 'starts');
  const p = await find(w, a, ask, undefined, start !== null && sees ? true : undefined), skies = await Promise.all(p.ways.map((x) => start !== null && sees && x.line ? skyOf(w, a, x, start) : { wind: [] as Drawn['wind'], weather: undefined })), first = p.ways[0]!, off = i.km ? kms(first.distance) - i.km : 0, many = p.ways.length > 1;
  const say = `${many ? `There are ${p.ways.length} ways.` : `It’s ${kms(first.distance)} km, with ${first.climb} m of climbing.`}${!p.loop && i.km && Math.abs(off) >= Math.max(2, i.km * .05) ? ` That’s ${Math.round(Math.abs(off))} km ${off > 0 ? 'more' : 'less'} than they wanted: ${off > 0 ? 'leave somewhere out' : 'add somewhere'} to change it.` : ''} The times are ${p.theirs ? 'at their own usual speed' : 'at an ordinary speed, as theirs isn’t known yet'}.${start === null || skies.some((x) => x.weather) ? '' : sees ? ' There’s no forecast for then.' : ' You can’t see the weather, so the wind isn’t here.'} Nothing’s been kept. add_route, asked for the same way, puts one forward for ${a.name} to keep, and only InFlite shows where it goes.`;
  const out: z.infer<typeof Answer> = { say, places: p.spots.slice(0, p.back ? -1 : undefined).map((s) => ({ asked: s.said, found: s.full })), credit: p.credit,
    ways: p.ways.map((x, n) => ({ choice: n + 1, ...(x.name ? { like: x.name } : {}), km: kms(x.distance), climb: x.climb, minutes: x.minutes, unpaved: kms(x.unpaved), main_roads: kms(x.busy), at: p.spots.flatMap((s, k) => k && x.through[k] !== undefined ? [{ place: s.name || s.said, km: kms(x.through[k]) }] : []),
      climbs: x.climbs.map((c) => ({ from_km: kms(c.from), km: kms(c.to - c.from), up: c.up, percent: c.grade, steepest: c.steepest })), ...(skies[n]!.weather ? { weather: skies[n]!.weather } : {}) })) };
  drawn.set(out, p.ways.map((x, n) => ({ heights: x.heights, wind: skies[n]!.wind }))); return out;
}
/** What puts a route on a ride that's planned, as InFlite's own screens do it: it's the ride's route, and linked to it, in place of any it had. */
export async function onto(w: World, a: Actor, ride: string, route: string, field: string, was?: Item): Promise<Omit<Step, 'say'>> {
  const it = was ?? (await perform(w, 'items.get', a, { params: { id: ride }, query: {}, body: undefined }) as { item: Item }).item; if (it.type !== 'activity' || it.data.sport !== 'ride' || !it.data.planned || it.data.done || it.data.indoor) return wrong('Only a ride that’s planned, and is outdoors, can have a route put on it.', field);
  return { id: '2', do: 'change', target: it.id, patch: { version: it.version, data: { route }, links: [...it.links.filter((l) => l !== it.data.route && l !== route), route] } as Step['patch'] };
}
/** The steps that keep one: the route, as if it had been planned in InFlite, and the ride that's to go that way. */
export async function kept(w: World, a: Actor, i: Keep): Promise<Omit<Step, 'say'>[]> {
  const { choice, title, starts, session, ...ask } = i, id = 'itm_theroute'; if (starts && session) wrong('Give a time for a new ride, or the ride it’s for, and not both.', 'session'); if (starts && Date.parse(starts) < Date.now()) wrong('That time has gone. Choose a later one.', 'starts'); const on = session ? await onto(w, a, session, id, 'session') : null;
  const p = await find(w, a, ask, { pick: choice - 1, ...(title ? { title } : {}) }), way = p.ways[choice - 1]; if (!way || !p.route) return wrong(p.ways.length === 1 ? 'There’s only one way. Leave `choice` out.' : `There are ${p.ways.length} to choose from.`, 'choice');
  const steps: Omit<Step, 'say'>[] = [{ id: '1', do: 'create', item: { ...p.route, id } as Step['item'] }]; if (on) return [...steps, on]; if (!starts) return steps;
  const { minutes } = way, ride = { type: 'activity', title: p.route.title, starts, ends: new Date(Date.parse(starts) + minutes * 60e3).toISOString(), links: [id], data: { sport: 'ride', planned: true, done: false, minutes, distance: way.distance, climb: way.climb, route: id } };
  return [...steps, { id: '2', do: 'create', item: ride as Step['item'] }];
}
