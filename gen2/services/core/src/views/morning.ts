// The morning summary: the day in two or three sentences, short enough for a notification.
import type { AnswerOf } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { makeDays, type Made } from './day.ts';
import { clip, count, listOf, weekdayName, dateName } from './say.ts';
import { addDays, dayAt, timeAt, zoneOr } from './when.ts';

/** The day's own words for it, or null when there's nothing worth waking anyone for. */
export function summary({ days, missing, look }: Made): AnswerOf<'day.morning'> {
  const day = days[0]!, zone = day.zone, all = day.moments.filter((m) => !m.past), timed = all.filter((m) => m.slot === 'timed' && m.type !== 'message' && !m.actions.some((a) => a.kind === 'vote')), whole = all.filter((m) => m.slot === 'all-day' && m.type !== 'money'), bills = all.filter((m) => m.type === 'money'), jobs = all.filter((m) => m.slot === 'to-do' && m.type === 'task'), out: string[] = [];
  const born = whole.filter((m) => m.type === 'person'), rest = whole.filter((m) => m.type !== 'person');
  if (born.length) out.push(`It’s ${listOf(born.slice(0, 3).map((m) => m.title))}.`); if (rest.length) out.push(`${listOf(rest.slice(0, 2).map((m) => clip(m.title, 60)))}.`);
  if (timed.length) { const shown = timed.slice(0, timed.length > 4 ? 3 : 4).map((m) => `${clip(m.title, 60)} at ${timeAt(zone, Date.parse(m.at!))}`), more = timed.length - shown.length; out.push(`${listOf(more ? [...shown, `${more} more`] : shown)}.`); }
  if (bills.length) out.push(bills.length > 2 ? `${count(bills.length, 'bill')} to look at.` : bills.map((m) => `${clip(m.title, 60)}: ${(m.detail ?? 'Due').charAt(0).toLowerCase()}${(m.detail ?? 'due').slice(1)}.`).join(' '));
  if (jobs.length) out.push(jobs.length > 2 ? `${count(jobs.length, 'thing')} to do.` : `To do: ${listOf(jobs.map((m) => clip(m.title, 60)))}.`);
  // (nothing is only said to be on when everything could be read)
  if (!out.length && !missing.some((m) => m.source !== 'weather')) { if (!day.weather) return null; out.push('Nothing planned.'); } if (day.weather) out.push(day.weather.say);
  return out.length ? { title: `${weekdayName(day.date)} ${dateName(day.date, look.today)}`, body: clip(out.join(' '), 480) } : null;
}
export const morningViews: Pick<Handlers<'core', Env>, 'day.morning'> = {
  async 'day.morning'(c) { const today = dayAt(zoneOr(c.actor.zone), +c.now); return summary(await makeDays(c.env, c.actor, today, addDays(today, 1), +c.now)); },
};
