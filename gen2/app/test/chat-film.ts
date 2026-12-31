/** Made-up films, a box at a time, as a phone writes them. */
export const raw = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0)), joined = (...all: (Uint8Array | string | number[])[]): Uint8Array => new Uint8Array(Buffer.concat(all.map((x) => typeof x === 'string' ? raw(x) : Uint8Array.from(x))));
export const u32 = (...all: number[]) => all.flatMap((n) => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]), box = (is: string, ...of: (Uint8Array | string | number[])[]) => { const b = joined(...of); return joined(u32(b.length + 8), is, b); };
/** The same with its length written the long way. */
export const long = (is: string, ...of: (Uint8Array | string)[]) => { const b = joined(...of); return joined(u32(1), is, u32(0, b.length + 16), b); };
/** Whitby, as a phone writes it. */
export const PLACED = '+54.4858-000.6206/', WHEN = [0xe2, 0x01, 0x02, 0x03];
const times = (is: string, end = 'keep') => box(is, u32(0), WHEN, WHEN, end), hdlr = (kind: string) => box('hdlr', u32(0), 'mhlr', kind, u32(0, 0, 0), 'keep-name');
/** One track: what kind, and where each run of what it holds begins, with how many are in each and how long they are. */
export const track = (kind: string, runs: number[], each: number, sizes: number[], o: { far?: boolean; more?: Uint8Array } = {}) => box('trak', times('tkhd'), box('mdia', times('mdhd'), hdlr(kind), box('minf', hdlr('url '), box('stbl', box('stsd', 'keep-how'),
  box('stsz', u32(0, 0, sizes.length, ...sizes)), box('stsc', u32(0, 1, 1, each, 1)), box(o.far ? 'co64' : 'stco', u32(0, runs.length, ...runs.flatMap((at) => o.far ? [0, at] : [at])))))), o.more ?? '');
export const udta = box('udta', box('\xa9xyz', `\0\x12\x15\xc7${PLACED}`), box('\xa9mod', 'A phone')), START = box('ftyp', 'qt  \0\0\0\0'), SEEN = 'what was filmed';
export const film = (...more: Uint8Array[]) => joined(START, box('wide'), box('mdat', SEEN), box('moov', times('mvhd'), track('vide', [START.length + 16], 1, [SEEN.length], { more: udta }), ...more));
export const FILM = film(udta, box('meta', hdlr('mdta'), box('keys', 'com.apple.quicktime.location.ISO6709'), box('ilst', PLACED)));
