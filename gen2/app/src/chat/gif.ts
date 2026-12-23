// A picture that moves is the one kind of photo that isn't drawn again before it's sent, as it would stop. So it's copied instead, block by block, and only what's drawn is taken: the pictures,
// their colours, how long each stays, and whether it goes round again. A comment, or whatever a program has put in for itself, may say where and when it was made.
const NAMES = ['NETSCAPE2.0', 'ANIMEXTS1.0'];

/** Whether that's what it is, by how it begins. What it's called, and so what a browser says it is, may be anything. */
export const isGif = (b: Uint8Array): boolean => /^GIF8[79]a/.test(String.fromCharCode(...b.subarray(0, 6)));
/** The same picture with nothing else in it. Null when it can't be followed to its end. */
export function bareGif(b: Uint8Array): Uint8Array | null {
  if (!isGif(b) || b.length < 14) return null; let at = 0, seen = 0, stays: Uint8Array | undefined; const out: Uint8Array[] = [], take = (n: number) => b.subarray(at, at += n), colours = (flags: number) => flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0;
  /** The parts of a block, each with its length before it, up to an empty one. Where they begin, or null when it’s cut off. */
  const parts = (): number[] | null => { const from: number[] = []; for (;;) { if (at >= b.length) return null; const n = b[at]!; if (n) from.push(at); at += n + 1; if (!n) return from; } };
  out.push(take(13 + colours(b[10]!)));
  while (at < b.length) {
    const is = b[at]!; if (is === 0x3b) { if (!seen) return null; return joined([...out, Uint8Array.of(0x3b)]); }
    if (is === 0x2c) { const from = at; at += 10 + colours(b[at + 9] ?? 0) + 1; if (!parts() || at > b.length) return null; if (stays) out.push(stays); stays = undefined; out.push(b.subarray(from, at)); seen++; continue; }
    if (is !== 0x21) return null; const what = b[at + 1]; at += 2; const from = parts(); if (!from || at > b.length) return null; const first = from[0];
    if (what === 0xf9) stays = first !== undefined && b[first] === 4 ? Uint8Array.of(0x21, 0xf9, ...b.subarray(first, first + 5), 0) : undefined;
    // (words drawn over it, which nothing draws any more, and they'd have used that up)
    else if (what === 1) stays = undefined;
    else if (what === 0xff && first !== undefined && b[first] === 11) { const name = String.fromCharCode(...b.subarray(first + 1, first + 12)), again = from[1]; if (NAMES.includes(name) && again !== undefined && b[again] === 3 && b[again + 1] === 1) out.push(Uint8Array.of(0x21, 0xff), b.subarray(first, first + 12), b.subarray(again, again + 4), Uint8Array.of(0)); }
  }
  return null;
}
function joined(all: Uint8Array[]): Uint8Array { const to = new Uint8Array(all.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of all) { to.set(x, at); at += x.length; } return to; }
