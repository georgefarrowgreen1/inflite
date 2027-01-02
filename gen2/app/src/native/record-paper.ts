// Recording, as the app's own page for it shows it (ios/Native/Ride). The recorder's own words and sums (../parts/ride/say.ts, ../screens/fitness/routes/follow-say.ts),
// set out for one look down at a phone on the bars: what's coming, how fast, how hard. Pure, so that every state of it's tested without a ride.
import { heightAt, type Climb } from '@inflite/fit/route/climb.ts';
import type { State } from '@inflite/fit/route/follow.ts';
import type { RideSensor, RideStep } from '../native.ts';
import type { Lap } from '../parts/ride/machine.ts';
import type { Signal } from '../parts/ride/page-source.ts';
import type { Now, StepNow } from '../parts/ride/runner.ts';
import { clock, doSaid, figure, gpsSaid, into, lasts, shapeOf, went } from '../parts/ride/say.ts';
import { cap, distance, height, lengthName, longWay } from '../parts/words.ts';
import { away, saidOf, type Back } from '../screens/fitness/routes/follow-say.ts';
import type { Bit, Fig, RideShown, Sign } from './paper.ts';

const two = (n: number) => Math.round(n * 100) / 100, four = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1e4) / 1e4;
type V = Parameters<typeof figure>[1]; type Of = Parameters<typeof figure>[0]; export type Zones = { heart: number[] | null; power: number[] | null } | null;
const SHORT: Record<string, string> = { 'km an hour': 'km/h', 'miles an hour': 'mph', 'a km': '/km', 'a mile': '/mile' }, /** (each zone's told by where it begins, the first at nothing) */ zone = (from: number[] | null | undefined, n: number | undefined) => !from?.length || n === undefined ? undefined : Math.max(1, Math.min(5, from.filter((t) => n >= t).length));
/** One of the recorder's figures, for the app. */
export function fig(of: Of, v: V, zones?: Zones): Fig {
  const { value, unit, said } = figure(of, v), hard = of === 'hr' ? zone(zones?.heart, v.hr) : of === 'pwr' ? zone(zones?.power, v.pwr) : undefined; return { id: of, value, unit: SHORT[unit] ?? unit, said, ...(of === 'hr' ? { tone: 'heart' as const } : of === 'pwr' ? { tone: 'power' as const } : {}), ...(hard ? { zone: hard } : {}) };
}
export type Beat = 'hr' | 'pwr' | 'cad';

/* ---- the hills ---- */
/** Metres of the road there's room for at once while they're moving. All of it is shown while they stand still. */
const SHOWS = { ride: 6000, run: 2000, walk: 1500 } as Record<string, number>, tenth = (n: number) => Math.round(n * 10) / 10;
/** Nobody needs more of a line that's as wide as a phone. */
const thin = (h: readonly number[], most = 600): number[] => h.length <= most ? h.map(tenth) : Array.from({ length: most }, (_, i) => tenth(heightAt(h, 1, i / (most - 1))));
const topOf = (c: { left: number; grade: number }) => `${distance(c.left)} at ${Math.max(1, Math.round(c.grade))}%`;
export function hillsOf(o: { heights: readonly number[]; far: number; along: number; sport: string; moving: boolean; climb?: State['climb'] }): RideShown['hills'] {
  if (o.heights.length < 2 || !(o.far > 0)) return undefined; const c = o.moving ? o.climb : undefined, shows = o.moving ? Math.min(o.far, SHOWS[o.sport] ?? 6000) : o.far, at = c && o.along + c.in + c.left;
  return { heights: thin(o.heights), far: Math.round(o.far), along: four(o.along / o.far), shows: Math.round(shows), ...(c && at! - o.along < shows * .8 ? { top: { at: four(at! / o.far), text: topOf(c) } } : {}) };
}
/** Per cent, as it is just here: over so many metres round them, as the heights aren't good for less. */
export function gradeAt(heights: readonly number[], far: number, along: number, round = 60): number { const a = Math.max(0, along - round), b = Math.min(far, along + round); return b - a < 20 ? 0 : (heightAt(heights, far, b) - heightAt(heights, far, a)) / (b - a) * 100; }

/** The climb they're on, by itself: how far to its top, what's left to go up, and about how long. */
export function climbOf(s: State | null, v: V, zones?: Zones): RideShown['climb'] {
  const c = s?.climb, h = s?.mind.course.heights, far = s?.mind.course.all ?? 0; if (!s || s.on !== 'on' || s.against || !c || c.in !== 0 || !h) return undefined;
  const all: Climb[] = s.mind.course.climbs, n = all.findIndex((x) => s.along >= x.from - 1 && s.along <= x.to + 1), it = all[n]; if (!it) return undefined; const long = it.to - it.from, fast = v.spd ?? 0, minutes = fast > .6 ? Math.max(1, Math.round(c.left / fast / 60)) : null, here = gradeAt(h, far, s.along);
  let steep: { at: number; g: number } | null = null; for (let m = Math.max(it.from, s.along) + 100; m < it.to - 50; m += 50) { const g = gradeAt(h, far, m); if (!steep || g > steep.g) steep = { at: m, g }; }
  const [value, unit] = split(c.left);
  return { title: all.length > 1 ? `Climb ${n + 1} of ${all.length}` : 'The climb', value, unit: `${unit} to the top`, detail: `${height(c.up)} still to climb${minutes ? `, about ${minutes === 1 ? 'a minute' : `${minutes} minutes`}` : ''}`, heights: Array.from({ length: 60 }, (_, i) => tenth(heightAt(h, far, it.from + long * i / 59))), along: four((s.along - it.from) / (long || 1)), long: Math.max(1, Math.round(long)), grade: `${Math.round(here)}%`,
    ...(steep && steep.g >= here + 2 ? { steep: { at: four((steep.at - it.from) / long), text: `${Math.round(steep.g)}% here` } } : {}), cells: [fig(v.sport === 'ride' ? 'speed' : 'pace', v), ...(['hr', 'pwr'] as const).filter((k) => v[k] !== undefined).map((k) => fig(k, v, zones)), ...(v.hr === undefined || v.pwr === undefined ? [fig('climb', v)] : [])].slice(0, 3) };
}
/** "1.2" and "km", "340" and "m" */
const split = (metres: number): [string, string] => { const x = metres < longWay().metres ? away(metres) : distance(metres), i = x.lastIndexOf(' '); return [x.slice(0, i), x.slice(i + 1)]; };

/** How far a route is, how much of it's up, and about how long it'd take. */
export function routeCells(metres: number, up: number | null | undefined, minutes: number | null): Fig[] {
  const [far, km] = distance(metres).split(' ') as [string, string], one = longWay().metres, close = metres / one < 100 ? (metres / one).toFixed(1) : far; return [{ id: 'distance', value: close, unit: km, said: distance(metres) }, ...(up === null || up === undefined ? [] : [{ id: 'climb', value: height(up).split(' ')[0]!, unit: `${height(up).split(' ')[1]} up`, said: `${height(up)} up` }]), ...(minutes ? [{ id: 'time', value: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`, unit: 'about', said: `about ${lengthName(minutes)}` }] : [])];
}

/* ---- a session ---- */
const bitsHard = (watts: readonly [number, number] | undefined, most: number) => !!watts && (watts[0] + watts[1]) / 2 >= most * .82;
export function bitsOf(steps: readonly RideStep[], ftp?: number): Bit[] {
  const all = steps.reduce((n, s) => n + s.seconds, 0) || 1, most = Math.max(1, ...steps.map((s) => s.watts ? (s.watts[0] + s.watts[1]) / 2 : 0)); return shapeOf(steps, ftp).map((s, i) => ({ wide: four(steps[i]!.seconds / all), high: two(Math.min(1, Math.max(.2, ((s.from ?? .6) + (s.to ?? .6)) / 2 / (most / (ftp || most))))), ...(bitsHard(steps[i]!.watts, most) ? { hard: true as const } : {}) }));
}
/** Between what and what, by now: a part that builds asks for more the further into it they are, and nobody can hold one number. `percent`: what they've made it, of what it asks. */
export function between({ is, left }: Pick<StepNow, 'is' | 'left'>, percent = 100): [number, number] | null {
  if (!is.watts) return null; const [a, b] = is.watts.map((w) => percent === 100 ? w : Math.round(w * percent / 100)) as [number, number], done = 1 - left / (is.seconds * 1000), to = b < a || b > a * 1.2 ? a + (b - a) * done : null, mid = to ?? (a + b) / 2, room = Math.max(8, mid * .05); return to === null && b - a >= 10 ? [a, b] : [Math.round(mid - room), Math.round(mid + room)];
}
export function sessionOf(step: StepNow | null, steps: readonly RideStep[], v: V, o: { ftp?: number; /** steadied over a few seconds */ watts?: number; zones?: Zones }): RideShown['session'] {
  if (!step) return undefined; const [low, high] = between(step) ?? [], own = v.pwr === undefined ? undefined : o.watts ?? v.pwr, all = steps.reduce((n, s) => n + s.seconds, 0) / 60 || 1, name = step.is.name.replace(/, (\d+ of \d+)$/, ', $1');
  const says = low === undefined || own === undefined ? doSaid(step.is) : own < low ? 'Push on a little' : own > high! ? 'Ease off a little' : 'Hold it there';
  return { title: name, left: clock(Math.ceil(step.left / 1000) * 1000), says, ...(low === undefined ? {} : { low, high }), ...(low !== undefined && own !== undefined ? { now: Math.round(own) } : {}), cells: (['hr', 'cad', v.indoor ? 'time' : v.sport === 'ride' ? 'speed' : 'pace'] as Of[]).filter((k) => k !== 'hr' && k !== 'cad' || v[k] !== undefined).concat(v.hr === undefined || v.cad === undefined ? [v.indoor ? 'moving' : 'distance'] : []).slice(0, 3).map((k) => fig(k, v, o.zones)),
    bits: bitsOf(steps, o.ftp), at: four(into(steps, step) / all), next: step.next ? `Then ${step.next.name.replace(/, \d+ of \d+$/, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}, ${lasts(step.next.seconds)}` : 'Then you’re done' };
}

/* ---- the way ---- */
/** Metres. A turn that's this near is shown whatever else is, and nearer still it's all there is at the top. */
export const SOON = 300, NOW = 80; const FAR = 2000, THEN = 400;
const SIDE: Record<string, string> = { left: 'left', right: 'right', 'slight-left': 'bear left', 'slight-right': 'bear right', 'sharp-left': 'sharp left', 'sharp-right': 'sharp right', back: 'turn round', roundabout: 'a roundabout' };
export function pillOf(s: State | null, v: Pick<Now, 'acc' | 'quiet' | 'indoor'>, back?: Back | null): RideShown['pill'] {
  if (!s || v.quiet || v.indoor) return { text: gpsSaid(v), glyph: v.indoor ? 'home' : 'locate' }; const on = s.on === 'off' && back?.state.on === 'on' ? back.state : s, t = on.on === 'on' && !on.against ? on.next : undefined;
  if (t && t.in <= FAR) { const list = on.mind.course.turns, i = list.findIndex(([at]) => Math.abs(at - (on.along + t.in)) < 2), next = i < 0 ? undefined : list[i + 1], then = next && next[0] - (on.along + t.in) <= THEN ? `then ${SIDE[next[1]] ?? 'on'}` : undefined, here = t.in <= 15; return { text: here ? 'Now' : away(t.in), turn: t.turn, ...(t.in <= SOON ? { soon: true as const } : {}), ...(t.in <= NOW ? { now: true as const } : then ? { then } : {}), said: `${cap(SIDE[t.turn] ?? 'turn')} ${here ? 'here' : `in ${away(t.in)}`}${then ? `, ${then}` : ''}` }; }
  if (s.on === 'off') return { text: back ? 'On your way back' : 'Off the route', glyph: 'route' }; const said = saidOf(s).main.replace(/\.$/, '');
  return { text: said === 'Follow the line on the map' || said.startsWith('The end in') || s.on === 'on' && !s.against && s.climb && said.startsWith('Climb') ? `${distance(s.left)} to go` : said, glyph: s.on === 'done' ? 'flag' : 'route' };
}

/* ---- sensors ---- */
export interface Near { sensors: RideSensor[]; bluetooth?: 'on' | 'off' | 'ask' | 'blocked'; looking?: boolean }
const GIVES: Record<Beat, string> = { hr: 'Heart rate', pwr: 'Power', cad: 'Cadence' }, GLYPH: Record<Beat, string> = { hr: 'heart', pwr: 'bolt', cad: 'repeat' }, mainOf = (s: Pick<RideSensor, 'gives'>): Beat => s.gives.includes('hr') ? 'hr' : s.gives.includes('pwr') ? 'pwr' : 'cad', valueOf = (s: RideSensor) => { const k = mainOf(s), n = s.now?.[k]; return n === undefined ? undefined : k === 'pwr' ? `${Math.round(n)} W` : String(Math.round(n)); }, tone = (k: Beat) => k === 'hr' ? { tone: 'heart' as const } : k === 'pwr' ? { tone: 'power' as const } : {};
const nameOf = (s: RideSensor) => s.name.trim() || GIVES[mainOf(s)];
/** Which of theirs there should be a reading from. */
export const theirs = (n: Near | null): Beat[] => (['hr', 'pwr', 'cad'] as const).filter((k) => n?.sensors.some((s) => s.mine && s.gives.includes(k)));
export function sensorRows(n: Near | null, o: { /** ids that have been on since the page was opened */ had: ReadonlySet<string>; busy?: string; adding?: boolean }): Pick<NonNullable<RideShown['more']>, 'sensors' | 'add' | 'adding' | 'looking'> {
  const all = n?.sensors ?? [], row = (s: RideSensor) => { const k = mainOf(s), value = s.state === 'on' ? valueOf(s) : undefined; return { id: s.id, title: nameOf(s), glyph: GLYPH[k], ...tone(k), ...(value ? { value } : {}), detail: !s.mine ? `Nearby. ${s.gives.map((g) => GIVES[g].toLowerCase()).join(' and ')}`.replace(/\. ./, (c) => c.toUpperCase()) : s.state === 'on' ? value ? GIVES[k] : 'Connected' : s.id === o.busy ? 'Joining' : o.had.has(s.id) ? 'Dropped out. Finding it again' : n?.looking ? 'Looking for it' : 'Not heard. It joins by itself when it wakes', act: s.mine ? { id: `forget:${s.id}`, label: 'Forget it', kind: 'danger' as const, off: o.busy === s.id } : { id: `use:${s.id}`, label: o.busy === s.id ? 'Joining' : 'Use it', off: !!o.busy } }; };
  const off = n?.bluetooth === 'off' ? 'Turn on Bluetooth for a heart strap or a power meter.' : n?.bluetooth === 'blocked' ? 'InFlite isn’t allowed to use Bluetooth. Allow it in Settings.' : undefined;
  return { sensors: [...all.filter((s) => s.mine), ...all.filter((s) => !s.mine && s.state === 'found')].map(row), ...(n?.bluetooth === 'blocked' ? { add: { id: 'settings', label: 'Open Settings' } } : { add: { id: 'add', label: o.adding ? 'Looking' : 'Add a sensor', off: !!o.adding || n?.bluetooth === 'off' } }), ...(o.adding ? { looking: true as const, adding: 'Wear it, or turn the pedals, so that it wakes.' } : off ? { adding: off } : {}) };
}
/** Under Start: where they are, and what's listening. One that's near and isn't theirs is offered, and never joined by itself: it may be somebody else's. */
export function signsOf(place: Signal, indoor: boolean, n: Near | null): Sign[] {
  const all = n?.sensors ?? [], one = (k: 'hr' | 'pwr'): Sign[] => { const mine = all.filter((s) => s.mine && s.gives.includes(k)), on = mine.find((s) => s.state === 'on'), v = on?.now?.[k], found = mine.length ? undefined : all.find((s) => !s.mine && s.state === 'found' && s.gives.includes(k)); return mine.length ? [{ id: k, glyph: GLYPH[k], text: v === undefined ? GIVES[k] : k === 'hr' ? String(Math.round(v)) : `${Math.round(v)} W`, ...(on ? {} : { waits: true as const }) }] : found ? [{ id: k, glyph: GLYPH[k], text: `Use ${nameOf(found).slice(0, 18)}`, press: `use:${found.id}` }] : []; };
  const gps: Sign[] = indoor || place.is === 'blocked' || place.is === 'cannot' ? [] : [{ id: 'gps', glyph: 'locate', text: place.is === 'ready' ? 'GPS good' : place.is === 'weak' ? 'GPS weak' : 'Finding you', ...(place.is === 'ready' || place.is === 'weak' ? {} : { waits: true as const }) }], beats = [...one('hr'), ...one('pwr')];
  return [...gps, ...beats, ...(beats.length ? [] : [{ id: 'sensors', glyph: 'plus', text: 'Add a sensor' }])];
}

/* ---- laps ---- */
/** The last six, each as tall as it was fast. */
export function lapsShown(laps: readonly Lap[], sport: string): NonNullable<RideShown['more']>['laps'] {
  const all = laps.map((l, i) => ({ l, i, fast: l.ms > 0 && went(l.metres) ? l.metres / l.ms : 0 })), top = Math.max(0, ...all.map((x) => x.fast)), low = Math.min(...all.filter((x) => x.fast).map((x) => x.fast), top);
  return all.slice(-6).map(({ l, i, fast }) => ({ label: `lap ${i + 1}`, value: !fast ? clock(l.ms) : sport === 'ride' ? (fast * 3.6e6 / longWay().metres).toFixed(1) : clock(longWay().metres / fast), part: fast ? two(top > low ? .55 + .45 * (fast - low) / (top - low) : 1) : .4, ...(fast && fast === top && all.length > 1 ? { best: true as const } : {}) }));
}

/* ---- while it's on ---- */
export interface Going {
  v: Now; steps: readonly RideStep[]; ftp?: number; zones?: Zones; /** what they're expecting to hear from */ beats: readonly Beat[]; state: State | null; back?: Back | null; watts?: number; /** hills already ridden, where there's no route to know any ahead */ been?: { heights: number[]; metres: number } | null;
  /** they want the climbs by themselves */ climbs: boolean; /** "11:25", if it can be said */ by?: string | null; lap?: string; passing?: string; dim?: boolean;
}
export function goingOf(o: Going): Omit<RideShown, 'one' | 'acts' | 'more' | 'land' | 'note'> {
  const { v, zones, state: s } = o, on = v.state === 'on', has = (k: Beat) => v[k] !== undefined || o.beats.includes(k), f = (of: Of) => fig(of, v, zones), order = v.indoor ? ['lapTime'] as Of[] : (['distance', 'time', 'climb'] as Of[]).concat(v.sport === 'walk' ? ['average'] : []).filter((k) => !(v.sport === 'walk' && k === 'distance'));
  const first: Of = v.indoor ? 'time' : v.sport === 'ride' ? 'speed' : v.sport === 'run' ? 'pace' : 'distance', side = (['hr', 'pwr'] as const).filter(has), main = f(first), far = s?.mind.course.all ?? 0, h = s?.mind.course.heights, moved = went(v.metres), avg = f('average');
  if (!on) { const left = s && (s.on === 'on' || s.on === 'off') && s.left > 0 ? `${distance(s.left)} to go${o.by ? `, ${s.mind.course.loop ? 'home' : 'there'} by about ${o.by}` : ''}` : undefined, over = v.state === 'finished';
    return { state: over ? 'over' : 'paused', pill: { text: over ? 'Finishing' : `Paused, ${clock(v.paused ?? 0)}` }, main: v.indoor || !moved ? { ...f('time'), unit: 'so far' } : { ...f('distance'), unit: `${f('distance').unit} so far` }, cells: (v.indoor ? ['lapTime', ...side] as Of[] : [moved ? 'moving' : 'distance', 'average', 'climb'] as Of[]).map(f), faces: ['road'], ...(left ? { detail: left } : {}), ...hills(false) }; }
  function hills(moving: boolean): Pick<RideShown, 'hills'> { const x = v.indoor ? undefined : s && h ? hillsOf({ heights: h, far, along: s.along, sport: v.sport, moving, climb: s.on === 'on' && !s.against ? s.climb : undefined }) : o.been ? hillsOf({ heights: o.been.heights, far: o.been.metres, along: o.been.metres, sport: v.sport, moving }) : undefined; return x ? { hills: x } : {}; }
  const session = sessionOf(v.step, o.steps, v, { ftp: o.ftp, watts: o.watts, zones }), climb = o.climbs && !v.indoor ? climbOf(s, v, zones) : undefined, grade = s?.on === 'on' && h ? Math.round(gradeAt(h, far, s.along)) : null;
  const more: Fig[] = [...(first === 'distance' || v.indoor ? [] : [f('distance')]), ...(v.indoor ? [] : [f('time')]), ...(has('cad') ? [f('cad')] : []), ...(grade === null ? [] : [{ id: 'grade', value: `${Math.abs(grade)}%`, unit: grade < 0 ? 'downhill' : 'uphill', said: `${Math.abs(grade)} per cent ${grade < 0 ? 'downhill' : 'uphill'}` }]), ...(v.indoor ? [] : [f('climb')]), f('lapTime'), ...(v.indoor ? [] : [f('lapFar')])].slice(0, 4), pill = pillOf(s, v, o.back);
  return { state: 'on', main, side: side.map((k) => f(k)), cells: v.indoor ? [f('lapTime')] : order.slice(0, 3).map(f), pill: !pill?.soon && (o.lap || o.passing) ? { text: (o.lap || o.passing)!, glyph: o.lap ? 'lap' : 'heart', soon: true } : pill!, ...hills(true), ...(session ? { session } : {}), ...(climb ? { climb } : {}), ...(o.dim ? { dim: true as const } : {}),
    faces: [...(session ? ['session' as const] : []), ...(climb ? ['climb' as const] : []), ...(v.indoor ? [] : ['road' as const]), 'figures'], all: { main, ...(!v.indoor && avg.value !== '–' ? { detail: `${main.unit}, ${avg.value} on average` } : {}), pair: side.map((k) => f(k)), cells: more } };
}
