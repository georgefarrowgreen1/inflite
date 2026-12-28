// Where a photo or a film says it was taken, left out for anyone but whoever put it here. What's stored isn't touched: this finds the bytes that say
// it, once, and they're blanked as the file goes out. It stays the same length, so that a piece of it is still that piece and nothing has to be drawn again.
// Looked for by what's in a file, never by what it's called. (A camera that follows its own path all through a film, as some made for sport do, is left as it is.)

/** So many bytes at a place: all of one value, or these ones, in hex. */
export type Blank = [at: number, length: number, to: number | string];
export type Read = (at: number, length: number) => Promise<Uint8Array>;
type Kind = 'photo' | 'raw' | 'png' | 'film' | null;

/** How much is looked at in one go, and how far the pieces overlap: more than anything that's looked for by its first few bytes. */
const PIECE = 4 * 1024 ** 2, OVER = 1024, XMP = 512 * 1024, /** the most of a film's own description */ TOLD = 64 * 1024 ** 2, MOST = 2000;
const text = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const starts = (b: Uint8Array, at: number, s: string) => { for (let i = 0; i < s.length; i++) if (b[at + i] !== s.charCodeAt(i)) return false; return true; };
const hex = (b: number[]) => b.map((x) => (x & 255).toString(16).padStart(2, '0')).join('');
const big = (b: Uint8Array, at: number) => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;

/** A file read a piece at a time, as if it were all here. */
class Pieces {
  readonly read: Read; readonly size: number; #kept: { at: number; b: Uint8Array }[] = [];
  /** How much more of it can be looked at, the same part as often as it's gone back to. One made to be gone back to for ever isn't. */
  #left: number;
  constructor(read: Read, size: number) { this.read = read; this.size = size; this.#left = size * 4 + 32 * 1024 ** 2; }
  /** What's there: less than was asked for only at the end of the file. */
  async at(at: number, length: number): Promise<Uint8Array> {
    const n = Math.max(0, Math.min(length, this.size - at)); if (!n || at < 0) return new Uint8Array(0);
    if ((this.#left -= n + 256) < 0) throw new GaveUp();
    const had = this.#kept.find((k) => k.at <= at && at + n <= k.at + k.b.length); if (had) return had.b.subarray(at - had.at, at - had.at + n);
    const b = await this.read(at, Math.min(Math.max(n, 4096), this.size - at)); this.#kept = [{ at, b }, ...this.#kept.slice(0, 1)]; return b.subarray(0, n);
  }
}

const kindOf = (b: Uint8Array): Kind => b[0] === 0xff && b[1] === 0xd8 ? 'photo' : starts(b, 0, '\x89PNG') ? 'png' : starts(b, 0, 'GIF8') || (starts(b, 0, 'RIFF') && starts(b, 8, 'WEBP')) ? 'photo' : /^(II[*RU]|MM\0)/.test(text(b.subarray(0, 3))) ? 'raw'
  : starts(b, 4, 'ftyp') ? /^(hei|hev|avi|mif|msf)/.test(text(b.subarray(8, 11))) ? 'photo' : 'film' : ['moov', 'mdat', 'wide', 'free', 'skip'].some((t) => starts(b, 4, t)) ? 'film' : null;

/** What a camera says of a photo is in lists of entries, each saying where its value is. One of them leads to a list that's only about the place. */
async function exif(f: Pieces, from: number, kind: Kind, out: Blank[]) {
  const first = await f.at(from, 8), le = first[0] === 0x49, u16 = (b: Uint8Array, i: number) => le ? b[i]! | b[i + 1]! << 8 : b[i]! << 8 | b[i + 1]!, u32 = (b: Uint8Array, i: number) => le ? (b[i]! | b[i + 1]! << 8 | b[i + 2]! << 16 | b[i + 3]! << 24) >>> 0 : big(b, i);
  if (first.length < 8) return; const next = [u32(first, 4)], seen = new Set<number>(), SIZES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];
  const list = async (off: number) => { const at = from + off, n = u16(await f.at(at, 2), 0), b = n > 0 && n <= 1000 ? await f.at(at + 2, n * 12 + 4) : null; return b && b.length >= n * 12 ? { at, n, b } : null; };
  while (next.length && seen.size < 40) {
    const off = next.shift()!; if (off < 8 || seen.has(off)) continue; seen.add(off); const l = await list(off); if (!l) continue;
    for (let i = 0; i < l.n; i++) {
      const e = i * 12, tag = u16(l.b, e), type = u16(l.b, e + 2), count = u32(l.b, e + 4), value = u32(l.b, e + 8), link = (type === 4 || type === 13) && count > 0, long = (SIZES[type] ?? 1) * count;
      if (tag === 0x8825 && link && count === 1) {
        const place = await list(value); if (place) { for (let j = 0; j < place.n; j++) { const size = (SIZES[u16(place.b, j * 12 + 2)] ?? 1) * u32(place.b, j * 12 + 4), at = from + u32(place.b, j * 12 + 8); if (size > 4 && size <= 65536 && at + size <= f.size) out.push([at, size, 0]); } out.push([place.at, 2 + place.n * 12, 0]); }
        // (and the entry that led there is one nobody has a meaning for, in the same order among the rest)
        out.push([l.at + 2 + e, 12, hex(le ? [0x26, 0x88, 4, 0, 1, 0, 0, 0, 0, 0, 0, 0] : [0x88, 0x26, 0, 4, 0, 0, 0, 1, 0, 0, 0, 0])]);
      } else if (tag === 0x8769 && link) next.push(value);
      else if (tag === 0x14a && link) { if (count === 1) next.push(value); else { const b = await f.at(from + value, Math.min(count, 16) * 4); for (let j = 0; j + 4 <= b.length; j += 4) next.push(u32(b, j)); } }
      // (a maker's own notes may say it too, in ways of their own. An iPhone's don't, and say how bright it should be; and a raw file can't be opened without them)
      else if (tag === 0x927c && kind !== 'raw' && long > 4 && from + value + long <= f.size) { if (!starts(await f.at(from + value, 9), 0, 'Apple iOS')) out.push([from + value, long, 0]); }
      else if (tag === 0x83bb && long > 4) await captions(f, from + value, long, out);
    }
    if (l.b.length >= l.n * 12 + 4) next.push(u32(l.b, l.n * 12));
  }
}
/** What a newspaper's photo has: town, part of it, county and country, each after its number and how long it is. */
const TOWNS = new Set([0x1a, 0x1b, 0x5a, 0x5c, 0x5f, 0x64, 0x65]);
async function captions(f: Pieces, at: number, length: number, out: Blank[]) {
  const b = await f.at(at, Math.min(length, XMP)); for (let i = 0; i + 5 <= b.length && b[i] === 0x1c;) { const n = b[i + 3]! << 8 | b[i + 4]!; if (n & 0x8000) return; if (b[i + 1] === 2 && n && TOWNS.has(b[i + 2]!)) out.push([at + i + 5, Math.min(n, b.length - i - 5), 32]); i += 5 + n; }
}
const PLACE = '(?:[\\w.-]+:GPS[\\w.-]*|photoshop:(?:City|State|Country)|Iptc4xmpCore:(?:Location|CountryCode)|Iptc4xmpExt:(?:Location\\w*|City|Sublocation|ProvinceState|CountryName|CountryCode|WorldRegion))', AS_VALUE = new RegExp(`\\s${PLACE}\\s*=\\s*(?:"[^"]*"|'[^']*')`, 'gi'), AS_PART = new RegExp(`<(${PLACE})(?=[\\s/>])[^<>]*>`, 'gi');
/** The same again as words, which editing programs write. */
function words(s: string, at: number, out: Blank[]) {
  const open = new Set<string>(); let past = 0;
  for (const m of s.matchAll(AS_VALUE)) out.push([at + m.index, m[0].length, 32]);
  for (const m of s.matchAll(AS_PART)) { if (m.index < past || m[0].endsWith('/>') || open.has(m[1]!)) continue; const end = `</${m[1]!}>`, to = s.indexOf(end, m.index); if (to < 0) { open.add(m[1]!); continue; } past = to + end.length; out.push([at + m.index, past - m.index, 32]); }
}
const digit = (x: number | undefined) => x !== undefined && x >= 48 && x <= 57, POINT = /^[+-]\d{2,6}\.\d+[+-]\d{3,7}\.\d+(?:[+-]\d+(?:\.\d+)?)?(?:CRS\w+)?\/?/;

/** Looks through part of a file for anything that says a place, wherever it is: a photo may have another inside it, or a film after it. */
async function through(f: Pieces, from: number, to: number, kind: Kind, out: Blank[]) {
  let past = 0;
  for (let at = from; at < to && out.length < MOST; at += PIECE) {
    const b = await f.at(at, Math.min(PIECE + OVER, to - at)), end = Math.min(PIECE, b.length);
    for (let i = Math.max(0, past - at); i < end; i++) switch (b[i]) {
      case 0x49: if (b[i + 1] === 0x49 && b[i + 2] === 0x2a && b[i + 3] === 0) await exif(f, at + i, kind, out); break;
      case 0x4d: if (b[i + 1] === 0x4d && b[i + 2] === 0 && b[i + 3] === 0x2a) await exif(f, at + i, kind, out); break;
      case 0x3c: if (starts(b, i, '<x:xmpmeta')) { const s = text(await f.at(at + i, XMP)), stop = s.indexOf('</x:xmpmeta>'); words(stop < 0 ? s : s.slice(0, stop), at + i, out); if (stop > 0) { past = at + i + stop; i = past - at - 1; } } break;
      case 0x38: if (starts(b, i, '8BIM\x04\x04')) { const name = 7 + b[i + 6]!, h = await f.at(at + i + name + name % 2, 4); if (h.length === 4) await captions(f, at + i + name + name % 2 + 4, big(h, 0), out); } break;
      // (a film's place is a box of its own: it's one that's passed over, with nothing in it)
      case 0xa9: case 0x6c: if (starts(b, i, '\xa9xyz') || starts(b, i, 'loci\0\0\0\0')) { const h = await f.at(at + i - 4, 4), n = h.length === 4 ? big(h, 0) : 0; if (n > 12 && n <= 1024 && (b[i] === 0x6c || /[+-]\d/.test(text(b.subarray(i + 4, i + n - 4))))) out.push([at + i, 4, hex([0x66, 0x72, 0x65, 0x65])], [at + i + 4, n - 8, 0]); } break;
      case 0x2b: case 0x2d: if (digit(b[i + 1]) && digit(b[i + 2])) { const m = POINT.exec(text(b.subarray(i, i + 80))); if (m) out.push([at + i, m[0].length, 32]); } break;
    }
  }
}
let table: Uint32Array | undefined;
function check(b: Uint8Array): number[] { table ??= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }); let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255]! ^ (c >>> 8); c = ~c; return [c >>> 24, c >>> 16, c >>> 8, c]; }
/** A PNG is in parts, each with a sum of what's in it: what's changed has to add up. */
async function png(f: Pieces, out: Blank[]) {
  for (let at = 8, n = 0; at + 12 <= f.size && n < 100_000; n++) {
    const h = await f.at(at, 8), size = big(h, 0), type = text(h.subarray(4, 8)); if (h.length < 8 || type === 'IEND') return;
    if (size <= PIECE && /^(eXIf|iTXt|zTXt|tEXt)$/.test(type)) {
      const all = new Uint8Array(await f.at(at + 4, size + 4)), mine: Blank[] = [], said = text(all.subarray(4, 84));
      if (type === 'eXIf') await exif(f, at + 8, 'photo', mine); else if (/^(XML:com\.adobe\.xmp|Raw profile type )/i.test(said) || /gps|location|latitude|longitude|\bgeo|coordinates|place|city/i.test(size < 65_536 ? text(all.subarray(4)) : said)) mine.push([at + 8, size, 0]);
      if (mine.length) { blank(all, at + 4, mine); out.push(...mine, [at + 8 + size, 4, hex(check(all))]); }
    }
    at += 12 + size;
  }
}
/** A film's in boxes, one of which says what it is. What was filmed is passed over. */
async function film(f: Pieces, out: Blank[]) {
  for (let at = 0, n = 0; at + 8 <= f.size && n < 400; n++) {
    const h = await f.at(at, 16), short = big(h, 0), type = text(h.subarray(4, 8)), size = short === 1 && h.length === 16 ? big(h, 8) * 2 ** 32 + big(h, 12) : short || f.size - at; if (size < 8) return;
    if (!['mdat', 'free', 'skip', 'wide', 'ftyp', 'moof'].includes(type)) await through(f, at, Math.min(at + size, at + TOLD, f.size), 'film', out); at += size;
  }
}
/** All that says where it was taken, in the order it comes. Nothing, for a file that isn't a photo or a film. */
/** It would take too long to be sure of where it may say. */
export class GaveUp extends Error { constructor() { super('gave up'); } }
export async function placesIn(read: Read, size: number): Promise<Blank[]> {
  if (size < 32) return []; const f = new Pieces(read, size), kind = kindOf(await f.at(0, 32)), out: Blank[] = [];
  if (kind === 'png') await png(f, out); else if (kind === 'film') await film(f, out); else if (kind) await through(f, 0, size, kind, out);
  return out.sort((a, b) => a[0] - b[0]);
}
/** Blanks them in a piece of the file that begins at `at`. */
export function blank(b: Uint8Array, at: number, all: Blank[]) {
  for (const [from, length, to] of all) for (let i = Math.max(from, at), end = Math.min(from + length, at + b.length); i < end; i++) b[i - at] = typeof to === 'number' ? to : parseInt(to.slice((i - from) * 2, (i - from) * 2 + 2), 16);
}
/** The same as it goes by. */
export function blanking(at: number, all: Blank[]): TransformStream<Uint8Array, Uint8Array> {
  return new TransformStream({ transform(b, c) { const here = all.filter(([from, n]) => from < at + b.length && from + n > at); if (here.length) { b = new Uint8Array(b); blank(b, at, here); } at += b.length; c.enqueue(b); } });
}
