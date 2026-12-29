// Your week, for the app to draw: the seven days side by side, each under its own weather, and then what's on each. The words are the web's (../parts/week.ts, ../parts/days.ts).
// Like the web's own it has everything: what's hidden from Today is only hidden there. Pure.
import { mondayOf, over, slotName, sumUp, weekName, type View } from '../parts/days.ts';
import { hrefOf, type Moment } from '../parts/kinds.ts';
import { glyphFor } from '../parts/sky.ts';
import { glyphOf, saysOf } from '../parts/today.ts';
import { dayWords, hrefOfDay, isEmpty, weekOf } from '../parts/week.ts';
import { addDays, daysFrom, degrees, timeAt, weekdayName } from '../parts/words.ts';
import { addActs } from './add-acts.ts';
import { list, missing, type Away } from './bits.ts';
import { acts, over as stands, type Page } from './page-bits.ts';
import type { Part, Row, Scene } from './paper.ts';

export interface Asked { from: string; days: View[]; now: number; today: string; zone: string; missing: Away[]; notes: Part[]; scene?: Scene; /** they've hidden the weather */ bare?: boolean; /** the app has the glass look, and what came with it (./here.ts) */ glassy?: boolean }
const rowOf = (m: Moment, d: View, now: number): Row => { const { title, detail } = saysOf(m), end = m.slot === 'timed' && m.at ? timeAt(d.zone, m.at) : m.sealed ? 'Sealed' : slotName(m); return { id: `${d.date}:${m.id}`, title, ...(detail ? { detail } : {}), end, glyph: m.sealed ? 'lock' : glyphOf(m), href: hrefOf(m), ...(over(m, now) ? { tone: 'past' } : {}) }; };
export function weekPaper(a: Asked): Page {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(a.from, i)), of = (date: string) => a.days.find((d) => d.date === date), empty = isEmpty(weekOf(a.from, a.days, a)) && !a.missing.length;
  // (how warm each is beside the others: where its line starts and ends, of the coldest and the warmest of them all)
  const heats = !a.glassy || a.bare ? [] : dates.flatMap((date) => { const w = of(date)?.weather?.day; return w ? [w] : []; }), cold = Math.min(...heats.map((w) => w.low)), span = Math.max(1, Math.max(...heats.map((w) => w.high)) - cold), part = (t: number) => Math.round((t - cold) / span * 100) / 100;
  const items = dates.map((date) => { const d = of(date), w = a.bare ? undefined : d?.weather?.day; return { day: date, short: weekdayName(date).slice(0, 1), name: date === a.today ? 'Today' : weekdayName(date), says: d ? sumUp(d) : '', count: d?.moments.length ?? 0, href: hrefOfDay(date), ...(w ? { glyph: glyphFor(w.sky), high: degrees(w.high), low: degrees(w.low), ...(heats.length > 1 ? { from: part(w.low), to: part(w.high) } : {}) } : {}) }; });
  // (the days that have been are folded away, as they are on the day itself)
  const n = daysFrom(mondayOf(a.today), a.from) / 7, to = (by: number) => n + by === 0 ? '/week' : `/week/${addDays(a.from, by * 7)}`, lists = dates.flatMap((date) => { const d = of(date); return !d?.moments.length ? [] : list(`day:${date}`, d.moments.map((m) => rowOf(m, d, a.now)), date < a.today ? { fold: dayWords(date, a.today) } : { title: dayWords(date, a.today) }); });
  return {
    title: n === 0 ? 'Your week' : n === 1 ? 'Next week' : n === -1 ? 'Last week' : 'Your week', says: empty ? n === 0 ? 'Nothing on this week' : `${weekName(a.from, a.today)}. ${n < 0 ? 'Nothing was planned' : 'Nothing planned'}.` : weekName(a.from, a.today), ...stands(a.scene), up: { href: '/', label: 'Today' }, acts: addActs(!!a.glassy),
    parts: [...a.notes.filter((x) => x.k === 'say'), { id: 'days', k: 'days', items, on: n === 0 ? a.today : a.from }, ...a.notes.filter((x) => x.k !== 'say'), ...missing(a.missing), ...lists,
      ...acts('turn', [{ id: 'before', label: 'The week before', glyph: 'back', href: to(-1) }, { id: 'after', label: 'The week after', glyph: 'next', href: to(1) }, { id: 'month', label: 'Month', glyph: 'library', href: '/month' }])],
  };
}
