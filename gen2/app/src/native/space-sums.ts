// What somebody's files take up, and which of all the files they can see run out, in the words the app's Library has for them: both from what this device has of them (./shelf.tsx), and not from the few that are listed. What sort each is is ../parts/room-parts.ts, as Settings has it. Pure.
import { roomParts, type KeptFile } from '../parts/room-parts.ts';
import { addDays, count, dayShort, sizeName } from '../parts/words.ts';
import type { ShelfFiles, ShelfSpace } from './parts-shelf.ts';
import { shares } from './purse-paper.ts';
import { clip } from './rooms-paper.ts';

/** What they have room for, as InFlite says. */
export interface Room { used: number; limit: number; /** how many files of theirs there are */ count: number; /** some of them are in their Google Drive, or may be */ drive?: unknown }

const ENDS = 6, GONE = 31, SOON = 183, TITLE = 120, SAID = 140;
/** How many there are and the room they take, and of what: that only where it's known of every one of them, and never where some are in their Drive, as nothing here says which. */
export function spaceOf(files: readonly KeptFile[] | undefined, r: Room): ShelfSpace {
  const words = { value: count(r.count, 'file'), says: `${sizeName(r.used)} of your ${sizeName(r.limit)}` }, all = files && !r.drive ? roomParts(files, r.used, r.count) : null; if (!all) return words;
  const parts = shares(all.map((x) => x.bytes)); return { ...words, sorts: all.map((x, i) => ({ id: x.id, label: x.label, value: sizeName(x.bytes), part: parts[i]!, ...(x.ink === undefined ? {} : { ink: x.ink }) })) };
}
/** “Runs out 14 March”, “Runs out tomorrow”, “Ran out on 3 December”. */
export function runsSaid(day: string, today: string): string { const when = dayShort(day, today), on = day < today ? 'Ran out' : 'Runs out'; return `${on} ${/^\d/.test(when) && day < today || /^[A-Z]/.test(when) ? 'on ' : ''}${when}`; }
/** What's about to run out, or has lately: soonest first, in folders or not, and never one that's sealed. `inside`: what the folder it's in is called. */
export function endsOf(files: readonly KeptFile[], o: { today: string; inside: (folder: string) => string | undefined; href: (id: string) => string }): ShelfFiles['ends'] {
  const from = addDays(o.today, -GONE), to = addDays(o.today, SOON);
  return files.filter((f) => !f.sealed && f.expires && f.expires >= from && f.expires <= to).sort((a, b) => a.expires!.localeCompare(b.expires!) || a.title.localeCompare(b.title)).slice(0, ENDS).map((f) => { const at = f.folder && o.inside(f.folder); return { id: f.id, title: clip(f.title, TITLE) || 'Untitled', says: clip(`${runsSaid(f.expires!, o.today)}${at ? `, in ${at}` : ''}`, SAID), href: o.href(f.id) }; });
}
