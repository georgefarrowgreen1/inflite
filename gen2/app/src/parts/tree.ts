// Folders inside folders, without a browser: what's in one, what it's in, and where it can go. Core has the last word on each of
// these (services/core/src/folders.ts); this is so that nobody's offered what it would refuse. The sheets are in ./folders.tsx.
import type { Item } from '@inflite/contract';
import { placeOf } from '@inflite/contract/whence.ts';
import type { Doc } from './note.ts';
import { ofTheirs } from './rights.ts';

/** As in core: how deep folders go, and the most that's removed at once. */
export const DEEP = 16, MOST = 500;
export const isFolder = (i: Item): i is Doc => i.type === 'document' && i.data.kind === 'folder';
/** Said before a route goes where others can see it. Nothing, when none of them's a route. */
export function startsSaid(of: Item[], there = 'Whoever’s there'): string { const all = of.filter((i) => i.type === 'document' && i.data.kind === 'route'); return !all.length ? '' : `${there} will see where ${of.length === 1 ? 'it starts' : all.length === 1 ? `“${all[0]!.title || 'Route'}” starts` : 'the routes start'}, which is often somebody’s home.`; }
export const folderOf = (i: Item) => i.type === 'document' ? i.data.folder : undefined;
/** Everything in a folder, however far down, each folder before what's in it. What's in another space isn't part of it, as it doesn't go where the folder does. */
export function under(all: Item[], top: Pick<Item, 'id' | 'space'>): Item[] {
  const by = new Map<string, Item[]>(), out: Item[] = [], seen = new Set([top.id]); for (const i of all) { const f = folderOf(i); if (f && i.space === top.space) by.set(f, [...by.get(f) ?? [], i]); }
  for (let at = [top.id]; at.length;) at = at.flatMap((f) => (by.get(f) ?? []).filter((i) => !seen.has(i.id) && !!seen.add(i.id))).map((i) => { out.push(i); return i.id; }); return out;
}
/** A folder and those it's in, the outermost first. */
export function above(folders: Doc[], id: string | undefined): Doc[] { const by = new Map(folders.map((f) => [f.id, f])), up: Doc[] = []; for (let f = by.get(id ?? ''); f && !up.includes(f); f = by.get(f.data.folder ?? '')) up.unshift(f); return up; }
/** How many folders deep one goes, itself counted. */
function depth(folders: Doc[], id: string): number { let n = 0; for (let at = [id], seen = new Set(at); at.length && n <= DEEP; n++) at = folders.filter((f) => at.includes(f.data.folder ?? '') && !seen.has(f.id) && !!seen.add(f.id)).map((f) => f.id); return n; }
/** The folders all of these can go in: not in themselves, nor in what's in them, nor too deep. */
export function placesFor(folders: Doc[], of: Item[]): Doc[] {
  const going = of.filter(isFolder); if (!going.length) return folders; const ids = new Set(going.map((f) => f.id)), down = Math.max(...going.map((f) => depth(folders, f.id)));
  return folders.filter((f) => { const up = above(folders, f.id); return !up.some((x) => ids.has(x.id)) && up.length + down <= DEEP; });
}
/** Why a folder can't go in the Bin with everything in it, or null. */
export function whyStays(inside: Item[]): string | null {
  if (inside.length > MOST) return `There are more than ${MOST} things in it, which is too many to remove at once. Remove some of them first.`;
  const fixed = inside.find((i) => i.readonly); return fixed ? `“${fixed.title || 'Untitled'}” comes from ${placeOf({ ...fixed, mine: ofTheirs(fixed) })}, and can’t be removed here. Move it out of the folder first.` : null;
}
