// What Races asks InFlite for, and every change it makes to one. The sums and the words are race.ts's.
import { useEffect, useMemo, useState } from 'preact/hooks'; import { signal } from '@preact/signals';
import type { AnswerOf, FitBrief, Gear, Race, SendBody } from '@inflite/contract'; import { say } from '@inflite/ui';
import { minutesOf } from '@inflite/fit/route/climb.ts'; import { decode, simpler, type Line } from '@inflite/fit/route/line.ts'; import { routeOf, wayOf, type RouteWay } from '@inflite/fit/route/route.ts'; import { spots } from '@inflite/fit/route/sample.ts';
import { CallFailed, call, changes, failed, items, kept, lock, me, online, refresh, useItem, useRoute, type Read } from '../../data.ts';
import { putBack } from '../../parts/acts.tsx'; import { traces } from '../../parts/fit/read.ts'; import { MIN, addDays } from '../../parts/words.ts';
import { forecastable, paceKept, toKeep, wayFor, type Paced } from './race.ts'; import { wrongSaid } from './route.ts'; import { isRoute, sameAs, type RouteItem } from './routes/keeping.ts'; import type { Along, Riding } from './routes/start.ts';

/** Only whoever runs InFlite has Races for now. Everyone's plan builds for the race it's given all the same. */
export const mine = (): boolean => me.value?.role === 'owner';
export const useRaces = () => useRoute('races.list', mine() ? {} : null), useRace = (id: string) => useRoute('races.get', mine() ? { params: { id } } : null);
/** Those they still ride. `bikes` is undefined until it's known. */
export function useBikes(): { bikes: Gear[] | undefined; read: Read<AnswerOf<'gear.list'>> } { const read = useRoute('gear.list', {}, { fresh: 60e3 }); return { read, bikes: useMemo(() => read.data?.gear.filter((g) => g.kind === 'bike' && !g.retired), [read.data]) }; }
/** What their rides of late say they can hold: `model`, null when they don't say. */
export const useModel = (today: string, on: boolean) => useRoute('fitness.progress', on ? { query: { from: addDays(today, -90), to: addDays(today, 1) } } : null, { fresh: 36e5 });
export const useThatDay = (day: string | null) => useRoute('fitness.activities', day ? { query: { from: day, to: addDays(day, 1), limit: 50 } } : null);
/** The latest they've done outside, for one that went where the race goes. */
export const useOutside = () => useRoute('fitness.activities', { query: { limit: 100 } });

/* ---- changing one ---- */
const again = () => { void refresh((_, service) => service === 'core'); };
type Body = SendBody<'races.set'>; export type Said = Omit<Body, 'revision' | 'plan'>;
const saidOf = ({ id: _, revision: __, item: ___, plan: ____, ...r }: Race): Said => r;
/** Waits for a route that was made here a moment ago: a race can't go by one that InFlite hasn't had yet. */
const landed = (id: string) => new Promise<void>((ok, no) => {
  if (!changes.peek().has(id)) return ok(); let stop = () => {}; const t = setTimeout(() => { stop(); no(new CallFailed('offline')); }, 20e3); stop = changes.subscribe((all) => { if (!all.has(id)) { clearTimeout(t); queueMicrotask(() => stop()); ok(); } });
});
/** The whole of it, as it was looked at (`was`) with what's changed. `plan`: null takes its pacing away, and left out it stays. */
export async function setRace(id: string, was: Race | null, now: Said, plan?: unknown): Promise<{ race: Race; journal?: string }> {
  if (now.route) await landed(now.route); const r = await call('races.set', { params: { id }, body: { ...now, revision: was?.revision ?? 0, ...(plan === undefined ? {} : { plan }) } }).catch((e: unknown) => { if (failed(e).code === 'changed_elsewhere') again(); throw e; }); again(); return r;
}
export const changeRace = (was: Race, change: Partial<Said>, plan?: unknown) => setRace(was.id, was, { ...saidOf(was), ...change }, plan);
/** Says it's done, with a way back when there's one: what changed in the diary is what's put back, and the race goes with it. */
export const told = (text: string, journal?: string) => say(text, journal ? () => { void putBack(journal); } : undefined);
export async function removeRace(r: Race): Promise<void> { const { journal } = await call('races.remove', { params: { id: r.id } }); again(); told(`“${r.name}” is removed`, journal); }

/* ---- its pacing ---- */
interface Held { plan: unknown; bike?: string; target?: number; at: string }
type All = Record<string, Held>;
// (`draft:` is what's counted before signing out, and what stays for them when a sign-in runs out: packages/client/src/store.ts)
const NAME = 'draft:pacing', REFUSED = ['bad_request', 'too_big', 'cannot', 'not_allowed'];
/** What's waiting on this device, by the race it's for, and whose it is. Null until it's been looked for. */
const waiting = signal<{ of: string; all: All } | null>(null), going = new Set<string>(), who = () => me.peek()?.account ?? '';
/** One at a time, whichever tab it's in. */
const held = (change?: (all: All) => void) => lock('inflite:pacing', async () => { const of = who(), all = { ...await kept.get<All>(NAME) }; if (of !== who()) return; if (change) { change(all); await kept.set(NAME, Object.keys(all).length ? all : undefined); } waiting.value = { of, all }; });
/** …but not one that was kept since. */
const drop = (id: string, at: string) => held((all) => { if (all[id] && all[id].at <= at) delete all[id]; });
/** Put with the race as InFlite has it this moment, since what's kept with it is all that this changes. `now`: they've just asked for it, so it's kept whatever's there. */
async function send(id: string, h: Held, now = false): Promise<void> {
  for (let turn = 0, { bike } = h; ; turn++) {
    const { race } = await call('races.get', { params: { id } }), was = paceKept(race.plan); if (!now && was && was.at > h.at) return;
    try { await call('races.set', { params: { id }, body: { ...saidOf(race), bike, target: h.target, revision: race.revision, plan: h.plan } }); again(); return; }
    // (somebody changed the race in that moment, or the bike's gone since)
    catch (e) { const { code, field } = failed(e); if (turn > 1 || code !== 'changed_elsewhere' && field !== 'bike') throw e; if (field === 'bike') bike = race.bike; }
  }
}
async function sendOne(of: string, id: string, h: Held): Promise<void> {
  const k = `${of} ${id}`; if (going.has(k)) return; going.add(k);
  try {
    // (a race that's gone has no need of one; what InFlite won't take is said; and anything else is tried again)
    try { await send(id, h); } catch (e) { const { code, message } = failed(e); if (REFUSED.includes(code)) say(`Your pacing couldn’t be kept. ${message}`); else if (code !== 'not_found') return; }
    await drop(id, h.at);
  } finally { going.delete(k); }
}
/** Whatever was kept with no connection goes once there is one, whichever of these screens is open. */
export function useWaiting(): All {
  const of = me.value?.account ?? '', on = online.value, all = waiting.value?.of === of ? waiting.value.all : null; useEffect(() => { if (of && !all) void held().catch(() => { waiting.value = { of, all: {} }; }); }, [of, !all]);
  useEffect(() => { if (on && all) for (const [id, h] of Object.entries(all)) void sendOne(of, id, h).catch(() => {}); }, [on, all, of]); return all ?? {};
}
/** A race's pacing as it was last kept, here or anywhere. Kept with no connection it waits on this device, and goes when there's one. */
export function usePacing(r: Race): { paced: Paced | null; waits: boolean; /** the bike it was kept with here, while it waits; null for none */ bike?: string | null; keep(p: Paced, bike?: string): Promise<'kept' | 'here'> } {
  const mine = useWaiting()[r.id], own = useMemo(() => mine ? paceKept(mine.plan) : null, [mine]), there = useMemo(() => paceKept(r.plan), [r.plan]), waits = !!own && (!there || own.at > there.at);
  return { paced: waits ? own : there, waits, ...(waits ? { bike: mine?.bike ?? null } : {}), async keep(p, bike) {
    const h: Held = { plan: JSON.parse(JSON.stringify(toKeep(p))) as unknown, at: p.at, ...(bike ? { bike } : {}), ...(p.set?.aim ? { target: p.set.aim } : {}) };
    try { if (!online.peek()) throw new CallFailed('offline'); await send(r.id, h, true); } catch (e) { if (failed(e).code !== 'offline') throw e; await held((all) => { all[r.id] = h; }); return 'here'; }
    await drop(r.id, h.at); return 'kept';
  } };
}

/* ---- its course ---- */
/** A route of where one that's been done went, or the one that's kept already and goes just the same way. Nothing's kept of when, or how fast. */
export async function routeFrom(a: FitBrief): Promise<string> {
  const t = await traces(a, { in: 'race' }).catch(() => null), { lat, lon, ele } = t?.s ?? {}, line: Line = []; let heights: (number | null)[] | null = [];
  if (lat && lon) for (let i = 0; i < lat.length; i++) { const x = lat[i], y = lon[i], z = ele?.[i]; if (typeof x !== 'number' || typeof y !== 'number') continue; const was = line.at(-1); if (was && was[0] === x && was[1] === y) continue; line.push([x, y]); heights.push(typeof z === 'number' ? z : null); }
  if (line.length < 2) { const whole = await call('fitness.activity', { params: { id: a.id } }); if (whole.line) line.push(...decode(whole.line)); heights = null; } if (line.length < 2) throw new CallFailed('cannot', 'Where that one went wasn’t recorded, so there’s no course in it. Choose another.');
  let made; try { made = routeOf({ title: a.title, line, heights, made: 'ridden' }); } catch (e) { throw new CallFailed('cannot', wrongSaid(e)); } const had = sameAs(await items.all(isRoute) as RouteItem[], made.data.line); return had?.id ?? items.make(made).id;
}
/** Where it goes: its route, or what its pacing was worked out on when that's gone, or when the older InFlite had no more. `waiting`: it isn't known yet. */
export function useCourse(r: Race, paced: Paced | null): { way: RouteWay | null; route: RouteItem | null; /** the one it had has been removed */ gone: boolean; waiting: boolean } {
  const { item } = useItem(r.route ?? null), route = isRoute(item) && !item.sealed ? item : null, kept = paced?.course.line ? paced.course : null, asking = !!r.route && item === undefined, waiting = asking && !kept;
  return { route, gone: !!r.route && !asking && !route, waiting, way: useMemo(() => route ? wayOf(route) : kept ? wayFor(kept, r.name) : null, [route, kept?.line, r.name]) };
}
/** The weather along it, for its day. `is`: whether there's any at its start, and if not, why. */
export function useTheDay(r: Race, way: RouteWay | null, today: string): { read: Read<Along>; is: 'yes' | 'waiting' | 'none' | 'failed'; riding(minutes?: number): Riding | null; asked: ReturnType<typeof spots> } {
  const line = useMemo(() => way ? simpler(way.line, 15) : [], [way]), asked = useMemo(() => spots(line), [line]), on = asked.length > 0 && forecastable(r.day, today) && !r.result, read = useRoute('routes.along', on ? { body: { day: r.day, spots: asked.map(({ lat, lon }) => ({ lat, lon })) } } : null, { fresh: 15 * MIN, every: 30 * MIN }), a = on ? read.data : undefined;
  return { read, asked, is: !on ? 'none' : !a ? read.error && !read.waiting ? 'failed' : 'waiting' : a.spots.some((s) => s.hours.length) ? 'yes' : 'none', riding: (minutes) => a && way ? { line, distance: way.distance, minutes: minutes ?? minutesOf(way.distance, way.climb, way.by), asked, along: a, busy: [] } : null };
}
