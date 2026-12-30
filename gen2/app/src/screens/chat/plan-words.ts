// What an invitation in a chat says in words: how their own day looks then, and who's said what. The web's cards (./cards.tsx) and the app's own page
// (../../native/chat-paper.ts) both say it by this. Pure.
import type { Chat, Line } from '../../chat/index.ts';
import type { Moment } from '../../parts/kinds.ts';
import { HOUR, MIN, calledIn, cap, count, dayAt, listOf, timeAt } from '../../parts/words.ts';

export interface Then { title: string; starts?: string; ends?: string; allDay?: string }
const BUSY = new Set<Moment['type']>(['event', 'activity', 'trip']);
/** (an hour, where nobody's said) */
export const endOf = (starts: string, ends?: string) => Math.max(ends ? Date.parse(ends) : Date.parse(starts) + HOUR, Date.parse(starts) + MIN);
/** Whether it's there already, and what else there is: "You’re free", "Dentist until 14:30, and 1 more". `sure`: everything that has their days answered, or being free can't be said. */
export function looks(all: Moment[], x: Then, zone: string, sure: boolean): { has: boolean; say: string } {
  const own = (m: Moment) => m.type === 'event' && m.title.trim() === x.title.trim() && (x.starts ? !!m.at && Date.parse(m.at) === Date.parse(x.starts) : m.slot === 'all-day'), has = all.some(own), rest = all.filter((m, i) => BUSY.has(m.type) && !own(m) && all.findIndex((y) => y.id === m.id) === i);
  const from = x.starts ? Date.parse(x.starts) : 0, to = x.starts ? endOf(x.starts, x.ends) : Infinity, timed = rest.filter((m) => m.slot === 'timed' && m.at && Date.parse(m.at) < to && endOf(m.at, m.until) > from).sort((a, b) => a.at! < b.at! ? -1 : 1), one = timed[0], whole = rest.find((m) => m.slot === 'all-day'), name = (m: Moment) => m.title || 'Something';
  if (one) return { has, say: `${name(one)} ${one.until && Date.parse(one.at!) <= from ? 'until' : 'at'} ${timeAt(zone, one.until && Date.parse(one.at!) <= from ? one.until : one.at!)}${timed.length > 1 ? `, and ${timed.length - 1} more` : ''}` };
  return { has, say: whole ? `${name(whole)}, all day` : sure && !has ? 'You’re free' : '' };
}
/** It's been and gone. */
export const over = (x: Then, zone: string, now: number) => x.starts ? endOf(x.starts, x.ends) <= now : !!x.allDay && x.allDay < dayAt(zone, now);

/** First names, this person first: "you", "Tom", and "3 others" after so many. */
export function namesOf(who: Line['marks'], chat: Chat): string[] {
  const all = [...who].sort((a, b) => Number(b.mine) - Number(a.mine)).map((m) => m.mine ? 'you' : calledIn(chat.people, m.by) ?? m.name.split(' ')[0]!); return all.length > 5 ? [...all.slice(0, 4), count(all.length - 4, 'other')] : all;
}
export const they = (all: string[], one: string, many: string) => all.length === 1 && all[0] !== 'you' ? `${all[0]}${one}` : `${cap(listOf(all))}${many}`, can = (all: string[]) => `${cap(listOf(all))} can`;
export const said = (...all: (string | false | undefined)[]) => all.filter((x): x is string => !!x).map((x) => /[.!?]$/.test(x) ? x : `${x}.`).join(' ');
