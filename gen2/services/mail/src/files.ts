// What a file in a message really is, by what's inside it and not by what it's called. A program never gets out of here, and
// one inside a spreadsheet or a letter is left out of what's handed over. (This isn't a virus scanner, and doesn't say it is.)
/** `program`: it, or something in it, runs. `unlike`: it isn't what its name says. `macro`: a letter or spreadsheet with a program inside, which is left out. `locked`: nobody could look inside. `page`: a web page, which is where a made-up sign-in would be. */
export type What = 'program' | 'unlike' | 'macro' | 'locked' | 'page' | '';
const RUNS = /\.(?:exe|scr|pif|cpl|msi|msix|appx|bat|cmd|ps1|psm1|vbs|vbe|js|jse|mjs|wsf|wsh|hta|jar|reg|lnk|url|webloc|chm|iso|img|vhdx?|dmg|pkg|apk|ipa|app|deb|rpm|run|sh|command|scpt|workflow|xll|ade|adp|mde|sct|inf|gadget|settingcontent-ms|library-ms|search-ms|one|onepkg|mobileconfig)$/i;
const PAGE = /\.(?:html?|xhtml|shtml|mht|mhtml|svg|svgz)$/i, OFFICE = /\.(?:doc|xls|ppt|pps|pub|vsd)[a-z]?$/i, ZIPS = /\.(?:zip|docx|docm|dotx|dotm|xlsx|xlsm|xltx|xltm|xlsb|xlam|pptx|pptm|ppsx|ppsm|potm|odt|ods|odp|epub|pages|numbers|key)$/i;
const latin = new TextDecoder('latin1'), starts = (b: Uint8Array, hex: string) => hex.match(/../g)!.every((h, i) => b[i] === parseInt(h, 16)), wide = (s: string) => [...s].join('\0');
/** Whether this is somewhere in it. (By its letters: what's looked for is never in anything else by chance.) */
const has = (b: Uint8Array, s: string) => { const want = Uint8Array.from(s, (c) => c.charCodeAt(0)); for (let i = b.indexOf(want[0]!); i >= 0 && i <= b.length - want.length; i = b.indexOf(want[0]!, i + 1)) { let j = 1; while (j < want.length && b[i + j] === want[j]) j++; if (j === want.length) return true; } return false; };
const runs = (b: Uint8Array) => (starts(b, '4d5a') && b.length > 64) || starts(b, '7f454c46') || ['feedface', 'feedfacf', 'cefaedfe', 'cffaedfe', '4c00000001140200', '49545346'].some((h) => starts(b, h)) || starts(b, '2321');
const markup = (b: Uint8Array) => /^[\s\ufeff\u00ef\u00bb\u00bf]*<(?:!doctype html|html|head|body|script|svg)\b/i.test(latin.decode(b.subarray(0, 600)));

/* ---- a zip ---- */
interface Entry { name: string; flags: number; method: number; crc: number; size: number; full: number; at: number; time: number }
/** What's in one, by the list at its end. Null when it can't be made out. */
export function entries(b: Uint8Array): Entry[] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = b.length - 22; for (const low = Math.max(0, b.length - 66_000); e >= low && v.getUint32(e, true) !== 0x06054b50;) e--; if (e < 0 || v.getUint32(e, true) !== 0x06054b50) return null;
  const n = v.getUint16(e + 10, true), out: Entry[] = []; let p = v.getUint32(e + 16, true); if (n > 10_000) return null;
  for (let i = 0; i < n; i++) {
    if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) return null; const l = v.getUint16(p + 28, true);
    out.push({ name: latin.decode(b.subarray(p + 46, p + 46 + l)), flags: v.getUint16(p + 8, true), method: v.getUint16(p + 10, true), time: v.getUint32(p + 12, true), crc: v.getUint32(p + 16, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) }); p += 46 + l + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
const MACRO = /(?:^|\/)vbaProject[^/]*\.bin(?:\.rels)?$|(?:^|\/)vbaData\.xml$/i;

/** What a file is. `b`: all of it, or as much of its beginning as there is, when `part`. */
export function whatIs(name: string, b: Uint8Array, part = false): What {
  const said = name.trim().replace(/[\s.]+$/, ''), ends = said.toLowerCase(); if (RUNS.test(ends)) return 'program';
  const called = /\.(pdf|png|jpe?g|gif|webp|heic|docx?|xlsx?|pptx?|txt|csv|zip|mp3|mp4|mov)$/i.test(ends);
  if (runs(b) && !/\.(?:txt|csv|md|log|py|rb|pl)$/i.test(ends)) return called ? 'unlike' : 'program';
  if (/\.pdf$/.test(ends) && b.length > 0 && !latin.decode(b.subarray(0, 1024)).includes('%PDF')) return 'unlike';
  if (markup(b)) return PAGE.test(ends) ? 'page' : called && !/\.(?:txt|csv|docx?|xlsx?)$/i.test(ends) ? 'unlike' : /\.(?:docx?|xlsx?)$/i.test(ends) ? 'page' : PAGE.test(ends) || !/\.\w+$/.test(ends) ? 'page' : '';
  if (PAGE.test(ends)) return 'page';
  if (starts(b, 'd0cf11e0a1b11ae1')) { if (has(b, wide('EncryptedPackage'))) return 'locked'; return has(b, wide('_VBA_PROJECT')) ? 'program' : ''; }
  if (starts(b, '504b0304') && !part) {
    const all = entries(b); if (!all) return ''; if (all.some((e) => RUNS.test(e.name.replace(/[\s.]+$/, '')))) return 'program'; if (all.some((e) => e.flags & 1)) return 'locked'; return all.some((e) => MACRO.test(e.name)) ? 'macro' : '';
  }
  return (ZIPS.test(ends) || OFFICE.test(ends)) && b.length > 0 && !starts(b, '504b') && !starts(b, 'd0cf11e0') && !/\.(?:doc|xls|key|pages|numbers)$/.test(ends) ? 'unlike' : '';
}

/* ---- without its program ---- */
const PLAIN: [RegExp, string][] = [[/application\/vnd\.ms-excel\.(?:sheet|addin)\.macroEnabled(?:\.main)?\+xml/g, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'], [/application\/vnd\.ms-excel\.template\.macroEnabled(?:\.main)?\+xml/g, 'application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml'], [/application\/vnd\.ms-word\.document\.macroEnabled(?:\.main)?\+xml/g, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'], [/application\/vnd\.ms-word\.template\.macroEnabledTemplate(?:\.main)?\+xml/g, 'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml'], [/application\/vnd\.ms-powerpoint\.(?:presentation|slideshow)\.macroEnabled(?:\.main)?\+xml/g, 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml']];
export const plainName = (name: string) => name.replace(/\.(xls|doc|ppt|pps)m$/i, '.$1x').replace(/\.(xlt|dot|pot)m$/i, '.$1x');
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), crcOf = (b: Uint8Array) => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255]! ^ (c >>> 8); return ~c >>> 0; };
const SMALL = 4_000_000;
async function opened(b: Uint8Array<ArrayBuffer>, method: number): Promise<Uint8Array> {
  if (method === 0) return b; if (method !== 8) throw new Error('packed another way'); const from = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts: Uint8Array[] = []; let n = 0;
  for (let r; !(r = await from.read()).done;) { n += r.value.length; if (n > SMALL) { await from.cancel(); throw new Error('too big'); } parts.push(r.value); } const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
}
/** A letter, spreadsheet or slides without the program inside: everything else in it is as it was. */
export async function without(b: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const all = entries(b); if (!all) throw new Error('not a zip'); const v = new DataView(b.buffer, b.byteOffset, b.byteLength), enc = new TextEncoder(), parts: Uint8Array[] = [], list: Uint8Array[] = []; let at = 0, n = 0;
  for (const e of all) {
    if (MACRO.test(e.name)) continue; if (e.at + 30 > b.length || v.getUint32(e.at, true) !== 0x04034b50) throw new Error('not where it says'); const from = e.at + 30 + v.getUint16(e.at + 26, true) + v.getUint16(e.at + 28, true); let data = b.slice(from, from + e.size), { method, crc, full } = e;
    if (e.name === '[Content_Types].xml' || /\.rels$/i.test(e.name)) {
      let s = new TextDecoder().decode(await opened(data, method)); for (const [was, is] of PLAIN) s = s.replace(was, is);
      s = s.replace(/<(?:Override|Default|Relationship)\b[^<>]{0,2000}>/g, (t) => /vbaProject|vbaData/i.test(t) ? '' : t); data = enc.encode(s); method = 0; full = data.length; crc = crcOf(data);
    }
    const name = Uint8Array.from(e.name, (c) => c.charCodeAt(0)), head = new Uint8Array(30), h = new DataView(head.buffer), flags = e.flags & 0x0800;
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, flags, true); h.setUint16(8, method, true); h.setUint32(10, e.time, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, full, true); h.setUint16(26, name.length, true);
    const line = new Uint8Array(46), c = new DataView(line.buffer); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); line.set(head.subarray(4, 30), 6); c.setUint16(30, 0, true); c.setUint32(42, at, true); list.push(line, name); parts.push(head, name, data); at += 30 + name.length + data.length; n++;
  }
  const size = list.reduce((s, x) => s + x.length, 0), end = new Uint8Array(22), d = new DataView(end.buffer); d.setUint32(0, 0x06054b50, true); d.setUint16(8, n, true); d.setUint16(10, n, true); d.setUint32(12, size, true); d.setUint32(16, at, true);
  const out = new Uint8Array(at + size + 22); let p = 0; for (const x of [...parts, ...list, end]) { out.set(x, p); p += x.length; } return out;
}
