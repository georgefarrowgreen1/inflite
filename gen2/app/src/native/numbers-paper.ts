// Their numbers, for the app to draw: the one that matters most, what it was before, the rest, and where each zone begins (../screens/fitness/numbers.tsx). The words and the sums are the web's own. Pure.
import type { NumberName } from '@inflite/contract';
import { dateName, monthName } from '../parts/words.ts';
import { chartOf, laid, midOf, nameOf, sinceSaid, standing, typedOf, valueSaid, whyOf, zoneTables, ORDER, type Known, type Stands } from '../screens/fitness/numbers-said.ts';
import type { Held } from '../screens/fitness/numbers-wait.ts';
import { perKilo } from '../screens/fitness/says.ts';
import { list, quietly } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part } from './paper.ts';

/** Which one's large: the first of these that's known. */
const FIRST: NumberName[] = ['ftp', 'run', 'heart', 'swim', 'max', 'weight', 'rest', 'height'], GLYPH: Record<NumberName, string> = { ftp: 'fitness', heart: 'heart', max: 'heart', rest: 'moon', weight: 'gauge', run: 'shoes', swim: 'waves', height: 'person' };
const LARGE: Partial<Record<NumberName, string>> = { ftp: 'What you can hold for an hour', run: 'What you can run for an hour', swim: 'What you can swim for an hour', heart: 'Your heart over a hard hour' };
const SMALL: Record<NumberName, string> = { ftp: 'watts', heart: 'threshold heart', max: 'highest heart', rest: 'resting heart', weight: 'kilos', run: 'running pace', swim: 'swimming pace', height: 'centimetres' };
/** What's after the figure: "watts", " a km" */
const unitOf = (what: NumberName) => what === 'ftp' ? 'watts' : what === 'heart' || what === 'max' || what === 'rest' ? 'beats a minute' : what === 'weight' ? 'kilos' : what === 'height' ? 'cm' : valueSaid(what, 240).replace(typedOf(what, 240), '').trim();
export type Zoned = 'power' | 'heart' | 'pace';
export const isZoned = (s: string | undefined): s is Zoned => s === 'power' || s === 'heart' || s === 'pace';
const KIND: Record<string, Zoned> = { Power: 'power', 'Heart rate': 'heart', 'Running pace': 'pace' };

/** "Up 7 since November": from the one before it, since when this one's been so. */
export function changeSaid(entries: Known['entries'], what: NumberName, today: string): { text: string; way?: 'up' | 'down' } | undefined {
  const its = entries.filter((e) => e.what === what && e.day <= today).sort((a, b) => a.day < b.day ? -1 : 1), now = its.at(-1), was = its.at(-2); if (!now) return; const month = now.day.slice(0, 7) === today.slice(0, 7) ? dateName(now.day, today) : `${monthName(now.day)}${now.day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${now.day.slice(0, 4)}`}`, when = now.day === today ? 'today' : `since ${month}`;
  if (!was || was.value === now.value) return { text: now.day === today ? 'From today' : `The same ${when}` }; const pace = what === 'run' || what === 'swim', up = now.value > was.value, apart = Math.round(Math.abs(now.value - was.value) * 10) / 10;
  return pace ? { text: `${up ? 'Slower' : 'Quicker'} ${when}, from ${typedOf(what, was.value)}`, way: up ? 'down' : 'up' } : { text: `${up ? 'Up' : 'Down'} ${apart} ${when}`, way: up ? 'up' : 'down' };
}
/** Where each begins, the hardest first, as the web's own table says it, with a bar for how hard it is. */
export function bandsOf(d: Known, on: Zoned | null): Part | null {
  const all = zoneTables(d.zones), its = all.find((t) => KIND[t.caption] === on) ?? all[0]; if (!its) return null; const kind = KIND[its.caption]!, heart = kind === 'power' ? d.zones.heart : null, n = its.rows.length;
  const rows = its.rows.map(([name, value], i) => { const from = heart && i > 0 && i < heart.length ? heart[i] : undefined; return { name: name.replace(/^\d+, /, ''), value: value.replace(/ W\b/g, ''), ...(from ? { heart: String(from) } : {}), part: Math.round((.3 + .7 * (i / (n - 1))) * 100) / 100, zone: n === 7 ? i + 1 : [1, 2, 3, 4, 6][i] ?? 7 }; }).reverse();
  return { id: 'zones', k: 'bands', title: 'Your zones', detail: kind === 'power' ? heart ? 'watts, and heart from' : 'watts' : its.head[1].toLowerCase(), rows, ...(all.length > 1 ? { choose: { label: 'Which zones', on: kind, items: all.map((t) => ({ id: KIND[t.caption]!, label: t.caption === 'Heart rate' ? 'Heart' : t.caption === 'Running pace' ? 'Pace' : t.caption })) } } : {}) };
}
export interface Asked { of: Known; waits: readonly Held[]; suggest: Known['suggest']; /** it's being taken up */ using: boolean; zoned: Zoned | null; /** the zones are from before the last change */ zonesLate: boolean; today: string; notes: Part[] }
export function numbersPaper(a: Asked): Page {
  const { of: d, waits, today, suggest: s } = a, entries = laid(d.entries, waits), { known, missing } = standing(d.entries, waits, today), by = new Map(known.map((k) => [k.what, k])), main = FIRST.map((w) => by.get(w)).find((k): k is Stands => !!k), rest = known.filter((k) => k !== main), kilo = perKilo(entries, today);
  const chart = main ? chartOf(entries, main.what, today) : null, was = main && chart ? entries.filter((e) => e.what === main.what && e.day <= today).sort((x, y) => x.day < y.day ? -1 : 1).slice(-24).map((e) => ({ label: e.day === today ? 'Today' : `From ${dateName(e.day, today)}`, value: typedOf(e.what, e.value) })) : [], change = main ? changeSaid(entries, main.what, today) : undefined, bands = bandsOf(d, a.zoned);
  const smalls = [...(kilo ? [{ id: 'kilo', value: kilo.toFixed(1), label: 'watts a kilo', says: `${kilo.toFixed(1)} watts a kilo`, press: 'change:weight' }] : []), ...rest.map((k) => ({ id: k.what, value: typedOf(k.what, k.value), label: SMALL[k.what], says: `${nameOf(k.what)}, ${valueSaid(k.what, k.value)}. ${sinceSaid(k, today)}`, press: `change:${k.what}`, ...(k.waits ? { waits: true as const } : {}) }))];
  const edit: Act = { id: 'edit', label: 'Change a number', glyph: 'edit', acts: ORDER.map((w) => ({ id: `change:${w}`, label: by.has(w) ? nameOf(w) : `Add your ${midOf(w)}`, glyph: GLYPH[w] })) };
  return { title: 'Your numbers', ...(main ? {} : { says: 'Everything is measured against these.' }), look: 'plain', up: { href: '/fitness', label: 'Fitness' }, acts: [edit], parts: [
    ...a.notes, ...(main ? [{ id: 'main', k: 'hold', label: LARGE[main.what] ?? nameOf(main.what), value: typedOf(main.what, main.value), unit: unitOf(main.what), press: `change:${main.what}`, ...(change ? { change } : {}), was } satisfies Part] : []), ...quietly('main:since', main && (main.waits || main.how !== 'you') && sinceSaid(main, today)),
    ...(s ? [{ id: 'suggest', k: 'note', text: s.say, acts: [{ id: 'use', label: a.using ? 'Using it' : `Use ${valueSaid(s.what, s.value)}`, kind: 'go', ...(a.using ? { off: true } : {}) }, { id: 'notnow', label: 'Not now' }] } satisfies Part] : []),
    ...(smalls.length ? [{ id: 'smalls', k: 'smalls', items: smalls } satisfies Part] : []), ...(bands ? [bands, ...quietly('late', a.zonesLate && 'These are from before your last change. They’re worked out when you’re back online.')] : [{ id: 'zones:none', k: 'say', text: 'Add your FTP or your threshold heart rate, and where each of your zones begins is here.', quiet: true } satisfies Part]),
    ...list('missing', missing.map((w) => ({ id: `add:${w}`, title: `Add your ${midOf(w)}`, detail: whyOf(w), glyph: GLYPH[w], press: `change:${w}` })), { title: known.length ? 'You could add' : 'Add what you know' }),
  ] };
}
