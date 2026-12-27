// What Explore says, and the sums behind it: any of the figures of what's been done, by week or month, and how two of them go together. Pure.
import type { AnswerOf, Sport } from '@inflite/contract';
import type { Dot, ReadPoint } from '@inflite/ui';
import { linear } from '@inflite/fit';
import { LOCALE, addDays, cap, dateName, distance, height, inHeight, lengthName, longWay, monthName } from '../../parts/words.ts';
import { mondayOf, weekName } from './week.ts';

export type Line = AnswerOf<'fitness.figures'>['activities'][number];
/** One that's added up (time, say) or averaged (power). `of` is in the units it's drawn in; `say` is a whole phrase, and `side` is short, for beside a chart. */
export interface FigureOf { key: string; name: string; adds: boolean; of: (a: Line) => number | undefined; say: (n: number) => string; side: (n: number) => string; /** the least a chart of it covers, so that a little doesn't look like a lot */ least: number }
const whole = (n: number) => Math.round(n).toLocaleString(LOCALE), some = (n: number | undefined, f = (x: number) => x) => n === undefined ? undefined : f(n);
const figures = (sport: Sport): FigureOf[] => [
  { key: 'load', name: 'Load', adds: true, of: (a) => a.load, say: (n) => `load ${whole(n)}`, side: whole, least: 10 },
  { key: 'time', name: 'Time', adds: true, of: (a) => a.minutes / 60, say: (n) => lengthName(n * 60), side: (n) => `${+n.toFixed(1)} h`, least: 1 },
  { key: 'distance', name: 'Distance', adds: true, of: (a) => some(a.distance, (m) => m / longWay().metres), say: (n) => distance(n * longWay().metres), side: whole, least: 5 },
  { key: 'climb', name: 'Climbing', adds: true, of: (a) => some(a.climb, (m) => inHeight(m)), say: (n) => `${height(n / inHeight(1))} of climbing`, side: whole, least: 50 },
  { key: 'work', name: 'Work', adds: true, of: (a) => a.work, say: (n) => `${whole(n)} kJ`, side: whole, least: 100 },
  { key: 'power', name: 'Normalised power', adds: false, of: (a) => a.power, say: (n) => `${whole(n)} W`, side: whole, least: 30 },
  { key: 'share', name: 'Intensity', adds: false, of: (a) => some(a.share, (x) => x * 100), say: (n) => `${whole(n)}%`, side: (n) => `${whole(n)}%`, least: 20 },
  { key: 'beat', name: 'Power for each heartbeat', adds: false, of: (a) => a.power && a.heart ? a.power / a.heart : undefined, say: (n) => `${n.toFixed(2)} W for each beat`, side: (n) => n.toFixed(1), least: .4 },
  { key: 'heart', name: 'Heart rate', adds: false, of: (a) => a.heart, say: (n) => `${whole(n)} beats a minute`, side: whole, least: 20 },
  { key: 'cadence', name: 'Cadence', adds: false, of: (a) => a.cadence, say: (n) => `${whole(n)} ${sport === 'run' || sport === 'walk' ? 'steps' : sport === 'ride' ? 'turns' : 'strokes'} a minute`, side: whole, least: 20 },
];
export const figureOf = (key: string | undefined, sport: Sport): FigureOf | undefined => figures(sport).find((f) => f.key === key);
/** Those there's anything of. */
export const figuresKnown = (all: Line[], sport: Sport): FigureOf[] => figures(sport).filter((f) => all.some((a) => (f.of(a) ?? 0) > 0));

export type By = 'week' | 'month'; const WEEKS = 26, MONTHS = 12, FEW = 8;
const NAMES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'], monthBack = (day: string, n: number) => { const m = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 - n; return `${Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}-01`; };
/** Twelve months, this one among them. It's what both halves of the page are drawn from. */
export const spanFor = (today: string) => ({ from: monthBack(today, MONTHS - 1), to: addDays(today, 1) });

export interface OverTime { points: ReadPoint[]; kind: 'bar' | 'line'; first: number; said: string }
/** A figure, a week or a month at a time. A week with nothing done in it is nought of what's added up, and a gap in what's averaged. One with something done that hasn't the figure
 *  is a gap in both. `known` is the last day the answer covers: with no connection that's before today, and it ends there. */
export function overTime(all: Line[], f: FigureOf, by: By, today: string, known = today): OverTime {
  const n = by === 'week' ? WEEKS : MONTHS, starts = Array.from({ length: n }, (_, i) => by === 'week' ? addDays(mondayOf(known), (i - n + 1) * 7) : monthBack(known, n - 1 - i)), began = all.reduce((a, b) => b.day < a ? b.day : a, '9999'), key = (day: string) => by === 'week' ? mondayOf(day) : `${day.slice(0, 7)}-01`, out = new Set(all.map((a) => key(a.day))), far = key(known) === key(today) ? ' so far' : ` up to ${dateName(known, today)}`;
  const had = new Map<string, number[]>(); for (const a of all) { const v = f.of(a); if (v !== undefined) had.set(key(a.day), [...had.get(key(a.day)) ?? [], v]); }
  const values = starts.map((s) => { const its = had.get(s), sum = its?.reduce((a, b) => a + b, 0) ?? 0; return !all.length || s < key(began) ? null : its ? f.adds ? sum : sum / its.length : f.adds && !out.has(s) ? 0 : null; });
  const points = starts.map((s, i): ReadPoint => { const v = values[i]!, last = i === n - 1; return { at: by === 'week' ? weekName(s, today) : monthName(s), value: v, said: v !== null && had.has(s) ? `${cap(f.say(v))}${last ? far : ''}` : out.has(s) ? `Done, but with no ${f.name.charAt(0).toLowerCase()}${f.name.slice(1)} recorded` : 'Nothing recorded', tick: by === 'month' ? monthName(s).slice(0, 3) : (i ? s.slice(0, 7) !== starts[i - 1]!.slice(0, 7) : /* (with room before the next) */ s.slice(0, 7) === starts[3]!.slice(0, 7)) ? monthName(s).slice(0, 3) : undefined }; });
  return { points, kind: f.adds ? 'bar' : 'line', first: n - 1, said: saidOf(values, f, by, far) };
}
/** Of the whole ones: the last isn't over yet. */
function saidOf(values: (number | null)[], f: FigureOf, by: By, far: string): string {
  const now = values.at(-1), done = values.slice(0, -1).flatMap((v, i) => v === null ? [] : [[i, v] as const]), mean = done.reduce((a, [, v]) => a + v, 0) / done.length; if (!done.length) return now ? `${cap(f.say(now))}${far}${far === ' so far' ? ` this ${by}` : ''}.` : ''; if (done.length === 1) return `${cap(f.say(mean))} in the one ${by} there is so far.`;
  const fit = linear(done.map(([i]) => i), done.map(([, v]) => v)), by_ = fit ? fit.b * (done.at(-1)![0] - done[0]![0]) : 0, least = f.adds ? mean * .15 : mean * .03;
  return `${cap(f.say(mean))} ${f.adds ? `in a usual ${by}` : 'on average'}${done.length < 4 ? '' : `, and ${by_ > least ? 'rising' : by_ < -least ? 'falling' : 'holding steady'}`}.`;
}

export interface Together { /** the least across first */ dots: (Dot & { id: string; day: string })[]; /** through the middle of them: from, and to */ line?: [number, number, number, number]; said: string }
export function together(all: Line[], across: FigureOf, up: FigureOf, today: string): Together {
  const dots = all.flatMap((a) => { const x = across.of(a), y = up.of(a); return x === undefined || y === undefined ? [] : [{ id: a.id, day: a.day, x, y, at: `${a.title}, ${dateName(a.day, today)}`, said: `${cap(across.say(x))}, ${up.say(y)}` }]; }).sort((a, b) => a.x - b.x || a.y - b.y);
  if (!dots.length) return { dots, said: '' }; const names = `${across.name} and ${up.name.charAt(0).toLowerCase()}${up.name.slice(1)}`; if (dots.length < FEW) return { dots, said: `There ${dots.length === 1 ? 'is' : 'are'} only ${NAMES[dots.length]} with both, which is too few to say how they go together.` };
  const fit = linear(dots.map((d) => d.x), dots.map((d) => d.y)), r = fit && dots.some((d) => d.y !== dots[0]!.y) ? Math.sqrt(fit.r2) : 0; if (!fit || r <= .4) return { dots, said: `${names} hardly go together.` };
  const [from, to] = [dots[0]!.x, dots.at(-1)!.x], on = (x: number) => fit.a + fit.b * x; return { dots, line: [from, on(from), to, on(to)], said: `${names} go ${r > .7 ? 'closely' : 'loosely'} together: as one goes up, ${fit.b > 0 ? 'so does the other' : 'the other comes down'}.` };
}
