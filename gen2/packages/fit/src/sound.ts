// Whether 1.0's readers can be given a file. They were made for a person's own file in their own browser: each tag that's never closed is looked
// for to the end again, and a byte of FIT can be a whole message. In core one such file would hold up everyone, or end the Worker. So each is looked
// through once here, making nothing, and what they couldn't manage is refused. `work` does it; nothing in core reads a file any other way.
const no = (say: string): never => { throw new Error(say); }, damaged = () => no('This is damaged, or part of it is missing.');
/** Readings in a file, and laps. Two days at one a second is 172,800, and reading one takes 80 MB of a Worker's 128. */
const MOST = 200_000, LAPS = 2000, long = () => no(`This is too long to read: ${MOST.toLocaleString('en-GB')} readings is the most, or ${LAPS.toLocaleString('en-GB')} laps. Split it first, then add the parts.`);

/** The messages readFit keeps, by number: every other is read past. */
const KEPT = new Set([0, 18, 19, 20, 21, 23, 26, 27, 31, 32, 34]), SESSION = 18, LAP = 19, RECORD = 20;
/** What it keeps of a record. Devices put lists in others, which cost nothing. */
const COLUMNS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 13, 73, 78, 253]);
/** How long one of each type is. A field that's longer is a list, and each thing in it takes eight bytes or so. A string is always one. */
const WIDE = [1, 1, 1, 2, 2, 4, 4, 0, 4, 8, 1, 2, 4, 1], U32 = 6;
interface Shape { num: number; big: boolean; size: number; fields: number; /** bytes its lists come to in memory */ lists: number; /** where a session says it starts, how long it was, and its timer */ when: (number | undefined)[] }

/** Throws, in words, when there's more in it than its size says. What isn't a FIT file at all is left for the reader to say. */
export function soundFit(b: Uint8Array): void {
  if (b.length < 14 || b[0] !== 12 && b[0] !== 14) return;
  const d = new DataView(b.buffer, b.byteOffset, b.length), end = Math.min(b.length, b[0] + d.getUint32(4, true)), shapes: (Shape | undefined)[] = [], spans: [from: number, to: number][] = [];
  let p = b[0], kept = 0, wide = 0, laps = 0, lists = 0, walked = 0;
  while (p < end) {
    const h = b[p++]!, packed = h & 0x80, slot = packed ? h >> 5 & 3 : h & 15;
    if (!packed && h & 0x40) {
      if (p + 5 > b.length) break;
      const big = b[p + 1] === 1, num = d.getUint16(p + 2, !big), fields = b[p + 4]!, s: Shape = { num, big, size: 0, fields, lists: 0, when: [] }; p += 5;
      for (let i = 0; i < fields; i++, p += 3) {
        const id = b[p]!, size = b[p + 1] ?? 0, type = b[p + 2]! & 31; if (KEPT.has(num) && (num !== RECORD || COLUMNS.has(id)) && size > (WIDE[type] ?? 1)) s.lists += 40 + size * 8;
        if (num === SESSION && (id === 2 || id === 7 || id === 8)) { if (size !== 4 || type !== U32) damaged(); s.when[id] = s.size; } s.size += size;
      }
      if (h & 0x20) { const more = b[p++] ?? 0; for (let i = 0; i < more; i++, p += 3) s.size += b[p + 1] ?? 0; }
      shapes[slot] = s; continue;
    }
    const s = shapes[slot]; if (!s || p + s.size > b.length) break;
    // (a field of no size is a byte of nobody's, and a step for the reader all the same)
    if ((walked += 1 + s.fields) > 2 * b.length + 1000) damaged();
    if (KEPT.has(s.num) && (wide += s.fields) > 12_000_000) long(); if (KEPT.has(s.num) && ++kept > MOST || s.num === LAP && ++laps > LAPS) long(); if ((lists += s.lists) > 32 * 1024 ** 2) damaged();
    if (s.num === SESSION) { const at = (id: number) => { const v = s.when[id] === undefined ? 0xffffffff : d.getUint32(p + s.when[id], !s.big); return v === 0xffffffff ? null : v; }, from = at(2); if (from !== null) spans.push([from, from + (at(7) ?? at(8) ?? 0) / 1000 + 1]); }
    p += s.size;
  }
  // (each session is given its own copy of every record in its time, so no moment may be in more than three: one ends in the second the next begins, and a change of kit between them may be as short)
  if (spans.length > 200) damaged(); spans.sort((x, y) => x[0] - y[0]); for (let i = 3; i < spans.length; i++) if (spans[i]![0] <= spans[i - 3]![1]) damaged();
}

/** The same for a GPX or a TCX, by the marks 1.0 goes by: it reads what's there, not XML. A last tag that's cut off is let through, since the rest can be read. */
export function soundText(text: string): void {
  // a tag's name with no > before the next < is looked past, to the next one there is, and all of them before one > look on from there together. A few are somebody's words
  let begun = 0, row = 0, last = 0; for (const { index } of text.matchAll(/<\w[^<>]*(?=<|$)/g)) { row = text.slice(last, index).includes('>') ? 1 : row + 1; last = index; if (++begun > 100 || row > 8) damaged(); }
  if (/<\w[^>]{10000}/.test(text.replace(/<[^<>]*$/, ''))) damaged();
  // (`\b` and an end with nothing after its name, because those are what it looks for itself. One begun and not finished is as open as any: it looks for that one's end too)
  const open: { [name: string]: number } = {}, seen: { [name: string]: number } = {};
  for (const [, shut, name, whole] of text.matchAll(/<(?:\/(?:\w+:)?(trk|trkpt|Activity|Lap|Trackpoint|Creator|HeartRateBpm)>|(?:\w+:)?(trk|trkpt|Activity|Lap|Trackpoint|Creator|HeartRateBpm)\b[^<>]*?(?:(\/?)>|(?=<)))/gi)) {
    if (shut) { open[shut.toLowerCase()] = 0; continue; } const n = name!.toLowerCase(); if ((seen[n] = (seen[n] ?? 0) + 1) > (n === 'lap' ? LAPS : MOST)) long();
    if (!whole && (open[n] = (open[n] ?? 0) + 1) > 8) damaged();
  }
}
/** And for samples with no file round them: `fromStreams` sees that they're whole, and this that there aren't too many. */
export function soundStreams(s: { n: number; t: readonly unknown[] }): void { if (s?.n > MOST || Number(s?.t?.length) > MOST) long(); }
