// What's said of what's been done: a row and its week, and one activity's figures, laps, bests and efforts. Pure. What's worked out from its
// samples is ./stretch.ts's.
import type { AnswerOf, FitActivity, FitBrief, NewItem, Review, Session, Sport } from '@inflite/contract';
import type { EffortLevel, MixRow, ReadPoint } from '@inflite/ui';
import { CURVE_AT, HR_ZONES, LENGTHS, TARGET_TOLERANCE, ZONES, couldBe, suggestWorkoutReviewMove, type PlanDay } from '@inflite/fit';
import { MIN, addDays, cap, count, dayAt, dayName, daysFrom, distance, height, instantOn, lengthName, listOf, longWay, timeAt } from '../../parts/words.ts';
import { clock, fastSaid, wayName, type Stretch } from './stretch.ts';
import { mondayOf, weekName } from './week.ts';

/* ---- sports ---- */
const SPORTS: Record<Sport, [one: string, many: string, head: string]> = { ride: ['Ride', 'rides', 'Rides'], run: ['Run', 'runs', 'Runs'], swim: ['Swim', 'swims', 'Swims'], walk: ['Walk', 'walks', 'Walks'], row: ['Row', 'rows', 'Rowing'], strength: ['Strength', 'strength sessions', 'Strength'], other: ['Something else', 'other activities', 'Other'] };
const ALL = Object.keys(SPORTS) as Sport[]; export const sportOne = (s: Sport) => SPORTS[s][0], isSport = (s: string | undefined): s is Sport => !!s && Object.hasOwn(SPORTS, s);
export const sportOptions = [{ value: 'all', label: 'All sports' }, ...ALL.map((s) => ({ value: s as string, label: SPORTS[s][2] }))], sportChoices = ALL.map((s) => ({ value: s, label: s === 'strength' ? 'Strength session' : SPORTS[s][0] }));
const ONE: Partial<Record<Sport, string>> = { strength: 'strength session', other: 'other activity' };
export const foundSaid = (n: number, sport: Sport | 'all') => { const [one, many] = sport === 'all' ? ['activity', 'activities'] : [ONE[sport] ?? SPORTS[sport][0].toLowerCase(), SPORTS[sport][1]]; return n ? count(n, one, many) : `No ${many}`; };

/* ---- the list ---- */
export const hrefTo = (id: string) => `/fitness/activities/${encodeURIComponent(id)}`;
export const rowSaid = (b: Pick<FitBrief, 'day' | 'starts' | 'distance' | 'minutes' | 'load'>, today: string, zone: string) => ({ detail: `${whenSaid(b.day, today)}, ${timeAt(zone, b.starts)}, ${b.distance ? distance(b.distance) : lengthName(b.minutes)}`, end: b.load ? `Load ${b.load}` : '' });
const sumOf = (all: FitBrief[]) => all.reduce((s, b) => ({ minutes: s.minutes + b.minutes, distance: s.distance + (b.distance ?? 0), load: s.load + b.load }), { minutes: 0, distance: 0, load: 0 });
export interface Week { from: string; name: string; total: string; all: FitBrief[] }
/** `more`: there are older ones that haven't come, so the last week here may not be whole. */
export function weeksOf(all: FitBrief[], today: string, more: boolean): Week[] {
  const by = new Map<string, FitBrief[]>(); for (const b of all) { const m = mondayOf(b.day); by.set(m, [...by.get(m) ?? [], b]); }
  return [...by].sort(([a], [b]) => b.localeCompare(a)).map(([from, its], i) => { const s = sumOf(its); return { from, name: weekName(from, today), all: its, total: more && i === by.size - 1 ? '' : [lengthName(s.minutes), s.distance ? distance(s.distance) : ''].filter(Boolean).join(', ') }; });
}
/** Null: there's nothing to say, or some of the eight weeks isn't here to be counted. */
export function latelyOf(all: FitBrief[], today: string, more: boolean): { figures: [value: string, name: string][]; said: string } | null {
  const ago = (b: FitBrief) => daysFrom(b.day, today), now = sumOf(all.filter((b) => ago(b) < 28)), was = sumOf(all.filter((b) => ago(b) >= 28 && ago(b) < 56)); if (more && !all.some((b) => ago(b) >= 56) || !now.minutes && !was.minutes) return null;
  if (!now.minutes) return { figures: [], said: `Nothing yet. The four weeks before had ${lengthName(was.minutes)}.` }; const by = now.minutes - was.minutes;
  return { figures: [[lengthName(now.minutes), 'time'], ...now.distance ? [[distance(now.distance), 'distance'] as [string, string]] : [], ...now.load ? [[String(now.load), 'load'] as [string, string]] : []], said: !was.minutes ? 'Nothing in the four weeks before.' : Math.abs(by) < Math.max(10, was.minutes * .03) ? 'About the same as the four weeks before.' : `${lengthName(Math.abs(by))} ${by > 0 ? 'more' : 'less'} than the four weeks before.` };
}

/* ---- one of them ---- */
const inLine = (s: string) => /^The |^A /.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
/** "Saturday", "30 November": the day alone. */
export const whenSaid = (day: string, today: string) => dayName(day, today).replace(/^\w+day (?=\d)/, '');
/** "Yesterday, 10:02. From Garmin and Strava, recorded with a Garmin Edge 840" */
export function cameSaid(a: Pick<FitActivity, 'day' | 'starts' | 'from' | 'device'>, today: string, zone: string): string {
  const here = a.from.filter((f) => /^(Recorded here|Added here|Written in)/.test(f)), away = a.from.filter((f) => !here.includes(f)).map(inLine), said = [...here.map((h, i) => i ? h.toLowerCase() : h), away.length ? `${here.length ? 'and from' : 'From'} ${listOf(away)}` : ''].filter(Boolean).join(' '), by = a.device && `ecorded with ${/^[aeiou]/i.test(a.device) ? 'an' : 'a'} ${a.device}`;
  return `${dayName(a.day, today)}, ${timeAt(zone, a.starts)}${said || by ? `. ${[said, by && `${said ? 'r' : 'R'}${by}`].filter(Boolean).join(', ')}` : ''}`;
}
const PACED = (s: Sport) => s === 'run' || s === 'walk' || s === 'swim', watts = (n: number) => `${Math.round(n).toLocaleString('en-GB')} W`, bpm = (n: number) => `${Math.round(n)} bpm`;
/** To a tenth, up to a hundred: this one's own length, and not a sum of many. */
const farName = (m: number) => { const n = m / longWay().metres; return n >= 9.95 && n < 99.95 ? `${n.toFixed(1).replace(/\.0$/, '')} ${longWay().one === 'km' ? 'km' : longWay().many}` : wayName(m); };
const HOW: Record<FitActivity['how'], string> = { power: 'Load is worked out from your power and your FTP.', heart: 'Load is worked out from your heart rate.', pace: 'Load is worked out from your pace.', given: 'Load is what came with it.', time: 'Load is a guess from how long it was: there’s no power or heart rate to go by.' };
export interface FiguresSaid { first: [value: string, name: string][]; rest: [name: string, value: string, means: string][]; why: string }
export function figuresOf(a: Pick<FitActivity, 'sport' | 'minutes' | 'distance' | 'climb' | 'load' | 'how' | 'power' | 'heart' | 'indoor'> & { sums: FitActivity['sums'] }): FiguresSaid {
  const s = a.sums, far = a.distance ?? s.dist, moving = s.moving || a.minutes * 60, up = a.climb ?? s.ascent, power = s.avgPwr ?? a.power, heart = s.avgHr ?? a.heart, mean = s.avgSpd ?? (far && moving ? far / moving : undefined), mps = mean !== undefined && couldBe(mean, a.sport, true) ? mean : undefined, first: FiguresSaid['first'] = [], rest: FiguresSaid['rest'] = [], also = (on: unknown, name: string, value: () => string, means: string) => { if (on) rest.push([name, value(), means]); };
  if (far) first.push([farName(far), 'distance']); first.push([lengthName(moving / 60), s.moving ? 'moving' : 'time']); if (up) first.push([height(up), 'climbed']); if (mps && far) first.push([fastSaid(mps, a.sport), PACED(a.sport) ? 'average pace' : 'average speed']); if (power) first.push([watts(power), 'average power']); else if (heart) first.push([bpm(heart), 'average heart rate']); if (a.load) first.push([String(a.load), 'load']);
  also(s.secs && s.secs - moving > 60, 'Start to finish', () => lengthName(s.secs! / 60), 'With every stop in it.'); also(power && heart, 'Average heart rate', () => bpm(heart!), 'Over the whole of it, stops too.'); also(s.maxHr, 'Highest heart rate', () => bpm(s.maxHr!), 'The highest it was read at.');
  also(s.np, 'Normalised power', () => watts(s.np!), 'What it would have been ridden steadily: surges cost more than an average shows.'); also(s.iF, 'Intensity', () => `${Math.round(s.iF! * 100)}%`, 'Normalised power as a share of your FTP. Over 100% for an hour is as hard as you can go.'); also(s.maxPwr, 'Highest power', () => watts(s.maxPwr!), 'The most in any one second.'); also(s.kj, 'Work', () => `${Math.round(s.kj!).toLocaleString('en-GB')} kJ`, 'What the pedals were given.');
  also(s.kcal, 'Energy', () => `${Math.round(s.kcal!).toLocaleString('en-GB')} kcal`, 'About what it took, to eat back.'); also(s.avgCad, 'Cadence', () => `${Math.round(s.avgCad!)} ${a.sport === 'ride' ? 'rpm' : a.sport === 'run' || a.sport === 'walk' ? 'steps a minute' : 'strokes a minute'}`, a.sport === 'ride' ? 'How fast the pedals went round, while they did.' : 'On average, while moving.'); also(s.maxSpd && couldBe(s.maxSpd, a.sport) && !PACED(a.sport), 'Top speed', () => fastSaid(s.maxSpd!, a.sport), 'The fastest it was read at.');
  also(s.drift !== undefined && s.drift !== null, 'Heart rate drift', () => `${s.drift! < 0 ? '−' : ''}${Math.abs(s.drift!).toFixed(1)}%`, 'How much harder your heart worked for the same power in the second half. Under 5% is steady.'); also(s.late20, 'Best 20 minutes after two hours', () => watts(s.late20!), 'How much was left late on.'); also(s.faded, 'Faded by', () => `${Math.round(s.faded!)}%`, 'How much lower the last hard effort was than the first.');
  also(s.garmin, 'Garmin’s own load', () => String(Math.round(s.garmin!)), 'Worked out by Garmin, its own way. InFlite doesn’t use it.'); return { first, rest, why: HOW[a.how] };
}
/** What's worth putting on a picture of it: the main one first, and no more than five. */
export function picturedOf(a: Parameters<typeof figuresOf>[0]): [label: string, value: string][] {
  const NAMES: Record<string, string> = { distance: 'Distance', climbed: 'Climbed', 'average speed': 'Speed', 'average pace': 'Pace', 'average power': 'Power', 'average heart rate': 'Heart rate' }, { first } = figuresOf(a), minutes = Math.round((a.sums.moving ?? a.minutes * 60) / 60), h = Math.floor(minutes / 60), has = (what: string): [string, string][] => first.filter(([, n]) => n === what).map(([v, n]) => [NAMES[n]!, v]);
  return [...has('distance'), ...has('climbed'), ['Time', h ? `${h}h ${minutes % 60}m` : `${minutes} min`] as [string, string], ...has('average speed'), ...has('average pace'), ...(a.sums.kcal ? [['Energy', `${Math.round(a.sums.kcal).toLocaleString('en-GB')} kcal`] as [string, string]] : []), ...has('average power'), ...has('average heart rate')].slice(0, 5);
}
const FIVE: EffortLevel[] = [1, 2, 3, 5, 7];
export function zonesOf(a: Pick<FitActivity, 'sums'>, by: 'power' | 'heart'): (MixRow & { level: EffortLevel })[] | null {
  const secs = by === 'power' ? a.sums.zones : a.sums.hrZones, of = by === 'power' ? a.sums.by?.ftp ?? a.sums.ftp : a.sums.by?.heart ?? a.sums.lthr, zones = by === 'power' ? ZONES : HR_ZONES, all = secs?.reduce((n, x) => n + x, 0); if (!secs || !all) return null; const unit = by === 'power' ? 'W' : 'bpm';
  return zones.flatMap((z, i) => { const s = secs[i]; if (!s) return []; const lo = i && of ? Math.round(zones[i - 1]!.top * of) : 0, hi = Math.round(z.top * (of ?? 0)); return [{ name: !of ? z.name : `${z.name}, ${!i ? `under ${hi}` : Number.isFinite(z.top) ? `${lo} to ${hi}` : `over ${lo}`} ${unit}`, share: s / all, said: s < 60 ? `${Math.round(s)} sec` : lengthName(s / 60), level: by === 'power' ? (i + 1) as EffortLevel : FIVE[i]! }]; });
}

/* ---- laps ---- */
export interface LapSaid { n: number; at: Stretch; time: string; far: string; main: string; heart: string; share: number; said: string }
export function lapsOf(a: Pick<FitActivity, 'sport' | 'laps'>): LapSaid[] {
  if (a.laps.length < 2) return []; const byPower = a.laps.some((l) => l.avgPwr), hard = (l: FitActivity['laps'][number]) => byPower ? l.avgPwr ?? 0 : l.metres && l.secs ? l.metres / l.secs : 0, most = Math.max(...a.laps.map(hard)), least = Math.min(...a.laps.map(hard).filter((v) => v > 0));
  // (drawn from a little under the easiest, or every lap of a steady ride would look the same)
  const foot = most > 0 ? least * .7 : 0; return a.laps.map((l, i) => { const v = hard(l), fast = l.metres && l.secs ? fastSaid(l.metres / l.secs, a.sport) : '', main = byPower ? l.avgPwr ? watts(l.avgPwr) : '' : PACED(a.sport) ? fast.split(' ')[0]! : fast, far = l.metres ? farName(l.metres) : ''; return { n: i + 1, at: { from: l.at, to: l.at + l.secs }, time: clock(l.secs), far, main, heart: l.avgHr ? String(Math.round(l.avgHr)) : '', share: v > 0 && most > foot ? Math.max(.06, (v - foot) / (most - foot)) : 0, said: `Lap ${i + 1}: ${[lengthName(l.secs / 60), far, byPower ? main : fast, l.avgHr ? bpm(l.avgHr) : ''].filter(Boolean).join(', ')}` }; });
}

/* ---- bests ---- */
/** 300 is "5 minutes" */
const longName = (secs: number) => secs === 3600 ? 'an hour' : LENGTHS.find(([s]) => s === secs)?.[2] ?? (secs < 60 ? `${secs} seconds` : count(secs / 60, 'minute')), shortName = (secs: number) => secs < 60 ? `${secs} s` : secs < 3600 ? `${secs / 60} min` : `${secs / 3600} h`;
/** Best power by how long it was held, with what the time before had. Null when there's no power. */
export function curveOf(a: Pick<FitActivity, 'sums' | 'id'>, before: { at: number; value: number; id: string }[]): (ReadPoint & { at: string; value: number })[] | null {
  const c = a.sums.curve; if (!c) return null; const all = CURVE_AT.filter((s) => c[s]! > 0).map((s) => { const value = c[s]!, was = before.find((b) => b.at === s && b.id !== a.id)?.value; return { at: cap(longName(s)), value, second: was ?? null, said: `${watts(value)}${was ? `, and ${watts(was)} in the 90 days before` : ''}`, tick: shortName(s) }; }); return all.length > 1 ? all : null;
}
const PLACE = ['', 'Your best yet', 'Your second best yet', 'Your third best yet'];
export interface BestSaid { key: string; title: string; detail: string; end: string; of: { secs: number } | { metres: number } }
/** Those among their three best ever. */
export const bestsOf = (a: Pick<FitActivity, 'places' | 'sport'>): BestSaid[] => a.places.filter((p) => p.rank >= 1 && p.rank <= 3).map((p) => p.kind === 'power' ? { key: `power ${p.at}`, title: `Best ${longName(p.at)}`, detail: PLACE[p.rank]!, end: watts(p.value), of: { secs: p.at } } : { key: `${p.kind} ${p.at}`, title: `Fastest ${p.at === 1609 ? 'mile' : p.at === 21_097 || p.at === 21_098 ? 'half marathon' : p.at === 42_195 ? 'marathon' : p.at < 1000 ? `${p.at} m` : `${+(p.at / 1000).toFixed(1)} km`}`, detail: PLACE[p.rank]!, end: clock(p.value), of: { metres: p.at } });
/** What its best twenty minutes says they could hold for an hour, when that's clearly more than InFlite has. Null otherwise. */
export function ftpFrom(a: Pick<FitActivity, 'sport' | 'day' | 'sums'>, now: { value: number; since: string } | undefined, today: string): number | null { const best = a.sums.curve?.[1200], says = Math.round((best ?? 0) * .95); return best && now && a.sport === 'ride' && a.day > now.since && daysFrom(a.day, today) < 42 && says > now.value + 4 ? says : null; }

/* ---- against what was planned ---- */
const STEP: Record<string, string> = { warmup: 'Warm up', cooldown: 'Cool down', work: 'Work', rest: 'Recovery', steady: 'Steady', free: 'As you like' };
const WHY: Record<string, string> = { 'missing-workout': 'What was planned has gone, so there’s nothing to compare it with.', 'invalid-plan': 'What was planned has no steps to compare it with.', 'unsupported-sport': 'Only rides, runs and swims can be compared, step by step.', 'sport-mismatch': 'What was planned was another sport, so there’s nothing to compare.', 'missing-recording': 'There’s no recording of this, only its figures, so it can’t be compared.', 'invalid-recording': 'The recording doesn’t say when anything happened, so it can’t be compared.', 'recording-limit': 'This is too long to compare, step by step.' };
export interface EffortSaid { index: number; title: string; at: Stretch | null; length: string; was: string; asked: string; state: string; /** it was measured, and it wasn't on target */ off: boolean; level?: EffortLevel; status: Review['intervals'][number]['status'] }
export interface EffortsSaid { said: string; rows: EffortSaid[]; /** the one to look at first */ first: number; unread: string; how: string; none: string }
export function effortsOf(r: Review | null | undefined, sport: Sport): EffortsSaid | null {
  if (!r) return null; if (r.reason || !r.intervals.length) return { said: '', rows: [], first: 0, unread: '', how: '', none: WHY[r.reason ?? ''] ?? 'This can’t be compared with what was planned.' };
  const pace = r.metric === 'pace', value = (v: number | null) => v === null ? '' : pace ? fastSaid(v, sport) : watts(v), bare = (v: number) => pace ? fastSaid(v, sport).split(' ')[0]! : String(Math.round(v)), pc = Math.round(TARGET_TOLERANCE * 100);
  const asked = (t: Review['intervals'][number]['target']) => { if (!t) return ''; const { from, to } = t as { from?: number; to?: number }; return from !== undefined && to !== undefined && bare(from) !== bare(to) ? `${bare(from)} to ${value(to)}` : value(t.average); };
  const rows = r.intervals.map((i): EffortSaid => {
    const rep = Array.isArray(i.rep) ? i.rep as [number, number] : null, t = i.target as { from?: number; to?: number } | null, ramp = !!t && t.from !== undefined && t.to !== undefined && t.from !== t.to, off = i.status === 'below-target' || i.status === 'above-target', state = { 'on-target': ramp ? 'On average, on target' : 'On target', 'below-target': pace ? 'Slower than planned' : 'Below target', 'above-target': pace ? 'Faster than planned' : 'Above target', partial: 'Only partly recorded', 'no-data': 'Nothing recorded', 'not-recorded': 'It had stopped before this', untargeted: 'No target' }[i.status];
    return { index: i.index, title: `${i.name ?? STEP[i.kind] ?? 'Step'}${rep && rep[1] > 1 ? `, ${rep[0]} of ${rep[1]}` : ''}`, at: i.start !== null && i.end !== null && i.end > i.start ? { from: i.start, to: i.end } : null, length: i.plannedMetres ? wayName(i.plannedMetres) : i.plannedSeconds ? clock(i.plannedSeconds) : i.recordedSeconds ? clock(i.recordedSeconds) : '', was: value(i.actual), asked: asked(i.target), state, off, status: i.status };
  });
  const hard = r.intervals.filter((i) => i.kind === 'work' && i.target), scored = hard.length ? hard : r.intervals.filter((i) => i.target), read = scored.filter((i) => /-target$/.test(i.status)), on = read.filter((i) => i.status === 'on-target').length, un = scored.length - read.length, bad = read.find((i) => i.status !== 'on-target');
  return { rows, said: !scored.length ? 'Nothing in it had a target' : !read.length ? 'Too little was recorded to say' : `${on} of ${read.length} within ${pc}%`, first: Math.max(0, r.intervals.indexOf(bad ?? scored[0]!)), none: '',
    unread: !un || !read.length ? '' : un === 1 ? 'One of them has too little recorded to say.' : `${un} of them have too little recorded to say.`, how: `On target is an average within ${pc}% of what was asked. ${r.alignment === 'distance' ? 'Where each began is worked out from how far you’d gone.' : r.alignment === 'moving' ? 'Where each began is worked out from your time moving, with stops left out.' : r.alignment === 'mixed' ? 'Where each began is worked out from the time and how far you’d gone.' : 'Where each began is worked out from the time since the start.'}` };
}
export interface Moving { session: Session; to: string; said: string }
/** After a hard ride today or yesterday, with hard work the next day: a rest day soon that has room for it, by the first InFlite's rule. Null: it's best left. `days`: minutes free, Monday first. */
export function moveOf(a: Pick<FitActivity, 'id' | 'sport' | 'day'>, effort: number, plan: Pick<AnswerOf<'plan.get'>, 'sessions' | 'weeks'>, days: number[], today: string): Moving | null {
  const local = (day: string) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8))).getTime(), start = local(a.day), names = Array.from({ length: 12 }, (_, n) => addDays(a.day, n)), by = new Map(names.map((n) => [local(n), n])), on = (t: number) => plan.sessions.filter((s) => s.day === by.get(t)), first = (t: number) => { const all = on(t); return all.find((s) => s.sport === 'ride') ?? all[0]; };
  const phase = (day: string) => plan.weeks.filter((w) => w.from <= day && addDays(w.from, 7) > day).at(-1)?.phase ?? '';
  const got = suggestWorkoutReviewMove({ activity: { id: a.id, sport: a.sport, start }, effort, today: local(today), state: { me: true, rhythm: { days }, own: [{ id: a.id, sport: a.sport, start }] }, actsOn: (t) => on(t).filter((s) => s.activity), plannedOn: (t) => first(t)?.id ?? null, workoutById: (id) => { const s = plan.sessions.find((x) => x.id === id); return s ? { ...s.workout, id: s.id } : null; },
    days: names.map((n) => { const s = first(local(n)), held = on(local(n)).some((x) => x.held); return { date: local(n), id: s?.id ?? null, kind: s ? s.workout.kind : 'rest', hard: !!s?.is.hard, done: !!s && s.state !== 'planned', event: held, taper: /taper|race|peak/i.test(phase(n)) } as unknown as PlanDay; }) });
  const s = got && plan.sessions.find((x) => x.id === got.workoutId), to = got && by.get(got.to); return s && to ? { session: s, to, said: `${dayName(to, today).split(' ')[0]!} looks better for ${s.workout.name}` } : null;
}

/* ---- something that wasn't recorded ---- */
export interface ByHand { title: string; sport: Sport; day: string; time: string; hours: string; minutes: string; far: string; effort: number | null }
export type Wrong = Partial<Record<'day' | 'time' | 'minutes' | 'far', string>>;
type Made = Extract<NewItem, { type: 'activity' }>;
export function byHand(w: ByHand, zone: string, now: number): { item: Pick<Made, 'type' | 'title' | 'data'> & { starts: string; ends: string } } | { wrong: Wrong } {
  const wrong: Wrong = {}, num = (s: string) => { const t = s.trim().replace(',', '.'); return !t ? 0 : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; }, minutes = Math.round(num(w.hours) * 60 + num(w.minutes)), far = num(w.far);
  if (!w.day) wrong.day = 'Choose the day.'; if (!/^\d\d:\d\d$/.test(w.time)) wrong.time = 'Choose when it began.'; if (!(minutes >= 1)) wrong.minutes = 'Say how long it was.'; else if (minutes > 1440) wrong.minutes = 'A day is the most one can be.'; if (Number.isNaN(far)) wrong.far = 'Write it as a number, like 24.5.';
  if (Object.keys(wrong).length) return { wrong }; const starts = instantOn(zone, w.day, w.time), end = Date.parse(starts) + minutes * MIN; if (end > now + MIN) return { wrong: { day: 'That hasn’t finished yet.' } };
  return { item: { type: 'activity', title: w.title.trim() || SPORTS[w.sport][0].replace('Something else', 'Activity').replace(/^Strength$/, 'Strength session'), starts, ends: new Date(end).toISOString(), data: { sport: w.sport, planned: false, minutes, ...(far ? { distance: Math.round(far * (w.sport === 'swim' ? 1 : longWay().metres)) } : {}) } } as never };
}
/** A year's first day and the one after its last. */
export const yearOf = (y: string) => ({ from: `${y}-01-01`, to: `${Number(y) + 1}-01-01` });
/** The years there may be any in, newest first. */
export const yearsFrom = (first: string | null | undefined, today: string) => { const now = Number(today.slice(0, 4)), then = Math.max(1970, Math.min(now, Number((first ?? today).slice(0, 4)))); return Array.from({ length: now - then + 1 }, (_, i) => String(now - i)); };

/* ---- one that isn't in InFlite yet ---- */
/** What this device knows of one it still has: from the recorder or Astra, or written in by hand. */
export interface StillHere { id: string; title: string; sport?: string; indoor?: boolean; starts: number; minutes: number; distance?: number; climb?: number; effort?: number; notes?: string; gear?: string }
/** The same page as any other's, from what's here. `sums`: from its recording, once that's been read. */
export function fromHere(w: StillHere, zone: string, sums?: Partial<Record<string, unknown>> | null): FitActivity {
  const s = Object.fromEntries(Object.entries(sums ?? {}).filter(([, v]) => v !== null && v !== undefined)) as FitActivity['sums'], sport = isSport(w.sport) ? w.sport : 'other';
  return { id: w.id, version: 0, title: w.title, sport, starts: new Date(w.starts).toISOString(), day: dayAt(zone, w.starts), minutes: Math.round(w.minutes), distance: w.distance, climb: w.climb, load: Math.round(Number(s.tss ?? 0)), how: s.kind === 'power' ? 'power' : s.kind === 'pace' ? 'pace' : (s.kind as string) === 'hr' ? 'heart' : 'time', indoor: !!w.indoor, effort: w.effort, notes: w.notes, gear: w.gear, from: [], records: [], recorded: false, sums: s, laps: [], sources: [], session: null, shares: [], sent: null, alone: false, same: [], places: [] };
}
/** The one it's most likely to be the same as: as long, on the same day, and begun within half an hour of it where `begun` knows: there and back isn't one ride twice. */
export const twinOf = (a: Pick<FitActivity, 'id' | 'day' | 'starts' | 'minutes' | 'same'>, begun: (id: string) => string | undefined = () => undefined) => a.same.find((s) => { const at = begun(s.id); return s.id !== a.id && s.day === a.day && Math.abs(s.minutes - a.minutes) <= Math.max(5, a.minutes * .15) && (!at || Math.abs(Date.parse(at) - Date.parse(a.starts)) <= 30 * MIN); }) ?? null;
/** Only what was recorded or added here goes on to Strava, and once. */
export const sendable = (a: Pick<FitActivity, 'recorded' | 'sources' | 'sent'>) => a.recorded && a.sources.some((s) => s.source === 'inflite' || s.source === 'older') && (!a.sent || a.sent.state === 'failed');
/** The kinds of file it can be had as. Strava gives no file, only what was in it, and a GPX is nothing but where it went. */
export const filesOf = (a: Pick<FitActivity, 'line' | 'sources'>) => FILES.filter((f) => f.as === 'gpx' ? !!a.line : f.as !== 'original' || !a.sources.some((s) => s.used && s.source === 'strava'));
const FILES = [{ as: 'original', name: 'As it was', says: 'The file it came in, untouched' }, { as: 'fit', name: 'FIT', says: 'For Garmin, Strava and most others' }, { as: 'gpx', name: 'GPX', says: 'Where it went, with heart rate and power' }, { as: 'tcx', name: 'TCX', says: 'For older training programs' }] as const;
