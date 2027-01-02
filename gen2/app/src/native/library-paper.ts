// What's on Library, in the app's own page for it (library.tsx): the list the web's page has (../screens/library.tsx), in its words. A sealed note is only ever
// said to be one here, whatever this device can open: its name is for the web's own page, which opens it. Pure.
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { addActs } from './add-acts.ts';
import { list, more, onward, quietly } from './bits.ts';
import { cardOf, type Inside, type Tile } from './library-look.ts';
import type { Act, Paper, Part, Row } from './paper.ts';

export interface Kept { id: string; type: 'person' | 'event' | 'task' | 'place' | 'document' | 'message' | 'activity' | 'money' | 'trip'; kind?: string; title: string; detail?: string; end?: string; space: string; sealed?: boolean }
export interface LibraryIn {
  /** it draws every page (`whole()`): what was the web's own page is a sheet over this one */ opens?: boolean;
  at: string; title: string; about: string; kinds: { id: string; label: string }[]; kind: string; /** whose: only where there's anyone to share with */ whose: { id: string; label: string }[]; space: string; label: string;
  pinned: Kept[]; items: Kept[]; next: boolean; busy: boolean; /** the next page couldn't be read */ stuck: string; /** nothing in it: what to say, and what to do */ none: [string, string]; /** it's narrowed to one space */ narrowed: boolean;
  /** on this device, and in their Drive */ here: ReadonlySet<string>; there: ReadonlySet<string>; may: (space: string) => boolean; /** sealed notes can't be opened here until they've shown it's them */ locked: boolean; /** what those this device has opened are called, as the web's page shows */ opened: ReadonlyMap<string, { title: string; gist?: string }>;
  apps: { id: string; name: string }[]; room: { text: string; bin: boolean } | null; stopped: string | null; coming: { title: string; says: string } | null; uploads: { id: number; name: string; said: string; again: boolean }[]; online: boolean; guest: boolean; notes: Part[];
  /** the app has the glass look: the places are tiles, the last few things are cards, and what can be added is in the corner. `inside`: what's in those, as it comes */ glassy?: boolean; tiles?: Tile[]; inside?: ReadonlyMap<string, Inside>;
  /** it's the app that was built from the ground up: looking for something and the last few things come first, then Money and Mail, and Weather and Fitness have places of their own */ flow?: boolean;
  /** the app's Library begins with what's in each sort of thing, so this is one of those and there's a way back to it */ up?: { href: string; label: string };
}
/** How many of the last things are cards. */
export const CARDS = 6;
export const SEALED = 'Sealed note';
/** `top`: it's among what's kept at the top. */
export function keptRow(x: Kept, o: Pick<LibraryIn, 'here' | 'there' | 'may' | 'opened'>, pinned: boolean, top = false): Row {
  const own = x.sealed ? o.opened.get(x.id) : undefined, said = x.sealed ? own?.gist || 'Only your devices can open this' : x.detail, where = o.there.has(x.id) ? said ? `${said}, in Drive` : 'In Drive' : said, detail = o.here.has(x.id) ? where ? `${where}, on this device` : 'On this device' : where;
  return { id: `${top ? 'top' : 'kept'}:${x.id}`, title: x.sealed ? own?.title || SEALED : x.title || 'Untitled', ...(detail ? { detail } : {}), ...(x.end ? { end: x.end } : {}), glyph: x.sealed ? 'lock' : glyphOf(x), href: hrefOf(x), right: pinned ? { id: `unpin:${x.id}`, label: 'Take it from the top', glyph: 'minus' } : { id: `pin:${x.id}`, label: 'Keep at the top', glyph: 'up' }, ...(o.may(x.space) ? { left: { id: `bin:${x.id}`, label: 'Remove', glyph: 'bin', kind: 'danger' } } : {}) };
}
type Said = Pick<LibraryIn, 'room' | 'stopped' | 'coming' | 'uploads' | 'online'>;
const roomPart = (o: Said): Part[] => o.room ? list('room', [{ id: 'room', title: o.room.text, glyph: 'file', tone: 'late', acts: [...(o.room.bin ? [{ id: 'room:bin', label: 'Open the Bin', href: '/bin?kind=file' }] : []), { id: 'room:storage', label: 'Storage', href: '/settings/storage' }] }]) : [];
const stoppedPart = (o: Said): Part[] => o.stopped ? list('stopped', [{ id: 'stopped', title: o.stopped, glyph: 'cloud', tone: 'late', acts: [{ id: 'stopped:see', label: 'See what to do', href: '/settings/moved' }, { id: 'stopped:shut', label: 'Not now', kind: 'plain' }] }]) : [];
const comingPart = (o: Said): Part[] => o.coming ? list('coming', [{ id: 'coming', title: o.coming.title, detail: o.coming.says, glyph: 'cloud', href: '/settings/bring' }]) : [];
const upsPart = (o: Said): Part[] => list('uploads', o.uploads.map((u) => ({ id: `up:${u.id}`, title: u.name, detail: u.said, glyph: 'file', acts: [...(u.again ? [{ id: `up:again:${u.id}`, label: 'Try again' }] : []), { id: `up:stop:${u.id}`, label: 'Stop' }] })), { title: o.online ? 'On their way up' : 'Waiting for a connection' });
/** What there is to say before anything that's kept: how much room is left, what's stopped or on its way, and what's going up. */
export const sayFirst = (o: Said): Part[] => [...roomPart(o), ...stoppedPart(o), ...comingPart(o), ...upsPart(o)];
export function libraryPaper(o: LibraryIn): Omit<Paper, 'at'> {
  const at = new Set(o.pinned.map((x) => x.id)), sealed = o.locked && [...o.pinned, ...o.items].some((x) => x.sealed);
  const adds: Act[] = [...(o.kind === 'route' ? [{ id: 'plan', label: 'Plan a route', glyph: 'route', href: '/fitness/routes/new' }, { id: 'add:route', label: 'A route from a file', glyph: 'attach' }] : []), { id: 'add:note', label: 'A note', glyph: 'note' }, { id: 'add:list', label: 'A list', glyph: 'list' }, ...(o.guest ? [] : [{ id: 'add:files', label: 'Files', glyph: 'file' }]), { id: 'add:folder', label: 'A folder', glyph: 'folder' }, { id: 'add:trip', label: 'A trip', glyph: 'trip' }];
  const g = o.glassy, whole = o.kind === 'all', named = (x: Kept) => x.sealed ? o.opened.get(x.id)?.title || SEALED : x.title || 'Untitled';
  // (each thing's also in the list under them, which is where it's kept at the top or removed)
  const cards: Part[] = g && whole && o.items.length ? [{ id: 'recent', k: 'cards', title: o.narrowed ? o.label : 'Recent', items: o.items.slice(0, CARDS).map((x) => cardOf(x, o.inside?.get(x.id), named(x))) }] : [];
  const menu: Act = { ...addActs(true, o.guest ? ['event', 'todo', 'note', 'list', 'route', 'trip'] : undefined)[0]! }; menu.acts = [...(o.kind === 'route' ? [{ id: 'plan', label: 'Plan a route', glyph: 'route', href: '/fitness/routes/new' }] : []), ...menu.acts!, { id: 'add:folder', label: 'Folder', glyph: 'folder' }];
  const first = !!g && !!o.flow, tiles = first ? o.tiles?.filter((t) => t.id === 'app:money' || t.id === 'app:mail') : o.tiles, places: Part[] = g && tiles?.length ? [{ id: 'places', k: 'tiles', items: tiles }] : list('apps', o.apps.map((a) => ({ id: `app:${a.id}`, title: a.name, glyph: a.id, href: `/${a.id}` })));
  return { title: o.title, says: o.about, look: 'strip', ...(o.up ? { up: o.up } : {}), parts: [...(first ? [{ id: 'search', k: 'acts', acts: [{ id: 'search', label: 'Find anything', glyph: 'search', href: '/search' }] } satisfies Part] : []), ...o.notes,
    ...roomPart(o), ...stoppedPart(o),
    ...(first ? [...cards, ...places] : [...places, ...cards]),
    { id: 'kind', k: 'choose', label: 'What to show', items: o.kinds, on: o.kind }, ...(o.whose.length ? [{ id: 'space', k: 'choose', label: 'Whose', items: o.whose, on: o.space } satisfies Part] : []),
    ...comingPart(o), ...upsPart(o),
    ...list('top', o.pinned.map((x) => keptRow(x, o, true, true)), { title: 'At the top' }), ...list('kept', o.items.map((x) => keptRow(x, o, at.has(x.id))), { title: g && whole && !o.narrowed ? 'Everything' : o.label, ...more('more', o.next && !o.busy) }), ...quietly('more:busy', o.busy ? 'Loading' : o.stuck),
    ...(!o.items.length ? list('none', [o.narrowed ? { id: 'none', title: 'Nothing here', detail: 'Nothing of this kind is kept here. Show everything to see the rest.' } : { id: 'none', title: o.none[0], detail: o.none[1] }]) : []),
    ...(sealed ? list('sealed', [{ id: 'sealed', title: 'Open your sealed notes here', glyph: 'lock', ...onward(o.at, 'sealed', o.opens) }]) : []),
    ...(g ? [] : [{ id: 'add', k: 'acts', acts: adds } satisfies Part]), ...list('rest', [{ id: 'bin', title: 'Bin', detail: 'What you remove waits here for 30 days', glyph: 'bin', href: o.kind === 'all' ? '/bin' : `/bin?kind=${o.kind}` }])],
    acts: [...(first ? [] : [{ id: 'search', label: 'Search', glyph: 'search', href: '/search' }]), g ? menu : { id: 'add:note', label: 'Write a note', glyph: 'plus' }] };
}
