// The Bin's own thinking, without a browser: two lists that read as one (what core keeps, and mail), and everything it says about
// what's in it, what's back and what's about to go. The page is screens/library/bin.tsx.
import type { AnswerOf, BinKind, Item } from '@inflite/contract';
import { kindName } from './kinds.ts';
import { plain } from './mail.ts';
import { addDays, count, dayAt, dayShort, daysFrom, sizeName } from './words.ts';

export type Binned = AnswerOf<'bin.list'>['items'][number];
export type Letter = AnswerOf<'mail.list'>['threads'][number];
/** One row: something core keeps, or a conversation. */
export type Gone = { of: 'thing'; row: Binned } | { of: 'letter'; row: Letter };
export type Sort = BinKind | 'mail';
interface Around { zone: string; now: number; /** a space's name */ placeOf: (space: string) => string }

/** What each sort is called, in the order they're offered. Files and Mail are always there; the rest only once there's one. */
export const SORTS: Record<Sort, string> = { file: 'Files', mail: 'Mail', note: 'Notes', list: 'Lists', route: 'Routes', event: 'Events', task: 'To-dos', trip: 'Trips', person: 'People', place: 'Places', activity: 'Activities', money: 'Money' };
export const sortOf = (s: string | undefined): Sort | undefined => s && Object.hasOwn(SORTS, s) ? s as Sort : undefined;
export const itsKind = (g: Gone): Sort => g.of === 'letter' ? 'mail' : g.row.type === 'document' ? g.row.kind === 'folder' ? 'file' : g.row.kind as BinKind : g.row.type as BinKind;

/* ---- in order ---- */
/** When it went in. (Mail the older InFlite binned says only when it was sent, until it's been looked at once) */
export const atOf = (g: Gone) => Date.parse(g.of === 'thing' ? g.row.removed : g.row.binned ?? g.row.at);
/** Which it is on the page: something put back and removed again is another. */
export const keyOf = (g: Gone) => `${g.row.id} ${atOf(g)}`;
/** Lists that are each in order, as one that is. A list with more to come says nothing yet of what's older than its last, so nothing older is shown until
 *  it's been asked: `more` is which to ask next. */
export function inOrder(all: { rows: Gone[]; next: boolean }[]): { rows: Gone[]; more: number[] } {
  const seen = new Set<string>(), ends = all.map((x) => !x.next ? -Infinity : x.rows.length ? atOf(x.rows.at(-1)!) : Infinity), end = Math.max(-Infinity, ...ends);
  return { rows: all.flatMap((x) => x.rows).filter((g) => atOf(g) >= end && !seen.has(keyOf(g)) && !!seen.add(keyOf(g))).sort((a, b) => atOf(b) - atOf(a)), more: end === -Infinity ? [] : ends.flatMap((e, i) => e === end ? [i] : []) };
}
/** What was removed at one go with this, itself in it: each was a moment after the last, by the same person. */
export function together(rows: Gone[], g: Gone): Gone[] {
  const by = (x: Gone) => x.of === 'thing' ? x.row.who ?? '' : '', i = rows.findIndex((x) => keyOf(x) === keyOf(g)); if (i < 0) return [g];
  const near = (a: Gone | undefined, b: Gone) => !!a && a.of === b.of && by(a) === by(b) && Math.abs(atOf(a) - atOf(b)) <= 3000; let from = i, to = i; while (near(rows[from - 1], rows[from]!)) from--; while (near(rows[to + 1], rows[to]!)) to++; return rows.slice(from, to + 1);
}
/** To be put back in turns: folders first and one at a time, then lists, then the rest, so that what was in one that's here too finds it there again.
 *  (one that's in another went before it, so the last removed is the first back) */
export function inTurn(all: Gone[]): Gone[][] {
  const turn = (g: Gone) => g.of === 'letter' || g.row.type !== 'document' ? 2 : g.row.kind === 'folder' ? 0 : g.row.kind === 'list' ? 1 : 2, of = (n: number) => all.filter((g) => turn(g) === n);
  return [...of(0).sort((a, b) => atOf(b) - atOf(a)).map((g) => [g]), of(1), of(2)].filter((x) => x.length > 0);
}
/** Up to when mail's Bin is emptied: the newest that's been shown. What the older InFlite put there itself doesn't say when, only that it was there by the time
 *  this was read (`at`), so with any of that, or more that hasn't been read, it's that. */
export const untilOf = (rows: Letter[], more: boolean, at: number) => new Date(more || rows.some((r) => !r.binned) ? at : Math.max(...rows.map((r) => Date.parse(r.binned!)))).toISOString();
const bare = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
/** Finds by name with no connection. What's inside things is only found by asking. */
export function looksFor(q: string): (g: Gone) => boolean {
  const words = bare(q).split(/\s+/).filter(Boolean); return (g) => { const own = g.of === 'letter' ? `${g.row.subject} ${g.row.from} ${g.row.address}` : g.row.sealed ? '' : `${g.row.title} ${g.row.folder ?? ''}`, all = bare(own).split(/\s+/); return words.every((w) => all.some((x) => x.startsWith(w) || x.replace(/^[^\p{L}\p{N}]+/u, '').startsWith(w))); };
}

/* ---- in words ---- */
const quoted = (s: string) => `“${s}”`, first = (who: string) => /^\p{Lu}/u.test(who) ? who.split(' ')[0]! : who, WAS = { inbox: 'your Inbox', later: 'Later', archive: 'Archive', sent: 'Sent', spam: 'Spam' } as const;
export const nameIn = (g: Gone) => g.of === 'letter' ? plain(g.row.subject) || 'No subject' : g.row.sealed ? `A sealed ${g.row.kind === 'list' ? 'list' : 'note'}` : g.row.title || 'Untitled';
/** Its name in a sentence. */
export const calledIn = (g: Gone) => g.of === 'thing' && g.row.sealed ? `The sealed ${g.row.kind === 'list' ? 'list' : 'note'}` : g.of === 'thing' && g.row.type === 'person' ? nameIn(g) : quoted(nameIn(g));
/** "File in House, removed yesterday by Tom" */
export function detailIn(g: Gone, { zone, now, placeOf }: Around): string {
  const today = dayAt(zone, now), when = (at: string) => `, removed ${dayShort(dayAt(zone, at), today)}`;
  if (g.of === 'letter') { const { from, address, was, binned } = g.row, who = plain(from) || plain(address), to = /^To (.+)/.exec(who); return `Mail${to ? ` to ${to[1]}` : who ? ` from ${who}` : ''}${was ? ` in ${WAS[was].replace('your ', '')}` : ''}${binned ? when(binned) : ''}`; }
  const { row: r } = g, shared = r.space !== 'me', at = r.folder ?? (shared ? placeOf(r.space) : ''); return `${kindName(r)}${at ? ` in ${at}` : ''}${r.inside ? ` with ${count(r.inside, 'thing')}` : ''}${when(r.removed)}${r.who ? ` by ${first(r.who)}` : shared ? ' by you' : ''}`;
}
/** The day it goes for good: nothing for mail whose time isn't known yet. */
export const goesOn = (g: Gone, zone: string): string | undefined => g.of === 'thing' ? dayAt(zone, g.row.goes) : g.row.binned && addDays(dayAt(zone, g.row.binned), 30);
export function leftSaid(g: Gone, { zone, now }: Pick<Around, 'zone' | 'now'>): string { const day = goesOn(g, zone), n = day === undefined ? 0 : daysFrom(dayAt(zone, now), day); return day === undefined ? '' : n < 1 ? 'Goes today' : n === 1 ? 'Goes tomorrow' : `${n} days left`; }
/** What core or mail answered when it was put back. */
export type Back = { count?: number; folder?: boolean; item?: Item } | { box?: string };
/** Where it is now it's back. */
export function backSaid(g: Gone, got: Back, { zone, now }: Around): string {
  const name = calledIn(g); if (g.of === 'letter') { const box = ('box' in got && got.box) || g.row.was || 'inbox'; return `${name} is back in ${WAS[box as keyof typeof WAS] ?? 'Mail'}.`; }
  const { row: r } = g, { count: n = 1, folder = true, item } = got as Extract<Back, { item?: Item }>, whole = n < 2 ? `${name} is` : `${name} and ${n === 2 ? 'the one thing' : `the ${n - 1} things`} in it are`;
  if (r.type === 'document') return `${whole} back in ${folder && r.folder ? r.folder : 'your Library'}.${folder ? '' : ' The folder it was in has gone.'}`;
  if (r.type === 'task') return `${name} is back ${folder && r.folder ? `in ${r.folder}` : 'with your to-dos'}.${folder ? '' : ' The list it was on has gone.'}`;
  if (r.type === 'event') { const day = item?.allDay ?? (item?.starts && dayAt(zone, item.starts)), said = day && dayShort(day, dayAt(zone, now)); return `${name} is back${!said ? ' in your days' : /^(today|tomorrow|yesterday)$/.test(said) ? `, for ${said}` : ` on ${said}`}.`; }
  return `${name} is back ${{ person: 'in People', place: 'with your places', activity: 'in Fitness', money: 'in Money', trip: 'in your Library', message: 'in Mail' }[r.type]}.`;
}
/** Several at once: how many are back, which of those had nowhere to go back to, how many couldn't be, and why when that's all of them. */
export function manyBackSaid(n: number, lost: Gone[], bad: number, why = ''): string {
  if (!n) return `None of them could be put back.${why && ` ${why}`}`; const one = n === 1, some = one ? 'One thing is' : `${n} things are`, loose = lost.length, rest = bad ? ` ${bad === 1 ? 'One' : bad} couldn’t be put back.` : '';
  // (a to-do whose list has gone isn't in the Library)
  if (lost.some((g) => g.of === 'thing' && g.row.type === 'task')) return `${some} back. ${loose > 1 ? `${loose} were in folders or on lists that have gone.` : one ? 'The list it was on has gone.' : 'One was on a list that’s gone.'}${rest}`;
  return `${some} back${loose ? `. ${one ? 'The folder it was in has gone, so it’s' : loose === 1 ? 'One was in a folder that’s gone, so it’s' : `${loose} were in folders that have gone, so they’re`} straight in your Library` : ` where ${one ? 'it was' : 'they were'}`}.${rest}`;
}
/** Before it's emptied: what goes, and what doesn't. `others` is how many were added by somebody else. */
export function emptySaid({ things, letters, bytes, others }: { things: number; letters: number; bytes: number; others: number }): string {
  const goes = [things && count(things, 'thing'), letters && count(letters, 'email')].filter(Boolean).join(' and '); if (!goes) return 'Everything here was added by others, to spaces you share. It stays until its 30 days are up.';
  return `Remove ${goes} for good?${bytes ? ` That frees ${sizeName(bytes)}.` : ''}${others ? ' What others added to spaces you share stays until its 30 days are up.' : ''}`;
}
