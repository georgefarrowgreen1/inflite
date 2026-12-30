// The workouts, for the app to draw (../screens/fitness/workouts.tsx): InFlite's own and theirs, all of them at once, so that how long they have is slid along and answered in the app. Pure.
import type { Fitness, Session } from '@inflite/contract';
import { minutesShort } from '@inflite/ui/more/written.ts';
import { sizeOf, usedOf, type Kept } from '../parts/fit/workout.ts';
import { weekdayName } from '../parts/words.ts';
import { KINDS, isKind, kindSaid, shownOf } from '../screens/fitness/workout-draft.ts';
import { sportName } from '../screens/fitness/week.ts';
import type { Page } from './page-bits.ts';
import { MOST, type Part } from './paper.ts';
import type { ShelfOne } from './parts-plan.ts';
import { bitsOf, zoneIn } from './plan-bits.ts';

export interface Shelved { all: Kept[]; numbers: Fitness['numbers'] | undefined; /** a week's minutes, Monday first, where it's known */ days: readonly number[] | undefined; /** what's on today and later this week, soonest first */ coming: Pick<Session, 'day' | 'state' | 'workout' | 'is'>[]; today: string; finding: boolean; notes: Part[] }
const DAY = 864e5, plain = (s: string) => s.toLowerCase().replaceAll('₂', '2').replaceAll('’', "'");
/** A quarter of an hour at a time for two hours, then half hours, as far as the longest there is. The last is any length. */
export function stopsFor(longest: number): { minutes: number; says: string }[] { const all: number[] = []; for (let m = 15; m < 360; m += m < 120 ? 15 : 30) { all.push(m); if (m >= longest) break; } return [...all.map((minutes) => ({ minutes, says: minutesShort(minutes) })), { minutes: 0, says: 'Any length' }]; }
/** What they said they have on this day of the week, or how long today's session is, or an hour. The stop that's at least that. */
export function haveNow(a: Pick<Shelved, 'days' | 'coming' | 'today'>, stops: { minutes: number }[]): number { const weekday = (Math.round(Date.parse(a.today) / DAY) + 3) % 7, want = a.days?.[weekday] || a.coming.find((s) => s.day === a.today)?.is.minutes || 60; return stops.find((s) => s.minutes >= want)?.minutes ?? 0; }
function shelf(a: Shelved, room: number): ShelfOne[] {
  const n = usedOf(a.numbers), most = Math.max(5, Math.round(48 * room)), said = Math.round(500 * room), planned = a.coming.filter((s) => s.state === 'planned');
  return shownOf(a.all, { words: '', kind: '' }).flatMap((g) => g.all.map((w): ShelfOne => {
    const bits = bitsOf(w, n, most), k = planned.findIndex((s) => s.workout.id === w.id), on = planned[k], size = sizeOf(w.is, w.sport), kind = kindSaid(w), sport = g.name === 'Yours' || g.name === 'Others' ? sportName(w.sport) : '';
    return { id: w.id, title: w.name, says: minutesShort(w.is.minutes), detail: [...new Set([sport, kind, size])].filter(Boolean).join(', '), minutes: w.is.minutes, kind, group: g.name, find: plain(w.about).slice(0, said), href: `/fitness/workouts/${encodeURIComponent(w.id)}`, bits, zone: zoneIn(bits), ...(on ? { best: { at: k, says: `It’s on your plan for ${on.day === a.today ? 'today' : weekdayName(on.day)}` } } : {}) };
  }));
}
export function workoutsPaper(a: Shelved): Page {
  // (somebody with hundreds of their own has less said of each, so that the app can still be given all of them)
  let items: ShelfOne[] = []; for (const room of [1, .5, .25, .1, 0]) { items = shelf(a, room); if (new TextEncoder().encode(JSON.stringify(items)).length < MOST * .9) break; }
  const stops = stopsFor(Math.max(15, ...a.all.map((w) => w.is.minutes))), kinds = [...KINDS.filter((k) => a.all.some((w) => isKind(w, k))), ...new Set(a.all.map(kindSaid).filter((k) => !KINDS.some((x) => x === k)))];
  return { title: 'Workouts', look: 'plain', up: { href: '/fitness', label: 'Fitness' },
    acts: [{ id: 'find', label: a.finding ? 'Stop looking' : 'Find a workout', glyph: a.finding ? 'close' : 'search', small: true, ...(a.finding ? { on: true } : {}) }, { id: 'add', label: 'Add a workout', glyph: 'plus', acts: [{ id: 'write', label: 'Write one', glyph: 'edit', href: '/fitness/workouts/new' }, { id: 'bring', label: 'Bring one in', glyph: 'file' }] }],
    parts: [...a.notes, { id: 'shelf', k: 'shelf', title: 'I’ve got', have: haveNow(a, stops), stops, kinds, any: 'Any', ...(a.finding ? { finding: true as const } : {}), items, none: 'Nothing fits that. Slide to have longer, or write one.', clear: 'See them all' }] };
}
