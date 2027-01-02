// One year (../screens/fitness/year.tsx), as the app draws it from 14 on: twelve months over the year before, counted by distance, climbing or time. The year they're in has what was on a page of its own, You (../screens/fitness/you.tsx), on it as well.
// The sums are the web's own (says.ts, you-said.ts). Pure.
import type { AnswerOf, FitBrief } from '@inflite/contract';
import { cap, distance, height, inHeight, longWay, monthName } from '../parts/words.ts';
import { hrefTo, rowSaid as outingSaid } from '../screens/fitness/done.ts';
import { againstSaid, highlights, yearFigures } from '../screens/fitness/says.ts';
import { noneSaid, rowSaid, sinceSaid, spanName, totalsOf } from '../screens/fitness/you-said.ts';
import { INK, shareOf, tell, timeHeard, timeShown } from './deep-bits.ts';
import { list } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Part, Row } from './paper.ts';
import type { Deep, DeepFacts, DeepStop } from './parts-deep.ts';
import type { Figure, Measure } from './progress-paper.ts';

export const yearAt = (year: number | string): string => `/fitness/progress/year/${year}`;
/** What was on You. */
export interface Yours { totals?: AnswerOf<'fitness.totals'>; count: number; first: string | null; five: FitBrief[]; /** “250 W, 74 kg”, or '' with none of them known */ numbers: string; /** they can't connect a watch, only add files */ guest: boolean }
export interface Yeared {
  year: number; of: AnswerOf<'fitness.year'>; /** each thing they did in it and in the one before, for the months by distance and by climbing. `lost`: they couldn't be had, or not all of them, and it's by time alone */ figures: { now: Figure[]; last: Figure[] } | 'lost';
  by: Measure; /** the others there are, and this */ years: number[]; /** only for the one they're in */ yours?: Yours; zone: string; today: string; notes: Part[];
}
const BY: { id: Measure; label: string }[] = [{ id: 'distance', label: 'Distance' }, { id: 'climb', label: 'Climbing' }, { id: 'time', label: 'Time' }], much = (f: Figure, by: Measure) => by === 'distance' ? f.distance ?? 0 : by === 'climb' ? f.climb ?? 0 : f.minutes;
const shown = (n: number, by: Measure) => by === 'distance' ? distance(n) : by === 'climb' ? height(n) : timeShown(n), months = (all: Figure[], by: Measure): number[] => { const out = Array<number>(12).fill(0); for (const f of all) out[Number(f.day.slice(5, 7)) - 1]! += much(f, by); return out; };
/** “45 km more”, “9,150 m more climbing”. Nothing, where nobody'd see it. */
function apart(now: number, was: number, by: Measure): string | null { const d = now - was, n = shown(Math.abs(d), by); return !/[1-9]/.test(n) ? null : `${n} ${d > 0 ? 'more' : 'less'}${by === 'climb' ? ' climbing' : ''}`; }
const part2 = (s: string) => { const i = s.lastIndexOf(' '); return { value: s.slice(0, i), unit: s.slice(i + 1) }; };

/** Which of the three there's any of. */
export function countable(o: Pick<Yeared, 'of' | 'figures'>): Measure[] { if (o.figures === 'lost') return ['time']; const { now, last } = o.figures, all = [...now, ...last]; return BY.map((b) => b.id).filter((by) => by === 'time' || all.some((f) => much(f, by) > 0)); }
function chart(o: Yeared, by: Measure): Deep | null {
  const { of, year, today } = o, y = of.year, mine = Number(today.slice(0, 4)) === year, last = o.figures === 'lost' ? null : o.figures.last, had = last ? months(last, by) : (of.lastYear?.months ?? []).map((s) => s / 60), known = had.some((n) => n > 0), now = by === 'time' || o.figures === 'lost' ? (y?.months ?? Array<number>(12).fill(0)).map((s) => s / 60) : months(o.figures.now, by); if (!y && !known) return null;
  // (with no list of the year before, its months are as far as this same day: this one's isn't whole, and there's no knowing the ones after it)
  const at = mine ? Number(today.slice(5, 7)) - 1 : 12, upTo = !last && of.sofar, most = Math.max(1, ...now, ...had), then = (m: string) => mine ? `last ${m}` : `the ${m} before`;
  const stops = now.map((n, i): DeepStop => {
    const name = monthName(`${year}-${String(i + 1).padStart(2, '0')}-01`), toCome = i > at, was = known && !(upTo && toCome) ? had[i] ?? 0 : null, d = was === null ? null : apart(n, was, by), before = was === null ? '' : was > 0 ? shown(was, by) : 'nothing', heard = (v: number) => v > 0 ? by === 'time' ? timeHeard(v) : shown(v, by) : 'nothing';
    const text = toCome ? `Still to come.${was === null ? '' : ` ${cap(before)} ${then(name)}.`}` : was === null ? n > 0 ? '' : 'Nothing recorded.' : i === at ? was > 0 ? `${before} ${upTo ? 'by this day' : 'in all of'} ${then(name)}.` : `There was nothing ${upTo ? 'by this day ' : ''}${then(name)}.` : d ? `${d} than ${then(name)}.` : n > 0 ? `The same as ${then(name)}.` : 'Nothing recorded in either.';
    return { id: String(i + 1), at: Math.round(i / 11 * 1000) / 1000, values: [toCome ? null : shareOf(n, most), was === null ? null : shareOf(was, most)], foot: name[0]!, figs: [toCome ? '' : shown(n, by), ...(known ? [was === null ? '' : shown(was, by)] : [])], title: i === at ? `${name} so far` : name, ...(text ? { text } : {}), said: `${name}. ${toCome ? 'Still to come' : heard(n)}${was === null ? '' : `, and ${heard(was)} the year before`}` };
  });
  // (it opens at their biggest, or with nothing in it yet at the month it is)
  const some = now.filter((n) => n > 0).length, top = some ? now.indexOf(Math.max(...now)) : Math.min(at, 11), rest = stops[top]!, name = rest.title!.replace(/ so far$/, ''), said = some ? rest.text : undefined; delete rest.title; delete rest.text;
  const title = !some ? `Nothing yet in ${year}` : some === 1 ? top === at ? `${name} so far` : `All of it in ${name}` : mine ? `${name}’s been your biggest month` : `${name} was your biggest month`, text = some ? said : mine ? 'Your first ride or run of the year starts it.' : undefined;
  const all = y && (by === 'distance' ? y.dist : by === 'climb' ? y.ascent : y.secs / 60), them = of.lastYear?.count ? by === 'distance' ? of.lastYear.dist : by === 'climb' ? of.lastYear.ascent : of.lastYear.secs / 60 : 0, than = of.sofar ? 'by this day last year' : 'the year before', d = all && them ? by === 'distance' ? apart(all, them, by)?.replace(/ more$/, ' further') : apart(all, them, by) : undefined;
  // (an hour's said as the web says it, in whole ones)
  const time = y && by === 'time' ? yearFigures(y)[0]! : null, against = time && y && of.lastYear?.count ? /, (.*)\.$/.exec(againstSaid(y, of.lastYear, of.sofar))?.[1] : d ? `${d} than ${than}` : d === null ? `The same as ${than}` : undefined;
  return { mark: 'twin', name: `${year}, by month`, inks: [INK.gold, null], stops, rest: rest.id, tall: 222, axis: [], ...(all ? { lead: { ...(time ? { value: time.value, unit: time.label } : part2(shown(all, by))), ...(against ? { text: cap(against) } : {}) } } : {}), figs: [{ id: 'now', label: String(year), ink: INK.gold, part: 0 }, ...(known ? [{ id: 'was', label: String(year - 1), part: 1 }] : [])], title, ...(text ? { text } : {}), scale: { low: 0, high: Math.round((by === 'distance' ? most / longWay().metres : by === 'climb' ? inHeight(most) : most / 60) * 10) / 10 || 1, unit: by === 'distance' ? longWay().many : by === 'climb' ? inHeight(1) === 1 ? 'metres' : 'feet' : 'hours' } };
}
/** What it came to by the others, how many, and how many days in a row. */
function facts(o: Yeared, by: Measure): DeepFacts['items'] {
  const y = o.of.year, items: DeepFacts['items'] = []; if (y) { if (by !== 'distance' && y.dist > 0) items.push({ id: 'distance', value: distance(y.dist), label: 'in all' }); if (by !== 'climb' && y.ascent > 0) items.push({ id: 'climb', value: height(y.ascent), label: 'climbed' }); if (by !== 'time') { const t = yearFigures(y)[0]!; items.push({ id: 'time', value: `${t.value} ${t.label.startsWith('min') ? 'min' : 'h'}`, label: 'moving', said: `${t.value} ${t.label} moving` }); } const n = yearFigures(y).at(-1)!; items.push({ id: 'count', value: n.value, label: n.label }); }
  const row = rowSaid(o.yours?.totals, o.today); if (row) items.push({ id: 'row', value: String(o.yours!.totals!.row), label: 'days in a row', said: row }); return items;
}
/** This week and this month, the last five things they did, and their numbers. */
function yours(x: Yours, o: Yeared): Part[] {
  const t = x.totals, span = (which: 'week' | 'month'): Row => { const all = totalsOf(t!, which), n = all.at(-1); return { id: which, title: spanName(which, t!.on, o.today), detail: n ? [`${n.value} ${n.label}`, ...all.slice(0, -1).map((v) => v.value)].join(', ') : noneSaid(t!.sport) }; };
  return [...(t ? list('spans', [span('week'), span('month')], { title: 'What you’ve done' }) : []), ...list('five', x.five.map((b): Row => { const s = outingSaid(b, o.today, o.zone); return { id: b.id, title: b.title, detail: s.detail, ...(s.end ? { end: s.end } : {}), href: hrefTo(b.id) }; }), { title: 'The last five', end: { id: 'all-of', label: x.count ? 'All of them' : 'Activities', href: '/fitness/activities' } }),
    ...(x.count ? [tell('since', sinceSaid(x.count, x.first, o.today), { small: true })] : []), ...list('known', [{ id: 'numbers', title: x.numbers ? 'Your numbers' : 'Add what you know', detail: x.numbers || 'Your weight, FTP or heart rate, so effort’s measured against you', href: '/fitness/numbers' }])];
}
export function yearPaper(o: Yeared): Page {
  const { year, of, today } = o, can = countable(o), by = can.includes(o.by) ? o.by : can[0]!, d = chart(o, by), now = Number(today.slice(0, 4)), mine = year === now, y = of.year, out = y ? highlights(y, today, o.zone) : [], all = facts(o, by), x = o.yours;
  const first = mine && x && !x.count ? { acts: [{ id: 'connect', label: x.guest ? 'Add files' : 'Connect a watch or an app', href: '/fitness/sources' }, { id: 'record', label: 'Record one now', href: '/fitness/record' }] } : {};
  return { title: String(year), ...(mine ? { says: 'So far' } : {}), look: 'plain', up: { href: '/fitness/progress', label: 'Progress' }, ...(o.years.length > 1 ? { acts: [{ id: 'years', label: 'Other years', acts: o.years.map((n) => ({ id: `year:${n}`, label: String(n), on: n === year })) }] } : {}), parts: [...o.notes,
    ...(d ? [{ id: 'year', k: 'deep' as const, ...d, ...(can.length > 1 ? { pick: { id: 'by', label: 'What to count', on: by, items: BY.filter((b) => can.includes(b.id)) } } : {}) }] : [tell('none', `Nothing in ${year}`, { text: mine ? 'Your first ride or run of the year starts it.' : 'InFlite has nothing that you did that year.', ...first })]),
    ...(all.length ? [{ id: 'all', k: 'deepFacts' as const, across: 3 as const, items: all }] : []), ...list('out', out.map((h): Row => ({ id: h.title, title: h.title, detail: h.detail, end: h.end, ...(h.href ? { href: h.href } : {}) })), { fold: 'What stood out' }), ...list('give', y ? [{ id: 'share', title: 'Share a picture', press: 'share' }] : []), ...(x ? yours(x, o) : [])] };
}
