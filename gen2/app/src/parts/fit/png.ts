// A picture as a PNG of any size, made a strip at a time. A canvas has a most it can be, and on an iPhone that's half of what 8K needs; and one that size
// would be 130 MB at once. So each strip is drawn afresh at its full size, packed, and let go of: nothing's ever made larger than it was drawn.
import { crc32 } from '@inflite/fit';

/** What draws it, in its own units: the same thing every time it's asked, since it's asked once for each strip. */
export type Paint = (g: OffscreenCanvasRenderingContext2D) => void;
const MOST = 4_000_000, SIGN = [137, 80, 78, 71, 13, 10, 26, 10];
function part(name: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(data.length + 12), at = new DataView(out.buffer); at.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = name.charCodeAt(i); out.set(data, 8); at.setUint32(data.length + 8, crc32(out.subarray(4, data.length + 8))); return out;
}
/** `by`: how many points to each of `paint`'s units. `stop`: asked between strips, so that one nobody's waiting for any more is given up. */
export async function pngOf(wide: number, tall: number, by: number, paint: Paint, stop: () => boolean = () => false): Promise<Blob | null> {
  const high = Math.min(tall, Math.max(16, Math.floor(MOST / wide))), c = new OffscreenCanvas(wide, high), g = c.getContext('2d', { willReadFrequently: true })!, row = wide * 4, z = new CompressionStream('deflate'), packed = new Response(z.readable).arrayBuffer(), into = z.writable.getWriter(); let above = new Uint8Array(row);
  for (let y = 0; y < tall; y += high) {
    if (stop()) { packed.catch(() => {}); await into.abort().catch(() => {}); return null; }
    const rows = Math.min(high, tall - y); g.resetTransform(); g.clearRect(0, 0, wide, high); g.translate(0, -y); g.scale(by, by); g.save(); paint(g); g.restore();
    // (each row as what's different from the one above, which for flat colour is nothing at all)
    const px = g.getImageData(0, 0, wide, rows).data, out = new Uint8Array(rows * (row + 1));
    for (let r = 0; r < rows; r++) { const from = r * row, to = r * (row + 1) + 1, up = r ? px.subarray(from - row, from) : above; out[to - 1] = 2; for (let i = 0; i < row; i++) out[to + i] = px[from + i]! - up[i]!; }
    above = new Uint8Array(px.subarray((rows - 1) * row, rows * row)); await into.write(out); await new Promise((r) => setTimeout(r, 0));
  }
  await into.close(); const head = new Uint8Array(13), at = new DataView(head.buffer); at.setUint32(0, wide); at.setUint32(4, tall); head.set([8, 6, 0, 0, 0], 8);
  return new Blob([new Uint8Array(SIGN), part('IHDR', head), part('sRGB', new Uint8Array([0])), part('IDAT', new Uint8Array(await packed)), part('IEND', new Uint8Array())], { type: 'image/png' });
}
