// Hours and days as they'd be said: "eight", "7:20", "Saturday". For titles, the gold button and the line, wherever InFlite writes them itself (./talk-move.ts, ../../../native/mind-line.ts). Pure.
import { addDays, dateName, weekdayName } from '../../../parts/words.ts';

const HOURS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
/** Minutes after midnight. A whole hour's a word, and anything else is as a clock has it. */
export const hourSaid = (at: number): string => { const m = ((Math.round(at) % 1440) + 1440) % 1440, h = Math.floor(m / 60); return m === 0 ? 'midnight' : m === 720 ? 'midday' : m % 60 ? `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}` : HOURS[h % 12]!; };
/** In the week from today it's by its name, and past that by its date. Both as 2027-04-17. */
export const daySaid = (day: string, today: string): string => day === today ? 'today' : day === addDays(today, -1) ? 'yesterday' : day > today && day < addDays(today, 7) ? weekdayName(day) : dateName(day, today);
