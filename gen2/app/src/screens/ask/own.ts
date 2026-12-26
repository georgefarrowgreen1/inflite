// What Ask types out that's about their own day: rain on a ride, a bill, a birthday. Each says what's so and offers to do something,
// and pressing it asks for just that, which is a plan to approve like any other. Reads only.
import type { Item, ItemOf } from '@inflite/contract';
import { addDays, cap, dayAt, dayShort, daysFrom, timeAt, weekdayName } from '../../parts/words.ts';
import { hoursOn } from '../../parts/sky.ts';
import { whyNot } from '../../parts/rights.ts';
import { nextBirthday } from './answers.ts';
import { NOUN, USUAL, slots } from './judge.ts';
import { understand, type Helpers, type Sport } from './read.ts';
import { clockOf, firstName, minutesOf, onDay, owes, type Records } from './records.ts';

export interface Own { line: string; /** what's asked when it's pressed */ as: string }
const MOST = 30, FIT = 64;
/** Up to three, what matters soonest first. One that wouldn't be understood as the one thing it says, whatever it's called, isn't there. */
export async function ownLines(r: Records, hive?: Helpers | null): Promise<Own[]> {
  const c = r.clock, z = c.zone, [all, spaces] = await Promise.all([r.things(), r.spaces()]), out: Own[] = [], tomorrow = addDays(c.today, 1), hour = Number(timeAt(z, c.now).slice(0, 2)), short = (i: Item) => !!i.title && !i.sealed && [...i.title].length <= MOST, dueOf = (i: ItemOf<'task'> | ItemOf<'money'>) => i.data.due ? i.data.due.length > 10 ? dayAt(z, i.data.due) : i.data.due : '';
  const sure = (as: string, does: string) => { const i = understand(as, c, { hive }); return i.kind === 'plan' && i.parts.length === 1 && i.parts[0]!.do === does; }, put = (line: string, as: string, does: string) => { if (line.length <= FIT && sure(as, does)) out.push({ line, as }); };
  // (rain on what's planned outside, when there's somewhere dry to put it)
  const outside = all.filter((i): i is ItemOf<'activity'> => i.type === 'activity' && !!i.data.planned && !i.data.done && !!i.starts && Date.parse(i.starts) > c.now && dayAt(z, i.starts) <= tomorrow && ['ride', 'run', 'walk'].includes(i.data.sport) && !/\b(?:turbo|indoor|trainer|zwift|treadmill)\b/i.test(i.title) && short(i) && !whyNot(i, spaces)).sort((a, b) => a.starts! < b.starts! ? -1 : 1);
  if (r.home && !r.offline) for (const i of outside.slice(0, 2)) { const day = dayAt(z, i.starts!), at = minutesOf(timeAt(z, i.starts!)), long = i.data.minutes ?? USUAL[i.data.sport as Sport], f = await r.weather(r.home, day === c.today ? undefined : day).catch(() => null), wet = f && hoursOn(f, day).find((h) => h.rain && minutesOf(h.time) + 60 > at && minutesOf(h.time) < at + long); if (!wet) continue; const dry = (await slots(r, { sport: i.data.sport as Sport, minutes: long, from: day, to: day, not: i.id })).all.find((s) => s.dry && !s.dark); if (dry) put(`Rain at ${wet.time}${day === c.today ? '' : ' tomorrow'}. Move your ${NOUN[i.data.sport as Sport]} to ${clockOf(dry.from)}?`, `Move ${i.title} ${day === c.today ? 'today' : 'tomorrow'} to ${clockOf(dry.from)}`, 'move'); }
  for (const i of all) if (i.type === 'money' && owes(i) && i.data.kind === 'bill' && !i.data.paid && short(i) && i.data.amount < 0 && dueOf(i) >= c.today && dueOf(i) <= addDays(c.today, 2)) { put(`${i.title} is due ${dayShort(dueOf(i), c.today)}. Shall I remind you?`, `Turn my ${i.title} into a reminder`, 'owed'); break; }
  const late = all.filter((i): i is ItemOf<'task'> => i.type === 'task' && !i.data.done && !i.data.repeat && short(i) && !!i.data.due && dueOf(i) < c.today && !whyNot(i, spaces)).sort((a, b) => dueOf(a) < dueOf(b) ? 1 : -1)[0]; if (late) { const to = hour < 17 ? 'today' : 'tomorrow'; put(`${late.title} is late. Do it ${to}?`, `Move ${late.title} to ${to}`, 'move'); }
  for (const i of all) if (i.type === 'person' && i.data.birthday && short(i)) { const b = nextBirthday(i.data.birthday, c.today), n = daysFrom(c.today, b.day); if (n < 1 || n > 6) continue; put(`${firstName(i.title)}’s birthday is ${onDay(b.day, c.today)}. Shall I remind you?`, `Remind me to wish ${firstName(i.title)} a happy birthday ${n === 1 ? 'tomorrow' : `on ${weekdayName(b.day)}`} at 09:00`, 'remind'); break; }
  const trip = all.find((i): i is ItemOf<'trip'> => i.type === 'trip' && !!i.allDay && i.allDay > c.today && i.allDay <= addDays(c.today, 10) && !!i.data.place && short(i)); if (trip && !all.some((i) => i.type === 'document' && i.data.kind === 'list' && /pack/i.test(i.title))) put(`${cap(trip.data.place!)} is ${daysFrom(c.today, trip.allDay!) === 1 ? 'tomorrow' : `in ${daysFrom(c.today, trip.allDay!)} days`}. Make a packing list?`, `Make a packing list for ${trip.data.place}`, 'pack');
  return out.slice(0, 3);
}
/** One of theirs, then two that anybody could ask, and so on, so that it isn't all about what's wrong. */
export const mixed = (own: readonly Own[], any: readonly string[]): string[] => { const rest = [...any], out: string[] = []; for (const o of own) out.push(o.line, ...rest.splice(0, 2)); return [...out, ...rest]; };
