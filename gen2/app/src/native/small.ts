/** A picture made small, as a JPEG's own bytes in base 64: the app only ever shows them small. */
export async function small(src: string, most = 480): Promise<string> {
  // (as a picture and not by asking for it: a photo from a chat is only in this page's memory, which the page's own rules let it show and not fetch)
  const pic = new Image(); pic.src = src; await pic.decode(); const by = Math.min(1, most / Math.max(pic.naturalWidth, pic.naturalHeight)), c = new OffscreenCanvas(Math.max(1, Math.round(pic.naturalWidth * by)), Math.max(1, Math.round(pic.naturalHeight * by)));
  c.getContext('2d')!.drawImage(pic, 0, 0, c.width, c.height);
  const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: .8 })).arrayBuffer());
  return base64(bytes);
}
/** Bytes as text. */
export function base64(bytes: Uint8Array): string { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); }
