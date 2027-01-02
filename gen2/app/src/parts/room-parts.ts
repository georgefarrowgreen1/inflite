// What the room somebody's files take is made of, by what sort each is: for Settings, Storage and for the app's Library alike. From what's on this device, and only from what's known of each from outside. Pure.
import type { Item } from '@inflite/contract';

/** A file as it's kept. */
export interface KeptFile { id: string; title: string; mime?: string; size?: number; expires?: string; /** the folder it's in */ folder?: string; /** it's theirs, and so are the bytes that InFlite has: it counts in their room */ own: boolean; sealed?: boolean }
export const keptFile = (d: Extract<Item, { type: 'document' }>, me: string | undefined): KeptFile => ({ id: d.id, title: d.title, own: d.owner === me && !!d.data.file, ...(d.data.mime ? { mime: d.data.mime } : {}), ...(d.data.size === undefined ? {} : { size: d.data.size }), ...(d.data.expires ? { expires: d.data.expires } : {}), ...(d.data.folder ? { folder: d.data.folder } : {}), ...(d.sealed ? { sealed: true } : {}) });

type Is = 'papers' | 'photos' | 'rides' | 'other';
const INK = { papers: .04, photos: .58, rides: .18 } as const, BARE = /^(?:application\/(?:octet-stream|xml|zip)|text\/xml|binary\/.*)?$/;
/** What sort it is by what it says it is, and by the end of its name where that says nothing. */
export function sortOfFile(x: Pick<KeptFile, 'title' | 'mime'>): { is: Is; film?: true } {
  const mime = (x.mime ?? '').toLowerCase().split(';')[0]!.trim(), end = /\.([a-z0-9]{2,8})$/i.exec(x.title.trim())?.[1]?.toLowerCase() ?? '', by = (all: string) => all.split(' ').includes(end);
  if (by('gpx fit tcx') || /gpx|garmin|vnd\.ant\.fit|tcx/.test(mime)) return { is: 'rides' }; if (mime.startsWith('image/')) return { is: 'photos' }; if (mime.startsWith('video/')) return { is: 'photos', film: true };
  if (/^text\/(?!xml)|^application\/(?:pdf|rtf|msword|csv)$|ms-(?:excel|powerpoint|word)|opendocument|officedocument|iwork|apple\.(?:pages|numbers|keynote)/.test(mime)) return { is: 'papers' }; if (!BARE.test(mime)) return { is: 'other' };
  return by('pdf doc docx odt rtf pages txt md xls xlsx ods csv numbers ppt pptx odp key') ? { is: 'papers' } : by('jpg jpeg png gif webp avif heic heif tif tiff') ? { is: 'photos' } : by('mov mp4 m4v webm avi mkv') ? { is: 'photos', film: true } : { is: 'other' };
}
export interface RoomPart { id: Is; label: string; bytes: number; /** nothing for what's in no sort, which is grey */ ink?: number }
/** In this order, none of them empty, and they come to all that's `used`: what's left over, with the Bin and what files were before, is Other. Null where it can't be all of it: this device hasn't all `count` of them, or the two don't agree, or there's only the one sort. */
export function roomParts(files: readonly KeptFile[], used: number, count: number): RoomPart[] | null {
  const own = files.filter((f) => f.own), of = { papers: 0, photos: 0, rides: 0 }; let film = false; for (const f of own) { const { is, film: moves } = sortOfFile(f); if (is === 'other') continue; of[is] += f.size ?? 0; film ||= !!moves; }
  if (!used || own.length !== count || of.papers + of.photos + of.rides > used) return null;
  // (one that's too little to see is in with the rest)
  const named = ([['papers', 'Papers'], ['photos', film ? 'Photos and videos' : 'Photos'], ['rides', 'Ride files']] as const).filter(([id]) => of[id] * 200 >= used && of[id] > 0).map(([id, label]): RoomPart => ({ id, label, bytes: of[id], ink: INK[id] })), rest = used - named.reduce((n, x) => n + x.bytes, 0), all: RoomPart[] = rest > 0 ? [...named, { id: 'other', label: 'Other', bytes: rest }] : named; return all.length < 2 ? null : all;
}
