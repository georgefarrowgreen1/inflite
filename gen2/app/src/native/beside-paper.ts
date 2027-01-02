// Two pages that hang off something they've done, for the app to draw from 14 on: one part of it (a lap, or one of its best), with the same road or the same length on other days, and all of it beside another like it. What the web has in place on
// its one long page (Measured, Compare and Together in ../screens/fitness/through.tsx), each about one picture here. The sums and the words are ../screens/fitness/stretch.ts's. Pure.
import type { FitActivity, Sport } from '@inflite/contract';
import type { ReadPoint } from '@inflite/ui';
import { cap, inHeight, longWay } from '../parts/words.ts';
import { hrefTo, whenSaid } from '../screens/fitness/done.ts';
import { clock, lasting, placesOf, stretchOf, wayName, wentSaid, type Beside, type Each, type Lanes, type Stretch } from '../screens/fitness/stretch.ts';
import { INK, shareOf, tell } from './deep-bits.ts';
import { list, quietly } from './bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Part, Row } from './paper.ts';
import type { Deep, DeepFacts, DeepStop } from './parts-deep.ts';

/** How many places a finger lands on: about one to every seven points. */
const PLACES = 60;
/** The same stretch of another like it. `road`: it went the same way; otherwise it's its best of the same length. */
export interface Beat { id: string; title: string; day: string; secs: number; said: string; road: boolean }
export interface OnePart { a: FitActivity; each: Each; lanes: Lanes | null; stretch: Stretch; /** “Lap 2”, “Best 5 minutes” */ name: string; /** which of the lanes, by its name */ lane: string; /** null: still being looked at */ others: Beat[] | null; /** why some of them aren't here */ why: string; today: string; notes: Part[]; /** its address, with what says which part */ up: string }

/** What the picture goes from and to, for anyone it's read out to: in what it's measured in, as they read it. A pace is said as the speed it is, so that faster is more. */
function heardIn(name: string, sport: Sport, low: number, high: number): Deep['scale'] {
  const fast = name === 'Pace' || name === 'Speed', by = fast ? 3600 / longWay().metres : name === 'Height' ? inHeight(1) : 1, turns = sport === 'ride' ? 'turns a minute' : sport === 'run' || sport === 'walk' ? 'steps a minute' : 'strokes a minute', to = (v: number) => Math.round(v * by * 100) / 100;
  return { low: to(low), high: to(high), unit: fast ? longWay().fast : name === 'Height' ? by === 1 ? 'metres' : 'feet' : name === 'Power' ? 'watts' : name === 'Heart rate' ? 'beats a minute' : name === 'Cadence' ? turns : name.toLowerCase() };
}
/** What was measured between those two, one of them at a time. Null where that's too short to have a shape. */
function shape(o: OnePart): Deep | null {
  const l = o.lanes, on = l?.lanes.find((x) => x.name === o.lane) ?? l?.lanes[0]; if (!l || !on) return null; const [from, to] = placesOf(l, o.stretch), step = Math.max(1, (to - from + 1) / PLACES), at = Array.from({ length: Math.min(PLACES, to - from + 1) }, (_, i) => Math.min(to, from + Math.floor(i * step))), got = at.map((i) => on.values[i]), known = got.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)); if (known.length < 3) return null;
  const least = Math.min(...known), most = Math.max(...known), room = Math.max(most - least, most * .1, 1e-6), low = Math.max(0, least - room * .25), high = most + room * .1, unit = on.unit ? ` ${on.unit}` : '', read = (v: number) => `${on.format(v)}${unit}`, ink = on.name === 'Heart rate' ? INK.heart : INK.middle;
  const stops = at.flatMap((i, n): DeepStop[] => { const v = got[n]; return typeof v === 'number' && Number.isFinite(v) ? [{ id: String(i), at: Math.round(n / (at.length - 1) * 1000) / 1000, values: [shareOf(v - low, high - low)], foot: l.clock[i]!, figs: [read(v)], beside: `at ${l.clock[i]}`, said: `${l.clock[i]}. ${read(v)}` }] : []; }), rest = stops.reduce((x, y) => y.values[0]! > x.values[0]! ? y : x), end = at.at(-1)!;
  return { mark: 'curve', name: `${on.name}, ${o.name.toLowerCase()}`, inks: [ink], stops, rest: rest.id, runs: 'both', tall: 262, axis: [{ at: 0, label: l.clock[from]! }, { at: .5, label: l.clock[at[at.length >> 1]!]! }, { at: 1, label: l.clock[end]! }], big: true, figs: [{ id: 'it', label: on.name, ink }], title: lasting(o.stretch.to - o.stretch.from), text: `From ${clock(o.stretch.from)} to ${clock(o.stretch.to)}.`, scale: heardIn(on.name, o.a.sport, low, high),
    ...(l.lanes.length > 1 ? { pick: { id: 'lane', label: 'What’s drawn', on: on.name, items: l.lanes.map((x) => ({ id: x.name, label: x.name })) } } : {}) };
}
export function partOf(o: OnePart): Page {
  const { a, others } = o, w = stretchOf(o.each, o.stretch), secs = o.stretch.to - o.stretch.from, d = shape(o), items: DeepFacts['items'] = w ? [w.power !== undefined && { id: 'power', value: `${w.power} W`, label: 'Power', ink: INK.middle }, w.heart !== undefined && { id: 'heart', value: String(w.heart), label: 'Heart', ink: INK.heart, said: `Heart rate ${w.heart}` }, w.metres !== undefined && { id: 'far', value: wayName(w.metres), label: 'Distance' }].filter((x) => !!x) : [];
  const roads = others?.filter((x) => x.road) ?? [], bests = others?.filter((x) => !x.road) ?? [], row = (x: Beat): Row => { const by = Math.round(x.secs - secs); return { id: x.id, title: x.title, detail: [whenSaid(x.day, o.today), x.road && lasting(x.secs), x.said].filter(Boolean).join(', '), ...(x.road ? { end: by ? `${clock(Math.abs(by))} ${by > 0 ? 'slower' : 'faster'}` : 'The same time' } : {}), href: hrefTo(x.id) }; };
  return { title: o.name, says: a.title, look: 'plain', up: { href: o.up, label: a.title }, parts: [...o.notes, ...(d ? [{ id: 'part', k: 'deep' as const, ...d, ...(items.length ? { facts: items } : {}) }] : [tell('part', lasting(secs), { text: `From ${clock(o.stretch.from)} to ${clock(o.stretch.to)}${w && wentSaid(w, a.sport) ? `: ${wentSaid(w, a.sport)}` : ''}.` })]),
    ...list('roads', roads.map(row), { title: 'The same road before' }), ...list('bests', bests.map((x) => row(x)), { title: `Their best ${lasting(secs)}` }), ...(a.same.length ? quietly('why', others ? o.why : 'Looking at the others like it.') : [])] };
}

/** One of the two drawn over the other, by how far along they were. `both`: what was made of them (besideOf); null where they've nothing in common, and undefined while the other one's on its way. */
export interface Two { a: FitActivity; other: FitActivity['same'][number]; both: { name: string; points: ReadPoint[]; summary: string } | null | undefined; kinds: Beside[]; kind: Beside; lost: string | null; today: string; notes: Part[]; at: string }
const kindName = (k: Beside, sport: Sport) => k === 'power' ? 'Power' : k === 'heart' ? 'Heart rate' : sport === 'ride' || sport === 'row' ? 'Speed' : 'Pace';
export function twoOf(o: Two): Page {
  const { a, other, both } = o, when = cap(whenSaid(other.day, o.today)), base: Omit<Page, 'parts'> = { title: 'Side by side', says: a.title, look: 'plain', up: { href: o.at, label: a.title }, ...(a.same.length > 1 ? { acts: [{ id: 'which', label: when, acts: a.same.slice(0, 5).map((x) => ({ id: `beside:${x.id}`, label: [x.title, whenSaid(x.day, o.today)].join(', '), on: x.id === other.id })) }] } : {}) };
  const its = list('other', [{ id: other.id, title: other.title, detail: whenSaid(other.day, o.today), href: hrefTo(other.id) }]); if (o.lost) return { ...base, parts: [...o.notes, tell('none', 'The other one couldn’t be opened', { text: o.lost }), ...acts('try', [{ id: 'again', label: 'Try again' }]), ...its] };
  if (both === undefined) return { ...base, parts: [tell('none', 'Opening the other one')], waiting: true }; if (!both) return { ...base, parts: [...o.notes, tell('none', 'They have nothing in common to draw', { text: 'One of them doesn’t say how far it had gone.' }), ...its] };
  const all = both.points, known = all.flatMap((p) => [p.value, p.second]).filter((v): v is number => typeof v === 'number' && v > 0), least = Math.min(...known), most = Math.max(...known), low = Math.max(0, least - (most - least) * .15), high = most + Math.max((most - least) * .1, most * .02), up = (v: number | null | undefined) => typeof v === 'number' ? shareOf(v - low, high - low) : null;
  const stops = all.flatMap((p, i): DeepStop[] => { if (typeof p.value !== 'number' && typeof p.second !== 'number') return []; const [x = '', y = ''] = p.said.split(', and '); return [{ id: String(i), at: Math.round(i / (all.length - 1) * 1000) / 1000, values: [up(p.value), up(p.second)], foot: p.at, figs: [/^nothing$/i.test(x) ? '' : x, /^nothing$/i.test(y) ? '' : y], said: `${p.at}. ${p.said}` }]; }), m = /^Yours was (.+) on average over the first (.+), and the other one (.+)$/.exec(both.summary);
  const d: Deep = { mark: 'curve', name: `${both.name}, this one and ${other.title}`, inks: [INK.middle, null], stops, rest: stops[stops.length >> 1]!.id, runs: 'both', tall: 290, axis: all.flatMap((p, i) => p.tick ? [{ at: Math.round(i / (all.length - 1) * 1000) / 1000, label: p.tick }] : []), figs: [{ id: 'this', label: 'This one', ink: INK.middle, part: 0 }, { id: 'that', label: when, part: 1 }], title: m ? `${m[1]}, against ${m[3]}` : both.summary, ...(m ? { text: `On average, over the first ${m[2]}.` } : {}), scale: heardIn(both.name, a.sport, low, high), ...(o.kinds.length > 1 ? { pick: { id: 'kind', label: 'What to compare', on: o.kind, items: o.kinds.map((k) => ({ id: k, label: kindName(k, a.sport) })) } } : {}) };
  return { ...base, parts: [...o.notes, { id: 'two', k: 'deep', ...d }, ...its] };
}
