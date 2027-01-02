// The day a new plan's put in, as the app draws it (from 14): what's on already, and the new thing in it, to be moved by its middle or either end. The sheet's own fields say what it is, and each move is typed into them. Pure.
import type { Moment } from '../parts/kinds.ts';
import { dayAt, instantOn, isDay, timeAt } from '../parts/words.ts';
import type { Paper, Part } from './paper.ts';
import type { NearAdd } from './parts-near.ts';

type Sheet = Omit<Paper, 'at'>; type Input = Extract<Part, { k: 'input' }>;
const TIME = /^\d\d:\d\d$/, hours = (t: string) => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60, field = (s: Sheet, label: string) => s.parts.find((p): p is Input => p.k === 'input' && p.label === label);
/** What a sheet puts where in a day. Null: it isn't one that puts something at a time, or what's typed isn't a time yet. */
export function putsOf(s: Sheet): { day: string; from: number; to: number; title: string; press: NearAdd['press']; after: string } | null {
  if (!/^(New|Change) event$/.test(s.title)) return null; const day = field(s, 'Day'), from = field(s, 'Starts'), to = field(s, 'Ends'), title = s.parts.find((p): p is Input => p.k === 'input'); if (!day || !from || !to || !title || !isDay(day.value) || !TIME.test(from.value)) return null;
  const a = hours(from.value), b = TIME.test(to.value) ? hours(to.value) : a + 1; return { day: day.value, from: a, to: b > a ? b : b + 24, title: title.value.trim(), press: { from: from.id, to: to.id }, after: title.id };
}
/** What's on that day at a time, in hours from its midnight. `own`: the one that's being changed, which is what's moved. */
export function thereOf(moments: readonly Pick<Moment, 'id' | 'slot' | 'at' | 'until' | 'item' | 'title' | 'sealed'>[], day: string, zone: string, own?: string | null): NearAdd['there'] {
  const starts = Date.parse(instantOn(zone, day, '00:00')); return moments.flatMap((m) => {
    if (m.slot !== 'timed' || !m.at || own && m.item === own) return []; const at = Date.parse(m.at), until = m.until ? Date.parse(m.until) : at + 30 * 60e3, clock = (ms: number) => dayAt(zone, ms) === day ? hours(timeAt(zone, ms)) : ms < starts ? 0 : 24, from = clock(at), to = Math.max(from + .25, clock(until)); if (from >= 24 || until <= starts) return [];
    return [{ id: m.id, title: m.sealed ? 'Sealed' : m.title || 'Something', time: `${timeAt(zone, at)}${m.until ? ` to ${timeAt(zone, until)}` : ''}`, from, to: Math.min(24, to) }];
  });
}
/** The sheet with its day in it, under what it's called. `there` undefined: what's on isn't known yet. Null: it can't be, so nothing's said of it. */
export function withDay(s: Sheet, label: string, there: NearAdd['there'] | null | undefined): Sheet {
  const puts = putsOf(s); if (!puts) return s; const { day: _, after, title, ...rest } = puts, clear = !!there && !there.some((t) => t.from < puts.to && t.to > puts.from), at = s.parts.findIndex((p) => p.id === after) + 1;
  const part: Part = { id: 'add:day', k: 'nearAdd', day: label, title: title || 'New', there: (there ?? []).slice(0, 40), ...rest, ...(clear ? { free: 'Nothing else is on then.' } : {}), ...(there === undefined ? { wait: true as const } : {}) }; return { ...s, parts: [...s.parts.slice(0, at), part, ...s.parts.slice(at)] };
}
