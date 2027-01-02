// What the recorder says of a ride, in words and figures: before it, while it's on, and after. Pure, so every line of it is tested without a
// ride. Each figure is said twice: as it's read at arm's length, and whole, for someone who's listening.
import type { Workout } from '@inflite/contract';
import { flatten, timed, type Used } from '@inflite/fit';
import type { RideReading, ShapeStep } from '@inflite/ui'; import { zoneOf } from '@inflite/ui/more/written.ts';
import type { RideStep } from '../../native.ts';
import { zonesFor } from '../fit/workout.ts'; import { count, dayAt, dayShort, height, inHeight, lengthName, longWay, timeAt } from '../words.ts';
import type { Lap, Machine, RideSport } from './machine.ts';
import type { Signal } from './page-source.ts';
import type { Now, Other, StepNow } from './runner.ts';

export const SPORTS: { value: RideSport; label: string; one: string }[] = [{ value: 'ride', label: 'Ride', one: 'ride' }, { value: 'run', label: 'Run', one: 'run' }, { value: 'walk', label: 'Walk', one: 'walk' }];
export const oneOf = (sport: string): string => SPORTS.find((s) => s.value === sport)?.one ?? 'ride';

/* ---- time and distance ---- */
const parts = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60] as const; }, two = (n: number) => String(n).padStart(2, '0');
/** "0:00", "36:20", "1:12:04" */
export const clock = (ms: number): string => { const [h, m, s] = parts(ms); return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`; };
/** "1 hour, 12 minutes and 4 seconds" */
export const clockSaid = (ms: number): string => { const [h, m, s] = parts(ms), all = [h && count(h, 'hour'), m && count(m, 'minute'), (s || !h && !m) && count(s, 'second')].filter(Boolean) as string[]; return all.length < 2 ? all[0]! : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`; };
/** (a tenth's enough on a bike. On foot a hundredth is, until it's ten) */
const far = (metres: number, sport: string) => { const n = Math.max(0, metres) / longWay().metres; return (Math.floor(n * (sport !== 'ride' && n < 10 ? 100 : 10) + 1e-6) / (sport !== 'ride' && n < 10 ? 100 : 10)).toFixed(sport !== 'ride' && n < 10 ? 2 : 1); };
const unit = (s: string) => { const { one, many } = longWay(); return one === 'km' ? 'km' : s === '1' || s === '1.0' || s === '1.00' ? one : many; };
/** "31.4 km" */
export const farName = (metres: number, sport = 'ride'): string => { const s = far(metres, sport); return `${s} ${unit(s)}`; };
/** ms for one of them, or null when that's no pace at all */
const paceMs = (spd: number | null) => spd === null || spd < .5 ? null : longWay().metres / spd * 1000;

/* ---- figures ---- */
type Of = 'speed' | 'pace' | 'distance' | 'time' | 'moving' | 'climb' | 'hr' | 'pwr' | 'cad' | 'lapTime' | 'lapFar' | 'average';
const none = (unit: string, said: string): RideReading => ({ value: '–', unit, said }), kmh = (spd: number) => (spd * 3600 / longWay().metres).toFixed(1), FAST = { km: 'km an hour', mile: 'miles an hour' }, each = () => longWay().one === 'km' ? 'a km' : 'a mile';
export function figure(of: Of, v: Pick<Now, 'sport' | 'indoor' | 'ms' | 'moving' | 'metres' | 'climb' | 'spd' | 'quiet' | 'lap' | 'laps' | 'where' | 'hr' | 'pwr' | 'cad'>): RideReading {
  const fast = FAST[longWay().one as 'km' | 'mile'], pace = (spd: number | null): RideReading => { const p = paceMs(spd); return p === null ? none(each(), spd === null ? 'No pace yet' : 'Standing still') : { value: clock(p), unit: each(), said: `${clockSaid(p)} ${each()}` }; };
  const beat = (n: number | undefined, name: string, is: string, said: (n: string) => string): RideReading => n === undefined ? none(name, `No ${is}`) : { value: String(Math.round(n)), unit: name, said: said(String(Math.round(n))) }, average = v.moving > 10_000 ? v.metres / v.moving * 1000 : null;
  switch (of) {
    case 'speed': return v.indoor ? none(fast, 'No speed indoors') : v.quiet ? none('No signal', 'No signal, so no speed') : v.spd === null ? none(fast, 'No speed yet') : { value: kmh(v.spd), unit: fast, said: `${kmh(v.spd)} ${fast}` };
    case 'pace': return v.indoor ? none(each(), 'No pace indoors') : v.quiet ? none('No signal', 'No signal, so no pace') : pace(v.spd);
    case 'average': return v.sport === 'run' ? { ...pace(average), ...(average === null ? {} : { unit: `${each()}, average`, said: `${pace(average).said}, on average` }) } : average === null ? none('average', 'No average yet') : { value: kmh(average), unit: 'average', said: `${kmh(average)} ${fast} on average` };
    case 'distance': { const s = far(v.metres, v.sport); return { value: s, unit: unit(s), said: farName(v.metres, v.sport) }; }
    case 'time': return { value: clock(v.ms), unit: 'time', said: clockSaid(v.ms) };
    case 'moving': return { value: clock(v.moving), unit: 'moving', said: `${clockSaid(v.moving)} moving` };
    // (a phone's satellites know height poorly, and its barometer knows it well)
    case 'climb': { const n = Math.round(inHeight(v.climb)).toLocaleString('en-GB'), of = longWay().one === 'km' ? 'm' : 'ft', guess = v.where === 'page'; return { value: n, unit: `${of} climbed`, said: `${guess ? 'About ' : ''}${n} ${of === 'm' ? n === '1' ? 'metre' : 'metres' : n === '1' ? 'foot' : 'feet'} climbed` }; }
    case 'hr': return beat(v.hr, 'heart rate', 'heart rate', (n) => `${n} beats a minute`);
    case 'pwr': return beat(v.pwr, 'watts', 'power', (n) => `${n} watts`);
    case 'cad': return beat(v.cad, 'cadence', 'cadence', (n) => `Cadence ${n}`);
    case 'lapTime': return { value: clock(v.lap.ms), unit: `lap ${v.laps.length + 1}`, said: `${clockSaid(v.lap.ms)} of lap ${v.laps.length + 1}` };
    case 'lapFar': { const s = far(v.lap.metres, v.sport); return { value: s, unit: `${unit(s)} this lap`, said: `${farName(v.lap.metres, v.sport)} this lap` }; }
  }
}
const FIRST: Record<RideSport, [Of, Of, Of, Of]> = { ride: ['speed', 'distance', 'time', 'climb'], run: ['pace', 'distance', 'time', 'climb'], walk: ['distance', 'time', 'climb', 'speed'] };
/** What's large, and what's round it. `joined`: which sensors are on. With a step to hold, its watts are the large one, and all that's left is seen at once;
 *  without, there's a page of what matters, one of what the body says, and one of the lap. */
export function figures(v: Parameters<typeof figure>[1] & { step?: StepNow | null }, joined: readonly ('hr' | 'pwr' | 'cad')[] = []): { main: RideReading; cells: RideReading[] | RideReading[][] } {
  const f = (of: Of) => figure(of, v), has = (k: 'hr' | 'pwr' | 'cad') => v[k] !== undefined || joined.includes(k), beats = (['hr', 'pwr', 'cad'] as const).filter(has);
  if (v.indoor) { const main: Of = v.step?.is.watts && has('pwr') ? 'pwr' : 'time', rest = (['time', ...beats, 'lapTime'] as Of[]).filter((x) => x !== main && (main === 'pwr' || x !== 'time')); return { main: f(main), cells: rest.map(f) }; }
  const [a, b, c, d] = FIRST[v.sport]; if (v.step) { const main: Of = v.step.is.watts && has('pwr') ? 'pwr' : a, all = ([a, ...beats, b, c, d] as Of[]).filter((x, i, l) => x !== main && l.indexOf(x) === i); return { main: f(main), cells: all.slice(0, 6).map(f) }; }
  return { main: f(a), cells: [[b, c, d], beats.length ? (['hr', 'pwr', 'cad'] as Of[]) : null, ['lapTime', 'lapFar', 'average'] as Of[]].filter((x) => x !== null).map((page) => (page as Of[]).map(f)) };
}
/** What goes with the large one while power's being saved: one more, and nothing else. */
export const least = (all: ReturnType<typeof figures>): RideReading[] => (Array.isArray(all.cells[0]) ? all.cells[0] as RideReading[] : all.cells as RideReading[]).slice(0, 1);

/* ---- a workout ---- */
const NAMED: Record<string, string> = { warmup: 'Warm up', steady: 'Steady', rest: 'Easy', cooldown: 'Cool down', free: 'As you like' };
const low = (n: string): string => /^[A-Z][a-z]/.test(n) ? n.charAt(0).toLowerCase() + n.slice(1) : n;
/** "30 sec", "90 sec", "12 min" */
export const lasts = (seconds: number): string => seconds < 60 || seconds < 300 && seconds % 60 ? `${Math.round(seconds)} sec` : lengthName(seconds / 60);
/** What kind of part it is, for its colour: a warm-up and a cool-down are easy whatever they come to, and one that's as they like is in the middle. */
export const toneOf = (kind: string, share: number): Tone => kind === 'warmup' || kind === 'cooldown' ? 'easy' : kind === 'rest' ? 'rest' : kind === 'free' ? 'mid' : ((n) => n <= 2 ? 'easy' : n === 3 ? 'mid' : 'hard')(zoneOf(share));
export type Tone = NonNullable<RideStep['tone']>;
/** A workout as the recorder and the iPhone app go through it: each part by its time. `ftp` in watts, `run` in seconds a kilometre: without the one that's needed it's said by its zone. A part
 *  that's a distance is as long as it would take them, near enough, and as long here as in the plan. `inside`: for the app's page of a ride indoors, which draws each in its colour and as high as it's hard. */
export function stepsOf(workout: Pick<Workout, 'steps' | 'sport'>, { ftp, run, swim }: Pick<Used, 'ftp' | 'run' | 'swim'> = {}, { inside = false } = {}): RideStep[] {
  const all = flatten(timed(workout, { ftp, run, swim })), zones = zonesFor(workout.sport), pace = (share: number) => clock(run! * 1000 / Math.max(.3, share) * longWay().metres / 1000);
  const top = Math.max(.1, ...all.map((s) => s.kind === 'free' ? 0 : (s.from + s.to) / 2));
  return all.filter((s) => s.secs >= 1).slice(0, 500).map((s) => {
    const free = s.kind === 'free', mid = (s.from + s.to) / 2, n = zoneOf(mid, zones), zone = zones[n - 1]!.name, name = `${s.name?.trim() || (s.kind === 'work' ? zone : NAMED[s.kind] ?? 'Steady')}${s.rep && s.rep[1] > 1 ? `, ${s.rep[0]} of ${s.rep[1]}` : ''}`, on = workout.sport === 'run' && run && !free ? s.from === s.to ? `${pace(s.from)} ${each()}` : `${pace(Math.max(s.from, s.to))} to ${pace(Math.min(s.from, s.to))} ${each()}` : null;
    return { name, seconds: Math.min(86_400, Math.round(s.secs)), ...(workout.sport === 'ride' && ftp && !free ? { watts: [Math.round(s.from * ftp), Math.round(s.to * ftp)] as [number, number] } : {}), cue: on ?? s.note?.trim() ?? (free ? 'As hard as you like' : `Zone ${n}, ${low(zone)}`), ...(inside ? { tone: toneOf(s.kind, mid), high: Math.round(Math.min(1, Math.max(.2, (free ? .6 : mid) / top)) * 100) / 100 } : {}) };
  });
}
/** The same drawn: as wide as it's long and as tall as it's hard. A part nobody can say that of is left open. */
export const shapeOf = (steps: readonly RideStep[], ftp?: number): ShapeStep[] => { const most = ftp ?? Math.max(0, ...steps.map((s) => s.watts?.[1] ?? 0)); return steps.map(({ seconds, watts }) => watts && most ? { minutes: seconds / 60, from: watts[0] / most, to: watts[1] / most, level: zoneOf((watts[0] + watts[1]) / 2 / most) as ShapeStep['level'] } : { minutes: seconds / 60, from: .6, to: .6, level: 2, open: true }); };
/** How many minutes in they are. */
export const into = (steps: readonly RideStep[], at: StepNow | null): number => steps.slice(0, at?.n ?? steps.length).reduce((n, s) => n + s.seconds, 0) / 60 + (at ? at.is.seconds / 60 - at.left / 60e3 : 0);
/** What to do now: "Hold 230 to 245 watts", "Build from 125 to 188 watts" */
export function doSaid({ watts, cue, name }: RideStep): string { if (!watts) return cue || name; const [a, b] = watts; return a === b ? `Hold ${a} watts` : b < a ? `Ease from ${a} to ${b} watts` : b > a * 1.2 ? `Build from ${a} to ${b} watts` : `Hold ${a} to ${b} watts`; }
export function stepSaid(s: StepNow): { said: string; detail: string; left: string; next: string } {
  const plain = (n: string) => n.replace(/, \d+ of \d+$/, ''), note = s.is.watts && s.is.cue && !/^Zone \d/.test(s.is.cue) ? `. ${s.is.cue}` : '';
  return { said: doSaid(s.is), detail: `Step ${s.n + 1} of ${s.of}: ${low(s.is.name)}${note}`, left: `${clock(Math.ceil(s.left / 1000) * 1000)} left`, next: s.next ? `Then ${low(plain(s.next.name))}, ${lasts(s.next.seconds)}` : 'Then you’re done' };
}

/* ---- the signal ---- */
/** How well they're found, before a start and during it. */
export function signalSaid({ is, near }: Signal): string { const by = near === undefined ? '' : `, within ${height(near)}`; return is === 'ready' ? `Ready${by}` : is === 'weak' ? `Weak signal${by}` : is === 'blocked' ? 'Location is off for InFlite' : is === 'cannot' ? 'This device can’t say where it is' : 'Finding you'; }
export const gpsSaid = (v: Pick<Now, 'acc' | 'quiet' | 'indoor'>): string => v.indoor ? 'Indoors' : v.quiet ? 'No signal' : v.acc === null ? 'Finding you' : v.acc <= 15 ? 'GPS good' : v.acc <= 40 ? 'GPS fair' : 'GPS weak';

/* ---- what happened ---- */
/** "Lap 3: 1.00 km in 5:12" */
/** Paused for hours in the app, or it's been closed since. After a day it can only be finished. */
export const restsSaid = (v: Pick<Now, 'sport' | 'paused' | 'inside'>): string => (v.paused ?? 0) > 864e5 ? `Your ${oneOf(v.sport)} was paused more than a day ago, so it can’t be carried on with. It’s all kept, and you can finish it.` : `Your ${oneOf(v.sport)} is all kept. ${v.inside ? 'Your sensors and trainer' : 'Location and your sensors'} are off, and come back on as you carry on.`;
export const lapSaid = (lap: Lap, n: number, sport: string): string => `Lap ${n}: ${lap.metres >= 10 ? `${farName(lap.metres, sport)} in ` : ''}${clock(lap.ms)}`;
/** Each lap of one that's over, with the one they stopped in, as the activity will have them. One lap by itself is the whole of it, so there are none. */
export function lapsOf(of: Pick<Machine, 'laps' | 'lap' | 'brief'>): Lap[] { const all = [...of.laps], last = of.lap(), was = all.at(-1); if (was && of.brief) all[all.length - 1] = { ms: was.ms + last.ms, metres: was.metres + last.metres }; else all.push(last); return all.length > 1 ? all : []; }
const longSaid = (ms: number) => ms < 60e3 ? count(Math.round(ms / 1000), 'second') : ms < 36e5 ? count(Math.round(ms / 60e3), 'minute') : lengthName(ms / 60e3);
/** "Recording waited for 4 minutes while the screen was off. …" */
export const waitedSaid = (ms: number, indoor = false): string => `Recording waited for ${longSaid(ms)} while the screen was off. The time went on${indoor ? '' : ', but the distance didn’t'}.`;
/** "Your iPhone stopped InFlite for 4 minutes. …" */
export const missedSaid = (ms: number, sport: string): string => `Your iPhone stopped InFlite for ${longSaid(ms)}. Your ${oneOf(sport)} leaves that out.`;
/** "Signal was lost 3 times, about 2.1 km." */
export const lostSaid = ({ times, metres }: { times: number; metres: number }): string => `Signal was lost ${times === 1 ? 'once' : times === 2 ? 'twice' : `${times} times`}, about ${farName(metres)}.`;
/** "14:32", or "yesterday at 14:32" when it wasn't today */
export const whenSaid = (at: number, now: number, zone: string): string => { const day = dayAt(zone, at), today = dayAt(zone, now); return day === today ? `at ${timeAt(zone, at)}` : `${dayShort(day, today)} at ${timeAt(zone, at)}`; };
/** "Your ride stopped being recorded at 14:32, at 23.4 km." */
export const cutSaid = (v: Pick<Now, 'cut' | 'metres' | 'sport'>, now: number, zone: string): string => `Your ${oneOf(v.sport)} stopped being recorded ${whenSaid(v.cut!, now, zone)}${v.metres >= 10 ? `, at ${farName(v.metres, v.sport)}` : ''}.`;
/** Far enough for its distance to be worth saying: any less is 0.0. */
export const went = (metres: number): boolean => metres >= 100;
/** What the line at the top of every other screen says: "Recording, 1:12:04, 31.4 km" */
export const barSaid = (v: { state: Now['state']; ms: number; metres: number; sport?: string; indoor?: boolean }): string => [v.state === 'paused' ? 'Paused' : 'Recording', clock(v.ms), !v.indoor && farName(v.metres, v.sport)].filter(Boolean).join(', ');
/** One in another tab goes on between the times it's heard from. */
export const otherNow = (o: Other, now: number): Other => o.state === 'on' ? { ...o, ms: o.ms + Math.max(0, Math.min(10_000, now - o.at)) } : o;
/** Said once to whoever's listening, each kilometre: "5 km, 24 minutes and 10 seconds". Empty until there's one. */
export const farSaid = (v: Pick<Now, 'metres' | 'ms'>): string => { const n = Math.floor(v.metres / longWay().metres); return n ? `${n} ${longWay().one === 'km' ? 'km' : n === 1 ? 'mile' : 'miles'}, ${clockSaid(v.ms)}` : ''; };
