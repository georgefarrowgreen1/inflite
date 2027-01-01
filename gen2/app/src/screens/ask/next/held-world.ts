// What there is to hold a claim to: every thing in the days that were read, with its hours, everything that's to be done or has been, and when those they know were born. It's all from the look-ups that are there already, and is put the one way, in minutes from the midnight that today began with, so that nothing after it has to mind a night or a month between. Pure.
import type { Item } from '@inflite/contract';
import { addDays, dayAt, daysFrom, timeAt } from '../../../parts/words.ts';
import { minutesOf, type Listed, type Placed } from '../records.ts';
import type { Clock } from '../when.ts';
import { dueOf, idOf } from './finding.ts';
import { mayBe } from './sort.ts';

/** Once that something's on. `a`, `b`: from and to, in minutes. `open`: it doesn't say when it's over, so an hour's taken. `whole`: it's all that day, and has no hour. */
export interface Slot { id: string; title: string; day: string; a: number; b: number; open?: true; whole?: true; leave?: number; /** how long it's on for, and how long there is until it, where the clocks changing makes that another length than its hours say */ long?: number; off?: number; where?: string; who: string[]; /** it's one of the times that's being voted on, so it may not be */ maybe?: true }
/** Something that's to be done. */
export interface Job { id: string; title: string; due?: string; /** the day it was done, and the minute of it */ done?: string; doneAt?: number; late?: true }
export interface Born { name: string; /** --MM-DD, where the year isn't known */ on: string }
export interface World { c: Clock; now: number; /** the days that were read */ from: string; to: string; slots: Slot[]; jobs: Job[]; /** the days that there's something else to do on: a vote, something to pay */ extra: string[]; born: Born[]; folk: readonly Listed[] }
export const DAY = 1440;
/** That day's own midnight, and the day that a minute's in. */
export const nightOf = (w: Pick<World, 'c'>, day: string): number => daysFrom(w.c.today, day) * DAY, dayIn = (w: Pick<World, 'c'>, n: number): string => addDays(w.c.today, Math.floor(n / DAY));
export function worldOf(things: readonly Item[], placed: readonly Placed[], folk: readonly Listed[], c: Clock, from: string, to: string): World {
  const mins = (t: string | number): number => Math.floor((typeof t === 'number' ? t : Date.parse(t)) / 6e4), now = minutesOf(timeAt(c.zone, c.now)), put = (t: string | number): number => daysFrom(c.today, dayAt(c.zone, t)) * DAY + minutesOf(timeAt(c.zone, t)), had = new Set<string>(), by = new Map(things.map((i) => [i.id, i]));
  const slots = placed.flatMap((m): Slot[] => {
    /* (what's been ticked off is put on the day that it was, and nobody's at it. What's sealed is there, and nobody's told what it is) */ if (!mayBe(m) && !m.sealed || m.slot === 'to-do' || m.type === 'message' || m.type === 'money' || m.type === 'person' || m.type === 'task' || (m.item && by.get(m.item)?.type === 'task')) return []; const at = (m.slot === 'timed' || m.slot === 'all-day' && !!m.until) && m.at ? put(m.at) : undefined, key = `${idOf(m)} ${at ?? m.day}`; if (had.has(key)) return []; had.add(key);
    const i = m.item ? by.get(m.item) : undefined, a = at ?? daysFrom(c.today, m.day) * DAY, b = at === undefined ? a + DAY : m.until ? put(m.until) : a + 60; return [{ id: idOf(m), title: m.sealed ? '' : i?.type === 'activity' && i.title ? i.title : m.title, day: m.day, a, b, who: (m.with ?? []).map((x) => x.name), ...(idOf(m).includes('#') ? { maybe: true as const } : {}), ...(at === undefined ? { whole: true as const } : !m.until ? { open: true as const } : {}), ...(m.leave ? { leave: put(m.leave) } : {}), ...(at !== undefined && m.until && mins(m.until) - mins(m.at!) !== b - a ? { long: mins(m.until) - mins(m.at!) } : {}), ...(at !== undefined && mins(m.at!) - mins(c.now) !== a - now ? { off: mins(m.at!) - mins(c.now) - (a - now) } : {}), ...(m.where ? { where: m.where } : {}) }];
  }).sort((x, y) => x.a - y.a);
  const jobs = things.flatMap((i): Job[] => { if (i.type !== 'task' || i.sealed || !i.title) return []; const due = dueOf(i, c.zone), done = i.data.done ? dayAt(c.zone, i.data.done) : undefined; return [{ id: i.id, title: i.title, ...(due ? { due } : {}), ...(done ? { done, doneAt: minutesOf(timeAt(c.zone, i.data.done!)) } : {}), ...(due && !done && due < c.today ? { late: true as const } : {}) }]; });
  return { c, now, from, to, slots, jobs, extra: placed.flatMap((m) => m.slot === 'to-do' && !(m.item && by.get(m.item)?.type === 'task') ? [m.day] : []), folk, born: things.flatMap((i) => i.type === 'person' && !i.sealed && i.data.birthday ? [{ name: i.title, on: i.data.birthday }] : []) };
}
