// Everything they've done, for the app to draw: a month at a time, each as the shape it made (../screens/fitness/activities.tsx). The words and the sums are the web's own. Pure.
import type { FitActivity, FitBrief, Session, Sport } from '@inflite/contract';
import { ZONES } from '@inflite/fit';
import { minutesShort } from '@inflite/ui/more/written.ts';
import { pathOf } from '../parts/fit/path-of.ts';
import { drawnOf } from '../parts/fit/workout.ts';
import { cap, count, distance, lengthName, longWay, monthName, timeAt } from '../parts/words.ts';
import { foundSaid, hrefTo, latelyOf, rowSaid, sportOptions, whenSaid } from '../screens/fitness/done.ts';
import { list, quietly, wholeOf } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { Outing } from './parts-done.ts';
import { wayOf } from './path.ts';

export type Block = [wide: number, high: number, zone: number];
const two = (n: number) => Math.round(n * 100) / 100, glyphOf = (s: Sport) => s === 'ride' ? 'bike' : s === 'run' || s === 'walk' ? 'shoes' : 'fitness';

/* ---- the shape of one ---- */
/** The corners of its outline, across and down in turn. Nothing where there are too few to be a shape. */
export function cornersOf(shape: string | undefined): number[] | undefined {
  if (!shape) return; const out: number[] = []; for (const [, letter, rest] of wayOf(pathOf(shape)).matchAll(/([MLCZ])([^MLCZ]*)/g)) { const all = (rest!.match(/-?[\d.]+/g) ?? []).map(Number); if (letter === 'Z') out.push(...out.slice(0, 2)); else if (all.length > 1) out.push(...all.slice(-2)); } return out.length > 5 ? out : undefined;
}
const zoneAt = (share: number) => { const i = ZONES.findIndex((z) => share <= z.top); return i < 0 ? ZONES.length : i + 1; }, most = <T>(all: T[], n: number) => all.length > n ? null : all;
/** As the session it was asked it to be. */
export function askedOf(w: Pick<Session['workout'], 'sport' | 'steps'>): Block[] | null {
  const steps = drawnOf(w), hard = Math.max(.01, ...steps.map((s) => (s.from + s.to) / 2)); return steps.length ? most(steps.map((s): Block => [two(s.minutes), two(Math.max(.12, (s.from + s.to) / 2 / hard)), s.level]), 60) : null;
}
/** As it was ridden: a lap to a block, by its power. Null for one with no laps, or none with any. */
export function lapsAs(a: Pick<FitActivity, 'laps' | 'sums'>): Block[] | null {
  const ftp = a.sums.by?.ftp ?? a.sums.ftp, laps = a.laps.filter((l) => l.secs > 0), hard = Math.max(0, ...laps.map((l) => l.avgPwr ?? 0)); return laps.length < 2 || !hard || !ftp ? null : most(laps.map((l): Block => [two(l.secs / 60), two(Math.max(.12, (l.avgPwr ?? 0) / hard)), zoneAt((l.avgPwr ?? 0) / ftp)]), 60);
}

/* ---- the months ---- */
export interface Month { key: string; all: FitBrief[]; /** all of it's here */ whole: boolean }
/** `more`: there are older ones that haven't come, so the last month here may not be whole. */
export function monthsOf(all: FitBrief[], more: boolean): Month[] {
  const by = new Map<string, FitBrief[]>(); for (const b of all) { const m = b.day.slice(0, 7); (by.get(m) ?? by.set(m, []).get(m)!).push(b); } const keys = [...by.keys()].sort().reverse(); return keys.map((key, i) => ({ key, all: by.get(key)!, whole: !more || i < keys.length - 1 }));
}
const nameOf = (key: string, today: string) => `${monthName(`${key}-01`)}${key.slice(0, 4) === today.slice(0, 4) ? '' : ` ${key.slice(0, 4)}`}`;
/** "9 times out, 312 km", or shorter beside a month's name */
export function monthSaid(m: Month, short = false): string { const n = m.all.length, far = m.all.reduce((s, b) => s + (b.distance ?? 0), 0), long = m.all.reduce((s, b) => s + b.minutes, 0); return !m.whole ? '' : [short ? `${n} out` : n === 1 ? 'Out once' : `${count(n, 'time')} out`, far ? distance(far) : lengthName(long)].join(', '); }
/** The longest of them that has a shape to show: the longest of all, where none has. */
export const biggestOf = (all: FitBrief[]): FitBrief | undefined => { const some = all.filter((b) => b.shape); return (some.length ? some : all).reduce<FitBrief | undefined>((a, b) => !a || b.minutes > a.minutes ? b : a, undefined); };
/** Its own length to a tenth, or how long it took where it went nowhere: "86.4" and "km", "52 min" */
export function figureOf(b: Pick<FitBrief, 'distance' | 'minutes' | 'indoor'>): { value: string; unit?: string } { const n = (b.distance ?? 0) / longWay().metres; return !b.indoor && n >= .05 ? { value: n < 99.95 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n).toLocaleString('en-GB'), unit: longWay().one === 'km' ? 'km' : longWay().many } : { value: minutesShort(b.minutes) }; }
export function outingOf(b: FitBrief, o: { today: string; zone: string; shared: boolean; blocks?: Block[] }): Outing {
  const f = figureOf(b), shape = b.indoor ? undefined : cornersOf(b.shape), rec = b.records[0];
  return { id: b.id, href: hrefTo(b.id), title: b.title, sort: b.sport, glyph: glyphOf(b.sport), ...f, says: [cap(whenSaid(b.day, o.today)), timeAt(o.zone, b.starts), b.distance && distance(b.distance), lengthName(b.minutes), b.load && `load ${b.load}`, rec && `${rec.charAt(0).toLowerCase()}${rec.slice(1)}`, o.shared && 'shared'].filter(Boolean).join(', '), ...(shape ? { shape } : o.blocks?.length ? { blocks: o.blocks } : {}), ...(rec ? { mark: 'flag' } : o.shared ? { mark: 'people' } : {}) };
}

/** Finished here, and not in InFlite yet. `detail`: when it was, and how long. */
export interface Waiter { id: string; name: string; item: string | null; say: string | null; detail: string }
export interface Asked {
  /** it draws every page (`whole()`): what there's no room for begins again further back, and not on the web's own page */ opens?: boolean; /** it has begun further back than the newest */ back?: boolean;
  months: Month[]; /** how many of them are shown */ most: number; /** there's more than what's here */ more: boolean; busy: boolean; /** older ones couldn't be asked for */ stuck: string;
  finding: boolean; sport: Sport | 'all'; year: string; years: string[]; q: string; /** what's typed, before it's looked for */ typed: string; /** how many there are, of what's looked for */ count?: number; /** only what's on this device */ here: boolean;
  shared: ReadonlySet<string>; blocks: ReadonlyMap<string, Block[]>; sending: Waiter[]; hand: FitBrief[]; bringing: string; /** what it comes from, for one with nothing yet */ from: string[]; offers: string[]; guest: boolean; online: boolean; today: string; zone: string; notes: Part[]; at: string;
}
/** (a paper has a size it may be: past this, the rest is a year at a time) */
const ROOM = 200_000;
const ADD: Act = { id: 'add', label: 'Add', glyph: 'plus', acts: [{ id: 'files', label: 'A file', glyph: 'file' }, { id: 'hand', label: 'Something you didn’t record', glyph: 'edit' }, { id: 'record', label: 'Record one', glyph: 'record', href: '/fitness/record' }] };
export function outingsPaper(a: Asked): Page {
  const { today, zone } = a, narrowed = a.sport !== 'all' || a.year !== 'all' || !!a.q, open = a.finding || narrowed, all = a.months.flatMap((m) => m.all), none = !all.length && !a.sending.length && !a.hand.length, up = { href: '/fitness', label: 'Fitness' };
  const row = (b: FitBrief): Row => { const s = rowSaid(b, today, zone); return { id: `hand:${b.id}`, title: b.title, detail: s.detail, glyph: glyphOf(b.sport), href: hrefTo(b.id) }; };
  if (none && !narrowed && !a.finding) return { title: 'Nothing here yet', says: a.from.length ? `What you do comes here from ${a.from.join(' and ')}, soon after you’ve finished.` : a.guest ? 'What you ride, run and swim is kept here.' : 'What you ride, run and swim comes here by itself from a watch or a bike computer.', look: 'plain', up, acts: [ADD], parts: [...a.notes, { id: 'begin', k: 'acts', acts: [...a.offers.map((n, i): Act => ({ id: `connect:${i}`, label: `Connect ${n}`, href: '/fitness/sources', ...(!i && !a.from.length ? { kind: 'go' } : {}) })), { id: 'files', label: 'Add a file', glyph: 'file' }, { id: 'record', label: 'Record one', glyph: 'record', href: '/fitness/record' }] }, ...quietly('bringing', a.bringing)] };
  const find: Part[] = !open ? [] : [{ id: 'find', k: 'input', kind: 'search', label: 'Find one by its name', value: a.typed }, { id: 'sport', k: 'pick', label: 'Sport', on: a.sport, items: sportOptions.map((s) => ({ id: s.value, label: s.label })) }, { id: 'year', k: 'pick', label: 'Year', on: a.year, items: [{ id: 'all', label: 'Every year' }, ...a.years.map((y) => ({ id: y, label: y }))] }];
  const shown: Part[] = []; let room = ROOM, full = false; for (const m of a.months.slice(0, a.most)) {
    const big = m.all.length ? biggestOf(m.all) : undefined, first = !shown.length && !narrowed, part: Part = { id: `month:${m.key}`, k: 'outings', ...(first ? {} : { title: nameOf(m.key, today), ...(monthSaid(m, true) ? { says: monthSaid(m, true) } : {}) }), ...(big ? { big: big.id } : {}), items: m.all.map((b) => outingOf(b, { today, zone, shared: a.shared.has(b.id), ...(a.blocks.get(b.id) ? { blocks: a.blocks.get(b.id)! } : {}) })) };
    const size = new TextEncoder().encode(JSON.stringify(part)).length; if (size > room) { full = true; break; } room -= size; shown.push(part);
  }
  const top = a.months[0], late = !narrowed && !a.back ? latelyOf(all, today, a.more) : null, on = !full && (a.more || a.months.length > a.most), sport = a.sport;
  return { title: narrowed ? foundSaid(a.count ?? all.length, sport) : top ? nameOf(top.key, today) : 'Activities', ...((s) => s ? { says: s } : {})(narrowed ? [a.q && `“${a.q}”`, a.year !== 'all' && a.year].filter(Boolean).join(', ') : top ? monthSaid(top) : ''), look: 'plain', up, acts: [{ id: 'look', label: open ? 'Show everything' : 'Find one', glyph: open ? 'close' : 'search' }, ADD], ...(a.finding ? { focus: 'find' } : {}),
    parts: [...a.notes, ...find, ...(a.back ? list('newest', [{ id: 'newest', title: 'Back to the newest', glyph: 'up', press: 'newest' }]) : []), ...quietly('here', a.here && 'There’s no connection, so this is only what’s on this device.'),
      ...list('sending', a.sending.map((s): Row => ({ id: s.id, title: s.name, detail: s.say ?? s.detail, glyph: s.item ? 'fitness' : 'file', ...(s.item ? { href: hrefTo(s.item) } : {}), ...(s.say ? { tone: 'late', acts: [{ id: `again:${s.id}`, label: 'Try again' }, { id: `copy:${s.id}`, label: 'Download it' }, { id: `drop:${s.id}`, label: 'Throw it away', kind: 'danger', sure: { title: 'Throw it away?', detail: `“${s.name}” isn’t in InFlite, so this may be the only copy of it. Once it’s gone it can’t be put back.`, label: 'Throw it away' } }] } : a.online ? { end: 'Sending' } : {}) })), { title: 'Waiting to send' }),
      ...list('hand', a.hand.map(row), { title: 'Not in InFlite yet' }), ...quietly('bringing', a.bringing),
      ...(!all.length && narrowed ? [{ id: 'none', k: 'none', title: a.q ? `Nothing matches “${a.q}”` : `${foundSaid(0, sport)}${a.year === 'all' ? '' : ` in ${a.year}`}`, glyph: 'search', acts: [{ id: 'all', label: 'Show everything' }] } satisfies Part] : []),
      ...shown.slice(0, 1), ...quietly('late', late && `The last four weeks: ${late.figures.map(([v, n]) => n === 'load' ? `load ${v}` : v).join(', ')}${late.figures.length ? '. ' : ''}${late.said}`), ...shown.slice(1),
      ...(on && !a.stuck ? [{ id: 'onward', k: 'onward', act: { id: 'more', label: 'Show more', ...(a.busy ? { off: true } : {}) } } satisfies Part] : []), /* (it asks for itself, so not where that's just failed) */ ...quietly('stuck', a.stuck), ...(on && a.stuck ? [{ id: 'more:again', k: 'acts', acts: [{ id: 'more', label: 'Try again' }] } satisfies Part] : []), ...(full ? list('rest', [{ id: 'rest', title: 'Everything before that', glyph: 'list', ...(a.opens ? { press: `rest:${a.months[shown.length]!.key}` } : { href: wholeOf(a.at) }) }]) : [])] };
}
