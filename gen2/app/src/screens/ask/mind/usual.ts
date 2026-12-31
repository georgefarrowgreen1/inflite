// What somebody usually does of a sport, from what they've done lately: how long their longest was, their biggest week, and what one of theirs comes to. A session that's far past it is cut down
// before it's shown, and it's said that it was: how much is too much is InFlite's own sum, and never whatever was asked for or thought of.
import type { FitBrief, Workout, WorkoutStep } from '@inflite/contract';
import { SPIKE } from '@inflite/fit';
import { addDays, daysFrom, lengthName } from '../../../parts/words.ts';
export interface Usual { /** how many, these six weeks */ n: number; /** in minutes */ longest: number; /** the most in any seven days, in minutes */ week: number; /** what one of theirs comes to, in the middle of them */ load: number }
const DAYS = 42;
export function usualOf(all: readonly FitBrief[], sport: string, today: string): Usual {
  const its = all.filter((a) => a.sport === sport && a.day >= addDays(today, -DAYS) && a.day <= today && a.minutes > 0), loads = its.map((a) => a.load).filter((l) => l > 0).sort((a, b) => a - b);
  return { n: its.length, longest: Math.max(0, ...its.map((a) => a.minutes)), week: Math.max(0, ...its.map((a) => its.filter((x) => x.day >= a.day && daysFrom(a.day, x.day) < 7).reduce((t, x) => t + x.minutes, 0))), load: loads.length ? loads[Math.floor(loads.length / 2)]! : 0 };
}
const plural = (sport: string): string => sport === 'ride' ? 'ride' : sport === 'swim' ? 'swim' : sport === 'row' ? 'row' : 'one';
/** The longest that one of these should be, in minutes, and why it's no longer. A run goes by its distance as well (nearer, in coach-session.ts), and a walk's as long as they like. */
export function longestFor(sport: string, u: Usual): { most: number; why: string } | null {
  if (sport === 'walk' || sport === 'strength' || sport === 'other') return null; if (!u.n) { const most = sport === 'ride' ? 90 : sport === 'run' ? 30 : 45; return { most, why: `none of ${sport === 'ride' ? 'your rides' : sport === 'run' ? 'your runs' : 'those'} from lately are here to go by` }; }
  const by = sport === 'run' ? u.longest * SPIKE : u.longest * 1.25, floor = sport === 'run' ? 20 : 60, most = Math.max(floor, Math.floor(Math.min(by, Math.max(u.week, u.longest)) / 5) * 5); return { most, why: `your longest ${sport === 'run' ? 'run' : plural(sport)} lately was ${lengthName(u.longest)}` };
}
/** What it comes to is far more than theirs do: that's a big day, however gently it's ridden. */
export const isBig = (is: { load: number; minutes: number }, u: Usual): boolean => is.load >= Math.max(110, (u.load || 45) * 2.2) || is.minutes >= Math.max(180, u.longest * 1.2);
/** Every part of it cut down alike until it's no longer than that. */
export function shorter(w: Workout, minutes: number, most: number): Workout {
  if (minutes <= most) return w; const k = most / minutes, cut = (s: WorkoutStep): WorkoutStep => ({ ...s, ...(s.secs ? { secs: Math.max(30, Math.floor(s.secs * k / 5) * 5) } : {}), ...(s.metres ? { metres: Math.max(50, Math.floor(s.metres * k / 10) * 10) } : {}) }); return { ...w, steps: w.steps.map((s) => 'repeat' in s ? { repeat: s.repeat, steps: s.steps.map(cut) } : cut(s)) };
}
export const cutSaid = (now: number, was: number, why: string): string => `It’s ${lengthName(now)}, not ${lengthName(was)}: ${why}.`;
