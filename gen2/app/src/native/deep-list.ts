// What the long lists are made of (./parts-deep.ts, `rows`): things by when they last changed, under a heading each, with the months down the edge once there are enough of them. Pure.
import { dayAt, monthName } from '../parts/words.ts';
import { mondayOf } from '../parts/days.ts';
import type { Act, Part } from './paper.ts';
import type { DeepParts, Long, LongRow } from './parts-deep.ts';

export type Group = Long['groups'][number];
/** So many rows before a list's worth running along by its edge. */
const LONG = 30;
/** Newest first, as they're given: this week's, then a month each, or only “Earlier” where there's no more than one of those. */
export function byWhen<T>(all: readonly T[], o: { at: (x: T) => string; row: (x: T) => LongRow; today: string; zone: string }): { groups: Group[]; edge?: Long['edge'] } {
  const monday = mondayOf(o.today), groups: Group[] = []; for (const x of all) { const day = dayAt(o.zone, o.at(x)), id = day >= monday ? 'week' : `m${day.slice(0, 7)}`, had = groups.find((g) => g.id === id) ?? groups[groups.push({ id, rows: [] }) - 1]!; had.rows.push(o.row(x)); }
  const months = groups.filter((g) => g.id !== 'week'), year = o.today.slice(0, 4), named = (g: Group) => { const at = `${g.id.slice(1)}-01`; return `${monthName(at)}${at.slice(0, 4) === year ? '' : ` ${at.slice(0, 4)}`}`; };
  const first = groups.find((g) => g.id === 'week'); if (first) first.head = 'This week'; for (const g of months) g.head = months.length === 1 && first ? 'Earlier' : named(g);
  return { groups, ...(all.length >= LONG && months.length > 2 ? { edge: groups.map((g) => ({ group: g.id, label: g.id === 'week' ? 'Now' : monthName(`${g.id.slice(1)}-01`).slice(0, 3) })) } : {}) };
}
/** A list that's on its way is the same page with nothing in it yet; one that can't be had says so where its rows would be. */
export const stuckPart = (said: string): Part[] => said ? [{ id: 'stuck', k: 'list', rows: [{ id: 'stuck', title: said, glyph: said === DRIED ? 'clock' : 'cloud', ...(said === DRIED ? {} : { tone: 'late' as const }), acts: [{ id: 'more', label: said === DRIED ? 'Look further back' : 'Try again' }] }] }] : [];
/** What's shown of a long list while it's all read again, because something in it changed somewhere else: what was there, until there's as much of the new. */
export const heldPages = <T>(had: { key: string; pages: T[] }, is: { key: string; pages: T[]; waits: boolean }): T[] => is.waits && had.key === is.key && had.pages.length > is.pages.length ? had.pages : is.pages;
/** What's said when page after page came with nothing to show. */
export const DRIED = 'Nothing more found yet';
/** What's under a list's head when there isn't a row in it: nothing yet while there's more to read, what's wrong if that stopped, or that there's nothing. */
export const noRows = (none: NonNullable<Long['none']>, next: boolean, stuck: string): Pick<Long, 'none'> => stuck ? { none: { title: stuck, acts: [{ id: 'more', label: stuck === DRIED ? 'Look further back' : 'Try again' }] } } : next ? {} : { none };
/** How many pages in a row may, before it's said rather than reading on for ever. */
const DRY = 12;
/** How far a list's been read, and how many of those pages in a row had nothing to show. */
export interface Looked { key: string; pages: number; shown: number; dry: number }
/** Whether the next page is asked for without waiting for the app to reach the end: there's nothing to reach it by where nothing's shown, and no reason to ask again where nothing more is. */
export function readOn(was: Looked, is: { key: string; pages: number; shown: number; idle: boolean }): { now: Looked; does: 'on' | 'stop' | null } {
  const now = was.key !== is.key || is.pages < was.pages ? { key: is.key, pages: is.pages, shown: is.shown, dry: 0 } : is.pages > was.pages ? { key: is.key, pages: is.pages, shown: is.shown, dry: is.shown > was.shown ? 0 : was.dry + 1 } : { ...was, shown: is.shown };
  return { now, does: !is.idle || is.shown > 0 && !now.dry ? null : now.dry >= DRY ? 'stop' : 'on' };
}
/** Each with a tick, and nothing else to press on it, while several are being picked. */
export const ticked = (r: LongRow, on: boolean, off = false): LongRow => ({ id: r.id, title: r.title, ...(r.detail ? { detail: r.detail } : {}), ...(r.end ? { end: r.end } : {}), tick: { id: `pick:${r.id.slice(r.id.indexOf(':') + 1)}`, on, ...(off ? { off: true } : {}) } });
/** What's said over the ones that are picked. */
export const pickedSaid = (n: number): string => n ? `${n.toLocaleString('en-GB')} chosen` : 'Tick what you want';
/** The one part a list's page is. */
export const rowsPart = (id: string, o: Long): DeepParts => ({ id, k: 'rows', ...o });
/** Once several are picked, all the corner has is the way out of it. */
export const DONE: Act = { id: 'choose:stop', label: 'Done' };
