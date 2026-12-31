// Ride: the last one out, over its hills and beside their best round there. The sums are the worker's (../parts/fit/work.ts, `against`), and this says them; until they're in it's only where it went,
// drawn flat. How far ahead is in time moving, and only of one that went the same way round. Pure.
import type { FitActivity, FitBrief } from '@inflite/contract';
import { alongs, decode } from '@inflite/fit/route/line.ts';
import { minutesShort } from '@inflite/ui/more/written.ts';
import { usedOf } from '../parts/fit/workout.ts';
import type { Against } from '../parts/fit/work.ts';
import { count, distance, height, longWay } from '../parts/words.ts';
import { hrefTo } from '../screens/fitness/done.ts';
import { FELT, feltAs } from '../screens/fitness/season-words.ts';
import type { FitsAsk, FitsMade } from './fits-paper.ts';
import { aloud, fitBits, onDay } from './fits-week.ts';
import { cornersOf, lapsAs } from './outings-paper.ts';
import type { FitsFig, FitsRide } from './parts-fits.ts';

type Same = FitActivity['same'][number];
/** Which it is: the newest ride outdoors with a shape, or run or walk; and with none of those, the newest of anything. */
export function rideFor(done: readonly FitBrief[] | null): FitBrief | null { const all = (done ?? []).slice(0, 10), out = (b: FitBrief) => !b.indoor && !!b.shape; return all.find((b) => b.sport === 'ride' && out(b)) ?? all.find((b) => (b.sport === 'run' || b.sport === 'walk') && out(b)) ?? all[0] ?? null; }
/** Those that went round there before, the quickest first. */
export const roundThere = (a: Pick<FitActivity, 'id' | 'same'>): Same[] => a.same.filter((x) => x.route && x.id !== a.id).sort((x, y) => x.minutes - y.minutes);

/* ---- where it went, before any more is known ---- */
const PLACES = 240;
/** Evenly along it, in a box of 1000 with north at the top, as the worker has it when it's read the whole. */
function drawn(b: FitBrief, whole: FitActivity | null): NonNullable<FitsRide['way']> | null {
  const line = whole?.line ? decode(whole.line) : [], flat = line[0] ? Math.cos(line[0][0] * Math.PI / 180) : 1, flats = cornersOf(b.shape) ?? [], points: [number, number][] = line.length > 3 ? line.map(([lat, lon]) => [lon * flat, -lat]) : Array.from({ length: flats.length >> 1 }, (_, i) => [flats[i * 2]!, flats[i * 2 + 1]!]); if (points.length < 3) return null;
  const along = [0]; for (let i = 1; i < points.length; i++) along.push(along[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1])); const all = along.at(-1)!, x0 = Math.min(...points.map((p) => p[0])), y0 = Math.min(...points.map((p) => p[1])), wide = Math.max(Math.max(...points.map((p) => p[0])) - x0, Math.max(...points.map((p) => p[1])) - y0); if (!(all > 0 && wide > 0)) return null;
  let k = 0; const some = Array.from({ length: PLACES }, (_, i) => { const far = i / (PLACES - 1) * all; while (k < along.length - 2 && along[k + 1]! < far) k++; const p = points[k]!, q = points[k + 1]!, long = along[k + 1]! - along[k]!, f = long > 0 ? Math.min(1, (far - along[k]!) / long) : 0; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f] as const; }), a = points[0]!, z = points.at(-1)!;
  const metres = b.distance ?? (line.length > 3 ? alongs(line).at(-1)! : 0), off = metres ? Math.hypot(a[0] - z[0], a[1] - z[1]) / all * metres : Infinity; return { x: some.map((p) => Math.round((p[0] - x0) / wide * 1000)), y: some.map((p) => Math.round((p[1] - y0) / wide * 1000)), loop: metres ? off < Math.min(500, Math.max(100, metres * .03)) : Math.hypot(a[0] - z[0], a[1] - z[1]) < wide * .05 };
}

/* ---- along it ---- */
/** "26 s ahead", "1 min 18 ahead", and "Level" for what's too near to say. */
const LEVEL = 2, gapOf = (secs: number): { gap: string; says: string } => {
  const n = Math.round(Math.abs(secs)), way = secs > 0 ? 'ahead' : 'behind'; if (Math.abs(secs) < LEVEL || n < LEVEL) return { gap: 'Level', says: 'level with' }; const m = Math.floor(n / 60), s = n % 60, h = Math.floor(m / 60);
  return { gap: `${h ? minutesShort(Math.round(n / 60)) : m ? `${m} min${s ? ` ${s}` : ''}` : `${n} s`} ${way}`, says: `${h ? aloud(Math.round(n / 60), true) : [m && count(m, 'minute'), s && count(s, 'second')].filter(Boolean).join(' ')} ${way}${way === 'ahead' ? ' of' : ''}` };
};
/** "9 km in". Miles where they read those. */
const inOf = (metres: number) => distance(metres), farAloud = (metres: number): string => { const { one, many } = longWay(), n = inOf(metres).split(' ')[0]!; return `${n} ${n === '1' ? one === 'km' ? 'kilometre' : one : one === 'km' ? 'kilometres' : many}`; };
/** What each part of it is, by its own ground: no names are made up. Where how high it was isn't known there's nothing to call them by but its own name. */
function partsOf(w: Against, name: string): { titles: string[]; at(k: number): number } {
  if (!w.up) return { titles: [name], at: () => 0 }; const n = w.x.length, in_ = (all: Against['climbs'], k: number) => all.find((c) => k >= c.from && k <= c.to), long = w.climbs.reduce<Against['climbs'][number] | null>((a, c) => !a || c.to - c.from > a.to - a.from ? c : a, null), first = Math.min(...[...w.climbs, ...w.downs].map((c) => c.from), n), titles: string[] = [];
  // (a stretch with short hills on it that aren't climbs isn't flat: two places of three in a hundred or more, and it says so)
  const hill = (k: number) => !!(in_(w.climbs, k) ?? in_(w.downs, k)), steep = new Set<number>(); let from = 0; for (let k = 1; k <= n; k++) if (k === n || hill(k) !== hill(from)) { if (!hill(from) && w.stops.filter((s) => s.at >= from && s.at < k && Math.abs(s.slope ?? 0) >= 3).length > 1) for (let i = from; i < k; i++) steep.add(i); from = k; }
  const called = (k: number): string => { const up = in_(w.climbs, k); return up ? up === long ? 'On the long climb' : 'Climbing' : w.loop && k >= n * .8 ? 'The way home' : in_(w.downs, k) ? 'Coming down' : steep.has(k) ? 'Up and down' : k < first && first < n ? 'Out along the flat' : 'Along the flat'; };
  const is = w.x.map((_, k) => { const t = called(k), i = titles.indexOf(t); return i < 0 ? titles.push(t) - 1 : i; }); return { titles, at: (k) => is[k]! };
}
/** A figure, and what it was on their best. `late`: as in `stopsOf`. */
function figureOf(unit: 'W' | 'bpm', mine: number | null, theirs: number | null | undefined, late: number): FitsFig[] { return mine === null ? [] : [{ value: `${mine} ${unit}`, label: typeof theirs !== 'number' ? unit === 'W' ? 'power' : 'heart' : theirs === mine ? 'the same as then' : `${theirs} on your best${late ? ' lately' : ''}` }]; }
/** `before`: this one's the quickest itself, so “your best” is the one before it. `late`: how many times round it's the best of, where there may be older ones that were quicker for all this knows. Nought where it's all of them. */
function stopsOf(w: Against, before: boolean, late: number, part: (k: number) => number): NonNullable<FitsRide['stops']> {
  return w.stops.map((s, i) => {
    const on = s.gap !== undefined && s.them !== undefined, g = on ? gapOf(s.gap!) : null, slope = s.slope === null ? 0 : Math.round(Math.abs(s.slope)), lean = slope >= 2 ? `${slope}% ${s.slope! > 0 ? 'up' : 'down'}` : '', at = i ? `${inOf(s.metres)} in` : 'The start', heard = [s.watts !== null && `${s.watts} watts`, s.heart !== null && `${s.heart} beats a minute`].filter(Boolean).join(', ');
    return { at: s.at, ...(on ? { them: s.them!, gap: g!.gap } : {}), part: part(s.at), text: [at, i && lean].filter(Boolean).join(', '), figures: [...figureOf('W', s.watts, s.theirs?.watts, late), ...figureOf('bpm', s.heart, s.theirs?.heart, late)], says: [[i ? `${farAloud(s.metres)} in` : 'At the start', g && `${g.says} your best${late ? ` of the last ${late} round here` : before ? ' before this' : ''}`].filter(Boolean).join(', '), heard].filter(Boolean).join('. ') };
  });
}

/* ---- the whole ---- */
const feltId = (ride: string) => `felt:${ride}`;
/** What an answer has of those like it: no more, and those that went the same way come first. */
const SENT = 20;
/** How it was, beside every other time round there. With all twenty there, there may be older ones that aren't. A tie, in whole minutes, is no quicker. */
function quickSaid(a: FitActivity, w: Against | null): string {
  const all = roundThere(a), end = w?.stops.at(-1)?.gap; if (!all.length || a.minutes >= all[0]!.minutes || end !== undefined && end <= 0) return ''; return a.same.length < SENT ? 'your quickest yet round here' : `quicker than your last ${all.length === 1 ? 'one' : all.length} round here`;
}
export function rideOf(o: FitsAsk): FitsMade {
  const { today, online } = o.a, base = { id: 'ride', k: 'fitsRide' as const, label: 'Ride' }, b = rideFor(o.a.done); if (!o.a.done) return { does: {}, part: { ...base, says: 'Ride, not here yet', waits: true } };
  if (!b) return { does: {}, part: { ...base, says: 'Ride, nothing yet', none: { title: 'Go for a ride', text: 'Its shape, its hills and how hard it was are here afterwards.', acts: [{ id: 'ride:record', label: 'Record it', kind: 'go', href: '/fitness/record' }, { id: 'ride:bring', label: 'Bring in what you’ve done', href: '/fitness/sources' }] } } };
  const a = o.more.ride?.id === b.id ? o.more.ride : null, w = !b.indoor && o.more.against?.id === b.id ? o.more.against.got : null, when = onDay(b.day, today), quick = a ? quickSaid(a, w) : '', way = b.indoor ? null : w ? { x: w.x, y: w.y, ...(w.up ? { up: w.up } : {}), ...(w.hard ? { hard: w.hard } : {}), loop: w.loop } : drawn(b, a);
  const end = w?.stops.at(-1)?.gap, before = !!a && (a.minutes < (roundThere(a)[0]?.minutes ?? 0) || end !== undefined && end >= LEVEL), parts = w && partsOf(w, b.title), stops = w && parts ? stopsOf(w, before, a && roundThere(a).length >= SENT ? SENT : 0, parts.at) : null, long = w?.metres ?? b.distance, effort = a ? a.effort || a.session?.went?.effort : b.effort;
  // (one that went nowhere is how it was made up: as it was asked, or by its own laps)
  const asked = !way && o.a.week?.flatMap((d) => d.lines).find((l) => l.it?.activity === b.id)?.it, bits = way ? [] : asked ? fitBits(asked.workout, usedOf(o.a.f.numbers)) : a && lapsAs(a) || o.a.blocks?.get(b.id) || [], figures: FitsFig[] = way ? [] : [...(b.power ? [{ value: `${b.power} W`, label: 'power' }] : []), ...(b.heart ? [{ value: `${b.heart} bpm`, label: 'heart' }] : [])];
  // (each ride has a press of its own: one that's let go as a newer ride comes in is still of the one they were looking at)
  return { does: Object.fromEntries([b, ...o.a.done.slice(0, 5)].map((x) => [feltId(x.id), { feltRide: x.id }])), part: { ...base, says: `Ride, ${b.title}, ${aloud(b.minutes)}`, got: {
    title: b.title, text: `${when}${b.indoor ? ', indoors' : ''}. ${minutesShort(b.minutes)}${quick ? `, ${quick}` : ''}.`, href: hrefTo(b.id), ...(way ? { way, ends: ['Start', long ? inOf(long) : 'Finish'] as [string, string] } : {}), ...(w?.top ? { top: { at: w.top.at, text: `Top, ${height(w.top.height)}` } } : {}), ...(stops && parts ? { stops, titles: parts.titles } : {}), ...(bits.length ? { bits } : {}), ...(figures.length ? { figures } : {}),
    felt: { id: feltId(b.id), title: 'How did it feel?', on: feltAs(effort), items: FELT.map((x) => ({ id: x.value, label: x.label })), ...(online ? {} : { off: 'Saying how it felt needs a connection.' }) },
  } satisfies FitsRide } };
}
