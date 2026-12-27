// What the Heart page says, and the sums behind it. Pure.
import type { AnswerOf, Fitness } from '@inflite/contract';
import type { ReadPoint } from '@inflite/ui';

export type Heart = AnswerOf<'fitness.heart'>;
const clock = (q: number) => `${String(Math.floor(q / 4) % 24).padStart(2, '0')}:${String(q % 4 * 15).padStart(2, '0')}`, whole = Math.round;
/** The day in quarters of an hour, with a gap wherever the watch was off. Up to the last there is of today, and all of any other day. */
export function beatPoints(d: Pick<Heart, 'beats'>): ReadPoint[] {
  const by = new Map(d.beats.map((b) => [b[0], b])); return Array.from({ length: 96 }, (_, q) => { const b = by.get(q); return { at: `${clock(q)} to ${clock(q + 1)}`, value: b ? b[3] : null, said: !b ? 'No reading' : whole(b[2]) === whole(b[4]) ? `${whole(b[3])} a minute` : `${whole(b[3])} a minute, from ${whole(b[2])} to ${whole(b[4])}`, tick: q % 24 === 0 ? clock(q) : undefined }; });
}
export const daySaid = (d: Pick<Heart, 'beats'>): string => { if (!d.beats.length) return ''; const low = d.beats.reduce((a, b) => Math.min(a, b[2]), 999), high = d.beats.reduce((a, b) => Math.max(a, b[4]), 0); return `From ${whole(low)} to ${whole(high)} beats a minute.`; };
/** How variable it was, when it was last read that day. */
export const hrvSaid = (all: Heart['hrv']): string => { const last = all.at(-1); return last ? `Variability was last ${whole(last[1])} ms, at ${String(Math.floor(last[0] / 60)).padStart(2, '0')}:${String(last[0] % 60).padStart(2, '0')}.` : ''; };
export interface HeartRow { name: string; value: string; detail: string; is: 'usual' | 'off' | 'new' }
/** The three that say most, each against what's usual for them. How fast it beat asleep and at rest are better low, and variability is better high: so only one way is out of the ordinary in a way that matters. */
export function heartRows(d: Pick<Heart, 'night' | 'usual'>): HeartRow[] {
  const one = (name: string, v: number | undefined, range: [number, number] | undefined, unit: string, bad: 'high' | 'low'): HeartRow[] => { if (v === undefined) return []; const n = whole(v), [lo, hi] = range?.map(whole) ?? []; if (lo === undefined || hi === undefined) return [{ name, value: `${n}${unit}`, detail: 'What’s usual for you is here after a week or so', is: 'new' }]; const where = n < lo ? 'below' : n > hi ? 'above' : 'within'; return [{ name, value: `${n}${unit}`, detail: `${where === 'within' ? 'Within' : where === 'below' ? 'Below' : 'Above'} your usual ${lo} to ${hi}`, is: where === (bad === 'high' ? 'above' : 'below') ? 'off' : 'usual' }]; }, n = d.night;
  return [...one('Asleep', n?.asleep, d.usual.asleep, '', 'high'), ...one('At rest', n?.rest, d.usual.rest, '', 'high'), ...one('Variability overnight', n?.hrv, n?.low && n.high ? [n.low, n.high] : d.usual.hrv, ' ms', 'low')];
}
/** All of it in a sentence. One reading that's out by itself is said to be only that: it takes two before a day's changed for it. */
export function heartSaid(rows: HeartRow[], today: boolean): string {
  const off = rows.filter((r) => r.is === 'off'), known = rows.filter((r) => r.is !== 'new'), was = today ? 'is' : 'was'; if (!rows.length) return ''; if (!known.length) return 'Still learning what’s usual for you.';
  return off.length > 1 ? `Your heart ${was} working harder than usual.` : off.length ? `One reading ${was} out of the usual, which happens.` : `Your heart ${was} as it usually is.`;
}
/** What that does to today: a session eased for it says so itself. */
export function todaySaid(f: Pick<Fitness, 'today'>): { title: string; detail: string; href: string } | null { const s = f.today.session; return s && s.day === f.today.day && s.state !== 'done' ? { title: s.workout.name, detail: s.eased?.say ?? 'As planned. Nothing here says to change it.', href: `/fitness/session/${s.id}` } : null; }
