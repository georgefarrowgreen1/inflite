// Library for an app at 13 (./here.ts shelf13): its seven pages in one paper (./parts-shelf.ts), out of what ./shelf.tsx has asked for. Nothing's asked for here, made up or worked out twice: a letter's line is the
// inbox's own, what's left of the month is Money's, and what isn't known isn't there. What All says of a page is what that page says. Pure.
import type { AnswerOf, ItemData } from '@inflite/contract';
import { sortOf } from '../parts/facts.ts';
import { hrefOf, glyphOf } from '../parts/kinds.ts';
import { boxHref, plain, shortName, siteIn, unreadLeft, type Row as Letter } from '../parts/mail.ts';
import { plainOf, withoutInside } from '../parts/note.ts';
import type { KeptFile } from '../parts/room-parts.ts';
import { proved } from '../parts/talk.ts';
import { partsIn, type Trip } from '../parts/trip.ts';
import { addDays, ago, count, dateName, dayAt, dayShort, daysFrom, daysName, listOf, money, sizeName, weekdayName, within } from '../parts/words.ts';
import { ADDS } from './add-acts.ts';
import { upTo } from './bits.ts';
import { namesOf } from './library-look.ts';
import { SEALED, type Kept } from './library-paper.ts';
import { LOCKED, lockedSaid, openAct } from './locks.ts';
import { leftBy } from './money-paper.ts';
import type { Act, Paper, Part } from './paper.ts';
import type { Due } from './parts-rooms.ts';
import { SHELF_IDS, type ShelfAll, type ShelfDoor, type ShelfFace, type ShelfFiles, type ShelfId, type ShelfLists, type ShelfMail, type ShelfMoney, type ShelfNotes, type ShelfParts, type ShelfPurse, type ShelfTrips } from './parts-shelf.ts';
import { shares } from './purse-paper.ts';
import { clip, headline, monthLine, postRow, type PostIn, type PurseIn } from './rooms-paper.ts';
import { hush, hushed, hushIn } from './shelf-hush.ts';
import { tripLine, tripStops } from './shelf-trip.ts';
import { endsOf, spaceOf, type Room } from './space-sums.ts';

/** What one of the pages is out of: what's there, nothing (and whether that's because it couldn't be read, or has never been read here and there's no connection), or not known yet. */
export type Known<T> = { is: T } | { none: 'empty' | 'lost' | 'away' | 'hidden' | /** on this iPhone, till it's opened (./locks.ts) */ 'locked' } | null;
/** One of what's kept, as it's listed. */
export type Thing = Kept & { updated: string };
type Checks = NonNullable<ItemData['document']['checks']>;
export interface MailIn extends PostIn { /** unread, in the half that isn't from people */ updates: number; /** what's in some of them, where it's been read here */ words: ReadonlyMap<string, string>; /** those that have been answered from here since they came: they're read, whatever the inbox last said */ answered: ReadonlySet<string> }
export interface MoneyIn extends PurseIn { /** the month a day at a time, and where it went, where that's known (`monthOf`) */ month: MonthOf | null; /** what pays the first of its bills from here, in Money's own words */ pay?: string;
  /** (only from its sums, ./purse-paper.ts: then `days`, `last`, `zero` and each bill's `at` are its own, and `month` is null) what's after it at the end of All's heading */ unit?: 'left' | 'over'; about?: string; spent?: ShelfMoney['spent']; /** what can be gone into, for an app that has it */ more?: ShelfPurse; /** (for one that hasn't) what would bring it up to date, said before its picture */ nudge?: Part }
export interface FileLook { mime?: string; size?: number; pic?: string; /** when it came, for what's kept (./shelf-kept.ts) */ created?: string }
export interface FilesIn { items: Thing[]; looks: ReadonlyMap<string, FileLook>; /** what's in a folder, by its id, once it's been opened to see */ inside: ReadonlyMap<string, Thing[]>;
  /** every file this device has, whichever folder it's in, and what those are called: not there till it's known to have them all, and then what runs out is by what was said of it, and not by the words in a list */ all?: { files: KeptFile[]; folders: ReadonlyMap<string, string> }; /** what they have room for, for an app that draws it */ room?: Room }
export interface NotesIn { items: Thing[]; /** what's in each that's been read here; and of the sealed ones, only those that are open here */ words: ReadonlyMap<string, Pick<ItemData['document'], 'body' | 'checks'>> }
export interface ListIn { x: Thing; /** its own lines, once it's been read */ checks?: Checks; /** to-dos that are on it as well, where they're known: `todosOf` */ todos?: { done: number; left: number } }
export interface ListsIn { /** in the order they had as Library opened */ items: ListIn[]; /** ticked since they came, so it's still there: `<list>:<line>` */ held: ReadonlySet<string>; may: (space: string) => boolean }
export interface TripsIn { items: { x: Thing; trip?: Trip }[]; /** what's to pack for each, by the trip's id */ packs: ReadonlyMap<string, Checks> }
export interface ShelfIn {
  guest: boolean; /** whether Mail's theirs at all */ mail: boolean; /** over every page */ notes: Part[]; /** on All and on Files, before their picture */ now: Part[]; now_: number; today: string; zone: string;
  post: Known<MailIn>; purse: Known<MoneyIn>; files: Known<FilesIn>; jots: Known<NotesIn>; lists: Known<ListsIn>; trips: Known<TripsIn>; pinned: Thing[]; /** there's something in Money, though nothing this month */ banked?: boolean; /** what those that are sealed are called, where they're open here */ opened: ReadonlyMap<string, { title: string }>;
}

/* ---- small things that are the same on several of them ---- */
export const TITLE = 120, FILES = 10, JOTS = 6, LISTS = 5, TOP = 6;
const SAID = 140, LETTER = 280, NOTE = 700, FACES = 5, LETTERS = 12, FOLDERS = 3, ENDS = 6, TICKS = 12, ROWS = 5, BILLS = 6, LAST = 3, NAME = 14;
const go = (id: string, label: string, href?: string): Act => ({ id, label, kind: 'go', ...(href ? { href } : {}) });
/** What's said of it is who it's shared with, and then nothing else is: not when a trip is, for one. */
const isShared = (x: Thing) => /^Shared with/.test(x.detail ?? '');
export const byNewest = (a: Thing, b: Thing) => b.updated.localeCompare(a.updated);
const named = (x: Kept, o: ShelfIn, sealed = SEALED) => clip(x.sealed ? o.opened.get(x.id)?.title || sealed : x.title || 'Untitled', TITLE) || 'Untitled';
/** Under a face, where there's little room: “40 min ago”, “08:12”, “Yesterday”, and then “18 Dec”. */
export function agoFew(at: string | number, now: number, zone: string): string { const s = ago(at, now, zone), day = dayAt(zone, at), n = daysFrom(day, dayAt(zone, now)); return n > 1 || n < -1 ? dateName(day, dayAt(zone, now)).replace(/^(\d+ [A-Z][a-z]{2})[a-z]*/, '$1') : s; }
const isBetween = (n: number) => Math.min(1, Math.max(0, n)), three = (n: number) => Math.round(isBetween(n) * 1000) / 1000;

/* ---- + ---- */
const FIRST: Partial<Record<ShelfId, string[]>> = { files: ['add:files', 'add:folder'], notes: ['add:note'], lists: ['add:list'], trips: ['add:trip'] }, OWN: Partial<Record<ShelfId, Act[]>> = { mail: [{ id: 'add:email', label: 'Email', glyph: 'mail', href: '/mail/new' }], money: [{ id: 'add:bill', label: 'Bill', glyph: 'money' }, { id: 'add:payment', label: 'Payment', glyph: 'plus' }] };
/** What + offers on one of them: always a menu, that page's own first and then the rest in their order. */
export function addOn(at: ShelfId, guest: boolean): Act {
  const all: Act[] = [...ADDS.filter((x) => !guest || x.id !== 'files').map((x) => ({ id: `add:${x.id}`, label: x.label, glyph: x.glyph })), ...(guest ? [] : [{ id: 'add:folder', label: 'Folder', glyph: 'folder' }])], first = (FIRST[at] ?? []).flatMap((id) => all.filter((a) => a.id === id));
  return { id: 'add', label: 'Add', glyph: 'plus', acts: [...OWN[at] ?? [], ...first, ...all.filter((a) => !first.includes(a))] };
}

/* ---- dates that are only words by the time they're here ---- */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The last day that's named in a line (“18 to 20 December”, “Expires in March”, “Expires tomorrow”), so that those can be put in order. Where no year's said it's the nearest there is to today, and what expires is still to come. */
export function dayIn(said: string | undefined, today: string): string | undefined {
  if (!said) return; const soon = /\b(today|tomorrow|yesterday)\b/i.exec(said)?.[1]?.toLowerCase(); if (soon) return addDays(today, { today: 0, tomorrow: 1, yesterday: -1 }[soon]!);
  const week = /\bon ([A-Z][a-z]+day)\b/.exec(said)?.[1]; if (week) return Array.from({ length: 7 }, (_, i) => addDays(today, i)).find((d) => weekdayName(d) === week);
  const all = [...said.matchAll(/(?:\b(\d{1,2}) )?\b(January|February|March|April|May|June|July|August|September|October|November|December)\b(?: (\d{4})\b)?/g)], m = all.at(-1); if (!m) return;
  const on = (year: number) => `${year}-${String(MONTHS.indexOf(m[2]!) + 1).padStart(2, '0')}-${(m[1] ?? '1').padStart(2, '0')}`, here = Number(today.slice(0, 4)); if (m[3]) return on(Number(m[3]));
  const ahead = /^Expires/.test(said), gone = /^Expired/.test(said), all3 = [here - 1, here, here + 1].map(on);
  return (ahead ? all3.filter((d) => daysFrom(today, d) > -31) : gone ? all3.filter((d) => d <= today) : all3).sort((a, b) => Math.abs(daysFrom(today, a)) - Math.abs(daysFrom(today, b)))[0];
}

/* ---- the month ---- */
export interface MonthOf { days: ShelfMoney['days']; last?: number; zero?: number; /** where each bill's day is along it */ at: ReadonlyMap<string, number>; spent?: ShelfMoney['spent'] }
export interface MonthIn {
  today: string; long: number; currency: string; /** what the month comes to, which all of it has to add up to */ in: number; out: number; /** still to pay this month, in the same currency */ bills: { id: string; day: string; amount: number }[];
  /** as Money has it, of all there is (`month.by`); or, of an InFlite that doesn't say, what `byOf` makes of the last payments */ days: { on: string; in: number; out: number; most?: { title: string; amount: number } }[]; sorts: { name: string; out: number }[];
}
/** The same two, put together from the payments there are: all of the month only where there aren't more of them than are sent, which is for `monthOf` to see. */
export function byOf(all: { day?: string; amount: number; title: string; category?: string }[], today: string): Pick<MonthIn, 'days' | 'sorts'> {
  const days = new Map<string, MonthIn['days'][number]>(), sorts = new Map<string, number>();
  for (const x of all) { if (!x.day?.startsWith(today.slice(0, 7))) continue; const d = days.get(x.day) ?? { on: x.day, in: 0, out: 0 }; if (x.amount > 0) d.in += x.amount; else d.out -= x.amount; if (-x.amount > (d.most?.amount ?? 0)) d.most = { title: x.title, amount: -x.amount }; days.set(x.day, d); const sort = x.category?.trim(); if (sort && x.amount < 0) sorts.set(sort, (sorts.get(sort) ?? 0) - x.amount); }
  return { days: [...days.values()], sorts: [...sorts].map(([name, out]) => ({ name, out })) };
}
/** The month as Money says it, a day at a time, in the one currency what's left is in: it has every other in it as well, and one of those may have more payments in it. Undefined: an InFlite that doesn't say, or it's of another month. */
export const inBy = (by: AnswerOf<'money.get'>['month']['by'], month: string, currency: string): Pick<MonthIn, 'days' | 'sorts'> | undefined => by?.month !== month ? undefined : { days: by.days.filter((d) => d.currency === currency), sorts: by.sorts.filter((s) => s.currency === currency) };
/** The month as its line and its strip. Neither is there unless it's all of the month: what came in and what went out each come to what Money says they do. */
export function monthOf(o: MonthIn): MonthOf | null {
  const sum = (k: 'in' | 'out') => o.days.reduce((n, d) => n + d[k], 0); if (sum('in') !== o.in || sum('out') !== o.out) return null; const { today } = o, cash = (n: number) => money(n, o.currency), days = leftBy(o.days.map((d) => ({ day: d.on, amount: d.in - d.out })), today, o.in - o.out), line = monthLine({ days, bills: o.bills, long: o.long, month: today.slice(0, 7) }), spent = spentOf(o.sorts, o.out, cash);
  return { days: !line ? [] : days.map((d, i) => { const most = o.days.find((x) => x.on === d.on)?.most, after = `${cash(d.value)} left`, on = dateName(d.on, today); return { label: most ? `${on}, ${after}` : on, value: most ? `${clip(most.title, 60)} ${cash(most.amount)}` : after, part: line.parts[i]! }; }),
    ...(line ? { last: line.last, ...(line.zero === undefined ? {} : { zero: line.zero }) } : {}), at: new Map(!line ? [] : o.bills.flatMap((b) => { const at = b.day >= today ? line.at(b.day) : undefined; return at === undefined ? [] : [[b.id, at] as const]; })), ...(spent ? { spent } : {}) };
}
/** Where it went: the three largest, and the rest of all that went out. Not there where less than half of it's sorted, as then it says nothing. */
function spentOf(sorts: MonthIn['sorts'], out: number, cash: (n: number) => string): ShelfMoney['spent'] {
  // (one that's called Other is what's left over, as what has no name is; and the same name written two ways is one)
  const by = new Map<string, { label: string; out: number }>(); for (const s of sorts) { const label = clip(s.name, 40), id = label.toLowerCase(); if (!id || id === 'other') continue; const had = by.get(id); if (had) had.out += s.out; else by.set(id, { label, out: s.out }); }
  const all = [...by].map(([id, x]) => ({ id, ...x })).filter((x) => x.out > 0).sort((a, b) => b.out - a.out), known = all.reduce((n, x) => n + x.out, 0); if (!out || known > out || known * 2 < out) return;
  const top = all.slice(0, LAST), rest = out - top.reduce((n, x) => n + x.out, 0), rows = [...top, ...(rest ? [{ id: 'other', label: 'Other', out: rest }] : [])]; if (rows.length < 2) return;
  const parts = shares(rows.map((x) => x.out)); return rows.map((x, i) => ({ id: x.id, label: x.label, value: cash(x.out), part: parts[i]! }));
}
function moneyOf(m: MoneyIn): ShelfMoney {
  const says = m.says ?? (m.over ? 'more out than in' : 'left this month'), own = m.unit ? m : undefined, k = own ?? m.month, spent = own ? own.spent : m.month?.spent, bills: Due[] = m.bills.map(({ at: its, ...b }) => { const at = own ? its : m.month?.at.get(b.id); return { ...b, title: clip(b.title, TITLE), ...(at === undefined ? {} : { at }) }; });
  return { value: m.value, says, about: m.about ?? `${m.value} ${m.says ?? (m.over ? 'more out than in so far this month' : 'left this month')}`, days: k?.days ?? [], long: m.long, ...(k?.last === undefined ? {} : { last: k.last }), ...(k?.zero === undefined ? {} : { zero: k.zero }), bills: [...bills.filter((b) => b.late), ...bills.filter((b) => !b.late)].slice(0, BILLS), ...(spent ? { spent } : {}), ...(m.more ? { more: m.more } : {}) };
}

/* ---- letters ---- */
/** One the guard can't say who it's from, or that's from somebody they've never heard from: what's wrong with it is said, and nobody's named. */
export const isOdd = (r: Letter) => !!r.wary || !!r.stranger || !proved(r), firstOf = (r: Letter) => clip(shortName({ name: r.from, address: r.address }), NAME), isRead = (r: Letter, m: MailIn) => !r.unread || m.answered.has(r.id);
/** How many are new, of all there are and not only those listed. What's listed and isn't in `rows` has been put away from here, or is on its way to be, though InFlite may not have been told. */
export const newLeft = (split: { people: number; updates: number } | null | undefined, listed: Letter[], rows: Letter[], moving: Parameters<typeof unreadLeft>[2], now: number): number => { const here = new Set(rows.map((r) => r.id)), n = rows.filter((r) => r.unread).length; return split ? Math.max(n, unreadLeft(split, listed, [...moving, ...listed.filter((r) => !here.has(r.id)).map((r) => ({ thread: r.id, body: { box: 'archive' as const } }))], now).people) : n; };
/** The letters as they stand now, with those they've answered from here among what's been read. */
function lettersOf(m: MailIn) { const rows = m.rows.map((r) => isRead(r, m) && r.unread ? { ...r, unread: false } : r), done = m.rows.filter((r) => r.unread && m.answered.has(r.id)).length; return { rows, unread: Math.max(0, m.unread - done), ask: m.ask && !m.answered.has(m.ask.row.id) ? m.ask : null }; }
const oneLine = (s: string) => plain(s.replace(/\s+/g, ' ').trim());
function faceOf(r: Letter, m: MailIn, quiet: boolean): ShelfFace {
  const ask = m.ask?.row.id === r.id && !m.answered.has(r.id) ? m.ask : null, row = postRow(r, m), odd = isOdd(r), name = !odd ? firstOf(r) : r.stranger && !r.wary && proved(r) ? 'Somebody new' : clip(r.wary ? siteIn(r.address) : plain(r.address) || 'Unproved', NAME), subject = plain(r.subject) || 'No subject';
  return { id: row.id, face: odd ? { id: r.id, name: '?' } : row.face, name, time: agoFew(r.at, m.now, m.zone), title: clip(ask ? `${name} needs an answer` : odd ? name === 'Somebody new' ? 'Somebody new has written' : `${r.wary ? 'Not who it says' : 'Unverified'}: ${subject}` : quiet ? `${name}’s last letter` : `${name} has written`, TITLE),
    says: clip(oneLine(m.words.get(r.id) ?? '') || plain(r.preview), LETTER) || clip(subject, LETTER), ...(ask?.then ? { then: clip(ask.then, SAID) } : {}), ...(ask ? { asks: true as const } : {}), href: row.href, acts: ask?.acts.length ? ask.acts : [{ id: `open:${r.id}`, label: 'Open it', href: row.href }] };
}
/** Which of them are faces: the one that wants an answer, then what's unread; and where there's nothing of either, the last who wrote. */
export function facesOf(m: MailIn): Letter[] {
  const { rows, ask } = lettersOf(m), from = new Set<string>(), who = (r: Letter) => { const a = r.address.toLowerCase(); return !from.has(a) && !!from.add(a); }, fresh = [...(ask ? [rows.find((r) => r.id === ask.row.id) ?? ask.row] : []), ...rows.filter((r) => r.unread && r.id !== ask?.row.id)]; return fresh.length ? fresh.slice(0, FACES) : rows.filter(who).slice(0, LAST);
}
function mailOf(all: MailIn): ShelfMail | null {
  const { rows, unread, ask } = lettersOf(all), m: MailIn = { ...all, rows, unread, ask }; if (!rows.length) return null; const last = facesOf(all), top = new Set(last.map((r) => r.id)), quiet = !unread && !ask;
  return { faces: last.map((r) => faceOf(r, m, !r.unread)), unread, ...(quiet ? { quiet: { title: 'Nothing new', text: last.length > 1 ? 'These were the last to write.' : 'This was the last to come.' } } : {}), rows: rows.filter((r) => !top.has(r.id)).slice(0, LETTERS).map((r) => { const x = postRow(r, m); return { ...x, name: clip(x.name, TITLE), says: clip(x.says, SAID) || 'No subject' }; }) };
}
/** Who's written, for All: first names, only of those that are proved, and whether there are any besides. */
function fromOf(m: MailIn): string {
  const { rows, unread } = lettersOf(m), names = [...new Set(namesOf(rows, 3).map((n) => clip(plain(n).split(' ')[0]!, 24)))], news = rows.filter((r) => r.unread), all = names.length < 3 && unread === news.length && news.every((r) => !isOdd(r) && !r.from.includes('@')), some = names.slice(0, 2);
  return !some.length ? '' : all ? listOf(some) : `${some.join(', ')} and others`;
}

/* ---- files ---- */
/** What it is and how big, in as few words as that takes: “Photo, 2.1 MB”. */
export function fileIs(x: Pick<Thing, 'title' | 'detail'>, look: FileLook | undefined): Pick<ShelfFiles['items'][number], 'is' | 'sort'> {
  const name = sortOf(look?.mime, x.title), mime = look?.mime ?? '', photo = /^image\/(jpe?g|hei[cf]|avif)/.test(mime), picture = mime ? mime.startsWith('image/') : /\.(jpe?g|png|gif|webp|avif|heic|heif)$/i.test(x.title), is = [look || name !== 'File' ? photo ? 'Photo' : picture && !mime ? 'Picture' : name : '', look?.size !== undefined ? sizeName(look.size) : /^[\d.]+ (?:bytes?|[KMG]B)$/.test(x.detail ?? '') ? x.detail : ''].filter(Boolean).join(', ');
  return { sort: picture ? 'picture' : name === 'PDF' || name === 'Text' || /^(?:DOCX?|ODT|RTF|PAGES|PDF|TXT|MD) file$/.test(name) || /(?:word|opendocument\.text|rtf)/.test(mime) ? 'paper' : 'other', ...(is ? { is } : {}) };
}
/** A few letters for one in a folder: “PDF”. */
const lettersFor = (x: Thing, look: FileLook | undefined): { pic?: string; is?: string } => { if (x.kind !== 'file') return x.kind === 'note' ? { is: 'Note' } : x.kind === 'list' ? { is: 'List' } : {}; const { sort } = fileIs(x, look), name = sortOf(look?.mime, x.title); return look?.pic && sort === 'picture' ? { pic: look.pic } : name === 'File' ? {} : { is: name.replace(/ file$/, '') }; };
/** The covers: what's in no folder, newest first, but for what's sealed. */
export const coversOf = (all: Thing[]): Thing[] => all.filter((x) => x.kind === 'file' && !x.sealed).sort(byNewest).slice(0, FILES);
export const foldersOf = (all: Thing[]): Thing[] => all.filter((x) => x.kind === 'folder').sort(byNewest).slice(0, FOLDERS);
function filesOf(f: FilesIn, o: ShelfIn): { got: ShelfFiles | null; ends: ShelfFiles['ends']; folders: ShelfFiles['folders']; any: boolean } {
  const folders = foldersOf(f.items), runs = [...f.items.map((x) => ({ x, in: '' })), ...folders.flatMap((d) => (f.inside.get(d.id) ?? []).map((x) => ({ x, in: named(d, o, 'Sealed folder') })))].filter(({ x }) => !x.sealed && x.kind !== 'folder' && /^Expire/.test(x.detail ?? ''));
  const called = new Map(folders.map((d) => [d.id, named(d, o, 'Sealed folder')])), ends = f.all ? endsOf(f.all.files, { today: o.today, inside: (id) => called.get(id) ?? f.all!.folders.get(id), href: (id) => hrefOf({ id, type: 'document', kind: 'file' }) }) : [...new Map(runs.map((r) => [r.x.id, r])).values()].map((r) => ({ ...r, on: dayIn(r.x.detail, o.today) ?? '9' })).sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : 0).slice(0, ENDS).map(({ x, in: at }) => ({ id: x.id, title: named(x, o), says: clip(`${x.detail}${at ? `, in ${at}` : ''}`, SAID), href: hrefOf(x) }));
  const items = coversOf(f.items), few = !o.guest && items.length < 3, had = folders.map((d) => { const two = f.inside.get(d.id)?.slice(0, 2).map((x) => lettersFor(x, f.looks.get(x.id))); return { id: d.id, title: named(d, o, 'Sealed folder'), says: d.detail || 'Folder', href: hrefOf(d), ...(two ? { two } : {}) }; });
  return { ends, folders: had, any: f.items.length > 0, got: !items.length ? null : { items: items.map((x) => { const look = f.looks.get(x.id), its = fileIs(x, look); return { id: x.id, title: named(x, o), when: ago(x.updated, o.now_, o.zone), ...(its.is ? { is: its.is } : {}), glyph: its.sort === 'picture' ? 'picture' : glyphOf(x), ...(look?.pic && its.sort === 'picture' ? { pic: look.pic } : {}), sort: its.sort, href: hrefOf(x) }; }), ends, folders: had, ...(few ? { act: go('add:files', 'Scan or add') } : {}), ...(f.room && !o.guest ? { space: spaceOf(f.all?.files, f.room) } : {}) } };
}

/* ---- notes ---- */
const PAGE = 20_000, linesIn = (d: Pick<ItemData['document'], 'body' | 'checks'>, hidden: boolean): string[] => { const own = plainOf(withoutInside(d.body ?? '').slice(0, PAGE)); return [...(hidden ? hush(own, (d.body?.length ?? 0) > PAGE) : own).split('\n'), ...(d.checks ?? []).filter((c) => !c.done).map((c) => c.text)].map((l) => l.trim()).filter(Boolean); };
/** As much of it as there's room for with its lines as they are, or all on one. */
const wordsOf = (d: Pick<ItemData['document'], 'body' | 'checks'>, most: number, hidden: boolean) => { const s = linesIn(d, hidden).join('\n').replace(/[^\S\n]+/g, ' '); return s.length > most ? `${upTo(s, most - 1).trimEnd()}…` : s; }, onOne = (d: Pick<ItemData['document'], 'body' | 'checks'>, hidden: boolean) => clip(linesIn(d, hidden).slice(0, 12).reduce((s, l) => !s ? l : `${s}${/[.,;:!?…]$/.test(s) ? ' ' : ', '}${l}`, ''), SAID);
export const jotsOf = (all: Thing[]): Thing[] => [...all].sort(byNewest).slice(0, JOTS);
function notesOf(n: NotesIn, o: ShelfIn): ShelfNotes | null {
  const items = jotsOf(n.items).map((x, i): ShelfNotes['items'][number] => {
    const at = { id: x.id, when: ago(x.updated, o.now_, o.zone), href: hrefOf(x) }; if (x.sealed && !o.opened.has(x.id)) return { ...at, title: SEALED, sealed: true, shut: true };
    // (until it's been read here there's the line of it that's in the list; and that one runs out is said wherever there's a line for it)
    const its = n.words.get(x.id), detail = x.sealed || isShared(x) ? undefined : x.detail, words = i && /^Expire/.test(detail ?? '') || !its ? clip(detail ?? '', SAID) : i ? onOne(its, isHidden(o)) : wordsOf(its, NOTE, isHidden(o)); return { ...at, title: named(x, o), ...(words ? { words } : {}), ...(x.sealed ? { sealed: true as const } : {}) };
  });
  return !items.length ? null : { items, ...(items[0]!.shut ? { act: go('unlock', 'Open your sealed notes') } : {}) };
}

/* ---- lists ---- */
/** Which list the bar and All go by: the newest of them with something left, or the first where they're all done. One that's sealed is neither, unless it's all there is. */
export const listNow = (lists: (Pick<ShelfLists['lists'][number], 'done' | 'of'> & { sealed?: true })[]): number => { const left = lists.findIndex((l) => l.done < l.of), done = lists.findIndex((l) => l.of > 0), own = lists.findIndex((l) => !l.sealed); return left >= 0 ? left : done >= 0 ? done : Math.max(0, own); };
/** How many of a list are done and left by the line under its name, where that's what it says: “8 of 14 done”. All done says no more than that. */
const saidOf = (detail: string | undefined): { done?: number; left: number } | null => { const m = /^(\d+) of (\d+) done$/.exec(detail ?? ''); return m ? { done: Number(m[1]), left: Number(m[2]) - Number(m[1]) } : detail === 'All done' ? { left: 0 } : null; };
/** The to-dos that are on a list as well as its own lines: what it says of itself, less those. Null where the two aren't of the same moment. */
export function todosOf(detail: string | undefined, checks: Checks): { done: number; left: number } | null {
  const said = saidOf(detail), done = checks.filter((c) => c.done).length, left = checks.length - done; if (!said) return { done: 0, left: 0 }; const n = { done: (said.done ?? done) - done, left: said.left - left }; return n.done < 0 || n.left < 0 ? null : n;
}
function listOne(l: ListIn, o: ShelfIn, all: ListsIn): ShelfLists['lists'][number] {
  const { x } = l, at = { id: x.id, title: named(x, o, 'Sealed list'), href: hrefOf(x) }; if (x.sealed) return { ...at, done: 0, of: 0, says: 'Only your devices can open this', left: 'Sealed', sealed: true, items: [] };
  const checks = l.checks, said = saidOf(x.detail), ticked = checks?.filter((c) => c.done).length ?? 0, todos = l.todos ?? { done: 0, left: 0 }, left = checks ? checks.length - ticked + todos.left : said?.left ?? 0, done = checks ? ticked + todos.done : said ? said.done ?? 1 : 0, of = done + left, ends = /^Expire/.test(x.detail ?? '') ? x.detail! : '', /* (one with words and nothing to tick has the first of them under its name; one with neither may say who it's shared with) */ own = ends || said ? '' : clip(x.detail ?? '', SAID), empty = !ends && (!own || isShared(x));
  const shown = (checks ?? []).filter((c) => c.text.trim() && (!c.done || all.held.has(`${x.id}:${c.id}`))).slice(0, TICKS), lines = checks ? left - todos.left - shown.filter((c) => !c.done).length : 0, more = checks ? [lines ? `${lines} more` : '', todos.left ? count(todos.left, 'to-do') : ''].filter(Boolean).join(' and ') : '', off = !all.may(x.space);
  return { ...at, done, of, says: of ? [left ? `${done} of ${of} done` : 'All done', ends.replace(/^E/, 'e')].filter(Boolean).join(', ') : ends || own || 'Nothing on it yet', left: of ? left ? `${left} left` : 'Done' : empty ? 'Empty' : 'List', items: shown.map((c) => ({ id: `tick:${x.id}:${c.id}`, text: clip(c.text, TITLE), on: c.done, ...(off ? { off: true as const } : {}) })), ...(more ? { more: `and ${more}` } : {}) };
}
function listsOf(all: ListsIn, o: ShelfIn): ShelfLists | null { const lists = all.items.slice(0, LISTS).map((l) => listOne(l, o, all)); return lists.length ? { now: listNow(lists), lists } : null; }

/* ---- trips ---- */
type Day = Pick<ShelfIn, 'today' | 'zone'>;
/** The last day in the line under a trip's name, where that says when it is. (It may be a place, and there's a town called March) */
const saidDay = (x: Thing, today: string) => !isShared(x) && /\b\d{1,2} [A-Z][a-z]+(?: \d{4})?$/.test(x.detail ?? '') ? dayIn(x.detail, today) : undefined;
/** When it is isn't known until it's been read: what's said of one that's shared is who with. */
export const isUntold = ({ x, trip }: TripsIn['items'][number]): boolean => !trip && isShared(x);
/** Its first day and its last, by its own dates and by what's booked; or, of one that isn't here to be read, the last there is in the line under its name. */
function spanOf({ x, trip: t }: TripsIn['items'][number], o: Day): { first: string; last: string } | null {
  if (!t) { const day = saidDay(x, o.today); return day ? { first: day, last: day } : null; }
  const all = [t.allDay, t.allDayUntil, t.starts && dayAt(o.zone, t.starts), t.ends && dayAt(o.zone, Date.parse(t.ends) - 1), ...partsIn(t).flatMap((p) => [p.starts, ...(p.ends ? [p.ends] : [])]).map((at) => dayAt(o.zone, at))].filter((d): d is string => !!d).sort(); return all.length ? { first: all[0]!, last: all.at(-1)! } : null;
}
/** Which trips to ask for first, where there are many: those that say they're over last, and before them the soonest, for one that's shared says who with and not when. */
export function tripsFirst(all: Thing[], today: string): Thing[] { const of = (x: Thing) => { const d = saidDay(x, today); return !d ? '1' : d < today ? `2${daysFrom(d, today).toString().padStart(6, '0')}` : `0${d}`; }, sure = all.filter((x) => of(x)[0] === '0').sort((a, b) => of(a).localeCompare(of(b))), two = sure.slice(0, 2); return [...two, ...all.filter((x) => of(x)[0] === '1'), ...sure.slice(2), ...all.filter((x) => of(x)[0] === '2').sort((a, b) => of(a).localeCompare(of(b)))]; }
/** Those that aren't over, the soonest first and then what has no date; and those that are, the last of them first. `untold`: it isn't known which of the two they are, so they're in neither. */
export function tripsBy(all: TripsIn['items'], o: Day) {
  const own = all.map((t) => ({ ...t, on: spanOf(t, o) })), dated = own.filter((t) => t.on && t.on.last >= o.today).sort((a, b) => a.on!.first.localeCompare(b.on!.first) || a.on!.last.localeCompare(b.on!.last));
  return { ahead: [...dated, ...own.filter((t) => !t.on && !isUntold(t))], untold: own.filter(isUntold), over: own.filter((t) => t.on && t.on.last < o.today).sort((a, b) => b.on!.last.localeCompare(a.on!.last)) };
}
function tripsOf(all: TripsIn, o: ShelfIn): { got: ShelfTrips | null; over: ShelfTrips['rows']; /** there are some that aren't known to be ahead or over */ untold: boolean } {
  const { today } = o, { ahead, over, untold: some } = tripsBy(all.items, o), untold = some.length > 0;
  // (one with no dates may say where it is, if its name doesn't)
  const undated = (t: Trip) => { const place = clip(t.data.place ?? '', TITLE); return [place && !t.title.toLowerCase().includes(place.toLowerCase()) ? place : '', 'No dates yet'].filter(Boolean).join('. '); };
  const when = (t: typeof ahead[number]) => t.trip ? t.on ? daysName(t.on.first, t.on.last, today) : undated(t.trip) : clip(t.x.detail ?? '', SAID) || 'Not here yet', row = (t: typeof ahead[number]) => ({ id: t.x.id, title: named(t.x, o), text: when(t), href: hrefOf(t.x) }), next = ahead[0], gone = over.map(row); if (!next) return { got: null, over: gone.slice(0, ROWS), untold };
  const { x, trip, on } = next, name = named(x, o), href = hrefOf(x), n = on ? daysFrom(today, on.first) : 0, called = clip(name, 40), figure = !on || !trip ? {} : n > 0 ? { value: n.toLocaleString('en-GB'), unit: `${n === 1 ? 'day' : 'days'} to ${called}` } : n === 0 ? { value: 'Today', unit: `to ${called}` } : { value: `Day ${1 - n}`, unit: `in ${called}` };
  const shared = trip && isShared(x) ? x.detail! : '', text = clip([when(next), shared].filter(Boolean).join('. '), SAID), line = trip ? tripLine(tripStops(trip, o.zone, today), on && n <= 0 ? o.now_ : undefined) : { stops: [] }, pack = all.packs.get(x.id) ?? [], done = pack.filter((c) => c.done).length;
  return { over: gone.slice(0, ROWS), untold, got: { ...figure, text, name, href, ...line, stops: line.stops.map((s) => ({ ...s, title: clip(s.title, TITLE) || 'Booked', ...(s.text ? { text: clip(s.text, SAID) } : {}) })), ...(pack.length ? { pack: { done, of: pack.length, says: done === pack.length ? 'All packed' : `${done} of ${pack.length} packed`, href } } : {}), rows: [...ahead.slice(1).map(row), ...gone].slice(0, ROWS) } };
}

/* ---- where there's nothing, and the rows at the foot ---- */
type None = NonNullable<ShelfParts['none']>;
export const LABEL: Record<ShelfId, string> = { all: 'All', mail: 'Mail', money: 'Money', files: 'Files', notes: 'Notes', lists: 'Lists', trips: 'Trips' }, YOURS = (id: ShelfId) => id === 'mail' ? 'letters' : id;
const EMPTY: Record<Exclude<ShelfId, 'all'>, [title: string, text: string, act: Act]> = {
  mail: ['No letters yet', 'What’s sent to you comes here.', go('add:email', 'Write an email', '/mail/new')], money: ['Nothing in Money yet', 'A bill is a good place to begin.', go('add:bill', 'Add a bill')], files: ['No files yet', 'A scan, a photo or a PDF.', go('add:files', 'Scan or add')],
  notes: ['No notes yet', 'Anything you’d write down.', go('add:note', 'Write one')], lists: ['No lists yet', 'Shopping, packing, what’s left to do.', go('add:list', 'Make one')], trips: ['No trips yet', 'Where you’re going, and what’s booked.', go('add:trip', 'Plan one')],
};
const HIDDEN: None = { title: 'Money’s hidden', text: 'It’s turned off for your days, so it’s left out here too.', acts: [go('open:money', 'Open Money', '/money')] };
function noneOf(id: Exclude<ShelfId, 'all'>, why: 'empty' | 'lost' | 'away' | 'hidden' | 'locked', guest: boolean): None {
  if (why === 'locked' && (id === 'mail' || id === 'money')) return { title: LOCKED[id], acts: [openAct(id)] };
  if (why === 'hidden') return HIDDEN; if (why === 'lost') return { title: `Your ${YOURS(id)} couldn’t be read`, acts: [go('again', 'Try again')] };
  if (why === 'away') return { title: `Your ${id} ${id === 'mail' || id === 'money' ? 'needs' : 'need'} a connection`, text: 'It’s here as soon as you’re online.' }; const [title, text, act] = EMPTY[id]; return { title, text, ...(id === 'files' && guest ? {} : { acts: [act] }) };
}
const EVERY: ShelfDoor = { id: 'every', title: 'Everything', href: '/library?kind=all' }, ROUTES: ShelfDoor = { id: 'routes', title: 'Routes', href: '/fitness/routes' }, BIN: ShelfDoor = { id: 'bin', title: 'Bin', href: '/bin' }, allOf = (id: ShelfId, kind: string): ShelfDoor => ({ id, title: `All your ${id}`, href: `/library?kind=${kind}` });
/** The rows at the foot of each that are the same whatever's in it: ways, and nothing that's known of anybody's things. So they're all there are on one that's kept too (./shelf-kept.ts), and nothing that is known is ever to be put here. */
export const waysAt = (id: ShelfId, guest: boolean): ShelfDoor[] => ({ all: [EVERY, ROUTES, BIN], mail: [{ id: 'mail', title: 'All your mail', href: '/mail' }], money: [{ id: 'money', title: 'All of Money', href: '/money' }], files: [allOf('files', 'file'), ...(guest ? [] : [{ id: 'storage', title: 'Storage', href: '/settings/storage' }])], notes: [allOf('notes', 'note')], lists: [allOf('lists', 'list')], trips: [allOf('trips', 'trip')] })[id];

/* ---- all of it ---- */
const is = <T>(k: Known<T>): T | undefined => k && 'is' in k ? k.is : undefined, why = <T>(k: Known<T>) => k && 'none' in k ? k.none : undefined, isKnown = (k: Known<unknown>) => !!k && ('is' in k || k.none === 'empty' || k.none === 'hidden' || k.none === 'locked');
const isHidden = (o: ShelfIn) => why(o.purse) === 'hidden';
/** (with Money hidden, the words are hushed before any of them's cut to length and once more when they're all together: see ./shelf-hush.ts) */
export const shelfPaper = (o: ShelfIn): Omit<Paper, 'at'> => isHidden(o) ? hushed(paperOf(hushIn(o))) : paperOf(o);
function paperOf(o: ShelfIn): Omit<Paper, 'at'> {
  const hidden = isHidden(o), post = o.mail ? is(o.post) : undefined, purse = is(o.purse), letters = post && mailOf(post), cash = purse && moneyOf(purse), sheets = is(o.files) && filesOf(is(o.files)!, o), files = sheets?.got, jots = is(o.jots) && notesOf(is(o.jots)!, o), lists = is(o.lists) && listsOf(is(o.lists)!, o), going = is(o.trips) && tripsOf(is(o.trips)!, o), trip = going?.got;
  // (with one of them locked it's never said that all's quiet, only that it's locked)
  const shut = [...(why(o.purse) === 'locked' ? ['money' as const] : []), ...(o.mail && why(o.post) === 'locked' ? ['mail' as const] : [])];
  const kept = o.pinned.length + (sheets?.any ? 1 : 0) + (jots ? 1 : 0) + (lists ? 1 : 0) + (trip || going?.over.length || going?.untold ? 1 : 0) > 0, file = files?.items[0], fileSaid = file && `${file.title}, ${within(file.when!)}`, now = post && lettersOf(post), l = lists?.lists[lists.now], first = purse?.bills[0], due = purse?.soon && first ? first : undefined;
  // (nobody who can't be proved is named here, where there's no room to say why. What comes first is said as soon as nothing still on its way could come before it; and it's never said that all's quiet by what hasn't been read: where one of the two can't be, that's what's said)
  const ready = (!o.mail || isKnown(o.post)) && isKnown(o.purse), about = now?.ask ? 'ask' : o.mail && !o.post ? undefined : due ? 'bill' : !o.purse ? undefined : now?.unread ? 'mail' : ready ? 'quiet' : 'lost', gap: None | undefined = about === 'quiet' && shut.length ? { title: lockedSaid(shut) } : about !== 'lost' ? undefined : o.mail && !isKnown(o.post) ? noneOf('mail', why(o.post)!, o.guest) : noneOf('money', why(o.purse)!, o.guest);
  const title = !about ? undefined : gap ? gap.title : headline({ post: now && { ...post!, ...now, rows: now.rows.filter((r) => !isOdd(r)) }, purse: purse ?? null, ready });
  const one = now?.unread === 1 && now.rows.find((r) => r.unread), wrote = one && !isOdd(one) ? letters!.faces.find((f) => f.href === postRow(one, post!).href)?.says : undefined, dueId = due?.id.replace(/^bill:/, '');
  const text = about === 'ask' ? now!.ask!.says : about === 'bill' ? `${due!.amount}, ${due!.when.charAt(0).toLowerCase()}${due!.when.slice(1)}` : about === 'mail' ? wrote || (fromOf(post!) ? `From ${fromOf(post!)}` : '') : gap?.text ?? '';
  const acts: Act[] = about === 'ask' ? letters!.faces[0]!.acts : about === 'bill' ? [...(purse!.pay ? [go(`pay:${dueId}`, purse!.pay)] : []), { id: `open:${dueId}`, label: 'Open it', href: due!.href, ...(purse!.pay ? {} : { kind: 'go' as const }) }] : gap?.acts ?? [], news = about === 'bill' && letters?.unread ? letters.unread : 0;
  const all: ShelfAll = {
    ...(title ? { title: clip(title, TITLE), ...(text ? { text: clip(text, about === 'mail' ? LETTER : SAID) } : {}), ...(about === 'ask' && now!.ask!.then ? { then: clip(now!.ask!.then, SAID) } : {}), ...(about === 'ask' || about === 'bill' ? { lit: true as const } : {}), ...(acts.length ? { acts } : {}) } : {}),
    ...(cash ? { money: { value: cash.value, unit: purse!.unit ?? (purse!.says ? 'to pay' : purse!.over ? 'over' : 'left') } } : hidden ? { money: { value: 'Hidden' } } : {}), ...(fileSaid ? { files: { end: fileSaid } } : {}), top: o.pinned.slice(0, TOP).map((x) => ({ id: x.id, title: named(x, o), href: hrefOf(x), ...(x.sealed ? { sealed: true as const } : {}) })),
    lines: [...(news ? [{ to: 'mail' as const, title: fromOf(post!) || 'New letters', text: 'Mail', value: String(news), unit: 'new' }] : []), ...(jots ? [{ to: 'notes' as const, title: jots.items[0]!.title, text: `Notes, ${within(jots.items[0]!.when!)}` }] : []), ...(l ? [{ to: 'lists' as const, title: l.title, text: 'Lists', ...(!l.of ? {} : l.done < l.of ? { value: String(l.of - l.done), unit: 'left' } : { value: 'Done' }) }] : []),
      ...(trip ? [{ to: 'trips' as const, title: trip.name, text: 'Trips', ...(trip.value ? { value: trip.value, ...(/^\d/.test(trip.value) ? { unit: trip.value === '1' ? 'day' : 'days' } : {}) } : {}) }] : [])],
  };
  const bare = !kept && !cash && !o.banked && !letters && ready && !hidden && !shut.length && [o.files, o.jots, o.lists, o.trips].every(isKnown), used = kept || !!post?.updates || !!cash || !!o.banked;
  const page = <K extends ShelfParts['k'], G>(id: ShelfId, k: K, of: Known<unknown>, got: G | null | undefined, said: string | undefined, doors: ShelfDoor[], none?: None & { says: string }) => {
    const reason = got ? undefined : why(of) ?? 'empty', it = none && reason === 'empty' ? none : undefined, { says: _, ...words } = it ?? { says: '' };
    const says = got ? said! : !of ? 'not here yet' : it ? it.says : reason === 'lost' ? 'couldn’t be read' : reason === 'away' ? 'not here yet' : reason === 'hidden' || reason === 'locked' ? reason : id === 'money' ? 'nothing yet' : 'none yet';
    return { id, k, label: LABEL[id], says: `${LABEL[id]}, ${says}`, ...(got ? { got } : !of ? { waits: true as const } : { none: it ? words as None : noneOf(id as Exclude<ShelfId, 'all'>, reason!, o.guest) }), doors, add: addOn(id, o.guest) };
  };
  const ask = now?.ask ? letters?.faces[0]?.title : undefined, over = going?.over ?? [], asOn = (n: Part[], id: ShelfId): { now?: Part[] } => n.length ? { now: id === 'files' ? n.map((x) => ({ ...x, id: `${x.id}:files` })) : n } : {};
  const parts = [
    { id: 'all', k: 'shelfAll' as const, label: 'All', says: bare ? 'All, nothing’s kept here yet' : all.title ? `All, ${all.title}` : 'All', ...asOn(o.now, 'all'), ...(bare ? { none: { title: 'Nothing’s kept here yet', text: 'Notes, lists, files and trips live here. Add one with +.' } } : { got: all }), doors: waysAt('all', o.guest), add: addOn('all', o.guest) },
    ...(o.mail ? [page('mail', 'shelfMail', o.post, letters, [letters?.unread ? `${letters.unread.toLocaleString('en-GB')} new` : letters?.quiet ? 'nothing new' : '', ask].filter(Boolean).join(', '), [...(post?.updates ? [{ id: 'updates', title: 'Updates', text: `${post.updates.toLocaleString('en-GB')} unread`, href: boxHref('updates') }] : []), ...waysAt('mail', o.guest)], now?.unread ? { title: now.unread === 1 ? 'One new letter' : `${now.unread.toLocaleString('en-GB')} new letters`, text: 'More than is listed here yet.', acts: [go('open:mail', 'Open Mail', '/mail')], says: `${now.unread.toLocaleString('en-GB')} new` } : used ? { title: 'You’re up to date', text: 'New mail comes here. What you’ve dealt with is in Archive.', acts: [EMPTY.mail[2]], says: 'nothing new' } : undefined)] : []),
    { ...page('money', 'shelfMoney', o.purse, cash, cash?.about, waysAt('money', o.guest), o.banked ? { title: 'Nothing this month', text: 'What comes in, goes out or is due will be here.', acts: [EMPTY.money[2]], says: 'nothing this month' } : undefined), ...(purse?.nudge ? { now: [purse.nudge] } : {}) },
    { ...page('files', 'shelfFiles', o.files, files, fileSaid || undefined, [...(files || !sheets ? [] : [...sheets.folders.map(({ id, title: t, says, href }) => ({ id, title: t, text: says, href })), ...sheets.ends.map(({ id, title: t, says, href }) => ({ id, title: t, text: says, href }))]), ...waysAt('files', o.guest)], sheets?.any ? { title: sheets.folders.length ? 'Your files are in folders' : 'Your files are sealed', ...(o.guest ? {} : { acts: [EMPTY.files[2]] }), says: sheets.folders.length ? 'all in folders' : 'sealed' } : undefined), ...asOn(o.now, 'files') },
    page('notes', 'shelfNotes', o.jots, jots, jots?.items[0]!.title, waysAt('notes', o.guest)),
    page('lists', 'shelfLists', o.lists, lists, !l ? undefined : l.of && l.done === l.of ? 'all done' : `${l.title}, ${l.left!.toLowerCase()}`, waysAt('lists', o.guest)),
    page('trips', 'shelfTrips', o.trips, trip, trip && ([trip.value, trip.unit].filter(Boolean).join(' ') || trip.name) || undefined, [...(trip ? [] : over.map(({ id, title: t, text: says, href }) => ({ id, title: t, text: says, href }))), ...waysAt('trips', o.guest)], going?.untold ? { title: 'Some of your trips aren’t here yet', text: 'They’re shared, and when they are isn’t known till they’ve been read.', acts: [go('again', 'Try again')], says: 'not all here yet' } : over.length ? { title: 'No trips coming up', acts: [EMPTY.trips[2]], says: 'none coming up' } : undefined),
  ].sort((a, b) => SHELF_IDS.indexOf(a.id as ShelfId) - SHELF_IDS.indexOf(b.id as ShelfId)) as ShelfParts[];
  return { title: 'Library', look: 'plain', parts: [...o.notes, ...parts] };
}

/* ---- which page is open: kept for whoever's it is, for as long as this page is ---- */
let open_: { who: string; is: ShelfId } | undefined;
export const openOf = (who: string): ShelfId => open_?.who === who ? open_.is : 'all';
export const opens = (who: string, id: ShelfId): void => { open_ = { who, is: id }; };
/** Whether they've been here a moment already: if not, they've only just come to Library. */
export const wasOpen = (who: string): boolean => open_?.who === who;
