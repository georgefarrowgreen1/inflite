// Pictures for a note. One in an ordinary note is a file in the Library; one in a sealed note is inside it, made small
// enough to fit, because a file can be read by InFlite and a sealed note can't.
const SHOWN = /^image\/(png|jpeg|webp|gif|avif)$/;
export const isPicture = (f: File) => /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name);
async function drawn(f: Blob, most: number, quality: number): Promise<Blob> {
  const pic = await createImageBitmap(f, { imageOrientation: 'from-image' }), by = Math.min(1, most / Math.max(pic.width, pic.height)), c = new OffscreenCanvas(Math.max(1, Math.round(pic.width * by)), Math.max(1, Math.round(pic.height * by))), at = c.getContext('2d')!;
  // (a JPEG has no see-through: what was, is white)
  at.fillStyle = 'white'; at.fillRect(0, 0, c.width, c.height); at.drawImage(pic, 0, 0, c.width, c.height); pic.close(); return c.convertToBlob({ type: 'image/jpeg', quality });
}
/** One that any browser can show. Null when this one can't read it. */
export async function shown(f: File): Promise<File | null> { if (SHOWN.test(f.type)) return f; try { return new File([await drawn(f, 3000, .9)], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }); } catch { return null; } }
/** One that goes inside a sealed note, in no more than `room` characters. Null when it can't be read, or can't be made to fit. */
export async function inside(f: File, room: number): Promise<string | null> {
  try { for (const [most, quality] of [[1400, .8], [1000, .75], [700, .7], [480, .6]] as const) { const b = await drawn(f, most, quality); if (b.size * 4 / 3 + 60 > room) continue; const all = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < all.length; i += 8192) s += String.fromCharCode(...all.subarray(i, i + 8192)); return `data:image/jpeg;base64,${btoa(s)}`; } } catch { /* not a picture this browser knows */ } return null;
}
/** One that was inside a note, as a file again. */
export function fileFrom(data: string, name: string): File { const [, type = 'image/jpeg', b = ''] = /^data:([^;]+);base64,(.*)$/s.exec(data) ?? []; return new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], `${name}.${type.slice(6).replace('jpeg', 'jpg')}`, { type }); }
