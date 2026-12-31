// A film isn't drawn again before it's sent, as a photo is: it would take minutes, and look worse. So it's the same film, as long as it was, with what's said about it blanked: where and when it was
// taken, on whose phone, and whatever an editor put in. An MP4 or a MOV is boxes in boxes, each beginning with its length and four letters for what it is, and one called 'free' is passed over by
// everything. No box is moved, as the pictures and the sound are found by how far in they are. (Shared files have a gentler one of these: services/core/src/placeless.ts)
interface Box { is: string; /** where it begins, where what's in it does, and where it ends */ from: number; in: number; to: number }
type Boxes = Box[] | null;
/** What a film's made of. All else at the top, and what's here inside it, is about it. */
const PARTS = ['ftyp', 'styp', 'moov', 'moof', 'mdat', 'mfra', 'sidx', 'ssix', 'wide'], INSIDE = ['moov', 'trak', 'mdia', 'minf', 'moof', 'traf'], ABOUT = /^(udta|meta|uuid|free|skip|\xa9...)$/, TIMES = ['mvhd', 'tkhd', 'mdhd'];
/** The tracks that are the film itself: what's seen, what goes with it (how far off, or see-through), and what's heard. */
const SHOWN = ['vide', 'auxv', 'soun'];
/** What a WebM would say it in: a note called that, or a track of words. It's all in plain letters there. */
const WORDS = /^(location|[sd]_text|[sd]_webvtt)/i, latin = (b: Uint8Array) => String.fromCharCode(...b), isWebm = (b: Uint8Array) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 && latin(b.subarray(4, 64)).includes('webm');
/** (a second letter that's an o or a _ comes seldom enough for the rest to be read only then: it's gone through on a phone, all 25 MB of it) */
const says = (b: Uint8Array): boolean => { for (let i = 1; i < b.length; i++) if ((b[i] === 0x6f || b[i] === 0x4f || b[i] === 0x5f) && WORDS.test(latin(b.subarray(i - 1, i + 7)))) return true; return false; };

/** Blanks it where it is. False when it isn't one of these or can't be followed to its end, and then it may still say. A browser's own, a WebM, is another thing altogether: it goes as it is, if it says nothing. */
export function bareFilm(b: Uint8Array): boolean {
  if (isWebm(b)) return !says(b);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u32 = (at: number) => v.getUint32(at), word = (at: number) => String.fromCharCode(...b.subarray(at, at + 4)), mdat: Box[] = [];
  /** `cut`: the film itself may have lost its end, and still plays as far as it goes. */
  const boxes = (from: number, to: number, cut = false): Boxes => {
    const all: Box[] = []; for (let at = from; at + 8 <= to;) {
      const is = word(at + 4), short = u32(at), head = short === 1 ? 16 : 8; if (at + head > to) return null; let n = short === 1 ? u32(at + 8) * 2 ** 32 + u32(at + 12) : short || to - at;
      if (at + n > to && cut && is === 'mdat') n = to - at; if (n < head || at + n > to) return null; all.push({ is, from: at, in: at + head, to: at + n }); at += n;
    } return all;
  };
  const inside = (x: Box | undefined, is: string): Box | undefined => x && boxes(x.in, x.to)?.find((y) => y.is === is), gone = (x: Box) => { b.set([0x66, 0x72, 0x65, 0x65], x.from + 4); b.fill(0, x.in, x.to); };
  /** What a track holds is out in the film itself, a run at a time: where each begins, how many are in each, and how long they are. */
  const samples = (trak: Box): boolean => {
    const stbl = inside(inside(inside(trak, 'mdia'), 'minf'), 'stbl'), all = stbl && boxes(stbl.in, stbl.to); if (!all) return false; const of = (is: string) => all.find((x) => x.is === is), sizes = of('stsz'), runs = of('stsc'), far = of('co64'), at = far ?? of('stco'), wide = far ? 8 : 4; if (sizes && sizes.in + 12 <= sizes.to && !u32(sizes.in + 8)) return true;
    if (!sizes || !runs || !at || sizes.in + 12 > sizes.to || runs.in + 8 > runs.to || at.in + 8 > at.to) return false; const same = u32(sizes.in + 4), many = u32(sizes.in + 8), kinds = u32(runs.in + 4), n = u32(at.in + 4);
    if (runs.in + 8 + kinds * 12 > runs.to || at.in + 8 + n * wide > at.to || !same && sizes.in + 12 + many * 4 > sizes.to) return false;
    for (let run = 0, kind = 0, k = 0; run < n && k < many; run++) {
      while (kind + 1 < kinds && u32(runs.in + 8 + (kind + 1) * 12) <= run + 1) kind++; const its = Math.min(kinds ? u32(runs.in + 12 + kind * 12) : 0, many - k), here = at.in + 8 + run * wide, from = far ? u32(here) * 2 ** 32 + u32(here + 4) : u32(here);
      let long = same * its; if (!same) for (let i = 0; i < its; i++) long += u32(sizes.in + 12 + (k + i) * 4); k += its;
      // (only ever in what was filmed, whatever it says)
      for (const m of mdat) b.fill(0, Math.min(Math.max(from, m.in), m.to), Math.max(m.in, Math.min(from + long, m.to)));
    } return true;
  };
  /** Down through what's a box of boxes. */
  const bare = (x: Box, split: boolean): boolean => {
    const all = boxes(x.in, x.to); if (!all) return false;
    for (const y of all) {
      // (squeezed, so that what's in it can't be seen)
      if (y.is === 'cmov') return false; if (ABOUT.test(y.is)) { gone(y); continue; }
      // (when it was made, and last changed: nothing is as good as the first second of 1904)
      if (TIMES.includes(y.is)) { b.fill(0, Math.min(y.in + 4, y.to), Math.min(y.in + (b[y.in] === 1 ? 20 : 12), y.to)); continue; }
      if (y.is === 'trak') {
        // (some cameras follow their own path all through a film, in a track beside the pictures and the sound: of their own sort, or as captions)
        const kind = inside(inside(y, 'mdia'), 'hdlr'); if (!kind || kind.in + 12 > kind.to || !SHOWN.includes(word(kind.in + 8))) { if (split || !samples(y)) return false; gone(y); continue; }
      }
      if (INSIDE.includes(y.is) && !bare(y, split)) return false;
    } return true;
  };
  const top = boxes(0, b.length, true); if (!top?.some((x) => x.is === 'moov')) return false; mdat.push(...top.filter((x) => x.is === 'mdat')); const split = top.some((x) => x.is === 'moof');
  for (const x of top) if (!PARTS.includes(x.is)) gone(x); else if (INSIDE.includes(x.is) && !bare(x, split)) return false; return true;
}
