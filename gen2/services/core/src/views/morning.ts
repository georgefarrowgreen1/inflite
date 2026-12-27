// The morning summary: the day in two or three sentences, short enough for a notification.
import type { AnswerOf } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { nameOf, warningsAt, type Official } from '../weather/warnings.ts';
import { homeOf } from '../weather/places.ts';
import { makeDays, type Made } from './day.ts';
import { cap, clip, count, dayName, listOf, weekdayName, dateName } from './say.ts';
import { DAY, addDays, dayAt, timeAt, zoneOr } from './when.ts';

/** "Flood alerts", "wind advisories", "flood watches". */
const manyOf = (name: string) => `${name.replace(/y$/, 'ie').replace(/ch$/, 'che')}s`;
/** When a warning's for, to go after its name: " until 18:00", " from 03:00 to 15:00 tomorrow", or nothing, when it's in force until it's lifted. `later`: it may be read tomorrow, so every day is named. */
export function during(w: Pick<Official, 'onset' | 'expires'>, zone: string, now: number, later = false): string {
  const today = dayAt(zone, now), next = addDays(today, 1), dayOf = (t: number) => dayAt(zone, timeAt(zone, t) === '00:00' ? t - 1 : t), from = w.onset ? Date.parse(w.onset) : now, to = w.expires ? Date.parse(w.expires) : null, day = dayAt(zone, from);
  const clock = (t: number) => { const s = timeAt(zone, t); return s === '00:00' ? 'midnight' : s; }, on = (d: string) => later ? ` on ${dayName(d, addDays(today, -2))}` : d === today ? '' : d === next ? ' tomorrow' : ` on ${dayName(d, today)}`, at = (t: number) => `${clock(t)}${on(dayOf(t))}`;
  return from <= now ? to === null ? '' : ` until ${at(to)}` : to === null ? ` from ${at(from)}` : dayOf(to) === day ? ` from ${clock(from)} to ${clock(to)}${on(day)}` : ` from ${at(from)} until ${at(to)}`;
}
/** The official warnings for a day, the worst first and by whoever gave them out: "Met Office: amber wind warning until 18:00. Environment
 *  Agency: 2 flood alerts." One that begins in the night is said too, as the next morning's would come after it. */
export function warned(all: Official[], zone: string, now: number): string {
  const said = new Map<string, { by: string; name: string; when: string; n: number }>();
  for (const w of all) {
    const from = w.onset ? Date.parse(w.onset) : now, to = w.expires ? Date.parse(w.expires) : null; if (from >= now + DAY || (to !== null && to <= now)) continue; const when = during(w, zone, now);
    const name = nameOf(w).toLowerCase(), key = `${w.issuer}|${name}${when}`, had = said.get(key); if (had) had.n++; else said.set(key, { by: w.issuer, name, when, n: 1 });
  }
  const lines = [...said.values()], shown = lines.slice(0, 2), rest = lines.slice(2).reduce((n, l) => n + l.n, 0);
  return [...[...new Set(shown.map((l) => l.by))].map((by) => { const s = listOf(shown.filter((l) => l.by === by).map((l, i) => `${l.n > 1 ? count(l.n, l.name, manyOf(l.name)) : i ? `${/^[aeiou]/.test(l.name) ? 'an' : 'a'} ${l.name}` : l.name}${l.when}`)); return by ? `${by}: ${s}.` : `${cap(s)}.`; }), ...(rest ? [`${count(rest, 'more warning')}.`] : [])].join(' ');
}
/** The day's own words for it, or null when there's nothing worth waking anyone for. */
export function summary({ days, missing, look }: Made, official = ''): AnswerOf<'day.morning'> {
  const day = days[0]!, zone = day.zone, all = day.moments.filter((m) => !m.past), timed = all.filter((m) => m.slot === 'timed' && m.type !== 'message' && !m.actions.some((a) => a.kind === 'vote')), whole = all.filter((m) => m.slot === 'all-day' && m.type !== 'money'), bills = all.filter((m) => m.type === 'money'), jobs = all.filter((m) => m.slot === 'to-do' && m.type === 'task'), out: string[] = [];
  const born = whole.filter((m) => m.type === 'person'), rest = whole.filter((m) => m.type !== 'person');
  if (born.length) out.push(`It’s ${listOf(born.slice(0, 3).map((m) => m.title))}.`); if (rest.length) out.push(`${listOf(rest.slice(0, 2).map((m) => clip(m.title, 60)))}.`);
  if (timed.length) { const shown = timed.slice(0, timed.length > 4 ? 3 : 4).map((m) => `${clip(m.title, 60)} at ${timeAt(zone, Date.parse(m.at!))}`), more = timed.length - shown.length; out.push(`${listOf(more ? [...shown, `${more} more`] : shown)}.`); }
  if (bills.length) out.push(bills.length > 2 ? `${count(bills.length, 'bill')} to look at.` : bills.map((m) => `${clip(m.title, 60)}: ${(m.detail ?? 'Due').charAt(0).toLowerCase()}${(m.detail ?? 'due').slice(1)}.`).join(' '));
  if (jobs.length) out.push(jobs.length > 2 ? `${count(jobs.length, 'thing')} to do.` : `To do: ${listOf(jobs.map((m) => clip(m.title, 60)))}.`);
  // (nothing is only said to be on when everything could be read)
  if (!out.length && day.weather && !missing.some((m) => m.source !== 'weather')) out.push('Nothing planned.'); if (official) out.unshift(official); if (day.weather) out.push(day.weather.say);
  return out.length ? { title: `${weekdayName(day.date)} ${dateName(day.date, look.today)}`, body: clip(out.join(' '), 480) } : null;
}
export const morningViews: Pick<Handlers<'core', Env>, 'day.morning'> = {
  async 'day.morning'(c) {
    const now = +c.now, zone = zoneOr(c.actor.zone), today = dayAt(zone, now);
    // (when the warnings can't be read the morning goes without them, and never says there are none. It doesn't wait for a slow one: what it said last is told)
    const [made, official] = await Promise.all([makeDays(c.env, c.actor, today, addDays(today, 1), now), homeOf(c.env, c.actor, now).then(async (home) => home ? warned((await warningsAt(c.env, home, now, { soon: { ms: 2500, later: c.later } })).warnings, zone, now) : '').catch(() => '')]);
    return summary(made, official);
  },
};
