// Someone's photo, cut from the picture they chose: a square, small enough to go beside a name, and all of it that leaves this device. What was
// written in the picture, such as where it was taken, stays behind with it.
import type { Kept } from '@inflite/ui';
export type { Kept };

/** The most it is across, in pixels: enough for the largest it's ever shown, on the sharpest screen. */
export const SIDE = 512;
/** How the picture is drawn to leave only the square: `side` across, with everything in it moved by `by`, as a canvas takes it. */
export interface Square { side: number; by: [a: number, b: number, c: number, d: number, e: number, f: number] }
const within = (n: number, most: number) => Math.min(Math.max(n, 0), Math.max(most, 0));
/** `wide` and `high` are the picture as it was taken; `x` and `y` are in it as it's been turned. It's never made larger than it was. */
export function squareOf(wide: number, high: number, { x, y, size, turn }: Kept, most = SIDE): Square {
  const [w, h] = turn % 2 ? [high, wide] : [wide, high], s = size * Math.min(w, h), side = Math.max(1, Math.min(most, Math.round(s))), k = side / s, left = within(x * w, w - s), top = within(y * h, h - s);
  const [a, b, c, d, e, f] = ([[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, high, 0], [-1, 0, 0, -1, wide, high], [0, -1, 1, 0, 0, wide]] as const)[turn]; return { side, by: [a * k, b * k, c * k, d * k, (e - left) * k, (f - top) * k] };
}

/** That square, as a JPEG. Null when this browser can't read the picture. (Drawn from an image, as Crop shows it, so they agree on which way up it was held.) */
export async function cut(from: Blob, to: Kept): Promise<Blob | null> {
  const src = URL.createObjectURL(from), pic = new Image();
  try {
    await new Promise((ok, no) => { pic.onload = ok; pic.onerror = no; pic.src = src; });
    // (halved on the way down, from no more than a small device can hold: some browsers skip most of a large picture in one go, and it comes out rough)
    const wide = pic.naturalWidth || 1, high = pic.naturalHeight || 1, { side } = squareOf(wide, high, to), long = to.size * Math.min(wide, high); let n = side; while (n * 2 <= long && n < 2048) n *= 2;
    let at = canvas(n); at.setTransform(...squareOf(wide, high, to, n).by); at.drawImage(pic, 0, 0, wide, high);
    while (n > side) { const was = at.canvas; n /= 2; at = canvas(n); at.drawImage(was, 0, 0, n, n); }
    return await at.canvas.convertToBlob({ type: 'image/jpeg', quality: .85 });
  } catch { return null; } finally { URL.revokeObjectURL(src); }
}
/** (a JPEG has no see-through: what was, is white) */
function canvas(n: number): OffscreenCanvasRenderingContext2D { const at = new OffscreenCanvas(n, n).getContext('2d')!; at.imageSmoothingQuality = 'high'; at.fillStyle = 'white'; at.fillRect(0, 0, n, n); return at; }
