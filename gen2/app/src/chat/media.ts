// Photos, films, recordings and files. Each is sealed under a key of its own, here, before it goes anywhere, and what this device keeps of one is what
// InFlite has of it: letters nobody can read without the message it came in. They're opened as they're looked at, and the least recently looked at go when
// there's too much. A photo is always drawn again before it's sent (or copied, if it moves: gif.ts), so that nothing's in it but the picture: not where it was
// taken, nor on whose phone. A film loses the same, and is otherwise as it was: film.ts.
import { effect, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { CallFailed, failed, type Call } from '@inflite/client';
import type { Said } from '@inflite/contract';
import { LockError, openFile, openGen1File, sealFile } from '@inflite/crypto';
import { dropUrl, urlFor } from '../parts/blobs.ts';
import type { Put, Sent } from './index.ts';
import { bareFilm } from './film.ts';
import { bareGif, isGif } from './gif.ts';
import { MOST_FILES, newChatId, type ChatDb, type FileHere, type OutFile, type Write } from './store.ts';

/** What's drawn of a picture: a JPEG no wider or taller than `most`. Throws when this browser can't read it. */
export type Draw = (file: Blob, most: number, quality: number) => Promise<{ blob: Blob; w: number; h: number }>;
type Where = Pick<Said, 'id' | 'chat' | 'form' | 'was'>;
export interface MediaDeps { db: ChatDb; call: Call; online: ReadonlySignal<boolean>; now?(): number; draw?: Draw; /** what a film's like, as far as it can be told */ film?(file: Blob): Promise<Partial<Pick<Sent, 'w' | 'h' | 'secs' | 'tiny'>>>; /** the most that's kept here, in bytes */ most?: number }
export interface Media {
  /** Makes one ready to go: smaller if it's a photo, sealed, and in `files` as still to go up. `sent` goes in the message, `out` in what's waiting. The same `Put` in the same chat
   *  is only ever done once. Throws, ready to show, for one that can't be sent. */ ready(chat: string, p: Put): Promise<{ sent: Sent; out: OutFile }>;
  /** One that was made ready before this page was opened. */ knows(chat: string, p: Put, sent: Sent): void;
  /** For the same write as takes the message out of `out`: they're up. One to be seen once isn't kept here. */ up(files: OutFile[]): Promise<Write[]>;
  /** These aren't going after all. One that something in `out` still wants stays. */ drop(files: string[]): Promise<void>;
  /** The file itself, opened: from this device, or from InFlite and then kept here, sealed. For one from the older Chat, `sent.k` is its key and its iv with a dot between. */ file(said: Where, sent: Sent): Promise<File>;
  /** The same as an address, for as long as anybody's using it. Undefined while it's coming; null when it can't be had now. */ look(said: Where, sent: Sent): { url: ReadonlySignal<string | null | undefined>; use(): () => void };
  /** How much there is here, in bytes. */ size(): Promise<number>; /** All that can be had again. */ clear(): Promise<void>;
  stop(): void;
}
/** The most one may be, as InFlite has it; how big a photo is; and how small what stands for it is until it's here. */
const MOST = 25 * 1024 * 1024, ACROSS = 2048, TINY = 24, TINY_MOST = 900, DAY = 864e5, /** how long an address outlives the last that used it, so that scrolling back isn't opening it again */ LINGERS = 30e3;
const cannot = (words: string) => new CallFailed('cannot', words), TOO_BIG = 'A file sent in a chat can be up to 25 MB.';
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer()), whole = (u: Uint8Array): ArrayBuffer => (u.byteLength === u.buffer.byteLength ? u.buffer : u.slice().buffer) as ArrayBuffer;
async function letters(b: Blob): Promise<string> { let s = ''; for (const x of await bytesOf(b)) s += String.fromCharCode(x); return btoa(s); }
const drawn = async (pic: CanvasImageSource, width: number, height: number, most: number, quality: number) => {
  const by = Math.min(1, most / Math.max(width, height)), w = Math.max(1, Math.round(width * by)), h = Math.max(1, Math.round(height * by)), c = new OffscreenCanvas(w, h), at = c.getContext('2d')!;
  // (a JPEG has no see-through: what was, is white)
  at.fillStyle = 'white'; at.fillRect(0, 0, w, h); at.drawImage(pic, 0, 0, w, h); return { blob: await c.convertToBlob({ type: 'image/jpeg', quality }), w, h };
};
const drawHere: Draw = async (file, most, quality) => { const pic = await createImageBitmap(file, { imageOrientation: 'from-image' }); try { return await drawn(pic, pic.width, pic.height, most, quality); } finally { pic.close(); } };
const tinyOf = (b: Blob): Promise<string | undefined> => b.size <= TINY_MOST ? letters(b).then((s) => `data:image/jpeg;base64,${s}`) : Promise.resolve(undefined);
/** How big a film is, how long, and its first picture. One this browser can't play goes as it is. */
async function filmHere(file: Blob): Promise<Partial<Pick<Sent, 'w' | 'h' | 'secs' | 'tiny'>>> {
  const v = document.createElement('video'), url = URL.createObjectURL(file), comes = (what: string) => new Promise<void>((ok, no) => { v.addEventListener(what, () => ok(), { once: true }); v.addEventListener('error', () => no(new Error('not a film')), { once: true }); setTimeout(() => no(new Error('too slow')), 4000); });
  try {
    v.muted = true; v.playsInline = true; v.preload = 'auto'; const known = comes('loadeddata'); v.src = url; await known; const { videoWidth: w, videoHeight: h, duration } = v;
    return { ...(w && h ? { w, h, tiny: await drawn(v, w, h, TINY, .5).then((d) => tinyOf(d.blob)).catch(() => undefined) } : {}), ...(Number.isFinite(duration) && duration > 0 ? { secs: Math.round(duration * 10) / 10 } : {}) };
  } catch { return {}; } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
const ENDS: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'video/webm': 'webm', 'video/quicktime': 'mov', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3' }, CALLED = { photo: ['Photo', 'jpg'], video: ['Video', 'mp4'], voice: ['Recording', 'm4a'], file: ['File', ''] } as const;
const named = (s: Sent) => { if (s.name) return s.name; const [name, end] = CALLED[s.kind], e = s.kind === 'file' ? '' : ENDS[s.mime] ?? end; return e ? `${name}.${e}` : name; };
/** One of these, with only what there is of it. */
const some = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export function media(d: MediaDeps): Media {
  const { db, call } = d, now = d.now ?? Date.now, draw = d.draw ?? drawHere, film = d.film ?? filmHere, most = d.most ?? MOST_FILES; let over = false;
  type Ready = { sent: Sent; out: OutFile }; const made = new Map<string, Promise<Ready>>();

  /* ---- on this device ---- */
  /** Lets go of those looked at longest ago, until there's room for this many more. */
  async function trim(more = 0): Promise<void> {
    const all = await db.filesHere(); let n = all.reduce((sum, f) => sum + f.size, more); const w: Write[] = []; for (const f of all) { if (n <= most || f.used === Infinity) break; w.push({ in: 'files', drop: f.id }); n -= f.size; } if (w.length) await db.write(w);
  }
  const keep = async (f: FileHere): Promise<void> => { await trim(f.size); await db.write([{ in: 'files', put: f }]); };

  /* ---- going ---- */
  async function photo(p: Put): Promise<{ bytes: Uint8Array; sent: Omit<Sent, 'id' | 'k'> }> {
    let big: Awaited<ReturnType<Draw>>; try { big = await draw(p.file, ACROSS, .85); } catch { throw cannot('That picture can’t be opened here. Send it as a file, or save it as a JPEG.'); }
    // (one that moves would stop if it were drawn, so it's copied, and one that can't be is still. What's to be seen once has nothing to stand for it, however small)
    const moves = isGif(await bytesOf(p.file.slice(0, 6))) ? bareGif(await bytesOf(p.file)) : null, bytes = moves ?? await bytesOf(big.blob), tiny = p.once ? undefined : await draw(big.blob, TINY, .5).then((t) => tinyOf(t.blob)).catch(() => undefined);
    return { bytes, sent: some({ kind: 'photo', mime: moves ? 'image/gif' : 'image/jpeg', size: bytes.length, w: big.w, h: big.h, tiny, once: p.once ? true : undefined, alt: p.alt?.trim() || undefined }) };
  }
  async function other(p: Put): Promise<{ bytes: Uint8Array; sent: Omit<Sent, 'id' | 'k'> }> {
    if (p.file.size > MOST) throw cannot(TOO_BIG); if (!p.file.size) throw cannot(`${p.name ? `“${p.name}”` : 'That file'} is empty.`); let bytes: Uint8Array;
    try { bytes = await bytesOf(p.file); } catch { throw cannot(`${p.name ? `“${p.name}”` : 'That file'} can’t be read any more. Choose it again.`); }
    if (p.kind === 'video' && !bareFilm(bytes)) throw cannot('That video may say where it was taken, and InFlite can’t take that out. Send it as a file, or save it as an MP4.');
    const seen = p.kind === 'video' ? await film(p.file) : {}; if (p.once) delete seen.tiny;
    return { bytes, sent: some({ kind: p.kind, name: p.kind === 'voice' ? undefined : p.name?.slice(0, 180) || undefined, mime: p.file.type.split(';')[0]!.trim().toLowerCase() || 'application/octet-stream', size: bytes.length, ...seen, ...(p.secs === undefined ? {} : { secs: p.secs }), peaks: p.peaks, once: p.once ? true : undefined, alt: p.alt?.trim() || undefined }) };
  }
  async function make(chat: string, p: Put): Promise<Ready> {
    const { bytes, sent } = await (p.kind === 'photo' ? photo(p) : other(p)); if (bytes.length > MOST) throw cannot(TOO_BIG);
    const id = newChatId('cfl'), { k, data } = await sealFile(chat, id, bytes);
    try { await keep({ id, chat, data: whole(data), size: data.byteLength, used: Infinity, out: true, made: now() }); } catch (e) { throw /Quota/.test((e as Error).name) ? cannot('There isn’t room left on this device for that file.') : e; }
    return { sent: { id, k, ...sent }, out: some({ id, size: data.byteLength, once: p.once ? true : undefined }) };
  }
  const keyOf = (chat: string, p: Put) => `${chat} ${p.id}`;

  /* ---- come ---- */
  const coming = new Map<string, Promise<ArrayBuffer>>();
  const fetched = (said: Where, id: string): Promise<ArrayBuffer> => {
    const had = coming.get(id); if (had) return had;
    const go = (async () => {
      const r = await call('chat.file.get', { params: { id: said.chat, file: id } }); let data: ArrayBuffer; try { data = await r.arrayBuffer(); } catch { throw new CallFailed('offline'); }
      // (it may have been taken back meanwhile, and one that isn't kept is only fetched again)
      if (!over) try { const is = said.id ? await db.said(said.id) : undefined; if (is && !is.back) await keep({ id, chat: said.chat, data, size: data.byteLength, used: now() }); } catch { /* no room */ } return data;
    })(); coming.set(id, go); void go.catch(() => {}).finally(() => { coming.delete(id); }); return go;
  };
  const opened = async (said: Where, sent: Sent, data: ArrayBuffer): Promise<Uint8Array> => {
    if (said.form !== 1) return openFile(said.chat, sent.id, sent.k, new Uint8Array(data)); const [k = '', iv = ''] = sent.k.split('.');
    return openGen1File(said.was?.id ?? said.id.slice(4), { k, iv }, new Uint8Array(data), sent.kind === 'voice' ? 'voice' : 'photo');
  };
  async function file(said: Where, sent: Sent): Promise<File> {
    const had = await db.get('files', sent.id).catch(() => undefined); let bytes: Uint8Array | undefined;
    if (had) try { bytes = await opened(said, sent, had.data); if (!had.out && now() - had.used > DAY) void db.write([{ in: 'files', put: { ...had, used: now() } }]).catch(() => {}); } catch (e) { if (!(e instanceof LockError) || had.out) throw e; /* (what's here is spoilt: InFlite's may not be) */ await db.write([{ in: 'files', drop: sent.id }]); }
    bytes ??= await opened(said, sent, await fetched(said, sent.id)); return new File([bytes as Uint8Array<ArrayBuffer>], named(sent), { type: sent.mime });
  }

  /* ---- looked at ---- */
  interface Looking { url: Signal<string | null | undefined>; n: number; asking: boolean; /** it isn't there, so asking again's no use */ never?: true; rest?: ReturnType<typeof setTimeout>; get(): void }
  const looks = new Map<string, Looking>(), shut = (id: string, l: Looking) => { clearTimeout(l.rest); looks.delete(id); const had = l.url.peek(); l.url.value = undefined; if (had) dropUrl(had); };
  function look(said: Where, sent: Sent) {
    let l = looks.get(sent.id); if (!l) {
      const at: Looking = l = { url: signal(undefined), n: 0, asking: false, get() {
        if (at.asking || at.never || at.url.peek()) return; at.asking = true;
        file(said, sent).then((f) => { if (over || looks.get(sent.id) !== at) return; at.url.value = urlFor(f); }, (e) => { at.never = failed(e).code === 'offline' || failed(e).retry || ['busy', 'slow_down', 'source_down'].includes(failed(e).code) ? undefined : true; at.url.value = null; }).finally(() => { at.asking = false; });
      } }; looks.set(sent.id, at);
    }
    const at = l; return { url: at.url, use() { looks.set(sent.id, at); at.n++; clearTimeout(at.rest); at.get(); let done = false; return () => { if (done) return; done = true; if (!--at.n) at.rest = setTimeout(() => shut(sent.id, at), LINGERS); }; } };
  }
  const off = effect(() => { if (d.online.value) for (const l of looks.values()) if (l.n && l.url.peek() === null) l.get(); });

  return {
    ready(chat, p) { const k = keyOf(chat, p), had = made.get(k); if (had) return had; const go = make(chat, p); made.set(k, go); void go.catch(() => { made.delete(k); }); return go; },
    knows(chat, p, sent) { const k = keyOf(chat, p); if (!made.has(k)) made.set(k, db.get('files', sent.id).then((f) => { if (!f) { made.delete(k); throw cannot('That file isn’t on this device any more. Choose it again.'); } return { sent, out: some({ id: sent.id, size: f.size, once: sent.once }) }; })), void made.get(k)!.catch(() => {}); },
    async up(files) { return (await Promise.all(files.map(async (f): Promise<Write[]> => { if (f.once) return [{ in: 'files', drop: f.id }]; const had = await db.get('files', f.id); if (!had?.out) return []; const { out: _, made: _m, ...is } = had; return [{ in: 'files', put: { ...is, used: now() } }]; }))).flat(); },
    async drop(files) {
      const wanted = new Set((await db.all('out')).flatMap((o) => 'files' in o ? o.files.map((f) => f.id) : [])), go = files.filter((f) => !wanted.has(f)); for (const [k, m] of made) void m.then((r) => { if (go.includes(r.sent.id)) made.delete(k); }, () => {});
      if (go.length) await db.write(go.map((f) => ({ in: 'files', drop: f })));
    },
    file, look, size: async () => (await db.filesHere()).reduce((n, f) => n + f.size, 0),
    async clear() { const w = (await db.filesHere()).flatMap((f): Write[] => f.used === Infinity ? [] : [{ in: 'files', drop: f.id }]); if (w.length) await db.write(w); },
    stop() { over = true; off(); for (const [id, l] of looks) shut(id, l); made.clear(); },
  };
}
