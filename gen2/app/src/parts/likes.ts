// How what someone likes is said, and who suggested a line of it. Pure.
import type { AnswerOf } from '@inflite/contract';
import { whenSaid } from './said.ts';
import { listOf } from './words.ts';

export type LikeTimes = AnswerOf<'likes.get'>['times']; export type Clear = LikeTimes['clear'][number]; export type Waits = AnswerOf<'likes.waiting'>['waiting'][number];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SEVERAL: Record<string, string> = { '1,2,3,4,5': 'Weekday', '6,7': 'Weekend', '1,2,3,4,5,6,7': '' };
/** The part of a day it is, when it's one that has a name. */
const partOf = ({ from, to }: Clear) => from >= '05:00' && from <= '09:00' && to >= '11:00' && to <= '13:00' ? 'morning' : from >= '12:00' && from <= '13:00' && to >= '16:00' && to <= '18:00' ? 'afternoon' : from >= '17:00' && from <= '19:00' && (to >= '21:00' || to === '00:00') ? 'evening' : null;
/** "Sunday evenings", "Weekdays, 12:30 to 13:15" */
export function onceSaid(c: Clear): string {
  const days = [...c.days].sort((a, b) => a - b), name = SEVERAL[days.join()], part = partOf(c), whole = c.from === '00:00' && c.to === '00:00', plural = name === undefined ? listOf(days.map((d) => `${DAYS[d - 1]}s`)) : name ? `${name}s` : 'Every day';
  if (part) return name === '' ? `Every ${part}` : `${name ?? listOf(days.map((d) => DAYS[d - 1]!))} ${part}s`; return whole ? plural : `${plural}, ${c.from} to ${c.to}${c.to > c.from ? '' : ' the next day'}`;
}
export const clearSaid = (all: Clear[]) => all.length ? all.map(onceSaid).join('. ') : 'Nothing yet';
export const beforeSaid = (at: string | null) => at ?? 'Any time';
export function roomSaid(minutes: number): string { const h = Math.floor(minutes / 60), m = minutes % 60; return minutes ? [h && (h === 1 ? '1 hour' : `${h} hours`), m && `${m} minutes`].filter(Boolean).join(' ') : 'None'; }

/** Which assistant it was. One that InFlite hasn't looked at is only what it calls itself. */
export const byOf = (w: { who?: string; known?: boolean }) => !w.who ? 'An assistant' : w.known ? w.who : `An app that calls itself “${w.who}”`;
/** Who suggested it, and when. */
export const suggestedSaid = (w: Pick<Waits, 'who' | 'known' | 'at'>, zone: string, now: number) => `${byOf(w)} suggested it, ${now - Date.parse(w.at) < 120e3 ? 'just now' : whenSaid(w.at, zone, now)}.`;
/** What to know first, when it has ever been able to read Mail: an email may have been written to have it say this. */
export const heedSaid = (w: Pick<Waits, 'who' | 'known' | 'mailed'>): string | null => w.mailed ? `${w.known ? w.who : 'It'} has been able to read Mail, so this could have come from an email.` : null;
