// What the rebuilt pages say alike (parts-deep.ts): a time as it's drawn and as it's read out, months along a picture, and shares of its height. Every maker of one uses these, so that they all say it the same. Pure.
import { minutesShort } from '@inflite/ui/more/written.ts';
import { cap, count, dateName, monthName } from '../parts/words.ts';
import { mondayOf } from '../screens/fitness/week.ts';
import type { Deep, DeepSay, DeepParts } from './parts-deep.ts';

/** Where each thing is on the one scale of colour. */
export const INK = { easy: .03, middle: .33, heart: .6, hard: .84, gold: 1 } as const;
/** “6 h 40”, as it's drawn. */
export const timeShown = (minutes: number): string => Math.round(minutes) ? minutesShort(Math.round(minutes)) : '0 min';
/** “6 hours 40 minutes”, for whoever's listening. */
export const timeHeard = (minutes: number): string => { const m = Math.round(minutes), h = Math.floor(m / 60); return [h && count(h, 'hour'), (m % 60 || !h) && count(m % 60, 'minute')].filter(Boolean).join(' '); };
/** About how long, to the half hour where there's much of it: “6 hours”, “2 and a half hours”, “45 minutes”. */
export function timeAbout(minutes: number): string { if (minutes < 105) return timeHeard(Math.max(5, Math.round(minutes / 5) * 5)); /* (a quarter past is the hour) */ const halves = Math.round(minutes / 30 - .01), h = halves >> 1; return halves % 2 ? `${h} and a half hours` : count(h, 'hour'); }
/** “14 Dec”. */
export const dayFoot = (day: string): string => `${Number(day.slice(8))} ${monthName(day).slice(0, 3)}`;
/** “Week of 14 December”, and this one by its name. */
export const weekOf = (from: string, today: string): string => from === mondayOf(today) ? 'This week' : `Week of ${dateName(from, today)}`;
/** Each month's name where it begins, and no more than `most` of them, evenly. `days` are in order, and `at` is where each is across. */
export function monthsAlong(days: string[], at: (i: number) => number, most = 4): Deep['axis'] {
  const all = days.flatMap((d, i) => i && days[i - 1]!.slice(0, 7) !== d.slice(0, 7) ? [{ at: at(i), label: cap(monthName(d)) }] : []), step = Math.ceil(all.length / most); return all.filter((_, i) => i % step === (all.length - 1) % step);
}
/** Of the most there is, 0 to 1, to three places, as no screen shows more. */
export const shareOf = (n: number, most: number): number => most > 0 ? Math.round(Math.min(1, Math.max(0, n / most)) * 1000) / 1000 : 0;
/** Words of a page's own, by themselves. */
export const tell = (id: string, title: string, o: Omit<DeepSay, 'title'> = {}): DeepParts => ({ id, k: 'deepSay', title, ...o });
