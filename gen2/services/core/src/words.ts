// What an item says: the words search finds it by, its line in a list, and how a change to it is told.
import type { Actor, Brief, Item, ItemData, ItemType } from '@inflite/contract';
import { clip, count, firstLine, distanceOf, heightOf, lengthOf, money } from './views/say.ts';
import { dayAt, timeAt, zoneOr } from './views/when.ts';
import { textOf } from './html.ts';

const D = <T extends ItemType>(d: unknown) => d as ItemData[T];
/** The words of anything that isn't sealed. */
export function wordsOf(type: ItemType, data: unknown): string {
  const all: (string | undefined)[] = [];
  if (type === 'person') { const d = D<'person'>(data); all.push(...d.emails, ...d.phones, d.address, d.notes); }
  else if (type === 'event') { const d = D<'event'>(data); all.push(d.location, d.notes && textOf(d.notes)); }
  else if (type === 'task') all.push(D<'task'>(data).notes);
  else if (type === 'place') all.push(D<'place'>(data).address);
  else if (type === 'document') { const d = D<'document'>(data); if (d.sealed) return ''; all.push(d.body && textOf(d.body), ...(d.checks ?? []).map((c) => c.text)); }
  else if (type === 'message') { const d = D<'message'>(data); all.push(d.from, d.preview); }
  else if (type === 'activity') { const d = D<'activity'>(data); all.push(d.sport, d.effort, d.notes); }
  else if (type === 'money') { const d = D<'money'>(data); all.push(d.payee, d.symbol, d.category, d.account); }
  else { const d = D<'trip'>(data); all.push(d.place, d.notes, ...d.parts.flatMap((p) => [p.title, p.from, p.to, p.reference, p.notes])); }
  return all.filter(Boolean).join('\n').slice(0, 100000);
}
const SPORT = { ride: 'Ride', run: 'Run', swim: 'Swim', walk: 'Walk', row: 'Row', strength: 'Strength', other: 'Activity' } as const;
export const sizeOf = (n: number) => n < 1000 ? count(n, 'byte') : n < 1e6 ? `${Math.round(n / 1e3)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB` : `${(n / 1e9).toFixed(1)} GB`;
const dots = (...s: (string | false | undefined | null)[]) => s.filter(Boolean).join(' · ');
type Units = Actor['units'];
const PLANNED: Partial<Record<string, string>> = { quiet: 'mostly quiet lanes', gravel: 'gravel' };
/** "62 km, 890 m climbing, mostly quiet lanes", in the units of whoever it's for. */
export const wayOf = (d: Pick<ItemData['document'], 'distance' | 'climb' | 'by'>, units?: Units) => [d.distance === undefined ? '' : distanceOf(d.distance, units), d.climb === undefined ? '' : `${heightOf(d.climb, units)} climbing`, d.by && PLANNED[d.by]].filter(Boolean).join(', ');
/** Which sort of thing it is, of a type that has several. */
export const sortOf = (i: Item): { kind?: string } => 'kind' in i.data && i.data.kind ? { kind: i.data.kind } : {};
function detailOf(i: Item, units?: Units): string {
  switch (i.type) {
    case 'person': return i.data.emails[0] ?? i.data.phones[0] ?? (i.data.kind === 'business' ? 'Business' : '');
    case 'event': return i.data.location ?? firstLine(i.data.notes && textOf(i.data.notes));
    case 'task': return firstLine(i.data.notes);
    case 'place': return i.data.address ?? '';
    case 'document': { const d = i.data; if (i.sealed) return 'Only your devices can open this'; if (d.checks?.length) return `${d.checks.filter((c) => c.done).length} of ${d.checks.length} done`; if (d.kind === 'file') return d.size === undefined ? '' : sizeOf(d.size); if (d.kind === 'route') return wayOf(d, units); return firstLine(d.body && textOf(d.body)); }
    case 'message': return i.data.preview ?? i.data.from ?? '';
    case 'activity': return dots(i.data.effort ?? SPORT[i.data.sport], i.data.distance !== undefined && distanceOf(i.data.distance, units), i.data.minutes !== undefined && lengthOf(i.data.minutes));
    case 'money': return dots(i.data.payee !== i.title && i.data.payee, i.data.paid ? i.data.amount > 0 ? 'Came' : 'Paid' : i.data.account);
    case 'trip': return i.data.place ?? '';
  }
}
const short = (day: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(Date.parse(`${day}T00:00:00Z`)).replace(',', '');
/** "Thu 24 Dec, 09:30" on this zone's clocks, or "Thu 24 Dec" for a whole day. */
export function whenOf(i: Pick<Item, 'starts' | 'allDay'>, zone: string): string { const z = zoneOr(zone); return i.starts ? `${short(dayAt(z, Date.parse(i.starts)))}, ${timeAt(z, Date.parse(i.starts))}` : i.allDay ? short(i.allDay) : ''; }
const dueOf = (due: string | undefined, zone: string) => !due ? '' : due.length === 10 ? short(due) : whenOf({ starts: due }, zone);
/** An item as a row of a list, on the clocks and in the units of whoever it's for. */
export function brief(i: Item, zone = 'Europe/London', units?: Units): Brief {
  const end = i.type === 'task' ? i.data.done ? 'Done' : dueOf(i.data.due, zone) : i.type === 'money' ? money(i.data.amount, i.data.currency) : whenOf(i, zone), detail = clip(detailOf(i, units), 200);
  return { id: i.id, type: i.type, title: i.title, ...sortOf(i), ...(detail ? { detail } : {}), ...(end ? { end } : {}), space: i.space, ...(i.sealed ? { sealed: true } : {}), ...(i.space === 'me' ? {} : { shared: true }), source: i.source, updated: i.updated };
}
export const quoted = (i: Item) => i.sealed ? 'a sealed note' : `“${clip(i.title || (i.type === 'document' ? 'Untitled' : i.type), 80)}”`;
/** How a change is told, in the past tense and without saying who. */
export function sayMade(i: Item) { return `Added ${quoted(i)}`; }
export function sayRemoved(i: Item) { return `Removed ${quoted(i)}`; }
export function sayChanged(was: Item, now: Item, zone: string, spaces: { from: string; to: string } | null): string {
  if (now.sealed && !was.sealed) return 'Sealed a note';
  if (spaces) return `Moved ${quoted(now)} from ${spaces.from} to ${spaces.to}`;
  if (was.type === 'task' && now.type === 'task') { if (!was.data.done && now.data.done) return `Finished ${quoted(now)}`; if (was.data.done && !now.data.done) return `Put ${quoted(now)} back to do`; if (was.data.due !== now.data.due && now.data.due) return `Moved ${quoted(now)} to ${dueOf(now.data.due, zone)}`; }
  if (was.type === 'money' && now.type === 'money' && !was.data.paid && now.data.paid) return `Marked ${quoted(now)} paid`;
  if (!now.sealed && was.title !== now.title) return `Renamed ${quoted(was)} to ${quoted(now)}`;
  if ((was.starts !== now.starts || was.allDay !== now.allDay) && (now.starts || now.allDay)) return `Moved ${quoted(now)} to ${whenOf(now, zone)}`;
  return `Changed ${quoted(now)}`;
}
