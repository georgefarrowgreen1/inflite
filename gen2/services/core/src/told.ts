// What a plan's step does, said by InFlite from the step itself, for a plan put forward by an app or a key. It's what the
// person reads before they say yes, so it names everything that would be different: each thing by its own name, every part of
// it that's set, changed or taken off, and where it would go. What the app said of it is kept beside this, as the app's words.
import type { Item, ItemData, ItemType } from '@inflite/contract';
import { textOf } from './html.ts';
import { DAYS, clip, count, listOf, money } from './views/say.ts';
import { whenOf } from './words.ts';

/** As long as it may be. If the values don't fit they're left out, and what they're for is still named. */
const MOST = 1000;
type Repeat = NonNullable<ItemData['task']['repeat']>;
type Parts = { [T in ItemType]: Record<keyof Required<ItemData[T]>, string> };
/** Every part of every kind of thing, as someone would call it. A part that's missing here doesn't build. */
const PARTS: Parts = {
  person: { kind: 'kind', emails: 'email addresses', phones: 'phone numbers', birthday: 'birthday', address: 'address', notes: 'notes', account: 'InFlite account', same: 'who else they are here' },
  event: { zone: 'time zone', location: 'place', notes: 'notes', repeat: 'repeat', except: 'days it’s left out', series: 'repeating event', people: 'people', leave: 'time to leave', poll: 'vote on when', alerts: 'reminders' },
  task: { due: 'day', done: 'done', notes: 'notes', list: 'list', repeat: 'repeat', alert: 'reminder', from: 'message it’s from' },
  place: { lat: 'spot on the map', lon: 'spot on the map', address: 'address', saved: 'place among your saved ones', home: 'being home' },
  document: { kind: 'kind', body: 'writing', sealed: 'sealed writing', checks: 'things to tick', mime: 'kind of file', size: 'size', file: 'file', folder: 'folder', expires: 'expiry', distance: 'distance', climb: 'climbing', line: 'way it goes', heights: 'hills', outside: 'link' },
  message: { kind: 'kind', from: 'sender', thread: 'conversation', preview: 'first words', unread: 'unread mark', lands: 'landing time', miles: 'distance' },
  activity: { sport: 'sport', planned: 'being planned', minutes: 'length in minutes', distance: 'distance', climb: 'climbing', effort: 'effort', load: 'training load', power: 'power', heart: 'heart rate', route: 'route', notes: 'notes', indoor: 'being indoors', done: 'done', outside: 'link' },
  money: { kind: 'kind', amount: 'amount', currency: 'currency', due: 'day it’s due', paid: 'being paid', payee: 'who it’s to', repeat: 'repeat', from: 'message it’s from', account: 'account', units: 'units', symbol: 'symbol', cost: 'cost', category: 'category', split: 'who shares it', owed: 'what’s owed for it' },
  trip: { place: 'place', notes: 'notes', parts: 'bookings', packing: 'packing list' },
};
const KINDS: Partial<Record<ItemType, string>> = { event: 'event', task: 'to-do', place: 'place', message: 'message', activity: 'training session', trip: 'trip' };
const kindOf = (i: Item) => KINDS[i.type] ?? (i.type === 'money' && i.data.kind === 'holding' ? 'investment' : i.type === 'person' && i.data.kind === 'business' ? 'business' : i.type === 'person' ? 'person' : (i.data as { kind: string }).kind);
/** What can't be seen: breaks between lines first, then letters with no shape. (An emoji's own joins, first of all, stay.) */
const UNSEEN = /((?<=\p{Extended_Pictographic}[\ufe0f\u{1f3fb}-\u{1f3ff}]?)\u200d(?=\p{Extended_Pictographic})|(?<=\p{Emoji})\ufe0f)|([\p{Cc}\p{Zl}\p{Zp}]+)|[\p{Cf}\p{Co}\p{Default_Ignorable_Code_Point}\u2800]+/gu;
/** Someone else's words, safe to set in a sentence: on one line, the way it reads, nothing hidden, and with no quotation marks of ours in them. */
export const plainly = (s: string, max = 80) => clip(s.replace(UNSEEN, (_, join: string | undefined, line: string | undefined) => join ?? (line ? ' ' : '')).replaceAll('“', '‘').replaceAll('”', '’').replaceAll('"', '’'), max);
export const named = (i: Item) => i.sealed ? 'a sealed note' : `“${plainly(i.title || 'Untitled')}”`;

export interface Place { name: string; /** others can see what's there */ shared: boolean }
const where = (p: Place) => p.shared ? `${plainly(p.name)}, where everyone in it can see it` : 'your own things, where only you can see it';
/** The clock it's told by. */
export interface Clock { zone: string; /** the year it is, which goes without saying */ year: string }
const when = (i: Pick<Item, 'starts' | 'allDay'>, c: Clock) => { const said = whenOf(i, c.zone), year = (i.starts ? new Date(i.starts).toISOString() : i.allDay ?? '').slice(0, 4); return said && year !== c.year ? `${said} (${year})` : said; };
const timeOf = (i: Item, c: Clock) => { const at = when(i, c), to = i.ends ? when({ starts: i.ends }, c) : i.allDayUntil ? when({ allDay: i.allDayUntil }, c) : ''; return at && to ? `${at} to ${to}` : at; };
const day = (v: string, c: Clock) => when(v.length === 10 ? { allDay: v } : { starts: v }, c);
/** Parts that only name another thing here, by its id. */
const IDS = new Set(['series', 'people', 'list', 'from', 'folder', 'route', 'packing', 'file', 'thread', 'split', 'owed']);
const HIDDEN = '(not shown here)';
/** What it would be, when that can be said in a few words. When it can't, that it isn't shown. */
function valueOf(i: Item, key: string, v: unknown, c: Clock): string {
  if (IDS.has(key) && !(i.type === 'message' && key === 'from')) return HIDDEN;
  if (typeof v === 'string') return /^\d{4}-\d\d-\d\d(T|$)/.test(v) && !Number.isNaN(Date.parse(v)) ? day(v, c) : `“${plainly(key === 'body' || key === 'notes' ? textOf(v) : v)}”`;
  if (i.type === 'money' && (key === 'amount' || key === 'cost')) return `${key === 'amount' && Number(v) > 0 ? '' : key === 'amount' ? 'minus ' : ''}${money(Number(v), i.data.currency)}`;
  if (i.type === 'place' && (key === 'lat' || key === 'lon')) return `${i.data.lat}, ${i.data.lon}`; if (typeof v === 'number') return String(v); if (typeof v === 'boolean') return v ? 'yes' : 'no'; if (key === 'emails' || key === 'phones') return plainly((v as string[]).join(', '), 120);
  if (key === 'repeat') { const r = v as Repeat, on = (r.on ?? []).map((d) => DAYS[d - 1]!); return [(r.interval ?? 1) > 1 ? `every ${count(r.interval!, r.every)}` : `every ${r.every}`, on.length && `on ${listOf(on)}`, r.day && `on day ${r.day}`, r.until && `until ${day(r.until, c)}`, r.count && count(r.count, 'time')].filter(Boolean).join(', '); }
  if (key === 'alerts') return `${listOf((v as number[]).map((m) => count(m, 'minute')))} before`;
  if (key === 'except') return listOf(few((v as string[]).map((x) => day(x, c)))); if (key === 'poll') return listOf((v as { options: { starts: string }[] }).options.map((o) => day(o.starts, c)), 'or');
  if (key === 'checks' || key === 'parts') { const all = (v as { text?: string; title?: string }[]).map((x) => `“${plainly(x.text ?? x.title ?? '', 40)}”`); return listOf(few(all)); }
  return HIDDEN;
}
const few = (all: string[]) => all.length > 3 ? [...all.slice(0, 3), count(all.length - 3, 'other')] : all;
const nothing = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The parts two versions of a thing don't share, or all it says when there's only one. Each is named once. */
function partsOf(was: Item | null, now: Item): { key: string; name: string; v: unknown; had: boolean }[] {
  const a = (was?.data ?? {}) as Record<string, unknown>, b = now.data as Record<string, unknown>, names = PARTS[now.type] as Record<string, string>, out = new Map<string, { key: string; name: string; v: unknown; had: boolean }>();
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (same(a[key], b[key]) || (nothing(a[key]) && nothing(b[key])) || (!was && (key === 'kind' || b[key] === false))) continue; const name = names[key] ?? key;
    if (!out.has(name)) out.set(name, { key, name, v: b[key], had: !nothing(a[key]) });
  }
  return [...out.values()];
}
/** Said with its values if they fit, or without. */
const fitted = (say: (values: boolean) => string) => { const all = say(true); return all.length <= MOST ? all : clip(say(false), MOST); };

export const madeSaid = (now: Item, to: Place, c: Clock): string => fitted((values) => {
  const at = timeOf(now, c), parts = partsOf(null, now).map(({ key, name, v }) => { const x = values && v !== true && valueOf(now, key, v, c); return x ? `${name} ${x}` : name; });
  return `Add the ${kindOf(now)} ${named(now)} to ${where(to)}.${at ? ` ${at}.` : ''}${parts.length || now.links.length ? ` With: ${[...parts, ...now.links.length ? [`links to ${count(now.links.length, 'other thing')}`] : []].join(', ')}.` : ''}`;
});
export const changedSaid = (was: Item, now: Item, from: Place, to: Place, c: Clock): string => fitted((values) => {
  const all: string[] = [], a = timeOf(was, c), b = timeOf(now, c);
  if (was.space !== now.space) all.push(`move it from ${from.shared ? plainly(from.name) : 'your own things'} to ${where(to)}`);
  if (now.sealed && !was.sealed) all.push('seal it'); else if (was.title !== now.title) all.push(`call it ${named(now)}`);
  if (a !== b || was.starts !== now.starts || was.ends !== now.ends) all.push(!b ? 'take off its day and time' : a ? `change when it is, from ${a} to ${b}` : `put it on ${b}`);
  for (const { key, name, v, had } of partsOf(was, now)) {
    if (key === 'done') { all.push(v ? 'mark it done' : 'mark it not done'); continue; } if (key === 'paid') { all.push(v ? 'mark it paid' : 'mark it not paid'); continue; }
    const x = values && valueOf(now, key, v, c); all.push(nothing(v) ? `clear its ${name}` : x ? `${had ? 'change' : 'set'} its ${name} to ${x}` : `${had ? 'change' : 'set'} its ${name}`);
  }
  if (!same(was.links, now.links)) all.push(now.links.length ? `change what it’s linked to, to ${count(now.links.length, 'thing')}` : 'take off everything it’s linked to');
  return all.length ? `Change ${named(was)}: ${listOf(all)}.` : `Leave ${named(was)} as it is.`;
});
export const removedSaid = (i: Item, from: Place) => `Remove ${named(i)}${from.shared ? ` from ${plainly(from.name)}, for everyone in it` : ''}.`;
export const voteSaid = (i: Item, starts: string, yes: boolean, c: Clock) => `Say ${when({ starts }, c)} ${yes ? 'suits you' : 'doesn’t suit you'}, for ${named(i)}.`;
/** (In the shape the app's own drafts are said, so that who it's to is read the same way.) */
export const draftSaid = (d: { to: string[]; subject?: string; text: string }) => { const to = d.to.slice(0, 5).map((x) => plainly(x, 100)); return `to ${listOf([...to, ...d.to.length > 5 ? [count(d.to.length - 5, 'other')] : []]) || 'nobody yet'}: “${plainly([d.subject, d.text].filter(Boolean).join('. '), 300)}”`; };
/** A few words for the whole step, for a plan's name. */
export const shortSaid = { made: (i: Item, to: Place) => `Add ${named(i)}${to.shared ? ` to ${plainly(to.name)}` : ''}`, changed: (was: Item, now: Item, to: Place) => was.space === now.space ? `Change ${named(was)}` : to.shared ? `Share ${named(was)} with ${plainly(to.name)}` : `Move ${named(was)} to your own things`, removed: (i: Item) => `Remove ${named(i)}`, vote: (i: Item) => `Answer the vote on ${named(i)}`, draft: (to: string[]) => `Write to ${plainly(to[0] ?? 'someone')}${to.length > 1 ? ` and ${count(to.length - 1, 'other')}` : ''}` };
