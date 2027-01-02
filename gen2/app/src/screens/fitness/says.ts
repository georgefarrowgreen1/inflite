// What Progress and the pages beside it say, and the sums behind each. Pure: told what day it is, and asking for nothing. Every figure is in the
// units someone reads, by parts/words.ts.
import type { AnswerOf, FitActivity, FitBrief, Goal, Night, NumberEntry, Session, YearReview } from '@inflite/contract';
import type { EffortLevel, ReadPoint } from '@inflite/ui';
import { plainName } from '@inflite/fit/shown.ts';
import type { YearPicture } from '../../parts/fit/picture.ts';
import { LOCALE, addDays, cap, count, dateName, dayAt, dayShort, daysFrom, daysName, distance, height, isDay, lengthName, listOf, longWay, monthName, weekday, weekdayName } from '../../parts/words.ts';
import { formSaid, mondayOf, signed, weekName } from './week.ts';

export type Got = AnswerOf<'fitness.progress'>; export type Load = Got['days'][number]; export type Week = Got['weeks'][number]; export type Records = AnswerOf<'fitness.records'>;
export type Ridden = 'ride' | 'run' | 'swim'; type Best = Got['curve'][number];
const NAMES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** "three", and "14". */
export const few = (n: number) => NAMES[n] ?? n.toLocaleString(LOCALE), some = (n: number, one: string, many = `${one}s`) => `${few(n)} ${n === 1 ? one : many}`, whole = (n: number) => Math.round(n).toLocaleString(LOCALE), mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / all.length, sum = (all: number[]) => all.reduce((a, b) => a + b, 0), short = (day: string) => monthName(day).slice(0, 3);
/** "24:50", "3:20:34" */
export const clock = (secs: number) => { const n = Math.round(secs), h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), two = (x: number) => String(x).padStart(2, '0'); return h ? `${h}:${two(m)}:${two(n % 60)}` : `${m}:${two(n % 60)}`; };
/** "early July", "mid-July", "late July 2028" */
export function monthPart(day: string, today: string): string { const d = Number(day.slice(8)), name = monthName(day); return `${d <= 10 ? `early ${name}` : d <= 20 ? `mid-${name}` : `late ${name}`}${Math.abs(daysFrom(today, day)) > 360 ? ` ${day.slice(0, 4)}` : ''}`; }

/* ---- how far back ---- */
export type Length = '6w' | '3m' | '6m' | '12m';
export const LENGTHS: { value: Length; label: string; days: number; /** the time before it, of the same length */ before: string }[] = [{ value: '6w', label: '6 weeks', days: 42, before: 'The 6 weeks before' }, { value: '3m', label: '3 months', days: 91, before: 'The 3 months before' }, { value: '6m', label: '6 months', days: 182, before: 'The 6 months before' }, { value: '12m', label: 'A year', days: 364, before: 'The year before' }];
export const isLength = (s: unknown): s is Length => LENGTHS.some((l) => l.value === s);
/** `to` is the day after the last. A year is whole weeks, so that it's also what Every day draws, and asked for once. */
export const spanOf = (l: Length, today: string): { from: string; to: string } => ({ from: l === '12m' ? addDays(mondayOf(today), -51 * 7) : addDays(today, 1 - LENGTHS.find((x) => x.value === l)!.days), to: addDays(today, 1) });
const began = (l: Length, first: string, today: string) => daysFrom(spanOf(l, today).from, first) > 6;
/** "in six weeks", "since September", "since you began in November" */
export const sinceStart = (l: Length, first: string, today: string) => began(l, first, today) ? `since you began in ${monthName(first)}` : l === '6w' ? 'in six weeks' : l === '12m' ? 'in a year' : `since ${monthName(first)}`;
const backThen = (l: Length, first: string, today: string) => began(l, first, today) ? `when you began in ${monthName(first)}` : l === '6w' ? 'six weeks ago' : l === '12m' ? 'a year ago' : `in ${monthName(first)}`;

/* ---- the front of it ---- */
const NEW = 14, LOT = 8, MONTH = 28;
/** The one sentence that comes first: how far it's come, whether that was too fast, and where it's going. */
export function storyOf({ days, ahead, today, length }: { days: Load[]; ahead: Load[]; today: string; length: Length }): string {
  const last = days.at(-1), first = days[0]; if (!last || !first) return ''; const now = Math.round(last.fitness); if (days.length < NEW) return `It’s at ${now} after ${some(days.length, 'day')}. In a few weeks this will say how it’s changing.`;
  const up = now - Math.round(first.fitness), most = Math.max(0, ...days.slice(7).map((d, i) => d.fitness - days[i]!.fitness)), lot = Math.round(most);
  const how = Math.abs(up) < 2 ? `Much the same as ${backThen(length, first.day, today)}: ${now}.` : up < 0 ? `Down ${-up} ${sinceStart(length, first.day, today)}.` : `Up ${up} ${sinceStart(length, first.day, today)}, ${most <= LOT ? `never more than ${Math.ceil(most)} a week` : `${lot <= up ? `${lot} of it` : `with ${lot}`} in one week, which is a lot at once`}.`;
  // (what's planned says where it's going better than how it's been going does)
  const end = ahead.at(-1); if (end) { const to = Math.round(end.fitness), by = monthPart(end.day, today); return `${how} ${to > now ? `Keep to your plan and it’s ${to} by ${by}.` : to < now ? `Your plan brings it down to ${to} by ${by}.` : 'Your plan holds it there.'}`; }
  const lately = last.fitness - (days.at(-1 - MONTH) ?? first).fitness, then = Math.round(last.fitness + lately); return up >= 2 && days.length > MONTH && then > now ? `${how} At this rate, ${then} by ${monthPart(addDays(today, MONTH), today)}.` : how;
}
interface Due { name: string; day: string }
/** What they'd be like on the day of it. Nothing, when the plan doesn't reach that far. */
export function raceSaid({ ahead, race, today }: { ahead: Load[]; race: Due | null; today: string }): string { const on = race && ahead.find((d) => d.day === race.day); return on ? `On the day of ${race.name}, ${dateName(race.day, today)}, you’d be at about ${Math.round(on.fitness)}, and ${formSaid(on.form).word.toLowerCase()}.` : ''; }
/** Fitness, a day at a time, and on into the plan. */
export function chartOf({ days, ahead, today, race }: { days: Load[]; ahead: Load[]; today: string; race: Due | null }): { points: ReadPoint[]; first: number; ahead?: number; marks: { at: number; label: string }[] } {
  const all = [...days, ...ahead], n = days.length, every = all.length > 250 ? 2 : 1, mondays = all.flatMap((d, i) => weekday(d.day) === 1 ? [i] : []);
  const tick = (d: Load, i: number) => all.length <= 100 && all.length > 20 ? mondays.indexOf(i) % Math.ceil(mondays.length / 5) === 0 ? `${Number(d.day.slice(8))} ${short(d.day)}` : undefined : all.length <= 20 ? i % 5 === 0 ? `${Number(d.day.slice(8))} ${short(d.day)}` : undefined : d.day.endsWith('-01') && Number(d.day.slice(5, 7)) % every === 0 ? short(d.day) : undefined, on = race ? ahead.findIndex((d) => d.day === race.day) : -1;
  return { points: all.map((d, i) => ({ at: cap(dayShort(d.day, today)), value: d.fitness, tick: tick(d, i), said: i < n ? `${Math.round(d.fitness)}${d.load ? `, load ${d.load}` : ', nothing that day'}` : `About ${Math.round(d.fitness)}, if you do what’s planned` })), first: Math.max(0, n - 1), ...(ahead.length ? { ahead: n } : {}), marks: on >= 0 ? [{ at: n + on, label: race!.name }] : [] };
}
/** The one in force on a day, whichever order they come in. */
export const inForce = (all: NumberEntry[], what: NumberEntry['what'], day: string) => all.filter((e) => e.what === what && e.day <= day).reduce<NumberEntry | null>((a, b) => !a || b.day > a.day ? b : a, null);
/** Watts for each kilo, when both are known. */
export const perKilo = (all: NumberEntry[], today: string): number | null => { const ftp = inForce(all, 'ftp', today), kilos = inForce(all, 'weight', today); return ftp?.value && kilos?.value ? Math.round(ftp.value / kilos.value * 10) / 10 : null; };
export interface Tile { value: string; label: string }
export function tilesOf(got: Got, today: string, length: Length = '3m'): Tile[] {
  const { numbers, days, weeks } = got, out: Tile[] = [], ftp = inForce(numbers, 'ftp', today), kilo = perKilo(numbers, today), run = inForce(numbers, 'run', today), swim = inForce(numbers, 'swim', today), first = days[0], last = days.at(-1), was = first && inForce(numbers, 'ftp', first.day);
  if (ftp) { const up = Math.round(ftp.value - (was?.value ?? ftp.value)); out.push({ value: `${whole(ftp.value)} W`, label: `FTP${up && first ? `, ${up > 0 ? 'up' : 'down'} ${Math.abs(up)} ${sinceStart(length, first.day, today)}` : ''}` }); if (kilo) out.push({ value: `${kilo.toFixed(1)} W/kg`, label: 'power for your weight' }); }
  else if (run) out.push({ value: clock(run.value * longWay().metres / 1000), label: `a ${longWay().one}, for an hour` }); else if (swim) out.push({ value: clock(swim.value), label: 'for 100 m, for an hour' });
  if (first && weeks.length) { const each = sum(weeks.map((w) => w.minutes)) / Math.max(7, daysFrom(first.day, last!.day) + 1) * 7; out.push({ value: lengthName(each < 10 ? each : Math.round(each / 5) * 5), label: 'an average week' }); }
  // (tired after a first week says nothing of them yet)
  if (last && days.length >= NEW) out.push({ value: signed(Math.round(last.form)), label: `form: ${formSaid(last.form).word.toLowerCase()}` }); return out;
}

/* ---- every day ---- */
type Square = { level: 0 | EffortLevel; said: string };
/** A week to a column. How hard is against their own hardest days, not anybody's: the odd enormous one doesn't make the rest look like nothing. */
export function heatOf(days: Load[], today: string, weeks: number): { weeks: Square[][]; ticks: string[] } {
  const from = addDays(mondayOf(today), 7 - weeks * 7), by = new Map(days.map((d) => [d.day, d.load])), first = days[0]?.day, end = days.at(-1)?.day, loads = days.filter((d) => d.day >= from && d.load > 0).map((d) => d.load).sort((a, b) => a - b), top = loads[Math.floor((loads.length - 1) * .95)] ?? 1;
  const one = (day: string): Square => { const load = by.get(day) ?? 0, name = cap(dayShort(day, today)); return { level: load > 0 ? Math.min(7, Math.max(1, Math.ceil(load / top * 7))) as EffortLevel : 0, said: `${name}: ${load ? `load ${load}` : !first || day < first ? 'before you began' : day > end! ? 'not known yet' : 'nothing recorded'}` }; };
  const mondays = Array.from({ length: weeks }, (_, i) => addDays(from, i * 7)), names = mondays.map((m, i) => i === 0 || Number(m.slice(8)) > 7 || i < 3 ? '' : short(m)), every = weeks > 30 ? 2 : 1; let k = 0;
  return { weeks: mondays.map((m) => Array.from({ length: 7 }, (_, d) => addDays(m, d)).filter((d) => d <= today).map(one)), ticks: names.map((n) => n && k++ % every === 0 ? n : '') };
}
export function heatSaid(days: Load[], today: string, weeks: number): string {
  const from = addDays(mondayOf(today), 7 - weeks * 7), all = days.filter((d) => d.day >= from), on = all.filter((d) => d.load > 0); if (!all.length) return ''; if (all.length < 7) return `You’ve trained on ${some(on.length, 'day')} so far.`;
  const by = [1, 2, 3, 4, 5, 6, 7].map((w) => on.filter((d) => weekday(d.day) === w)), most = by.reduce((a, b) => b.length > a.length ? b : a), clear = all.length >= 56 && most.length > on.length / 7 * 1.35; return `You’ve trained on ${on.length} of ${all.length} days.${clear ? ` ${weekdayName(most[0]!.day)}s most of all.` : ''}`;
}

/* ---- nights ---- */
export type Measured = 'minutes' | 'rest' | 'asleep' | 'hrv';
const NIGHTS: { value: Measured; label: string; /** the whole of it, for its chart */ name: string; said: (n: number) => string; range: (n: number) => string }[] = [{ value: 'minutes', label: 'Sleep', name: 'Sleep', said: lengthName, range: lengthName }, { value: 'rest', label: 'Heart rate', name: 'Resting heart rate', said: (n) => `${count(Math.round(n), 'beat', 'beats')} a minute`, range: (n) => String(Math.round(n)) }, { value: 'asleep', label: 'Asleep', name: 'Heart rate as you slept', said: (n) => `${count(Math.round(n), 'beat', 'beats')} a minute`, range: (n) => String(Math.round(n)) }, { value: 'hrv', label: 'Variability', name: 'Heart rate variability', said: (n) => `${Math.round(n)} ms`, range: (n) => String(Math.round(n)) }];
/** What there is to show, in the order it's offered. */
export const nightsKnown = (all: Night[]) => NIGHTS.filter((m) => all.some((n) => typeof n[m.value] === 'number')).map(({ value, label, name }) => ({ value, label, name }));
/** A night to a point, with a gap where the watch was off. Sleep is in hours. `to`: the last one that's known of. */
export function nightPoints(all: Night[], what: Measured, from: string, today: string, to = today): ReadPoint[] {
  const by = new Map(all.map((n) => [n.day, n[what]])), m = NIGHTS.find((x) => x.value === what)!, n = daysFrom(from, to) + 1; return Array.from({ length: n }, (_, i) => { const day = addDays(from, i), v = by.get(day) ?? null; return { at: cap(dayShort(day, today)), value: v === null ? null : what === 'minutes' ? v / 60 : v, said: v === null ? 'Nothing that night' : m.said(v), tick: weekday(day) === 1 && daysFrom(day, today) % 14 < 7 ? `${Number(day.slice(8))} ${short(day)}` : undefined }; });
}
export function nightSaid(all: Night[], what: Measured, usual: AnswerOf<'fitness.nights'>['usual']): string {
  const had = [...all].sort((a, b) => a.day < b.day ? -1 : 1).flatMap((n) => { const v = n[what]; return typeof v === 'number' ? [v] : []; }), m = NIGHTS.find((x) => x.value === what)!, last = had.at(-1); if (last === undefined) return '';
  if (what === 'minutes') return had.length === 1 ? `${lengthName(last)}, on the one night there is so far.` : `${lengthName(mean(had))} a night, over ${some(had.length, 'night')}.`;
  const [lo, hi] = usual[what] ?? []; return `${m.said(last)} last time${lo === undefined || hi === undefined ? '' : `, ${Math.round(last) < Math.round(lo) ? 'below' : Math.round(last) > Math.round(hi) ? 'above' : 'within'} your usual ${m.range(lo)} to ${m.range(hi)}`}.`;
}

/* ---- a year ---- */
const hours = (secs: number): [string, string] => secs < 1800 ? [whole(secs / 60), Math.round(secs / 60) === 1 ? 'minute' : 'minutes'] : [whole(secs / 3600), Math.round(secs / 3600) === 1 ? 'hour' : 'hours'], INITIALS = 'JFMAMJJASOND', monthDay = (year: number, i: number) => `${year}-${String(i + 1).padStart(2, '0')}-01`;
/** `sofar`: it isn't over, so the one before it is only as far as the same day. */
export function againstSaid(y: YearReview, last: YearReview | null, sofar: boolean): string {
  const [n, unit] = hours(y.secs), said = `${n} ${unit === 'minutes' ? 'min' : unit}${sofar ? ' so far' : ''}`; if (!last?.count) return `${said}. There’s nothing from ${sofar ? 'last year' : 'the year before'} to set it against.`;
  const short = unit === 'minutes', per = short ? 60 : 3600, by = Math.round(y.secs / per) - Math.round(last.secs / per); return `${said}, ${by ? `${short ? lengthName(Math.abs(by)) : whole(Math.abs(by))} ${by > 0 ? 'more' : short ? 'less' : 'fewer'} than` : short ? 'the same as' : 'as many as'} ${sofar ? 'by this day last year' : 'the year before'}.`;
}
const toCome = (y: YearReview, i: number, today: string) => monthDay(y.year, i) > today;
export const monthPoints = (y: YearReview, today: string): ReadPoint[] => y.months.map((secs, i) => ({ at: monthName(monthDay(y.year, i)), tick: INITIALS[i], value: toCome(y, i, today) ? null : secs / 3600, said: toCome(y, i, today) ? 'Still to come' : secs ? cap(lengthName(secs / 60)) : 'Nothing recorded' }));
export const monthsAgainst = (y: YearReview, last: YearReview | null, today: string): ReadPoint[] => monthPoints(y, today).map((p, i) => !last?.count || p.value === null ? p : { ...p, second: (last.months[i] ?? 0) / 3600, said: `${p.said}, and ${last.months[i] ? lengthName(last.months[i]! / 60) : 'nothing'} the year before` });
export function yearFigures(y: YearReview): Tile[] { const [n, unit] = hours(y.secs); return [{ value: n, label: unit }, ...(y.dist > 0 ? [{ value: distance(y.dist), label: 'distance' }] : []), ...(y.ascent > 0 ? [{ value: height(y.ascent), label: 'climbing' }] : []), { value: whole(y.count), label: y.count === 1 ? 'activity' : 'activities' }]; }
/** One InFlite can be asked for, which goes back to 1970. */
export const isYear = (s: string | undefined, now: number) => /^\d{4}$/.test(s ?? '') && Number(s) >= 1970 && Number(s) <= now;
export interface Highlight { title: string; detail: string; end: string; href?: string }
const activity = (id?: string) => id ? { href: `/fitness/activities/${encodeURIComponent(id)}` } : {};
export function highlights(y: YearReview, today: string, zone: string): Highlight[] {
  const { longest: l, bigWeek: w, best20: b, peak: p } = y;
  return [...(l ? [{ title: 'Longest', detail: [l.name, l.dist ? distance(l.dist) : '', dateName(dayAt(zone, l.start), today)].filter(Boolean).join(', '), end: lengthName(l.secs / 60), ...activity(l.id) }] : []), ...(w ? [{ title: 'Biggest week', detail: daysName(w.from, addDays(w.from, 6), today), end: lengthName(w.secs / 60) }] : []),
    ...(b ? [{ title: 'Best 20 minutes', detail: b.day ? dateName(b.day, today) : 'On a ride', end: `${whole(b.value)} W`, ...activity(b.id) }] : []), ...(p ? [{ title: 'Fittest', detail: dateName(p.day, today), end: whole(p.value) }] : [])];
}
/** The same, as a picture to give to somebody (parts/fit/picture.ts): without what a watch put in a name of where it was, or when. */
export function pictureOf(y: YearReview, sofar: boolean, today: string, zone: string): YearPicture {
  const plain = { ...y, longest: y.longest && { ...y.longest, name: plainName(y.longest.name, 'other') } };
  const far = [y.dist > 0 && distance(y.dist), y.ascent > 0 && `${height(y.ascent)} of climbing`].filter((x): x is string => !!x).map((x) => x.replace(' ', '\u00a0')); /* (a figure isn't parted from its unit where the line turns) */
  return { title: `My ${y.year}${sofar ? ' so far' : ''}`, big: hours(y.secs), line: `${count(y.count, 'activity', 'activities')} on ${count(y.days, 'day')}${far.length ? `: ${far.join(', and ')}` : ''}.`, months: y.months, rows: highlights(plain, today, zone).map((h) => [h.title, h.end, h.detail] as const) };
}

/* ---- the ways on ---- */
export interface Way { title: string; detail: string; href: string }
export function doorsOf({ got, records, today, sports }: { got: Got | undefined; records: Records | undefined; today: string; sports: Ridden[] }): Way[] {
  const rides = !sports.length || sports.includes('ride'), feet = sports.some((s) => s !== 'ride'), newest = records?.bests.filter((b) => b.day <= today).reduce<Records['bests'][number] | null>((a, b) => !a || b.day > a.day ? b : a, null), ftp = got && inForce(got.numbers, 'ftp', today), pace = got && (inForce(got.numbers, 'run', today) ?? inForce(got.numbers, 'swim', today)), row = records?.weeks ?? 0, model = got?.model ? { model: got.model, curve: got.curve } : null, hour = model && hourOf(model);
  return [{ title: rides ? feet ? 'Power and pace' : 'Power' : 'Pace', href: '/fitness/progress/power', detail: rides ? model && (hour ? `About ${hour} W for an hour` : doneOf(model)) || 'What you can hold, and for how long' : 'How fast you go, by how far' },
    { title: 'Records', href: '/fitness/progress/power?show=records', detail: newest ? `${newest.kind === 'power' ? `${bestSaid(newest)} for ${forOne(newest.at)}` : `${atLength(newest.at, 'run')} in ${bestSaid(newest)}`}, ${dayShort(newest.day, today)}` : 'Your bests, and when they were' },
    { title: 'Heart', href: '/fitness/progress/heart', detail: 'How it beats through the day and night, and what that says of today' }, { title: 'Training', href: '/fitness/progress/training', detail: row > 1 ? `${cap(few(row))} weeks in a row with two or more in each` : 'How much, how hard, and how much of your plan' },
    { title: 'Engine', href: '/fitness/progress/engine', detail: ftp ? `FTP ${whole(ftp.value)} W, and what’s behind it` : pace ? `${cap(paceName(pace.value, pace.what === 'swim' ? 'swim' : 'run'))} for an hour, and what’s behind it` : 'What’s changing underneath' }, { title: 'Explore', href: '/fitness/progress/explore', detail: 'Any figure by week or month, and how two go together' }, { title: 'Year in review', href: `/fitness/progress/year/${today.slice(0, 4)}`, detail: `${today.slice(0, 4)} so far, and a picture of it to share` }];
}

/* ---- power, pace and records ---- */
/** Those with a best, or anything at all. */
export const sportsOf = (by: Partial<Record<Ridden, Records | undefined>>): Ridden[] => (['ride', 'run', 'swim'] as const).filter((s) => !!by[s] && (by[s].bests.length > 0 || !!by[s].longest));
/** The one to open on. Null while one that would come before it hasn't answered. */
export function firstSport(by: Record<Ridden, Records | undefined>): Ridden | null { for (const s of ['ride', 'run', 'swim'] as const) { if (!by[s]) return null; if (sportsOf({ [s]: by[s] }).length) return s; } return 'ride'; }
/** "20 minutes", "an hour" */
export const forOne = (secs: number) => secs === 3600 ? 'an hour' : secs < 60 ? count(secs, 'second') : secs % 3600 === 0 ? count(secs / 3600, 'hour') : count(Math.round(secs / 60), 'minute');
const FAR: Record<number, string> = { 1609: 'A mile', 21097: 'Half marathon', 42195: 'Marathon' };
/** A length as a heading: "20 minutes", "5 km". (A race is run over kilometres whatever someone reads the rest in.) */
export const atLength = (at: number, sport: Ridden) => sport === 'ride' ? cap(forOne(at)) : FAR[at] ?? (at < 1000 ? `${at} m` : `${at / 1000} km`);
const tickOf = (at: number, sport: Ridden) => sport !== 'ride' ? { 1609: 'Mile', 21097: 'Half', 42195: 'Full' }[at] ?? atLength(at, sport) : at < 60 ? `${at} s` : at < 3600 ? `${Math.round(at / 60)} min` : `${at / 3600} h`;
export const bestSaid = (b: { kind: string; at: number; value: number }) => b.kind === 'power' ? `${whole(b.value)} W` : clock(b.value);
/** From seconds a kilometre, or for 100 m of swimming. */
export const paceName = (secs: number, sport: 'run' | 'swim') => sport === 'swim' ? `${clock(secs)} for 100 m` : `${clock(secs * longWay().metres / 1000)} a ${longWay().one}`;
export const wherePace = (secs: number, metres: number, sport: 'run' | 'swim') => paceName(secs / metres * (sport === 'swim' ? 100 : 1000), sport);
/** About how hard they could go for an hour: their best hour, where it was about as hard as their shorter bests say they could, or else what those come to, with the usual fall past half an hour (packages/fit/src/model.js).
 *  When those weren't hard enough to tell, it's null, and there's only what they've done. */
export function hourOf({ model: m, curve }: Pick<Got, 'curve'> & { model: NonNullable<Got['model']> }): number | null {
  const usual = m.critical * (1 - .036 * Math.LN2) + (told(m.reserve) ? m.reserve / (1800 + m.reserve / Math.max(1, m.peak - m.critical)) : 0), hour = curve.find((b) => b.at === 3600)?.value ?? 0, near = hour >= usual * .9 ? hour : told(m.reserve) ? usual : null; return near === null ? null : Math.round(near / 5) * 5;
}
/** The longest they've gone at about their critical power. */
export const doneOf = ({ model: m, curve }: Parameters<typeof hourOf>[0]): string => { const b = curve.findLast((x) => x.value >= m.critical * .9) ?? curve.at(-1); return b ? `${whole(b.value)} W for ${forOne(b.at)}` : ''; };
/** Nothing, where nothing's known. */
export function holdSaid(got: Parameters<typeof hourOf>[0]): string { const hour = hourOf(got), done = doneOf(got); return hour ? `You could hold ${hour} W for about an hour` : done && `You’ve held ${done}`; }
/** The least and the most the sums let W′ be (packages/fit/src/model.js). At either, their best rides weren't hard enough to tell, and it's no figure of theirs. */
const told = (j: number) => j > 2000 && j < 45_000;
/** What's under the curve, by the names people look them up by: how much is that against the time before, when there was one. */
export function limitsOf({ model: m, was, curve }: Pick<Got, 'model' | 'was' | 'curve'>, over: Length): Tile[] {
  if (!m) return []; const /* (bests are kept up to an hour, and no longer than they've been out: at the end of them, they may have gone on) */ end = Math.min(3600, Math.max(0, ...curve.map((b) => b.at)) || 3600), before = LENGTHS.find((l) => l.value === over)!.before.replace(/^The/, 'the'), kilo = (j: number) => Math.round(j / 100) / 10, moved = (by: number, unit: string) => `, ${by ? `${Math.abs(by)} ${unit} ${by > 0 ? 'up' : 'down'} on` : 'the same as'} ${before}`;
  return [{ value: `${whole(m.critical)} W`, label: `critical power${was ? moved(Math.round(m.critical) - Math.round(was.critical), 'W') : ''}` }, ...(told(m.reserve) ? [{ value: `${kilo(m.reserve).toFixed(1)} kJ`, label: `W′${was && told(was.reserve) ? moved(Math.round((kilo(m.reserve) - kilo(was.reserve)) * 10) / 10, 'kJ') : ''}` }] : []),
    ...(m.held ? [m.held.seconds >= end ? { value: `${lengthName(m.held.seconds / 60)} or more`, label: `held at ${whole(m.held.watts)} W` } : { value: lengthName(m.held.seconds / 60), label: `the longest you’ve held ${whole(m.held.watts)} W` }] : [])];
}
export interface Curve { points: ReadPoint[]; rows: { at: number; name: string; value: string; more: string; day: string; id: string }[]; format: (n: number) => string; said: string }
/** The best at each length, beside what it was in the time before. Someone on foot or in water is drawn by how fast, so that up is better there too, and it's read as a pace. */
export function curveOf(now: Best[], before: Best[], sport: Ridden, today: string): Curve {
  const was = new Map(before.map((b) => [b.at, b.value])), ride = sport === 'ride', y = (at: number, v: number) => ride ? Math.round(v) : at / v, per = sport === 'swim' ? 100 : longWay().metres, both = now.filter((b) => was.has(b.at)), better = both.filter((b) => ride ? Math.round(b.value) > Math.round(was.get(b.at)!) : Math.round(b.value) < Math.round(was.get(b.at)!)).length, kind = ride ? 'power' : 'distance';
  const one = (b: Best) => ride ? bestSaid({ kind, ...b }) : `${clock(b.value)}, ${wherePace(b.value, b.at, sport)}`, rows = now.map((b) => ({ at: b.at, name: atLength(b.at, sport), value: bestSaid({ kind, ...b }), more: ride ? '' : wherePace(b.value, b.at, sport), day: b.day, id: b.id }));
  return { rows, format: (n) => ride ? `${whole(n)} W` : n > 0 ? clock(per / n) : '0', points: now.map((b) => { const w = was.get(b.at); return { at: atLength(b.at, sport), tick: tickOf(b.at, sport), value: y(b.at, b.value), second: w === undefined ? null : y(b.at, w), said: `${one(b)}${w === undefined ? '' : `, and ${bestSaid({ kind, at: b.at, value: w })} before`}` }; }),
    said: !both.length ? '' : better === both.length ? both.length === 1 ? `Better than before over ${ride ? forOne(both[0]!.at) : atLength(both[0]!.at, sport)}.` : 'Better than before at every length.' : !better ? 'Not better than before at any length yet.' : `Better than before at ${few(better)} of ${few(both.length)} lengths.` };
}
const RIDER = [['sprint', '5 seconds'], ['minute', '1 minute'], ['five', '5 minutes'], ['ftp', 'An hour']] as const;
/** Each against what's usual for somebody with their FTP, which is 1. */
export function riderRows(scores: Record<string, number>): { name: string; share: number; said: string }[] { const all = RIDER.flatMap(([k, name]) => typeof scores[k] === 'number' ? [{ name, v: scores[k] }] : []), top = Math.max(...all.map((x) => x.v)); return all.map(({ name, v }) => { const by = Math.round((v - 1) * 100); return { name, share: v / top, said: by ? `${Math.abs(by)}% ${by > 0 ? 'above' : 'below'}` : 'As usual' }; }); }

/* ---- training ---- */
export type Hard = 'all' | 'easy' | 'middle' | 'hard'; type Part = Exclude<Hard, 'all'>;
export const HARD: { value: Hard; label: string }[] = [{ value: 'all', label: 'All' }, { value: 'easy', label: 'Easy' }, { value: 'middle', label: 'Middle' }, { value: 'hard', label: 'Hard' }], LEVEL: Record<Part, EffortLevel> = { easy: 2, middle: 3, hard: 5 };
const PARTS = ['easy', 'middle', 'hard'] as const, SAID: Record<Part, string> = { easy: 'easy', middle: 'in the middle', hard: 'hard' };
/** Minutes of each: by power, or by heart rate where that says more of the week. Zones 1 and 2 are easy, 3 is the middle, and all above are hard. */
export function partsOf(w: Week): Record<Part, number> | null {
  const power = sum(w.power ?? []), heart = sum(w.heart ?? []), z = power >= heart ? w.power : w.heart; if (!z || !(power || heart)) return null; return { easy: ((z[0] ?? 0) + (z[1] ?? 0)) / 60, middle: (z[2] ?? 0) / 60, hard: sum(z.slice(3)) / 60 };
}
/** What's said of the time in a week that isn't in any of its parts, where that's more than a clock's few minutes: it was measured the other way, or not at all. */
export const unsaidOf = (w: Week, rest: number): string | null => rest > Math.max(5, w.minutes * .1) ? sum(w.power ?? []) && sum(w.heart ?? []) ? 'measured another way, or not at all' : 'without power or heart rate' : null;
export function weekPoints(weeks: Week[], which: Hard, today: string): ReadPoint[] {
  return weeks.map((w, i) => {
    const p = partsOf(w), all = lengthName(w.minutes), known = p ? sum(PARTS.map((k) => p[k])) : 0, rest = w.minutes - known, unsaid = unsaidOf(w, rest), parts = p ? PARTS.filter((k) => Math.round(p[k]) > 0).map((k) => `${lengthName(p[k])} ${SAID[k]}`) : [], month = short(w.from), tick = weeks.length <= 6 ? `${Number(w.from.slice(8))} ${month}` : i > 0 && weeks[i - 1]!.from.slice(0, 7) !== w.from.slice(0, 7) ? month : undefined;
    const said = !w.count && !w.minutes ? 'Nothing recorded' : !p ? `${all}, without power or heart rate` : which === 'all' ? `${all}: ${listOf([...parts, ...(unsaid ? [`${lengthName(rest)} ${unsaid}`] : [])])}` : Math.round(p[which]) ? `${lengthName(p[which])} ${SAID[which]}, of ${all}` : `None of it ${SAID[which]}, of ${all}`;
    return { at: weekName(w.from, today), tick, value: which === 'all' ? w.minutes / 60 : (p?.[which] ?? 0) / 60, said, ...(which === 'all' ? {} : { level: LEVEL[which] }) };
  });
}
export interface Mixed extends Record<Part, number> { minutes: number }
/** Shares of the time that says how hard it was. */
export function mixOf(weeks: Week[]): Mixed | null { const all = weeks.flatMap((w) => { const p = partsOf(w); return p ? [p] : []; }), of = (k: Part) => sum(all.map((p) => p[k])), minutes = of('easy') + of('middle') + of('hard'); return minutes > 0 ? { easy: of('easy') / minutes, middle: of('middle') / minutes, hard: of('hard') / minutes, minutes } : null; }
export function mixSaid(m: Mixed): string {
  if (m.hard >= .3) return 'A lot of it’s hard. More easy hours around the hard ones would let you do them better.'; if (m.middle >= .2) return 'A lot of it’s in the middle, which tires you without making you much fitter. More of it easy, and a little of it harder, would do more.';
  if (m.easy >= .9 && m.hard < .05) return 'Nearly all of it’s easy. One harder session a week would bring your fitness on.'; return m.easy >= .75 && m.middle < .15 ? 'Mostly easy, with some that’s properly hard. That’s a mix that works.' : 'A fair mix. A little more of it easy would leave you fresher for the hard days.';
}
export function rowSaid(now: number, weeks: Week[]): string {
  let best = 0, run = 0, last = ''; for (const w of weeks) { run = w.count >= 2 ? last && daysFrom(last, w.from) === 7 ? run + 1 : 1 : 0; last = w.count >= 2 ? w.from : ''; best = Math.max(best, run); }
  return now < 1 ? 'Two or more in a week starts a run of weeks.' : now === 1 ? 'One week so far with two or more in it.' : `${cap(few(now))} weeks in a row with two or more in each.${best > now ? ` Your longest in the last year is ${few(best)}.` : ''}`;
}
/** Minutes in a usual week: null where none's over yet. This week isn't, so it says nothing of what's usual. */
export function usualWeek(weeks: Week[], today: string): number | null { const all = weeks.filter((w) => w.from < mondayOf(today)).map((w) => w.minutes).sort((a, b) => a - b); return all.length ? Math.round((all[all.length >> 1]! + all[all.length - 1 >> 1]!) / 2 / 5) * 5 : null; }
export function trainedSaid(weeks: Week[], today: string): string { const usual = usualWeek(weeks, today), all = weeks.filter((w) => w.from < mondayOf(today)).map((w) => w.minutes); if (usual === null) return '';
  return usual ? `${lengthName(usual)} in a usual week` : `You’ve trained in ${few(all.filter((m) => m > 0).length)} of the last ${few(all.length)} weeks`;
}
/** Those of a plan there's anything to say of yet. Today's isn't counted until it's been done. */
const kept = (all: Session[], today: string) => all.filter((s) => s.is.minutes > 0 && s.day <= today && s.state !== 'planned');
/** Each of them as it went, oldest first: d done, l shorter or easier, m not. */
export const planMarks = (all: Session[], today: string): string => kept(all, today).toSorted((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0).map((s) => s.state === 'done' ? 'd' : s.state === 'reduced' ? 'l' : 'm').join('');
export interface PlanDone { of: number; done: number; less: number; not: number }
/** What's come of what was planned. */
export function planDone(all: Session[], today: string): PlanDone | null { const had = kept(all, today), n = (...of: Session['state'][]) => had.filter((s) => of.includes(s.state)).length; return had.length ? { of: had.length, done: n('done'), less: n('reduced'), not: n('skipped', 'missed') } : null; }
export function planSaid({ of, done, less }: PlanDone): string {
  const did = done + less; if (of === 1) return did ? `You did the one session planned${less ? ', shorter or easier' : ''}.` : 'You didn’t do the one session planned.'; if (!did) return `You did none of the ${few(of)} sessions planned.`;
  return `You did ${did === of ? `all ${few(of)}` : `${few(did)} of the ${few(of)}`} sessions planned${less ? `, ${few(less)} of them shorter or easier` : ''}.`;
}

/* ---- the engine ---- */
/** What they could keep up for an hour, by what it's said in. */
export type Hour = 'ftp' | 'run' | 'swim';
export const hourName = (what: Hour, value: number) => what === 'ftp' ? `${whole(value)} W` : paceName(value, what);
/** Which of them it's about: their FTP, or a pace for someone who doesn't ride. */
export const whichHour = (all: NumberEntry[], today: string): Hour | null => (['ftp', 'run', 'swim'] as const).find((w) => inForce(all, w, today)) ?? null;
/** A pace is drawn as a speed, so that up is better there too. */
export const drawnAt = (what: Hour, n: number) => what === 'ftp' ? n : (what === 'run' ? 1000 : 100) / n;
const HOW: Record<NumberEntry['how'], string> = { you: 'set by you', seen: 'seen in your training', older: 'from before' };
/** A number as it's been, a week at a time (or more, over years), with today at the end. */
export function ftpPoints(all: NumberEntry[], what: Hour, today: string): ReadPoint[] {
  const its = all.filter((e) => e.what === what && e.day <= today).sort((a, b) => a.day < b.day ? -1 : 1), first = its[0]; if (!first) return []; const span = daysFrom(first.day, today), step = Math.max(7, Math.ceil(span / 60)), days = [...new Set([...Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => addDays(first.day, i * step)), today])], each = Math.max(1, Math.ceil(days.length / 5)); let was: NumberEntry | null = null;
  return days.map((day, i) => { const e = inForce(its, what, day)!, fresh = e !== was; was = e; const said = hourName(what, e.value); return { at: cap(dayShort(day, today)), value: drawnAt(what, e.value), said: fresh ? `${said}, ${HOW[e.how]}` : said, tick: i % each === 0 ? span > 700 ? `${short(day)} ${day.slice(2, 4)}` : span < 150 ? `${Number(day.slice(8))} ${short(day)}` : short(day) : undefined }; });
}
export function ftpSaid(all: NumberEntry[], what: Hour, today: string): string {
  const now = inForce(all, what, today); if (!now) return ''; const year = addDays(today, -365), old = inForce(all, what, year) ?? all.filter((e) => e.what === what && e.day <= today).reduce((a, b) => b.day < a.day ? b : a), when = old.day <= year ? 'in a year' : `since ${dateName(old.day, today)}`, per = what === 'run' ? longWay().metres / 1000 : 1, off = (e: NumberEntry) => Math.round((now.value - e.value) * per), by = off(old), quicker = by < 0 ? 'quicker' : 'slower';
  // (it may have been something else in between)
  if (!by) { const its = all.filter((e) => e.what === what && e.day <= today).sort((a, b) => a.day < b.day ? 1 : -1), n = its.findIndex((e) => off(e) !== 0), { day } = (n < 0 ? its : its.slice(0, n)).at(-1)!; return day <= year ? 'It’s been this for over a year.' : `It’s been this since ${dateName(day, today)}.`; }
  return what === 'ftp' ? `${by > 0 ? 'Up' : 'Down'} ${Math.abs(by)} W ${when}.` : what === 'swim' ? `${count(Math.abs(by), 'second')} ${quicker} for 100 m ${when}.` : `${count(Math.abs(by), 'second')} a ${longWay().one} ${quicker} ${when}.`;
}
type Beat = Got['efficiency'][number];
export const ENOUGH = 4;
/** Watts for each beat, as watts at one heart rate: something they can picture. */
export const beatPoints = (all: Beat[], beats: number, today: string): ReadPoint[] => all.map((p, i) => ({ at: cap(dayShort(p.day, today)), value: Math.round(p.value * beats * 10) / 10, said: `${Math.round(p.value * beats)} W at ${beats} beats a minute`, tick: i === 0 || i === all.length - 1 || all.length > 8 && i === all.length >> 1 ? `${Number(p.day.slice(8))} ${short(p.day)}` : undefined }));
/** What it is now, and how many more that is than at the start: the last few rides against the first few. Null with too little to say so. */
export function beatsBy(all: Beat[], beats: number): { now: number; by: number } | null { if (all.length < 2) return null; const k = Math.min(5, all.length >> 1), of = (part: Beat[]) => Math.round(mean(part.map((p) => p.value)) * beats), now = of(all.slice(-k)); return { now, by: now - of(all.slice(0, k)) }; }
export function beatSaid(all: Beat[], beats: number): string { const is = beatsBy(all, beats); if (!is) return ''; const { now, by } = is; return by ? `Now ${now} W at ${beats} beats a minute, ${Math.abs(by)} ${by > 0 ? 'more' : 'fewer'} than at the start.` : `${now} W at ${beats} beats a minute, all the way through.`; }
/** The heart rate it's told at: steady riding is at about five sixths of what the heart does at the hour. */
export const beatsFor = (threshold: number | undefined): number => Math.round((threshold ?? 168) * .83 / 5) * 5;
export function moreNeeded(had: number): string { const n = ENOUGH - had; return n <= 0 ? '' : had ? `${cap(few(n))} more steady ${n === 1 ? 'ride' : 'rides'} with power and a heart-rate strap, 20 minutes or longer.` : 'Four steady rides of 20 minutes or longer, with power and a heart-rate strap, and this shows how it’s changing.'; }
/** The longest ride there's a recording of with power, where it's long enough to say. */
export const longOne = (all: FitBrief[] | undefined): FitBrief | undefined => all?.find((a) => a.minutes >= 140 && a.how === 'power' && a.recorded);
/** What was left in them after two hours, on one long ride: its best 20 minutes from then on against their best when fresh. */
export function afterTwoHours(a: Pick<FitActivity, 'sums' | 'day' | 'title'> | null | undefined, best20: number, today: string): { say: string; more: string; share: number | null; when: string } | null {
  const s = a?.sums, late = s?.late20; if (!a || !late) return null; const share = best20 > 0 ? late / best20 : null, d = s.drift;
  return { share, when: `${a.title}, ${dayShort(a.day, today)}`, say: `${whole(late)} W for 20 minutes after two hours of riding${share ? `, ${Math.round(share * 100)}% of your best when fresh` : ''}.`, more: typeof d !== 'number' ? '' : d < .5 ? 'Your heart rate held steady against your power all the way through. You’re well trained for long days.' : `Your heart rate rose ${Math.round(d)}% against your power by the second half. ${d < 5 ? 'Under 5% means you’re well trained for long days.' : 'Longer easy rides bring that down.'}` };
}

/* ---- a goal ---- */
/** `seen`: what their training says of them now, which may be there before the number they've written down is. */
export function goalOf(g: Goal, today: string, seen: { ftp?: number; weight?: number } = {}): string {
  if (g.reached) return `You got there on ${dateName(g.reached, today)}.`; if (g.by && g.by < today) return 'That day has gone. Choose another, or let it go.'; if (!g.now) return g.say; const { ftp = 0, weight = 0 } = seen, has = g.kind === 'ftp' ? ftp : weight && Math.round(ftp / weight * 100) / 100;
  if (has >= g.value) return `${g.say} Your rides say ${whole(ftp)} W already: use that, and you’re there.`; if (!g.expect) return `${g.say} There’s no saying when just yet.`;
  return `At this rate, ${monthPart(g.expect, today)}${!g.by ? '' : g.expect <= g.by ? ': in good time' : ': later than you’d like'}.`;
}
