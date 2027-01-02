// What's on the page of a trip, in the app's page for it (trip.tsx): what the web's says (../screens/trip.tsx), in the same words and the same order. Its days come first, one
// after another down the page, and then all that goes with it. Pure.
import type { Item } from '@inflite/contract';
import { runName } from '../parts/days.ts';
import { glyphOf, hrefOf, kindName, kindOf, type Entry, type Moment } from '../parts/kinds.ts';
import { entrySaid } from '../parts/said.ts';
import type { Part as Booked, Stop, Trip } from '../parts/trip.ts';
import { count, listOf, timeAt } from '../parts/words.ts';
import { list, missing, onward, quietly, type Away } from './bits.ts';
import type { MenuOne } from './plan-paper.ts';
import type { Act, Face, Paper, Part, Row } from './paper.ts';

export interface TripIn {
  /** it draws every page (`whole()`): what was the web's own page is a sheet over this one */ opens?: boolean;
  at: string; trip: Trip; clock: { now: number; zone: string }; today: string; lead: string; /** whoever goes with it */ people: Face[]; detail: (i: Item) => string | undefined; face: (i: Item) => Face;
  days: { from: string; to: string; stops: Stop[]; sky?: string }[]; notes: string; missing: Away[] | undefined; groups: [string, Item[]][]; costs: Item[]; cost: string; map: { places: number; routes: number };
  packing: { id: string; sealed?: boolean; title: string; checks: { id: string; text: string; done: boolean }[]; locked: boolean } | 'none' | null; changes: boolean; /** why it can't be changed here */ fixed?: string; because?: { text: string; undo: boolean }; menu: MenuOne[]; history: Entry[]; foot: string; over: Part[];
}
const GLYPHS: Record<Booked['kind'], string> = { flight: 'send', train: 'route', ferry: 'waves', coach: 'route', car: 'route', stay: 'home', activity: 'flag', other: 'trip' }, FEW = 6;
export const bookedId = (s: Stop): string => `part:${s.id}`, momentAct = (m: Moment, i: number): string => `do:${i}:${m.id}`;
function stopRow(s: Stop, o: TripIn): Row {
  const m = s.moment, { now, zone } = o.clock;
  if (!m) { const p = s.part!; return { id: `stop:${s.id}`, title: s.title, ...(s.detail ? { detail: s.detail } : {}), end: s.time, glyph: GLYPHS[p.kind], ...(Date.parse(p.ends ?? s.at!) <= now ? { tone: 'past' as const } : {}), ...(o.changes ? { press: bookedId(s) } : {}), ...(p.ticket ? { acts: [{ id: `ticket:${s.id}`, label: 'Ticket', href: `/file/${p.ticket}` }] } : {}) }; }
  const end = m.slot === 'timed' && m.at ? timeAt(zone, m.at) : m.sealed ? 'Sealed' : m.from, acts = m.actions.map((x, i): Act => ({ id: momentAct(m, i), label: x.label, ...(x.href && !x.route && x.href.startsWith('/') ? { href: x.href } : {}) }));
  return { id: `stop:${s.id}`, title: m.title, ...(m.detail ? { detail: m.detail } : {}), ...(end ? { end } : {}), glyph: m.sealed ? 'lock' : glyphOf(m), ...(m.past ? { tone: 'past' as const } : {}), href: hrefOf(m), ...(acts.length ? { acts } : {}) };
}
function itemRow(x: Item, o: TripIn): Row { const kind = kindOf(x), detail = o.detail(x), who = kind === 'person' || kind === 'business'; return { id: `item:${x.id}`, title: x.title || 'Untitled', ...(detail ? { detail } : {}), end: x.sealed ? 'Sealed' : kindName(x), ...(who ? { face: o.face(x) } : { glyph: x.sealed ? 'lock' : glyphOf(x) }), href: hrefOf(x) }; }
function packed(p: TripIn['packing'], o: TripIn): Part[] {
  if (!p) return []; if (p === 'none') return o.fixed ? [] : list('packing', [{ id: 'packing', title: 'Start a packing list', glyph: 'list', press: 'pack' }], { title: 'Packing' });
  if (p.sealed) return list('packing', [{ id: 'packing', title: p.title, end: 'Sealed', glyph: 'lock', href: `/list/${p.id}` }], { title: 'Packing' });
  const left = p.checks.filter((c) => !c.done), said = !p.checks.length ? 'Nothing on it yet' : left.length ? `${p.checks.length - left.length} of ${p.checks.length} packed` : 'All packed';
  return list('packing', left.length ? left.slice(0, FEW).map((c) => ({ id: `pack:${c.id}`, title: c.text, ...(p.locked ? {} : { tick: { id: `pack:${c.id}`, on: false, todo: true } }) })) : [{ id: 'packing', title: said, glyph: 'list', href: `/list/${p.id}` }], { title: left.length ? `Packing: ${said}` : 'Packing', ...(left.length ? { end: { id: 'list', label: left.length > FEW ? `See all ${p.checks.length}` : 'Open the list', href: `/list/${p.id}` } } : {}) });
}
export function tripPaper(o: TripIn): Omit<Paper, 'at'> {
  const { now, zone } = o.clock, names = o.people.map((p) => p.name.split(' ')[0]!), says = [o.lead, names.length > 4 ? `with ${count(names.length, 'other')}` : names.length ? `with ${listOf(names)}` : ''].filter(Boolean).join(', '), title = o.trip.title || 'Untitled', where = [o.map.places && count(o.map.places, 'place'), o.map.routes && count(o.map.routes, 'route')].filter(Boolean).join(' and ');
  return { title, ...(says ? { says } : {}), look: 'plain', hero: { sort: 'trip', ...(o.people.length ? { faces: o.people.slice(0, 5) } : { glyph: 'trip' }), big: title, ...(says ? { says } : {}) }, up: { href: '/library?kind=trip', label: 'Trips' }, parts: [
    ...o.over, ...(o.fixed ? list('fixed', [{ id: 'fixed', title: o.fixed, glyph: 'lock' }]) : []), ...(o.because ? list('because', [{ id: 'because', title: o.because.text, glyph: 'repeat', ...(o.because.undo ? { acts: [{ id: 'because:undo', label: 'Undo' }] } : {}) }]) : []),
    ...(o.notes ? [{ id: 'notes', k: 'say', text: o.notes } satisfies Part] : []), ...missing(o.missing),
    // (each is drawn on the line of them down the page, by its id)
    ...(o.days.length ? o.days.flatMap((d) => [...list(`day:${d.from}`, d.stops.length ? d.stops.map((s) => stopRow(s, o)) : [{ id: `none:${d.from}`, title: 'Nothing planned.', tone: 'past' }], { title: runName(d.from, d.to, o.today) }), ...quietly(`sky:${d.from}`, d.sky)]) : quietly('undated', o.fixed ? 'It has no dates yet.' : 'It has no dates yet. Add what’s booked, or choose Change to say when it is.')),
    ...packed(o.packing, o), ...o.groups.flatMap(([name, all]) => list(`with:${name}`, all.map((x) => itemRow(x, o)), { title: name })), ...list('costs', o.costs.map((x) => itemRow(x, o)), { title: `Costs: ${o.cost}` }),
    ...(where ? list('map', [{ id: 'map', title: 'On the map', detail: where, glyph: 'pin', ...onward(o.at, 'map', o.opens) }]) : []), ...quietly('whose', o.foot),
    ...list('history', o.history.map((e): Row => ({ id: `past:${e.id}`, title: e.say, detail: `${entrySaid(e, zone, now)}${e.undo === 'cannot' && e.reason ? ` ${e.reason}` : ''}`, ...(e.undo === 'done' ? { end: 'Undone' } : {}), ...(e.undo === 'can' ? { acts: [{ id: `undo:${e.id}`, label: 'Undo' }] } : {}) })), { fold: 'History' }),
  ], acts: [...(o.changes ? [{ id: 'add', label: 'Add to the trip', glyph: 'plus' }] : []), ...(o.menu.length ? [{ id: 'more', label: 'More', glyph: 'more', acts: o.menu.map((m, i): Act => ({ id: `menu:${i}`, label: m.label, ...(m.glyph ? { glyph: m.glyph } : {}), ...(m.href ? { href: m.href } : {}), ...(m.danger ? { kind: 'danger' } : {}) })) }] : [])] };
}
