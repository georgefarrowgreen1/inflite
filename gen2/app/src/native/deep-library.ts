// What's kept, as a long list: one sort of it, a folder, or what's in a space (./library-list.tsx). The same things as the web's page has (../screens/library.tsx), in its words. Pure.
import { glyphOf, hrefOf, kindName } from '../parts/kinds.ts';
import { count } from '../parts/words.ts';
import { DONE, byWhen, noRows, pickedSaid, rowsPart, stuckPart, ticked } from './deep-list.ts';
import { SEALED, type Kept } from './library-paper.ts';
import type { Page } from './page-bits.ts';
import type { Act, Face, Part } from './paper.ts';
import type { Long, LongRow } from './parts-deep.ts';
import { fileIs, type FileLook } from './shelf-paper.ts';

export type Thing = Kept & { updated: string };
/** What someone narrows a folder to. */
export type Sort = 'all' | 'pictures' | 'papers' | 'notes' | 'lists' | 'folders' | 'trips' | 'routes' | 'others';
const SORTS: [Sort, string][] = [['all', 'All'], ['pictures', 'Pictures'], ['papers', 'Papers'], ['notes', 'Notes'], ['lists', 'Lists'], ['folders', 'Folders'], ['trips', 'Trips'], ['routes', 'Routes'], ['others', 'Others']];
export interface ListIn {
  title: string; up: NonNullable<Page['up']>; /** “with Ada Lind” */ with?: string; faces: Face[]; /** which there are, and which it's at. Left out: it's narrowed by what's in it, by `sort` */ kinds?: { on: string; items: { id: string; label: string }[] }; sort: Sort;
  top: Thing[]; items: Thing[]; /** there are more than are here */ next: boolean; stuck: string; today: string; zone: string; notes: Part[]; none: { title: string; text?: string; acts?: Act[] };
  looks: ReadonlyMap<string, FileLook>; here: ReadonlySet<string>; there: ReadonlySet<string>; opened: ReadonlyMap<string, { title: string; gist?: string }>; /** sealed ones can't be opened here until they've shown it's them */ locked: boolean; may: (space: string) => boolean;
  /** several are being picked: which */ chosen: ReadonlySet<string> | null; /** in the corner, behind its button */ more: Act[]; /** what + offers, where anything can be added here */ adds: Act[] | null;
}
export function sortOf(x: Kept, look?: FileLook): Exclude<Sort, 'all'> {
  if (x.type === 'trip') return 'trips'; if (x.kind === 'note' || x.kind === 'list' || x.kind === 'route' || x.kind === 'folder') return `${x.kind}s`; if (x.sealed) return 'notes'; const { sort } = fileIs(x, look); return sort === 'picture' ? 'pictures' : sort === 'paper' ? 'papers' : 'others';
}
const WORD = { pictures: 'Picture', papers: 'Paper', notes: 'Note', lists: 'List', folders: 'Folder', trips: 'Trip', routes: 'Route', others: '' } as const;
const MANY: Record<string, [string, string]> = { note: ['note', 'notes'], list: ['list', 'lists'], trip: ['trip', 'trips'], route: ['route', 'routes'] };
/** “Paper, expires in March”, “List, 5 of 8 done”, “Note. Bring the keys”: what it is, then the one thing worth saying. `plain`: every one here is that, so it isn't said. */
export function keptSaid(x: Kept, o: Pick<ListIn, 'looks' | 'here' | 'there' | 'opened'>, plain: boolean): string {
  const sort = sortOf(x, o.looks.get(x.id)), is = plain ? '' : WORD[sort] || (x.end && !x.sealed ? x.end : kindName(x)), own = x.sealed ? o.opened.get(x.id)?.gist || 'Only your devices can open this' : x.detail ?? '', free = sort === 'notes' || x.sealed;
  const said = !is ? own : !own ? is : free ? `${is}. ${own}` : `${is}, ${/^(?:Expire|Shared|All done|Empty|Yours)/.test(own) ? own.charAt(0).toLowerCase() + own.slice(1) : own}`; return [said, o.there.has(x.id) && (said ? 'in Drive' : 'In Drive'), o.here.has(x.id) && (said || o.there.has(x.id) ? 'on this iPhone' : 'On this iPhone')].filter(Boolean).join(', ');
}
export function keptLine(x: Thing, o: ListIn, where: 'top' | 'kept', plain = false): LongRow {
  const look = o.looks.get(x.id), sort = sortOf(x, look), own = x.sealed ? o.opened.get(x.id) : undefined, detail = keptSaid(x, o, plain), pinned = where === 'top' || o.top.some((t) => t.id === x.id), mini = x.sealed && !own ? undefined : sort === 'notes' ? 'note' as const : sort === 'lists' ? 'list' as const : sort === 'papers' ? 'paper' as const : undefined;
  const row: LongRow = { id: `${where}:${x.id}`, title: x.sealed ? own?.title || SEALED : x.title || 'Untitled', ...(detail ? { detail } : {}), ...(look?.pic && sort === 'pictures' ? { pic: look.pic } : { glyph: x.sealed ? 'lock' : glyphOf(x), ...(mini ? { mini } : {}) }), href: hrefOf(x) };
  if (o.chosen) return ticked(row, o.chosen.has(x.id), !o.may(x.space));
  return { ...row, right: pinned ? { id: `unpin:${x.id}`, label: 'Take from the top', glyph: 'minus' } : { id: `pin:${x.id}`, label: 'Keep at the top', glyph: 'up' }, ...(o.may(x.space) ? { swipe: [...(x.type === 'document' ? [{ id: `move:${x.id}`, label: 'Move', glyph: 'folder' }] : []), { id: `bin:${x.id}`, label: 'Bin', glyph: 'bin', kind: 'danger' as const }] } : {}) };
}
export function listPaper(o: ListIn): Page {
  const sorted = o.items.map((x) => sortOf(x, o.looks.get(x.id))), all = !o.next && !o.kinds, held = SORTS.filter(([id]) => id !== 'all' && sorted.includes(id as Exclude<Sort, 'all'>)), on: Sort = all && held.some(([id]) => id === o.sort) ? o.sort : 'all', shown = on === 'all' ? o.items : o.items.filter((_, i) => sorted[i] === on), n = o.items.length;
  // (how many's only said once it's all of them, and never a number of what happens to have come)
  const many = o.next || !n ? '' : count(n, ...(MANY[o.kinds?.on ?? ''] ?? ['thing', 'things'])), says = many && o.with ? `${many}, ${o.with}` : many || (o.with ? o.with.charAt(0).toUpperCase() + o.with.slice(1) : '');
  const chips: Long['chips'] = o.kinds ? { id: 'kind', on: o.kinds.on, items: o.kinds.items } : all && held.length > 1 && !o.chosen ? { id: 'sort', on, items: [{ id: 'all', label: 'All', n: `${n}` }, ...held.map(([id, label]) => ({ id, label, n: `${sorted.filter((s) => s === id).length}` }))] } : undefined, plain = !!o.kinds && !['all', 'file'].includes(o.kinds.on);
  const by = byWhen(shown, { at: (x) => x.updated, row: (x) => keptLine(x, o, 'kept', plain), today: o.today, zone: o.zone }), top = o.chosen || on !== 'all' ? [] : o.top, groups = [...(top.length ? [{ id: 'top', head: 'At the top', rows: top.map((x) => keptLine(x, o, 'top', plain)) }] : []), ...by.groups], sealed = o.locked && !o.chosen && [...o.top, ...o.items].some((x) => x.sealed);
  const picked = o.chosen ? o.items.filter((x) => o.chosen!.has(x.id)).length : 0, off = !picked, acts = (['folder', 'share', 'remove'] as const).map((w): Act => ({ id: `chosen:${w}`, label: { folder: 'Folder', share: 'Share', remove: 'Remove' }[w], ...(w === 'remove' ? { kind: 'danger' as const } : {}), ...(off ? { off: true } : {}) }));
  return { title: o.title, look: 'plain', up: o.up, parts: [...(o.chosen ? [] : o.notes), ...(sealed ? [{ id: 'sealed', k: 'list', rows: [{ id: 'sealed', title: 'Open your sealed notes here', glyph: 'lock', press: 'unseal' }] } satisfies Part] : []), ...(groups.length ? stuckPart(o.stuck) : []),
    rowsPart('things', { ...(says ? { says } : {}), ...(o.faces.length ? { faces: o.faces } : {}), ...(chips ? { chips } : {}), groups, ...(by.edge && on === 'all' ? { edge: by.edge } : {}), ...(o.next && !o.stuck ? { next: 'more' } : {}), ...(groups.length ? {} : noRows(o.none, o.next, o.stuck)), ...(o.chosen ? { chosen: { says: pickedSaid(picked), acts } } : {}) })],
  acts: o.chosen ? [DONE] : [{ id: 'search', label: 'Search', glyph: 'search', href: '/search' }, ...(o.adds?.length ? [{ id: 'add', label: 'Add', glyph: 'plus', acts: o.adds }] : []), { id: 'corner', label: 'More', glyph: 'more', acts: [...(n ? [{ id: 'choose', label: 'Choose several', glyph: 'check' }] : []), ...o.more] }] };
}
