// How a job is said: when it's for, the line that's given to the assistant, and what came of it. Pure.
import type { AnswerOf } from '@inflite/contract';
import type { Way } from './getting-in.ts';
import { runOut } from './reach-said.ts';
import { DAY, addDays, count, dateName, dayAt, dayName, listOf, timeAt, weekdayName } from './words.ts';

export type Job = AnswerOf<'jobs.list'>['jobs'][number]; export type Run = Job['runs'][number]; type When = Pick<Job, 'days' | 'at'>; type Clock = { now: number; zone: string };
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** The three there are to start from. The words are theirs from the moment they add one, and can be changed before that. */
export const STARTS = [
  { id: 'week', name: 'Plan my week', detail: 'Rides, your list and room for the rest', glyph: 'clock', say: 'Plan two rides, what’s on my list, and room for family. Leave one day clear.', days: [7], at: '18:00' },
  { id: 'list', name: 'Keep my list tidy', detail: 'Finds what’s old, done or there twice', glyph: 'check', say: 'Look through my list for what’s old, already done or there twice, and suggest what to tidy. Leave the rest as it is.', days: [6], at: '09:00' },
  { id: 'trip', name: 'Get ready for a trip', detail: 'What to book, pack and move', glyph: 'trip', say: 'If I have a trip in the next two weeks, suggest what to book, what to pack, and what to move so nothing clashes. If there isn’t one, leave nothing.', days: [1], at: '09:00' },
] as const;

const named = (days: number[]) => [...days].sort((a, b) => a - b).map((d) => DAYS[d - 1]!), key = (days: number[]) => [...days].sort((a, b) => a - b).join('');
/** "Every Sunday", "Every weekday" */
export const everySaid = (days: number[]): string => key(days) === '1234567' ? 'Every day' : key(days) === '12345' ? 'Every weekday' : `Every ${listOf(named(days))}`;
/** For a list: "Sundays, 18:00" */
export const whenSaid = ({ days, at }: When): string => `${key(days) === '1234567' ? 'Every day' : key(days) === '12345' ? 'Weekdays' : listOf(named(days).map((d) => `${d}s`))}, ${at}`;
/** Whose clock it goes by, when that isn't the one they're on: "Lisbon time". */
export const clockSaid = (zone: string, here: string): string | null => zone === here ? null : `${zone.split('/').at(-1)!.replaceAll('_', ' ')} time`;
/** The one line for the assistant, which keeps the clock itself. */
export const lineFor = (j: Pick<Job, 'name' | 'days' | 'at' | 'zone'>, here: string): string => { const clock = clockSaid(j.zone, here); return `${everySaid(j.days)} at ${j.at}${clock ? ` ${clock}` : ''}, use InFlite to do my job “${j.name}”.`; };
/** What an app's called. One InFlite can't check only says that's its name. */
export const calledSaid = (app: { name: string; known: boolean }): string => app.known ? app.name : `“${app.name}”`;

/** "It didn’t run on Sunday at 18:00." */
export function missedSaid(j: Pick<Job, 'missed' | 'zone'>, now: number): string | null {
  if (!j.missed) return null; const day = dayAt(j.zone, j.missed), today = dayAt(j.zone, now), far = Date.parse(today) - Date.parse(day) >= 7 * DAY; return `It didn’t run on ${far ? dateName(day, today) : weekdayName(day)} at ${timeAt(j.zone, j.missed)}.`;
}
/** "Sunday 27, 18:02" */
export const ranSaid = (r: Run, zone: string): string => { const day = dayAt(zone, r.started); return `${weekdayName(day)} ${Number(day.slice(8))}, ${timeAt(zone, r.started)}`; };
/** "Left 4 things. You kept 3" */
export const cameSaid = (r: Run): string => !r.ended ? 'Doing it now' : r.put ? `Left ${count(r.put, 'thing')}. You kept ${r.kept || 'none'}` : 'Nothing to say';
/** How it stands, after when it's for, in the list. */
export function standsSaid(j: Job, { now, zone }: Clock): string {
  if (j.state === 'stopped') return j.app ? 'Stopped' : 'No assistant is doing it yet'; const r = j.runs[0]; if (j.missed) return missedSaid(j, now)!.slice(0, -1); if (!r) return 'Not run yet'; if (!r.ended) return 'Doing it now';
  if (r.put) return `Left you ${count(r.put, 'thing')}`; const day = dayAt(zone, r.started), today = dayAt(zone, now); return `Nothing to say ${day === today ? 'today' : day === addDays(today, -1) ? 'yesterday' : 'last time'}`;
}
/** "Plan my week, by Claude. Today, 18:02" */
export const byLine = (j: { name?: string; app?: string }, r: Pick<Run, 'started'> | undefined, { now, zone }: Clock): string => [`${j.name ?? 'A job'}${j.app ? `, by ${j.app}` : ''}`, r && `${dayName(dayAt(zone, r.started), dayAt(zone, now))}, ${timeAt(zone, r.started)}`].filter(Boolean).join('. ');

/** Whether an assistant can be given one: it's connected now, and may put something forward. */
export const mayHave = (w: Way, now: number): boolean => w.kind === 'app' && !!w.reach?.scopes.includes('plans:write') && !runOut(w.reach, now) && !(w as Way & { paused?: unknown }).paused;
/** What one of a run's lines says, in two parts: what it does and to what, and then all the rest. Nothing of it is left out. */
export function halves(say: string): { title: string; detail?: string } { const m = /^([^“]{0,60}“[^”]{1,160}”)(?:[,.:]?\s+)(\S[\s\S]*)$/.exec(say); return m ? { title: m[1]!, detail: m[2]!.charAt(0).toUpperCase() + m[2]!.slice(1) } : { title: say }; }
/** The lines that aren't to be kept: those unticked, and any that wasn't there when the page was first shown, as nobody has said they want that one. */
export const leftOff = (lines: { id: string }[], shown: string[] | null, off: string[]): string[] => shown ? [...new Set([...off, ...lines.filter((l) => !shown.includes(l.id)).map((l) => l.id)])] : off;
/** What's kept once this one's ticked or not. A part that follows another about the same thing goes when that goes, and brings it back when it's wanted, so that what's kept is as it's written. */
export function kept(steps: { id: string; about?: string }[], off: string[], id: string, on: boolean): string[] {
  const at = steps.findIndex((s) => s.id === id), its = steps[at]?.about, tied = steps.filter((s, i) => s.id === id || !!its && s.about === its && (on ? i < at : i > at)).map((s) => s.id); return on ? off.filter((x) => !tied.includes(x)) : [...new Set([...off, ...tied])];
}
