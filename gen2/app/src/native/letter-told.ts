// What a line that's being said comes to (./say-it.ts), as its card in the app says it: its day, who's in it, and what's known about then. Pure.
import type { AnswerOf } from '@inflite/contract';
import { allRead } from '../parts/clashes.ts';
import { glyphFor } from '../parts/sky.ts';
import { clash } from '../parts/spot.ts';
import { allDayIn, isPlan } from '../parts/today.ts';
import { dateName, degrees, instantOn, monthName, timeAt, weekdayName } from '../parts/words.ts';
import type { Told } from './letter-add.ts';
import type { Face } from './paper.ts';
import { upTo } from './bits.ts';
import type { Heard } from './say-it.ts';

type Day = AnswerOf<'day.get'>['days'][number];
const GLYPH: Record<Heard['sort'], string> = { event: 'calendar', todo: 'check', note: 'note', list: 'list' }, HOUR = 36e5;

/** (a title may be five hundred letters, and this has a line) */
const named = (s: string) => s.length > 60 ? `${upTo(s, 59).trimEnd()}…` : s;
/** The weather then, and whether they're free. A time that's being voted on, and what's only suggested, aren't somewhere to be; a holiday or a trip that day is said. Nothing that isn't known: a day some of which couldn't be read is never said to be free. */
export function thenOf(h: Heard, d: Day | undefined, missing: { source: string }[], c: { zone: string }): Told['then'] {
  if (h.sort !== 'event' || !d || d.date !== h.draft.day) return; const things = d.moments.filter((m) => m.slot === 'timed' && m.at && isPlan(m)).map((m) => ({ title: m.title || 'something', starts: m.at!, ...(m.until ? { ends: m.until } : {}) })), whole = allRead(missing), all = allDayIn(d.moments), away = all && `${named(all.title || 'Something')} is on that day`;
  if (!h.draft.from) return !whole || h.draft.until ? undefined : { glyph: 'calendar', free: things.length ? `You have ${things.length === 1 ? things[0]!.title : `${things.length} things`} that day` : away ?? 'You’ve nothing on that day' };
  const starts = instantOn(c.zone, h.draft.day, h.draft.from), from = Date.parse(starts), ends = h.draft.to ? Date.parse(instantOn(c.zone, h.draft.day, h.draft.to)) : from + HOUR, long = ((ends <= from ? ends + 24 * HOUR : ends) - from) / 6e4, on = d.weather?.hours.find((x) => Date.parse(x.at) <= from && Date.parse(x.at) + HOUR > from);
  const hit = clash(starts, long, things), its = hit && things.find((t) => t.title === hit)?.starts, free = !whole ? '' : hit ? `You have ${hit}${its ? ` at ${timeAt(c.zone, its)}` : ''}` : away ?? 'You’re free', sky = on ? `${degrees(on.temp)} and ${on.label.toLowerCase()}` : '';
  return sky || free ? { glyph: on ? glyphFor(on.sky) : 'calendar', ...(sky ? { sky } : {}), ...(free ? { free } : {}), ...(whole && hit ? { busy: true } : {}) } : undefined;
}
/** What the line came to, as its card says it. */
export function toldOf(h: Heard, o: { today: string; faces: Face[]; then?: Told['then'] }): Told {
  const { day, until, from, to } = h.draft, often = h.bits.find((b) => b.of === 'often')?.text, more = [often, h.draft.place].filter(Boolean).join(', '), plain = h.sort === 'note' || h.sort === 'list';
  const when = plain || !day ? '' : until && until !== day ? `Until ${dateName(until, o.today)}` : !from ? h.sort === 'event' ? 'All day' : '' : to ? `${from} to ${to}` : `At ${from}`;
  return { title: h.draft.title, glyph: GLYPH[h.sort], ...(day && !plain ? { leaf: { week: weekdayName(day).slice(0, 3), day: String(Number(day.slice(8))), month: monthName(day) } } : {}), ...(when ? { when } : {}), ...(more ? { more } : {}), who: o.faces, ...(o.then ? { then: o.then } : {}) };
}
