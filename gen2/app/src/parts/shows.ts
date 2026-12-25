// What Day shows: which kinds of thing somebody has hidden from it, the order they've put them in, and what's said about both. It's Day's alone: Week,
// Month, a space's calendar, search, Ask, the morning summary and notifications have everything. Pure.
import type { DayKind, DayShows } from '@inflite/contract';
import type { View } from './days.ts';
import type { Moment } from './kinds.ts';
import { cap, listOf } from './words.ts';

/** What's there without its being chosen, in the order it's usually in. */
export const KINDS: readonly DayKind[] = ['weather', 'whole', 'birthdays', 'trips', 'training', 'money', 'pigeons'];
export const NAME: Record<DayKind, string> = { weather: 'Weather', whole: 'All-day events', birthdays: 'Birthdays', trips: 'Trips', training: 'Training', money: 'Money', pigeons: 'Pigeons' };
/** Where each still is, or what of it can't be hidden. */
export const SAID: Partial<Record<DayKind, string>> = { weather: 'The day’s forecast, for home', whole: 'Always there', trips: 'The days you’re away. What’s booked shows at its own time whatever you choose.', training: 'What’s planned, and what you’ve done', money: 'Renewals, and what’s coming in or paid. A bill that’s due or late shows whatever you choose.', pigeons: 'When one’s to land' };
export const NONE: DayShows = { off: [], order: [] };
/** All of them, in this person's order. */
export const orderOf = (c: DayShows): DayKind[] => [...new Set([...c.order, ...KINDS])];
/** Those that can be put in order: what has no time of its own. A pigeon lands when it does. */
export const placed = (c: DayShows): DayKind[] => orderOf(c).filter((k) => k !== 'pigeons');
export function moved(c: DayShows, k: DayKind, to: number): DayShows { const all = placed(c).filter((x) => x !== k); all.splice(to, 0, k); return { ...c, order: all.every((x, i) => x === KINDS[i]) ? [] : all }; }
export const turned = (c: DayShows, k: DayKind, on: boolean): DayShows => ({ ...c, off: on || k === 'whole' ? c.off.filter((x) => x !== k) : [...new Set([...c.off, k])] });

/** Which of them a line is. Nothing for what's always there: what has a time or is to be done, and what's booked on a trip. */
export function kindOfLine(m: Pick<Moment, 'type' | 'slot' | 'id'>): DayKind | undefined {
  switch (m.type) { case 'person': return 'birthdays'; case 'activity': return 'training'; case 'money': return 'money'; case 'message': return 'pigeons'; case 'trip': return m.id.includes('#') ? undefined : 'trips'; case 'event': return m.slot === 'all-day' ? 'whole' : undefined; }
}
/** Money that's to come in, and isn't late: there's nothing to be done about it yet. */
export const comes = (m: Pick<Moment, 'type' | 'slot' | 'detail' | 'comes'>, day: string) => m.type === 'money' && m.slot === 'to-do' && (m.comes ? m.comes >= day : /\bComes\b/.test(m.detail ?? ''));
/** It waits for a yes or a no. (A suggestion is a plan, by its id, until it's taken up) */
export const asks = (m: Pick<Moment, 'id'>) => m.id.startsWith('pln_');
/** A day as they've chosen to see it. `hid`: how much of it isn't shown. A bill to pay is never hidden on the day it's for, or while it's late, and nor is what waits for an answer. */
export interface Shown extends View { hid?: number }
export function shown(d: View, c: DayShows, today: string): Shown {
  const by = orderOf(c), rank = (m: Moment) => by.indexOf(kindOfLine(m) ?? 'whole'), off = (m: Moment) => { const k = kindOfLine(m); return !!k && (c.off as string[]).includes(k) && !asks(m) && !(k === 'money' && m.slot === 'to-do' && d.date === today && !comes(m, today)); };
  const all = d.moments.filter((m) => !off(m)), whole = all.filter((m) => m.slot === 'all-day').sort((a, b) => rank(a) - rank(b));
  return { ...d, weather: c.off.includes('weather') ? null : d.weather, moments: [...whole, ...all.filter((m) => m.slot !== 'all-day')], ...(all.length < d.moments.length ? { hid: d.moments.length - all.length } : {}) };
}
/** "Weather and training are hidden" */
export const hidden = (c: DayShows): string => { const all = KINDS.filter((k) => (c.off as string[]).includes(k)); return all.length ? `${cap(listOf(all.map((k) => NAME[k].toLowerCase())))} ${all.length === 1 && !/s$/.test(NAME[all[0]!]) ? 'is' : 'are'} hidden` : ''; };

/* ---- what a fold says it has in it ---- */
/** Its name in a list: one with a comma in it would read as two. */
export const nameIn = (m: Pick<Moment, 'type' | 'title'>) => m.type === 'money' ? m.title.replace(/, (?=[^\d,]{0,5}[\d,.]+$)/, ' ') : m.type === 'activity' ? m.title.replace(/, [^,]*\d[^,]*$/, '') : m.title;
/** What today has that's at no time of it, in their order: "Rain from 17:00. Tom away, Nan’s birthday and 2 more" */
export function alsoSaid(say: string | undefined, all: Moment[], c: DayShows): string {
  const by = placed(c), at = by.indexOf('weather'), few = all.length > 3 ? 2 : all.length, says: string[][] = [[], []]; all.slice(0, few).forEach((m) => { says[by.indexOf(kindOfLine(m) ?? 'whole') < at ? 0 : 1]!.push(nameIn(m)); });
  if (all.length > few) (says[1]!.length ? says[1]! : says[0]!).push(`${all.length - few} more`); const [was, then] = says.map((x) => listOf(x)) as [string, string]; if (!say?.trim()) return listOf(says.flat());
  return [was && `${was}.`, say.trim(), then].filter(Boolean).join(' ');
}
