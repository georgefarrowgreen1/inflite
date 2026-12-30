// Any day but today, for the app to draw: the same lake, sun and card as Today (./today-paper.ts), with that day's own forecast over it. What's on it is what the web's own page has
// (../screens/day.tsx), what's pressed there does the same, and either end leads on to the next day. Pure.
import { buttonsOf, mondayOf, tickOf } from '../parts/days.ts';
import { hrefOf, type Moment } from '../parts/kinds.ts';
import { asks, comes, hidden, nameIn, orderOf } from '../parts/shows.ts';
import { glyphFor } from '../parts/sky.ts';
import { glyphOf, isLate, kindIn, rainSaid, saysOf } from '../parts/today.ts';
import { addDays, dateName, daysFrom, degrees, instantOn, timeAt, weekdayName } from '../parts/words.ts';
import { addActs, sayAct } from './add-acts.ts';
import { list, missing } from './bits.ts';
import { acts, hoursOf, type Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import { afterOf, arcOf, pullsOf, type Asked as OfToday, type Press, type Shown } from './today-paper.ts';

export type Asked = Pick<OfToday, 'now' | 'today' | 'shows' | 'missing' | 'write' | 'isOn' | 'every' | 'face' | 'scene' | 'notes'> & { day: Shown; /** the one after it, for what the wheel ends on */ next?: Shown; /** it's the app that was built from the ground up (./today-paper.ts) */ whole?: boolean };
/** How many to-dos show before the rest are asked for. */
const FEW = 4;
const isPlan = (m: Moment) => m.slot === 'timed' && !!m.at && !asks(m) && m.type !== 'message' && m.type !== 'person' && !(m.type === 'event' && m.id.includes('#'));
/** What the day's first thing is, and when. */
const firstOf = (d: Shown): Moment | undefined => d.moments.filter(isPlan).toSorted((a, b) => Date.parse(a.at!) - Date.parse(b.at!))[0];
/** The hour the lake's shown at until the sun's dragged: when the day's first thing is, if it's light then, or else the middle of the day. */
export function whenOf(d: Shown): number {
  const noon = Date.parse(instantOn(d.zone, d.date, '12:00')), at = Date.parse(firstOf(d)?.at ?? ''), up = Date.parse(d.weather?.day?.sunrise ?? ''), down = Date.parse(d.weather?.day?.sunset ?? ''); return at > up && at < down ? at : noon;
}
/** "Tomorrow", "Yesterday", or the day's own name. */
const named = (n: number, date: string) => n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : weekdayName(date);

export function dayPaper(a: Asked): { paper: Page; does: Record<string, Press> } {
  const { day: d, now, today } = a, { date, zone } = d, n = daysFrom(today, date), been = n < 0, does: Record<string, Press> = { add: 'add', choose: 'choose' }, near = Math.abs(n) === 1, first = firstOf(d), all = d.moments.filter((m) => m !== first);
  const button = (id: string, x: Moment['actions'][number], title: string): Act => { if (x.href && !x.route) return x.href.startsWith('/') ? { id, label: x.label, href: x.href } : (does[id] = { out: x.href }, { id, label: x.label }); does[id] = { act: x, title }; return { id, label: x.label }; };
  const row = (m: Moment): Row => {
    const tick = been && m.past ? undefined : tickOf(m), who = m.with?.[0], says = saysOf(m), late = isLate(m, now, today) && !m.past, some = (m.past ? m.actions.filter((x) => x.kind === 'undo') : asks(m) ? m.actions : buttonsOf(m, first?.id)).filter((x) => x !== tick), end = m.slot === 'timed' && m.at ? timeAt(zone, m.at) : m.sealed ? 'Sealed' : m.session ? undefined : m.from;
    if (tick) does[`tick:${m.id}`] = { tick: m, act: tick };
    return { id: m.id, title: says.title, ...(says.detail ? { detail: says.detail } : {}), ...(end ? { end } : {}), ...(late ? { tone: 'late' } : been ? { tone: 'past' } : {}), href: hrefOf(m),
      ...(tick ? { tick: { id: `tick:${m.id}`, on: a.isOn(m, tick) } } : who ? { face: a.face(who.id, who.name) } : m.type === 'person' ? { face: a.face(m.item ?? m.id, m.title) } : { glyph: m.sealed ? 'lock' : glyphOf(m) }), ...(some.length ? { acts: some.map((x, i) => button(`${x.kind}${i}:${m.id}`, x, m.title)) } : {}) };
  };
  const whole4 = !!a.whole, arc = arcOf(d, date, a.face, whole4 ? (m) => row(m).tick : undefined), held = new Set(whole4 ? arc.items.map((x) => x.id) : []), after = n === -1 ? 'Today' : weekdayName(addDays(date, 1));
  const pulled = (m: Moment): Row => whole4 && !been ? { ...row(m), ...pullsOf(m, tickOf(m), addDays(date, 1), after, does) } : row(m);
  const isTodo = (m: Moment) => m.slot === 'to-do' && !m.past && !comes(m, date), todo = all.filter(isTodo), timed = all.filter((m) => !isTodo(m) && m.slot === 'timed' && m.at).toSorted((x, y) => Date.parse(x.at!) - Date.parse(y.at!)), rest = all.filter((m) => !todo.includes(m) && !timed.includes(m));
  const most = todo.length <= FEW + 1 ? todo.length : FEW, left = todo.filter((m) => { const t = tickOf(m); return !t || !a.isOn(m, t); }).length; if (most < todo.length) does['to-do'] = 'every';
  const w = d.weather, hours = w?.hours.filter((h) => Date.parse(h.at) >= Date.parse(instantOn(zone, date, '00:00')) && Date.parse(h.at) < Date.parse(instantOn(zone, addDays(date, 1), '00:00'))) ?? [], [, more] = w?.say.split(/(?<=\.)\s/) ?? [];
  const sky: Part[] = w?.day && hours.length > 2 ? [{ id: 'sky', k: 'list', rows: [{ id: 'sky', title: rainSaid(w.say), ...(w.old ? { detail: `As forecast at ${timeAt(zone, w.old)}` } : more ? { detail: more } : {}), glyph: glyphFor(w.day.sky), end: degrees(w.day.high), href: '/weather' }] }, { id: 'hours', k: 'hours', items: hoursOf(hours, zone, date) }] : [];
  const born = list('birthdays', rest.filter((m) => kindIn(m) === 'birthdays').map((m) => ({ id: m.id, title: m.title, ...(m.detail ? { detail: m.detail } : {}), href: hrefOf(m), face: a.face(m.item ?? m.id, m.title), ...(m.item && !been ? { acts: [{ id: `write:${m.id}`, label: 'Send a message', href: a.write(m.item) }] } : {}) })));
  // (in the order they've put them in, as on Today)
  const kinds = orderOf(a.shows), others = kinds.filter((k) => k !== 'weather' && k !== 'birthdays').flatMap((k) => rest.filter((m) => kindIn(m) === k)), whole = list('whole', others.map(row), { title: others.every((m) => m.session) ? 'Any time' : others.every((m) => m.at) ? 'Goes on' : 'All day' }), tiles = kinds.flatMap((k) => k === 'weather' ? sky : k === 'birthdays' ? born : []);
  const off = d.hid ? hidden(a.shows) : '', none = !d.moments.length, begins = first && !been ? `Starts at ${timeAt(zone, first.at!)} with ${nameIn(first)}.` : none ? d.hid ? 'Nothing else that day.' : been ? 'Nothing was planned.' : 'Nothing planned.' : '';
  const to = (by: number): Act => { const day = addDays(date, by), is = n + by; return { id: by < 0 ? 'before' : 'after', label: is === 0 ? 'Today' : Math.abs(is) === 1 ? named(is, day) : weekdayName(day), glyph: by < 0 ? 'back' : 'next', href: is === 0 ? '/' : `/day/${day}` }; };
  const says = [`${near ? `${weekdayName(date)} ` : ''}${dateName(date, today)}.`, begins].filter(Boolean).join(' '), offs = off ? list('hidden', [{ id: 'hidden', title: off, glyph: 'eye', acts: [{ id: 'choose', label: 'Choose what shows' }] }]) : [];
  const todos = list('to-do', todo.slice(0, a.every ? todo.length : most).map(pulled), { title: left ? `${left} to do` : 'All done', ...(most < todo.length ? { end: { id: 'to-do', label: a.every ? 'Show fewer' : 'See all' } } : {}) });
  // (what's on the wheel isn't listed again under it)
  if (whole4) {
    const week = mondayOf(date); return { does, paper: {
      title: named(n, date), says, look: 'full', ...(a.scene ? { scene: a.scene } : {}), up: { href: week === mondayOf(today) ? '/week' : `/week/${week}`, label: 'Week' }, acts: sayAct(),
      parts: [...a.notes.filter((x) => x.k === 'say'), arc, ...(held.size ? afterOf(a.next, addDays(date, 1), after, today) : []), ...acts('now', [none && !been && { id: 'add', label: 'Add something', kind: 'go' }, ...(first ? row(first).acts ?? [] : [])]), ...a.notes.filter((x) => x.k !== 'say'), ...missing(a.missing),
        ...list('later', timed.filter((m) => !held.has(m.id)).map(row), { title: 'Also that day' }), ...todos, ...tiles, ...whole, ...offs, ...acts('turn', [to(-1), to(1)])],
    } };
  }
  return { does, paper: {
    title: named(n, date), says, look: 'full', ...(a.scene ? { scene: a.scene } : {}), up: { href: '/', label: 'Today' }, acts: addActs(true),
    parts: [...a.notes.filter((x) => x.k === 'say'), arc, ...(first ? list('next', [row(first)]) : []), ...acts('now', [none && !been && { id: 'add', label: 'Add something', kind: 'go' }]), ...a.notes.filter((x) => x.k !== 'say'), ...missing(a.missing),
      ...list('later', timed.map(row), { title: near ? `Later ${named(n, date).toLowerCase()}` : 'Later that day' }), ...todos, ...tiles, ...whole,
      ...offs, ...acts('turn', [to(-1), to(1), { id: 'week', label: 'Week', glyph: 'calendar', href: `/week/${date}` }])],
  } };
}
