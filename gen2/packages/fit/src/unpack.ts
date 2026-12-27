// The one place anything packed is opened: a zip or gzip from a person, a service or a device. What comes out is counted as it
// comes, and stops at the most allowed. What a file says of itself decides nothing: it's only how much room to try first.
// The unpacking is done here because the platform's own can't be stopped in time: a Worker's DecompressionStream unpacks
// everything it's been given before the first piece can be read, and 25 MB can hold 25 GB.
import { crc32 } from './gen1.js';

type Bytes = Uint8Array<ArrayBuffer>;
/** The most, in bytes: of one file, and of all of them. And how many files. */
export interface Limits { each: number; all: number; files: number }
/** `big`: over `each`. `most`: over `all`. `many`: over `files`. `inside`: packed again. `locked`: a password. `way`: packed in a way not known here. */
export type Why = 'big' | 'most' | 'many' | 'inside' | 'locked' | 'way' | 'damaged' | 'empty';
export type Unpacked = { name: string; bytes: Bytes } | { name: string; why: Why; /** what to tell a person */ say: string };

/** Why it stopped, and how much had come out by then. */
class Stopped extends Error { why: 'full' | 'damaged'; out: number; constructor(why: 'full' | 'damaged', out = 0) { super(why); this.why = why; this.out = out; } }

/* ---- deflate, RFC 1951 ---- */
const START = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], MORE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const BACK = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], FAR = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
/** Every way the next nine bits can go, as a symbol and how many bits it took: `symbol << 4 | bits`, or 0 where nothing that short does. Longer
 * codes are few, and found a bit at a time by `count` and `sorted`: a table of every length would be made anew for each few bytes of a file made to want it. */
interface Codes { of: Uint16Array; count: Uint16Array; sorted: Uint16Array }
const SHORT = 9, SHORTS = (1 << SHORT) - 1;
// (the same three are used again for every table, and nothing waits while one's being used)
const blank = (): Codes => ({ of: new Uint16Array(SHORTS + 1), count: new Uint16Array(16), sorted: new Uint16Array(288) }), SIZES = blank(), WORDS = blank(), BACKS = blank(), next = new Uint16Array(16), at = new Uint16Array(16);
function codes(into: Codes, lengths: Uint8Array, begin: number, end: number): Codes {
  const { of, count, sorted } = into; of.fill(0); count.fill(0); for (let i = begin; i < end; i++) count[lengths[i]!]!++; count[0] = 0;
  for (let b = 1, code = 0; b < 16; b++) { next[b] = code; at[b] = b > 1 ? at[b - 1]! + count[b - 1]! : 0; code += count[b]!; if (code > 1 << b) throw new Stopped('damaged'); code <<= 1; }
  for (let i = begin; i < end; i++) {
    const l = lengths[i]!; if (!l) continue; const symbol = i - begin; sorted[at[l]!++] = symbol; if (l > SHORT) continue;
    let back = 0; for (let c = next[l]!++, n = 0; n < l; n++, c >>= 1) back = back << 1 | c & 1; for (let n = back; n <= SHORTS; n += 1 << l) of[n] = symbol << 4 | l;
  }
  return into;
}
/** The same as a table gives, for a code of any length. `v`: the next fifteen bits or more. */
function long({ count, sorted }: Codes, v: number): number {
  for (let l = 1, code = 0, first = 0, before = 0; l < 16; l++, v >>= 1) { code |= v & 1; const n = count[l]!; if (code < first + n) return sorted[before + code - first]! << 4 | l; before += n; first = first + n << 1; code <<= 1; }
  return 0;
}
let usual: [Codes, Codes] | undefined;
const fixed = () => usual ??= [codes(blank(), Uint8Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8), 0, 288), codes(blank(), new Uint8Array(30).fill(5), 0, 30)];

/** Unpacks what starts at `at` into `to`, from `begin` on. Gives where each ended, and how many tables of codes it has made, counting the `made` before.
 * Throws `Stopped` when there's no more room, or it makes no sense: and a table for every few bytes makes none, as it's longer than what it would save. */
function inflate(from: Uint8Array, at: number, to: Uint8Array, begin: number, made = 0): [at: number, out: number, made: number] {
  let bit = at * 8, out = begin; const end = from.length * 8, room = to.length, damaged = () => new Stopped('damaged', out);
  // (17 bits at least, and noughts past the end, which `end` then catches: no code or number here is longer than 15)
  const peek = () => { const i = bit >>> 3; return (from[i]! | from[i + 1]! << 8 | from[i + 2]! << 16) >>> (bit & 7); }, take = (n: number) => { const v = peek() & (1 << n) - 1; bit += n; if (bit > end) throw damaged(); return v; };
  for (let last = 0; !last;) {
    last = take(1); const kind = take(2);
    if (kind === 3) throw damaged();
    if (kind === 0) {
      const i = bit + 7 >>> 3; if (i + 4 > from.length) throw damaged(); const n = from[i]! | from[i + 1]! << 8; if ((n ^ 0xffff) !== (from[i + 2]! | from[i + 3]! << 8) || i + 4 + n > from.length) throw damaged();
      if (out + n > room) throw new Stopped('full', out); to.set(from.subarray(i + 4, i + 4 + n), out); out += n; bit = (i + 4 + n) * 8; continue;
    }
    let [words, backs] = kind === 1 ? fixed() : [] as never;
    if (kind === 2) {
      if (++made > 1000 + out / 128) throw damaged();
      const a = take(5) + 257, b = take(5) + 1, c = take(4) + 4; if (a > 286 || b > 30) throw damaged();
      const short = new Uint8Array(19); for (let i = 0; i < c; i++) short[ORDER[i]!] = take(3); const { of } = codes(SIZES, short, 0, 19), lengths = new Uint8Array(a + b);
      for (let i = 0; i < a + b;) {
        const e = of[peek() & SHORTS]!, s = e >> 4; if (!e) throw damaged(); take(e & 15); if (s < 16) { lengths[i++] = s; continue; }
        if (s === 16 && !i) throw damaged(); const v = s === 16 ? lengths[i - 1]! : 0, n = s === 16 ? 3 + take(2) : s === 17 ? 3 + take(3) : 11 + take(7); if (i + n > a + b) throw damaged(); lengths.fill(v, i, i += n);
      }
      if (!lengths[256]) throw damaged(); words = codes(WORDS, lengths, 0, a); backs = codes(BACKS, lengths, a, a + b);
    }
    const word = words.of, back = backs.of;
    for (;;) {
      let i = bit >>> 3; const e = word[(from[i]! | from[i + 1]! << 8) >>> (bit & 7) & SHORTS] || long(words, peek()), s = e >> 4; bit += e & 15; if (!e || bit > end) throw damaged();
      if (s < 256) { if (out === room) throw new Stopped('full', out); to[out++] = s; continue; }
      if (s === 256) break; if (s > 285) throw damaged();
      const n = START[s - 257]! + take(MORE[s - 257]!); i = bit >>> 3; const f = back[(from[i]! | from[i + 1]! << 8) >>> (bit & 7) & SHORTS] || long(backs, peek()); bit += f & 15; if (!f) throw damaged();
      const by = BACK[f >> 4]! + take(FAR[f >> 4]!); if (by > out - begin) throw damaged(); if (out + n > room) throw new Stopped('full', out);
      for (const z = out + n; out < z; out++) to[out] = to[out - by]!;
    }
  }
  return [bit + 7 >>> 3, out, made];
}

/* ---- gzip, RFC 1952, and zip ---- */
const u16 = (b: Uint8Array, i: number) => b[i]! | b[i + 1]! << 8, u32 = (b: Uint8Array, i: number) => (u16(b, i) | u16(b, i + 2) << 16) >>> 0;
const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 && b[3] === 4 || b[2] === 5 && b[3] === 6), isGzip = (b: Uint8Array) => b[0] === 0x1f && b[1] === 0x8b;
/** Room for what it says it is, then for the most there may be if it was wrong: never both at once, and never more than that. `packed`: how
 * long it was, since nothing comes out more than 1,032 times longer. */
function into(says: number, most: number, packed: number, fill: (to: Uint8Array) => number): Bytes {
  const go = (room: number): Bytes => { const to = new Uint8Array(room), n = fill(to); return n === room ? to : to.slice(0, n); };
  most = Math.min(most, packed * 1032); if (says < most) try { return go(says); } catch (e) { if (!(e instanceof Stopped) || e.why !== 'full') throw e; } return go(most);
}
function gunzip(b: Uint8Array, most: number): { name: string; bytes: Bytes } {
  let name = ''; const words = (i: number) => { const z = b.indexOf(0, i); if (z < 0) throw new Stopped('damaged'); return z; };
  const bytes = into(b.length < 18 ? 0 : u32(b, b.length - 4), most, b.length, (to) => {
    let at = 0, out = 0, made = 0;
    // (several one after another are one file)
    do {
      const has = b[at + 3]!; if (at + 18 > b.length || b[at + 2] !== 8 || has & 0xe0) throw new Stopped('damaged', out); let i = at + 10;
      if (has & 4) i += 2 + u16(b, i); if (has & 8) { const z = words(i); if (!at) name = tidy(b.subarray(i, z)); i = z + 1; } if (has & 16) i = words(i) + 1; if (has & 2) i += 2;
      const [after, n, tables] = inflate(b, i, to, out, made); made = tables; if (after + 8 > b.length || u32(b, after + 4) !== n - out >>> 0 || u32(b, after) !== crc32(to.subarray(out, n))) throw new Stopped('damaged', n); at = after + 8; out = n;
    } while (isGzip(b.subarray(at))); return out;
  });
  return { name, bytes };
}
/** A name to show and to go by: without its folders, or anything that can't be seen, and no longer than anyone would write. (Only its end is read: the one in a gzip can be as long as the file) */
function tidy(b: Uint8Array): string { const s = new TextDecoder().decode(b.subarray(-1000)).split(/[\\/]/).pop()!.replace(/[\p{Cc}\p{Cf}]/gu, ''); return s.length > 200 ? `${s.slice(0, 180)}…${s.slice(-16)}` : s; }
interface Entry { name: string; method: number; locked: boolean; sum: number; packed: number; says: number; at: number }
/** What a zip lists, but for folders and what's hidden, as a Mac leaves in one (some begin every path with `./`, which hides nothing). `whole`: all it said was there was. `far`: in the way of zips over 4 GB. Null when its end is missing. */
function listed(b: Uint8Array): { all: Entry[]; whole: boolean; far: boolean } | null {
  let e = b.length - 22; for (const first = Math.max(0, e - 0xffff); e >= first && !(u32(b, e) === 0x06054b50 && e + 22 + u16(b, e + 20) <= b.length); e--); if (e < 0 || u32(b, e) !== 0x06054b50) return null;
  const n = u16(b, e + 10), all: Entry[] = []; let p = u32(b, e + 16), far = n === 0xffff || p === 0xffffffff;
  for (let i = 0; i < n && !far; i++) {
    if (p + 46 > e || u32(b, p) !== 0x02014b50) return { all, whole: false, far }; const long = u16(b, p + 28), next = p + 46 + long + u16(b, p + 30) + u16(b, p + 32); if (next > e) return { all, whole: false, far };
    const path = b.subarray(p + 46, p + 46 + long), full = new TextDecoder().decode(path).replaceAll('\\', '/');
    if (!full.endsWith('/') && !/(^|\/)(__MACOSX(\/|$)|\.(?!\.?\/))/.test(full)) all.push({ name: tidy(path), method: u16(b, p + 10), locked: !!(u16(b, p + 8) & 1), sum: u32(b, p + 16), packed: u32(b, p + 20), says: u32(b, p + 24), at: u32(b, p + 42) }); p = next;
  }
  return { all, whole: true, far };
}
function open(b: Bytes, e: Entry, most: number): Bytes {
  const start = e.at + 30 > b.length || u32(b, e.at) !== 0x04034b50 ? Infinity : e.at + 30 + u16(b, e.at + 26) + u16(b, e.at + 28), end = start + e.packed; if (end > b.length) throw new Stopped('damaged');
  const raw = b.subarray(start, end); if (!e.method && raw.length > most) throw new Stopped('full');
  const bytes = e.method ? into(e.says, most, raw.length, (to) => inflate(raw, 0, to, 0)[1]) : raw.slice(); if (crc32(bytes) !== e.sum) throw new Stopped('damaged', bytes.length); return bytes;
}

/* ---- all of it ---- */
const mb = (n: number) => `${Math.floor(n / 1024 ** 2)} MB`, files = (n: number) => n === 1 ? '1 more file' : `${n} more files`;
/** Opens a zip or a gzip, and hands over what's in it a file at a time: read each and let it go before asking for the next. What isn't
 * packed is handed over as it is. It never throws for what a file is like: one that can't be had comes as a name, why, and what to say.
 * A gzip in a zip is opened, since that's how whole histories are given out. Nothing deeper is. `name` is what the file given was called. */
export async function* unpack(given: Uint8Array, { each, all, files: count, name = '' }: Limits & { name?: string }): AsyncGenerator<Unpacked, void, void> {
  const bytes = given as Bytes; let left = all; const no = (n: string, why: Why, say = {
    big: `Too big: ${mb(Math.min(each, all))} is the most, packed or not.`, most: `${mb(all)} is the most in one zip, once it’s unpacked. Put these in another, then add that.`, many: `${count} is the most in one zip. Put these in another, then add that.`,
    inside: 'This is packed twice. Unpack it once first, then add it.', locked: 'This has a password on it. Unzip it first, then add it.', way: 'This is packed in a way InFlite can’t open. Unzip it first, then add it.', damaged: 'This is damaged, or part of it is missing.', empty: 'There’s nothing in this zip.' }[why]): Unpacked => ({ name: n, why, say });
  const zipped = (n: string) => no(n, 'inside', 'There’s a zip inside this zip. Unzip it first, then add them.');
  /** One file, and out of its gzip if it's in one. Null: it would go past what's left for all of them. */
  const one = (n: string, get: (most: number) => Bytes, inZip: boolean): Unpacked | null => {
    let most = Math.min(each, left);
    try {
      const b = get(most); if (inZip) { left -= b.length; if (isZip(b)) return zipped(n); } if (!isGzip(b)) return { name: n, bytes: b };
      n = n.replace(/\.gz$/i, ''); most = Math.min(each, left); const g = gunzip(b, most); n ||= g.name; left -= g.bytes.length; return isZip(g.bytes) || isGzip(g.bytes) ? no(n, 'inside') : { name: n, bytes: g.bytes };
    } catch (e) { if (!(e instanceof Stopped)) throw e; if (e.why === 'full' && most < each) return null; left -= e.out; return no(n, e.why === 'full' ? 'big' : 'damaged'); }
  };
  if (!isZip(bytes)) { yield one(name, (most) => { if (bytes.length > most) throw new Stopped('full'); return bytes; }, false) ?? no(name, 'big'); return; }
  const has = listed(bytes); if (!has || has.far) { yield no(name, has ? 'way' : 'damaged'); return; }
  let read = 0; for (const [i, e] of has.all.entries()) {
    if (i === count) { yield no(files(has.all.length - i), 'many'); return; }
    if (/\.zip$/i.test(e.name)) { yield zipped(e.name); continue; } if (e.locked) { yield no(e.name, 'locked'); continue; } if (e.method && e.method !== 8 || [e.packed, e.says, e.at].includes(0xffffffff)) { yield no(e.name, 'way'); continue; }
    // (between them they can't be longer than the zip: one that says so has fifty names for the same bytes, each to be unpacked again)
    if ((read += e.packed) > bytes.length) { yield no(e.name, 'damaged'); continue; }
    let f = one(e.name, (most) => open(bytes, e, most), true); if (!f) { yield no(files(has.all.length - i), 'most'); return; } yield f; f = null; // (or it would be held here while the next is opened)
  }
  if (!has.whole) yield no(name, 'damaged'); else if (!has.all.length) yield no(name, 'empty');
}
