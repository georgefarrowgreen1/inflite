// Everything worth knowing about one item, as its own page says it: the line under its name, its facts one by one, what
// can be done to it, and where it came from and who can see it. Pure.
import type { AnswerOf, Brief, Item } from '@inflite/contract';
import { minutesSaid } from '@inflite/ui/more/written.ts';
import { withName } from './apart.ts';
import { onlyThis, type Around } from './draft.ts';
import { detailOf, expiryName, hrefOf, sourceOf, type Action, type Moment, type Space } from './kinds.ts';
import { whoSees } from './rights.ts';
import { splitName } from '../screens/money/before.ts';
import { DAY, METRIC, MIN, beforeName, cap, dateName, dayAt, dayShort, degrees, distance, height, dayName, lengthName, listOf, money, monthName, repeatName, sizeName, speed, timeAt, units, weekdayName, whenName } from './words.ts';

export interface Way { label: string; href: string; /** outside InFlite */ out?: boolean }
/** One line of what's known: a few words, someone's own words, people by their ids, or ways to somewhere. */
export interface Fact { name: string; text?: string; words?: string; people?: string[]; accounts?: string[]; ways?: Way[] }
type Of<T extends Item['type']> = Extract<Item, { type: T }>;
type Weather = NonNullable<AnswerOf<'items.get'>['weather']>;

/* ---- words from elsewhere ---- */
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ', '#39': '’' };
/** A tag, and only that: what else is between angle brackets is something someone wrote. */
const TAG = /<\/?(?:html|head|body|meta|a|b|strong|i|em|u|s|small|big|sub|sup|span|font|center|code|img|li|br|hr|p|div|h[1-6]|ul|ol|blockquote|pre|table|tbody|thead|tr|td|th|o:p)(?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))*\s*\/?>/gi;
/** Notes on an event often come from another calendar as HTML. They're shown as what they say, never as a page. */
export function plainOf(s: string | undefined): string {
  if (!s) return ''; if (!/<[a-z!/][^>]*>|&(?:[a-z]+|#\d+);/i.test(s)) return s.trim();
  return s.replace(/<(script|style|template|noscript|svg|iframe|title)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)|<!--[\s\S]*?(?:-->|$)/gi, '').replace(/<a\s([^>]*)>((?:(?!<a\s)[\s\S])*?)<\/a>/gi, (all, how: string, said: string) => { const to = /\bhref\s*=\s*["']?(https?:\/\/[^\s"'<>]+)/i.exec(how)?.[1]; return !to ? all : said.includes('://') || !said.replace(/<[^>]*>/g, '').trim() ? ` ${to} ` : `${said} (${to})`; })
    .replace(TAG, (t) => /^<\/?(p|div|h[1-6]|ul|ol|blockquote|pre|table|tr)\b/i.test(t) ? '\n\n' : /^<(br|li|hr)\b/i.test(t) ? '\n' : '').replace(/&(#\d{1,7}|[a-z]+);/gi, (all, e: string) => NAMED[e.toLowerCase()] ?? all).replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** An address on the web, or nothing if it's anything else. */
export const webOf = (s: string | undefined) => { const w = /^https?:\/\/[^\s/]\S*$/i.exec(s?.trim() ?? '')?.[0]; return w && URL.canParse(w) ? w : undefined; };
/** Where a place is on a map: its own spot when it's known, or a search for what it's called. */
export const mapOf = (p: { lat: number; lon: number } | string) => typeof p === 'string' ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(p.replace(/[\uD800-\uDFFF]/gu, '\uFFFD'))}` : `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=16/${p.lat}/${p.lon}`;
/** Where something is, as a way there. A meeting's address opens the meeting. */
export function placeWay(said: string): Way { const web = webOf(said); return web ? { label: new URL(web).hostname.replace(/^www\./, ''), href: web, out: true } : { label: said, href: mapOf(said), out: true }; }

/* ---- files ---- */
const SHOWN: [RegExp, 'picture' | 'pages' | 'sound' | 'film'][] = [[/^image\/(png|jpeg|gif|webp|avif|heic|bmp)$/, 'picture'], [/^(application\/pdf|text\/plain)$/, 'pages'], [/^audio\/(mpeg|mp4|aac|ogg|wav|x-wav|webm|flac)$/, 'sound'], [/^video\/(mp4|webm|ogg|quicktime)$/, 'film']];
/** How a file can be shown where it is; null for one that can only be kept. (An SVG can carry a script, so it's never opened here.) */
export const showsAs = (mime: string | undefined) => SHOWN.find(([is]) => is.test((mime ?? '').split(';')[0]!.trim().toLowerCase()))?.[1] ?? null;
export function sortOf(mime: string | undefined, name: string): string {
  const m = (mime ?? '').toLowerCase(), end = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toUpperCase();
  return m.startsWith('application/pdf') ? 'PDF' : m.startsWith('image/') ? 'Picture' : m.startsWith('audio/') ? 'Recording' : m.startsWith('video/') ? 'Film' : m.startsWith('text/plain') ? 'Text' : end ? `${end} file` : 'File';
}

/* ---- the line under its name ---- */
const ended = (s: string) => /[.!?…]$/.test(s) ? s : `${s}.`, sentences = (...all: (string | false | undefined)[]) => { const s = all.filter((x): x is string => !!x); return s.length > 1 ? s.map(ended).join(' ') : s[0] ?? ''; };
const OUT = new Set(['ride', 'run', 'walk']);
/** "Box Hill loop, 62 km. Back by 12:10." `on`: which day of a repeat. `told`: what the day says about it, the weather above all. `drawn`: its day and figures are drawn under it. */
export function leadOf(item: Item, a: Around, o: { on?: string; linked?: Brief[]; told?: string; drawn?: boolean } = {}): string {
  const today = dayAt(a.zone, a.now), i = item.type === 'event' && item.data.repeat && o.on ? onlyThis(item, o.on, a).item : item;
  switch (i.type) {
    case 'event': return i.data.poll && !i.data.poll.settled ? detailOf(i, a.zone, a.now) : o.drawn && leafOf(item, a, o.on) ? '' : whenName(i, a.zone, today);
    case 'activity': {
      const d = i.data, drawn = !!o.drawn && !!leafOf(i, a), route = o.linked?.find((x) => x.id === d.route)?.title, far = [route, d.distance && !o.drawn ? distance(d.distance) : ''].filter(Boolean).join(', '), ends = endOf(i);
      return sentences(far, !drawn && d.planned && !d.done && ends && Date.parse(ends) > a.now && `${OUT.has(d.sport) ? 'Back' : 'Done'} by ${timeAt(a.zone, ends)}`, o.told); // (when it is and how long are facts of their own, under it)
    }
    case 'document': return i.data.kind === 'file' ? sentences([sortOf(i.data.mime, i.title), i.data.size !== undefined ? sizeName(i.data.size) : ''].filter(Boolean).join(', '), i.data.expires && expiryName(i.data.expires, today)) : detailOf(i, a.zone, a.now);
    case 'message': return i.data.lands ? detailOf(i, a.zone, a.now) : i.data.from ?? '';
    case 'place': return i.data.home ? 'Home' : ''; default: return cap(detailOf(i, a.zone, a.now));
  }
}

/* ---- what's drawn of it ---- */
const endOf = (i: Of<'activity'>) => i.ends ?? (i.starts && i.data.minutes ? new Date(Date.parse(i.starts) + i.data.minutes * MIN).toISOString() : undefined);
/** Its day as a leaf of the calendar (`label` is all of it, in words), and its hours to go beside that. */
export interface Leaf { weekday: string; date: string; month: string; label: string; /** "Tomorrow", when it's as near as that */ near?: string; hours?: string }
/** Null for what's sealed, what isn't on a calendar or has no day, and a vote that hasn't settled which. `on`: which day of a repeat. */
export function leafOf(item: Item, a: Around, on?: string): Leaf | null {
  if (item.sealed || item.type !== 'event' && item.type !== 'activity' || item.type === 'event' && item.data.poll && !item.data.poll.settled) return null; const i = item.type === 'event' && item.data.repeat && on ? onlyThis(item, on, a).item : item, day = i.allDay ?? (i.starts ? dayAt(a.zone, i.starts) : null); if (!day) return null;
  const today = dayAt(a.zone, a.now), named = dayName(day, today), whole = `${weekdayName(day)} ${dateName(day, today)}`, to = i.type === 'activity' && !i.allDay ? { ...i, ends: endOf(i) } : i, when = whenName(to, a.zone, today);
  const hours = !i.allDay ? when.slice(named.length + 2) : when !== named ? when : item.type === 'event' ? 'All day' : item.data.planned && !item.data.done ? 'Any time' : undefined; return { weekday: weekdayName(day).slice(0, 3), date: String(Number(day.slice(8))), month: monthName(day).slice(0, 3), label: whole, near: named === whole ? undefined : named, hours };
}
/** How far, how high, how long and how hard. `way`: the route it's to go, for what a plan doesn't say itself. */
export function figuresOf(item: Item, way?: { distance?: number; climb?: number }): { value: string; unit?: string; name: string }[] {
  if (item.type !== 'activity' || item.sealed) return []; const d = item.data, plan = d.planned && !d.done, far = d.distance ?? (plan ? way?.distance : undefined), up = d.climb ?? (plan ? way?.climb : undefined), split = (s: string, name: string) => { const at = s.lastIndexOf(' '); return { value: s.slice(0, at), unit: s.slice(at + 1), name }; };
  return [...far ? [split(distance(far), 'Distance')] : [], ...up ? [split(height(up), 'Climbing')] : [], ...d.minutes ? [{ value: minutesSaid(Math.round(d.minutes)), name: 'Time' }] : [], ...d.load ? [{ value: String(Math.round(d.load)), name: 'Load' }] : [], ...d.power ? [{ value: String(Math.round(d.power)), unit: 'W', name: 'Average power' }] : [], ...d.heart ? [{ value: String(Math.round(d.heart)), unit: 'bpm', name: 'Heart rate' }] : []];
}
/** Which pictures there could be of it: a session's shape, the route it goes, where it went, or the place it's at. `mine`: it's theirs to change, so it may be in their training. */
export function picturesOf(item: Item, mine: boolean): { session?: true; route?: string; went?: true; place?: string } {
  if (item.sealed) return {}; if (item.type === 'event') { const at = item.data.location?.trim(); return at && !webOf(at) ? { place: at } : {}; } if (item.type !== 'activity') return {};
  const d = item.data, plan = d.planned && !d.done; return { ...mine && plan && d.sport !== 'strength' ? { session: true } : {}, ...d.route ? { route: d.route } : !plan && !d.indoor ? { went: true } : {} };
}
/** The place they've kept that's meant by what's written: by its name, its address or both, and only when there's just the one; or one it's linked to. Nothing's ever looked up. */
export function placeIn(all: Item[], said: string, linked: string[]): Of<'place'> | undefined {
  const plain = (s: string | undefined) => (s ?? '').toLowerCase().replace(/[\s,]+/g, ' ').trim(), at = plain(said), places = all.filter((i): i is Of<'place'> => i.type === 'place' && !i.sealed), one = places.filter((p) => [p.title, p.data.address, `${p.title} ${p.data.address ?? ''}`].some((x) => !!at && plain(x) === at));
  if (one.length) return one.length === 1 ? one[0] : undefined; const by = places.filter((p) => linked.includes(p.id)); return by.length === 1 ? by[0] : undefined;
}

/* ---- its facts ---- */
const SPORT = { ride: 'Ride', run: 'Run', swim: 'Swim', walk: 'Walk', row: 'Row', strength: 'Strength', other: 'Activity' } as const;
const text = (name: string, t: string | false | undefined): Fact[] => t ? [{ name, text: t }] : [], words = (s: string | undefined): Fact[] => { const w = plainOf(s); return w ? [{ name: 'Notes', words: w }] : []; };
const cityOf = (zone: string) => zone.split('/').at(-1)!.replaceAll('_', ' ');
/** "18:30 there", for something on another clock. */
function elsewhere(i: Of<'event'>, a: Around): Fact[] { const z = i.data.zone; if (!z || !i.starts || z === a.zone || /^(UTC|Etc\/|GMT)/.test(z) || timeAt(z, i.starts) === timeAt(a.zone, i.starts)) return []; return text('Time there', `${timeAt(z, i.starts)} in ${cityOf(z)}`); }
/** `drawn`: without what leafOf and figuresOf draw. */
export function factsOf(item: Item, a: Around, o: { on?: string; linked?: Brief[]; drawn?: boolean } = {}): Fact[] {
  const today = dayAt(a.zone, a.now), named = (id: string | undefined): Way[] => { const b = id && o.linked?.find((x) => x.id === id); return b ? [{ label: b.title || 'Untitled', href: hrefOf(b) }] : []; }, way = (name: string, ways: Way[]): Fact[] => ways.length ? [{ name, ways }] : [];
  switch (item.type) {
    case 'event': {
      const i = item.data.repeat && o.on ? onlyThis(item, o.on, a).item : item, d = item.data, first = item.allDay ?? (item.starts ? dayAt(a.zone, item.starts) : today);
      return [...text('Leave at', i.data.leave && timeAt(a.zone, i.data.leave)), ...(d.location ? [{ name: 'Where', ways: [placeWay(d.location)] }] : []), ...elsewhere(i, a), ...(d.people?.length ? [{ name: 'With', people: d.people }] : []), ...text('Repeats', d.repeat && repeatName(d.repeat, first, today)), ...text('Reminder', d.alerts?.length ? listOf(d.alerts.map((m, n) => n ? beforeName(m).toLowerCase() : beforeName(m))) : undefined), ...words(d.notes)];
    }
    case 'task': { const d = item.data; return [...text('Repeats', d.repeat && repeatName(d.repeat, d.due ? d.due.length > 10 ? dayAt(a.zone, d.due) : d.due : today, today)), ...text('Reminder', d.alert && whenName({ starts: d.alert }, a.zone, today)), ...way('On the list', named(d.list)), ...way('From', named(d.from)), ...words(d.notes)]; }
    case 'person': { const d = item.data; return [...text('Email', d.emails.join(', ')), ...text('Phone', d.phones.join(', ')), ...text('Address', d.address), ...words(d.notes)]; }
    case 'place': return [{ name: item.data.address ? 'Address' : 'On the map', ways: [{ label: item.data.address ?? 'Open the map', href: mapOf(item.data), out: true }] }];
    case 'document': return [];
    case 'message': return [...text('From', item.data.lands ? item.data.from : undefined), ...text('Distance', item.data.miles !== undefined && distance(item.data.miles * 1609.344, units.value === METRIC ? { ...METRIC, distance: 'mi' } : units.value)), ...(item.data.preview ? [{ name: 'It says', words: item.data.preview }] : [])];
    case 'activity': {
      const d = item.data, sort = d.effort ? /ride|run|swim|walk|activity|session/i.test(d.effort) ? d.effort : `${cap(d.effort)} ${SPORT[d.sport].toLowerCase()}` : SPORT[d.sport], hard = [d.load ? `training load ${Math.round(d.load)}` : '', d.power ? `${Math.round(d.power)} watts` : '', d.heart ? `${Math.round(d.heart)} beats a minute` : ''].filter(Boolean).join(', ');
      if (o.drawn) return [...text(d.planned && !d.done ? 'The plan' : 'What you did', !item.title.toLowerCase().includes(sort.toLowerCase()) && cap(sort)), ...words(d.notes)];
      return [...text('When', whenName(item, a.zone, today)), ...text(d.planned && !d.done ? 'The plan' : 'What you did', [sort.toLowerCase() !== item.title.trim().toLowerCase() && sort, d.minutes ? lengthName(d.minutes) : '', d.climb ? `${height(d.climb)} climbing` : ''].filter(Boolean).join(', ')), ...text('How hard', cap(hard)), ...words(d.notes)];
    }
    case 'money': {
      const d = item.data, each = d.split?.length ? Math.round(Math.abs(d.amount) / d.split.length) : 0, how = splitName(d);
      return [...text(d.amount > 0 ? 'Comes from' : 'To', d.payee && d.payee !== item.title ? d.payee : undefined), ...text('Repeats', d.repeat && repeatName(d.repeat, d.due ?? today, today)), ...(each ? [{ name: 'Shared by', accounts: d.split!, text: how === 'Split evenly' ? `${money(each, d.currency)} each` : how.replace(/^./, (x) => x.toLowerCase()) }] : []), ...text('Account', d.account), ...text('Category', d.category), ...text('Units', d.units !== undefined && `${d.units.toLocaleString('en-GB')}${d.symbol ? ` of ${d.symbol}` : ''}`), ...way('From', named(d.from))];
    }
    case 'trip': return [...text('Place', item.data.place), ...words(item.data.notes)];
  }
}
/** "11° and light rain, wind 14 km/h" */
export const weatherSaid = (w: Weather) => `${degrees(w.temp)} and ${w.label.toLowerCase()}, wind ${speed(w.wind)}${!w.rain && w.chance && w.chance >= 30 ? `, ${Math.round(w.chance)}% chance of rain` : ''}`;

/* ---- what can be done ---- */
/** The day it's to be found on, for asking core what can be done about it: it knows about offers, repeats and the weather. */
export function dayOf(i: Item, a: Around, on?: string): string | null {
  const today = dayAt(a.zone, a.now), late = (d: string) => d < today ? today : d; if (on) return on;
  if (i.type === 'task') return i.data.done ? dayAt(a.zone, i.data.done) : i.data.due ? late(i.data.due.length > 10 ? dayAt(a.zone, i.data.due) : i.data.due) : today;
  if (i.type === 'money') return i.data.due && !i.data.paid ? late(i.data.due) : null; if (i.type === 'event' || i.type === 'activity') return i.starts ? dayAt(a.zone, i.starts) : i.allDay ?? null; return null;
}
/** What's still owed on a shared bill once it isn't paid after all: all but what its last payment put down, which is on one day and with whoever paid it. */
export function owedStill(d: Of<'money'>['data']): NonNullable<typeof d.owed> {
  const all = d.owed ?? [], last = all.at(-1), side = d.amount > 0 ? 'who' : 'to', other = side === 'to' ? 'who' : 'to', seen = new Set<string>();
  // (the day where they were, which can be one either side of the day it was here)
  if (!last || !d.paid || Math.abs(Date.parse(last.on) - Date.parse(d.paid.slice(0, 10))) > DAY) return all; let n = all.length;
  while (n && all[n - 1]!.on === last.on && all[n - 1]![side] === last[side] && !seen.has(all[n - 1]![other])) seen.add(all[--n]![other]); return all.slice(0, n);
}
/** What the day offers for it, leaving out the undo, which has a card of its own; or, before the day's known, what this device can do by itself.
 *  `owes` is what the others owe for a shared bill once it's paid: without it, that isn't offered. */
export function actionsFor(i: Item, line: Moment | undefined, now: number, owes?: (i: Of<'money'>) => object): Action[] {
  if (line) return line.actions.filter((x) => !(x.kind === 'undo' && x.route === 'journal.undo') && x.kind !== 'vote' && x.route !== 'items.settle'); const at = new Date(now).toISOString(), send = (kind: Action['kind'], label: string, data: object): Action[] => [{ kind, label, route: 'items.change', params: { id: i.id }, body: { version: i.version, data } }];
  if (i.type === 'task') return i.data.done ? send('undo', 'Not done', { done: null }) : send('done', 'Done', { done: at }); if (i.type === 'money' && i.data.kind === 'bill' && !i.data.repeat) return i.data.paid ? send('undo', i.data.amount > 0 ? 'It hasn’t come' : 'Not paid', { paid: null, ...(i.data.split?.length ? { owed: ((left) => left.length ? left : null)(owedStill(i.data)) } : {}) }) : !i.data.split?.length ? send('pay', i.data.amount > 0 ? 'It came' : 'Mark paid', { paid: at }) : owes ? send('pay', i.data.amount > 0 ? 'It came' : 'Mark paid', { paid: at, ...owes(i) }) : []; return [];
}
export interface Vote { id: string; when: string; yes: string[]; mine: boolean; past: boolean }
export const votesOf = (i: Of<'event'>, a: Around, me: string): Vote[] => (i.data.poll?.options ?? []).map((o) => ({ id: o.id, when: whenName({ starts: o.starts, ends: o.ends }, a.zone, dayAt(a.zone, a.now)), yes: o.yes, mine: o.yes.includes(me), past: Date.parse(o.starts) <= a.now }));

/* ---- where it's from ---- */
/** "From Fitness. Private to you." "In Home, with Tom." */
export function footOf(i: Item, spaces: Space[], me: string): string {
  if (i.sealed) return 'Sealed. Only your devices can open it, and InFlite can’t.'; const s = spaces.find((x) => x.id === i.space && x.kind !== 'private'), from = sourceOf({ ...i, because: undefined, space: 'me' }, spaces), said = from && (from.startsWith('From ') ? from : `From ${from}`);
  if (i.space === 'me') return sentences(said, 'Private to you') + (said ? '' : '.'); if (!s) return 'Shared.'; const seen = whoSees(i.space, spaces, me);
  return sentences(said, `In ${s.name}`, seen.startsWith('Only') ? 'Only you’re in it so far' : withName(seen.replace(` in ${s.name}`, ''), 'can see it'));
}
/** "Added 3 December", for something with no history to show. */
export const addedSaid = (at: string, a: Around) => { const day = dayAt(a.zone, at), today = dayAt(a.zone, a.now), n = Math.abs(Date.parse(today) - Date.parse(day)) / DAY; return `Added ${n < 2 ? dayShort(day, today) : dateName(day, today)}`; };
