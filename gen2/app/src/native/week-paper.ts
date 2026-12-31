// Your week, for the app to draw: the seven days side by side, each under its own weather, and then what's on each. The words are the web's (../parts/week.ts, ../parts/days.ts).
// Like the web's own it has everything: what's hidden from Today is only hidden there. Pure.
import { firstOf, mondayOf, monthTitle, over, slotName, sumUp, weekName, type View } from '../parts/days.ts';
import { hrefOf, type Moment } from '../parts/kinds.ts';
import { glyphFor } from '../parts/sky.ts';
import { asks, nameIn } from '../parts/shows.ts';
import { glyphOf, saysOf } from '../parts/today.ts';
import { dayWords, hrefOfDay, isEmpty, weekOf } from '../parts/week.ts';
import { addDays, dayAt, daysFrom, degrees, timeAt, weekdayName } from '../parts/words.ts';
import { addActs, sayAct } from './add-acts.ts';
import { list, missing, type Away } from './bits.ts';
import { acts, over as stands, type Page } from './page-bits.ts';
import type { Part, Row, Scene } from './paper.ts';
import { throughOf } from './scene.ts';

export interface Asked { from: string; days: View[]; now: number; today: string; zone: string; missing: Away[]; notes: Part[]; scene?: Scene; /** they've hidden the weather */ bare?: boolean; /** the app has the glass look, and what came with it (./here.ts) */ glassy?: boolean; /** it's the app that was built from the ground up: a plain page of seven days, each under its own sky, between a day and its month */ whole?: boolean; /** it's the one the app keeps to open on another time (./keep.ts), without what isn't to be on the phone for that long */ kept?: boolean }
const rowOf = (m: Moment, d: View, now: number): Row => { const { title, detail } = saysOf(m), end = m.slot === 'timed' && m.at ? timeAt(d.zone, m.at) : m.sealed ? 'Sealed' : slotName(m); return { id: `${d.date}:${m.id}`, title, ...(detail ? { detail } : {}), end, glyph: m.sealed ? 'lock' : glyphOf(m), href: hrefOf(m), ...(over(m, now) ? { tone: 'past' } : {}) }; };
const hourAt = (zone: string, at: string) => { const t = timeAt(zone, at); return Math.round((Number(t.slice(0, 2)) + Number(t.slice(3, 5)) / 60) * 100) / 100; };
/** What's at a time that day, for along its hours. (What's still being asked or voted on isn't somewhere to be) */
const plansOf = (d: View) => d.moments.filter((m) => m.slot === 'timed' && m.at && dayAt(d.zone, m.at) === d.date && !asks(m) && m.type !== 'message' && !(m.type === 'event' && m.id.includes('#'))).map((m) => ({ at: hourAt(d.zone, m.at!), glyph: m.sealed ? 'lock' : m.with?.length ? 'people' : glyphOf(m) })).toSorted((x, y) => x.at - y.at);
/** What's on it by name, as one line: "Easy run, Call with Amir and 2 more". */
export function namesOf(d: View, been: boolean): string { const all = d.moments.map(nameIn), few = all.length > 3 ? 2 : 3; return !all.length ? been ? 'Nothing planned' : 'Nothing yet' : `${all.slice(0, few).join(', ')}${all.length > few ? ` and ${all.length - few} more` : ''}`; }
/** What the kept one leaves out: money, messages, what's sealed, and what waits for their answer, whether InFlite suggested it or people are voting on it. */
const stays = (m: Moment) => m.type !== 'money' && m.type !== 'message' && !m.sealed && !asks(m) && !(m.type === 'event' && (m.slot === 'to-do' || m.id.includes('#')));
/** Which month a week is most of, and where that is. */
const monthUp = (from: string, today: string) => { const m = firstOf(from <= today && today < addDays(from, 7) ? today : addDays(from, 3)); return { href: m === firstOf(today) ? '/month' : `/month/${m.slice(0, 7)}`, label: monthTitle(m, today) }; };
export function weekPaper(a: Asked): Page {
  // (nor does the kept one say what's gone wrong, which may be with any of those, or that there's nothing on a day that only has them)
  const dates = Array.from({ length: 7 }, (_, i) => addDays(a.from, i)), all = (date: string) => a.days.find((d) => d.date === date), of = (date: string) => { const d = all(date); return d && a.kept ? { ...d, moments: d.moments.filter(stays) } : d; }, only = (date: string) => !!all(date)?.moments.length && !of(date)?.moments.length, notes = a.kept ? [] : a.notes, away = a.kept ? [] : missing(a.missing), empty = isEmpty(weekOf(a.from, a.days, a)) && !a.missing.length;
  // (how warm each is beside the others: where its line starts and ends, of the coldest and the warmest of them all)
  const heats = !a.glassy || a.bare ? [] : dates.flatMap((date) => { const w = of(date)?.weather?.day; return w ? [w] : []; }), cold = Math.min(...heats.map((w) => w.low)), span = Math.max(1, Math.max(...heats.map((w) => w.high)) - cold), part = (t: number) => Math.round((t - cold) / span * 100) / 100;
  const items = dates.map((date) => { const d = of(date), w = a.bare ? undefined : d?.weather?.day; return { day: date, short: weekdayName(date).slice(0, 1), name: date === a.today ? 'Today' : weekdayName(date), says: d && !only(date) ? sumUp(d) : '', count: d?.moments.length ?? 0, href: hrefOfDay(date), ...(w ? { glyph: glyphFor(w.sky), high: degrees(w.high), low: degrees(w.low), ...(heats.length > 1 ? { from: part(w.low), to: part(w.high) } : {}) } : {}) }; });
  if (a.whole) {
    const n = daysFrom(mondayOf(a.today), a.from) / 7, to = (by: number) => n + by === 0 ? '/week' : `/week/${addDays(a.from, by * 7)}`, days = items.map(({ day, short, name, count, glyph, high, low }) => {
      const d = of(day), w = a.bare ? undefined : d?.weather, skies = w ? throughOf(d!) : [], up = w?.day?.sunrise, down = w?.day?.sunset;
      return { day, short, name, says: d && !only(day) ? namesOf(d, day < a.today) : '', count, href: day === a.today ? '/' : hrefOfDay(day), ...(glyph ? { glyph } : {}), ...(high ? { high } : {}), ...(low ? { low } : {}), ...(skies.length ? { skies } : {}), ...(up && down ? { up: hourAt(d!.zone, up), down: hourAt(d!.zone, down) } : {}), plans: d ? plansOf(d) : [] };
    });
    return { title: n === 0 ? 'This week' : n === 1 ? 'Next week' : n === -1 ? 'Last week' : weekName(a.from, a.today), ...(empty ? { says: n < 0 ? 'Nothing was planned' : n ? 'Nothing planned yet' : 'Nothing on this week' } : Math.abs(n) < 2 ? { says: weekName(a.from, a.today) } : {}), look: 'plain', up: monthUp(a.from, a.today), acts: sayAct(),
      parts: [...notes.filter((x) => x.k === 'say'), { id: 'days', k: 'days', items: days, ...(n === 0 ? { on: a.today } : {}) }, ...notes.filter((x) => x.k !== 'say'), ...away, ...acts('turn', [{ id: 'before', label: 'The week before', glyph: 'back', small: true, href: to(-1) }, { id: 'after', label: 'The week after', glyph: 'next', small: true, href: to(1) }])] };
  }
  // (the days that have been are folded away, as they are on the day itself)
  const n = daysFrom(mondayOf(a.today), a.from) / 7, to = (by: number) => n + by === 0 ? '/week' : `/week/${addDays(a.from, by * 7)}`, lists = dates.flatMap((date) => { const d = of(date); return !d?.moments.length ? [] : list(`day:${date}`, d.moments.map((m) => rowOf(m, d, a.now)), date < a.today ? { fold: dayWords(date, a.today) } : { title: dayWords(date, a.today) }); });
  return {
    title: n === 0 ? 'Your week' : n === 1 ? 'Next week' : n === -1 ? 'Last week' : 'Your week', says: empty ? n === 0 ? 'Nothing on this week' : `${weekName(a.from, a.today)}. ${n < 0 ? 'Nothing was planned' : 'Nothing planned'}.` : weekName(a.from, a.today), ...stands(a.scene), up: { href: '/', label: 'Today' }, acts: addActs(!!a.glassy),
    parts: [...notes.filter((x) => x.k === 'say'), { id: 'days', k: 'days', items, on: n === 0 ? a.today : a.from }, ...notes.filter((x) => x.k !== 'say'), ...away, ...lists,
      ...acts('turn', [{ id: 'before', label: 'The week before', glyph: 'back', href: to(-1) }, { id: 'after', label: 'The week after', glyph: 'next', href: to(1) }, { id: 'month', label: 'Month', glyph: 'library', href: '/month' }])],
  };
}
