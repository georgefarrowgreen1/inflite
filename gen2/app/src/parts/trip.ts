// A trip's days, bookings and costs: what's on each, and what's typed about one booking turned into what's kept. Pure.
import type { Item, ItemData } from '@inflite/contract';
import type { View } from './days.ts';
import type { Around } from './draft.ts';
import type { Moment } from './kinds.ts';
import { DAY, addDays, dayAt, dayName, daysFrom, instantOn, isDay, money, timeAt } from './words.ts';

export type Trip = Extract<Item, { type: 'trip' }>; export type Part = ItemData['trip']['parts'][number];
/** What's booked for it. (One that was made on this device, and hasn't been read again since, may not have the list at all.) */
export const partsIn = (t: Trip): Part[] => (t.data.parts as Part[] | undefined) ?? [];
export const PARTS: { value: Part['kind']; label: string }[] = [{ value: 'flight', label: 'Flight' }, { value: 'train', label: 'Train' }, { value: 'ferry', label: 'Ferry' }, { value: 'coach', label: 'Coach' }, { value: 'car', label: 'Car' }, { value: 'stay', label: 'Somewhere to stay' }, { value: 'activity', label: 'Something to do' }, { value: 'other', label: 'Something else' }];
export const GOES = new Set<Part['kind']>(['flight', 'train', 'ferry', 'coach', 'car']);
/** Its days, first to last, by its own dates or by what's booked. At most two months: longer than that, only the start of it. */
export function tripDays(t: Trip, zone: string): string[] {
  const own = [t.allDay, t.allDayUntil, t.starts && dayAt(zone, t.starts), t.ends && dayAt(zone, Date.parse(t.ends) - 1)].filter((x): x is string => !!x), booked = partsIn(t).flatMap((p) => [p.starts, ...(p.ends ? [p.ends] : [])]).map((x) => dayAt(zone, x)), all = [...own, ...booked].sort(); if (!all.length) return [];
  return Array.from({ length: Math.min(62, daysFrom(all[0]!, all.at(-1)!) + 1) }, (_, i) => addDays(all[0]!, i));
}
export interface Stop { id: string; time: string; at?: string; title: string; detail?: string; /** a booking of this trip's, to open and change */ part?: Part; /** something else in the day */ moment?: Moment; order: number }
const dots = (...s: (string | false | undefined)[]) => s.filter(Boolean).join('. ');
/** What's booked that touches a day. Where they stay is said when they arrive and when they leave. */
function booked(p: Part, day: string, zone: string): Stop[] {
  const from = dayAt(zone, p.starts), to = p.ends ? dayAt(zone, p.ends) : from, way = p.from && p.to ? `${p.from} to ${p.to}` : p.from ?? p.to, ref = p.reference && `Reference ${p.reference}`, out: Stop[] = [];
  if (from === day) out.push({ id: p.id, time: timeAt(zone, p.starts), at: p.starts, title: p.title, detail: dots(way, p.ends && (p.kind === 'stay' ? `Until ${dayName(to, day)}` : GOES.has(p.kind) ? `Arrives ${timeAt(zone, p.ends)}${to > from ? ' the next day' : ''}` : `Until ${timeAt(zone, p.ends)}`), ref) || undefined, part: p, order: Date.parse(p.starts) });
  if (p.kind === 'stay' && p.ends && to === day && to !== from) out.push({ id: `${p.id}-out`, time: timeAt(zone, p.ends), at: p.ends, title: `Leave ${p.title}`, detail: ref || undefined, part: p, order: Date.parse(p.ends) });
  return out;
}
/** One day of it: what's booked, and what else is planned then. To-dos and bills stay in Day unless they go with the trip. */
export function stopsOn(t: Trip, day: string, view: View | undefined, goes: Set<string>, zone: string): Stop[] {
  const parts = partsIn(t).flatMap((p) => booked(p, day, zone)), rest = (view?.moments ?? []).filter((m) => m.item !== t.id && (goes.has(m.item ?? '') || (m.slot !== 'to-do' && (m.type === 'event' || m.type === 'activity' || m.type === 'trip'))));
  return [...parts, ...rest.map((m): Stop => ({ id: m.id, time: '', title: m.title, moment: m, order: m.slot === 'timed' && m.at ? Date.parse(m.at) : m.slot === 'all-day' ? 0 : Number.MAX_SAFE_INTEGER }))].sort((a, b) => a.order - b.order);
}

/* ---- one booking, as it's typed ---- */
export interface PartDraft { kind: Part['kind']; title: string; day: string; from: string; endDay: string; to: string; leaves: string; arrives: string; reference: string; ticket: string; notes: string }
export const blankPart = (day: string): PartDraft => ({ kind: 'flight', title: '', day, from: '', endDay: '', to: '', leaves: '', arrives: '', reference: '', ticket: '', notes: '' });
export const draftPart = (p: Part, zone: string): PartDraft => ({ kind: p.kind, title: p.title, day: dayAt(zone, p.starts), from: timeAt(zone, p.starts), endDay: p.ends ? dayAt(zone, p.ends) : '', to: p.ends ? timeAt(zone, p.ends) : '', leaves: p.from ?? '', arrives: p.to ?? '', reference: p.reference ?? '', ticket: p.ticket ?? '', notes: p.notes ?? '' });
/** What a stay is called, and where a journey goes, when no one has said. */
export const partName = (d: PartDraft) => d.title.trim() || (GOES.has(d.kind) && d.arrives.trim() ? `${PARTS.find((p) => p.value === d.kind)!.label} to ${d.arrives.trim()}` : '');
export type PartWrong = Partial<Record<'title' | 'day' | 'from' | 'to', string>>;
/** The day it ends when only a time was given: the next one, if that time has gone by then. */
const ended = (d: PartDraft) => d.endDay || (d.kind === 'stay' ? '' : d.to && d.to < d.from ? addDays(d.day, 1) : d.day);
export function checkPart(d: PartDraft): PartWrong {
  const w: PartWrong = {}; if (!partName(d)) w.title = GOES.has(d.kind) ? 'Say where it goes, or give it a name.' : 'Give it a name.'; if (!isDay(d.day)) w.day = 'Choose a day.'; if (!d.from) w.from = d.kind === 'stay' ? 'When can you arrive?' : 'When does it start?';
  if (!w.day && !w.from && (d.to || d.endDay)) { const e = ended(d); if (d.kind === 'stay' && !d.endDay) w.to = 'Which day do you leave?'; else if (!isDay(e)) w.to = 'Choose a day.'; else if (`${e} ${d.to || '23:59'}` < `${d.day} ${d.from}`) w.to = 'That’s before it starts.'; } return w;
}
export function partOf(d: PartDraft, id: string, zone: string): Part {
  const said = (k: string, v: string) => v.trim() ? { [k]: v.trim() } : {}, e = d.to || d.endDay ? ended(d) : '';
  return { id, kind: d.kind, title: partName(d).slice(0, 200), starts: instantOn(zone, d.day, d.from), ...(e ? { ends: instantOn(zone, e, d.to || (d.kind === 'stay' ? '11:00' : '23:59')) } : {}), ...said('from', d.leaves), ...said('to', d.arrives), ...said('reference', d.reference), ...said('ticket', d.ticket), ...said('notes', d.notes) };
}
/** The bookings with one put in, changed or taken out, in the order they happen. */
export const withPart = (all: Part[], id: string, p: Part | null): Part[] => [...all.filter((x) => x.id !== id), ...(p ? [p] : [])].sort((a, b) => Date.parse(a.starts) - Date.parse(b.starts));

/** What it's come to, a total for each currency: "£412.50 and €80". */
export function costOf(all: Item[]): string { const by = new Map<string, number>(); for (const i of all) if (i.type === 'money' && ['bill', 'payment', 'subscription'].includes(i.data.kind)) by.set(i.data.currency, (by.get(i.data.currency) ?? 0) + Math.abs(i.data.amount)); return [...by].map(([c, n]) => money(n, c)).join(' and '); }
/** Whether a forecast reaches any of it yet. */
export const inForecast = (days: string[], a: Around) => { const today = dayAt(a.zone, a.now); return days.some((d) => d >= today && (Date.parse(d) - Date.parse(today)) / DAY < 14); };
