// Hands the app what's too big for a paper, in pieces, by its key: a picture at the size it's looked at, a film from a chat (which is only in this page's memory, and can't be asked for from anywhere else) and a letter's clean copy. Each once, until the app's let
// go of it all. None of it's ever in a paper, and the app keeps none of it past when they've gone.
import { blobAt } from '../parts/blobs.ts';
import { ask } from '../native.ts';
import { base64 } from './small.ts';

/** As many bytes as go at a time, and as many as the app takes in all. */
export const PIECE = 600_000, MOST = { pic: 12_000_000, film: 400_000_000, letter: 9_000_000 };
/** As large as a picture's ever looked at: four times as close on the largest iPhone is a little over this. */
const ACROSS = 3200;
type Sort = keyof typeof MOST;
const sent = new Map<string, string>(); let times = 0;
/** The last few letters, made ready (./whole.ts). They go with the rest. */
export const letters = new Map<string, { body: string; own: boolean; night?: true }>();
/** All of it's to be sent again: the app has let go of what it had. */
export const forgetBig = (): void => { sent.clear(); letters.clear(); };
/** This one is, whatever became of it. Its key's another, so what was still on its way by the last isn't taken for it. */
export const againBig = (src: string): void => { sent.delete(src); };
export type Tells = (m: { key: string; sort: Sort; at: number; whole: number; bytes: string }) => Promise<unknown>;
/** In order, each once the last has been taken. */
export async function inPieces(key: string, sort: Sort, all: Blob, tell: Tells, still: () => boolean = () => true): Promise<boolean> {
  if (!all.size || all.size > MOST[sort]) return false;
  for (let at = 0; at < all.size; at += PIECE) { if (!still()) return false; await tell({ key, sort, at, whole: all.size, bytes: base64(new Uint8Array(await all.slice(at, at + PIECE).arrayBuffer())) }); } return true;
}
function send(src: string, sort: Sort, make: () => Promise<Blob>): string {
  const had = sent.get(src); if (had) return had; const key = `big:${sort}:${(++times).toString(36)}-${Date.now().toString(36)}`; sent.set(src, key);
  // (one that couldn't be made is asked for again as they press Try again, by another key)
  void make().then((all) => inPieces(key, sort, all, (m) => ask('native.big', m), () => sent.get(src) === key)).then((ok) => { if (!ok) throw new Error('too big'); }).catch(() => { if (sent.get(src) === key) void ask('native.big', { key, sort, at: 0, whole: 0, bytes: '' }).catch(() => {}); }); return key;
}
/** (drawn again, and not as it came: what was written in it, such as where it was taken, stays here) */
async function large(src: string): Promise<Blob> {
  const pic = new Image(); pic.src = src; await pic.decode(); const by = Math.min(1, ACROSS / Math.max(pic.naturalWidth, pic.naturalHeight)), c = new OffscreenCanvas(Math.max(1, Math.round(pic.naturalWidth * by)), Math.max(1, Math.round(pic.naturalHeight * by))), on = c.getContext('2d')!; on.fillStyle = 'white'; on.fillRect(0, 0, c.width, c.height); on.drawImage(pic, 0, 0, c.width, c.height); return c.convertToBlob({ type: 'image/jpeg', quality: .88 });
}
export const bigPic = (src: string): string => send(src, 'pic', () => large(src));
/** One of InFlite's own addresses as it is, for the app to ask for as this page would; one that's only here, handed over. */
export function bigFilm(src: string): string | undefined { const b = blobAt(src); if (b) return send(src, 'film', () => Promise.resolve(b)); if (!URL.canParse(src, location.href)) return undefined; const u = new URL(src, location.href); return u.origin === location.origin && !u.hash ? u.pathname + u.search : undefined; }
export const bigLetter = (body: string): string | undefined => { const had = sent.get(body); if (had) return had; const all = new Blob([body]); return all.size && all.size <= MOST.letter ? send(body, 'letter', () => Promise.resolve(all)) : undefined; };
