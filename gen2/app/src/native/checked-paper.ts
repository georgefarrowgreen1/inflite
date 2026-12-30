// What was checked for a plan, for the app to draw (../screens/checked.tsx): the times that were chosen and what there was first, then what was looked at, and beside each what it couldn't be. Pure.
import { NONE, clashSaid, hadSaid, lookedAt, nowSaid, UNSURE, type Checked, type Clash } from '../parts/checked-said.ts'; import { addDays, dayAt, daysFrom, timeAt, weekdayName } from '../parts/words.ts';
import { list } from './bits.ts'; import { acts, type Page } from './page-bits.ts'; import type { Part, Row } from './paper.ts'; import type { TrustTime } from './parts-trust.ts';

type Thing = Checked['things'][number]; interface Clock { today: string; zone: string }
const glyphOf = (t: Thing): string => t.type === 'task' ? 'check' : t.type === 'event' ? 'day' : t.sport === 'ride' ? 'bike' : t.sport === 'run' || t.sport === 'walk' ? 'shoes' : 'fitness', enc = encodeURIComponent, near = (n: number) => Math.round(n * 1000) / 1000;
/** Where it was and where it is, along the days from one to the other; or along the day, where they're both on one. */
export function alongDays(had: string, now: string, zone: string): Pick<TrustTime, 'from' | 'to' | 'marks'> {
  const days = [dayAt(zone, had), dayAt(zone, now)].sort() as [string, string], [first, last] = days, n = daysFrom(first, last) + 1, place = (at: string) => { const [h, m] = timeAt(zone, at).split(':').map(Number) as [number, number]; return near((daysFrom(first, dayAt(zone, at)) + (h * 60 + m) / 1440) / n); }, each = Math.ceil(n / 7);
  return { from: place(had), to: place(now), marks: n === 1 ? ['06:00', '12:00', '18:00'].map((t, i) => ({ at: (i + 1) / 4, t })) : Array.from({ length: Math.ceil(n / each) }, (_, i) => ({ at: near((i * each + 0.5) / n), t: weekdayName(addDays(first, i * each)).slice(0, 3) })) };
}
export interface Asked { id: string; checked: Checked; clashes: readonly Clash[]; /** what it runs into couldn't be found out */ unsure: boolean; clock: Clock; notes: Part[] }
export function checkedPaper({ id, checked: w, clashes, unsure, clock, notes }: Asked): Page {
  const steps = w.things.map((t) => ({ id: t.key, item: { type: t.type, title: t.title, data: { sport: t.sport }, starts: t.times[0]?.start } as Parameters<typeof clashSaid>[1][number]['item'] })), n = w.things.length;
  const timed = w.things.filter((t) => t.times.length), better = timed.filter((t) => t.had).length, none = w.things.filter((t) => t.none), heeds = [...clashes.map((x) => clashSaid(x, steps, w.by ?? 'The app', clock)), ...(unsure ? [UNSURE] : [])];
  const time = (t: Thing): TrustTime => { const all = nowSaid(t, clock), end = all.indexOf('. '), at = t.times[0]!.start; return { id: `time:${t.key}`, glyph: glyphOf(t), title: t.title, now: end < 0 ? all.replace(/\.$/, '') : all.slice(0, end), ...(end < 0 ? {} : { more: all.slice(end + 2) }), ...(t.had ? { had: hadSaid(t, w.by, clock), ...alongDays(t.had, at, clock.zone) } : {}) }; };
  const LOOK = { list: { glyph: 'calendar', href: `/day/${w.from}` }, clock: { glyph: 'route' }, sun: { glyph: 'cloud', href: '/weather' }, edit: { glyph: 'heart', href: '/settings/likes' } } as const;
  return { title: w.title, says: w.by ? `What was checked. Planned by ${w.by}` : 'What was checked', look: 'plain', up: { href: '/ask', label: 'Ask' }, parts: [
    ...notes, ...heeds.map((text, i): Part => ({ id: `heed:${i}`, k: 'note', text, bad: true })),
    ...(timed.length ? [{ id: 'times', k: 'chosen', ...(better ? { title: `InFlite found ${better === 1 ? 'a better time' : 'better times'} for ${better}` } : {}), rows: [...timed].sort((x, y) => Number(!!y.had) - Number(!!x.had)).map(time) } satisfies Part] : []),
    ...list('none', none.map((t): Row => ({ id: `none:${t.key}`, title: t.title, detail: NONE[t.none!], glyph: glyphOf(t) })), { title: none.length === 1 ? 'One has no time that works' : `${none.length} have no time that works` }),
    { id: 'looked', k: 'looked', title: n > 1 ? `Looked at for all ${n}` : 'Looked at', rows: lookedAt(w).map((x) => ({ id: x.glyph, title: x.title, ...LOOK[x.glyph], ...(x.not ? { not: x.not } : {}) })) },
    ...acts('plan', [w.waiting && { id: 'plan', label: 'See the plan', kind: 'go', href: `/ask/plan/${enc(id)}` }])] };
}
