// What a page that answers a question can be made of, in the iPhone app. The web's own Ask has already answered (screens/ask/talk.ts). This fills a
// menu of parts from the same records, by the same sums; Apple's model on the phone may say which of them are used and in what order, seeing what each
// one is and never what's in it; and where there's no model, or it says something else, the rules here choose. Pure: ./ask.tsx has the page's side.
import type { AnswerOf, ItemOf } from '@inflite/contract';
import { apart, decode } from '@inflite/fit/route/line.ts';
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { LEVELS, glyphFor, hoursOn, reaches, spanOf, spotHref, units, wet, windSays } from '../parts/sky.ts';
import { HOUR, addDays, cap, count, dateName, dayAt, dayShort, daysFrom, degrees, distance, instantOn, lengthName, money, monthName, timeAt, weekday, weekdayName } from '../parts/words.ts';
import { dryFrom, saysOf, spotOf } from '../screens/ask/answers.ts';
import { understand, typed, type Ask, type Helpers, type Intent } from '../screens/ask/read.ts';
import { minutesOf, momentsOf, usedMoment, type Answer, type Forecast, type Records, type Spot, type Used } from '../screens/ask/records.ts';
import type { Own } from '../screens/ask/own.ts';
import { worthLine } from '../screens/money/held.ts';
import { isCash, monthsOf, type Cash } from '../screens/money/sums.ts';
import type { Turn } from '../screens/ask/talk.ts';
import { AREAS, LOCKED, openAct } from './locks.ts';
import type { Act, Paper, Part, Row, Scene, View } from './paper.ts';
import { ofForecast, sceneOf } from './scene.ts';

/** What's read for a page besides what Ask itself reads. Each is null where it can't be had. */
export interface More {
  progress(from: string, to: string): Promise<Pick<AnswerOf<'fitness.progress'>, 'days' | 'weeks'> | null>; /** where something they did went, as an encoded line */ line(id: string): Promise<string | null>;
  months(): Promise<Pick<AnswerOf<'money.get'>, 'months'> | null>; worth(): Promise<Pick<AnswerOf<'money.worth'>, 'points'> | null>;
}
/** One part there could be. `what` is all the model's told of it: what it is, and nothing that's in it. */
export interface Offer { id: string; what: string; part: Part }
/** What a question's about, which is what decides what there could be. */
export type Topic = 'training' | 'out' | 'weather' | 'money' | 'worth' | 'day' | 'people' | 'night' | 'other';
/** The time and place a page is about, for the valley: only ever where there's a forecast for it. */
export interface Seen { forecast: Forecast; day: string; /** minutes after midnight there; none is now, or the middle of a day ahead */ at?: number }

/* ---- what they ask ---- */
const straight = (s: string) => s.replace(/[’‘]/g, '\'').replace(/\s+/g, ' ').trim(), SLEEP = /^(?:(?:help[, ]+)?(?:i |i'm |im )?(?:still )?(?:can'?t|cannot|couldn'?t|could not|not able to|unable to|struggling to) (?:get (?:back )?to |fall (?:back )?a)?sleep(?:ing)?|(?:i'm |im |i am )?(?:still |wide )+awake|(?:how (?:much|long)|when) (?:can|could|should) i (?:still )?(?:go to )?sleep)(?: (?:tonight|again|now|for|still))*[.?!]*$/i;
/** What's asked of this page that Ask has no words for, put in words it has. `night` is a page of its own. Null: it's asked as it is. */
export function heardHere(text: string, c: Records['clock'], hive?: Helpers | null, was?: Intent): { as: string } | { night: true } | null {
  const t = straight(text); if (SLEEP.test(t)) return { night: true }; let m: RegExpExecArray | null;
  const asks = (as: string, about: Ask['about'], day = false) => { const i = understand(as, c, { hive }); return i.kind === 'ask' && i.about === about && (!day || !!i.when.day) ? { as } : null; }, ready = (day: string) => asks(`Am I ready to train ${/^(?:today|tomorrow|this|next|on)\b/i.test(day) ? '' : 'on '}${day}?`, 'ready', true);
  // (a day's ride is the one planned for it, where Ask would look for something by that name)
  if ((m = /^(?:am i|will i be) (?:all )?(?:ready|fit enough|rested enough) for (.+?)'s (?:long |big |hard )?(?:ride|run|session|training|workout|race)[.?!]*$/i.exec(t))) { const day = ready(m[1]!); if (day) return day; }
  const now = understand(text, c, { was, hive }); if (now.kind !== 'find') return null;
  if ((m = /^where(?:'s| has| did| does| is)? (?:all )?(?:of )?my money (?:all )?(?:go|gone|going|went|been going)\b(.*?)[.?!]*$/i.exec(t))) return asks(`What did I spend ${m[1]!.trim() || 'this month'}?`, 'spent');
  if ((m = /^(?:am i|will i be|are we) (?:all )?(?:ready|fit enough|rested enough) for (.+?)[.?!]*$/i.exec(t))) return ready(m[1]!);
  if ((m = /^(?:is there |find (?:me )?)?(?:somewhere|anywhere|where(?:'s| is| will)?(?: it)?(?: going to)?(?: be)?|where (?:can|could|should) i (?:go|ride|go (?:for a ride|riding))(?: (?:where|that|and) (?:it'?s|is|stay|keep))?) (?:be |stays? )?(?:dry|in the dry)\b(?: (?:to|for a) ride)?(.*?)[.?!]*$/i.exec(t))) return asks(`When’s best for a ride ${m[1]!.trim() || 'this week'}?`, 'outing');
  return null;
}
const TOPICS: Record<Ask['about'], Topic> = { ready: 'training', fitter: 'training', fitness: 'training', session: 'training', unwell: 'training', outing: 'out', weather: 'weather', leave: 'day', clocks: 'other', money: 'money', cost: 'money', spent: 'money', afford: 'money', held: 'worth', dividends: 'worth', isa: 'worth', advice: 'worth', trade: 'worth',
  day: 'day', next: 'day', free: 'day', thing: 'day', with: 'people', todo: 'day', should: 'day', forgot: 'day', several: 'day', both: 'people', until: 'day', travel: 'day', person: 'people', birthdays: 'people', mail: 'people', write: 'people', waiting: 'day', why: 'day', expires: 'other', list: 'other', clock: 'other', removed: 'other', once: 'other' };
export const topicOf = (i: Intent | null): Topic => i?.kind === 'ask' ? TOPICS[i.about] ?? 'other' : 'other';
/** What the last of them was taken to mean, each read after the one before it, as Ask reads them. */
export function meantBy(turns: readonly { asked: string; at: number }[], zone: string, hive?: Helpers | null): Intent | null {
  let was: Intent | undefined; for (const t of turns) { const i = understand(t.asked, { now: t.at, zone, today: dayAt(zone, t.at) }, { was, hive }); if (i.kind !== 'yes' && i.kind !== 'no') was = i; } return was ?? null;
}

/* ---- the answer, in words ---- */
const LONGEST = 72, SHORT = 96, cut = (s: string, n: number) => [...s].length > n ? `${[...s].slice(0, n - 1).join('').trimEnd()}…` : s;
/** The first thing said is what the page is called, and the rest is said under it. Nothing's left out: when the first is too long for that, the question's the name and all of it is the answer. */
export function headed(asked: string, say: string): { title: string; rest: string } {
  const s = say.trim(), end = /(?<!\b(?:St|Mr|Mrs|Ms|Dr|No|vs))[.?!](?=\s+[\p{Lu}\d“‘])/u.exec(s), first = end ? s.slice(0, end.index + 1) : s, rest = end ? s.slice(end.index + 1).trim() : '';
  return [...first].length <= LONGEST ? { title: first.replace(/(?<![.…])\.$/, ''), rest } : { title: cut(cap(asked.trim()), LONGEST), rest: s };
}
/** What's under it: a line of it there, or else a part of its own. */
export const under = (rest: string): { says?: string; part?: Part } => !rest ? {} : [...rest].length <= SHORT ? { says: rest } : { part: { id: 'answer', k: 'say', text: rest } };
/** What an answer says, all of it: where the web draws a day it puts the short of it over the picture, and here the whole is under that. */
export const wordsOf = (a: Answer): string => { const brief = a.show?.is === 'day' ? a.show.brief : undefined; return brief && brief !== a.say ? `${brief} ${a.say}` : a.say; };

/* ---- "I can't sleep" ---- */
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'], WAKING = HOUR;
/** The next thing that has a time, and how long could still be slept. Nothing else, on purpose. */
export async function nightOf(r: Records): Promise<Answer> {
  const c = r.clock, hour = Number(timeAt(c.zone, c.now).slice(0, 2)), late = hour >= 19 || hour < 8, morning = hour < 8 ? c.today : addDays(c.today, 1), noon = Date.parse(instantOn(c.zone, morning, '12:00'));
  const all = await r.days(c.today, morning).then((d) => momentsOf(d).filter((m) => m.slot === 'timed' && !!m.at && m.type !== 'message' && Date.parse(m.at) > c.now && Date.parse(m.at) < noon), () => null); if (!all) return { say: 'It can wait until the morning.', used: [] };
  const first = all.sort((a, b) => a.at! < b.at! ? -1 : 1)[0], at = first ? Date.parse(first.at!) : noon, head = first ? `Nothing until ${timeAt(c.zone, first.at!)}${dayAt(c.zone, first.at!) === c.today || late ? '' : ' tomorrow'}.` : `Nothing ${morning === c.today ? 'this morning' : 'tomorrow morning'}.`;
  // (an hour of it is for waking and getting ready, so that what's said can really be had)
  const hours = Math.floor((at - WAKING - c.now) / HOUR), left = !late ? '' : hours > 8 ? 'There’s time for a full night.' : hours >= 2 ? `You can still get ${NUMBERS[hours]} hours.` : first ? `That’s in ${lengthName((at - c.now) / 6e4)}.` : '';
  return { say: [head, left].filter(Boolean).join(' '), used: first ? [usedMoment(first, c)] : [] };
}

/* ---- the parts there could be ---- */
const OUTDOORS = new Set(['ride', 'run', 'walk']), INSIDE = /\b(?:turbo|indoors?|trainer|zwift|treadmill)\b/i, sportGlyph = (s: string) => s === 'ride' ? 'bike' : s === 'run' || s === 'walk' ? 'shoes' : 'fitness';
type Outing = ItemOf<'activity'>;
const list = (id: string, title: string | undefined, rows: Row[]): Part | null => rows.length ? { id, k: 'list', ...(title ? { title } : {}), rows } : null;
/** How dry it is from a time on: "dry until 17:00". Nothing where that isn't known. */
export function drySaid(f: Forecast, day: string, from: string): string { const d = dryFrom(f, day, from); return !d ? '' : !d.until ? 'dry' : minutesOf(d.until) <= minutesOf(from) ? 'rain at the start' : `dry until ${d.until}`; }
const hoursPart = (f: Forecast, day: string, c: Records['clock']): Part | null => {
  const some = hoursOn(f, day).filter((h) => day === c.today ? Date.parse(h.at) + HOUR > c.now : h.time >= '06:00' && h.time <= '22:00'); if (some.length < 3) return null;
  return { id: 'hours', k: 'hours', items: some.map((h) => ({ at: Number(h.time.slice(0, 2)), time: h.time, glyph: glyphFor(h.sky), says: `${h.label}. ${windSays(h, units.value)}`, temp: degrees(h.temp), ...(h.mm > 0 ? { rain: wet(h.mm, units.value) } : {}) })) };
};
const aheadPart = (f: Forecast, spot: Spot, home: boolean, from: string, to: string, c: Records['clock']): Part | null => list('ahead', 'The days ahead', f.days.filter((d) => d.date >= from && d.date <= to).slice(0, 7).map((d) => ({ id: `ahead:${d.date}`, title: cap(dayShort(d.date, c.today)),
  detail: saysOf(d, hoursOn(f, d.date).filter((h) => d.date !== c.today || Date.parse(h.at) + HOUR > c.now), reaches(f, d.date)), end: `${degrees(d.low)} to ${degrees(d.high)}`, glyph: glyphFor(d.sky), href: spotHref(home ? {} : spot.place ? { place: spot.place } : { lat: spot.lat, lon: spot.lon, label: spot.label }, d.date) })));
/** Anything official that's in force on a day. It's always said, and before anything else. */
export function warnedOf(f: Forecast, day: string, c: Records['clock']): Part | null {
  const starts = Date.parse(instantOn(f.zone, day, '00:00')), ends = Date.parse(instantOn(f.zone, addDays(day, 1), '00:00')); return list('warned', undefined, (f.warnings ?? []).filter((w) => Date.parse(w.from) < ends && (!w.to || Date.parse(w.to) > Math.max(c.now, starts))).slice(0, 5).map((w, i) => ({ id: `warned:${w.id ?? i}`, title: `${LEVELS[w.level].name}: ${w.title}`, detail: spanOf(w, f.zone, c.now), glyph: 'alert', tone: 'late', href: '/weather' })));
}
/** The kinds of thing money went on, the most first, over just what Ask counts as spent. By who was paid, where most of it hasn't a kind. */
export function wentPart(all: Cash[], from: string, to: string, zone: string): Part | null {
  const day = (i: Cash) => i.allDay ?? (i.data.paid ? dayAt(zone, i.data.paid) : i.starts ? dayAt(zone, i.starts) : i.data.due ?? ''), out = all.filter((i) => i.data.kind === 'payment' && i.data.amount < 0 && day(i) >= from && day(i) <= to), times = new Map<string, number>(); for (const i of out) times.set(i.data.currency, (times.get(i.data.currency) ?? 0) + 1);
  const main = [...times].sort((a, b) => b[1] - a[1])[0]?.[0]; if (!main) return null; const its = out.filter((i) => i.data.currency === main), kinds = its.filter((i) => i.data.category).length * 2 > its.length, by = new Map<string, number>(); for (const i of its) { const k = kinds ? cap(i.data.category ?? 'No kind') : i.data.payee || i.title || 'Untitled'; by.set(k, (by.get(k) ?? 0) - i.data.amount); }
  const top = [...by].sort((a, b) => b[1] - a[1]), rows = top.length > 6 ? [...top.slice(0, 5), ['Everything else', top.slice(5).reduce((n, x) => n + x[1], 0)] as [string, number]] : top, most = Math.max(...rows.map((x) => x[1])); if (rows.length < 2) return null;
  return { id: 'went', k: 'bars', title: `${kinds ? 'What it went on' : 'Who it went to'}${times.size > 1 ? `, in ${main}` : ''}`, rows: rows.map(([name, n]) => ({ name, value: money(n, main), part: Number((n / most).toFixed(3)) })) };
}
/** Where a route begins, from the first two numbers of its line: there can be hundreds of them, and some are long. */
const startOf = (line: string) => decode(/^[_-~]*[?-^][_-~]*[?-^]/.exec(line)?.[0] ?? '')[0];
/** Their own routes, and the rain where each one starts, the dry ones first. */
async function routesPart(r: Records, home: Spot, day: string, from: string): Promise<Part | null> {
  if (r.offline) return null; const near = (await r.things()).filter((i): i is ItemOf<'document'> => i.type === 'document' && i.data.kind === 'route' && !!i.data.line && !!i.title && !i.sealed).flatMap((i) => { const at = startOf(i.data.line!); return at && apart(at, [home.lat, home.lon]) < 120e3 ? [{ i, at }] : []; }).sort((a, b) => a.i.updated < b.i.updated ? 1 : -1).slice(0, 4);
  const all = await Promise.all(near.map(async ({ i, at }) => { const f = await r.weather({ label: i.title.slice(0, 100), lat: at[0], lon: at[1] }, day === r.clock.today ? undefined : day).catch(() => null), d = f && dryFrom(f, day, from); return d ? { i, until: d.until, dry: !d.until ? 1e4 : minutesOf(d.until) } : null; }));
  const rows = all.filter((x) => x !== null).sort((a, b) => b.dry - a.dry); return rows.length < 2 ? null : list('routes', 'Your routes, and the rain where they start', rows.map(({ i, until }) => ({ id: i.id, title: i.title, ...(i.data.distance ? { detail: distance(i.data.distance) } : {}), end: !until ? 'Dry' : minutesOf(until) <= minutesOf(from) ? 'Wet' : `Wet by ${until}`, glyph: 'route', href: hrefOf(i) })));
}
const monday = (day: string) => addDays(day, 1 - weekday(day)), round = Math.round;

export interface Menu { topic: Topic; offers: Offer[]; seen?: Seen; warned?: Part; /** what the web shows as a list, and must be somewhere */ must: string[] }
/** Everything there could be on a page that answers this. What can't be read, or takes too long, is only not offered. */
export async function menuOf(o: { intent: Intent | null; answer: Answer; r: Records; more: More; hive?: Helpers | null; /** ms */ wait?: number }): Promise<Menu> {
  const { answer: a, r, more } = o, c = r.clock, ask = o.intent?.kind === 'ask' ? o.intent : null, topic = topicOf(ask), offers: Offer[] = [], must: string[] = [], late = Symbol('late'), wait = o.wait ?? 4000;
  let clock: ReturnType<typeof setTimeout> | undefined; const end = new Promise<typeof late>((ok) => { clock = setTimeout(() => ok(late), wait); }), soon = async <T>(p: Promise<T | null>): Promise<T | null> => { const x = await Promise.race([p.catch(() => null), end]); return x === late ? null : x as T | null; };
  const put = (id: string, what: string, part: Part | null | undefined) => { if (part) offers.push({ id, what, part: { ...part, id } }); }, things = await soon(r.things()) ?? [], outings = things.filter((i): i is Outing => i.type === 'activity' && !!i.data.planned && !i.data.done && !!i.starts && Date.parse(i.starts) > c.now).sort((x, y) => x.starts! < y.starts! ? -1 : 1);

  /* the day it's about: what's planned then, what was said to be best, or what was asked */
  const first = a.choices?.[0] ? understand(a.choices[0].as, c, { hive: o.hive }) : null, put1 = first?.kind === 'plan' ? first.parts[0] : undefined, best = topic === 'out' && put1 && 'when' in put1 ? put1.when : undefined, asked = ask?.when.day && ask.when.day > c.today ? ask.when.day : c.today, range = !!ask?.when.to && ask.when.to > asked;
  const plan = topic === 'training' || topic === 'out' && !best ? outings.find((i) => { const d = dayAt(c.zone, i.starts!); return ask?.when.day ? d >= asked && d <= (ask.when.to ?? asked) : d <= addDays(c.today, 6); }) : undefined;
  const day = best?.day ?? (plan ? dayAt(c.zone, plan.starts!) : asked), start = best?.time ?? (plan ? timeAt(c.zone, plan.starts!) : undefined);
  const elsewhere = ask?.about === 'weather' ? ask.q : undefined, spot = await soon(spotOf(r, elsewhere)), f = spot && await soon(r.weather(spot, day === c.today ? undefined : day)), there = f?.days.some((d) => d.date === day) ?? false, warned = f ? warnedOf(f, day, c) : null;

  await Promise.all([
    /* what the answer's from, as the web lists it */
    (async () => {
      const show = a.show, used = a.used.filter((u) => u.id !== 'weather' && u.id !== 'fitness' && u.id !== plan?.id).slice(0, 8), by = new Map(things.map((i) => [i.id, i])), row = (u: Used): Row => { const i = by.get(u.id.split('@')[0]!); return { id: u.id, title: u.title, ...(u.detail ? { detail: u.detail } : {}), ...(i ? { glyph: i.type === 'activity' ? sportGlyph(i.data.sport) : glyphOf(i) } : {}), href: u.href }; };
      if (show?.is === 'day' && show.whole) { put('free', 'When they’re free, day by day', list('free', 'When you’re free', show.days.flatMap((d, n) => { const gaps = d.blocks?.filter((b) => b.is === 'free') ?? []; return [{ id: `free:${n}`, title: d.name, detail: gaps.map((b) => b.title).join(', ') || 'Nothing free', glyph: 'clock' }]; }))); if (offers.some((x) => x.id === 'free')) must.push('free'); }
      else { put('rows', topic === 'money' ? 'The bills or payments the answer counted' : topic === 'people' ? 'The people and things the answer is about' : 'The things in their records that the answer is about', list('rows', undefined, used.map(row))); if (used.length) must.push('rows'); }
      if (show?.is === 'way') { const line = await soon(more.line(show.id)); if (line && decode(line).length > 1) put('map', 'Where it went, on a map', { id: 'map', k: 'map', line, says: `Where ${show.title} went` }); }
    })(),
    /* training */
    (async () => {
      if (topic !== 'training' && topic !== 'out') return;
      if (plan) { const out = OUTDOORS.has(plan.data.sport) && !INSIDE.test(plan.title), sky = f && there && out && !elsewhere ? drySaid(f, day, start!) : ''; put('session', 'What’s planned next, and the weather for it', { id: 'session', k: 'list', rows: [{ id: plan.id, title: plan.title || 'Untitled', detail: [plan.data.minutes ? lengthName(plan.data.minutes) : '', sky].filter(Boolean).join(', ') || timeAt(c.zone, plan.starts!), end: cap(dayShort(day, c.today)), glyph: sportGlyph(plan.data.sport), href: hrefOf(plan) }] }); }
      if (topic !== 'training') return; const from = addDays(monday(c.today), -35), [fit, p] = await Promise.all([soon(r.fit()), soon(more.progress(from, c.today))]), form = fit?.form, now = fit?.today;
      if (form && p && p.days.length > 6 && p.days.some((d) => d.fitness > 0)) { const was = round(p.days[0]!.fitness), is = round(p.days.at(-1)!.fitness), by = is - was; put('fitness', 'Fitness over the last six weeks, as a line', { id: 'fitness', k: 'line', title: 'Fitness, last six weeks', value: String(is), detail: by ? `${by > 0 ? 'Up' : 'Down'} ${Math.abs(by)}` : 'About the same', points: p.days.map((d) => Number(d.fitness.toFixed(1))), says: `Fitness went from ${was} to ${is} over six weeks`, ends: [dateName(p.days[0]!.day, c.today), 'Today'] }); }
      if (form) put('form', 'Fitness, tiredness and form, as three figures', { id: 'form', k: 'figures', items: [{ label: 'Fitness', value: String(form.fitness) }, { label: 'Fatigue', value: String(form.fatigue) }, { label: 'Form', value: form.form < 0 ? `−${-form.form}` : String(form.form) }] });
      if (now?.ready || now?.night?.minutes) put('today', 'How rested they are today, and how they slept', { id: 'today', k: 'figures', items: [...(now.ready ? [{ label: 'Today', value: now.ready.word }] : []), ...(now.night?.minutes ? [{ label: 'Slept', value: lengthName(now.night.minutes) }] : [])] });
      const weeks = p?.weeks.filter((w) => w.from >= from) ?? [], most = Math.max(0, ...weeks.map((w) => w.minutes)); if (most && weeks.length > 1) put('weeks', 'How long they trained in each of the last weeks, as bars', { id: 'weeks', k: 'bars', title: 'Each week', rows: weeks.toReversed().map((w) => ({ name: w.from === monday(c.today) ? 'This week' : `From ${dateName(w.from, c.today)}`, value: w.minutes ? lengthName(w.minutes) : 'Nothing', part: Number((w.minutes / most).toFixed(3)) })) });
    })(),
    /* the sky */
    (async () => {
      if (!f || !spot || !['weather', 'out', 'training', 'day'].includes(topic) || topic === 'day' && range) return; if (there && !(topic === 'training' && !plan)) put('hours', 'The weather that day, hour by hour', hoursPart(f, day, c));
      if (topic === 'weather' || topic === 'out') put('ahead', 'The weather on each of the days ahead, as a list', aheadPart(f, spot, !elsewhere, range ? asked : c.today, range ? ask!.when.to! : addDays(c.today, 6), c));
      if (topic === 'out' && (ask?.sport ?? 'ride') === 'ride' && r.home && there) put('routes', 'Their own routes side by side, and the rain on each', await soon(routesPart(r, r.home, day, start ?? '09:00')));
    })(),
    /* money */
    (async () => {
      if (topic !== 'money' && topic !== 'worth') return; const cash = things.filter(isCash), m = await soon(r.money());
      if (ask?.about === 'spent' && !ask.q) put('went', 'What the money went on, as bars', wentPart(cash, ask.when.day ?? `${c.today.slice(0, 7)}-01`, ask.when.to ?? ask.when.day ?? c.today, c.zone));
      if (topic === 'worth') { const w = await soon(more.worth()), cur = m?.investments?.currency; if (w && cur && w.points.length > 3) put('worth', 'What their investments have been worth over a month, as a line', { id: 'worth', k: 'line', title: 'The last month', value: money(w.points.at(-1)!.value, cur), points: w.points.map((x) => x.value), says: worthLine(w.points, cur, 'month', c.today).summary, ends: [dateName(w.points[0]!.on, c.today), dateName(w.points.at(-1)!.on, c.today)] }); return; }
      const due = (m?.due ?? []).filter(isCash).filter((i) => i.data.amount < 0 && !i.data.paid && !!i.data.due && i.data.due <= addDays(c.today, 14)).sort((x, y) => x.data.due! < y.data.due! ? -1 : 1).slice(0, 5); if (!(ask?.about === 'money' && ask.field !== 'balance' && ask.field !== 'subscriptions')) put('bills', 'Bills to pay in the next two weeks, the soonest first', list('bills', 'Still to pay', due.map((i) => ({ id: i.id, title: i.title, detail: `${i.data.due! < c.today ? 'Was due' : 'Due'} ${dayShort(i.data.due!, c.today)}`, end: money(Math.abs(i.data.amount), i.data.currency), glyph: 'money', ...(i.data.due! < c.today ? { tone: 'late' as const } : {}), href: hrefOf(i) }))));
      if (m?.accounts.length) put('balances', 'What’s in each account, as figures', { id: 'balances', k: 'figures', items: m.accounts.slice(0, 4).map((x) => ({ label: x.name, value: money(x.balance, x.currency), detail: `As of ${dayShort(dayAt(c.zone, x.asOf), c.today)}` })) });
      const by = ask?.about === 'spent' ? await soon(more.months()) : null, cur = by?.months.length ? [...new Set(by.months.map((x) => x.currency))].sort((x, y) => by.months.filter((z) => z.currency === y).length - by.months.filter((z) => z.currency === x).length)[0] : undefined;
      if (by && cur) { const all = monthsOf(by, cur, c.today).slice(-6); if (all.filter((x) => x.out).length > 2) put('months', 'Money going out in each of the last months, as a line', { id: 'months', k: 'line', title: 'Money out, month by month', value: money(all.at(-1)!.out, cur), detail: 'So far this month', points: all.map((x) => x.out), says: `Money out, by month: ${all.map((x) => `${monthName(`${x.month}-01`)} ${money(x.out, cur)}`).join(', ')}`, ends: [monthName(`${all[0]!.month}-01`), 'This month'] }); }
    })(),
    /* what's next in their day */
    (async () => {
      if (!['day', 'training', 'people', 'other'].includes(topic) || ask && ['day', 'next', 'should', 'with', 'both'].includes(ask.about)) return; const days = await soon(r.days(c.today, addDays(c.today, 3))), seen = new Set(a.used.map((u) => u.id)), next = days ? momentsOf(days).filter((m) => m.slot === 'timed' && !!m.at && m.type !== 'message' && Date.parse(m.at) > c.now && !seen.has(m.id) && m.item !== plan?.id).sort((x, y) => x.at! < y.at! ? -1 : 1).slice(0, 3) : [];
      put('next', 'The next things in their day, in order', list('next', 'Next', next.map((m) => { const u = usedMoment(m, c); return { id: m.id, title: m.title, ...(u.detail ? { detail: u.detail } : {}), href: u.href, glyph: m.type === 'activity' ? 'fitness' : glyphOf(m) }; })));
    })(),
  ]);
  clearTimeout(clock); offers.sort((x, y) => ORDER.indexOf(x.id) - ORDER.indexOf(y.id));
  return { topic, offers, must: must.filter((id) => offers.some((x) => x.id === id)), ...(warned ? { warned } : {}), ...(f && there ? { seen: { forecast: f, day, ...(start ? { at: minutesOf(start) } : {}) } } : {}) };
}
/** The order they're offered in, whichever was read first: the same question comes to the same page. */
const ORDER = ['answer', 'went', 'worth', 'fitness', 'session', 'free', 'map', 'hours', 'routes', 'ahead', 'today', 'form', 'weeks', 'months', 'bills', 'balances', 'rows', 'next'];

/* ---- choosing ---- */
/** What the model's told of each view. The weather in it's never up to it. */
export const VIEWS: { id: View; what: string }[] = [
  { id: 'shore', what: 'The lake from its shore: everyday things, the weather' }, { id: 'ridge', what: 'A mountain to climb: training, goals, being ready' }, { id: 'high', what: 'From high up, a long way round: rides, routes, going somewhere' }, { id: 'bank', what: 'Clear shallow water by the bank: money, taking stock' },
  { id: 'wood', what: 'In among the trees: people, home, a quiet day' }, { id: 'reeds', what: 'Reeds and still water: waiting, a small question' }, { id: 'low', what: 'Low by the water, and mostly sky: night, rest, sleep' },
];
export interface Picked { parts: string[]; view: View }
const VIEW: Record<Topic, View> = { training: 'ridge', out: 'high', weather: 'shore', money: 'bank', worth: 'bank', day: 'shore', people: 'wood', night: 'low', other: 'reeds' }, MOST = 6;
const LIKES: Record<Topic, string[]> = { training: ['answer', 'fitness', 'session', 'today', 'form', 'map', 'weeks'], out: ['answer', 'hours', 'session', 'routes'], weather: ['answer', 'hours', 'ahead'], money: ['answer', 'went', 'bills', 'months', 'balances'], worth: ['answer', 'worth', 'rows'], day: ['answer', 'free', 'rows', 'hours', 'next'], people: ['answer', 'rows', 'next'], night: ['breathe'], other: ['answer', 'rows'] };
/** Chosen here, with no model: what suits what was asked, and few of them. */
export function ruled(m: Pick<Menu, 'topic' | 'offers' | 'must'>, answer: boolean): Picked {
  const has = new Set([...(answer ? ['answer'] : []), ...m.offers.map((o) => o.id)]), likes = LIKES[m.topic].filter((id) => has.has(id)).slice(0, answer ? 4 : 3); return { parts: kept(likes.length ? likes : [...has].slice(0, 2), m.must, answer), view: VIEW[m.topic] };
}
/** What must be there is, the answer's first or second, and there are never more than a page holds. */
function kept(ids: string[], must: string[], answer: boolean): string[] {
  const need = [...(answer ? ['answer'] : []), ...must], some = ids.filter((id) => !need.includes(id)).slice(0, MOST - need.length), out = ids.filter((id) => need.includes(id) || some.includes(id)); for (const id of must) if (!out.includes(id)) out.push(id);
  if (answer) { const at = out.indexOf('answer'); if (at !== 0 && at !== 1) { if (at > 1) out.splice(at, 1); out.splice(at > 1 ? 1 : 0, 0, 'answer'); } } return out;
}
/** What the model said, if it's an answer to what it was asked: only what was offered, once each, one to six of them, and a view there is. Null: it isn't, so the rules choose. */
export function checked(said: unknown, m: Pick<Menu, 'offers' | 'must'>, answer: boolean): Picked | null {
  const { parts, view } = (said ?? {}) as { parts?: unknown; view?: unknown }, v = VIEWS.find((x) => x.id === view)?.id, has = new Set([...(answer ? ['answer'] : []), ...m.offers.map((o) => o.id)]);
  return !v || !Array.isArray(parts) || !parts.length || parts.length > MOST || new Set(parts).size !== parts.length || !parts.every((x): x is string => typeof x === 'string' && has.has(x)) ? null : { parts: kept(parts, m.must, answer), view: v };
}
/** What the model's asked. The answer's among them only when there's more of it than the page's own heading says. */
export const askedOf = (m: Pick<Menu, 'offers'>, answer: boolean): { id: string; what: string }[] => [...(answer ? [{ id: 'answer', what: 'The rest of the answer, in words' }] : []), ...m.offers.map(({ id, what }) => ({ id, what }))].slice(0, 14);

/* ---- what else there is to ask ---- */
/** What's likely to be asked next. Each is something Ask understands, whoever's asking (test/native-ask.test.ts tries them all). */
export const NEXT: Record<Topic, string[]> = {
  training: ['When’s best for a ride this week?', 'Am I getting fitter?', 'What’s planned tomorrow?'], out: ['Will it rain tomorrow?', 'When am I free this week?', 'Am I ready to train today?'], weather: ['When’s best for a ride this week?', 'What’s on tomorrow?', 'Do I need a coat?'],
  money: ['What bills are due this week?', 'What did I spend last month?', 'What subscriptions do I have?'], worth: ['What did I spend this month?', 'What bills are due this week?'], day: ['When am I next free?', 'What have I forgotten?', 'What’s on tomorrow?'], people: ['Whose birthday is next?', 'What’s on this weekend?'], night: [], other: ['What should I do today?', 'What’s next?'],
};
export const nextFor = (topic: Topic, asked: string[]): string[] => { const had = new Set(asked.map(typed)); return NEXT[topic].filter((x) => !had.has(typed(x))).slice(0, 2); };
/** Four to begin with: what's theirs first, then what this page does best, then any. */
export async function openers(r: Records, own: readonly Own[], tries: readonly string[]): Promise<Own[]> {
  const c = r.clock, hour = Number(timeAt(c.zone, c.now).slice(0, 2)), all = await r.things().catch(() => []), as = (line: string): Own => ({ line, as: line }), out: Own[] = hour >= 22 || hour < 5 ? [as('I can’t sleep')] : []; if (own[0]) out.push(own[0]);
  const plan = all.filter((i): i is Outing => i.type === 'activity' && !!i.data.planned && !i.data.done && !!i.starts && dayAt(c.zone, i.starts) > c.today && daysFrom(c.today, dayAt(c.zone, i.starts)) < 7).sort((x, y) => x.starts! < y.starts! ? -1 : 1)[0]; if (plan) out.push(as(`Am I ready for ${dayAt(c.zone, plan.starts!) === addDays(c.today, 1) ? 'tomorrow' : weekdayName(dayAt(c.zone, plan.starts!))}?`));
  if (all.some((i) => i.type === 'money' && i.data.kind === 'payment' && (i.data.paid ? dayAt(c.zone, i.data.paid) : i.allDay ?? '').startsWith(c.today.slice(0, 7)))) out.push(as('Where did my money go?'));
  for (const t of tries) if (out.length < 4 && !out.some((x) => x.line === t)) out.push(as(t)); return out.slice(0, 4);
}

/** The glyph beside something to ask, by what it's taken to be about. (Which day it's said on makes no difference to that.) */
const SIGNS: Record<Topic, string> = { training: 'bike', out: 'sun', weather: 'weather', money: 'money', worth: 'money', day: 'calendar', people: 'people', night: 'moon', other: 'search' }, DOING: Record<string, string> = { remind: 'bell', event: 'calendar', meal: 'calendar', move: 'calendar', session: 'bike', message: 'chat', list: 'list', put: 'list', note: 'note' }, ANY = { zone: 'UTC', now: Date.parse('2026-01-05T10:00:00Z'), today: '2026-01-05' };
export function signOf(text: string): string { const h = heardHere(text, ANY); if (h && 'night' in h) return SIGNS.night; const i = understand(h ? h.as : text, ANY, {}); return i.kind === 'plan' ? DOING[i.parts[0]?.do ?? ''] ?? 'check' : i.kind === 'ask' && (i.about === 'mail' || i.about === 'write') ? 'mail' : SIGNS[topicOf(i)]; }

/* ---- the valley ---- */
/** The valley as the forecast says it'll be, on the day and at the time a page is about. Undefined where it doesn't reach, or is too old to go by: what's still
 *  so now is another scene's to say. (Which way it's looked at is all that's ever chosen.) */
export function sceneThen({ forecast: f, day, at }: Seen, view: View, now: number): Scene | undefined {
  const today = dayAt(f.zone, now) === day, mins = at ?? 12 * 60, then = today && at === undefined ? now : Date.parse(instantOn(f.zone, day, `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`));
  if (now - Date.parse(f.updated) > 12 * HOUR) return undefined; const known = ofForecast(f, then); return known ? sceneOf({ ...known, since: then }, view, then) : undefined;
}

/* ---- the page ---- */
/** Everything there could be, and what was chosen of it. */
export interface Made { menu: Menu; picked: Picked }
const quiet = (id: string, text: string | undefined): Part[] => text ? [{ id, k: 'say', text, quiet: true }] : [];
/** Everything on it in order: what's official, the answer and what was chosen, then what it can't know. */
export function madeOf({ menu: m, picked }: Made, o: { answer?: Part; detail?: string; foot?: string }): Part[] {
  const by = new Map(m.offers.map((x) => [x.id, x.part])); if (o.answer) by.set('answer', o.answer); return [...(m.warned ? [m.warned] : []), ...picked.parts.flatMap((id) => by.get(id) ?? []), ...quiet('detail', o.detail), ...quiet('foot', o.foot)];
}
/** Its buttons: the web's own choices, which each ask for something, then somewhere to carry on and what might be asked next. */
export function actsOf(a: Answer, topic: Topic, next: string[], to?: { label: string; href: string }): { acts: Act[]; asks: Record<string, string> } {
  const asks: Record<string, string> = {}, acts: Act[] = [], put = (id: string, label: string, as: string, go = false) => { asks[id] = as; acts.push({ id, label: cut(label, 80), ...(go ? { kind: 'go' as const } : {}) }); };
  for (const [i, x] of (a.choices ?? []).entries()) put(`choice:${i}`, x.detail ? `${x.label}, ${x.detail}` : x.label, x.as, i === 0 && topic === 'out'); const on = a.next ?? to ?? (a.show && a.used.some((u) => u.id === 'weather') ? { label: 'Open Weather', href: '/weather' } : undefined); if (on) acts.push({ id: 'next', label: on.label, href: on.href });
  if (!a.choices?.length) next.forEach((x, i) => put(`then:${i}`, x, x)); return { acts, asks };
}
/** The same, for an app with the glass look: two buttons at most, the one that stands out at the end, and the rest as lines to press, each with a glyph. */
export function linesOf({ acts, asks }: { acts: Act[]; asks: Record<string, string> }): Part[] {
  const picks = acts.filter((a) => a.id.startsWith('choice:')), many = picks.length > 2, on = acts.filter((a) => a.id === 'next'), all = many ? on : [...on, ...picks], full = !many && all.length > 2, two = full ? picks : all, rest = [...(many ? picks : []), ...(full ? on : []), ...acts.filter((a) => a.id.startsWith('then:'))];
  return [...(two.length ? [{ id: 'acts', k: 'acts', acts: [...two.filter((a) => a.kind !== 'go'), ...two.filter((a) => a.kind === 'go')] } satisfies Part] : []), ...(rest.length ? [{ id: 'then', k: 'acts', acts: rest.map(({ kind: _, ...a }) => ({ ...a, glyph: a.href ? 'next' : signOf(asks[a.id] ?? a.label) })) } satisfies Part] : [])];
}
/** What this leaves to the web's own page: a plan that waits for a yes or has been done, with everything that goes with one; a key to open; and an answer from an earlier day. */
export const leaves = (turns: readonly Turn[]): boolean => { const t = turns.at(-1); return turns.some((x) => x.offer?.state === 'open' || x.offer?.state === 'busy') || !!t && !!(t.offer || t.unlock || t.before || !t.busy && !t.answer && !t.wrong); };
/** The last thing said has more to it than an answer: a plan, a key to open, an earlier day's, or it stopped before it got one. From 14 each has a page of the app's own (./near-talk.ts). */
export const knotted = (t: Turn | undefined): boolean => !!t && leaves([t]);
/** What's still waiting for a yes in this conversation. */
export const undecided = (turns: readonly Turn[]): Turn[] => turns.filter((t) => t.offer?.state === 'open' || t.offer?.state === 'busy');
export const waitingIn = (turns: readonly Turn[]): Part[] => turns.length ? [{ id: 'waiting', k: 'list', rows: turns.slice(-8).map((t) => ({ id: `front:${t.id}`, title: cut(t.offer!.title, 120), detail: 'Waiting for you', glyph: 'check', press: `front:${t.id}` })) }] : [];
const BUSY = { looking: 'Looking', reading: 'Reading, on this device', thinking: 'Thinking, on this device' } as const, SEND = 'Ask';
export interface State {
  turns: readonly Turn[]; /** what they typed, where it was asked in other words */ named: (turn: string) => string | undefined; /** of the last of them. Null: it couldn't be put together. Undefined: it hasn't been yet */ made?: Made | null;
  /** undefined: still being read */ openers?: readonly Own[]; /** waiting for a yes */ plans: readonly { id: string; title: string }[]; /** there are conversations from before */ past: boolean; /** what the shell says */ shell: Part[]; valley: (view: View, seen?: Seen) => Scene | undefined;
  /** the app has the glass look (./here.ts), so what could be asked is lines with a glyph each, and there are two buttons at most */ glass?: boolean; /** and it was built from the ground up, so what was asked is over its answer */ whole?: boolean; /** and it has a page of its own for a plan (14), so one that's waiting further back is a row here */ deep?: boolean;
}
/** What's on the page as it stands, and what pressing each question on it asks. Null: the web's own page shows. */
/** (something locked on this iPhone has to be opened first, and then it's asked again) */
const trying = (wrong: string | undefined): Act[] => { const shut = AREAS.find((a) => wrong === `${LOCKED[a]}.`); return [shut ? openAct(shut) : { id: 'again', label: 'Try again' }]; };
/** (one that nothing could be made of is still said) */
const BARE: Made = { menu: { topic: 'other', offers: [], must: [] }, picked: { parts: [], view: 'reeds' } };
export function askPaper(given: State): { paper: Omit<Paper, 'at'>; asks: Record<string, string> } | null {
  const s: State = given.deep && given.made === null ? { ...given, made: BARE } : given;
  const t = s.turns.at(-1), look = 'full' as const, on = (view: View, seen?: Seen) => { const scene = s.valley(view, seen); return scene ? { scene } : {}; }, box = (hint: string, busy = false): Part => ({ id: 'ask', k: 'field', hint, send: SEND, ...(busy ? { busy } : {}) }), asks: Record<string, string> = {}; if (s.deep ? knotted(t) : leaves(s.turns)) return null;
  if (!t) { const first = (s.openers ?? []).map((x, i): Act => { asks[`open:${i}`] = x.as; return { id: `open:${i}`, label: x.line, ...(s.glass ? { glyph: signOf(x.as) } : {}) }; }); return { asks, paper: { title: 'What do you need?', look, ...on('low'), acts: [...(s.past ? [{ id: 'earlier', label: 'Earlier', glyph: 'clock', href: '/ask/earlier' }] : []), { id: 'memory', label: 'What Ask remembers', glyph: 'lock', href: '/ask/memory' }],
    parts: [...s.shell, ...(s.plans.length ? [{ id: 'plans', k: 'list', rows: s.plans.slice(0, 3).map((p) => ({ id: p.id, title: p.title, detail: 'Waiting for you', glyph: 'check', href: `/ask/plan/${p.id}` })) } satisfies Part] : []), ...(first.length ? [{ id: 'openers', k: 'acts', acts: first } satisfies Part] : []), box('Ask anything')] } }; }
  const asked = s.named(t.id) ?? t.asked, title = cut(cap(asked.trim()), 120), shell = s.shell.filter((p) => p.id !== 'offline'), acts: Act[] = [{ id: 'new', label: 'New conversation', glyph: 'plus' }]; if (t.answer && s.made === null) return null;
  if (t.busy || t.answer && !s.made) return { asks, paper: { title, says: t.busy ? BUSY[t.busy] : 'Putting it together', look, ...on('reeds'), waiting: true, /* (or the page would jump up by a button's height, and down again) */ ...(s.glass ? { acts } : {}), parts: [...(t.busy && t.busy !== 'looking' ? [{ id: 'stopping', k: 'acts', acts: [{ id: 'stop', label: 'Stop' }] } satisfies Part] : []), box('Ask something else', true)] } };
  if (!t.answer || !s.made) return { asks, paper: { title, says: t.wrong!, look, ...on('reeds'), acts, parts: [...shell, { id: 'trying', k: 'acts', acts: trying(t.wrong) }, box('Ask something else')] } };
  const { menu, picked } = s.made, a = t.answer, { title: name, rest } = headed(asked, wordsOf(a)), said = under(rest), nxt = actsOf(a, menu.topic, nextFor(menu.topic, s.turns.flatMap((x) => [x.asked, s.named(x.id) ?? x.asked])), t.go), night = menu.topic === 'night';
  const was = s.turns.slice(0, -1).flatMap((x): Row[] => x.answer ? [{ id: `was:${x.id}`, title: cap(s.named(x.id) ?? x.asked), detail: headed(x.asked, x.answer.say).title }] : []), wrong = t.wrong ? [{ id: 'wrong', k: 'list', rows: [{ id: 'wrong', title: t.wrong, glyph: 'alert', tone: 'late', acts: trying(t.wrong) }] } satisfies Part] : [];
  // (what they said is at the side they say things from, over the answer to it)
  const asking: Part[] = s.whole ? [{ id: 'asked', k: 'say', text: title }] : [];
  return { asks: nxt.asks, paper: { title: name, ...(said.says ? { says: said.says } : {}), look, ...on(picked.view, menu.seen), acts, parts: night ? [...asking, ...madeOf(s.made, {}), box('Ask something else')] : [...asking, ...(menu.warned ? [menu.warned] : []), ...shell, ...wrong, ...madeOf(s.made, { answer: said.part, detail: a.detail, foot: t.foot }).filter((p) => p !== menu.warned), ...(s.glass ? linesOf(nxt) : nxt.acts.length ? [{ id: 'acts', k: 'acts', acts: nxt.acts } satisfies Part] : []), ...(s.deep ? waitingIn(undecided(s.turns)) : []), ...(was.length ? [{ id: 'before', k: 'list', rows: was, fold: 'What you asked before' } satisfies Part] : []), box('Ask something else')] } };
}
/** Whether the answer has a part of its own, as the page would draw it. */
export const hasMore = (asked: string, a: Answer): boolean => !!under(headed(asked, wordsOf(a)).rest).part;
/** The page for a night: the ring to breathe with, and anything official. */
export const nightMenu = (warned?: Part | null): Made => ({ menu: { topic: 'night', must: ['breathe'], offers: [{ id: 'breathe', what: 'A slow ring to breathe with', part: { id: 'breathe', k: 'breathe' } }], ...(warned ? { warned } : {}) }, picked: { parts: ['breathe'], view: 'low' } });
