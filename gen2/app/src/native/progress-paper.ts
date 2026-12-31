// How it's going, for the app to draw: this year against the last, the best they've done at each length, what that's come to, and the ways on (../screens/fitness/progress.tsx). The words and the sums are the web's own. Pure.
import type { AnswerOf } from '@inflite/contract';
import { addDays, cap, dateName, daysFrom, inHeight, longWay, monthName } from '../parts/words.ts';
import { hrefTo } from '../screens/fitness/done.ts';
import { chartOf, curveOf, heatOf, heatSaid, inForce, nightPoints, nightSaid, nightsKnown, raceSaid, spanOf, storyOf, tilesOf, LENGTHS, type Got, type Length, type Measured, type Records, type Ridden, type Way } from '../screens/fitness/says.ts';
import { list, quietly } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part } from './paper.ts';

export type Figure = Pick<AnswerOf<'fitness.figures'>['activities'][number], 'day' | 'minutes' | 'distance' | 'climb'>;
export type Measure = 'distance' | 'time' | 'climb';
export const isMeasure = (s: string | undefined): s is Measure => s === 'distance' || s === 'time' || s === 'climb';
const MEASURES: { id: Measure; label: string }[] = [{ id: 'distance', label: 'Distance' }, { id: 'time', label: 'Time' }, { id: 'climb', label: 'Climbing' }];
const three = (n: number) => Math.round(n * 1000) / 1000, whole = (n: number) => Math.round(n).toLocaleString('en-GB');
/** An answer has this many at most, the newest: with that many, some may be missing from its beginning. */
const FULL = 2000, /** days from one place to the next */ EACH = 3;

/* ---- this year against last ---- */
const unitOf = (by: Measure) => by === 'distance' ? longWay().one === 'km' ? 'km' : longWay().many : by === 'time' ? 'hours' : longWay().one === 'km' ? 'm' : 'ft';
const muchOf = (f: Figure, by: Measure) => by === 'distance' ? (f.distance ?? 0) / longWay().metres : by === 'time' ? f.minutes / 60 : inHeight(f.climb ?? 0);
/** How much there'd been by the end of each of these days, whichever year they're of. */
function risen(all: Figure[], by: Measure, days: string[]): number[] { const some = [...all].sort((a, b) => a.day < b.day ? -1 : 1); let i = 0, sum = 0; return days.map((d) => { for (; i < some.length && some[i]!.day.slice(5) <= d; i++) sum += muchOf(some[i]!, by); return sum; }); }
export interface Against { title: string; part: Extract<Part, { k: 'years' }> }
export function yearsOf(now: Figure[], last: Figure[] | null, by: Measure, today: string): Against | null {
  if (!now.length || now.length >= FULL) return null; const year = today.slice(0, 4), first = `${year}-01-01`, n = daysFrom(first, `${year}-12-31`) + 1, at = daysFrom(first, today), days = Array.from({ length: n }, (_, i) => i).filter((i) => (i - at) % EACH === 0).map((i) => addDays(first, i)), on = days.indexOf(today), md = days.map((d) => d.slice(5));
  const before = last?.length && last.length < FULL ? last : null, a = risen(now, by, md), b = before ? risen(before, by, md) : null, most = Math.max(1e-6, ...a, ...b ?? []), unit = unitOf(by), had = Number(year) - 1;
  // (from the figures as they're read, so that the one's always the difference of the other two)
  const apart = (i: number) => Math.round(a[i]!) - Math.round(b![i]!), signed = (d: number) => d > 0 ? `+${whole(d)}` : d < 0 ? `−${whole(-d)}` : '0', by1 = b ? apart(on) : 0, name = (i: number) => i === on ? 'Today' : dateName(days[i]!, today);
  const items = days.map((_, i) => i <= on ? { label: name(i), value: b ? signed(apart(i)) : whole(a[i]!), unit, detail: b ? `${whole(a[i]!)}, and ${whole(b[i]!)} last year` : 'so far', a: three(a[i]! / most), b: b ? three(b[i]! / most) : null } : { label: name(i), value: b ? whole(b[i]!) : '', unit: b ? unit : '', detail: b ? 'by then last year' : 'Still to come', a: null, b: b ? three(b[i]! / most) : null });
  const span = daysFrom(days[0]!, days.at(-1)!), ticks = ['01', '04', '07', '10'].flatMap((m) => { const d = daysFrom(days[0]!, `${year}-${m}-01`) / span; return d >= -.01 && d <= 1 ? [{ label: monthName(`${year}-${m}-01`).slice(0, 3), at: three(Math.max(0, d)) }] : []; }), title = !b ? `${year} so far` : by1 > 0 ? 'Ahead of last year' : by1 < 0 ? 'Behind last year' : 'Level with last year', it = items[on]!;
  return { title, part: { id: 'years', k: 'years', says: `${title}. ${whole(a[on]!)} ${unit} so far${b ? `, and ${whole(b[on]!)} by this day in ${had}` : ''}.`, value: it.value, unit, ...(b ? { detail: it.detail } : {}), on, items, ticks, choose: { label: 'What to count', items: MEASURES, on: by } } };
}

/* ---- the best at each length ---- */
/** Those that are drawn, of all there are: the picture has room for a few names under it. */
export const DRAWN: Record<Ridden, number[]> = { ride: [5, 30, 60, 300, 1200, 3600], run: [1000, 1609, 5000, 10_000, 21_097, 42_195], swim: [100, 400, 750, 1500, 3000] };
const SPAN: Record<Length, string> = { '6w': 'last six weeks', '3m': 'last three months', '6m': 'last six months', '12m': 'the last year' }, FAR = { label: 'How far back', items: LENGTHS.map(({ value, label }) => ({ id: value, label })) };
export function effortsOf(got: Pick<Got, 'curve' | 'before'>, sport: Ridden, records: Records | undefined, over: Length, today: string): Part[] {
  const some = got.curve.filter((b) => DRAWN[sport].includes(b.at) && b.value > 0).sort((a, b) => a.at - b.at); if (some.length < 2) return []; const c = curveOf(some, got.before, sport, today), up = c.points.map((p) => p.value ?? 0), low = Math.min(...up), high = Math.max(...up), log = (n: number) => Math.log(n / some[0]!.at) / Math.log(some.at(-1)!.at / some[0]!.at), from = spanOf(over, today).from;
  // (new: it's their best ever, it was done in this time, and there was one before it to beat)
  const fresh = some.map((b) => !!records?.bests.some((r) => r.at === b.at && r.id === b.id && r.day >= from && r.before !== undefined)), newest = some.reduce((k, b, i) => fresh[i] && (k < 0 || b.day >= some[k]!.day) ? i : k, -1), tick = (i: number) => String(c.points[i]!.tick ?? c.rows[i]!.name).replace(' min', ' m');
  return [{ id: 'efforts', k: 'efforts', title: 'Your best efforts', detail: SPAN[over], says: c.said || `Your best at each length in ${SPAN[over].replace('last', 'the last').replace('the the', 'the')}`, on: newest >= 0 ? newest : some.length - 1, choose: { ...FAR, on: over },
    items: some.map((b, i) => ({ label: tick(i), value: `${c.rows[i]!.value}${fresh[i] ? ', new' : ''}`, says: `${c.rows[i]!.name}: ${c.points[i]!.said}, ${dateName(b.day, today)}`, at: three(log(b.at)), part: three((up[i]! - low) / Math.max(1e-9, high - low)), ...(fresh[i] ? { fresh: true as const } : {}), href: hrefTo(b.id) })) }];
}

/* ---- the rest ---- */
export interface Nights { of: AnswerOf<'fitness.nights'>; /** the first day asked for */ from: string; what: Measured }
function nightsPart({ of, from, what: wanted }: Nights, today: string): Part[] {
  const all = nightsKnown(of.nights), what = all.find((x) => x.value === wanted) ?? all[0]; if (!what) return list('nights', [{ id: 'nights', title: 'No nights yet', detail: 'Wear a Garmin or an Apple Watch to bed, and how you’ve slept is here', glyph: 'moon', href: '/fitness/sources' }], { title: 'Nights' });
  const start = of.nights.reduce((a, n) => n.day < a ? n.day : a, today), points = nightPoints(of.nights, what.value, start > from ? start : from, today), known = points.flatMap((p) => typeof p.value === 'number' ? [p.value] : []), usual = what.value === 'minutes' ? undefined : of.usual[what.value], ends = [...known, ...usual ?? []], low = Math.min(...ends), high = Math.max(...ends), room = Math.max((high - low) * .15, high * .02), at = (n: number) => three((n - low + room) / (high - low + room * 2)), now = points.findLastIndex((p) => p.value !== null), said = nightSaid(of.nights, what.value, of.usual); /* (just after midnight, all there was may be from before the first of these) */ if (now < 0) return [];
  return [{ id: 'nights', k: 'dots', title: what.name, value: String(points[now]!.said ?? '').replace(/ beats? a minute$/, ''), detail: said, says: `${what.name}. ${said}`, ...(usual ? { low: at(usual[0]), high: at(usual[1]) } : {}), href: '/fitness/progress/heart', items: points.map((p, i) => ({ label: String(p.at), value: p.said ?? '', part: typeof p.value === 'number' ? at(p.value) : null, ...(i === now ? { on: true } : {}) })) }, ...(all.length > 1 ? [{ id: 'nights:by', k: 'choose', label: 'What to show of your nights', items: all.map((x) => ({ id: x.value, label: x.label })), on: what.value } satisfies Part] : [])];
}
export interface Asked { got: Got; over: Length; sport: Ridden; /** the bests of its sport, where that isn't what `got` has */ curve: Pick<Got, 'curve' | 'before'>; records?: Records; now: Figure[]; last: Figure[] | null; by: Measure; days: Got['days'] | null; nights: Nights | null; race: { name: string; day: string } | null; doors: Way[]; today: string; notes: Part[] }
const GLYPHS: Record<string, string> = { good: 'check', info: 'gauge', warn: 'alert', bad: 'alert' }, UP = { href: '/fitness', label: 'Fitness' }, WEEKS = 26;
const DOORS: [RegExp, string][] = [[/show=records/, 'flag'], [/power$/, 'fitness'], [/heart$/, 'heart'], [/training$/, 'list'], [/engine$/, 'gauge'], [/explore$/, 'search'], [/year/, 'calendar']];
/** (as many as there's any use drawing: every other one of a year) */
const thin = <T>(all: T[], most = 120): T[] => { const each = Math.ceil(all.length / most); return all.filter((_, i) => (all.length - 1 - i) % each === 0); };
export function fitnessLine(a: Pick<Asked, 'got' | 'over' | 'race' | 'today'>): Part[] {
  const { got, today } = a, last = got.days.at(-1), first = got.days[0]; if (!last || !first || got.days.length < 2) return []; const story = storyOf({ ...got, today, length: a.over }), been = thin(got.days), ahead = thin(got.ahead, 28), end = got.ahead.at(-1), c = chartOf({ ...got, today, race: a.race });
  return [{ id: 'fitness', k: 'line', title: 'Fitness', value: String(Math.round(last.fitness)), detail: story, points: [...been, ...ahead].map((d) => d.fitness), says: `${c.points[c.first]?.said ?? ''}. ${story}`, ends: [cap(dateName(first.day, today)), end ? dateName(end.day, today) : 'Today'], ...(ahead.length ? { ahead: been.length } : {}) }];
}
export function progressPaper(a: Asked): Page {
  const { got, today, over } = a, y = yearsOf(a.now, a.last, a.by, today), tiles = tilesOf(got, today, over), h = a.days?.length ? heatOf(a.days, today, WEEKS) : null, heavy = inForce(got.numbers, 'weight', today), ftp = inForce(got.numbers, 'ftp', today), far: Act = { id: 'far', label: FAR.label, glyph: 'eye', acts: LENGTHS.map(({ value, label }) => ({ id: `far:${value}`, label, ...(value === over ? { glyph: 'check' } : {}) })) }, race = raceSaid({ ...got, race: a.race, today });
  return { title: y?.title ?? (a.now.length ? 'Progress' : `Nothing yet in ${today.slice(0, 4)}`), look: 'plain', up: UP, acts: [far], parts: [
    ...a.notes, ...(y ? [y.part] : []), ...effortsOf(a.curve, a.sport, a.records, over, today),
    ...(got.days.length ? [...fitnessLine(a), ...quietly('race', race), ...(tiles.length ? [{ id: 'figures', k: 'figures', items: tiles.map((t) => ({ label: t.label, value: t.value })) } satisfies Part] : []), ...(ftp && !heavy ? list('weight', [{ id: 'weight', title: 'Add your weight to see your power for it', glyph: 'gauge', href: '/fitness/numbers' }]) : [])] : quietly('nothing', over === '12m' ? 'You haven’t recorded anything in the last year.' : 'Nothing in this time. Look further back to see what there is.')),
    ...list('says', got.says.map((s) => ({ id: s.title, title: s.title, detail: s.body, glyph: GLYPHS[s.tone] ?? 'gauge' })), { title: 'What stands out' }),
    ...(h ? [{ id: 'days', k: 'squares', title: 'Every day', detail: heatSaid(a.days!, today, WEEKS), says: `Every day for ${WEEKS} weeks. ${heatSaid(a.days!, today, WEEKS)}`, weeks: h.weeks.map((w) => w.map((d) => ({ level: d.level, says: d.said }))), ticks: h.ticks } satisfies Part] : []),
    ...(a.nights ? nightsPart(a.nights, today) : []), ...list('doors', a.doors.map((d) => ({ id: d.href, title: d.title, detail: d.detail, href: d.href, glyph: DOORS.find(([re]) => re.test(d.href))?.[1] ?? 'fitness' })), { title: 'Look closer' }),
  ] };
}
