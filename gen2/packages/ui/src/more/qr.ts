// QR codes, made on the device so that no service sees what's in one. Byte mode, error correction M, versions 1 to 10:
// plenty for a link. After Project Nayuki's QR Code generator (MIT), as the first generation cut it down.

/** For level M, by version: error-correction bytes in a block, then [how many blocks, data bytes in each]. */
const BLOCKS: [number, [number, number][]][] = [[10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]], [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]]];
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const mul = (x: number, y: number) => { let z = 0; for (let i = 7; i >= 0; i--) z = (z << 1) ^ ((z >>> 7) * 0x11d) ^ (((y >>> i) & 1) * x); return z; };
function divisor(degree: number): number[] {
  const r = new Array<number>(degree).fill(0); r[degree - 1] = 1;
  for (let i = 0, root = 1; i < degree; i++, root = mul(root, 2)) for (let j = 0; j < degree; j++) r[j] = mul(r[j]!, root) ^ (r[j + 1] ?? 0);
  return r;
}
function remainder(data: number[], by: number[]): number[] { const r = by.map(() => 0); for (const b of data) { const f = b ^ r.shift()!; r.push(0); by.forEach((c, i) => { r[i]! ^= mul(c, f); }); } return r; }
const MASKS: ((x: number, y: number) => boolean)[] = [(x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];

/** Rows of squares, true for a dark one. Null when it's too long to be read easily. */
export function qr(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)], room = (v: number) => BLOCKS[v - 1]![1].reduce((n, [b, d]) => n + b * d, 0) * 8, wide = (v: number) => v < 10 ? 8 : 16;
  let v = 1; while (v <= 10 && 4 + wide(v) + bytes.length * 8 > room(v)) v++; if (v > 10) return null;
  // what it says, then padding
  const bits: number[] = [], put = (x: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); };
  put(4, 4); put(bytes.length, wide(v)); for (const b of bytes) put(b, 8); put(0, Math.min(4, room(v) - bits.length)); put(0, (8 - bits.length % 8) % 8);
  for (let pad = 0xec; bits.length < room(v); pad ^= 0xec ^ 0x11) put(pad, 8);
  const data: number[] = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a << 1 | b, 0));
  // in blocks, each with its own correction, shuffled together
  const [ec, groups] = BLOCKS[v - 1]!, by = divisor(ec), blocks: { d: number[]; e: number[] }[] = []; let k = 0;
  for (const [n, len] of groups) for (let i = 0; i < n; i++) { const d = data.slice(k, k += len); blocks.push({ d, e: remainder(d, by) }); }
  const words: number[] = []; for (let i = 0; i < Math.max(...blocks.map((b) => b.d.length)); i++) for (const b of blocks) if (i < b.d.length) words.push(b.d[i]!); for (let i = 0; i < ec; i++) for (const b of blocks) words.push(b.e[i]!);

  const size = v * 4 + 17, grid = () => Array.from({ length: size }, () => new Array<boolean>(size).fill(false)), dark = grid(), fixed = grid(), set = (x: number, y: number, on: boolean) => { dark[y]![x] = on; fixed[y]![x] = true; };
  // what a camera finds it by: the timing lines, the three corners and the small squares
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4); }
  const al = ALIGN[v - 1]!, last = al.length - 1; al.forEach((ax, i) => al.forEach((ay, j) => { if ((!i && !j) || (!i && j === last) || (i === last && !j)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  const format = (mask: number) => {
    let r = mask; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = (mask << 10 | r) ^ 0x5412, bit = (i: number) => (b >>> i & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i)); set(8, size - 8, true);
  };
  format(0); // (keeps the places; drawn for real below)
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = v << 12 | r; for (let i = 0; i < 18; i++) { const on = (b >>> i & 1) !== 0, a = size - 11 + i % 3, c = Math.floor(i / 3); set(a, c, on); set(c, a, on); } }
  // the words, up and down in pairs of columns from the right
  for (let right = size - 1, n = 0; right >= 1; right -= 2) { if (right === 6) right = 5; for (let i = 0; i < size; i++) for (let j = 0; j < 2; j++) { const x = right - j, y = (right + 1 & 2) === 0 ? size - 1 - i : i; if (!fixed[y]![x] && n < words.length * 8) { dark[y]![x] = (words[n >>> 3]! >>> (7 - (n & 7)) & 1) !== 0; n++; } } }
  // the mask that's easiest to read: few long runs and blocks, as much dark as light
  const flip = (m: number) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y]![x] && MASKS[m]!(x, y)) dark[y]![x] = !dark[y]![x]; };
  const cost = () => {
    let p = 0, n = 0; for (let y = 0; y < size; y++) for (const across of [true, false]) { const at = (x: number) => across ? dark[y]![x] : dark[x]?.[y]; for (let x = 1, run = 1; x <= size; x++) if (x < size && at(x) === at(x - 1)) run++; else { if (run >= 5) p += run - 2; run = 1; } }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) { const c = dark[y]![x]; if (c === dark[y]![x + 1] && c === dark[y + 1]![x] && c === dark[y + 1]![x + 1]) p += 3; }
    for (const row of dark) for (const c of row) if (c) n++; return p + Math.floor(Math.abs(n * 20 - size * size * 10) / (size * size)) * 10;
  };
  let best = 0, low = Infinity; for (let m = 0; m < 8; m++) { flip(m); format(m); const s = cost(); if (s < low) { low = s; best = m; } flip(m); }
  flip(best); format(best); return dark;
}
