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
export const stuckPart = (said: string): Part[] => said ? [{ id: 'stuck', k: 'list', rows: [{ id: 'stuck', title: said, glyph: 'cloud', tone: 'late', acts: [{ id: 'more', label: 'Try again' }] }] }] : [];
/** Each with a tick, and nothing else to press on it, while several are being picked. */
export const ticked = (r: LongRow, on: boolean, off = false): LongRow => ({ id: r.id, title: r.title, ...(r.detail ? { detail: r.detail } : {}), ...(r.end ? { end: r.end } : {}), tick: { id: `pick:${r.id.slice(r.id.indexOf(':') + 1)}`, on, ...(off ? { off: true } : {}) } });
/** What's said over the ones that are picked. */
export const pickedSaid = (n: number): string => n ? `${n.toLocaleString('en-GB')} chosen` : 'Tick what you want';
/** The one part a list's page is. */
export const rowsPart = (id: string, o: Long): DeepParts => ({ id, k: 'rows', ...o });
/** Once several are picked, all the corner has is the way out of it. */
export const DONE: Act = { id: 'choose:stop', label: 'Done' };
