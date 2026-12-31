// The training week: what's planned, what's been done, and moving a session.
import { Refused, type Actor, type AnswerOf, type Item, type ItemOf, type Session } from '@inflite/contract';
import { askedIn, flatten, hardIn } from '@inflite/fit';
import { gen1Json, iso, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { within } from '../spaces.ts';
import { change, dataOf, find, toItem, type Row } from '../store.ts';
import { DAY, MIN, addDays, dayAt, daysFrom, eachDay, weekday, windowOf, zoneOr } from '../views/when.ts';
import { outside, unsaid } from './alone.ts';
import { daysOf, formOf, type Asking } from './form.ts';
import { fitnessHome } from './home.ts';
import { replanned } from './plan.ts';
import { KINDS, racesOf } from './races.ts';
import { sessionsOf } from './sessions.ts';
import { settingsOf } from './settings.ts';
import { numbersFor } from './work.ts';

type Ride = ItemOf<'activity'>;
/** How much one record of a ride says, to choose between two of the same one. */
const says = (r: Ride) => (['distance', 'climb', 'load', 'power', 'heart', 'route', 'outside'] as const).filter((k) => r.data[k] !== undefined).length;
const stretch = (r: Ride): [number, number] => { const a = Date.parse(r.starts!); return [a, r.ends ? Date.parse(r.ends) : a + Math.max(1, r.data.minutes ?? 1) * MIN]; };
/** (what's rowing here is only something else in the older InFlite, and was here before 2.4) */
const kindOf = (r: Ride) => r.data.sport === 'row' ? 'other' : r.data.sport;
/** Two records of one outing: a watch and the service it sends to, say. */
export function sameRide(a: Ride, b: Ride): boolean {
  if (a.data.planned || b.data.planned || kindOf(a) !== kindOf(b) || !a.starts || !b.starts) return false;
  const [p, q] = stretch(a), [x, y] = stretch(b), over = Math.min(q, y) - Math.max(p, x); return over > 0 && over >= .7 * Math.min(q - p, y - x) && Math.abs(p - x) <= 30 * MIN;
}
/** What was recorded, each outing once, as whichever record says most. */
export function onceEach(all: Ride[]): Ride[] { const out: Ride[] = []; for (const r of all) { const n = out.findIndex((x) => sameRide(x, r)); if (n < 0) out.push(r); else if (says(r) > says(out[n]!)) out[n] = r; } return out; }

/** Of one day's, the sessions that were ticked off with nothing recorded for them. They still count as done. */
const tickedOff = (all: Ride[], done: Ride[]): Ride[] => all.filter((r) => r.data.planned && r.data.done && !done.some((d) => d.data.sport === r.data.sport));

/** In a place they can see: their own, or a space they're in. */
const seen = (a: Actor) => `(space = ?1 OR space IN (SELECT space FROM members WHERE account = ?1${within(a, 'space')}))`;
/** Their training between two times (?2, ?3), or for the days between them (?4, ?5): the one and then the other, so that each is found by its own index and none of the years before are read. */
const TRAINED = "n IN (SELECT n FROM items WHERE type = 'activity' AND deleted IS NULL AND owner = ?1 AND starts >= ?2 AND starts < ?3 UNION ALL SELECT n FROM items WHERE type = 'activity' AND deleted IS NULL AND owner = ?1 AND all_day >= ?4 AND all_day < ?5)";
const LONG = 42, SHORT = 7, YEAR = 400, /** the first day of the twelve weeks, from this one's: all that's wanted once Fitness says what form is */ WEEKS = 77;
/** The twelve weeks up to this one, and form: Fitness's own sums, from what every activity since then says of itself. */
async function before(env: Env, actor: Actor, zone: string, from: string, today: string, back = YEAR): Promise<Pick<AnswerOf<'fitness.week'>, 'weeks' | 'form'>> {
  const { account } = actor, until = addDays(from, 7), first = addDays(from, -back), w = windowOf(zone, first, until), end = today < until ? today : addDays(until, -1);
  const { results } = await env.DB.prepare(`SELECT * FROM items WHERE ${TRAINED} AND ${seen(actor)} AND (json_extract(data, '$.planned') = 0 OR json_extract(data, '$.done') = 1)${unsaid(actor, 'items.id')} ORDER BY source, n`).bind(account, w.from, w.to, first, until).all<Row>();
  const by = new Map<string, Ride[]>(); for (const r of results) { const day = r.starts !== null ? dayAt(zone, r.starts) : r.all_day!, i = toItem(r, actor); if (i.type !== 'activity') continue; const had = by.get(day); if (had) had.push(i); else by.set(day, [i]); }
  const on = new Map([...by].map(([d, all]) => [d, onceEach(all.filter((r) => !r.data.planned))])), counts = new Map([...by].map(([d, all]) => [d, [...on.get(d)!, ...tickedOff(all, on.get(d)!)]])), sum = (all: Ride[], k: 'minutes' | 'distance' | 'climb' | 'load') => Math.round(all.reduce((n, r) => n + (r.data[k] ?? 0), 0)), of = (a: string, n: number, from = on) => [...eachDay(a, addDays(a, n))].flatMap((d) => from.get(d) ?? []);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(from, (i - 11) * 7)).map((a) => { const all = of(a, 7, counts); return { from: a, minutes: sum(all, 'minutes'), distance: sum(all, 'distance'), climb: sum(all, 'climb'), load: sum(all, 'load'), count: all.length }; });
  // (one that doesn't say its load isn't one that was no work, so with too many of those there's nothing to go by)
  const lately = of(addDays(end, 1 - LONG), LONG), said = lately.filter((r) => r.data.load !== undefined).length; if (said < 6 || said < .75 * lately.length) return { weeks, form: null };
  // (form is what the day began with, before what was done on it, as the first generation says it)
  let fit = 0, tired = 0, was = 0, form = 0; const month = addDays(end, -28); for (const d of eachDay(first, addDays(end, 1))) { const load = sum(on.get(d) ?? [], 'load'); form = fit - tired; fit += (load - fit) * (1 - Math.exp(-1 / LONG)); tired += (load - tired) * (1 - Math.exp(-1 / SHORT)); if (d === month) was = fit; }
  return { weeks, form: { fitness: Math.round(fit), fatigue: Math.round(tired), form: Math.round(form), on: end, before: Math.round(was), said, of: lately.length, guessed: 0 } };
}

/** The first generation's training plans, by the names it gives them. */
const PLANS: Record<string, { name: string; weeks: number }> = { sportive: { name: 'Sportive 160 km', weeks: 16 }, ftp: { name: 'FTP builder', weeks: 6 }, base: { name: 'Winter base', weeks: 8 }, '10k': { name: 'First 10k', weeks: 8 }, tri: { name: 'Sprint triathlon', weeks: 12 } };
const GOALS: Record<string, string> = { sportive: 'sportive', race: 'race', tt: 'time trial' };
interface Kept { plan?: { id?: unknown; start?: unknown } | null; rhythm?: { event?: { kind?: unknown; name?: unknown } | null } | null }
async function planOf(env: Env, actor: Actor, zone: string, from: string, now: number): Promise<{ name: string; week?: number; of?: number } | null> {
  if (!actor.gen1) return null; const key = `plan:${actor.account}`; let kept: Kept;
  try {
    const had = await env.DB.prepare('SELECT value FROM cache WHERE key = ?1 AND until > ?2').bind(key, now).first<string>('value');
    if (had) kept = JSON.parse(had) as Kept; else {
      // (only what's changed since now: the settings without four hundred rides)
      const { data } = await gen1Json<{ data?: Kept }>(env, actor, 'fitness', `/api/fitness/me?since=${now}`); kept = { plan: data?.plan ?? null, rhythm: data?.rhythm ? { event: data.rhythm.event ?? null } : null };
      await env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2, until = ?3').bind(key, JSON.stringify(kept), now + 10 * MIN).run();
    }
  } catch { return null; }
  const plan = typeof kept.plan?.id === 'string' ? PLANS[kept.plan.id] : undefined;
  if (plan && typeof kept.plan!.start === 'number') { const first = dayAt(zone, kept.plan!.start), week = Math.floor(daysFrom(addDays(first, 1 - weekday(first)), from) / 7) + 1; return week >= 1 && week <= plan.weeks ? { name: plan.name, week, of: plan.weeks } : null; }
  const e = kept.rhythm?.event; if (!kept.rhythm) return null; const name = typeof e?.name === 'string' && e.name.trim() ? e.name.trim().slice(0, 80) : GOALS[String(e?.kind)]; return { name: name ? `Training for ${typeof e?.name === 'string' && e.name.trim() ? name : `a ${name}`}` : 'Your weekly rhythm' };
}
/** Theirs, when it's made here. */
async function planHere(c: Asking, from: string): Promise<AnswerOf<'fitness.week'>['plan']> {
  const { plan: p } = (await settingsOf(c.env.DB, c.actor.account)).settings; if (p.is === 'none') return null;
  if (p.is === 'programme') { const { name, weeks } = PLANS[p.id]!, week = Math.floor(daysFrom(addDays(p.from, 1 - weekday(p.from)), from) / 7) + 1; return week >= 1 && week <= weeks ? { name, week, of: weeks } : null; }
  if (addDays(from, 7) <= p.since) return null; const [race] = (await racesOf(c, { from })).filter((r) => KINDS.has(r.kind)).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0); return { name: race ? `Training for ${race.name.slice(0, 80)}` : 'Your weekly rhythm' };
}
/** How hard what was done was, by the zones that are kept with it: a ride's by its power, or by its heart where it has none, as every other sport's are. What comes back is asked of any few of them: the minutes that say, and how many of those were hard. Null where none does, as it isn't guessed. One that was done for a session is counted with what was asked of it in hand, so that a sweet spot ridden just right isn't half an easy ride. */
async function hardOf(c: Asking, all: Ride[], done: Ride[], sessions: Session[]): Promise<(these: Ride[]) => { hard: number; known: number } | null> {
  const { results } = done.length ? await c.env.DB.prepare("SELECT a.item, json_extract(a.sums, '$.zones') AS zones, json_extract(a.sums, '$.hrZones') AS hr FROM json_each(?2) w CROSS JOIN fit_activities a ON a.item = w.value WHERE a.account = ?1").bind(c.actor.account, JSON.stringify(all.flatMap((r) => r.data.planned ? [] : [r.id]))).all<{ item: string; zones: string | null; hr: string | null }>() : { results: [] };
  const kept = new Map(results.map((r) => [r.item, { zones: r.zones ? JSON.parse(r.zones) as number[] : null, hrZones: r.hr ? JSON.parse(r.hr) as number[] : null }])), each = new Map<string, { hard: number; known: number }>(); let numbers: ReturnType<typeof numbersFor> | undefined;
  for (const r of done) {
    // (kept twice, it's still one outing: either copy may be the one that was matched to the session, or the one with the zones)
    const its = [r, ...all.filter((x) => x.id !== r.id && sameRide(x, r))], s = sessions.find((x) => x.activity && its.some((i) => i.id === x.activity)); if (!its.some((i) => kept.has(i.id))) continue;
    // (their numbers only matter to one that's so far, and not so long)
    const asked = s && askedIn(s.workout, flatten(s.workout).some((x) => x.metres) ? (await (numbers ??= numbersFor(c, c.actor.account))).on(s.day) : {}), is = its.reduce<ReturnType<typeof hardIn>>((had, i) => had ?? hardIn(r.data.sport, kept.get(i.id) ?? {}, asked), null); if (!is) continue;
    const known = Math.min(is.known, r.data.minutes ?? is.known); each.set(r.id, { known, hard: Math.min(is.hard, known) });
  }
  return (these) => { const has = these.flatMap((r) => each.get(r.id) ?? []), sum = (k: 'hard' | 'known') => Math.round(has.reduce((n, x) => n + x[k], 0)), known = Math.min(sum('known'), Math.round(these.reduce((n, r) => n + (r.data.minutes ?? each.get(r.id)?.known ?? 0), 0))); return known > 0 ? { hard: Math.min(sum('hard'), known), known } : null; };
}
export const weekViews: Pick<Handlers<'core', Env>, 'fitness.week' | 'fitness.move'> = {
  async 'fitness.week'(c) {
    const from = c.query.from, to = addDays(from, 7), zone = zoneOr(c.actor.zone), w = windowOf(zone, from, to), now = +c.now, here = await fitnessHome(c.env.DB, c.actor.account) === 'here', today = dayAt(zone, now);
    // (your own training: a club's rides are in your day, not your week)
    const [{ results }, plan] = await Promise.all([c.env.DB.prepare(`SELECT * FROM items WHERE ${TRAINED} AND ${seen(c.actor)}${unsaid(c.actor, 'items.id')} ORDER BY coalesce(starts, 0), created, source, n`).bind(c.actor.account, w.from, w.to, from, to).all<Row>(), here ? planHere(c, from) : planOf(c.env, c.actor, zone, from, now)]);
    const all = results.map((r) => toItem(r, c.actor)).filter((i): i is Ride => i.type === 'activity'), done = onceEach(all.filter((r) => !r.data.planned)), on = (r: Item) => r.starts ? dayAt(zone, Date.parse(r.starts)) : r.allDay;
    const ticked = [...eachDay(from, to)].flatMap((date) => tickedOff(all.filter((r) => on(r) === date), done.filter((r) => on(r) === date))), counted = [...done, ...ticked], sum = (k: 'minutes' | 'distance' | 'climb' | 'load') => Math.round(counted.reduce((n, r) => n + (r.data[k] ?? 0), 0));
    const [past, sessions, form] = await Promise.all([before(c.env, c.actor, zone, from, today, here ? WEEKS : YEAR), here ? sessionsOf(c, from, to) : [], here ? daysOf(c).then((d) => formOf(d, today < to ? today : addDays(to, -1))) : null]);
    // (how hard a day was is for them, and not for an app that was let see their rides: it's given what it was before)
    const hard = here && !outside(c.actor) ? await hardOf(c, all, done, sessions) : () => null;
    return { from, plan, ...past, ...(here ? { form } : {}), days: [...eachDay(from, to)].map((date) => { const its = counted.filter((r) => on(r) === date), split = hard(its); return { date, planned: all.filter((r) => r.data.planned && on(r) === date), done: its, sessions: sessions.filter((s) => s.day === date), ...(split ? { split } : {}) }; }), totals: { minutes: sum('minutes'), distance: sum('distance'), climb: sum('climb'), load: sum('load') } };
  },
  async 'fitness.move'(c) {
    const r = await find(c.env.DB, c.actor, c.params.id); if (r.type !== 'activity') throw new Refused('cannot', 'That isn’t a training session.'); const d = dataOf<'activity'>(r), starts = Date.parse(c.body.starts);
    if (!d.planned || d.done) throw new Refused('cannot', 'You’ve already done that one, so it stays where it was.'); if (starts < +c.now - 5 * MIN) throw new Refused('cannot', 'That time has passed. Choose a later one.', { field: 'starts' }); if (starts > +c.now + 366 * DAY) throw new Refused('cannot', 'That’s more than a year away. Choose a sooner day.', { field: 'starts' });
    const long = r.starts !== null && r.ends !== null ? r.ends - r.starts : d.minutes ? d.minutes * MIN : null, { item, journal } = await change(c, r.id, { version: r.version, starts: iso(starts), ends: long === null ? null : iso(starts + long) });
    if (await fitnessHome(c.env.DB, c.actor.account) === 'here') await replanned(c, dayAt(zoneOr(c.actor.zone), +c.now)); return { item, journal };
  },
};
