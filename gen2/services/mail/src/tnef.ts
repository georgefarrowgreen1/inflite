// winmail.dat: what some versions of Outlook send in place of the files that were attached (MS-OXTNEF). The files are
// taken out of it, and the message's own words when they came no other way. Anything unreadable in it is left alone.
export interface Unpacked { files: { name: string; mime: string; bytes: Uint8Array }[]; text: string; html: string }
export const isTnef = (type: string, name: string) => /^application\/(vnd\.)?ms-tnef$/i.test(type) || /^winmail\.dat$/i.test(name);
const FIXED: Record<number, number> = { 2: 4, 3: 4, 4: 4, 5: 8, 6: 8, 7: 8, 0xa: 4, 0xb: 4, 0x14: 8, 0x40: 8, 0x48: 16 };
const latin = new TextDecoder('windows-1252'), wide = new TextDecoder('utf-16le'), utf8 = new TextDecoder();
/** The words of a message, as far as any are kept (receive.ts): more than that in here is only there to fill the memory up. */
const MOST = 5e6;
const words = (type: number, b: Uint8Array) => (type === 0x1f ? wide : latin).decode(b.subarray(0, 2 * MOST)).slice(0, MOST).replace(/\0[\s\S]*$/, '');

/** Outlook's own list of properties: only the few wanted are kept. */
function props(b: Uint8Array): Map<number, { type: number; bytes: Uint8Array }> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = new Map<number, { type: number; bytes: Uint8Array }>(), pad = (n: number) => Math.ceil(n / 4) * 4; let at = 4;
  for (let left = v.getUint32(0, true); left > 0 && at + 4 <= b.length; left--) {
    const kind = v.getUint16(at, true), id = v.getUint16(at + 2, true), type = kind & 0xfff; at += 4;
    if (id >= 0x8000) { at += 16; const named = v.getUint32(at, true); at += 4; at += named === 0 ? 4 : 4 + pad(v.getUint32(at, true)); }
    const size = FIXED[type], many = !!(kind & 0x1000); let count = 1; if (many || size === undefined) { count = v.getUint32(at, true); at += 4; }
    for (let i = 0; i < count; i++) {
      let n = size; if (n === undefined) { n = v.getUint32(at, true); at += 4; }
      if (at + n > b.length) return out; if (!many && i === 0) out.set(id, { type, bytes: b.subarray(at, at + n) }); at += size === undefined ? pad(n) : n;
    }
  }
  return out;
}
export function unpack(b: Uint8Array): Unpacked | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); if (b.length < 6 || v.getUint32(0, true) !== 0x223e9f78) return null;
  const files: { name: string; mime: string; bytes: Uint8Array | null }[] = []; let text = '', html = '';
  for (let at = 6; at + 9 <= b.length;) {
    const id = v.getUint32(at + 1, true), n = v.getUint32(at + 5, true), from = at + 9; if (from + n > b.length) break; const d = b.subarray(from, from + n), f = files.at(-1); at = from + n + 2;
    try {
      if (id === 0x00069002) { if (files.length >= 30) break; files.push({ name: '', mime: '', bytes: null }); }
      else if (id === 0x00018010 && f) f.name ||= words(0x1e, d);
      else if (id === 0x0006800f && f) f.bytes = d;
      else if (id === 0x00069005 && f) { const p = props(d), name = p.get(0x3707) ?? p.get(0x3001), mime = p.get(0x370e), data = p.get(0x3701); if (name) f.name = words(name.type, name.bytes) || f.name; if (mime) f.mime = words(mime.type, mime.bytes); if (data?.type === 0x102) f.bytes ??= data.bytes; }
      else if (id === 0x0002800c) text ||= words(0x1e, d);
      else if (id === 0x00069003) { const p = props(d), h = p.get(0x1013), t = p.get(0x1000); if (h) html ||= h.type === 0x102 ? utf8.decode(h.bytes.subarray(0, MOST)) : words(h.type, h.bytes); if (t) text = words(t.type, t.bytes) || text; }
    } catch { /* one part that isn't as it says: the others may be */ }
  }
  return { files: files.flatMap((f) => f.bytes ? [{ name: f.name || 'attachment', mime: f.mime || 'application/octet-stream', bytes: f.bytes }] : []), text, html };
}
