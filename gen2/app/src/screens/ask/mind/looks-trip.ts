// A whole trip from a line of words: which days, how far each one goes and where, what to take, and who to ask. The days are ones that are
// free, the ways are InFlite's own on real roads, and how far is what they've been riding lately. What nobody here can know isn't made up:
// there are no train times and no hotels, only something to do about each.
import type { AnswerOf, Item, NewItem, Stretch } from '@inflite/contract';
import { newId } from '@inflite/client/call.ts';
import { minutesOf as ridden, type Pace } from '@inflite/fit/route/climb.ts';
import { alongs, bearing, decode, keepable, simpler, upTo, type Line, type Point } from '@inflite/fit/route/line.ts';
import { routeOf, type By } from '@inflite/fit/route/route.ts';
import type { Block, MindPicture } from '../../../native/parts-mind.ts';
import { checksOf } from '../../../parts/draft.ts';
import { sunOf } from '../../../parts/lake.ts';
import { HOUR, MIN, addDays, cap, count, dayAt, dayShort, daysFrom, daysName, distance, height, instantOn, lengthName, listOf, weekday, weekdayName } from '../../../parts/words.ts';
import { spotOf } from '../answers.ts';
import { said } from '../planner.ts';
import { best, flat, firstName, type DayView, type Listed, type Records, type Spot, type Step } from '../records.ts';
import { readWhen } from '../when.ts';
import { orders } from './check.ts';
import { after, ask, called, changeOf, dated, foundOf, frameOf, key, remade, wordsIn, type Frame } from './change.ts';
import { VAGUE, cannot, invited, linesOf, made, many, number, plan, spanOf, text } from './looks-change.ts';
import type { Args, Change, Ctx, Found, Look } from './types.ts';

type Way = AnswerOf<'routes.find'>['ways'][number];
const MOST = 8, SPORTS = ['ride', 'none'] as const, BY = ['road', 'quiet', 'gravel', 'mtb'] as const;

/* ---- which days ---- */
interface Run { from: string; to: string; cost: number; hits: string[]; usual: string[]; theirs: string[] }
/** Every run of that many days, the freest first. What repeats each week matters less than what's only then, and a weekend's days are the easier to be away for. */
export function runs(days: DayView[], n: number, who: { ids: Set<string>; owner: Map<string, string> }, items: Map<string, Item>, today: string): Run[] {
  const out: Run[] = []; for (let i = 0; i + n <= days.length; i++) {
    const its = days.slice(i, i + n), hits: string[] = [], usual: string[] = [], theirs: string[] = [], seen = new Set<string>(); let cost = 0;
    for (const d of its) { if (weekday(d.date) < 6) cost += 2; for (const m of d.moments) {
      if (m.type !== 'event' && m.type !== 'trip' || seen.has(m.item ?? m.id)) continue; seen.add(m.item ?? m.id); const item = m.item ? items.get(m.item) : undefined, repeats = item?.type === 'event' && !!item.data.repeat, one = item ? who.owner.get(item.owner) : undefined, with_ = (item?.type === 'event' ? item.data.people ?? [] : []).filter((p) => who.ids.has(p)), title = `${called(m.title)} ${dayShort(d.date, today)}`;
      if (one || with_.length) theirs.push(title); if (repeats) { usual.push(called(m.title)); cost += 1; } else { hits.push(title); cost += m.type === 'trip' || m.slot === 'all-day' ? 30 : 12; }
    } }
    out.push({ from: its[0]!.date, to: its[n - 1]!.date, cost: cost + i * .02, hits, usual, theirs });
  }
  return out.sort((a, b) => a.cost - b.cost);
}

/* ---- how far ---- */
export interface Fit { longest: number; week: number; rides: number }
/** What they've been riding these last eight weeks, in metres: the furthest, and the most in seven days. */
export function lately(all: Item[], today: string, zone: string): Fit {
  const from = addDays(today, -56), rides = all.flatMap((i) => { if (i.type !== 'activity' || i.data.planned || i.data.sport !== 'ride' || !i.data.distance) return []; const day = i.starts ? dayAt(zone, i.starts) : i.allDay ?? ''; return day >= from && day <= today ? [{ day, far: i.data.distance }] : []; });
  return { rides: rides.length, longest: Math.max(0, ...rides.map((r) => r.far)), week: Math.max(0, ...rides.map((r) => rides.filter((x) => x.day >= r.day && daysFrom(r.day, x.day) < 7).reduce((n, x) => n + x.far, 0))) };
}
/** Each day's share of a good day out. The middle one's easy: legs that have a day off it go better for the rest. */
const SHARES: Record<number, number[]> = { 1: [1], 2: [1, .7], 3: [.9, .5, 1], 4: [.8, 1, .5, .9], 5: [.8, 1, .5, 1, .7], 6: [.8, 1, .5, .9, 1, .5], 7: [.8, .9, .5, 1, .8, .5, .9], 8: [.8, .9, .5, 1, .8, .5, .9, .7] };
export const easyDay = (n: number) => n < 3 ? -1 : SHARES[n]!.indexOf(Math.min(...SHARES[n]!));
/** How far to go each day, in metres. Never further in a day than they've been lately, nor half as much again as their biggest week for all of it. */
export function lengths(n: number, f: Fit): number[] {
  const good = f.rides ? Math.min(120_000, Math.max(20_000, f.longest)) : 40_000, all = SHARES[n]!.map((s) => s * good), sum = all.reduce((a, b) => a + b, 0), most = f.rides ? Math.max(f.week * 1.5, good * 1.6) * Math.max(1, n / 7) : sum, by = Math.min(1, most / sum); return all.map((m) => Math.round(Math.max(12_000, m * by) / 1000) * 1000);
}

/* ---- where ---- */
/** The ground it goes over, in squares of about half a kilometre, so that two days don't go the same way. */
const squares = (line: Line) => new Set(line.map(([a, b]) => `${Math.round(a * 200)} ${Math.round(b * 120)}`)), shared = (a: Set<string>, b: Set<string>) => { let n = 0; for (const x of a) if (b.has(x)) n++; return a.size ? n / a.size : 0; };
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** What a loop's called: which way it goes, as it's seen from where it starts. */
function nameOf(line: Line, at: Point, taken: Set<string>, easy: boolean): string { let far = line[0]!, most = 0; for (const p of line) { const d = Math.hypot(p[0] - at[0], (p[1] - at[1]) * Math.cos(at[0] * Math.PI / 180)); if (d > most) { most = d; far = p; } } const to = POINTS[Math.round(bearing(at, far) / 45) % 8]!, base = easy ? `An easy loop ${to}` : `Loop to the ${to}`; let name = base; for (let i = 2; taken.has(name); i++) name = `${base}, ${['', '', 'another way', 'a third way', 'a fourth way', 'a fifth way'][i] ?? `way ${i}`}`; taken.add(name); return name; }
export interface Day { day: string; name: string; way: Way; easy: boolean; minutes: number; starts: string }
/** A loop for each day from where they're staying, each over new ground where there is any. Null where InFlite has no roads. */
async function ways(c: Ctx, at: Spot, far: number[], by: By): Promise<{ all: (Way | null)[]; none: boolean }> {
  const got = new Array<Way[] | null>(far.length).fill(null); let none = false;
  const one = async (i: number) => { try { got[i] = (await ask(c, 'routes.find', { body: { points: [{ lat: at.lat, lon: at.lon }], loop: far[i]!, by, rough: false, again: i } })).ways; } catch (e) { if ((e as { code?: string }).code !== 'aborted') none = true; } };
  await one(0); if (!got[0]) return { all: got.map(() => null), none: true }; for (let i = 1; i < far.length && !c.signal.aborted; i += 3) await Promise.all([i, i + 1, i + 2].filter((x) => x < far.length).map(one));
  // (the longest has the pick of them, and an easy day the flattest)
  const out: (Way | null)[] = far.map(() => null), had: Set<string>[] = [], low = Math.min(...far); for (const i of far.map((_, n) => n).sort((a, b) => far[b]! - far[a]!)) { const choice = (got[i] ?? []).filter((w) => w.distance > 0 && w.line).map((w) => { const s = squares(decode(w.line)); return { w, s, cost: Math.max(0, ...had.map((h) => shared(s, h))) * 100 + Math.abs(w.distance - far[i]!) / far[i]! * 60 + (far[i] === low && far.length > 2 ? w.climb / w.distance * 2000 : 0) }; }).sort((a, b) => a.cost - b.cost)[0]; if (choice) { out[i] = choice.w; had.push(choice.s); } } return { all: out, none: none && out.some((x) => !x) };
}
/** A line that's quick to draw. */
const drawn = (line: string) => { const all = decode(line); return keepable(all.length > 400 ? simpler(all, 25) : all, 6000); };

/* ---- what to take ---- */
/** What InFlite's own list has for it, with what the season and a bike need. */
function kit(from: string, nights: number, rides: boolean, flies: boolean): string[] {
  const month = Number(from.slice(5, 7)), cold = month <= 3 || month >= 11, warm = month >= 5 && month <= 9; return [...(rides ? ['Bike and helmet', 'Pump, tubes and tools', 'Lights and a charger', 'Bottles', nights > 1 ? 'Two sets of riding kit' : 'Riding kit', 'Riding shoes'] : []), 'Waterproof', ...(cold ? ['Warm layers', 'Gloves and a hat'] : ['A warm layer for the evenings']), ...(warm ? ['Sun cream'] : []), ...(flies ? ['Passport'] : [])];
}
const SAME: [RegExp, RegExp][] = [[/waterproof|rain ?coat|rain jacket/i, /waterproof|rain ?coat|rain jacket/i], [/warm (?:coat|layer)/i, /warm (?:coat|layer)/i], [/charger/i, /phone charger/i], [/sun ?cream|sunscreen/i, /sun ?cream|sunscreen/i]];
/** All of it once, in the order it's been put. */
export function together(...all: string[][]): string[] { const out: string[] = []; for (const x of all.flat()) { const f = flat(x); if (!f || out.some((y) => flat(y) === f || flat(y).split(' ').join(' ').includes(f) && f.length > 5 || SAME.some(([a, b]) => a.test(x) && b.test(y) && !/phone/i.test(x)))) continue; out.push(x); } return out; }
async function packing(c: Ctx, trip: NewItem & { id: string }, place: string, rides: boolean, when: string): Promise<{ lines: string[]; notes: string[] }> {
  const nights = daysFrom(trip.allDay!, trip.allDayUntil ?? trip.allDay!), got = await plan({ ...c, change: { steps: [], blocks: [], keep: '' } }, [{ do: 'pack', q: place }], after(c.r, [{ id: 'trip', do: 'create', say: '', item: trip } as Step])), mine = 'no' in got ? [] : got.steps.flatMap((s) => s.item?.type === 'document' ? (s.item.data.checks ?? []).map((k) => k.text) : []), base = together(mine, kit(trip.allDay!, nights, rides, false));
  const more = await c.write({ about: `Think of up to six more things to take on this trip that aren’t on the list already, for where it is, the time of year and what they’re doing there. One thing on each line, two to five words each, nothing but the things. No numbers.`, from: [`${place}, ${when}`, rides ? 'Riding a bike each day from the same place' : 'Away together', `What they said: ${c.asked}`, `On the list already: ${base.join(', ')}`].join('\n'), loose: true }).catch(() => null);
  return { lines: together(base, linesOf(more ?? '', 6).filter((x) => !/\d/.test(x) && x.split(' ').length < 8 && !orders(x) && !VAGUE.test(x))).slice(0, 24), notes: 'no' in got ? [] : got.notes.filter((n) => /forecast/i.test(n)) };
}

/* ---- all of it ---- */
const short = (day: string) => weekdayName(day).slice(0, 3), ride = (x: Step) => x.do === 'create' && x.item?.type === 'activity';
/** What's asked for this time, on top of what it was asked with before. */
interface Of { is: 'trip'; base: string; args: Args; pack: string }
export const tripOf = (x: Change | undefined): Of | undefined => { const of = x && frameOf(x)?.of; return of?.is === 'trip' ? of as unknown as Of : undefined; };
/** What they can press while it waits. */
function chips(base: string, items: number, who: { name: string; full: string }[], asked: boolean, trains: boolean): Block { return { id: `trip~${base}-chips`, b: 'chips', items: [...(trains ? [{ id: 'say:Trains', label: 'Trains' }] : []), ...(items ? [{ id: 'say:What to pack', label: `${items} to pack` }] : []), ...(who.length && !asked ? [{ id: `say:Ask ${listOf(who.map((x) => x.full))}`, label: `Ask ${listOf(who.map((x) => x.name))}`.slice(0, 40) }] : [])] }; }

export const plan_trip: Look = {
  name: 'plan_trip', about: 'Plan a whole trip: finds the days when they’re free, a ride for each day on real roads at a length that suits their training, an easy day, what to pack, and asks who’s coming. Also use it again to change one that’s waiting: more days, other dates, longer or shorter rides. There are no train times or hotels to look up: say those have to be found.',
  takes: [{ name: 'place', is: 'text', about: 'where: a town or an area' }, { name: 'days', is: 'number', about: 'how many days, up to eight', may: true }, { name: 'when', is: 'text', about: 'a month, a week or dates: “May”, “20 to 23 May”', may: true }, { name: 'people', is: 'list', about: 'who’s going too, by name', most: 8, may: true }, { name: 'riding', is: 'choice', of: SPORTS, about: 'ride for a ride each day, none for a trip without', may: true }, { name: 'surface', is: 'choice', of: BY, about: 'what they ride on', may: true }, { name: 'km_each_day', is: 'number', about: 'how far a full day is, only if they said', may: true }, { name: 'ask_them', is: 'yes', about: 'they asked for the people to be asked', may: true }],
  busy: (a) => `Planning ${called(text(a, 'place')) || 'the trip'}`,
  async run(given, c) {
    const was = tripOf(c.change), a: Args = { ...was?.args, ...Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length))) }, r = c.r, k = r.clock, place = cap(text(a, 'place', 120)), base = was?.base ?? key(), id = (part: string) => `${base}-${part}`; if (!place) return cannot('Where to?', 'Ask them where.');
    const [at, items, people] = await Promise.all([spotOf(r, place).catch(() => null), r.things(), r.people()]), names = many(a, 'people', 8), notes: string[] = [];
    /* which days */
    // (more days, or fewer, are from the same first one; other dates are for as many days)
    const held = was && c.change?.steps.find((s) => s.id === id('trip'))?.item, same = held && !text(given, 'when') ? held.allDay : undefined, words = same ?? text(a, 'when'), w = words ? readWhen(words, k) : { rest: '' } as ReturnType<typeof readWhen>, month = /^(?:in )?(?:early |late |mid[- ])?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*$/i.test(words.trim()) || !!w.name, exact = !!w.day && !month && (!!same || !!w.to || !number(a, 'days')); if (w.wrong) return cannot(w.wrong);
    const said_ = exact && w.to ? daysFrom(w.day!, w.to) + 1 : Math.round(number(a, 'days') ?? (exact ? 1 : 3)), n = Math.max(1, Math.min(MOST, said_)); if (said_ > MOST) notes.push(`That’s the first ${MOST} days: the rest can be added to the trip itself.`);
    const own = was && c.change ? new Set(c.change.steps.flatMap((s) => s.item?.id ?? [])) : new Set<string>(), who = names.map((x) => ({ said: x, p: best(x, people, (p: Listed) => p.name)[0] })), span = exact ? { from: w.day!, to: addDays(w.day!, n - 1) } : w.day && !month ? { from: w.day, to: addDays(w.day, n - 1 + 3) } : spanOf(words, k); if (span.from < k.today) return cannot('Those days have gone.'); if (daysFrom(span.from, span.to) + 1 < n) span.to = addDays(span.from, n - 1);
    const seen = (await r.days(span.from, span.to)).map((d) => ({ ...d, moments: d.moments.filter((m) => !m.item || !own.has(m.item)) })), ids = new Set(who.flatMap((x) => x.p ? [x.p.id, ...(x.p.account ? [x.p.account] : [])] : [])), owner = new Map(who.flatMap((x) => x.p?.account ? [[x.p.account, x.p.name] as const] : [])), by = new Map(items.map((i) => [i.id, i])), all = runs(seen, n, { ids, owner }, by, k.today), one = all[0]; if (!one) return cannot(`There aren’t ${n} days there to choose from.`); const { from, to } = one, when = daysName(from, to, k.today), next = all.find((x) => x !== one && !x.hits.length && (x.from > to || x.to < from));
    const strangers = who.filter((x) => !x.p).map((x) => x.said), hidden = who.map((x) => x.p ? firstName(x.p.name) : x.said); if (strangers.length) notes.push(`${listOf(strangers)} ${strangers.length === 1 ? 'isn’t' : 'aren’t'} in People, so InFlite can’t ask them.`); if (hidden.length) notes.push(`InFlite only sees what ${listOf(hidden)} ${hidden.length === 1 ? 'shares' : 'share'} with you, so ask if those days suit.`);
    /* how far, and where */
    const fit = lately(items, k.today, k.zone), about = [c.asked, ...c.before.map((b) => b.asked)].join(' '), wants = text(a, 'riding') === 'ride' || text(a, 'riding') !== 'none' && (/\b(?:rid(?:e|es|ing)|bikes?|cycl\w+|tour|round|gravel|pedal\w*)\b/i.test(about) && fit.rides > 0 || /\b(?:rid(?:e|es|ing)|bikes?|cycl\w+)\b/i.test(about)), surface = (BY as readonly string[]).includes(text(a, 'surface')) ? text(a, 'surface') as By : 'road';
    // (nobody's sent out for days on a bike while they're ill, or with something that hurts on one. A trip that's weeks off is another matter: it's only said)
    const its = wants ? await ask(c, 'fitness.get', {}).then((f) => f.home === 'here' ? f as { pace?: Pace; today?: { off?: Stretch | null } } : null, () => null) : null, off = its?.today?.off, bad = !!off && (off.kind === 'ill' || off.kind === 'hurt' && (!off.sports?.length || off.sports.includes('ride'))) && !(off.to && off.to < from), rides = wants && !(bad && from <= addDays(off!.asks && off!.asks > k.today ? off!.asks : k.today, 14)), what = off?.kind === 'ill' ? 'you’re ill' : `${off?.name ? `your ${off.name.toLowerCase()}` : 'something'} hurts`;
    if (bad) notes.push(rides ? `You’ve said ${what}, so only ride if you’re better by then.` : `You’ve said ${what}, so there are no rides in it. Ask for them once you’re better.`);
    const km = number(a, 'km_each_day'), far = !rides ? [] : km ? SHARES[n]!.map((s) => Math.round(Math.max(5, Math.min(250, km) * (s === Math.min(...SHARES[n]!) && n > 2 ? .5 : 1))) * 1000) : lengths(n, fit), easy = easyDay(n), pace: Pace | null = its?.pace ?? null, found = rides && at ? await ways(c, at, far, surface) : { all: [], none: false }, taken = new Set<string>();
    const days = found.all.flatMap((way, i): Day[] => { if (!way || !at) return []; const day = addDays(from, i), minutes = ridden(way.distance, way.climb, surface, pace), sun = sunOf(null, k.zone, day), down = sun[1], up = sun[0], first = i === 0 && n > 2 ? '13:00' : '10:00', latest = down - minutes * MIN - HOUR / 2, start = Math.max(up + HOUR / 2, Math.min(Date.parse(instantOn(k.zone, day, first)), latest)); return [{ day, way, easy: i === easy, minutes, starts: new Date(Math.floor(start / (10 * MIN)) * 10 * MIN).toISOString(), name: nameOf(decode(way.line), [at.lat, at.lon], taken, i === easy) }]; });
    if (!rides && !at) notes.push(`${place} wasn’t found on the map, so check its name.`); if (rides && !days.length) notes.push(at ? 'InFlite only has roads for the UK, so the rides aren’t planned.' : `${place} wasn’t found on the map, so the rides aren’t planned.`); else if (rides && days.length < n) notes.push(`A way couldn’t be found for ${listOf(Array.from({ length: n }, (_, i) => addDays(from, i)).filter((d) => !days.some((x) => x.day === d)).map(weekdayName))}.`);
    const longest = Math.max(0, ...days.map((d) => d.way.distance)), total = days.reduce((x, d) => x + d.way.distance, 0); if (days.length && fit.rides && longest > fit.longest * 1.1) notes.push(`${distance(longest)} is further than you’ve ridden in a day lately, which is ${distance(fit.longest)}.`); if (days.length && !fit.rides) notes.push('There are no rides here to go by, so these are easy lengths.');
    /* the things it'd keep: what's in it comes before the trip, which names them all */
    const nights = n - 1, tripId = (c.change?.steps.find((s) => s.id === id('trip'))?.item?.id) ?? newId('trip'), title = `${place}, ${when}`, step = (part: string, item: NewItem): Step => ({ id: id(part), do: 'create', item, ...said(item, k) }), trip = { id: tripId, type: 'trip', title: place, allDay: from, ...(to > from ? { allDayUntil: to } : {}), data: { place: at?.label ?? place, parts: [] } } as NewItem & { id: string };
    const routes = days.map((d, i) => { const r_ = routeOf({ title: `${place}: ${d.name.charAt(0).toLowerCase()}${d.name.slice(1)}`, line: decode(d.way.line), ...(d.way.heights.length > 1 ? { even: d.way.heights } : {}), distance: d.way.distance, climb: d.way.climb, by: surface, ground: d.way.ground, busy: d.way.busy, ...(d.way.turns ? { turns: d.way.turns } : {}), made: 'planned' }); return { id: id(`way${i}`), do: 'create' as const, when: 'Route', say: `${r_.title}, ${distance(d.way.distance)}.`, item: { ...r_, id: newId('document') } as unknown as NewItem }; });
    const outings = days.map((d, i) => step(`ride${i}`, { id: newId('activity'), type: 'activity', title: d.name, starts: d.starts, ends: new Date(Date.parse(d.starts) + d.minutes * MIN).toISOString(), links: [routes[i]!.item!.id!], data: { sport: 'ride', planned: true, done: false, minutes: d.minutes, distance: d.way.distance, climb: d.way.climb, route: routes[i]!.item!.id! } } as NewItem));
    const pack = await packing(c, trip, place, days.length > 0, when); notes.push(...pack.notes); const list = step('pack', { id: newId('document'), type: 'document', title: `Packing for ${place}`, data: { kind: 'list', checks: checksOf(pack.lines.join('\n'), () => `k${key()}`) } } as NewItem), stay = nights ? [step('stay', { id: newId('task'), type: 'task', title: `Find somewhere to stay in ${place}, ${when}, ${count(nights, 'night')}`, data: {} } as NewItem)] : [], trains = c.change?.steps.find((s) => s.id === id('trains'));
    const inside = [...routes, ...outings, list, ...stay, ...(trains ? [step('trains', { id: newId('task'), type: 'task', title: trainsTo(place, from, to, k.today), data: {} } as NewItem)] : [])], whole = step('trip', { ...trip, links: inside.map((s) => s.item!.id!), data: { ...trip.data, packing: list.item!.id! } } as NewItem), steps = [...inside, whole]; notes.push(`There are no train times here${nights ? ', and nowhere to stay is booked' : ''}: ${nights ? 'both have' : 'those have'} to be looked up.`);
    /* and how it looks */
    const picture: MindPicture | undefined = days.length && at ? { p: 'ways', lines: days.map((d, i) => ({ line: drawn(d.way.line), ink: i % 7 + 1 })), at: [at.lat, at.lon], says: `${count(days.length, 'way')} from ${place}: ${days.map((d, i) => `day ${i + 1}, ${d.name.charAt(0).toLowerCase()}${d.name.slice(1)}, ${distance(d.way.distance)}`).join('; ')}.` } : undefined;
    const over: Block[] = days.length ? [{ id: `trip~${base}-days`, b: 'keys', items: days.map((d, i) => ({ ink: i % 7 + 1, day: short(d.day), name: d.name, end: distance(d.way.distance) })) }] : [], waits = wordsIn(c.change ?? {}), known = who.flatMap((x) => x.p ? [{ name: firstName(x.p.name), full: x.p.name }] : []), asks = a.ask_them === true && known.length > 0 && !waits.length;
    const { ask_them: _, ...args } = a, frame: Frame = { is: 'frame', ...(picture ? { picture } : {}), ...(over.length ? { over } : {}), under: [chips(base, pack.lines.length, known, asks || waits.length > 0, !trains)], bare: true, keep: 'Keep the trip', go: `/trip/${tripId}`, of: { is: 'trip', base, args: { ...args, riding: wants ? 'ride' : 'none', days: n, ...(exact ? {} : { when: `${from} to ${to}` }), ...(exact ? { when: `${from}${to > from ? ` to ${to}` : ''}` } : {}) }, pack: id('pack') } };
    if (!exact && !days.length && !words) notes.unshift(`${cap(when)} is the first time that’s free.`);
    const others = was && c.change ? c.change.steps.filter((s) => !s.id.startsWith(`${base}-`)) : c.change?.steps ?? []; if (others.length + steps.length > 20) return cannot('That’s more than can be kept at once.', 'Ask for fewer days.');
    const put = was && c.change ? await remade({ ...c.change, notes: [], go: frame.go! }, { steps: [...others, ...steps], day: from, notes }, c, { parts: [frame] }) : c.change ? await remade(c.change, { steps: [...others, ...steps], day: from, go: frame.go! }, c, { parts: [frame], notes }) : await changeOf({ steps, notes, day: from, parts: [frame], over, under: frame.under!, bare: true, keep: frame.keep!, go: frame.go!, ...(picture ? { picture } : {}) }, c); let out = foundOf(put);
    const lines = [`${title}: ${count(n, 'day')}${nights ? `, ${count(nights, 'night')}` : ''}`, one.hits.length ? `On those days already: ${one.hits.slice(0, 5).join(', ')}` : one.usual.length ? `Only what comes round each time is on then: ${listOf([...new Set(one.usual)].slice(0, 3))}` : 'Nothing else is on in their diary on those days', ...(next && !exact ? [`Also free: ${daysName(next.from, next.to, k.today)}`] : []), ...days.map((d) => `${dated(d.day, k.today)}: ${d.name}, ${distance(d.way.distance)}, ${height(d.way.climb)} up, about ${lengthName(d.minutes)}, from ${cap(new Intl.DateTimeFormat('en-GB', { timeZone: k.zone, hour: '2-digit', minute: '2-digit' }).format(new Date(d.starts)))}${d.easy ? ', the easy day' : ''}`), ...(days.length ? [`${distance(total)} in all, ${height(days.reduce((x, d) => x + d.way.climb, 0))} up`] : []), ...(days.length && fit.rides ? [`Their longest ride lately is ${distance(fit.longest)}, and their biggest week ${distance(fit.week)}`] : []), `A packing list, ${count(pack.lines.length, 'thing')}: ${pack.lines.join(', ')}`, ...(stay.length ? [`A to-do to find somewhere to stay. No place to stay is known, so name none.`] : [])], tell = (x: Found): Found => ({ ...x, text: `This is ready and waits for their yes. Nothing’s been changed${wordsIn(x.change ?? {}).length ? ' or sent' : ''} yet.\n${lines.join('\n')}\nWorth knowing: ${(x.change?.notes ?? []).map(called).join(' ')}`.slice(0, 1200), facts: [...lines, ...(x.change?.notes ?? []).map(called), ...wordsIn(x.change ?? {}).map((y) => `A message to ${listOf(y.to.map((p) => p.name))}: ${y.text}`)] }); out = tell(out);
    if (asks && out.change) { const x = await invited({ ...c, change: out.change }, { names: known.map((x) => x.full), what: place, item: { ...trip, title } as unknown as Item }); if (x.change) return tell({ ...out, change: x.change }); return { ...out, text: `${out.text.slice(0, 1000)}\n${x.no ?? ''}` }; } return out;
  },
};
const trainsTo = (place: string, from: string, to: string, today: string) => `Look up trains to ${place}, ${dayShort(from, today)}${to > from ? `, and back ${dayShort(to, today)}` : ''}`;

export const pack_for: Look = {
  name: 'pack_for', about: 'Write a packing list for a trip that’s already in their diary, from how long it is, how they’re getting there, the time of year and the forecast.', takes: [{ name: 'place', is: 'text', about: 'where the trip is', may: true }, { name: 'riding', is: 'yes', about: 'they’re taking a bike', may: true }], busy: (a) => `Packing for ${called(text(a, 'place')) || 'the trip'}`,
  async run(a, c) {
    const r = c.change ? after(c.r, c.change.steps) : c.r, k = r.clock, got = await plan(c, [{ do: 'pack', ...(text(a, 'place') ? { q: text(a, 'place') } : {}) }], r); if ('no' in got) return got.no; const s = got.steps[0]!, i = s.item!, trip = (await r.things()).find((x) => x.type === 'trip' && i.links?.includes(x.id)); if (i.type !== 'document' || trip?.type !== 'trip' || !trip.allDay) return made(c, got.steps, { notes: got.notes });
    const { lines } = await packing(c, { type: 'trip', id: trip.id, title: trip.title, allDay: trip.allDay, ...(trip.allDayUntil ? { allDayUntil: trip.allDayUntil } : {}), data: { ...trip.data } } as NewItem & { id: string }, trip.data.place ?? trip.title, a.riding === true, daysName(trip.allDay, trip.allDayUntil ?? trip.allDay, k.today)), first = (i.data.checks ?? []).map((x) => x.text); return made(c, [{ ...s, item: { ...i, data: { ...i.data, checks: checksOf(together(first, lines).join('\n'), () => `k${key()}`) } } }], { notes: got.notes });
  },
};
export const TRIPS: readonly Look[] = [plan_trip, pack_for];

/* ---- what's said next, about a trip that's waiting ---- */
/** "Trains", "14 to pack": what its own buttons say, and what somebody might instead. Null when it's about something else. */
export async function tripNext(x: Change, s: string, c: Ctx): Promise<Found | null> {
  const of = tripOf(x), f = frameOf(x); if (!of || !f) return null; const base = of.base, k = c.r.clock, trip = x.steps.find((y) => y.id === `${base}-trip`), list = x.steps.find((y) => y.id === of.pack), place = trip?.item?.title ?? '', from = trip?.item?.allDay ?? k.today, to = trip?.item?.allDayUntil ?? from, id = `trip~${base}-list`;
  const reframe = async (frame: Frame, steps: Step[], more: string[] = []): Promise<Found> => { const m = await remade(x, { steps }, { ...c, change: x }, { parts: [frame], notes: more }); return foundOf(m); }, less = (block: Block) => ({ ...block, ...(block.b === 'chips' ? { items: block.items.filter((i) => i.id !== 'say:Trains') } : {}) }) as Block;
  if (/^(?:(?:show|see|open|what(?:'s| is| are)?|list)\b.{0,20})?\b(?:\d+ )?(?:things )?(?:to )?(?:pack|packing)(?: list)?\??$/i.test(s) && list?.item?.type === 'document') { const lines = (list.item.data.checks ?? []).map((y) => y.text), shown = f.over?.some((b) => b.id === id), found = await reframe({ ...f, over: [...(f.over ?? []).filter((b) => b.id !== id), ...(shown ? [] : [{ id, b: 'list' as const, title: `Packing for ${place}`, items: lines, ticks: true as const }])] }, x.steps); return { ...found, text: `The packing list is on the page now.\n${lines.join(', ')}`, facts: [...found.facts, `${count(lines.length, 'thing')} to pack: ${lines.join(', ')}`] }; }
  if (/^(?:(?:look up|find|add|book|sort)\s+)?(?:the |some )?trains?(?: times| tickets)?(?: to \w+)?$/i.test(s) && trip) { const say = 'There are no train times here, so they have to be looked up.'; if (x.steps.some((y) => y.id === `${base}-trains`)) return { ...foundOf(await remade(x, {}, { ...c, change: x })), text: `${say} There’s a to-do for it in the trip.` }; const item = { id: newId('task'), type: 'task', title: trainsTo(place, from, to, k.today), data: {} } as NewItem, at = x.steps.indexOf(trip), it = trip.item!, steps = [...x.steps.slice(0, at), { id: `${base}-trains`, do: 'create' as const, item, ...said(item, k) }, { ...trip, item: { ...it, links: [...it.links ?? [], item.id!] } as NewItem }, ...x.steps.slice(at + 1)]; if (steps.length > 20) return cannot('The trip’s full as it is, so add that once it’s kept.'); const found = await reframe({ ...f, ...(f.under ? { under: f.under.map(less) } : {}) }, steps); return { ...found, text: `${say} A to-do for it is in the trip now: ${item.title}.`, facts: [...found.facts, say, item.title!] }; }
  return null;
}
/** The names of its days, so many days on. */
export function daysOn(x: Change, n: number, zone: string): Frame | undefined { const f = frameOf(x); if (!f?.over) return f; const days = x.steps.filter(ride); return { ...f, over: f.over.map((b) => b.b === 'keys' ? { ...b, items: b.items.map((i, at) => { const d = days[at]?.item?.starts; return d ? { ...i, day: short(addDays(dayAt(zone, d), n)) } : i; }) } : b) }; }
