// Whether what a plan's step would put on a day still can be: a plan may wait a week for its yes.
import type { Handlers } from '@inflite/server';
import type { Env } from './env.ts';
import { MIN, addDays, startOf, zoneOr } from './views/when.ts';

export type Step = Awaited<ReturnType<Handlers<'core', Env>['plans.make']>>['plan']['steps'][number];
type When = { starts?: string | null; ends?: string | null; allDay?: string | null; allDayUntil?: string | null };
/** When what a step puts on a day is over. Null: it's on no day, or one that's gone by doesn't matter, as what repeats comes round again and what's owed is still owed. */
function overAt(s: Step, zone: string): number | null {
  const end = (d: string) => d.length > 10 ? Date.parse(d) : startOf(zone, addDays(d, 1)), of = (w: When, minutes = 0) => w.ends ? end(w.ends) : w.starts ? end(w.starts) + minutes * MIN : w.allDay ? end(w.allDayUntil ?? w.allDay) : null;
  if (s.do === 'training') return s.training?.what === 'session' ? s.training.starts ? end(s.training.starts) + Number(s.args?.minutes ?? 0) * MIN : end(s.training.day) : s.training?.what === 'race' ? end(s.training.day) : null;
  if (s.do === 'move-session') return end(String(s.args?.starts)); if (s.do === 'settle') return typeof s.args?.starts === 'string' ? end(s.args.starts) : null; const on = s.do === 'create' ? s.item : s.do === 'change' ? s.patch : undefined, data = (on?.data ?? {}) as { due?: string | null; repeat?: unknown; minutes?: number }; if (!on || data.repeat || (s.do === 'create' && s.item!.type === 'money')) return null;
  // (a vote is over with the last of its times)
  const votes = s.do === 'create' && s.item!.type === 'event' && !s.item!.starts && !s.item!.allDay ? s.item!.data.poll?.options : undefined; if (votes?.length) return Math.max(...votes.map((o) => end(o.ends ?? o.starts)));
  // (a bill that's paid is moved on to its next day along with what's owed for it: only a new day by itself is somewhere it's been put)
  return of(on as When, data.minutes) ?? (data.due && (s.do === 'create' || Object.keys(data).length === 1) ? end(data.due) : null);
}
/** Its day has gone while it waited. What was down for a day gone by from the start is as it was asked for. */
export function gone(s: Step, since: number, now: number, zone: string): boolean { const at = overAt(s, zoneOr(zone)); return at !== null && at <= now && at > since; }
