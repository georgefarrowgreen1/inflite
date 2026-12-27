// What kind of thing something is, from an item, a row of a list or a line of a day: its name, its glyph, where it opens
// and where it came from. Pure.
import type { AnswerOf, Item } from '@inflite/contract';
import type { GlyphName } from '@inflite/ui';
import { DAY, LOCALE, dayAt, dayShort, daysName, distance, height, lengthName, money, sizeName, timeAt, whenName, birthdayName, count, cap } from './words.ts';

export type Moment = AnswerOf<'day.get'>['days'][number]['moments'][number];
export type Action = Moment['actions'][number];
export type Entry = AnswerOf<'journal.list'>['entries'][number];
export type Space = AnswerOf<'spaces.list'>['spaces'][number];
/** An item, a Brief or a Moment: whatever a screen has to hand. */
export type Thing = { id: string; type: Item['type']; kind?: string; title?: string; detail?: string; end?: string; item?: string; data?: unknown };
export type Kind = 'person' | 'business' | 'event' | 'task' | 'place' | 'note' | 'list' | 'file' | 'folder' | 'route' | 'document' | 'mail' | 'chat' | 'pigeon' | 'activity' | 'bill' | 'subscription' | 'payment' | 'holding' | 'watch' | 'isa' | 'money' | 'trip';

const DOCS = new Set(['note', 'list', 'file', 'folder', 'route']), CASH: Record<string, Kind> = { bill: 'bill', subscription: 'subscription', payment: 'payment', income: 'payment', holding: 'holding', watch: 'watch', isa: 'isa', account: 'money' };
/** `document` when a row doesn't say which sort it is, as an answer kept from before they all did. It opens at /item/…, which
 *  sends it on to its own screen (useOwnScreen in ./item.tsx). */
export function kindOf(x: Thing): Kind {
  const own = x.kind ?? (x.data as { kind?: string } | undefined)?.kind; if (x.type === 'document') return (DOCS.has(own ?? '') ? own : 'document') as Kind;
  if (x.type === 'person') return own === 'business' ? 'business' : 'person'; if (x.type === 'money') return CASH[own ?? ''] ?? 'money'; if (x.type === 'message') return (own ?? 'mail') as Kind; return x.type;
}
const NAMES: Record<Kind, string> = { person: 'Person', business: 'Business', event: 'Event', task: 'To-do', place: 'Place', note: 'Note', list: 'List', file: 'File', folder: 'Folder', route: 'Route', document: 'Document', mail: 'Mail', chat: 'Chat', pigeon: 'Pigeon', activity: 'Activity', bill: 'Bill', subscription: 'Subscription', payment: 'Payment', holding: 'Investment', watch: 'Following', isa: 'ISA payment', money: 'Money', trip: 'Trip' };
export const kindName = (x: Thing) => NAMES[kindOf(x)];
const GLYPHS: Record<Kind, GlyphName> = { person: 'people', business: 'people', event: 'day', task: 'check', place: 'pin', note: 'note', list: 'list', file: 'file', folder: 'folder', route: 'route', document: 'file', mail: 'mail', chat: 'chat', pigeon: 'bird', activity: 'fitness', bill: 'money', subscription: 'repeat', payment: 'money', holding: 'money', watch: 'money', isa: 'money', money: 'money', trip: 'trip' };
/** A picture says so: by its type where that's known, and by its name in a list, which hasn't got it. */
const pictured = (x: Thing) => { const mime = (x.data as { mime?: string } | undefined)?.mime; return mime ? mime.startsWith('image/') : /\.(jpe?g|png|gif|webp|avif|heic|heif|svg)$/i.test(x.title ?? ''); };
export const glyphOf = (x: Thing): GlyphName => { const kind = kindOf(x); return kind === 'file' && pictured(x) ? 'image' : GLYPHS[kind]; };
/** The address it opens at. A line of a day for one time of a repeat says which: /item/itm_1?on=2026-12-26 */
export function hrefOf(x: Thing): string {
  const id = encodeURIComponent(x.item ?? x.id), kind = kindOf(x), on = x.item ? /@(\d{4}-\d\d-\d\d)$/.exec(x.id)?.[1] : undefined, thread = (x.data as { thread?: string } | undefined)?.thread;
  if (x.id.startsWith('pln_')) return `/ask/plan/${encodeURIComponent(x.id)}`;
  switch (kind) {
    case 'person': case 'business': return `/people/${id}`; case 'note': return `/note/${id}`; case 'list': return `/list/${id}`; case 'file': return `/file/${id}`; case 'folder': return `/library/folder/${id}`; case 'trip': return `/trip/${id}`;
    case 'mail': return thread ? `/people/mail/${encodeURIComponent(thread)}` : `/item/${id}`;
    case 'holding': case 'watch': return `/money/held/${id}`; case 'route': return `/fitness/routes/${id}`;
    default: return `/item/${id}${on && kind === 'event' ? `?on=${on}` : ''}`;
  }
}

/* ---- where it came from ---- */
/** By connector: one there can be several of has a `~` and which it is after its name. */
const SOURCES: Record<string, string> = { mail: 'From Mail', statement: 'Bank statement', 'gen1-calendar': 'Calendar', 'gen1-reminders': 'Reminders', 'gen1-fitness': 'Fitness', 'gen1-notes': 'Notes', 'gen1-people': 'People', 'gen1-markets': 'Money', 'gen1-day': 'InFlite', 'calendar-link': 'Calendar', icloud: 'iCloud', 'apple-health': 'Apple Health' };
/** The chip on it: "Home calendar", "Fitness", "From Mail". Nothing for what someone made here for themselves. */
export function sourceOf(x: Pick<Item, 'type' | 'source' | 'space'> & { because?: Item['because']; data?: unknown }, spaces: Pick<Space, 'id' | 'name'>[] = []): string | undefined {
  if (x.because?.by === 'ask') return 'Ask'; const space = x.space === 'me' ? '' : spaces.find((s) => s.id === x.space)?.name; if (space) return x.type === 'event' ? `${space} calendar` : space;
  if (x.source !== 'inflite') { const from = x.source.split('~')[0]!; return SOURCES[from] ?? cap(from.replace(/^gen1-/, '').replaceAll('-', ' ')); }
  return x.type === 'activity' ? 'Fitness' : x.type === 'money' && (x.data as { from?: string } | undefined)?.from ? 'From Mail' : undefined;
}

/* ---- the one thing worth saying under its name ---- */
const firstLine = (s: string | undefined) => (s ?? '').split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? '';
export function expiryName(day: string, today: string): string { const name = dayShort(day, today); return `${day < today ? 'Expired' : 'Expires'} ${/^\d/.test(name) ? 'on ' : ''}${name}`; }
const dotted = (...all: (string | false | undefined)[]) => all.filter(Boolean).join(', ');
/** What a route was planned for, as core says it (services/core/src/words.ts). */
const RIDDEN: Partial<Record<string, string>> = { quiet: 'mostly quiet lanes', gravel: 'gravel' };
/** For an Item, which a screen has whole. (A Brief comes with its own `detail`.) */
export function detailOf(i: Item, zone: string, now: number): string {
  const today = dayAt(zone, now);
  switch (i.type) {
    case 'person': return i.data.emails[0] ?? i.data.phones[0] ?? (i.data.birthday ? `Birthday ${birthdayName(i.data.birthday)}` : i.data.kind === 'business' ? 'Business' : '');
    case 'event': return i.data.poll && !i.data.poll.settled ? `${count(i.data.poll.options.length, 'time')} to vote on` : dotted(whenName(i, zone, today), i.data.location);
    case 'task': { const d = i.data; if (d.done) return `Done ${dayShort(dayAt(zone, d.done), today)}`; if (!d.due) return firstLine(d.notes); const timed = d.due.length > 10, day = timed ? dayAt(zone, d.due) : d.due; return `${day < today ? 'Was due' : 'Due'} ${dayShort(day, today)}${timed ? ` at ${timeAt(zone, d.due)}` : ''}`; }
    case 'place': return i.data.address ?? (i.data.home ? 'Home' : '');
    case 'document': {
      const d = i.data; if (i.sealed) return 'Only your devices can open this'; if (d.expires) return expiryName(d.expires, today); if (d.kind === 'route') return dotted(d.distance !== undefined && distance(d.distance), d.climb !== undefined && `${height(d.climb)} climbing`, d.by && RIDDEN[d.by]);
      if (d.checks?.length) { const done = d.checks.filter((c) => c.done).length; return done === d.checks.length ? 'All done' : `${done} of ${d.checks.length} done`; } return d.kind === 'file' && d.size !== undefined ? sizeName(d.size) : '';
    }
    case 'message': return i.data.lands ? `${Date.parse(i.data.lands) <= now ? 'Landed' : 'Lands'} ${dayShort(dayAt(zone, i.data.lands), today)} at ${timeAt(zone, i.data.lands)}` : i.data.preview ?? '';
    case 'activity': { const d = i.data; return dotted(i.starts && (now - Date.parse(i.starts) > DAY ? cap(dayShort(dayAt(zone, i.starts), today)) : whenName({ starts: i.starts }, zone, today)), d.minutes ? lengthName(d.minutes) : undefined, d.distance ? distance(d.distance) : undefined); }
    // (what one was worth when it was last written down isn't what it's worth)
    case 'money': { const d = i.data; if (d.kind === 'watch') return 'Following'; if (d.kind === 'holding' && d.symbol) return d.units === undefined ? '' : `${d.units.toLocaleString(LOCALE, { maximumFractionDigits: 8 })} ${d.units === 1 ? 'share' : 'shares'}`; return dotted(!!d.amount && money(d.amount, d.currency), d.paid ? `${d.amount > 0 ? 'came' : 'paid'} ${dayShort(dayAt(zone, d.paid), today)}` : d.due && `${d.due < today ? 'was due' : d.amount > 0 ? 'comes' : 'due'} ${dayShort(d.due, today)}`); }
    case 'trip': { const from = i.allDay ?? (i.starts && dayAt(zone, i.starts)) ?? (i.data.parts?.[0] && dayAt(zone, i.data.parts[0].starts)); return from ? daysName(from, i.allDayUntil ?? (i.ends ? dayAt(zone, i.ends) : from), today) : i.data.place ?? ''; }
  }
}
