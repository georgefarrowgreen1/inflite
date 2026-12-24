// What You says. Pure.
import type { AnswerOf, Sport } from '@inflite/contract';
import { count, dateName, distance, height, lengthName, monthName } from '../../parts/words.ts';
import { mondayOf, weekName } from './week.ts';

type Totals = AnswerOf<'fitness.totals'>; export type Span = 'week' | 'month' | 'year';
export const SPANS: { value: Span; label: string }[] = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }];
/** What to call the one that `on` is in. With no connection the totals may be from a week that's over. */
export const spanName = (which: Span, on: string, today: string): string => which === 'year' ? on.slice(0, 4) : which === 'month' ? `${monthName(on)}${on.slice(0, 4) === today.slice(0, 4) ? '' : ` ${on.slice(0, 4)}`}` : weekName(mondayOf(on), today);
const MANY: Partial<Record<Sport, [one: string, more: string]>> = { ride: ['ride', 'rides'], run: ['run', 'runs'], swim: ['swim', 'swims'], walk: ['walk', 'walks'] };
/** Those there's something of, the first of them the largest. */
export function totalsOf(t: Totals, which: Span): { value: string; label: string }[] {
  const s = t[which], many = (t.sport && MANY[t.sport]) ?? ['activity', 'activities']; if (!s.count) return [];
  return [...(s.distance ? [{ value: distance(s.distance), label: 'distance' }] : []), ...(s.climb ? [{ value: height(s.climb), label: 'climbing' }] : []), { value: lengthName(s.minutes), label: 'time' }, { value: String(s.count), label: many[s.count === 1 ? 0 : 1] }];
}
/** With none of it. What's added up is one sport, so it says which: they may well have done something else. */
export const noneSaid = (sport: Sport | null): string => { const what = sport && (MANY[sport]?.[1] ?? { strength: 'strength work', row: 'rowing' }[sport as string]); return what ? `No ${what} recorded.` : 'Nothing recorded.'; };
/** "148 activities since 4 October 2021". */
export const sinceSaid = (n: number, first: string | null, today: string): string => !n ? 'Nothing recorded yet' : `${count(n, 'activity', 'activities')}${first ? ` since ${dateName(first, today)}` : ''}`;
/** One day isn't a row of them, and neither is a row that ended before what's kept was asked for again. */
export const rowSaid = (t: Totals | undefined, today: string): string => t && t.row > 1 && t.on === today ? `${t.row} days in a row` : '';
