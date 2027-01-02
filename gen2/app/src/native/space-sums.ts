// What somebody's files take up, by what sort they are, and which of all the files they can see run out: both from what this device has of them (./shelf.tsx), and not from the few that are listed. Pure.
import { addDays, count, dayShort, sizeName } from '../parts/words.ts';
import type { ShelfFiles, ShelfSpace } from './parts-shelf.ts';
import { shares } from './purse-paper.ts';
import { clip } from './rooms-paper.ts';

/** A file as it's kept, and only what's known of it from outside. */
export interface KeptFile { id: string; title: string; mime?: string; size?: number; expires?: string; /** the folder it's in */ folder?: string; /** it's theirs, and so are the bytes that InFlite has: it counts in their room */ own: boolean; sealed?: boolean }
/** What they have room for, as InFlite says. */
export interface Room { used: number; limit: number; /** how many files of theirs there are */ count: number; /** some of them are in their Google Drive, or may be */ drive?: unknown }

type Is = 'papers' | 'photos' | 'rides' | 'other';
const INK = { papers: .04, photos: .58, rides: .18 } as const, BARE = /^(?:application\/(?:octet-stream|xml|zip)|text\/xml|binary\/.*)?$/, ENDS = 6, GONE = 31, SOON = 183, TITLE = 120, SAID = 140;
/** What sort it is by what it says it is, and by the end of its name where that says nothing. */
export function sortOfFile(x: Pick<KeptFile, 'title' | 'mime'>): { is: Is; film?: true } {
  const mime = (x.mime ?? '').toLowerCase().split(';')[0]!.trim(), end = /\.([a-z0-9]{2,8})$/i.exec(x.title.trim())?.[1]?.toLowerCase() ?? '', by = (all: string) => all.split(' ').includes(end);
  if (by('gpx fit tcx') || /gpx|garmin|vnd\.ant\.fit|tcx/.test(mime)) return { is: 'rides' }; if (mime.startsWith('image/')) return { is: 'photos' }; if (mime.startsWith('video/')) return { is: 'photos', film: true };
  if (/^text\/(?!xml)|^application\/(?:pdf|rtf|msword|csv)$|ms-(?:excel|powerpoint)|opendocument|officedocument|iwork/.test(mime)) return { is: 'papers' }; if (!BARE.test(mime)) return { is: 'other' };
  return by('pdf doc docx odt rtf pages txt md xls xlsx ods csv numbers ppt pptx odp key') ? { is: 'papers' } : by('jpg jpeg png gif webp avif heic heif tif tiff') ? { is: 'photos' } : by('mov mp4 m4v webm') ? { is: 'photos', film: true } : { is: 'other' };
}
/** How many there are and the room they take, and of what. What they are is there only where it's known of every one of them, and it comes to no more than there is: what's left over, with the Bin and what files were before, is Other. */
export function spaceOf(files: readonly KeptFile[] | undefined, r: Room): ShelfSpace {
  const own = files?.filter((f) => f.own) ?? [], of = { papers: 0, photos: 0, rides: 0 }; let film = false; for (const f of own) { const { is, film: moves } = sortOfFile(f); if (is === 'other') continue; of[is] += f.size ?? 0; film ||= !!moves; }
  const words = { value: count(r.count, 'file'), says: `${sizeName(r.used)} of your ${sizeName(r.limit)}` }, known = of.papers + of.photos + of.rides; if (!files || r.drive || own.length !== r.count || !r.used || known > r.used) return words;
  // (one that's too little to see is in with the rest)
  const named = ([['papers', 'Papers'], ['photos', film ? 'Photos and videos' : 'Photos'], ['rides', 'Ride files']] as const).filter(([id]) => of[id] * 200 >= r.used), rest = r.used - named.reduce((n, [id]) => n + of[id], 0), all = [...named.map(([id, label]) => ({ id: id as string, label, out: of[id], ink: INK[id] as number | undefined })), ...(rest > 0 ? [{ id: 'other', label: 'Other', out: rest, ink: undefined }] : [])]; if (all.length < 2) return words;
  const parts = shares(all.map((x) => x.out)); return { ...words, sorts: all.map((x, i) => ({ id: x.id, label: x.label, value: sizeName(x.out), part: parts[i]!, ...(x.ink === undefined ? {} : { ink: x.ink }) })) };
}
/** “Runs out 14 March”, “Runs out tomorrow”, “Ran out on 3 December”. */
export function runsSaid(day: string, today: string): string { const when = dayShort(day, today), on = day < today ? 'Ran out' : 'Runs out'; return `${on} ${/^\d/.test(when) && day < today || /^[A-Z]/.test(when) ? 'on ' : ''}${when}`; }
/** What's about to run out, or has lately: soonest first, in folders or not, and never one that's sealed. `inside`: what the folder it's in is called. */
export function endsOf(files: readonly KeptFile[], o: { today: string; inside: (folder: string) => string | undefined; href: (id: string) => string }): ShelfFiles['ends'] {
  const from = addDays(o.today, -GONE), to = addDays(o.today, SOON);
  return files.filter((f) => !f.sealed && f.expires && f.expires >= from && f.expires <= to).sort((a, b) => a.expires!.localeCompare(b.expires!) || a.title.localeCompare(b.title)).slice(0, ENDS).map((f) => { const at = f.folder && o.inside(f.folder); return { id: f.id, title: clip(f.title, TITLE) || 'Untitled', says: clip(`${runsSaid(f.expires!, o.today)}${at ? `, in ${at}` : ''}`, SAID), href: o.href(f.id) }; });
}
