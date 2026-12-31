// A month, for the app to draw: its weeks, each pressed to go into, with a mark on a day for each sort of thing that's on it, and the month after it underneath. The words are the
// web's own (../screens/month.tsx, ../parts/week.ts), and like the web's it has everything: what's hidden from Today is only hidden there. Pure.
import { firstOf, mondayOf, monthBy, monthTitle, weekName, weeksOf, type View } from '../parts/days.ts';
import type { Moment } from '../parts/kinds.ts';
import { hrefOfDay, monthOf } from '../parts/week.ts';
import { addDays } from '../parts/words.ts';
import { sayAct } from './add-acts.ts';
import { missing, type Away } from './bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Mark, Part } from './paper.ts';

export interface Asked { /** its first day */ month: string; days: View[]; /** the month after's, once they've come */ next?: View[]; now: number; today: string; zone: string; missing: Away[]; notes: Part[]; /** it's the one the app keeps to open on another time (./keep.ts): marks, and how many there are, with nothing about what's gone wrong */ kept?: boolean }
const SORT: Partial<Record<Moment['type'], Mark>> = { event: 'event', task: 'task', activity: 'train', person: 'person', trip: 'trip' }, ORDER: Mark[] = ['trip', 'event', 'train', 'person', 'task', 'other'];
/** One mark for each sort of thing, three at most, and always in the same order so that a month reads across. */
export const marksOf = (d: Pick<View, 'moments'> | undefined): Mark[] => { const has = new Set((d?.moments ?? []).map((m): Mark => m.session ? 'train' : SORT[m.type] ?? 'other')); return ORDER.filter((x) => has.has(x)).slice(0, 3); };
export const monthHref = (m: string, today: string) => firstOf(m) === firstOf(today) ? '/month' : `/month/${m.slice(0, 7)}`;

/** The weeks of a month, each going to all seven of its days. */
function weeksIn(id: string, month: string, days: View[], a: Asked): Part {
  const cells = monthOf(month, days, { now: a.now, today: a.today, zone: a.zone }), here = mondayOf(a.today);
  return { id, k: 'month', weeks: weeksOf(month).map((week, i) => ({
    href: week[0] === here ? '/week' : `/week/${week[0]}`, label: weekName(week[0]!, a.today),
    days: cells[i]!.map((c) => ({ day: c.date, n: c.number, href: c.today ? '/' : hrefOfDay(c.date), says: c.said, ...(c.out ? { out: true } : {}), ...(c.today ? { on: true } : {}), marks: marksOf(days.find((d) => d.date === c.date)) })),
  })) };
}
export function monthPaper(a: Asked): Page {
  const after = monthBy(a.month, 1), before = monthBy(a.month, -1), to = (m: string) => monthHref(m, a.today), notes = a.kept ? [] : a.notes, away = a.kept ? [] : missing(a.missing), none = !a.missing.length && !a.days.some((d) => d.moments.length && d.date.slice(0, 7) === a.month.slice(0, 7));
  return { title: monthTitle(a.month, a.today), ...(none ? { says: 'Nothing on this month' } : {}), look: 'plain', acts: sayAct(),
    parts: [...notes.filter((x) => x.k === 'say'), weeksIn('month', a.month, a.days, a), ...notes.filter((x) => x.k !== 'say'), ...away, ...(a.next ? [{ id: 'then', k: 'head', text: monthTitle(after, a.today), href: to(after) } satisfies Part, weeksIn('month:then', after, a.next, a)] : []),
      ...acts('turn', [{ id: 'before', label: monthTitle(before, a.today), glyph: 'back', small: true, href: to(before) }, { id: 'after', label: monthTitle(after, a.today), glyph: 'next', small: true, href: to(after) }])] };
}
/** All the days of the weeks it touches, from the first to the day after the last. */
export const spanOf = (month: string) => { const all = weeksOf(month).flat(); return { from: all[0]!, to: addDays(all.at(-1)!, 1) }; };
