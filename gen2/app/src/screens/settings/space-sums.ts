// What the room their files take is made of, from what's on this device. Pure.
import type { Item } from '@inflite/contract';
export interface SpaceParts { /** in this order, and none that's empty. They come to all that's used */ parts: { id: 'papers' | 'photos' | 'rides' | 'other'; name: string; bytes: number }[] }
type Doc = Extract<Item, { type: 'document' }>;
const PAPER = /^(?:application\/(?:pdf|msword|rtf|vnd\.(?:ms-(?:excel|powerpoint|word)|openxmlformats-officedocument|oasis\.opendocument|apple\.(?:pages|numbers|keynote)).*)|text\/.*)$/, PAPERS = /\.(?:pdf|docx?|xlsx?|pptx?|od[tsp]|rtf|txt|md|csv|pages|numbers|key)$/i, PICTURE = /\.(?:jpe?g|png|gif|webp|heic|heif|avif|tiff?)$/i, FILM = /\.(?:mov|mp4|m4v|webm|avi|mkv)$/i, RIDE = /\.(?:gpx|fit|tcx)$/i;
/** `used`: all they're counted as using, so that what's left over is Other: the Bin and earlier versions, with any sort too little to see. Nothing where this device hasn't all `count` of them, or the two don't agree, or there's only the one.
 *  (The iPhone app's strip says the same four, by the same rules: ../../native/space-sums.ts) */
export function spaceOf(files: Item[], me: string, used: number, count: number): SpaceParts | null {
  let papers = 0, photos = 0, rides = 0, film = false; const mine = files.filter((i): i is Doc => i.type === 'document' && i.data.kind === 'file' && i.owner === me);
  for (const { title, data: d } of mine) {
    const n = d.size ?? 0, mime = (d.mime ?? '').split(';')[0]!.toLowerCase(); if (RIDE.test(title)) rides += n; else if (mime.startsWith('image/') || PICTURE.test(title)) photos += n; else if (mime.startsWith('video/') || FILM.test(title)) { photos += n; film = true; } else if (PAPER.test(mime) || PAPERS.test(title)) papers += n;
  }
  if (mine.length !== count || papers + photos + rides > used) return null; const seen = (n: number) => n * 200 >= used ? n : 0; papers = seen(papers); photos = seen(photos); rides = seen(rides);
  const other = used - papers - photos - rides, parts = [{ id: 'papers' as const, name: 'Papers', bytes: papers }, { id: 'photos' as const, name: film ? 'Photos and videos' : 'Photos', bytes: photos }, { id: 'rides' as const, name: 'Ride files', bytes: rides }, { id: 'other' as const, name: 'Other', bytes: other }].filter((p) => p.bytes > 0);
  return parts.length < 2 ? null : { parts };
}
