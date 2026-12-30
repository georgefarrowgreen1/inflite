// What the second screen says, worked out without a browser: a ride's readings, its interval, its junctions and what came of what was asked, in words and in the units someone reads.
import type { Block, Frame, Signal } from '@inflite/astra/rules/pair.js';
import type { Effort, RideReading, RideStep } from '@inflite/ui';
import type { Seen } from './pair-phone.ts';
import { distance, height, inHeight, lengthName, longWay, units } from '../../parts/words.ts';

/** A road on from a junction: how it turns (0 is straight on, and less is left; null, if it isn't known), how long it is, how far up, and its steepest, in per cent. `home`: how long it is to where they began by it, and what that leaves of the time they gave themselves. */
export interface Way { pick: number; name: string; angle: number | null; hint: string; metres: number; climb: number; steepest: number; home?: { minutes: number; spare: number } }
/** `ways` from left to right, `pick` the one it'll take, and `open`: it can be chosen from here. `key` is the same until it's another junction. */
export interface Junction { kind: 'turn' | 'earth'; key: string; distance: number; pick: number; open: boolean; ways: Way[] }
/** What packages/astra/engine/phone.js gives, which is fetched by its address (files.phone). tests/e2e/astra-phone.test.ts holds the two together. */
export interface PhoneSide {
  roadName(f: Frame): string; junction(f: Frame): Junction | null; heights(f: Frame): { at: number; height: number }[]; lapOf(f: Frame): { lap: number; laps: number; left: number } | null; drawNear(canvas: HTMLCanvasElement, f: Frame): void; drawAll(canvas: HTMLCanvasElement, f: Frame): void;
  routes: { id: string; name: string; kind: string }[]; routeName(id: string): string | null; reactions: Readonly<Record<Signal, string>>;
  /** a pattern to buzz with, 150 m from a junction and again at 40, each once; and when the wheel in front is getting away. `session` is which ride it is */
  turnAlerts(): (session: number, f: Frame, age?: number) => number | number[] | undefined; wheelAlerts(): (session: number, f: Frame, age: number, now: number) => number[] | undefined;
}

export const clock = (secs: number): string => { const s = Math.max(0, Math.floor(secs)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = (n: number) => String(n).padStart(2, '0'); return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
const spoken = (secs: number): string => { const s = Math.max(0, Math.floor(secs)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, some = (n: number, one: string) => n ? [`${n} ${one}${n === 1 ? '' : 's'}`] : []; return [...some(h, 'hour'), ...some(m, 'minute'), ...some(s % 60, 'second')].join(' ') || 'No time yet'; };
/** "240 m", "2.4 km": something on the road, as near as it's worth saying. */
export function near(metres: number): string { const m = Math.max(0, metres); if (units.value.distance === 'mi') return m < 480 ? `${Math.round(m / .9144 / 10) * 10} yards` : distance(m); return m < 995 ? `${m < 100 ? Math.round(m) : Math.round(m / 10) * 10} m` : distance(m); }
/** How long a block is: "45 seconds", "2 min". */
const lasts = (secs: number) => secs < 60 ? `${secs} seconds` : secs % 60 && secs < 600 ? `${clock(secs)}` : lengthName(secs / 60);

const none = (unit: string, what: string): RideReading => ({ value: '–', unit, said: `No ${what}` });
const some = (n: number | undefined, unit: string, what: string, said: (n: string) => string): RideReading => n === undefined ? none(unit, what) : ((v) => ({ value: v, unit, said: said(v) }))(String(Math.round(n)));
export const READ = {
  power: (f: Frame) => some(f.pwr, f.sim ? 'watts, worked out' : 'watts', 'power', (n) => `${n} watts${f.sim ? ', worked out' : ''}`),
  speed(f: Frame): RideReading { const { metres, fast, many } = longWay(), v = (f.speed * 3600 / metres).toFixed(1); return { value: v, unit: fast, said: `${v} ${many} an hour` }; },
  heart: (f: Frame) => some(f.hr, 'heart rate', 'heart rate', (n) => `${n} beats a minute`),
  cadence: (f: Frame) => some(f.cad, 'cadence', 'cadence', (n) => `Cadence ${n}`),
  gear: (f: Frame) => some(f.gear, 'gear', 'gear', (n) => `Gear ${n}`),
  time: (f: Frame): RideReading => ({ value: clock(f.seconds), unit: 'time', said: spoken(f.seconds) }),
  far(f: Frame): RideReading { const { metres, one, many } = longWay(), v = (f.metres / metres).toFixed(1); return { value: v, unit: v === '1.0' || one === 'km' ? one : many, said: `${v} ${many}` }; },
  up: (f: Frame): RideReading => { const v = Math.round(inHeight(f.climb)).toLocaleString('en-GB'), ft = units.value.distance === 'mi'; return { value: v, unit: ft ? 'ft climbed' : 'm climbed', said: `${v} ${ft ? 'feet' : 'metres'} climbed` }; },
  slope: (f: Frame): RideReading => { const n = Math.abs(f.grade) < .5 ? 0 : f.grade, v = Math.abs(n).toFixed(1).replace(/\.0$/, ''); return { value: `${n < 0 ? '−' : ''}${v}%`, unit: 'slope', said: n ? `${v}% ${n < 0 ? 'down' : 'up'}` : 'Flat' }; },
};
/** "3rd" */
export const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/** Who's near: a place, if there is one, and the nearest wheels. Never who. */
export function pack(f: Frame): RideReading[] | null {
  const p = f.pack; if (!p || !p.count && p.left === undefined) return null; const side = (up: boolean) => p.wheels.filter((w) => up ? w.gap >= 0 : w.gap < 0).sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))[0], a = side(true), b = side(false);
  const gap = (w: typeof a, where: string): RideReading => !w ? none(where, `one ${where}`) : { value: near(Math.abs(w.gap)).replace(/ (?=m$)/, ' ').replace(' yards', ' yd'), unit: where, said: `Someone ${near(Math.abs(w.gap))} ${where}` };
  return [p.place ? { value: nth(p.place), unit: `of ${p.count + 1}`, said: `${nth(p.place)} of ${p.count + 1}` } : { value: String(p.count), unit: p.count === 1 ? 'rider with you' : 'riders with you', said: `${p.count} with you` }, gap(a, 'ahead'), gap(b, 'behind'), ...p.left === undefined ? [] : [{ value: near(p.left).split(' ')[0]!, unit: `${near(p.left).split(' ')[1]} to go`, said: p.left ? `${near(p.left)} to go` : 'Finished' }]];
}
/** Six on two pages, so that there's room for the road; and who's near on a third. Where there's an end to reach, how far that is comes before how far up they've been. */
export const cells = (f: Frame): RideReading[][] => { const near = pack(f), more = f.gear ? READ.gear(f) : READ.slope(f); return [[READ.speed(f), READ.heart(f), more], [READ.far(f), READ.time(f), near?.[3] ?? READ.up(f)], ...near && f.pack!.count ? [near.slice(0, 3)] : []]; };

const KIND: Record<Block['kind'], string> = { warmup: 'warming up', work: 'work', rest: 'easy', cooldown: 'cooling down', steady: 'steady', free: 'as you like' };
const hold = (b: Block, unit: 'W' | '%') => b.kind === 'free' ? 'as you like' : `${b.end !== undefined && b.end !== b.target ? `${b.target} to ${b.end}` : b.target}${unit === 'W' ? ' W' : '% of your threshold'}`;
/** The interval that's on, and what's after it. */
export function step(f: Frame, age: number): RideStep | undefined {
  const c = f.cue; if (!c) return undefined; const left = Math.max(0, c.left - Math.floor(Math.max(0, age) / 1000)), changes = c.end !== undefined && c.end !== c.target;
  return { said: c.kind === 'free' ? 'Ride as you like' : `${changes ? 'From' : 'Hold'} ${hold(c, c.unit)}`, detail: [`Step ${c.step} of ${c.total}, ${KIND[c.kind]}`, c.cad && `${c.cad[0]} to ${c.cad[1]} rpm`, c.scale !== 100 && `set to ${c.scale}%`].filter(Boolean).join(', '), left: `${clock(left)} left`, next: c.next ? `Then ${lasts(c.next.secs)}${c.next.kind === 'free' ? '' : ` ${KIND[c.next.kind]}`}, ${hold(c.next, c.unit)}` : 'Then you’re done' };
}

/** How hard a slope is, as the ramp has it. Downhill and nearly flat have no colour. */
const hard = (grade: number): Effort | undefined => grade < 2 ? undefined : grade < 4 ? 2 : grade < 6 ? 3 : grade < 9 ? 5 : 7;
/** The next kilometre, or as much of it as a hill has left. */
export function ahead(f: Frame, heights: { at: number; height: number }[]) {
  const all = heights.map((p, i) => { const a = heights[Math.max(0, i - 2)]!, b = heights[Math.min(heights.length - 1, i + 2)]!; return { ...p, level: hard((b.height - a.height) / Math.max(1, b.at - a.at) * 100) }; });
  let up = 0, down = 0; for (let i = 1; i < heights.length; i++) { const by = heights[i]!.height - heights[i - 1]!.height; if (by > 0) up += by; else down -= by; }
  const top = f.pacing?.remaining, climb = Math.max(up, down) < 5 ? 'Nearly flat' : up >= down ? `${height(up)} up` : `${height(down)} down`, length = top ? `${near(top)} to the top` : `next ${near(1000)}`, gap = f.pacing?.gap;
  return { points: all, climb, length: gap ? `${length}, ${Math.abs(gap)} s ${gap < 0 ? 'up on' : 'behind'} your best` : length, said: `The road ahead: ${climb.toLowerCase()} in the ${length}`.replace(/ in the (.*) to the top$/, ', $1 to the top') };
}

/** "Left onto Monte Fiamma", "Straight on, Alba Marina" */
const turning = (w: Way) => !w.hint ? undefined : w.hint === 'Straight' ? 'Straight on,' : `${w.hint} onto`;
export const onto = (w: Way): string => [turning(w), w.name].filter(Boolean).join(' ');
/** A road on, as its button says it: how long and how far up; and how long home is by it, when they're to be back by a time. */
export function wayDetail(w: Way): { detail: string; note?: string; tight?: boolean; before?: string; after?: string } {
  const detail = `${distance(w.metres)}, ${w.climb < 5 ? 'flat' : `${height(w.climb)} up`}`, note = w.home ? `Home in ${lengthName(w.home.minutes)}` : w.steepest >= 6 ? `${Math.round(w.steepest)}% at its steepest` : undefined, tight = !!w.home && w.home.spare < 0, before = turning(w);
  return { detail, ...note && { note }, ...tight && { tight, after: 'later than you said' }, ...before && { before } };
}
/** What's next, over its buttons. */
export function nextSaid(j: Junction): string { const w = j.ways.find((x) => x.pick === j.pick); return `${w ? onto(w) : 'A junction'}, in ${near(j.distance)}`; }

/** Each lap as it was seen from here: the ride's own is what's kept. */
export function laps() {
  let from: Frame | null = null, last: Frame | null = null, work = 0, timed = 0, n = 0, which = -1;
  return {
    hear(f: Frame, nth: number) { if (nth !== which) { which = nth; from = last = f; work = timed = n = 0; return; } const by = f.seconds - last!.seconds; if (by > 0 && f.pwr !== undefined) { const t = Math.min(by, 5); work += f.pwr * t; timed += t; } last = f; },
    /** "Lap 2: 4:10, 2.4 km, 212 W" */
    done(): string { if (!from || !last) return 'Lap marked'; const said = `Lap ${++n}: ${[clock(last.seconds - from.seconds), distance(last.metres - from.metres), timed ? `${Math.round(work / timed)} W` : ''].filter(Boolean).join(', ')}`; from = last; work = timed = 0; return said; },
  };
}

/* ---- with no ride to show ---- */
export const SEND = { title: 'Send a route to your ride', detail: 'It waits for you on your other screens.' };
/** Why there's no ride here, and what's to be done about it: somewhere to go, or this phone taking its place again. */
export function awaySaid(s: Pick<Seen, 'link' | 'paused'>, gone: boolean, off: boolean, late: boolean): { title: string; words: string; act?: { label: string; href?: string } } {
  if (s.link === 'many') return { title: 'This phone was let go', words: 'More phones were opened beside your ride than it can show. This was the first of them.', act: { label: 'Use this one' } };
  if (s.link === 'signed-out') return { title: 'You’re signed out', words: 'Sign in again to see your ride here. It goes on without this phone.', act: { label: 'Sign in', href: '/' } };
  if (off) return { title: 'You’re offline', words: 'Your ride goes on without this phone. It’ll show up here again once you’re connected.' };
  if (late) return { title: 'InFlite can’t be reached', words: 'Your ride goes on without this phone. It’s being tried again.' };
  // (the screen it's on closes its line once it's stopped, so this is all that's known)
  if (gone) return s.paused ? { title: 'You paused your ride.', words: 'If you carry on, it’ll show up here by itself.' } : { title: 'Your ride’s ended, or lost its connection.', words: 'If it goes on, it’ll show up here by itself.' };
  return { title: 'Waiting for your ride.', words: 'Open Astra on your computer and it’ll show up here.' };
}
