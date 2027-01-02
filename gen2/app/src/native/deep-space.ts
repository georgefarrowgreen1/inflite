// Two of a space's own pages for the iPhone app to draw as long lists (./space-more.tsx): its calendar, a day under a day, and who's in it. What's kept in it is the same list Library has (./library-list.tsx). Pure.
import { tickOf, type View } from '../parts/days.ts';
import { glyphOf, hrefOf, type Moment, type Space } from '../parts/kinds.ts';
import { saysOf } from '../parts/today.ts';
import { count, dayName, listOf, timeAt } from '../parts/words.ts';
import { missing, type Away } from './bits.ts';
import { rowsPart, stuckPart } from './deep-list.ts';
import type { Page } from './page-bits.ts';
import type { Act, Face, Part } from './paper.ts';
import type { LongRow } from './parts-deep.ts';
import { tickId } from './space-paper.ts';

/** Who'd see something kept in a space: them and the next two, and everyone else by name while there's room for it. */
export function seenBy(s: Space, me: string, pic: (account: string) => string | undefined): { faces: Face[]; names: string } {
  const rest = s.members.filter((m) => m.account !== me), all = [...s.members.filter((m) => m.account === me), ...rest], few = rest.length > 3 ? 2 : 3;
  return { faces: all.slice(0, 3).map((m) => { const its = pic(m.account); return { id: m.account, name: m.name, ...(its ? { pic: its } : {}) }; }), names: !rest.length ? 'Only you so far' : listOf([...rest.slice(0, few).map((m) => m.name), ...(rest.length > few ? [count(rest.length - few, 'other')] : [])]) };
}
const backTo = (s: Space) => ({ href: `/space/${s.id}`, label: s.name });
export interface CalendarIn { space: Space; /** what it's from */ day: string; today: string; now: number; zone: string; days: View[]; /** the day it's read up to */ until: string; away: Away[]; isOn: (m: Moment) => boolean; next: boolean; stuck: string; notes: Part[] }
/** Each day that has anything in it, from that one on. A day with nothing isn't there, so a quiet month is one line that says how far has been looked. */
export function spaceCalendar(o: CalendarIn): Page {
  const { space: s, today, zone } = o, may = s.role !== 'view', row = (m: Moment, day: string): LongRow => { const a = may ? tickOf(m) : undefined, { title, detail } = saysOf(m), when = m.slot === 'timed' && m.at ? timeAt(zone, m.at) : ''; return { id: `${day}:${m.id}`, title: m.sealed ? 'Sealed' : title, ...(detail ? { detail } : {}), ...(when ? { end: when } : {}), glyph: m.sealed ? 'lock' : glyphOf(m), href: hrefOf(m), ...(a ? { tick: { id: tickId(m), on: o.isOn(m), todo: true } } : {}) }; };
  const groups = o.days.filter((d) => d.date >= o.day && d.moments.length).map((d) => ({ id: d.date, head: dayName(d.date, today), rows: d.moments.map((m) => row(m, d.date)) })), until = dayName(o.until, today), from = o.day === today ? '' : `From ${/^(To|Yes)/.test(dayName(o.day, today)) ? dayName(o.day, today).toLowerCase() : dayName(o.day, today)}`;
  const turn: Act[] = [{ id: 'week', label: 'Look at a week', glyph: 'calendar' }, { id: 'month', label: 'Look at a month', glyph: 'calendar' }, { id: 'before', label: 'The week before', glyph: 'back' }, ...(o.day === today ? [] : [{ id: 'today', label: 'Back to today', glyph: 'day' }])];
  return { title: 'Calendar', look: 'plain', says: from ? `${s.name}. ${from}` : s.name, up: backTo(s), parts: [...o.notes, ...missing(o.away), rowsPart('days', { groups, ...(groups.length && o.next ? { next: 'more' } : {}), ...(groups.length ? {} : { none: { title: `Nothing up to ${until}`, text: may ? 'What anyone adds here shows in everyone’s day.' : 'What’s added here shows in your day.', acts: [...(may ? [{ id: 'add', label: 'Add something', kind: 'go' as const }] : []), ...(o.next ? [{ id: 'more', label: 'Look further on' }] : [])] } }) }), ...stuckPart(o.stuck)],
    acts: [...(may ? [{ id: 'add', label: `Add to ${s.name}`, glyph: 'plus' }] : []), { id: 'turn', label: 'Another day', glyph: 'calendar', acts: turn }] };
}
export interface PeopleIn { space: Space; who: { face: Face; name: string; says: string; href?: string; /** what they may do can be changed */ open?: boolean }[]; /** nothing here can be changed without a connection */ online: boolean; guest: boolean; notes: Part[] }
/** Who's in it and what each may do. What only whoever runs it can do is only there for them. */
export function spacePeople(o: PeopleIn): Page {
  const { space: s } = o, runs = s.role === 'owner', off = o.online ? {} : { off: true as const }, others = o.who.length > 1, more: Act[] = [...(s.role !== 'view' ? [{ id: 'name', label: 'Rename it', glyph: 'edit', ...off }] : []), ...(others ? [{ id: 'tell', label: 'Say something’s wrong', glyph: 'alert' }] : []), { id: 'leave', label: `Leave ${s.name}`, glyph: 'forward', ...off }, ...(runs ? [{ id: 'close', label: 'Close it', glyph: 'close', kind: 'danger' as const, ...off }] : [])];
  return { title: 'People', look: 'plain', says: `${count(o.who.length, 'person', 'people')} in ${s.name}`, up: backTo(s), parts: [...o.notes, ...(o.online ? [] : [{ id: 'away', k: 'say', text: 'Changing who’s here needs a connection.', quiet: true } satisfies Part]), rowsPart('who', { groups: [{ id: 'all', rows: o.who.map((w): LongRow => ({ id: `who:${w.face.id}`, title: w.name, detail: w.says, face: w.face, ...(w.href ? { href: w.href } : w.open && o.online ? { press: `who:${w.face.id}` } : {}) })) }] })],
    acts: [...(runs && !o.guest ? [{ id: 'ask', label: 'Invite someone', glyph: 'plus', ...off }] : []), { id: 'more', label: 'More', glyph: 'more', acts: more }] };
}
