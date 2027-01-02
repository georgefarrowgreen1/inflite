// Explore (../screens/fitness/explore.tsx), as the app draws it from 14 on: any figure by week or month, and with a second one chosen, each ride as a dot of both. What's said and the sums are the web's own (explore-said.ts). Pure.
import { addDays, cap, dateName, inHeight, longWay, monthName } from '../parts/words.ts';
import { figuresKnown, overTime, together, type By, type FigureOf, type Line } from '../screens/fitness/explore-said.ts';
import type { Ridden } from '../screens/fitness/says.ts';
import { mondayOf } from '../screens/fitness/week.ts';
import { INK, dayFoot, monthsAlong, shareOf, tell } from './deep-bits.ts';
import { list } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Part } from './paper.ts';
import { STOPS, type Deep, type DeepStop } from './parts-deep.ts';

export interface Explored { all: Line[]; sport: Ridden; sports: readonly Ridden[]; /** what's in the address, as the web has it: show and by, or across and up */ query: Record<string, string | undefined>; today: string; /** the last day `all` covers */ known: string; notes: Part[] }
export interface Choice { id: string; label: string; on: boolean }
const SPORT: Record<Ridden, string> = { ride: 'Rides', run: 'Runs', swim: 'Swims' }, MOST = STOPS - 1, three = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;
/** Short, with what it's in: “310”, “158 km”, “1,240 m”. */
const brief = (f: FigureOf, v: number) => f.say(v).replace(/^load /, '').replace(/ (?:of climbing|for each beat|(?:beats|turns|steps|strokes) a minute)$/, '');
/** What its figures are in, for anyone the picture's read out to. */
const inWhat = (f: FigureOf): string => { const IN: Record<string, string> = { time: 'hours', distance: longWay().many, climb: inHeight(1) === 1 ? 'metres' : 'feet', work: 'kilojoules', power: 'watts', share: 'percent', beat: 'watts for each beat', heart: 'beats a minute' }; return IN[f.key] ?? (/ (\w+ a minute)$/.exec(f.say(1))?.[1] || f.name.toLowerCase()); };
/** Where the least and the most there are go, with room either side of them. */
function spanned(all: number[], least: number): (v: number) => number { const low = Math.min(...all), high = Math.max(...all), room = Math.max((high - low) * .12, (least - high + low) / 2), from = low - room, to = high + room; return (v) => three((v - from) / Math.max(1e-9, to - from)); }

function along(o: Explored, f: FigureOf, by: By): Deep | null {
  const t = overTime(o.all, f, by, o.today, o.known), known = t.points.flatMap((p) => typeof p.value === 'number' ? [p.value] : []); if (!known.some((v) => v)) return null; const n = t.points.length, at = (i: number) => three(i / (n - 1)), bars = t.kind === 'bar', most = Math.max(...known, f.least), line = spanned(known, f.least), low = Math.min(...known);
  const starts = t.points.map((_, i) => by === 'week' ? addDays(mondayOf(o.known), (i - n + 1) * 7) : monthOf(o.known, n - 1 - i)), stops = t.points.map((p, i): DeepStop => { const v = typeof p.value === 'number' ? p.value : null, word = v === null ? 'None' : brief(f, v), name = by === 'week' ? p.at : `${p.at}${starts[i]!.slice(0, 4) === o.today.slice(0, 4) ? '' : ` ${starts[i]!.slice(0, 4)}`}`; return { id: starts[i]!, at: at(i), values: [v === null ? null : bars ? shareOf(v, most) : line(v)], top: word, foot: by === 'week' ? dayFoot(starts[i]!) : monthName(starts[i]!).slice(0, 3), figs: [v === null ? '' : word], title: String(p.said), text: `${name}.`, said: `${name}. ${p.said}` }; });
  // (it opens at the last that's whole, if there was anything in it)
  const rest = [stops[n - 2]!, ...[...stops].reverse()].find((s) => s.values[0])!; delete rest.title; delete rest.text; const [title, way] = t.said.replace(/\.$/, '').split(', and ');
  return { mark: bars ? 'bars' : 'curve', name: `${f.name}, by ${by}`, inks: [INK.middle], stops, rest: rest.id, axis: by === 'week' ? monthsAlong(starts, at) : stops.filter((_, i) => i % 3 === 1).map((s) => ({ at: s.at, label: s.foot! })), figs: [{ id: 'it', label: f.name, ink: INK.middle }], title: title!, ...(way ? { text: `It’s ${way}.` } : {}), scale: bars ? { low: 0, high: Math.round(most * 100) / 100, unit: inWhat(f) } : { low: Math.round(low * 100) / 100, high: Math.round(Math.max(most, low + .01) * 100) / 100, unit: inWhat(f) } };
}
const monthOf = (day: string, back: number): string => { const m = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 - back; return `${Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}-01`; };
function both(o: Explored, x: FigureOf, y: FigureOf): Deep | null {
  const t = together(o.all, x, y, o.today); if (!t.dots.length) return null; const newest = [...t.dots].sort((a, b) => a.day < b.day ? 1 : -1).slice(0, MOST), keep = new Set(newest.map((d) => d.id)), dots = t.dots.filter((d) => keep.has(d.id)), xs = spanned(dots.map((d) => d.x), x.least), ys = spanned(dots.map((d) => d.y), y.least), names = new Map(o.all.map((a) => [a.id, a.title])), low = dots[0]!.x, high = dots.at(-1)!.x;
  const stops = dots.map((d): DeepStop => { const name = names.get(d.id) || 'Ride', day = dateName(d.day, o.today); return { id: d.id, at: xs(d.x), values: [ys(d.y)], top: dayFoot(d.day), figs: [brief(x, d.x), brief(y, d.y)], title: name, text: `${day}.`, said: `${name}, ${day}. ${d.said}`, href: `/fitness/activities/${encodeURIComponent(d.id)}`, open: name }; }), rest = stops.find((s) => s.id === newest[0]!.id)!; delete rest.title; delete rest.text;
  // (about two in three of them are within the band: it's how far they usually are from the line)
  const l = t.line, on = (v: number) => l ? l[2] === l[0] ? l[1] : l[1] + (l[3] - l[1]) * (v - l[0]) / (l[2] - l[0]) : 0, off = l ? Math.sqrt(t.dots.reduce((n, d) => n + (d.y - on(d.x)) ** 2, 0) / t.dots.length) : 0, a = xs(low), b = xs(high), back = (s: number) => b > a ? low + (high - low) * (s - a) / (b - a) : low, places = [0, .25, .5, .75, 1];
  const close = /go (closely|loosely) together: (.+)\.$/.exec(t.said), few = /^There (?:is|are) only/.test(t.said), ends = high > low ? [low, (low + high) / 2, high] : [low];
  return { mark: 'dots', name: `${y.name} against ${x.name.toLowerCase()}, ${dots.length} of them`, inks: [INK.middle], stops, rest: rest.id, axis: ends.map((v) => ({ at: xs(v), label: brief(x, v) })), figs: [{ id: 'x', label: x.name, bare: true }, { id: 'y', label: y.name, ink: INK.middle }], title: close ? `They go ${close[1]} together` : few ? 'Too few to say' : 'They hardly go together',
    text: `${close ? `${cap(close[2]!)}. That doesn’t say one is why.` : few ? t.said : 'What one does says little of the other.'}${dots.length < t.dots.length ? ` The newest ${dots.length} are drawn.` : ''}`, ...(l ? { usual: { low: places.map((p) => ys(on(back(p)) - off)), middle: places.map((p) => ys(on(back(p)))), high: places.map((p) => ys(on(back(p)) + off)) } } : {}), scale: { low: Math.round(Math.min(...dots.map((d) => d.y)) * 100) / 100, high: Math.round((Math.max(...dots.map((d) => d.y)) + .01) * 100) / 100, unit: inWhat(y) } };
}
/** The page, and what each of its two rows has to choose from. */
export function explorePaper(o: Explored): { paper: Page; choices: { show: Choice[]; with: Choice[] }; now: { show: string; with: string | null } } {
  const known = figuresKnown(o.all, o.sport), of = (k: string | undefined) => known.find((f) => f.key === k), up = of(o.query.up), pair = !!up && known.length > 1, first = (pair ? of(o.query.across) ?? of('time') : of(o.query.show) ?? of('load')) ?? known[0], second = pair && up !== first ? up : undefined, by: By = o.query.by === 'month' ? 'month' : 'week';
  const base = { title: 'Explore', look: 'plain' as const, up: { href: '/fitness/progress', label: 'Progress' }, ...(o.sports.length > 1 ? { acts: [{ id: 'sport', label: SPORT[o.sport], acts: o.sports.map((s) => ({ id: `sport:${s}`, label: SPORT[s], on: s === o.sport })) }] } : {}) };
  if (!first) return { choices: { show: [], with: [] }, now: { show: '', with: null }, paper: { ...base, parts: [...o.notes, tell('none', 'Nothing to look at yet', { text: `One ${o.sport} in the last 12 months, and its figures are here.`, acts: [{ id: 'sources', label: 'Where it comes from', href: '/fitness/sources' }] })] } };
  const d = second ? both(o, first, second) : along(o, first, by); return { now: { show: first.key, with: second?.key ?? null }, choices: { show: known.map((f) => ({ id: f.key, label: f.name, on: f === first })), with: known.filter((f) => f !== first).map((f) => ({ id: f.key, label: f.name, on: f === second })) },
    paper: { ...base, parts: [...o.notes, ...(second ? [] : [{ id: 'by', k: 'choose' as const, label: 'By week or month', items: [{ id: 'week', label: 'By week' }, { id: 'month', label: 'By month' }], on: by }]), d ? { id: 'explore', k: 'deep' as const, ...d } : second ? tell('none', 'Nothing has both', { text: 'Nothing in the last 12 months has the two of them.' }) : tell('none', by === 'week' ? 'Nothing in the last 26 weeks' : 'Nothing in the last 12 months', by === 'week' ? { text: 'By month goes back further.' } : {}),
      ...list('which', [{ id: 'show', title: second ? 'Along the bottom' : 'Showing', end: first.name, press: 'pick:show' }, ...(known.length > 1 ? [{ id: 'with', title: second ? 'Up the side' : 'Set against', end: second?.name ?? 'Nothing yet', press: 'pick:with' }] : [])])] } };
}
