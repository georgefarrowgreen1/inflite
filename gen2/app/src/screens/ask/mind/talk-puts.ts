// Where what's put forward would put things, and what of that they named: "can the ride be at nine" and a ride that would now be at nine. What a page is called and what a question asked for are both told by the things
// themselves, and never by how it was asked. Pure.
import type { Item } from '@inflite/contract';
import { MIN, dayAt, timeAt, weekdayName } from '../../../parts/words.ts';
import { minutesOf, type Step } from '../records.ts';
import { readWhen, type Clock } from '../when.ts';
import { clocked } from './talk-sort.ts';
import type { Change } from './types.ts';

export interface Put { day?: string; at?: number; minutes?: number; title: string }
type Has = { starts?: string | null; ends?: string | null; allDay?: string | null; data?: { due?: string; minutes?: number } };
/** What each step is about, whichever step it is: one put another way may have another name of its own. */
export const about = (s: Step): string => s.target ?? s.item?.id ?? s.id;
/** Where everything it's about would be, and for how long, once all of its steps are done: one may say when and the next for how long. */
export function putBy(x: Change, c: Clock): Map<string, Put> {
  const out = new Map<string, Put & { starts?: string }>(); for (const s of real(x)) {
    if (s.do === 'remove' || s.do === 'restore' || s.do === 'draft') continue; const id = about(s), was = (x.from ?? []).find((i) => i.id === s.target), old = out.get(id), i = (s.item ?? s.patch ?? {}) as Has, a = s.args as { starts?: string } | undefined, t = s.training as { day?: string; starts?: string } | undefined, own = i.starts ?? (typeof a?.starts === 'string' ? a.starts : t?.starts), due = i.data?.due, starts = own ?? (i.allDay || due ? undefined : old?.starts ?? was?.starts ?? undefined);
    const day = starts ? dayAt(c.zone, starts) : i.allDay ?? t?.day ?? (due ? due.length > 10 ? dayAt(c.zone, due) : due : old?.day ?? was?.allDay ?? undefined), at = starts ?? (due && due.length > 10 ? due : undefined), minutes = i.ends && starts ? (Date.parse(i.ends) - Date.parse(starts)) / MIN : i.data?.minutes ?? old?.minutes ?? (was ? longOf(was) : undefined);
    out.set(id, { title: s.item?.title ?? was?.title ?? old?.title ?? '', ...(starts ? { starts } : {}), ...(day ? { day } : {}), ...(at ? { at: minutesOf(timeAt(c.zone, at)) } : {}), ...(minutes ? { minutes } : {}) });
  } return out;
}
/** Where something is now. */
export const isAt = (i: Item, c: Clock): Put => ({ title: i.title, ...(i.starts ? { day: dayAt(c.zone, i.starts), at: minutesOf(timeAt(c.zone, i.starts)) } : i.allDay ? { day: i.allDay } : {}), ...(longOf(i) ? { minutes: longOf(i)! } : {}) });
const longOf = (i: Pick<Item, 'starts' | 'ends' | 'data'>): number | undefined => i.starts && i.ends ? (Date.parse(i.ends) - Date.parse(i.starts)) / MIN : (i.data as { minutes?: number }).minutes;
/** Taken out of the days they were in, one time of something repeated is a second step that's only there for the first. */
export const real = (x: Change): Step[] => { const series = new Set(x.steps.flatMap((s) => (s.item?.data as { series?: string } | undefined)?.series ?? [])); return x.steps.filter((s) => !(s.do === 'change' && s.target && series.has(s.target))); };
/** What's somewhere else, or as long as it wasn't: `x` is how it was, and `y` how it'd be. */
export function movedIn(was: Change, now: Change, c: Clock): { x?: Put; y: Put; day: boolean; at: boolean; long: boolean }[] {
  const before = putBy(was, c); return [...putBy(now, c)].map(([id, y]) => { const i = (now.from ?? []).find((z) => z.id === id), x = before.get(id) ?? (i && isAt(i, c)); return { ...(x ? { x } : {}), y, day: y.day !== x?.day, at: y.at !== x?.at, long: y.minutes !== x?.minutes }; }).filter((d) => d.day || d.at || d.long);
}

/* ---- what they named ---- */
const HOURS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'], HOURED = new RegExp(`(?<![£$€\\d.:])\\b(?:(\\d{1,2})(?:[:.](\\d\\d))?|(${HOURS.join('|')}|midday|noon|midnight))(?![\\d:])(?! ?(?:min|hour|h\\b|km|k\\b|mile|people|of (?:us|them)|%|percent|pound|quid|day|week|month|year|night|time))`, 'gi');
/** Every hour some words name, on the clock's face: nine's nine whichever half of the day it's in. */
const hoursIn = (s: string): Set<number> => new Set([...clocked(s).matchAll(HOURED)].map((m) => { const w = m[3]?.toLowerCase(); return (w ? Math.max(0, HOURS.indexOf(w)) * 60 : Number(m[1]) * 60 + Number(m[2] ?? 0)) % 720; }));
const SOONER = /\b(?:earlier|sooner|forward)\b/i, LATER = /\blater\b/i, LESS = /\b(?:shorter|quicker|less)\b/i, MORE = /\b(?:longer|more)\b/i;
/** Whether some words name where one of them would be now, or how long, or say which way it's gone: "nine", "Sunday", "just an hour", "earlier". `only`: just by its own hour, day or length, as a title would. */
export function namesIt(said: string, moved: ReturnType<typeof movedIn>, c: Clock, only = false): boolean {
  const w = readWhen(clocked(said), c, { asks: true }), hours = hoursIn(said), low = said.toLowerCase(), on = (day: string) => w.day === day && !w.assumed || low.includes(weekdayName(day).toLowerCase()); return moved.some(({ x, y, day, at, long }) => {
    if (day && y.day && on(y.day) || at && y.at !== undefined && hours.has(y.at % 720) || long && y.minutes !== undefined && w.minutes === y.minutes) return true; if (only || !x) return false;
    const goes = x.day && y.day && x.day !== y.day ? y.day > x.day ? 1 : -1 : x.at !== undefined && y.at !== undefined ? Math.sign(y.at - x.at) : 0, grows = x.minutes && y.minutes ? Math.sign(y.minutes - x.minutes) : 0; return goes < 0 && SOONER.test(said) || goes > 0 && LATER.test(said) || grows < 0 && LESS.test(said) || grows > 0 && MORE.test(said);
  });
}
