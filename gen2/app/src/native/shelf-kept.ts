// Library's seven pages as the app may keep them, to open on till the end of the day (keep.ts; for an app at 10 to 12 it's keptRooms in ./rooms-paper.ts). What's kept of Library is what notes, lists and files are called, and the
// day a file came: never what's in one. So it's made here from those names and nothing else, and never by taking parts out of the page (./shelf-paper.ts): nothing that comes to say later is kept until it's named here too. Pure.
//
//   All     the newest note and the first list by their names, the newest files, and the names at the top. Not what wants doing, nor that all's quiet: it has no title, and the app keeps the room for one. Nothing of money, letters or trips.
//           With none of those to name it waits: that there's nothing here is for the page to say
//   Mail    waits, with the way to it. Not how many are new, nor that none is. It isn't there for whoever hasn't got it, as on the page
//   Money   waits, the same for everybody: nor is it said that it's hidden
//   Files   the newest, and the day each came, where that's the day the page says of it: what the page has there is when it was last changed. Its picture is what it looks like, and what it is and how big is in it, so those come later. Not
//           what runs out, and not the folders, nor that there are any
//   Notes   what they're called. Not a word of one, nor when
//   Lists   what they're called. How much is done, or that there's nothing on one, is what's in it, so neither is said (`says` and `left` aren't there), and the app draws its ring with nothing in it
//   Trips   waits
//
// One that's sealed isn't there at all, and nor is it to be seen that there is one: it's left out before they're counted, and a page with nothing else on it waits, as one with nothing whatever does. It's the same for something with an
// amount in its name while Money's hidden: the page has ••• there, which would say so. (As Money's hidden, or shown again, it's all kept again there and then: ./run.tsx)
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { cap, dayAt, dayShort, within } from '../parts/words.ts';
import type { Page } from './page-bits.ts';
import type { ShelfAll, ShelfFiles, ShelfId, ShelfLists, ShelfNotes, ShelfParts } from './parts-shelf.ts';
import { clip } from './rooms-paper.ts';
import { hush } from './shelf-hush.ts';
import { addOn, byNewest, fileIs, FILES, JOTS, LABEL, LISTS, TITLE, TOP, waysAt, type Thing } from './shelf-paper.ts';

/** An answer of what's kept, and whether it has come and is right. */
interface Answer { data: { items: Thing[]; pinned?: Thing[] } | undefined; error: unknown; waiting: boolean }
/** All that it's made from. Letters, money, trips, what's in anything and what it looks like aren't here to be put on it. */
export interface ShelfKeptIn { /** for those at the top */ all: Answer; files: Answer; notes: Answer; /** in the order they came, which is the one the page begins with the next time it's opened */ lists: Answer; /** when a file came, by its id, where that's known */ came: ReadonlyMap<string, { created?: string }>; today: string; zone: string; /** Mail's theirs */ mail: boolean; guest: boolean; /** Money's off for their days */ hidden: boolean }
type Kind = 'file' | 'note' | 'list';
/** What a thing is called and where it opens: all that's kept of one. */
interface Named { id: string; kind: Kind; title: string; href: string; glyph: string }

/** It isn't to be seen that this one's there: it's sealed, or has an amount in its name while Money's hidden. So it's neither named nor counted. */
const unseen = (x: Thing, o: ShelfKeptIn): boolean => !!x.sealed || o.hidden && hush(x.title) !== x.title;
/** The first so many of these there are to name: a note, a list or a file, and nothing that isn't to be seen to be there. */
function namesIn(all: readonly Thing[], most: number, o: ShelfKeptIn, only?: Kind): Named[] {
  const out: Named[] = [];
  for (const x of all) {
    if (out.length === most) break; const kind = (['file', 'note', 'list'] as const).find((k) => k === x.kind); if (!kind || x.type !== 'document' || only && kind !== only || unseen(x, o)) continue;
    const its = { id: x.id, type: x.type, kind, title: clip(x.title, TITLE) || 'Untitled' } as const; out.push({ id: x.id, kind, title: its.title, href: hrefOf(its), glyph: glyphOf(its) });
  }
  return out;
}

/** Null: not all of it is known. Somebody with nothing to name has one too, with only the ways on it: it takes the place of the one before, so that a name goes from it when the last thing there was has. */
export function keptShelf(o: ShelfKeptIn): Page | null {
  if ([o.all, o.files, o.notes, o.lists].some((r) => !r.data || r.error || r.waiting)) return null; const sorted = (r: Answer) => [...r.data!.items].sort(byNewest);
  const sheets = sorted(o.files), files = namesIn(sheets, FILES, o, 'file'), notes = namesIn(sorted(o.notes), JOTS, o, 'note'), lists = namesIn(o.lists.data!.items, LISTS, o, 'list'), top = namesIn(o.all.data!.pinned ?? [], TOP, o), link = ({ id, title, href }: Named) => ({ id, title, href });
  // (the day alone, which is as true at the end of it)
  const changed = new Map(sheets.map((x) => [x.id, x.updated])), dayOf = (x: Named): string | undefined => { const at = o.came.get(x.id)?.created, day = at && dayAt(o.zone, at); return day && day === dayAt(o.zone, changed.get(x.id)!) ? cap(dayShort(day, o.today)) : undefined; }, first = files[0], day = first && dayOf(first);
  // (a gold button under one or two of them, as the page has it: it's what's first under + there. With another that isn't to be seen it's here still, where the page, which has that one on it, may have none: gone from here, it would say so)
  const scan = !o.guest && sheets.filter((x) => x.kind === 'file' && !unseen(x, o)).length < 3;
  const page = <K extends ShelfParts['k']>(id: ShelfId, k: K, got?: Extract<ShelfParts, { k: K }>['got'], says = '') => ({ id, k, label: LABEL[id], ...(got ? { says: says ? `${LABEL[id]}, ${says}` : LABEL[id], got } : { says: `${LABEL[id]}, not here yet`, waits: true as const }), doors: waysAt(id, o.guest), add: addOn(id, o.guest) }) as unknown as ShelfParts;
  const its: { all?: ShelfAll; files?: ShelfFiles; notes?: ShelfNotes; lists?: ShelfLists } = {
    ...(first ? { files: { items: files.map((x) => { const when = dayOf(x), { sort } = fileIs({ title: x.title }, undefined); return { ...link(x), ...(when ? { when } : {}), glyph: sort === 'picture' ? 'picture' : x.glyph, sort }; }), ends: [], folders: [], ...(scan ? { act: { id: 'add:files', label: 'Scan or add', kind: 'go' as const } } : {}) } } : {}),
    ...(notes.length ? { notes: { items: notes.map(link) } } : {}), ...(lists.length ? { lists: { now: 0, lists: lists.map((x) => ({ ...link(x), done: 0, of: 0, items: [] })) } } : {}),
  }, end = first && `${first.title}${day ? `, ${within(day)}` : ''}`;
  if (first || notes.length || lists.length || top.length) its.all = { ...(end ? { files: { end } } : {}), lines: [...(notes[0] ? [{ to: 'notes' as const, title: notes[0].title, text: 'Notes' }] : []), ...(lists[0] ? [{ to: 'lists' as const, title: lists[0].title, text: 'Lists' }] : [])], top: top.map(link) };
  return { title: 'Library', look: 'plain', parts: [page('all', 'shelfAll', its.all), ...(o.mail && !o.guest ? [page('mail', 'shelfMail')] : []), page('money', 'shelfMoney'), page('files', 'shelfFiles', its.files, end), page('notes', 'shelfNotes', its.notes, notes[0]?.title), page('lists', 'shelfLists', its.lists, lists[0]?.title), page('trips', 'shelfTrips')] };
}
