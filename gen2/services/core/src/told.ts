// What a plan's step does, said by InFlite from the step itself, for a plan put forward by an app or a key. It's what the
// person reads before they say yes, so it names everything that would be different: each thing by its own name, every part of
// it that's set, changed or taken off, and where it would go. What the app said of it is kept beside this, as the app's words.
import type { Item, ItemData, ItemType } from '@inflite/contract';
import { asWritten, linksOf, picturesOf, textOf } from './html.ts';
import { dayAt, zoneOr } from './views/when.ts';
import { DAYS, clip as clipped, count, lengthOf, listOf, money } from './views/say.ts';
import { whenOf } from './words.ts';

type Trains = import('@inflite/contract').Training; type Shape = import('@inflite/contract').Workout;
/** As long as it may be. */
const MOST = 1000;
/** How much of it is said: how many of each sort of thing, and how much of a note's words. The first that fits is used, and in the
 *  last, where no values are said, what they're for is still named and what changes inside it is still counted. */
interface Room { each: number; words: number }
const ROOMS: Room[] = [{ each: 500, words: 300 }, { each: 12, words: 80 }, { each: 3, words: 80 }, { each: 1, words: 40 }, { each: 0, words: 0 }];
/** Whether anything's been left out of what's being said: words that were cut, letters nobody sees, or a part that's only counted or named. */
let short = false;
/** Says something, and whether that's all of it. What isn't is never enough to say yes to without looking in InFlite. (Nothing here waits, so no two are said at once) */
export function wholly(say: () => string): [said: string, whole: boolean] { short = false; const said = say(); return [said, !short]; }
const partly = (s: string) => { short = true; return s; }, clip = (s: string, max: number) => { const some = clipped(s, max); return some === clipped(s, Infinity) ? some : partly(some); };
type Repeat = NonNullable<ItemData['task']['repeat']>;
type Parts = { [T in ItemType]: Record<keyof Required<ItemData[T]>, string> };
/** Every part of every kind of thing, as someone would call it. A part that's missing here doesn't build. */
const PARTS: Parts = {
  person: { kind: 'kind', emails: 'email addresses', phones: 'phone numbers', birthday: 'birthday', address: 'address', notes: 'notes', account: 'InFlite account', same: 'who else they are here' },
  event: { zone: 'time zone', location: 'place', notes: 'notes', repeat: 'repeat', except: 'days it’s left out', series: 'repeating event', people: 'people', leave: 'time to leave', poll: 'vote on when', alerts: 'reminders', asked: 'telling whoever was asked if it changes' },
  task: { due: 'day', done: 'done', notes: 'notes', list: 'list', repeat: 'repeat', alert: 'reminder', from: 'message it’s from' },
  place: { lat: 'spot on the map', lon: 'spot on the map', address: 'address', saved: 'place among your saved ones', home: 'being home' },
  document: { kind: 'kind', body: 'writing', sealed: 'sealed writing', checks: 'things to tick', mime: 'kind of file', size: 'size', file: 'file', folder: 'folder', expires: 'expiry', distance: 'distance', climb: 'climbing', line: 'way it goes', heights: 'hills', outside: 'link', by: 'kind of riding', through: 'places on the way', ground: 'surfaces', busy: 'main roads', turns: 'turns', stops: 'stops', made: 'where it came from' },
  message: { kind: 'kind', from: 'sender', thread: 'conversation', preview: 'first words', unread: 'unread mark', lands: 'landing time', miles: 'distance' },
  activity: { sport: 'sport', planned: 'being planned', minutes: 'length in minutes', distance: 'distance', climb: 'climbing', effort: 'effort', load: 'training load', power: 'power', heart: 'heart rate', route: 'route', notes: 'notes', indoor: 'being indoors', done: 'done', outside: 'link' },
  money: { kind: 'kind', amount: 'amount', currency: 'currency', due: 'day it’s due', paid: 'being paid', payee: 'who it’s to', repeat: 'repeat', from: 'message it’s from', account: 'account', units: 'units', symbol: 'symbol', cost: 'cost', category: 'category', split: 'who shares it', owed: 'what’s owed for it',
    shares: 'what each pays', pays: 'bill it paid', trades: 'buys and sales', quoted: 'currency it’s sold in', each: 'cost of one', since: 'day it was bought', held: 'what it’s held in', order: 'place in the list', alerts: 'price alert', interest: 'interest', sort: 'what it was spent on', payday: 'whether it’s your pay, and when the next one is' },
  trip: { place: 'place', notes: 'notes', parts: 'bookings', packing: 'packing list' },
};
const KINDS: Partial<Record<ItemType, string>> = { event: 'event', task: 'to-do', place: 'place', message: 'message', activity: 'training session', trip: 'trip' };
const kindOf = (i: Item) => KINDS[i.type] ?? (i.type === 'money' && i.data.kind === 'holding' ? 'investment' : i.type === 'money' && i.data.kind === 'watch' ? 'investment you follow' : i.type === 'money' && i.data.kind === 'isa' ? 'ISA payment' : i.type === 'person' && i.data.kind === 'business' ? 'business' : i.type === 'person' ? 'person' : (i.data as { kind: string }).kind);
/** What can't be seen: breaks between lines first, then letters with no shape. (An emoji's own joins, first of all, stay.) */
const UNSEEN = /((?<=\p{Extended_Pictographic}[\ufe0f\u{1f3fb}-\u{1f3ff}]?)\u200d(?=\p{Extended_Pictographic})|(?<=\p{Emoji})\ufe0f)|([\p{Cc}\p{Zl}\p{Zp}]+)|[\p{Cf}\p{Co}\p{Default_Ignorable_Code_Point}\u2800]+/gu;
const seen = (s: string) => s.replace(UNSEEN, (_, join: string | undefined, line: string | undefined) => join ?? (line ? ' ' : ''));
/** Someone else's words in lines of their own, with nothing hidden in them and nothing pushed out of sight: whoever's asked about them can read them all. */
export const inLines = (s: string) => s.normalize('NFC').split(/\r\n?|[\n\v\f\u0085\u2028\u2029]/).map((l) => seen(l).replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
/** On one line, with nothing hidden in it. */
export const oneLine = (s: string, max: number) => clip(seen(s), max);
/** Whether all of it can be seen, on one line and the way round it reads. */
export const clearly = (s: string) => s.replace(UNSEEN, (_, join: string | undefined) => join ?? '') === s;
/** Someone else's words, safe to set in a sentence: on one line, the way it reads, nothing hidden, and with no quotation marks of ours in them. */
export const plainly = (s: string, max = 80) => clip(s.replace(UNSEEN, (_, join: string | undefined, line: string | undefined) => join ?? (line ? ' ' : partly(''))).replaceAll('“', '‘').replaceAll('”', '’').replaceAll('"', '’'), max);
/** The first and last words two pieces of writing don't share: how many come before, and how many after. */
function shared(p: string[], q: string[]): [number, number] { let i = 0, j = 0; while (i < p.length && i < q.length && p[i] === q[i]) i++; while (j < p.length - i && j < q.length - i && p[p.length - 1 - j] === q[q.length - 1 - j]) j++; return [i, j]; }
/** One line as it was and as it would be. When they're too long to say whole, it's the part that's different, with a word or two either side. */
function apart(a: string, b: string): [string, string] {
  const all = [a, b].map((s) => plainly(s, Infinity)) as [string, string]; if (all.every((s) => s.length <= 80)) return all.map((s) => `“${s}”`) as [string, string];
  const [p, q] = all.map((s) => s.split(' ')) as [string[], string[]], [i, j] = shared(p, q), from = Math.max(0, i - 3), to = Math.max(0, j - 2);
  return [p, q].map((w) => { const part = w.slice(from, w.length - to).join(' '), said = clip(part, 100); return `“${from ? '…' : ''}${said}${to && said === part ? '…' : ''}”${said === part ? '' : ` (${count(w.length, 'word')} in all)`}`; }) as [string, string];
}
export const named = (i: Item) => i.sealed ? 'a sealed note' : `“${plainly(i.title || 'Untitled')}”`;

export interface Place { name: string; /** others can see what's there */ shared: boolean }
const where = (p: Place) => p.shared ? `${plainly(p.name)}, where everyone in it can see it` : 'your own things, where only you can see it';
/** What it's told by: whose clock, and the names of whoever they share things with. */
export interface Clock { zone: string; /** the year it is, which goes without saying */ year: string; who?: (account: string) => string | undefined; /** what something that's in the same plan is called */ called?: (id: string) => string | undefined }
const when = (i: Pick<Item, 'starts' | 'allDay'>, c: Clock) => { const said = whenOf(i, c.zone), year = (i.starts ? dayAt(zoneOr(c.zone), Date.parse(i.starts)) : i.allDay ?? '').slice(0, 4); return said && year !== c.year ? `${said} (${year})` : said; };
const timeOf = (i: Item, c: Clock) => { const at = when(i, c), to = i.ends ? when({ starts: i.ends }, c) : i.allDayUntil ? when({ allDay: i.allDayUntil }, c) : ''; return at && to ? `${at} to ${to}` : at; };
const day = (v: string, c: Clock) => when(v.length === 10 ? { allDay: v } : { starts: v }, c);
/** Parts that only name another thing here, by its id. */
const IDS = new Set(['series', 'people', 'list', 'from', 'folder', 'route', 'packing', 'file', 'thread', 'pays']);
const HIDDEN = '(not shown here)';
/** What it would be, when that can be said in a few words. When it can't, that it isn't shown. */
function valueOf(i: Item, key: string, v: unknown, c: Clock, room: Room): string {
  if (key === 'route') { const its = c.called?.(String(v)); return its === undefined ? partly(HIDDEN) : `“${plainly(its)}”`; }
  if (IDS.has(key) && !(i.type === 'message' && key === 'from')) return partly(HIDDEN);
  if (i.type === 'activity' && typeof v === 'number') { if (key === 'distance') return far(v); if (key === 'climb') return `${Math.round(v)} m`; }
  if (i.type === 'money' && key === 'held') return HELD_IN[v as keyof typeof HELD_IN] ?? partly(HIDDEN);
  if (typeof v === 'string') return /^\d{4}-\d\d-\d\d(T|$)/.test(v) && !Number.isNaN(Date.parse(v)) ? day(v, c) : lengthy(i, key) ? quote(wordsOf(v, i, key), room) : `“${plainly(v)}”`;
  if (i.type === 'money' && (key === 'amount' || key === 'cost')) return `${key === 'amount' && Number(v) > 0 ? '' : key === 'amount' ? 'minus ' : ''}${money(Number(v), i.data.currency)}`;
  if (i.type === 'money') { const said = moneySaid(i, key, v, c, room); if (said !== null) return said || 'none'; }
  if (i.type === 'place' && (key === 'lat' || key === 'lon')) return `${i.data.lat}, ${i.data.lon}`; if (typeof v === 'number') return String(v); if (typeof v === 'boolean') return v ? 'yes' : 'no'; if (key === 'emails' || key === 'phones') return plainly((v as string[]).join(', '), 120);
  if (key === 'repeat') { const r = v as Repeat, on = (r.on ?? []).map((d) => DAYS[d - 1]!); return [(r.interval ?? 1) > 1 ? `every ${count(r.interval!, r.every)}` : `every ${r.every}`, on.length && `on ${listOf(on)}`, r.day && `on day ${r.day}`, r.until && `until ${day(r.until, c)}`, r.count && count(r.count, 'time')].filter(Boolean).join(', '); }
  if (key === 'alerts') return `${listOf((v as number[]).map((m) => count(m, 'minute')))} before`;
  if (key === 'except') return listOf(few((v as string[]).map((x) => day(x, c)), room)); if (key === 'poll') return listOf((v as Poll).options.map((o) => optionSaid(o, c)), 'or');
  if (key === 'checks') return listOf(few((v as Check[]).map((x) => tickSaid(x) + (x.done ? ', ticked' : '')), room)); if (key === 'parts') return listOf(few((v as Part[]).map((p) => partSaid(p, c)), room));
  if (key === 'split') return listOf((v as string[]).map((a) => whoSaid(a, c))); if (key === 'owed' && i.type === 'money') return listOf(few((v as Owed[]).map((o) => owedSaid(o, i.data.currency, c)), room));
  return partly(HIDDEN);
}
type Money = Extract<Item, { type: 'money' }>; type Trade = NonNullable<ItemData['money']['trades']>[number];
const HELD_IN = { isa: 'an ISA', sipp: 'a pension', gia: 'an ordinary account' }, EVERY = { month: 'each month', quarter: 'each quarter', year: 'each year', once: 'once' }, PAID = { month: 'paid each month', four: 'paid every four weeks', varies: 'pay that varies', no: 'not your pay' };
/** A price is in pounds, and may have parts of a penny. */
const priceSaid = (n: number, currency: string) => { try { const f = { style: 'currency', currency, currencyDisplay: 'narrowSymbol' } as const, least = new Intl.NumberFormat('en-GB', f).resolvedOptions().maximumFractionDigits ?? 2; return new Intl.NumberFormat('en-GB', { ...f, minimumFractionDigits: least, maximumFractionDigits: Math.max(least, 4) }).format(n); } catch { return `${n} ${currency}`; } };
const tradeSaid = (t: Trade, i: Money, c: Clock) => t.times !== undefined ? `each one becoming ${t.times} on ${day(t.on, c)}` : `${t.id === 'start' ? 'started with' : (t.units ?? 0) < 0 ? 'sold' : 'bought'} ${Math.abs(t.units ?? 0)}${t.price === undefined ? '' : ` at ${priceSaid(t.price, i.data.quoted ?? i.data.currency)}`} on ${day(t.on, c)}`;
/** What only money has, in words. */
function moneySaid(i: Money, key: string, v: unknown, c: Clock, room: Room): string | null {
  const of = i.data.quoted ?? i.data.currency;
  if (key === 'each') return priceSaid(v as number, of); if (key === 'trades') return listOf(few((v as Trade[]).map((t) => tradeSaid(t, i, c)), room));
  if (key === 'alerts') return listOf((v as NonNullable<ItemData['money']['alerts']>).flatMap((a) => [...a.pct === undefined ? [] : [`${a.pct}% in a day`], ...a.above === undefined ? [] : [`above ${priceSaid(a.above, of)}`], ...a.below === undefined ? [] : [`below ${priceSaid(a.below, of)}`]]), 'or');
  if (key === 'shares') return listOf(few((v as NonNullable<ItemData['money']['shares']>).map((s) => `${whoSaid(s.id, c)} ${s.amount !== undefined ? money(s.amount, i.data.currency) : `${count(s.parts ?? 1, 'part')} of the rest`}`), room));
  if (key === 'interest') { const n = v as NonNullable<ItemData['money']['interest']>; return [`${n.rate}%`, n.above && `${n.above.rate}% over ${money(n.above.limit, i.data.currency)}`, n.paid && `paid ${EVERY[n.paid.every]}, ${n.paid.every === 'once' ? 'on' : 'next on'} ${day(n.paid.on, c)}`].filter(Boolean).join(', '); }
  // (a sort of ours is kept by its id, which is its name but for how it's joined)
  if (key === 'sort') { const s = v as NonNullable<ItemData['money']['sort']>; return `“${plainly(/^[a-z-]+$/.test(s.as) ? s.as.replaceAll('-', ' ') : s.as)}”${s.all ? ', for every payment to them' : ''}`; }
  if (key === 'payday') { const p = v as NonNullable<ItemData['money']['payday']>; return `${PAID[p.is]}${p.next ? `, next on ${day(p.next, c)}` : ''}`; }
  return null;
}
const few = (all: string[], room: Room) => all.length > room.each ? [...all.slice(0, room.each), partly(count(all.length - room.each, 'other'))] : all;

/* ---- what has lines of its own ---- */
type Check = NonNullable<ItemData['document']['checks']>[number]; type Part = ItemData['trip']['parts'][number]; type Owed = NonNullable<ItemData['money']['owed']>[number]; type Poll = NonNullable<ItemData['event']['poll']>;
const tickSaid = (x: Check) => quote(x.text, LINE), partNamed = (p: Part) => `the ${p.kind === 'other' ? 'booking' : p.kind} “${plainly(p.title)}”`;
const optionSaid = (o: Poll['options'][number], c: Clock) => `${day(o.starts, c)}${o.ends ? ` to ${day(o.ends, c)}` : ''}`;
/** What a booking says, besides its name. */
const LINES: [keyof Part, string][] = [['title', 'called'], ['kind', 'kind'], ['starts', 'starts'], ['ends', 'ends'], ['from', 'from'], ['to', 'to'], ['reference', 'reference'], ['notes', 'notes'], ['ticket', 'ticket']];
const lineOf = (p: Part, k: keyof Part, c: Clock) => k === 'ticket' ? partly(HIDDEN) : k === 'kind' ? p.kind : k === 'starts' || k === 'ends' ? day(p[k]!, c) : quote(p[k]!, LINE);
const partSaid = (p: Part, c: Clock) => `${partNamed(p)} (${LINES.flatMap(([k, name]) => k === 'title' || k === 'kind' || !p[k] ? [] : [`${name} ${lineOf(p, k, c)}`]).join(', ')})`;
const partChanged = (a: Part, b: Part, c: Clock) => `${partNamed(a)} (${LINES.flatMap(([k, name]) => (a[k] || '') === (b[k] || '') ? [] : [!b[k] ? `${name} ${lineOf(a, k, c)} taken off` : !a[k] || k === 'ticket' ? `${name} ${lineOf(b, k, c)}` : k === 'kind' || k === 'starts' || k === 'ends' ? `${name} ${lineOf(b, k, c)} instead of ${lineOf(a, k, c)}` : ((x) => `${name} ${x[1]} instead of ${x[0]}`)(apart(a[k]!, b[k]!))]).join(', ')})`;
const whoSaid = (a: string, c: Clock) => plainly(c.who?.(a) ?? 'someone', 40), owedSaid = (o: Owed, currency: string, c: Clock) => { const who = whoSaid(o.who, c); return `${who} ${who === 'you' ? 'owe' : 'owes'} ${whoSaid(o.to, c)} ${money(o.amount, currency)} from ${day(o.on, c)}`; };
/** Two versions of a list, by what tells its lines apart. One that's there twice is two lines. */
function sides<T>(a: T[], b: T[], by: (x: T) => string) {
  const had = new Map<string, T[]>(), both: (readonly [T, T])[] = [], added: T[] = []; for (const x of a) had.set(by(x), [...had.get(by(x)) ?? [], x]);
  for (const y of b) { const x = had.get(by(y))?.shift(); if (x === undefined) added.push(y); else both.push([x, y]); } const gone = [...had.values()].flat(), still = a.filter((x) => !gone.includes(x));
  return { added, gone, both, moved: both.map(([x]) => by(x)).join('\n') !== still.map(by).join('\n') };
}
/** How much of what's changed in long writing is shown, on each side. */
const SEEN = 160;
/** Where two lots of words differ, in order. What's too long to be shown as one is told apart at the longest run of words that both
 *  have (six or more), so what changed further on is shown too. `left` is how many places may still be told, and bounds the work. */
function apartIn(p: string[], q: string[], left: [number]): (readonly [string[], string[]])[] {
  const [i, j] = shared(p, q), a = p.slice(i, p.length - j), b = q.slice(i, q.length - j); if (!a.length && !b.length) return []; const whole = [[a, b] as const], run = 6, long = (x: string[]) => x.join(' ').length > SEEN;
  if (left[0] <= 1 || a.length < run || b.length < run || !(long(a) || long(b))) return whole; const at = new Map<string, number>(); for (let x = a.length - run; x >= 0; x--) at.set(a.slice(x, x + run).join(' '), x); let best = [0, 0, 0] as [number, number, number];
  for (let y = 0; y + run <= b.length; y++) { const x = at.get(b.slice(y, y + run).join(' ')); if (x === undefined) continue; let n = run; while (x + n < a.length && y + n < b.length && a[x + n] === b[y + n]) n++; if (n > best[2]) best = [x, y, n]; if (n > run) y += n - run; }
  const [x, y, n] = best; if (!n) return whole; left[0]--; return [...apartIn(a.slice(0, x), b.slice(0, y), left), ...apartIn(a.slice(x + n), b.slice(y + n), left)];
}
/** What's different inside one part of a thing, one line at a time. Null when the part is short enough to say as it would be. */
function inside(was: Item, now: Item, key: string, a: unknown, b: unknown, c: Clock, room: Room): string[] | null {
  const name = (PARTS[now.type] as Record<string, string>)[key] ?? key, out: string[] = [], list = <T>(all: T[], one: (x: T) => string, say: (them: string) => string) => { if (all.length) out.push(say(room.each ? listOf(few(all.map(one), room)) : `${count(all.length, 'line')} of its ${name}`)); };
  if (key === 'checks') {
    const { added, gone, both, moved } = sides(a as Check[] ?? [], b as Check[] ?? [], (x) => x.id), of = (done: boolean) => both.filter(([x, y]) => x.done !== y.done && y.done === done).map(([, y]) => y);
    list(both.filter(([x, y]) => x.text !== y.text), ([x, y]) => apart(x.text, y.text).join(' to '), (s) => `change ${s}`); list(of(true), tickSaid, (s) => `tick ${s}`); list(of(false), tickSaid, (s) => `untick ${s}`);
    list(added, (x) => tickSaid(x) + (x.done ? ', ticked' : ''), (s) => `add ${s}`); list(gone, tickSaid, (s) => `take off ${s}`); if (moved || !out.length) out.push(partly('change the order of its things to tick')); return out;
  }
  if (key === 'parts') {
    const { added, gone, both } = sides(a as Part[] ?? [], b as Part[] ?? [], (x) => x.id);
    list(both.filter(([x, y]) => !same(x, y)), ([x, y]) => partChanged(x, y, c), (s) => `change ${s}`); list(added, (p) => partSaid(p, c), (s) => `add ${s}`); list(gone, partNamed, (s) => `take off ${s}`); if (!out.length) out.push(partly('change the order of its bookings')); return out;
  }
  if (key === 'trades' && was.type === 'money' && now.type === 'money') {
    const { added, gone, both } = sides(a as Trade[] ?? [], b as Trade[] ?? [], (t) => t.id), had = was, has = now;
    list(both.filter(([x, y]) => !same(x, y)), ([x, y]) => `${tradeSaid(x, had, c)} to ${tradeSaid(y, has, c)}`, (s) => `change ${s}`); list(added, (t) => tradeSaid(t, has, c), (s) => `put down ${s}`); list(gone, (t) => tradeSaid(t, had, c), (s) => `take off ${s}`); if (!out.length) out.push(partly('change the order of its buys and sales')); return out;
  }
  if (key === 'owed' && was.type === 'money' && now.type === 'money') {
    const { added, gone } = sides(a as Owed[] ?? [], b as Owed[] ?? [], (o) => [o.who, o.to, o.amount, o.on].join()), sums = { had: was.data.currency, has: now.data.currency };
    list(added, (o) => owedSaid(o, sums.has, c), (s) => `say ${s}`); list(gone, (o) => owedSaid(o, sums.had, c), (s) => `no longer say ${s}`); if (!out.length) out.push(partly('change how what’s owed for it is put down')); return out;
  }
  if (key === 'split') { const them = (b as string[] ?? []).map((x) => whoSaid(x, c)); return [!them.length ? 'stop it being shared' : `share it ${them.length > 1 ? 'between' : 'with'} ${listOf(them)}`]; }
  if (key === 'poll' && a && b) {
    const x = a as Poll, y = b as Poll, { added, gone, both } = sides(x.options, y.options, (o) => o.id), at = (o: Poll['options'][number]) => optionSaid(o, c), on = y.options.find((o) => o.id === y.settled);
    if (x.settled !== y.settled) out.push(on ? `settle the vote on ${at(on)}` : 'open the vote again'); list(both.filter(([p, q]) => p.starts !== q.starts || p.ends !== q.ends), ([p, q]) => `${at(p)} to ${at(q)}`, (s) => `change ${s} in the vote`);
    list(added, at, (s) => `add ${s} to the vote`); list(gone, at, (s) => `take ${s} off the vote`); if (!out.length) out.push(partly('change the order of the times in the vote')); return out;
  }
  if (Array.isArray(a) && a.length && Array.isArray(b) && b.length && ['emails', 'phones', 'except'].includes(key) && (key === 'except' ? b.length > 3 : b.join(', ').length > 120)) {
    const { added, gone } = sides(a as string[], b as string[], (x) => x), one = (x: string) => key === 'except' ? day(x, c) : plainly(x); list(added, one, (s) => `add ${s} to its ${name}`); list(gone, one, (s) => `take ${s} off its ${name}`); return out.length ? out : [partly(`change the order of its ${name}`)];
  }
  if (typeof a === 'string' && typeof b === 'string' && a && b) {
    const x = wordsOf(a, now, key), y = wordsOf(b, now, key); if (y && x.length <= 80 && y.length <= 80 && x !== y) return null; const p = x.split(' ').filter(Boolean), q = y.split(' ').filter(Boolean), [i, j] = shared(p, q);
    if (x === y) return linked(now, key) && (still(a) === still(b) || (picturesSaid(key, a, b, room).length && bare(a) === bare(b))) ? [] : [partly(`change how its ${name} is set out`)];
    const words = (all: string[]) => room.words ? ` (${quote(all.join(' '), { ...room, words: Math.min(room.words, SEEN) }, true)})` : '', gaps = room.each ? apartIn(p, q, [Math.min(room.each, 12)]) : [[p.slice(i, p.length - j), q.slice(i, q.length - j)] as const];
    return gaps.map(([off, on]) => !on.length ? `take ${count(off.length, 'word')} out of its ${name}${words(off)}` : !off.length ? `put ${count(on.length, 'word')} into its ${name}${words(on)}` : `change ${count(off.length, 'word')} of its ${name}${words(off)} to ${count(on.length, 'other')}${words(on)}`);
  }
  return null;
}
/** Writing that may run to pages. What a note says is read out of its HTML, and an event's too, as they come from calendars that write them that way; anywhere
 *  else what's written is just that, whatever it looks like. */
const lengthy = (i: Item, key: string) => key === 'body' || key === 'notes', wordsOf = (v: string, i: Item, key: string) => (key === 'body' ? textOf(v) : key === 'notes' && i.type === 'event' ? asWritten(v) : v).replace(/\s+/g, ' ').trim();
/** Whether it can have links in it, and what it is apart from where they go. */
const linked = (i: Item, key: string) => key === 'body' || (key === 'notes' && i.type === 'event'), still = (html: string) => html.replace(/<\/?a(?:\s[^>]*)?>/gi, '');
/** Where a link goes: the site's name; or the whole address, when that's not a site or `other` is on the same one. */
function goes(to: string, other?: string): string { const site = (s: string) => /^https?:/i.test(s) && URL.canParse(s) ? new URL(s).host : ''; if (!/^https?:\/\/[^/?#@]+\/?$/i.test(to)) partly(to); return !site(to) || (other && site(other) === site(to)) ? other ? apart(other, to)[1] : `“${plainly(to)}”` : plainly(site(to)); }
/** The links that are new, that go somewhere else, or that aren't there any more. The words say nothing of where they go, so this does. */
function linksSaid(i: Item, key: string, a: unknown, b: unknown, room: Room): string[] {
  if (!linked(i, key) || typeof b !== 'string') return []; const { added, gone } = sides(typeof a === 'string' ? linksOf(a) : [], linksOf(b), (x) => `${x.to}\n${x.says}`), words = (x: { says: string }) => x.says ? `“${plainly(x.says, 40)}”` : 'a link with no words';
  const all = added.map((x) => { const n = gone.findIndex((g) => g.says === x.says), had = n < 0 ? undefined : gone.splice(n, 1)[0]; return had ? `send ${words(x)} to ${goes(x.to, had.to)} instead of ${goes(had.to, x.to)}` : `link ${words(x)} to ${goes(x.to)}`; }).concat(gone.map((x) => `take the link to ${goes(x.to)} off ${words(x)}`));
  return !all.length ? [] : room.each ? few(all, room) : [`change where ${count(all.length, 'link')} in it ${all.length === 1 ? 'goes' : 'go'}`];
}
/** The pictures that would be put in or taken out, or said to be of something else, counted, with what's said to be in them. The words say nothing of them, so this does. */
function picturesSaid(key: string, a: unknown, b: unknown, room: Room): string[] {
  if (key !== 'body') return []; const [x, y] = [a, b].map((v) => typeof v === 'string' ? picturesOf(v) : []) as [ReturnType<typeof picturesOf>, ReturnType<typeof picturesOf>], { added, gone, both } = sides(x, y, (p) => p.file), again = both.filter(([p, q]) => p.says !== q.says), of = (all: typeof x) => { const said = all.flatMap((p) => p.says ? [`“${plainly(p.says, 60)}”`] : []); return `${count(all.length, 'picture')}${said.length && room.each ? ` (${listOf(few(said, { ...room, each: Math.min(room.each, 5) }))})` : ''}`; };
  if (gone.length || added.length || again.length) partly(''); if (a === undefined) return y.length ? [of(y)] : [];
  return [...gone.length ? [`take out ${of(gone)}`] : [], ...added.length ? [`put in ${of(added)}`] : [], ...again.length ? [`change what ${again.length === 1 ? 'a picture is' : `${again.length} pictures are`} said to be of${room.each ? `, to ${listOf(few(again.map(([, q]) => `“${plainly(q.says, 60)}”`), room))}` : ''}`] : []];
}
const bare = (html: string) => still(html).replace(/<img\s[^>]*>/gi, '');
/** What the words of a thing leave out: where its links go, and its pictures. */
const besides = (i: Item, key: string, a: unknown, b: unknown, room: Room) => [...linksSaid(i, key, a, b, room), ...picturesSaid(key, a, b, room)];
/** Writing that's nothing but pictures, which are said by themselves. */
const wordless = (i: Item, key: string, v: unknown) => key === 'body' && typeof v === 'string' && !wordsOf(v, i, key) && picturesOf(v).length > 0;
/** As much of one line as is said. */
const LINE: Room = { each: 0, words: 80 };
/** Its first words, and how many there are when that isn't all of them. */
const quote = (s: string, room: Room, counted = false) => { const said = plainly(s, room.words || 80); return `“${said}”${!counted && said.endsWith('…') && !s.endsWith('…') ? ` (${count(s.split(' ').length, 'word')} in all)` : ''}`; };
const nothing = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The parts two versions of a thing don't share, or all it says when there's only one. Each is named once. */
function partsOf(was: Item | null, now: Item): { key: string; name: string; v: unknown; had: boolean; was: unknown }[] {
  const a = (was?.data ?? {}) as Record<string, unknown>, b = now.data as Record<string, unknown>, names = PARTS[now.type] as Record<string, string>, out = new Map<string, { key: string; name: string; v: unknown; had: boolean; was: unknown }>();
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (same(a[key], b[key]) || (nothing(a[key]) && nothing(b[key])) || (!was && (key === 'kind' || b[key] === false))) continue; const name = names[key] ?? key;
    if (!out.has(name)) out.set(name, { key, name, v: b[key], had: !nothing(a[key]), was: a[key] });
  }
  return [...out.values()];
}
/** Said with as much as fits. */
const fitted = (say: (room: Room) => string) => { for (const room of ROOMS) { short = !room.each; const all = say(room); if (all.length <= MOST) return all; } return clip(say(ROOMS.at(-1)!), MOST); };

const OF_A_ROUTE = new Set(['kind', 'line', 'heights', 'distance', 'climb', 'by', 'made', 'through', 'ground', 'busy', 'turns', 'stops']);
const far = (m: number) => `${Math.round(m / 100) / 10} km`;
/** A route: how far, how high, and what's on the way. Where it goes is a line on a map, so that's always for looking at in InFlite. */
const routeSaid = (i: Extract<Item, { type: 'document' }>, to: Place, room: Room) => { const d = i.data, by = [...new Set((d.through ?? []).flatMap((t) => t.label ? [`“${plainly(t.label, 60)}”`] : []))]; partly(''); return `Add the route ${named(i)} to ${where(to)}.${d.distance === undefined ? '' : ` It’s ${far(d.distance)}${d.climb === undefined ? '' : `, with ${Math.round(d.climb)} m of climbing`}.`}${by.length ? ` It goes ${by.length > 1 ? `from ${by[0]} by ${listOf(few(by.slice(1), room))}` : `from ${by[0]}`}.` : ''}`; };
/** Something planned to ride or run: what's said in its first words, or with how far it is. How long it takes is left out when that's what its times say. */
const IN_ITS_LINE = new Set(['sport', 'planned', 'minutes', 'distance', 'climb']), OUTING: Record<ItemData['activity']['sport'], string> = { ride: 'ride', run: 'run', swim: 'swim', walk: 'walk', row: 'row', strength: 'strength session', other: 'training session' };
const lastsAsLong = (i: Item) => i.type === 'activity' && !!i.starts && !!i.ends && Math.round((Date.parse(i.ends) - Date.parse(i.starts)) / 6e4) === i.data.minutes;
export const madeSaid = (now: Item, to: Place, c: Clock): string => fitted((room) => {
  if (now.type === 'document' && now.data.kind === 'route' && !now.sealed && Object.keys(now.data).every((k) => OF_A_ROUTE.has(k)) && !now.links.length) return routeSaid(now, to, room);
  // (a ride's route is said as its route)
  const others = now.links.filter((l) => !(now.type === 'activity' && l === now.data.route && c.called?.(l) !== undefined)), at = timeOf(now, c), planned = now.type === 'activity' && now.data.planned && !now.sealed ? now.data : null, parts = partsOf(null, now).filter((x) => !wordless(now, x.key, x.v) && !(planned && IN_ITS_LINE.has(x.key))).map(({ key, name, v }) => { const x = v === true ? '' : room.each ? valueOf(now, key, v, c, room) : Array.isArray(v) ? `(${count(v.length, 'line')})` : ''; return x ? `${name} ${x}` : name; }), links = partsOf(null, now).flatMap(({ key, v }) => besides(now, key, undefined, v, room));
  const goes = planned && [[planned.minutes === undefined || lastsAsLong(now) ? '' : lengthOf(planned.minutes), planned.distance === undefined ? '' : far(planned.distance)].filter(Boolean).join(' and '), planned.climb === undefined ? '' : `${Math.round(planned.climb)} m of climbing`].filter(Boolean).join(', with ');
  return `Add the ${planned ? `planned ${OUTING[planned.sport]}` : kindOf(now)} ${named(now)} to ${where(to)}.${at ? ` ${at}.` : ''}${goes ? ` It’s ${goes}.` : ''}${parts.length || links.length || others.length ? ` With: ${[...parts, ...links, ...others.length ? [partly(`links to ${count(others.length, 'other thing')}`)] : []].join(', ')}.` : ''}`;
});
/** Whoever was asked to an event by email hears of it when it’s called something else, somewhere else, at another time or called off (../migrations/0022_asked.sql): a yes to that writes to people, so it says so. */
const TOLD = ' Everyone who was asked to it by email is told.', wasAsked = (i: Item) => i.type === 'event' && !!i.data.asked;
const tells = (was: Item, now: Item) => wasAsked(was) && wasAsked(now) && (was.title !== now.title || (['starts', 'ends', 'allDay', 'allDayUntil'] as const).some((k) => was[k] !== now[k]) || (was.data as ItemData['event']).location !== (now.data as ItemData['event']).location);
export const changedSaid = (was: Item, now: Item, from: Place, to: Place, c: Clock, /** only its owner's own changes are told (asked.ts) */ mine = true): string => fitted((room) => {
  const all: string[] = [], a = timeOf(was, c), b = timeOf(now, c);
  if (was.space !== now.space) all.push(`move it from ${from.shared ? plainly(from.name) : 'your own things'} to ${where(to)}`);
  if (now.sealed && !was.sealed) all.push('seal it'); else if (was.title !== now.title) all.push(now.sealed ? `call it ${named(now)}` : `call it ${apart(was.sealed ? '' : was.title, now.title || 'Untitled')[1]}`);
  if (a !== b || was.starts !== now.starts || was.ends !== now.ends) all.push(!b ? 'take off its day and time' : a ? `change when it is, from ${a} to ${b}` : `put it on ${b}`);
  for (const { key, name, v, had, was: a } of partsOf(was, now)) {
    if (key === 'done') { all.push(v ? 'mark it done' : 'mark it not done'); continue; } if (key === 'paid') { all.push(v ? 'mark it paid' : 'mark it not paid'); continue; }
    const lines = had || key === 'split' || key === 'owed' ? inside(was, now, key, a, v, c, room) : null; if (lines && (Array.isArray(a ?? v) || !nothing(v))) { all.push(...lines, ...besides(now, key, a ?? '', v, room)); continue; } if (!had && wordless(now, key, v)) { all.push(...besides(now, key, a ?? '', v, room)); continue; }
    const x = room.each > 0 && valueOf(now, key, v, c, room); all.push(nothing(v) ? `clear its ${name}` : x ? `${had ? 'change' : 'set'} its ${name} to ${x}` : `${had ? 'change' : 'set'} its ${name}`); all.push(...besides(now, key, a ?? '', v, room));
  }
  // (a ride's route is said as its route, and so is the one it takes the place of)
  const via = was.type === 'activity' && now.type === 'activity' && now.data.route && was.data.route !== now.data.route && c.called?.(now.data.route) !== undefined ? [was.data.route, now.data.route] : [], but = (l: string[]) => l.filter((x) => !via.includes(x));
  if (!same(but(was.links), but(now.links))) all.push(now.links.length ? partly(`change what it’s linked to, to ${count(now.links.length, 'thing')}`) : 'take off everything it’s linked to');
  return all.length ? `Change ${named(was)}: ${listOf(all)}.${mine && tells(was, now) ? TOLD : ''}` : `Leave ${named(was)} as it is.`;
});
export const removedSaid = (i: Item, from: Place, mine = true) => `Remove ${named(i)}${from.shared ? ` from ${plainly(from.name)}, for everyone in it` : ''}.${mine && wasAsked(i) ? TOLD : ''}`;
/** A vote with nothing to it but its times. In their own things there's nobody to ask, so it says that's still to choose. */
export const onlyVotes = (i: Item) => i.type === 'event' && !!i.data.poll && Object.keys(i.data).every((k) => k === 'poll' || (i.data as Record<string, unknown>)[k] === undefined) && !i.data.poll.settled && !i.links.length && !i.starts && !i.ends && !i.allDay && !i.sealed;
export const askSaid = (i: Item, to: Place, c: Clock) => fitted((room) => `Ask ${to.shared ? `everyone in ${plainly(to.name)} ` : ''}which of these suit them, for ${named(i)}${room.each ? `: ${valueOf(i, 'poll', (i.data as ItemData['event']).poll, c, room)}` : ''}.${to.shared ? '' : ' You choose who’s asked.'}`);
export const settleSaid = (title: string, starts: string, c: Clock) => `Settle “${plainly(title || 'Untitled')}” on ${when({ starts }, c)}. It goes in everyone’s day.`;
export const voteSaid = (i: Item, starts: string, yes: boolean, c: Clock) => `Say ${when({ starts }, c)} ${yes ? 'suits you' : 'doesn’t suit you'}, for ${named(i)}.`;
/** (In the shape the app's own drafts are said, so that who it's to is read the same way.) */
export const draftSaid = (d: { to: string[]; subject?: string; text: string }) => { const to = d.to.slice(0, 5).map((x) => plainly(x, 100)); return `to ${listOf([...to, ...d.to.length > 5 ? [count(d.to.length - 5, 'other')] : []]) || 'nobody yet'}: “${plainly([d.subject, d.text].filter(Boolean).join('. '), 300)}”`; };
/** A few words for the whole step, for a plan's name. */
export const shortSaid = { training: (t: Trains, args: Record<string, unknown>) => t.what === 'session' ? `Put in “${plainly((t.workout as Shape).name)}”` : t.what === 'went' ? `Say how “${plainly(String(args.name))}” went` : t.what === 'number' ? `Change your ${NAME[t.name]}` : t.what === 'goal' ? args.was ? 'Change a goal' : 'Set a goal' : t.what === 'race' ? `${args.was ? 'Change' : 'Add'} the race “${plainly(args.was ? (args.was as RaceSaid).name : t.name)}”` : t.what === 'let-go' ? t.of === 'goal' ? 'Let a goal go' : `Remove the race “${plainly((args.was as RaceSaid).name)}”` : 'Change what your training goes by', made: (i: Item, to: Place) => `Add ${named(i)}${to.shared ? ` to ${plainly(to.name)}` : ''}`, changed: (was: Item, now: Item, to: Place) => was.space === now.space ? `Change ${named(was)}` : to.shared ? `Share ${named(was)} with ${plainly(to.name)}` : `Move ${named(was)} to your own things`, removed: (i: Item) => `Remove ${named(i)}`, vote: (i: Item) => `Answer the vote on ${named(i)}`, ask: (i: Item) => `Ask about ${named(i)}`, settle: (title: string) => `Settle “${plainly(title || 'Untitled')}”`, draft: (to: string[]) => `Write to ${plainly(to[0] ?? 'someone')}${to.length > 1 ? ` and ${count(to.length - 1, 'other')}` : ''}` };

/* ---- training ---- */
const lasts = (secs: number) => { const m = Math.floor(secs / 60), s = secs % 60; return !s ? lengthOf(m) : m ? `${m} min ${s} s` : `${s} s`; };
/** A step's effort is a share of threshold, and for a ride with an FTP that's so many watts as well. */
const EASY: Partial<Record<string, string>> = { warmup: ' to warm up', cooldown: ' to cool down', rest: ' easy' };
function stepsSaid(all: Shape['steps'], ftp: number | null, room: Room): string {
  const pc = (n: number) => `${Math.round(n * 100)}%`, watts = (n: number) => String(Math.round(n * ftp!)), one = (s: Exclude<Shape['steps'][number], { repeat: number }>) => `${s.metres ? far(s.metres) : lasts(s.secs ?? 60)}${EASY[s.kind] ?? ''}${s.kind === 'free' ? ' as they like' : s.to === undefined || s.to === s.from ? ` at ${pc(s.from)}${ftp ? ` (${watts(s.from)} W)` : ''}` : `, ${pc(s.from)} to ${pc(s.to)}${ftp ? ` (${watts(s.from)} to ${watts(s.to)} W)` : ''}`}${s.cad ? `, ${s.cad[0]} to ${s.cad[1]} rpm` : ''}${[s.name && s.name.toLowerCase().replace(/[^a-z]/g, '') !== s.kind ? s.name : '', s.note].flatMap((x) => x ? [` “${plainly(x)}”`] : []).join('')}`;
  return few(all.map((s) => 'repeat' in s ? `${s.repeat} times (${few(s.steps.map(one), room).join(', then ')})` : one(s)), room).join('; ');
}
const AIM = { balanced: 'All-round', endurance: 'Long days', threshold: 'Steady and strong', topend: 'Short and hard' }, LEVEL = { none: 'Hardly at all', some: 'Once or twice a week', regular: 'Most weeks', lots: 'A lot' }, WENT = { completed: 'done', reduced: 'done in part', skipped: 'skipped' };
const WHY = { none: '', fatigue: 'tiredness', traffic: 'traffic', time: 'not enough time', equipment: 'the equipment', other: 'another reason' }, time = (m: number) => m ? lengthOf(m) : 'none';
const NUMBER: Record<Extract<Trains, { what: 'number' }>['name'], (v: number) => string> = (() => { const pace = (of: string) => (v: number) => `${Math.floor(Math.round(v) / 60)}:${String(Math.round(v) % 60).padStart(2, '0')} ${of}`; return { ftp: (v) => `${v} W`, heart: String, max: String, rest: String, weight: (v) => `${v} kg`, height: (v) => `${v} cm`, run: pace('a km'), swim: pace('for 100 m') }; })();
const NAME: Record<Extract<Trains, { what: 'number' }>['name'], string> = { ftp: 'FTP', heart: 'threshold heart rate', max: 'highest heart rate', rest: 'resting heart rate', weight: 'weight', height: 'height', run: 'threshold pace', swim: 'swimming pace' };
type GoalSaid = Omit<Extract<Trains, { what: 'goal' }>, 'what'>; type RaceSaid = Omit<Extract<Trains, { what: 'race' }>, 'what'>;
const SPORTS: Record<NonNullable<GoalSaid['sport']>, [ing: string, one: string, more: string]> = { ride: ['riding', 'ride', 'rides'], run: ['running', 'run', 'runs'], swim: ['swimming', 'swim', 'swims'], walk: ['walking', 'walk', 'walks'], row: ['rowing', 'row', 'rows'], strength: ['strength work', 'strength session', 'strength sessions'], other: ['anything else', 'other activity', 'other activities'] };
const goalSaid = (g: GoalSaid, c: Clock): string => { const sport = g.sport ? SPORTS[g.sport] : null; return `${g.kind === 'ftp' ? `an FTP of ${g.value} W` : g.kind === 'kilo' ? `${g.value} watts a kilo` : g.kind === 'count' ? count(g.value, sport?.[1] ?? 'activity', sport?.[2] ?? 'activities') : `${g.kind === 'time' ? lengthOf(g.value) : g.kind === 'climb' ? `${g.value.toLocaleString('en-GB')} m of climbing` : far(g.value)}${sport ? g.kind === 'climb' ? `, ${sport[0]}` : ` of ${sport[0]}` : g.kind === 'climb' ? '' : ' of any sport'}`}${g.per ? ` each ${g.per}` : ''}${g.by ? ` by ${day(g.by, c)}` : ''}`; };
const RACE = { sportive: 'a sportive', race: 'a road race', tt: 'a time trial', run: 'a running race', tri: 'a triathlon', other: 'an event' }, MATTERS = { main: 'the one your training builds to', some: 'one on the way, with a few easier days before it', fun: 'one for the fun of it' };
const clockTime = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; return [h && count(h, 'hour'), m && `${m} min`, r && `${r} s`].filter(Boolean).join(' '); }, raceDay = (r: RaceSaid, c: Clock) => day(r.starts ?? r.day, c);
/** What a step about their training does. `args` is what core worked out as it was put forward. */
export const trainingSaid = (t: Trains, args: Record<string, unknown>, c: Clock, today: string): string => fitted((room) => {
  if (t.what === 'session') { const w = t.workout as Shape, over = args.over as { name: string } | null, starts = args.starts as string | null; return `${over ? `Put “${plainly(w.name)}” in place of “${plainly(over.name)}”` : `Add “${plainly(w.name)}” to your training`} on ${starts ? day(starts, c) : day(t.day, c)}. It’s ${lengthOf(Number(args.minutes))}${args.hard ? ', and hard' : ''}, with a load of ${args.load}: ${stepsSaid(w.steps, w.sport === 'ride' ? args.ftp as number | null : null, room)}.${w.about ? ` It says ${quote(w.about.replace(/\.$/, ''), room)}.` : ''}`; }
  if (t.what === 'went') return `Say “${plainly(String(args.name))}” on ${day(String(args.day), c)} was ${WENT[t.completion]}${WHY[t.reason] && `, because of ${WHY[t.reason]}`}${t.completion === 'skipped' ? '' : t.effort ? `, at ${t.effort} out of 10 for effort` : ', without saying how hard it was'}.`;
  if (t.what === 'number') { const say = NUMBER[t.name], was = args.was as number | null; return `${was === null ? `Set your ${NAME[t.name]} to ${say(t.value)}` : `Change your ${NAME[t.name]} from ${say(was)} to ${say(t.value)}`}, from ${t.day === today ? 'today' : day(t.day, c)}.${t.name === 'ftp' || t.name === 'heart' || t.name === 'run' || t.name === 'swim' ? ' What you’ve done since is worked out again.' : ''}`; }
  if (t.what === 'goal') return args.was ? `Change a goal from ${goalSaid(args.was as GoalSaid, c)} to ${goalSaid(t, c)}.` : `Set a goal: ${goalSaid(t, c)}.`;
  if (t.what === 'let-go') return t.of === 'goal' ? `Let a goal go: ${goalSaid(args.was as GoalSaid, c)}.` : `Remove the race “${plainly((args.was as RaceSaid).name)}” on ${raceDay(args.was as RaceSaid, c)}, from your races and your diary. Your plan is made again.`;
  if (t.what === 'race') {
    const had = args.was as RaceSaid | null; if (!had) return `Add the race “${plainly(t.name)}” on ${raceDay(t, c)}, to your races and your diary. It’s ${RACE[t.kind]}${t.matters ? `, and ${MATTERS[t.matters]}` : ''}.${t.time ? ` You’d like to take ${clockTime(t.time)}.` : ''} Your plan is made again.`;
    const said = [t.name !== had.name && `its name to “${plainly(t.name)}”`, raceDay(t, c) !== raceDay(had, c) && `when it is, from ${raceDay(had, c)} to ${raceDay(t, c)}`, t.kind !== had.kind && `what it is, from ${RACE[had.kind]} to ${RACE[t.kind]}`, t.matters !== had.matters && `how much it matters, ${had.matters ? `from ${MATTERS[had.matters]} ` : ''}to ${t.matters ? MATTERS[t.matters] : 'whatever InFlite makes of it'}`, t.time !== had.time && (t.time ? `how long you’d like to take, ${had.time ? `from ${clockTime(had.time)} ` : ''}to ${clockTime(t.time)}` : 'how long you’d like to take, to nothing')].filter((x) => x !== false) as string[];
    return `Change the race “${plainly(had.name)}”: ${said.join('; ')}. Your plan is made again.`;
  }
  const was = args.was as { days?: number[]; aim?: keyof typeof AIM; level?: keyof typeof LEVEL }, days = t.days?.flatMap((m, i) => m === was.days![i] ? [] : [`${DAYS[i]} from ${time(was.days![i]!)} to ${time(m)}`]);
  return `Change what your training plan goes by, and make it again. ${[days?.length && `Time to train: ${listOf(days)}.`, t.aim && `What it leans towards: from “${AIM[was.aim!]}” to “${AIM[t.aim]}”.`, t.level && `How much you train now: from “${LEVEL[was.level!]}” to “${LEVEL[t.level]}”.`].filter(Boolean).join(' ')}`;
});
