// The words for the sun on someone's solar panels, today and tomorrow, and for which way they face and how steep they are. Pure.
import type { ChartOf } from '../../parts/sky.ts';
import { HOUR, cap, dayAt, dayShort, listOf, timeAt } from '../../parts/words.ts';
import type { More } from './outings.ts';
import type { Chosen } from './telling.ts';

export type Roof = Chosen['choices']['roofs'][number]; export type SunDay = NonNullable<More['solar']>['days'][number]; type Spell = SunDay['sunny'][number];
export const MOST_ROOFS = 6;
/** (an answer that was kept here by the version before has none) */
export const roofsOf = (c: Chosen | undefined): Roof[] => c?.choices.roofs ?? [];
const FACES: Record<Roof['faces'], string> = { s: 'South', sw: 'South-west', w: 'West', nw: 'North-west', n: 'North', ne: 'North-east', e: 'East', se: 'South-east' };
export const faces = (Object.keys(FACES) as Roof['faces'][]).map((value) => ({ value, label: FACES[value] }));
/** Slopes as someone would say them, with what they'd measure. */
const SLOPES: [number, string][] = [[0, 'Flat'], [10, 'Nearly flat, 10°'], [15, 'Shallow, 15°'], [20, 'Shallow, 20°'], [25, 'Quite shallow, 25°'], [30, 'Like many houses, 30°'], [35, 'Like most houses, 35°'], [40, 'Like many houses, 40°'], [45, 'Steep, 45°'], [50, 'Steep, 50°'], [60, 'Very steep, 60°'], [90, 'Upright, like a wall']];
/** Those to choose from, with theirs among them whatever it is. */
export const slopes = (its: number) => [...SLOPES, ...SLOPES.some(([n]) => n === its) ? [] : [[its, `${its}°`] as [number, string]]].sort((a, b) => a[0] - b[0]).map(([n, label]) => ({ value: String(n), label }));
/** "Faces south at 35°. 3.6 kW.", and where, when they aren't all in one place */
export function roofSays(r: Roof, all: Roof[]): string {
  const way = FACES[r.faces].toLowerCase(); return [all.some((x) => x.place !== r.place) && r.place, r.pitch === 0 ? 'Flat' : r.pitch === 90 ? `Upright, facing ${way}` : `Faces ${way} at ${r.pitch}°`, r.kw !== null && `${r.kw} kW`].filter(Boolean).map((s) => `${s}.`).join(' ');
}
/** What was typed for a size: null for nothing, and undefined for what isn't one. */
export function sizeFrom(typed: string): number | null | undefined { const s = typed.replace(/\s*k\s*wp?\s*$/i, '').trim().replace(',', '.'); if (!s) return typed.trim() ? undefined : null; const n = Number(s); return Number.isFinite(n) && n >= .1 && n <= 50 ? Math.round(n * 100) / 100 : undefined; }
/** Those there are now with this one among them: in place of itself, or where it was, or last. What another device did meanwhile stays. */
export const withRoof = (now: Roof[], r: Roof, at = now.length): Roof[] => now.some((x) => x.id === r.id) ? now.map((x) => x.id === r.id ? r : x) : [...now.slice(0, at), r, ...now.slice(at)];
/** "Roof", and "Roof 2" beside it */
export const nameFor = (all: Pick<Roof, 'name'>[]): string => { for (let n = 1; ; n++) { const name = n === 1 ? 'Roof' : `Roof ${n}`; if (!all.some((r) => r.name.toLowerCase() === name.toLowerCase())) return name; } };

/* ---- the sun on them ---- */
const end = (s: Spell) => Date.parse(s.to), from = (all: Spell[], zone: string) => `from ${listOf(all.map((s) => `${timeAt(zone, s.from)} to ${timeAt(zone, s.to)}`))}`;
/** Those there still are of the two: what's been kept a while may have one that's over. */
export const daysLeft = (days: SunDay[] | undefined, zone: string, now: number) => (days ?? []).filter((d) => d.date >= dayAt(zone, now));
/** Today and tomorrow in one line: "Sun on your panels from 11:00 to 15:00 today, and from 10:00 to 14:00 tomorrow." */
export function sunSays(days: SunDay[], zone: string, now: number): string {
  const day = dayAt(zone, now), today = days.find((d) => d.date === day), next = days.find((d) => d.date > day), left = today?.sunny.filter((s) => end(s) > now) ?? [], soon = next?.sunny.length ? from(next.sunny, zone) : '', on = left[0] && Date.parse(left[0].from) <= now, rest = on ? left.slice(1) : left;
  if (!today) return next ? soon ? `Sun on your panels tomorrow, ${soon}.` : 'Not much sun on your panels tomorrow.' : '';
  if (left.length) return `Sun on your panels ${on ? `now, until ${timeAt(zone, left[0]!.to)}${rest.length ? `, then ${from(rest, zone)}` : ''}` : `${from(left, zone)} today`}${!next ? '.' : soon ? `, and ${soon} tomorrow.` : '. Not much tomorrow.'}`;
  const none = `${today.sunny.length ? 'No more' : 'Not much'} sun on your panels today`; return !next ? `${none}.` : soon ? `${none}. Tomorrow, ${soon}.` : today.sunny.length ? `${none}, and not much tomorrow.` : `${none} or tomorrow.`;
}
const made = (n: number) => `${n.toLocaleString('en-GB', { maximumFractionDigits: 1 })} kWh`;
/** When they'd do best, which is when to use it, and about how much there'd be. */
export function bestSays(days: SunDay[], zone: string, now: number): string {
  const day = dayAt(zone, now), d = days.find((x) => x.best && end(x.best) > now), b = d?.best, on = d && dayShort(d.date, day), sized = days.filter((x) => x.kwh !== undefined).map((x) => `${made(x.kwh!)} ${dayShort(x.date, day)}`);
  return [b && (Date.parse(b.from) <= now ? `They’re at their best now, until ${timeAt(zone, b.to)}: a good time for the washing machine.` : `They’ll do best ${on} ${from([b], zone)}, a good time for the washing machine.`), sized.length && `They could make about ${listOf(sized)}.`].filter(Boolean).join(' ');
}
/** The day worth looking at first: today, until there's only tomorrow's to come. */
export const firstDay = (days: SunDay[], now: number): number => { const [a, b] = days; return a && b && !a.sunny.some((s) => end(s) > now) && b.sunny.length ? 1 : 0; };
const share = (n: number) => `${Math.round(n * 100)}%`, covers = (all: Spell[], at: string) => all.some((s) => s.from <= at && at < s.to);
/** The shape of a day: how hard they'd be working, hour by hour. Always against all they could do, so that a grey day never looks like a bright one. */
export function sunChart(d: SunDay, zone: string, today: string): ChartOf {
  const top = d.hours.reduce((a, h) => h.power > a.power ? h : a, d.hours[0] ?? { at: '', power: 0 }), many = d.each.length > 1;
  return { kind: 'bar', label: `Sun on your panels ${dayShort(d.date, today)}, by the hour`, zero: true, least: 50, format: (n) => `${Math.round(n)}%`, summary: top.power > 0 ? `Strongest at about ${timeAt(zone, top.at)}, at ${share(top.power)} of full power.` : '',
    points: d.hours.map((h) => { const on = d.each.filter((e) => covers(e.sunny, h.at)).map((e) => e.name), at = timeAt(zone, h.at); return { at: `${at} to ${timeAt(zone, Date.parse(h.at) + HOUR)}`, value: h.power * 100, said: `${share(h.power)} of full power.${on.length && many ? ` Sun on ${on.length === d.each.length ? 'all of them' : listOf(on)}.` : ''}`, ...(Number(at.slice(0, 2)) % 3 === 0 && at.endsWith(':00') ? { tick: at } : {}) }; }) };
}
/** Each by itself, when there's more than one. */
export const eachSays = (d: SunDay, zone: string): [string, string][] => d.each.length < 2 ? [] : d.each.map((e) => [e.name, e.sunny.length ? cap(listOf(e.sunny.map((s) => `${timeAt(zone, s.from)} to ${timeAt(zone, s.to)}`))) : 'Not much sun']);
