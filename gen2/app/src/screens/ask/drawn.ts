// What's drawn on an approval card in place of a step's sentence. A yes never covers something the card didn't show: each picture says which
// parts of a step it shows, and with any other part there, known or not, the whole sentence stays under it. What can't be drawn has only its words. Pure.
import type { Item, ItemData, NewItem, Training, Workout } from '@inflite/contract';
import type { Figure } from '@inflite/ui';
import { dataOf, patched, type Patch } from '@inflite/client/apply.ts';
import { decode, lengthOf, type Line } from '@inflite/fit/route/line.ts';
import { addDays, cap, count, dayAt, daysFrom, distance, height, lengthName, listOf, monthName, timeAt, weekdayName } from '../../parts/words.ts';
import { goalSaid } from '../../parts/fit/goals.ts';
import { said } from './planner.ts';
import type { Step } from './records.ts';
import type { Clock } from './when.ts';

export interface Tile { weekday: string; date: string; month: string; label: string }
export interface Spot { tile: Tile; time: string }
/** One value as it was and would be. With no `was`, only what it would be. */
export interface Turn { name?: string; was?: string; to: string; label: string }
export type Picture = { is: 'way'; line: Line; title: string } | { is: 'shape'; workout: Pick<Workout, 'name' | 'sport' | 'steps'>; ftp: number | null } | { is: 'change'; rows: Turn[]; week?: { was?: number[]; to: number[]; label: string } } | { is: 'moved'; from: Spot; to: Spot; label: string } | { is: 'went'; as: 'completed' | 'reduced' | 'skipped'; said: string; effort: number | null };
export interface Drawing { tile?: Tile; title: string; detail?: string; picture?: Picture; figures?: Figure[]; /** what no picture shows, in words that are always on the card */ says?: string[] }
export interface Drew { of: Drawing; /** the picture shows every part there is */ whole: boolean; /** what stays in words under it: its sentence when it isn't whole, or why it's then */ say?: string; /** the sentence, folded away */ words?: string }
/** What it's read beside: the clock, the day the plan's for, what a thing's called (in this plan or on this device), and a thing as it is now if it's here. */
export interface Known { clock: Clock; on?: string; called: (id: string) => string | undefined; /** its time went while it waited, which is said under it */ gone?: boolean; now: (id: string) => Item | null | undefined }
/** `rest`: parts that are there and that the picture says nothing of. */
interface Made extends Drawing { rest: string[] }

/* ---- what's shown, and what isn't ---- */
type Bag = Record<string, unknown>;
const none = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
/** The parts of something that are set and aren't among these. (`off`: ones where no is the same as nothing. No is an answer to a part nobody here knows.) */
const besides = (o: unknown, shown: readonly string[], off: readonly string[] = []): string[] => Object.entries((o ?? {}) as Bag).flatMap(([k, v]) => none(v) || shown.includes(k) || (v === false && off.includes(k)) ? [] : [k]);
const inside = (all: unknown, shown: readonly string[]) => ((all ?? []) as unknown[]).flatMap((x) => besides(x, shown));
/** What every step has. `said`, the app's own words, is under the card for all of them. */
const STEP = ['id', 'do', 'when', 'say', 'said'] as const;
const ENVELOPE = ['id', 'type', 'title', 'starts', 'ends', 'allDay', 'allDayUntil', 'data'] as const, OFF = ['sealed'];
const SHOWN = {
  // (where it goes and its turns are the line on the map. What it's on and what it goes through are written)
  route: ['kind', 'line', 'distance', 'climb', 'heights', 'by', 'made', 'through', 'ground', 'busy', 'turns', 'stops'], through: ['lat', 'lon', 'label', 'at'], stops: ['lat', 'lon', 'label', 'at', 'kind'],
  outing: ['sport', 'planned', 'minutes', 'distance', 'climb', 'route'], event: ['zone', 'location'], task: ['due', 'alert'], trip: ['place'],
  // (how long and how hard its steps are is its shape. What an app wrote in it is on the card; InFlite's own words for one of its own are under Details)
  session: ['what', 'day', 'starts', 'workout'], sessionArgs: ['over', 'minutes', 'load', 'intensity', 'hard', 'ftp', 'starts', 'ours'], over: ['id', 'version', 'name'], workout: ['id', 'sport', 'kind', 'name', 'about', 'steps'], step: ['kind', 'secs', 'metres', 'from', 'to', 'cad', 'name', 'note'], repeat: ['repeat', 'steps'],
  number: ['what', 'name', 'value', 'day'], settings: ['what', 'days', 'aim', 'level'], was: ['was'], goal: ['what', 'kind', 'sport', 'value', 'per', 'by'], race: ['what', 'name', 'kind', 'day', 'matters', 'starts', 'time'], raceArgs: ['was', 'revision'], letGo: ['what', 'of'],
  went: ['what', 'completion', 'reason', 'effort'], wentArgs: ['revision', 'name', 'day'],
} as const;
const envelope = (i: NewItem, linked: (id: string) => boolean = () => false) => [...besides(i, [...ENVELOPE, 'space', 'links'], OFF), ...((i.space ?? 'me') === 'me' ? [] : ['space']), ...((i.links ?? []).every(linked) ? [] : ['links'])];

/** What can't be seen, as InFlite takes it out of its own sentences (services/core/src/told.ts): breaks between lines, then letters with no shape. */
const UNSEEN = /((?<=\p{Extended_Pictographic}[\ufe0f\u{1f3fb}-\u{1f3ff}]?)\u200d(?=\p{Extended_Pictographic})|(?<=\p{Emoji})\ufe0f)|([\p{Cc}\p{Zl}\p{Zp}]+)|[\p{Cf}\p{Co}\p{Default_Ignorable_Code_Point}\u2800]+/gu;
/** Somebody else's words on one line, the way round they read; and whether anything was hidden in them. */
function words(rest: string[], s: string): string { const out = s.replace(UNSEEN, (_, join?: string, line?: string) => join ?? (line ? ' ' : '')); if (s.replace(UNSEEN, (_, join?: string) => join ?? '') !== s) rest.push('hidden'); return out.replace(/\s+/g, ' ').trim(); }
const quoted = (rest: string[], s: string) => `“${words(rest, s).replaceAll('“', '‘').replace(/[”"]/g, '’')}”`;

/* ---- days, times and figures ---- */
const plainDay = (day: string) => `${Number(day.slice(8))} ${monthName(day)}`, year = (day: string) => day.slice(0, 4);
/** Whether a day needs no year: within less than a year of days about now, no two of which are called the same. */
const near = (day: string, today: string) => { const n = daysFrom(today, day); return n >= -30 && n <= 330; };
const dated = (day: string, today: string) => `${plainDay(day)}${near(day, today) ? '' : ` ${year(day)}`}`;
const tileOf = (day: string, today: string): Tile => ({ weekday: weekdayName(day).slice(0, 3), date: String(Number(day.slice(8))), month: monthName(day).slice(0, 3), label: `${weekdayName(day)} ${dated(day, today)}` });
/** The year, where the day by itself could be taken for another. */
const yearOf = (day: string, today: string) => near(day, today) ? undefined : year(day);
/** "29 to 31 December". With a year for either, there's one for both. */
function span(a: string, b: string, today: string): string {
  const need = !near(a, today) || !near(b, today), from = a.slice(0, 7) === b.slice(0, 7) ? String(Number(a.slice(8))) : plainDay(a); return `${from}${need && year(a) !== year(b) ? ` ${year(a)}` : ''} to ${plainDay(b)}${need ? ` ${year(b)}` : ''}`;
}
type Timed = Pick<Item, 'starts' | 'ends' | 'allDay' | 'allDayUntil'>;
/** When something is, beside its tile: "10:00 to 11:12". `over`: that's gone by already. Null with no day. */
function timesOf(x: Timed, c: Clock): { day: string; said: string; rest: string[]; over: boolean } | null {
  if (x.starts) {
    if (x.allDay) return null; const day = dayAt(c.zone, x.starts), from = timeAt(c.zone, x.starts), rest = x.allDayUntil ? ['allDayUntil'] : [], long = x.ends ? Date.parse(x.ends) - Date.parse(x.starts) : 0; if (x.ends && !(long > 0)) rest.push('ends');
    const last = long > 0 ? dayAt(c.zone, x.ends!) : day, need = !near(day, c.today) || !near(last, c.today); return { day, rest, over: last < c.today, said: listed(long > 0 ? `${from} to ${timeAt(c.zone, x.ends!)}${last === day ? '' : last === addDays(day, 1) ? ' the next day' : ` on ${plainDay(last)}${need ? ` ${year(last)}` : ''}`}` : from, need && year(day))! };
  }
  if (!x.allDay) return null; const until = x.allDayUntil, more = !!until && until > x.allDay; return { day: x.allDay, over: (more ? until : x.allDay) < c.today, rest: [...(x.ends ? ['ends'] : []), ...(until && until < x.allDay ? ['allDayUntil'] : [])], said: more ? span(x.allDay, until, c.today) : listed('All day', yearOf(x.allDay, c.today))! };
}
const PAST = 'in the past';
/** "22 km" with its unit apart. */
const figure = (name: string, said: string): Figure => { const at = said.lastIndexOf(' '); return { value: said.slice(0, at), unit: said.slice(at + 1), name }; };
const far = (d: { distance?: number; climb?: number }) => [...(d.distance === undefined ? [] : [figure('Distance', distance(d.distance))]), ...(d.climb === undefined ? [] : [figure('Climbing', height(d.climb))])];
const SPORT: Record<ItemData['activity']['sport'], string> = { ride: 'Ride', run: 'Run', swim: 'Swim', walk: 'Walk', row: 'Row', strength: 'Strength session', other: 'Training session' };
const listed = (...all: (string | undefined | false)[]) => all.filter(Boolean).join(', ') || undefined;
/** (A route's read once, however often its card's drawn) */
const lines = new WeakMap<object, Line>(), lineOf = (d: { line?: string }): Line => { let l = lines.get(d); if (!l) lines.set(d, l = decode(d.line ?? '')); return l; };
const BY = { road: 'road', quiet: 'quiet', gravel: 'gravel', mtb: 'mountain bike' }, STOP = { cafe: 'a café', pub: 'a pub', shop: 'a shop', water: 'water', toilet: 'a toilet', bike: 'a bike shop', station: 'a station', other: 'one other place' };
/** What a route's on, where that's worth knowing before saying yes: how far of it is gravel, rough or a main road. */
function under(d: ItemData['document'], long: number): Figure[] {
  const on = (kind: string) => (d.ground ?? []).reduce((n, [from, is], i, all) => is === kind ? n + Math.max(0, Math.min(long, all[i + 1]?.[0] ?? long) - from) : n, 0), roads = (d.busy ?? []).reduce((n, [a, b]) => n + Math.max(0, b - a), 0);
  return ([['Gravel', on('gravel')], ['Rough', on('rough')], ['Main roads', roads]] as const).flatMap(([name, m]) => m < 100 ? [] : [figure(name, distance(m))]);
}
/** What's wrong with the figures it came with, going by its own line and heights: it's these that would be kept. */
function wrong(d: ItemData['document'], long: number): string[] {
  let low = Infinity, up = 0; for (const h of d.heights ?? []) { low = Math.min(low, h); up = Math.max(up, h - low); }
  return [d.distance !== undefined && Math.abs(d.distance - long) > Math.max(500, long * .1) && `Its line is ${distance(long)} long, not ${distance(d.distance)}.`, d.climb !== undefined && up - d.climb > Math.max(50, up * .3) && `It climbs at least ${height(up)}, not ${height(d.climb)}.`].filter((x): x is string => !!x);
}

/* ---- something new ---- */
function newOne(s: Step, k: Known): Made | null {
  const i = s.item, c = k.clock; if (!i || i.sealed || !i.title?.trim()) return null; const rest = besides(s, [...STEP, 'item']), title = words(rest, i.title); if (!title) return null;
  if (i.type === 'document') {
    const d = i.data, line = d.kind === 'route' ? lineOf(d) : []; if (line.length < 2) return null;
    const names = (all: { label?: string }[] = []) => [...new Set(all.flatMap((x) => x.label ? [quoted(rest, x.label)] : []))], by = names(d.through), kinds = [...new Set((d.stops ?? []).flatMap((x) => x.label ? [] : [of(STOP, x.kind) ?? 'somewhere']))], stops = [...names(d.stops), ...kinds], long = lengthOf(line), says = wrong(d, long);
    rest.push(...envelope(i), ...besides(d, SHOWN.route), ...inside(d.through, SHOWN.through), ...inside(d.stops, SHOWN.stops), ...(i.starts || i.ends || i.allDay || i.allDayUntil ? ['starts'] : []));
    return { title, detail: [`New ${d.by ? `${of(BY, d.by) ?? words(rest, String(d.by))} ` : ''}route`, by.length && `From ${by[0]}${by.length > 1 ? ` by ${listOf(by.slice(1))}` : ''}`, stops.length && `Stops at ${listOf(stops)}`].filter(Boolean).join('. '), picture: { is: 'way', line, title }, figures: [...far({ ...d, distance: d.distance ?? long }), ...under(d, long)], ...(says.length ? { says } : {}), rest };
  }
  if (i.type === 'task') {
    const { due, alert } = i.data, day = due && (due.length > 10 ? dayAt(c.zone, due) : due), time = due && due.length > 10 ? timeAt(c.zone, due) : undefined; if (i.starts || i.ends || i.allDay || i.allDayUntil) rest.push('starts'); if (alert && alert !== due) rest.push('alert');
    return { ...(day ? { tile: tileOf(day, c.today) } : {}), title, detail: listed('New to-do', time && (alert === due ? `reminder at ${time}` : time), day && yearOf(day, c.today), !!day && day < c.today && !k.gone && PAST), rest: [...rest, ...envelope(i), ...besides(i.data, SHOWN.task)] };
  }
  if (i.type !== 'event' && i.type !== 'activity' && i.type !== 'trip') return null; const zone = (i.data as { zone?: string }).zone; if (zone && zone !== c.zone) return null;
  const at = timesOf(i, c), past = at?.over && !k.gone && PAST; if (!at) return null; const tile = tileOf(at.day, c.today); rest.push(...at.rest);
  if (i.type === 'event') { const { location } = i.data; if (i.data.poll) return null; return { tile, title, detail: listed('New event', at.said, past, location && `at ${quoted(rest, location)}`), rest: [...rest, ...envelope(i, (id) => { const p = k.now(id); return !!location && p?.type === 'place' && !p.sealed && p.title === location; }), ...besides(i.data, SHOWN.event)] }; }
  if (i.type === 'trip') return { tile, title, detail: listed('New trip', at.said, past, i.data.place && `to ${quoted(rest, i.data.place)}`), rest: [...rest, ...envelope(i), ...besides(i.data, SHOWN.trip)] };
  const d = i.data, way = d.route ? k.called(d.route) : undefined, lasts = i.starts && i.ends ? Math.round((Date.parse(i.ends) - Date.parse(i.starts)) / 6e4) : undefined; if (!d.planned || !Object.hasOwn(SPORT, d.sport)) return null; if (d.route && !way) rest.push('route');
  return { tile, title, detail: listed(`New ${SPORT[d.sport].toLowerCase()}`, at.said, past, way && `on ${quoted(rest, way)}`), figures: [...(d.minutes === undefined || d.minutes === lasts ? [] : [figure('Length', lengthName(d.minutes))]), ...far(d)], rest: [...rest, ...envelope(i, (id) => id === d.route && !!way), ...besides(d, SHOWN.outing, ['indoor', 'done'])] };
}

/* ---- training. The words are core's own (services/core/src/told.ts) ---- */
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const AIM = { balanced: 'All-round', endurance: 'Long days', threshold: 'Steady and strong', topend: 'Short and hard' }, LEVEL = { none: 'Hardly at all', some: 'Once or twice a week', regular: 'Most weeks', lots: 'A lot' }, WENT = { completed: 'Done', reduced: 'Done in part', skipped: 'Skipped' }, WHY = { none: '', fatigue: 'tiredness', traffic: 'traffic', time: 'not enough time', equipment: 'the equipment', other: 'another reason' };
const pace = (of: string) => (v: number) => `${Math.floor(Math.round(v) / 60)}:${String(Math.round(v) % 60).padStart(2, '0')} ${of}`, plain = (v: number) => String(v);
/** `again`: what's been done since is worked out again by it. */
const NUMBER: Record<string, { name: string; say: (v: number) => string; again?: true }> = { ftp: { name: 'FTP', say: (v) => `${v} W`, again: true }, heart: { name: 'threshold heart rate', say: plain, again: true }, max: { name: 'highest heart rate', say: plain }, rest: { name: 'resting heart rate', say: plain }, weight: { name: 'weight', say: (v) => `${v} kg` }, height: { name: 'height', say: (v) => `${v} cm` }, run: { name: 'threshold pace', say: pace('a km'), again: true }, swim: { name: 'swimming pace', say: pace('for 100 m'), again: true } };
const turn = (to: string, was: string | undefined, name?: string): Turn => ({ ...(name ? { name } : {}), ...(was === undefined ? {} : { was }), to, label: was === undefined ? to : `From ${was} to ${to}` }), of = <T extends object>(all: T, key: unknown): T[keyof T] | undefined => typeof key === 'string' && Object.hasOwn(all, key) ? all[key as keyof T] : undefined;
const steps = (all: Workout['steps']): string[] => all.flatMap((s) => 'repeat' in s ? [...besides(s, SHOWN.repeat), ...inside(s.steps, SHOWN.step)] : besides(s, SHOWN.step));
/** What InFlite calls the steps of its own workouts. Any other name is one that somebody gave it. */
const NAMED = /^(?:warm[ -]?up|cool[ -]?down|endurance|easy(?: spin| run| swim)?|recover(?:y)?|rest|steady|tempo|sweet spot|threshold|vo[₂2] ?max|anaerobic|sprint|hard|under|over|climb|roll down|work|free|step \d+)$/i, EASY: Partial<Record<string, string>> = { warmup: ' to warm up', cooldown: ' to cool down', rest: ' easy' };
type Part = Exclude<Workout['steps'][number], { repeat: number }>;
const partsOf = (w: Workout): Part[] => w.steps.flatMap((x) => 'repeat' in x ? x.steps : [x]);
/** Every step there is, in words, with none left out however many there are. */
function spelt(rest: string[], w: Workout, ftp: number | null): string {
  const lasts = (n: number) => n % 60 ? `${n < 60 ? '' : `${Math.floor(n / 60)} min `}${n % 60} s` : lengthName(n / 60), hard = (n: number) => `${Math.round(n * 100)}%${ftp ? ` (${Math.round(n * ftp)} W)` : ''}`;
  const one = (x: Part) => `${x.metres ? distance(x.metres) : lasts(x.secs ?? 60)}${EASY[x.kind] ?? ''}${x.kind === 'free' ? ' as you like' : x.to === undefined || x.to === x.from ? ` at ${hard(x.from)}` : `, ${hard(x.from)} to ${hard(x.to)}`}${x.cad ? `, ${x.cad[0]} to ${x.cad[1]} rpm` : ''}${[x.name && !NAMED.test(x.name.trim()) && x.name, x.note].flatMap((y) => y ? [` ${quoted(rest, y)}`] : []).join('')}`;
  return `${w.steps.map((x) => 'repeat' in x ? `${count(x.repeat, 'time')} (${x.steps.map(one).join(', then ')})` : one(x)).join('; ')}.`;
}
/** What's written in a workout, all of it: what it says of itself, then each different thing its steps say. */
function written(rest: string[], w: Workout): string[] {
  const all = [...new Set(partsOf(w).flatMap((x) => [x.name && !NAMED.test(x.name.trim()) ? x.name : '', x.note ?? '']).filter((x) => x.trim()))].map((x) => quoted(rest, x)); return [...(w.about.trim() ? [`It says ${quoted(rest, w.about)}`] : []), ...(all.length ? [`Its steps say ${listOf(all)}`] : [])];
}
type Aimed = Omit<Extract<Training, { what: 'goal' }>, 'what'>; type Raced = Omit<Extract<Training, { what: 'race' }>, 'what'>;
/** Which one it's about, once what that one was is on the card. */
const known = (rest: string[]) => { const at = rest.indexOf('target'); if (at >= 0) rest.splice(at, 1); };
const RACE = { sportive: 'Sportive', race: 'Road race', tt: 'Time trial', run: 'Running race', tri: 'Triathlon', other: 'Event' }, MATTERS = { main: 'A big one', some: 'On the way', fun: 'For fun' };
function training(s: Step, k: Known): Made | null {
  const t = s.training, a = (s.args ?? {}) as Bag, c = k.clock, rest = besides(s, [...STEP, 'training', 'args', ...(t?.what === 'went' ? ['target'] : [])]); if (!t) return null;
  if (t.what === 'session') {
    const w = t.workout, over = a.over as { name: string } | null | undefined, starts = a.starts as string | null | undefined, minutes = a.minutes, load = a.load; if (typeof w === 'string' || !Object.hasOwn(SPORT, w.sport) || typeof minutes !== 'number' || typeof load !== 'number') return null; if (over === undefined || (t.starts && t.starts !== starts)) rest.push('args');
    const day = starts ? dayAt(c.zone, starts) : t.day, sport = SPORT[w.sport].toLowerCase(), ftp = w.sport === 'ride' && typeof a.ftp === 'number' ? a.ftp : null, lifts = w.sport === 'strength', says = [...(a.ours === true ? [] : written(rest, lifts ? { ...w, steps: [] } : w)), ...(lifts ? [spelt(rest, w, null)] : [])]; rest.push(...besides(t, SHOWN.session), ...besides(a, SHOWN.sessionArgs, ['hard']), ...besides(over, SHOWN.over), ...besides(w, SHOWN.workout), ...steps(w.steps)); words(rest, w.kind); spelt(rest, w, null);
    return { tile: tileOf(day, c.today), title: words(rest, w.name), detail: [listed(`New ${a.hard ? 'hard ' : ''}${sport}`, starts ? timeAt(c.zone, starts) : undefined, yearOf(day, c.today)), over ? `In place of ${quoted(rest, over.name)}` : ''].filter(Boolean).join('. '), picture: { is: 'shape', workout: w, ftp }, figures: [figure('Length', lengthName(minutes)), { value: String(load), name: 'Load' }], ...(says.length ? { says } : {}), rest };
  }
  if (t.what === 'number') {
    const n = of(NUMBER, t.name), was = a.was as number | null | undefined; if (!n) return null; if (was === undefined) rest.push('was'); const from = t.day === c.today ? 'today' : dated(t.day, c.today);
    return { title: `${was === null ? 'Set' : 'Change'} your ${n.name}`, detail: `From ${from}${!n.again || t.day > c.today ? '' : t.day === c.today ? '. Anything you’ve done today is worked out again' : '. What you’ve done since is worked out again'}`, picture: { is: 'change', rows: [turn(n.say(t.value), typeof was === 'number' ? n.say(was) : undefined)] }, rest: [...rest, ...besides(t, SHOWN.number), ...besides(a, SHOWN.was)] };
  }
  if (t.what === 'went') {
    const as = of(WENT, t.completion), why = of(WHY, t.reason); if (!as || why === undefined || typeof a.name !== 'string' || typeof a.day !== 'string') return null; if (t.completion === 'skipped' && t.effort) rest.push('effort'); const effort = t.completion === 'skipped' || !t.effort ? null : t.effort;
    return { tile: tileOf(a.day, c.today), title: words(rest, a.name), detail: listed('How it went', yearOf(a.day, c.today)), picture: { is: 'went', as: t.completion, said: `${as}${why && `, because of ${why}`}${t.completion !== 'skipped' && !effort ? ', without saying how hard it was' : ''}`, effort }, rest: [...rest, ...besides(t, SHOWN.went), ...besides(a, SHOWN.wentArgs)] };
  }
  if (t.what === 'goal' || t.what === 'let-go' && t.of === 'goal') {
    const was = a.was as Aimed | null | undefined, to = t.what === 'goal' ? t : null; if (was === undefined || !to && !was) return null; const says = (g: Aimed) => cap(goalSaid(g, c.today)); if (was) known(rest);
    return { title: to ? was ? 'Another goal' : 'A new goal' : 'Let a goal go', ...(to ? { picture: { is: 'change' as const, rows: [turn(says(to), was ? says(was) : undefined)] } } : { detail: says(was!) }), rest: [...rest, ...besides(t, to ? SHOWN.goal : SHOWN.letGo), ...besides(a, SHOWN.was), ...besides(was, SHOWN.goal)] };
  }
  if (t.what === 'race' || t.what === 'let-go') {
    const was = a.was as Raced | null | undefined, to = t.what === 'race' ? t : null, r = to ?? was; if (was === undefined || !r || !Object.hasOwn(RACE, r.kind)) return null; if (was) known(rest); const day = (x: Raced) => x.starts ? dayAt(c.zone, x.starts) : x.day, on = day(r), at = (x: Raced) => `${dated(day(x), c.today)}${x.starts ? `, ${timeAt(c.zone, x.starts)}` : ''}`, long = (n: number | undefined) => n ? lengthName(n / 60) : 'Not said', much = (x: Raced) => x.matters ? MATTERS[x.matters] : 'Not said';
    const rows = to && was ? [to.name !== was.name && turn(words(rest, to.name), words(rest, was.name), 'Name'), at(to) !== at(was) && turn(at(to), at(was), 'When'), to.kind !== was.kind && turn(RACE[to.kind], RACE[was.kind], 'What'), to.matters !== was.matters && turn(much(to), much(was), 'How much it matters'), to.time !== was.time && turn(long(to.time), long(was.time), 'Target time')].filter((x) => !!x) : [];
    if (!to || !was) return { tile: tileOf(on, c.today), title: words(rest, r.name), detail: `${to ? listed(RACE[r.kind], r.starts && timeAt(c.zone, r.starts), yearOf(on, c.today)) : 'Taken out of your races and your diary'}. Your plan is made again`, ...(to ? { figures: [{ value: much(r), name: 'How much it matters' }, ...(r.time ? [figure('Target time', long(r.time))] : [])] } : {}), rest: [...rest, ...besides(t, to ? SHOWN.race : SHOWN.letGo), ...besides(a, SHOWN.raceArgs), ...besides(was, SHOWN.race)] };
    return { tile: tileOf(on, c.today), title: words(rest, was.name), detail: 'Your plan is made again', picture: { is: 'change', rows }, rest: [...rest, ...besides(t, SHOWN.race), ...besides(a, SHOWN.raceArgs), ...besides(was, SHOWN.race)] };
  }
  if (t.what !== 'settings') return null; const was = (a.was ?? {}) as { days?: number[]; aim?: string; level?: string }, had = was.days?.length === 7 ? was.days : undefined, time = (m: number) => m ? lengthName(m) : 'none';
  const days = t.days?.length === 7 ? DAYS.flatMap((name, i) => had?.[i] === t.days![i] ? [] : [{ name, was: had && time(had[i]!), to: time(t.days![i]!) }]) : [], rows: Turn[] = []; if (t.days && !had) rest.push('was'); if (t.days && t.days.length !== 7) rest.push('days');
  for (const [name, all, to, from] of [['What it leans towards', AIM, t.aim, was.aim], ['How much you train now', LEVEL, t.level, was.level]] as const) { if (to === undefined) continue; const next = of(all as Record<string, string>, to), then = of(all as Record<string, string>, from); if (!next) { rest.push(name); continue; } if (!then) rest.push('was'); rows.push(turn(next, then, name)); }
  if (!days.length && !rows.length) return null; const told = days.map((d) => `${d.name} ${d.was === undefined ? d.to : `from ${d.was} to ${d.to}`}`);
  return { title: 'Your training', detail: 'Your plan is made again', picture: { is: 'change', rows, ...(days.length ? { week: { ...(had ? { was: had } : {}), to: t.days!, label: `Time to train: ${listOf(told)}` } } : {}) }, ...(days.length ? { figures: days.map((d) => ({ value: cap(d.to), ...(d.was === undefined ? {} : { unit: `was ${d.was}` }), name: d.name })) } : {}), rest: [...rest, ...besides(t, SHOWN.settings), ...besides(a, SHOWN.was)] };
}

/* ---- another time for something ---- */
/** Only for one that's here as it was when this was put forward, since what it was is half of the picture. */
function moved(s: Step, k: Known): Made | null {
  const i = s.target ? k.now(s.target) : null, c = k.clock, a = s.args ?? {}; if (!i || i.sealed || i.deleted || !i.title.trim()) return null; const d = dataOf(i), rest = besides(s, [...STEP, 'target', s.do === 'change' ? 'patch' : 'args']);
  const { version = a.version, ...p } = (s.do === 'change' ? s.patch ?? {} : { version: a.version, starts: a.starts }) as Bag; if (!Object.keys(p).length || (version !== undefined && version !== i.version) || d.repeat || (d.zone && d.zone !== c.zone)) return null; if (s.do !== 'change') rest.push(...besides(a, ['starts', 'version']));
  // (a to-do's day is its `due`, and nothing else about it may be in the change)
  const task = i.type === 'task'; if (!task && !['event', 'activity', 'trip'].includes(i.type) || Object.keys(p).some((key) => task ? key !== 'data' : !['starts', 'ends', 'allDay', 'allDayUntil'].includes(key)) || (task && Object.keys(p.data as Bag).join() !== 'due')) return null;
  const as = (x: Item): Timed => { const due = task ? (dataOf(x).due as string | undefined) : undefined; return !task ? x : !due ? {} : due.length > 10 ? { starts: due } : { allDay: due }; }, from = timesOf(as(i), c), to = timesOf(as(patched(i, p as Patch)), c); if (!from || !to || (from.day === to.day && from.said === to.said)) return null;
  const title = words(rest, i.title), tile = tileOf(to.day, c.today), old = tileOf(from.day, c.today); if (i.space !== 'me') rest.push('space'); rest.push(...from.rest, ...to.rest);
  // (a reminder's at a time of its own, so it doesn't go with the day)
  const alert = task && typeof d.alert === 'string' ? dayAt(c.zone, d.alert) : undefined, /** what a yes to it does besides */ says = [...(alert ? [`Its reminder stays at ${timeAt(c.zone, d.alert as string)} on ${dated(alert, c.today)}`] : []), ...(i.type === 'event' && d.asked ? ['Everyone who was asked to it by email is told'] : [])], more = { rest, ...(says.length ? { says } : {}) }, then = `${to.said}${to.over && !k.gone ? `, ${PAST}` : ''}`;
  return from.day === to.day ? { tile, title, picture: { is: 'change', rows: [turn(then, from.said)] }, ...more } : { title, picture: { is: 'moved', from: { tile: old, time: from.said }, to: { tile, time: then }, label: `From ${old.label}, ${from.said}, to ${tile.label}, ${then}` }, ...more };
}

/* ---- its sentence ---- */
/** How InFlite begins one it wrote from the step itself, which says nothing that isn't in the step. */
const CORE: Partial<Record<Step['do'], RegExp>> = { create: /^Add the [a-z][a-z -]*“/, change: /^Change “/, 'move-session': /^Change “/, training: /^(?:Add “|Add the race “|Change the race “|Remove the race “|Change a goal |Set a goal: |Let a goal go: |Put “|Say “|Change your |Set your |Change what your training plan goes by)/ };
/** What a sentence says that the step doesn't: '' for nothing, and undefined when there's no telling, so all of it is kept. */
function beyond(s: Step, k: Known): string | undefined {
  if (CORE[s.do]?.test(s.say)) return ''; const say = s.say.trim(), i = s.item;
  if (s.do === 'create' && i) {
    if (!say || say === i.title || say === `${i.title}.`) return ''; const own = i.starts ? dayAt(k.clock.zone, i.starts) : i.allDay;
    // (one made for a day it was named after leaves the day out, and it isn't always known here which day that was)
    for (const on of [k.on, undefined, own]) { const base = said(i, k.clock, on).say; if (say === base) return ''; if (say.startsWith(`${base} `)) return say.slice(base.length + 1); }
  }
  if (s.do === 'change' || s.do === 'move-session') { const name = k.now(s.target!)?.title, m = name && say.startsWith(name) ? /^(?: at \d\d:\d\d)?(?:, \d[^,.“”]{1,20})?(?:, moved from [^.“”]{1,60})?\.(?: (\S.*))?$/s.exec(say.slice(name.length)) : null; if (m) return m[1] ?? ''; }
  return undefined;
}
/** What Ask's own sentences leave out, being short. InFlite's name every part. */
function unsaid(s: Step, k: Known): string {
  const i = s.item; if (!i || CORE[s.do]?.test(s.say)) return ''; const who = (i.data as { people?: string[] }).people ?? [], names = who.flatMap((id) => k.called(id) ?? []), others = who.length - names.length, links = i.links?.length ?? 0;
  return [who.length && `With ${listOf([...names, ...(others ? [names.length ? count(others, 'other') : count(others, 'person', 'people')] : [])])}.`, links && `Linked to ${count(links, 'other thing')}.`, (i.space ?? 'me') !== 'me' && 'In a space, where others can see it.'].filter(Boolean).join(' ');
}
/** What's under Details for a session: every step of it, and InFlite's own words for one of its own. (Whatever's hidden in it has been noticed by now) */
const folded = (w: Workout, a: Bag) => [w.sport !== 'strength' && spelt([], w, w.sport === 'ride' && typeof a.ftp === 'number' ? a.ftp : null), a.ours === true && words([], w.about), w.kind && `Its kind is ${quoted([], w.kind)}.`].filter(Boolean).join(' ');
/** A step as it's drawn, or null for one that has only its words. */
export function drawnOf(s: Step, k: Known): Drew | null {
  try {
    const made = s.do === 'create' ? newOne(s, k) : s.do === 'training' ? training(s, k) : s.do === 'change' || s.do === 'move-session' ? moved(s, k) : null; if (!made) return null;
    const { rest, ...drawing } = made, whole = !rest.length, more = beyond(s, k), say = whole && more !== undefined ? cap(more) : [s.say, whole ? '' : unsaid(s, k)].filter(Boolean).join(' '), t = s.training;
    return { of: drawing, whole, ...(say ? { say } : {}), ...(t?.what === 'session' && typeof t.workout !== 'string' && say !== s.say ? { words: folded(t.workout, s.args ?? {}) } : {}) };
  } catch { return null; }
}

/** Whether a plan's title is only InFlite's own few words for its first step (core's shortSaid), which say nothing that its picture doesn't. One that anybody wrote, or that says where a thing goes, isn't. */
export const oursOnly = (title: string) => /^(?:(?:Set|Change) a goal|Let a goal go|(?:Add|Change|Remove) the race “[^“”]*”|(?:Add|Put in|Change) “[^“”]*”|Say how “[^“”]*” went|Change (?:your [a-z ]+|your FTP|what your training goes by))(?: and \d+ other things?)?$/.test(title);
