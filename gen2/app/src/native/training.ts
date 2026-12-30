// The training week as the iPhone app's widget shows it: how long each day is, what's done, and what's next, with its shape. The app
// keeps it for the widget, whose own pass can't read training, so it's only what's drawn there, in words that are ready. Pure.
import type { AnswerOf } from '@inflite/contract';
import { drawnOf } from '../parts/fit/workout.ts';
import { addDays, dayAt, distance, lengthName } from '../parts/words.ts';
import { ofLine, startOf } from '../screens/fitness/starts.ts';
import { linesOf, minutesOf, mondayOf, type FullDay, type Line } from '../screens/fitness/week.ts';

export interface TrainingGiven {
  /** from a Monday: this week, and the next once this one has nothing left */
  days: { date: string; planned: number; done: number; minutes: number }[];
  /** `detail`: "68 km, 3 hours", with how long it takes last. `start` and `page`: where it's begun, and read about. `shape`: from 0 to 1, from beginning to end */
  next: { id: string; date: string; title: string; detail: string; sport: string; start: string; page: string; shape: number[] }[];
}
type Week = Pick<AnswerOf<'fitness.week'>, 'from' | 'days'>;
/** How hard it is all the way through, at 40 places evenly apart. None for one that's the same throughout: a flat line says nothing. */
export function shapeOf(it: Line['it']): number[] {
  const steps = it ? drawnOf(it.workout) : [], all = steps.reduce((n, s) => n + s.minutes, 0); if (steps.length < 2 || !all) return [];
  const most = Math.max(...steps.flatMap((s) => [s.from, s.to])); if (!(most > 0)) return [];
  const at = (t: number) => { let left = t; for (const s of steps) { if (left <= s.minutes) return s.from + (s.to - s.from) * left / s.minutes; left -= s.minutes; } return steps.at(-1)!.to; };
  const out = Array.from({ length: 40 }, (_, i) => Math.round(Math.min(1, Math.max(0, at(all * i / 39) / most)) * 100) / 100); return new Set(out).size > 1 ? out : [];
}
const dayOf = ({ date, lines }: FullDay): TrainingGiven['days'][number] => {
  // (what was skipped isn't still to come, so it isn't counted as left)
  const on = lines.filter((l) => l.state !== 'skipped'), whole = (n: number, most: number) => Math.min(most, Math.max(0, Math.round(n)));
  return { date, planned: whole(on.length, 20), done: whole(on.filter((l) => l.state === 'done').length, 20), minutes: whole(on.reduce((n, l) => n + minutesOf(l), 0), 2000) };
};
const nextOf = (date: string, l: Line): TrainingGiven['next'][number] => {
  const far = l.item.data.distance, long = minutesOf(l); return {
    id: l.id, date, title: (l.item.title || l.it?.workout.name || 'Training').slice(0, 100), detail: [far && distance(far), long && lengthName(long)].filter(Boolean).join(', ').slice(0, 100),
    sport: l.item.data.sport, start: startOf(ofLine(l), false).href, page: `/fitness/session/${encodeURIComponent(l.id)}`, shape: shapeOf(l.it) };
};
export function trainingOf(weeks: Week[], zone: string, today: string): TrainingGiven {
  const days = weeks.flatMap((w) => linesOf(w, zone, today));
  return { days: days.map(dayOf), next: days.filter((d) => d.date >= today).flatMap((d) => d.lines.filter((l) => l.state === 'ahead').map((l) => nextOf(d.date, l))).slice(0, 7) };
}
/** Asks for this week, and for the next one only when there's nothing left in it. */
export async function weeksOf(get: (from: string) => Promise<Week>, zone: string, now: number): Promise<TrainingGiven> {
  const today = dayAt(zone, now), from = mondayOf(today), first = await get(from), of = trainingOf([first], zone, today); if (of.next.length) return of;
  return trainingOf([first, await get(addDays(from, 7))], zone, today);
}
