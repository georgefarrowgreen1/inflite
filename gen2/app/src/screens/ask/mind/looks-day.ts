// One thing in a day, as a line for whatever's thinking and as something that was found. Pure.
import type { Item } from '@inflite/contract';
import type { Find, Tone } from '../../../native/parts-mind.ts';
import { hrefOf } from '../../../parts/kinds.ts';
import { signOf } from './sign.ts';
import { cap, dateName, dayShort, lengthName, listOf, timeAt } from '../../../parts/words.ts';
import type { Moment, Placed } from '../records.ts';
import type { Clock } from '../when.ts';
import { called, dated } from './change.ts';
import { find } from './coach-reads.ts';
import type { Ctx } from './types.ts';

export const toneOf = (type: Item['type']): Tone => type === 'activity' ? 'go' : type === 'money' || type === 'message' || type === 'task' ? 'sun' : type === 'person' ? 'heart' : 'calm';
export const inside = (m: Moment): string => m.sealed ? 'something that’s sealed' : called(m.title);
/** One line of a day: "Thursday 24 December, 09:30 to 10:00: Dentist, at Alder Dental, with Ada Lind, leaving at 09:05". */
export function lineOf(m: Placed, c: Clock): string {
  const at = m.slot === 'timed' && m.at ? `${timeAt(c.zone, m.at)}${m.until ? ` to ${timeAt(c.zone, m.until)}` : ''}` : m.slot === 'all-day' ? 'all day' : m.type === 'money' ? 'to pay' : 'to do', long = m.at && m.until ? (Date.parse(m.until) - Date.parse(m.at)) / 6e4 : 0;
  return `${dated(m.day, c.today)}, ${at}: ${inside(m)}${m.where ? `, at ${called(m.where)}` : m.detail && !m.sealed ? `, ${called(m.detail)}` : ''}${m.with?.length ? `, with ${listOf(m.with.map((p) => called(p.name)))}` : ''}${long > 0 && long < 1440 && !(m.detail ?? '').includes(lengthName(long)) && !m.title.includes(lengthName(long)) ? `, ${lengthName(long)}` : ''}${m.leave ? `, leaving at ${timeAt(c.zone, m.leave)}` : ''}${m.due && m.due < m.day ? `, which was due ${dateName(m.due, c.today)}` : ''}${m.past && m.day === c.today ? ', over now' : ''}`;
}
export const findOf = (m: Placed, c: Clock): Find => find(m.id, signOf(m), toneOf(m.type), m.sealed ? 'Something sealed' : m.title, `${cap(dayShort(m.day, c.today))}${m.slot === 'timed' && m.at ? `, ${timeAt(c.zone, m.at)}` : ''}${m.where ? `, ${m.where}` : ''}`, hrefOf(m));
/** They asked about something that's been, so "Saturday" is the last one. */
export const daysPast = (c: Ctx) => /\b(?:did|was|were|last|went|ago|yesterday|had|rode|ran|spent|paid)\b/i.test(c.asked) && !/\b(?:next|tomorrow|coming|will|should)\b/i.test(c.asked);
