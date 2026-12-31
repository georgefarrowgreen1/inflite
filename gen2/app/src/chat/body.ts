// What's inside a message, read field by field. It was written on somebody else's device, perhaps by a program that isn't InFlite, so nothing in it is what it says it is
// until it's been looked at here: what isn't known is left alone, what's too long is cut, and a part that's wrong is dropped without losing the words. Nothing here
// throws. What came from the older InFlite is read into the same shape. And the links in someone's words: only those that are one.
import type { Body, Card, Mark, Sent } from './index.ts';
import { linkTo } from '../parts/note.ts';

/** The most of each there may be. Someone writing more is told so before it's sent (send.ts): cutting is only for what others send. */
export const MOST = { words: 8000, quote: 120, files: 10, tiny: 900, note: 6000, lines: 200, line: 500, title: 200, name: 180, place: 300, alt: 1000, options: 8, peaks: 48 } as const;
type Loose = Record<string, unknown>;
const isObj = (x: unknown): x is Loose => !!x && typeof x === 'object' && !Array.isArray(x);
/** The first `most` letters, never half of one. */
export const cut = (s: string, most: number): string => { const t = s.slice(0, most); return s.length > most && /[\ud800-\udbff]$/.test(t) ? t.slice(0, -1) : t; };
// (letters that turn others round can make one name look like another, as can those nobody sees)
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const words = (x: unknown, most: number): string => typeof x === 'string' ? cut(x.replaceAll('\u0000', ''), most) : '';
/** Something on one line: a title, a name. */
const line = (x: unknown, most: number): string => typeof x === 'string' ? cut(x.slice(0, most * 4).replace(/\s+/g, ' ').replace(HIDDEN, '').trim(), most) : '';
const id = (x: unknown): x is string => typeof x === 'string' && /^[a-z]{2,8}_[A-Za-z0-9_-]{1,80}$/.test(x), msg = (x: unknown): x is string => id(x) && x.startsWith('msg_');
const num = (x: unknown, from: number, to: number): x is number => typeof x === 'number' && x >= from && x <= to, whole = (x: unknown, from: number, to: number): x is number => num(x, from, to) && Number.isInteger(x);
/** A moment, as InFlite writes them. */
const when = (x: unknown): string | undefined => typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,6})?)?(Z|[+-]\d\d:\d\d)$/.test(x) && Number.isFinite(Date.parse(x)) ? x : undefined;
const day = (x: unknown): string | undefined => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && new Date(`${x}T00:00:00Z`).toJSON()?.startsWith(x) ? x : undefined;
const zone = (x: unknown): string | undefined => { if (typeof x !== 'string' || x.length > 60) return undefined; try { new Intl.DateTimeFormat('en-GB', { timeZone: x }); return x; } catch { return undefined; } };
/** Only what's there. */
const some = <T extends object>(o: T): { [K in keyof T]: Exclude<T[K], undefined> } => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as never;

/* ---- a file ---- */
/** What a browser may be told a file is. Anything else, a page or a drawing with a script in it above all, is only bytes: one that's opened from here is at InFlite's own address. */
const KINDS: [Sent['kind'], RegExp][] = [['photo', /^image\/(jpeg|png|webp|gif|avif)$/], ['video', /^video\/[\w.+-]{1,60}$/], ['voice', /^audio\/[\w.+-]{1,60}$/]];
const PLAIN = /^(image\/(jpeg|png|webp|gif|avif|bmp|tiff|heic|heif)|(audio|video)\/(?!.*xml)[\w.+-]{1,60}|text\/(plain|csv|calendar)|application\/(pdf|zip|rtf|msword|gpx\+xml|vnd\.(?!.*\+xml)[\w.+-]{1,90}))$/;
export const mimeOf = (x: unknown): string => { const m = typeof x === 'string' ? x.split(';')[0]!.trim().toLowerCase() : ''; return PLAIN.test(m) ? m : 'application/octet-stream'; };
export const nameOf = (x: unknown): string => line(typeof x === 'string' ? x.replace(/[/\\]/g, '_') : x, MOST.name).replace(/^\.+/, '');
/** Films InFlite can take where they were taken out of, by what they're called (film.ts). Any other goes as a file does, just as it is. */
export const isFilm = (mime: string | undefined): boolean => /^video\/(mp4|quicktime|3gpp2?|x-m4v|webm)$/.test((mime ?? '').split(';')[0]!.trim().toLowerCase());
const TINY = 'data:image/jpeg;base64,';
/** A very small picture, whole, so that it can be drawn as it is. */
function tinyOf(x: unknown): string | undefined { if (typeof x !== 'string') return undefined; const s = x.startsWith(TINY) ? x.slice(TINY.length) : x; return s.length <= Math.ceil(MOST.tiny / 3) * 4 && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(s) ? TINY + s : undefined; }
function sentOf(x: unknown): Sent | null {
  if (!isObj(x) || !id(x.id) || !x.id.startsWith('cfl_') || typeof x.k !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(x.k)) return null; const mime = mimeOf(x.mime), fits = KINDS.find(([k]) => k === x.kind)?.[1];
  // (something called a photo that isn't one can still be saved)
  const kind = fits?.test(mime) ? x.kind as Sent['kind'] : 'file', shown = kind === 'photo' || kind === 'video', size = whole(x.size, 0, 1e9) ? x.size : 0, wide = shown && whole(x.w, 1, 100_000) && whole(x.h, 1, 100_000);
  const peaks = kind === 'voice' && Array.isArray(x.peaks) ? x.peaks.slice(0, MOST.peaks) : undefined;
  return some({ id: x.id, k: x.k, kind, name: nameOf(x.name), mime, size, w: wide ? x.w as number : undefined, h: wide ? x.h as number : undefined, tiny: shown ? tinyOf(x.tiny) : undefined, secs: (kind === 'voice' || kind === 'video') && num(x.secs, 0, 86_400) ? x.secs : undefined,
    peaks: peaks?.every((n) => num(n, 0, 31)) ? peaks.map((n) => Math.round(n as number)) : undefined, once: x.once === true ? true as const : undefined, alt: words(x.alt, MOST.alt).trim() }) as Sent;
}

/* ---- a card ---- */
const optionOf = (x: unknown) => isObj(x) && typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id) && when(x.starts) ? some({ id: x.id, starts: x.starts as string, ends: after(when(x.ends), x.starts as string) }) as { id: string; starts: string; ends?: string } : null;
const after = (end: string | undefined, start: string | undefined) => end && start && Date.parse(end) > Date.parse(start) ? end : undefined;
/** Null when it isn't one, or it's one this InFlite doesn't have. */
export function cardOf(x: unknown): Card | null {
  if (!isObj(x)) return null; const title = line(x.title, MOST.title), place = line(x.place, MOST.place);
  switch (x.is) {
    case 'event': { const starts = when(x.starts), allDay = starts ? undefined : day(x.allDay); return title && (starts || allDay) ? some({ is: 'event' as const, title, starts, ends: after(when(x.ends), starts), allDay, zone: zone(x.zone), place, notes: words(x.notes, MOST.note).trim(), item: id(x.item) ? x.item : undefined }) as Card : null; }
    case 'times': {
      const options = (Array.isArray(x.options) ? x.options.slice(0, 40) : []).map(optionOf).filter((o) => !!o).filter((o, i, all) => all.findIndex((p) => p.id === o.id) === i).slice(0, MOST.options);
      return title && options.length > 1 ? some({ is: 'times' as const, title, place, options, settled: options.find((o) => o.id === x.settled)?.id }) as Card : null;
    }
    case 'note': {
      const text = words(x.text, MOST.note), list = (Array.isArray(x.list) ? x.list.slice(0, MOST.lines) : []).filter(isObj).map((l) => ({ t: line(l.t, MOST.line), done: l.done === true })).filter((l) => l.t);
      return title || text.trim() || list.length ? some({ is: 'note' as const, title: title || 'A note', text, list: list.length ? list : undefined }) as Card : null;
    }
    case 'place': { const name = line(x.name, MOST.title), there = num(x.lat, -90, 90) && num(x.lon, -180, 180); return name ? some({ is: 'place' as const, name, address: line(x.address, MOST.place), lat: there ? x.lat as number : undefined, lon: there ? x.lon as number : undefined }) as Card : null; }
    case 'item': return title && id(x.id) && x.id.startsWith('itm_') && id(x.space) && typeof x.type === 'string' && /^[a-z][a-z_-]{0,40}$/.test(x.type) ? { is: 'item', id: x.id, type: x.type, title, space: x.space } : null;
    default: return null;
  }
}

/* ---- all of it ---- */
/** What's in one, or `newer` when it takes a newer InFlite to read it. Null: there's nothing in it. */
export function readBody(x: unknown): Body | 'newer' | null {
  if (!isObj(x)) return null; if (typeof x.v === 'number' && x.v > 1) return 'newer';
  const t = words(x.t, MOST.words), files = (Array.isArray(x.files) ? x.files.slice(0, MOST.files) : []).map(sentOf).filter((f, i, all) => !!f && all.findIndex((g) => g?.id === f.id) === i) as Sent[], card = cardOf(x.card);
  const re = isObj(x.re) && msg(x.re.id) && id(x.re.by) ? { id: x.re.id, by: x.re.by, t: line(x.re.t, MOST.quote) } : undefined;
  if (!t.trim() && !files.length && !card) return x.card || (Array.isArray(x.files) && x.files.length) ? 'newer' : null;
  let last = 0; const at = (Array.isArray(x.at) ? x.at.slice(0, 50) : []).flatMap((a) => { if (!isObj(a) || !id(a.who) || !whole(a.from, last, t.length) || !whole(a.to, (a.from as number) + 1, t.length)) return []; last = a.to as number; return [{ who: a.who, from: a.from as number, to: last }]; });
  const list = isObj(x.list) && whole(x.list.n, 0, 1e9) && typeof x.list.h === 'string' && /^[A-Za-z0-9_-]{43}$/.test(x.list.h) ? { n: x.list.n as number, h: x.list.h } : undefined;
  return some({ v: 1 as const, t: t.trim() ? t : undefined, re, files: files.length ? files : undefined, card: card ?? undefined, fwd: x.fwd === true ? true as const : undefined, at: at.length ? at : undefined, list }) as Body;
}
// One emoji, and nothing else: a mark is drawn small, beside everyone else's. (With all that one can be made of: a skin, a joiner, a flag, a key.)
const EMOJI = /^(?:\p{RI}{2}|[0-9#*]\ufe0f?\u20e3|\p{Extended_Pictographic}(?:\ufe0f|\p{EMod})?(?:[\u{e0020}-\u{e007f}]+)?(?:\u200d\p{Extended_Pictographic}(?:\ufe0f|\p{EMod})?)*)$/u;
export const oneEmoji = (x: unknown): x is string => typeof x === 'string' && x.length <= 40 && EMOJI.test(x);
export function readMark(x: unknown): Mark | null {
  if (!isObj(x)) return null; const r = oneEmoji(x.r) ? x.r : undefined, say = x.say === 'yes' || x.say === 'maybe' || x.say === 'no' ? x.say : undefined;
  const picks = Array.isArray(x.picks) ? [...new Set(x.picks.slice(0, 40).filter((p): p is string => typeof p === 'string' && /^[\w-]{1,40}$/.test(p)))].slice(0, MOST.options) : undefined;
  return r || say || picks ? some({ r, say, picks }) as Mark : null;
}

/* ---- from the older InFlite ---- */
const b64 = (x: unknown, n: number): x is string => typeof x === 'string' && x.length === n && /^[A-Za-z0-9+/]+=*$/.test(x);
/** What its client put in a message: `t`, a photo or a file in `p`, a recording in `v`, what it answers in `q`. Its cards always came with words that say the same, so those are what's read.
 *  `who`: whose account one of its ids is now. A file's `k` is its key and the other half of what opens it, as `key.iv` (media.ts). */
export function readOld(x: unknown, was: { id: string }, who: (gen1: string) => string): Body | null {
  if (!isObj(x)) return null; const t = words(x.t, MOST.words), q = isObj(x.q) && typeof x.q.id === 'string' && msg(`msg_${x.q.id}`) && typeof x.q.from === 'string' ? { id: `msg_${x.q.id}`, by: who(x.q.from), t: line(x.q.t, MOST.quote) } : undefined;
  const key = (o: Loose) => b64(o.k, 44) && b64(o.iv, 16) ? { id: `cfl_${was.id}`, k: `${o.k}.${o.iv}` } : null; let file: Sent | null = null;
  if (isObj(x.v)) { const k = key(x.v), d = x.v.d, /* (its own are forty letters, 0 to f) */ w = typeof x.v.w === 'string' && /^[0-9a-f]{1,48}$/.test(x.v.w) ? [...x.v.w].map((c) => parseInt(c, 16)) : Array.isArray(x.v.w) ? x.v.w.slice(0, MOST.peaks) : [], high = Math.max(1, ...w.filter((n): n is number => num(n, 0, 1e6))); if (k) file = some({ ...k, kind: 'voice' as const, mime: KINDS[2]![1].test(mimeOf(x.v.m)) ? mimeOf(x.v.m) : 'audio/mp4', size: 0, secs: num(d, 1, 86_400_000) ? Math.round(d / 100) / 10 : undefined, peaks: w.length && w.every((n) => num(n, 0, 1e6)) ? w.map((n) => Math.round(n as number / high * 31)) : undefined }) as Sent; }
  else if (isObj(x.p)) {
    const p = x.p, k = key(p), f = isObj(p.f) ? p.f : null, wide = whole(p.w, 1, 100_000) && whole(p.h, 1, 100_000);
    if (k) file = (f ? some({ ...k, kind: 'file' as const, name: nameOf(f.n) || 'Attachment', mime: mimeOf(f.m), size: whole(f.s, 0, 1e9) ? f.s : 0 }) : some({ ...k, kind: 'photo' as const, mime: p.m === 'image/gif' ? 'image/gif' : 'image/jpeg', size: 0, w: wide ? p.w as number : undefined, h: wide ? p.h as number : undefined })) as Sent;
  }
  return t.trim() || file ? some({ v: 1 as const, t: t.trim() ? t : undefined, re: q, files: file ? [file] : undefined }) as Body : null;
}

/* ---- links ---- */
export interface LinkIn { from: number; to: number; /** where it goes */ href: string; /** the site's own name, or the address that's written to */ site: string }
const LIKE = /(?:https?:\/\/|www\.)[^\s<>"'`]+|(?:mailto:|tel:)?[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+|tel:\+?[\d-]{3,20}/giu;
/** The links in someone's words, and nothing that only looks like one: a link goes to a site or an address, and says where. One with a name before its site (a bank's, say, and an @) is
 *  somebody pretending, so it's only words. */
export function linksIn(t: string): LinkIn[] {
  const out: LinkIn[] = [];
  for (const m of t.slice(0, MOST.words).matchAll(LIKE)) {
    let s = m[0]; const from = m.index; if (from && /[\w@/:.]/.test(t[from - 1]!)) continue;
    // (the end of a sentence isn't the link's, nor is a bracket that was opened before it)
    for (;;) { const c = s.at(-1)!; if (/[.,;:!?…’”*_~\]}]/.test(c) || c === ')' && s.split(')').length > s.split('(').length) s = s.slice(0, -1); else break; }
    const href = linkTo(/^www\./i.test(s) ? `https://${s}` : /^(https?|mailto|tel):/i.test(s) ? s : `mailto:${s}`); if (!href) continue;
    if (/^http/i.test(href)) { let u: URL; try { u = new URL(href); } catch { continue; } if (u.username || u.password || !/^(?:[^.]+\.)+[^.\d][^.]*$/.test(u.hostname)) continue; out.push({ from, to: from + s.length, href: u.href, site: u.hostname.replace(/^www\./, '') }); }
    else out.push({ from, to: from + s.length, href, site: href.replace(/^(mailto|tel):/i, '') });
  }
  return out;
}
/** What stands for it in one line: a list's, a quote's, a notice's. */
export function inShort(b: Body): string {
  if (b.t?.trim()) return cut(b.t.replace(/\s+/g, ' ').trim(), MOST.quote); const f = b.files ?? [], c = b.card, one = f[0], all = (k: Sent['kind']) => f.every((x) => x.kind === k);
  if (one) return one.once ? 'Photo, to see once' : f.length > 1 ? all('photo') ? `${f.length} photos` : all('video') ? `${f.length} videos` : `${f.length} files` : one.kind === 'photo' ? 'Photo' : one.kind === 'video' ? 'Video' : one.kind === 'voice' ? 'Recording' : one.name ?? 'A file';
  return !c ? 'A message' : c.is === 'place' ? c.name : c.title;
}
