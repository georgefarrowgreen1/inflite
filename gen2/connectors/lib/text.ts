// Words from elsewhere, made plain: no control or direction-changing characters, no markup, no more than fits.
// eslint-disable-next-line no-control-regex
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;
export const clean = (s: unknown) => typeof s === 'string' ? s.replace(/\r\n?/g, '\n').replace(HIDDEN, '') : '';
export function clip(s: unknown, max: number) { const t = clean(s).trim(); if (t.length <= max) return t; let cut = t.slice(0, max - 1); if (/[\ud800-\udbff]$/.test(cut)) cut = cut.slice(0, -1); return `${cut}…`; }
export const titled = (s: unknown, otherwise: string) => clip(clean(s).replace(/\s+/g, ' '), 500) || otherwise;

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', pound: '£', euro: '€' };
export const unescapeHtml = (s: string) => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (all, d: string, h: string, n: string) => { if (n) return NAMED[n.toLowerCase()] ?? all; const c = d ? Number(d) : parseInt(h, 16); return c > 0 && c <= 0x10ffff && !(c >= 0xd800 && c <= 0xdfff) ? String.fromCodePoint(c) : ''; });
export const escapeHtml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
/** HTML as someone would read it aloud: paragraphs, line breaks and bullets, and nothing else. (A tag ends before the next one starts, closed or not, so none is ever read past another.) */
export function textOf(html: string): string {
  const s = html.replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/<(script|style|head|template)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, '').replace(/\s+/g, ' ')
    .replace(/<br\b[^<>]*>/gi, '\n').replace(/<li\b[^<>]*>/gi, '\n• ').replace(/<\/(p|div|h[1-6]|blockquote|ul|ol|table|pre)\s*>/gi, '\n\n').replace(/<\/tr\s*>/gi, '\n').replace(/<\/t[dh]\s*>/gi, ' ').replace(/<[a-z/!][^<>]*>/gi, '');
  return clean(unescapeHtml(s)).replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').replace(/\n+(?=• )/g, '\n').trim();
}
/** Plain text as the safe HTML a note is kept in. */
export const htmlOf = (text: string) => { const t = clean(text).trim(); return t ? t.split(/\n{2,}/).map((p) => `<p>${p.split('\n').map(escapeHtml).join('<br>')}</p>`).join('') : ''; };
/** Notes some calendars send as HTML, some as text. */
export const notesOf = (all: unknown) => { const s = typeof all === 'string' ? all.slice(0, 300_000) : all; return clip(typeof s === 'string' && /<(?:br|p|div|html|b|a|span|ul|table)\b[^<>]*>/i.test(s) ? textOf(s) : s, 20000); };

/* What a source has no field for goes at the end of its notes, a line each, and is read back from there:
   "Where: The Swan, Bath". Someone reading the notes there sees something sensible too. */
export type Extra = [label: string, value: string];
export function withExtras(notes: string, extras: Extra[]): string {
  const lines = extras.flatMap(([k, v]) => { const one = clean(v).trim().replace(/,?\s*\n\s*/g, ', '); return one ? [`${k}: ${one}`] : []; }), n = clean(notes).trim();
  return lines.length ? `${n}${n ? '\n\n' : ''}${lines.join('\n')}` : n;
}
export function splitExtras(text: string, labels: string[]): { notes: string; extras: Record<string, string[]> } {
  const lines = clean(text).trim().split('\n'), extras: Record<string, string[]> = {}; let end = lines.length;
  while (end > 0) { const m = /^([A-Z][a-z]+): (\S.*)$/.exec(lines[end - 1]!); if (!m || !labels.includes(m[1]!)) break; (extras[m[1]!] ??= []).unshift(m[2]!); end--; }
  // (only a block of its own at the end counts: a last sentence that happens to begin "Where:" is just a sentence)
  if (end > 0 && end < lines.length && lines[end - 1]!.trim()) return { notes: lines.join('\n'), extras: {} };
  return { notes: lines.slice(0, end).join('\n').trim(), extras };
}
/** An address or a phone number, if that's what it is. (An address the contract would refuse would take the whole person with it.) */
export const emailOf = (s: unknown) => { const e = clean(s).trim().toLowerCase(); return e.length <= 254 && /^(?!\.)(?!.*\.\.)[a-z0-9_'+.-]*[a-z0-9_+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/.test(e) ? e : null; };
export const some = <T>(all: (T | null | undefined | '')[], max: number) => [...new Set(all.filter((x): x is T => !!x))].slice(0, max);

export async function hash(s: string, chars = 32) { const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); let h = ''; for (const x of b) h += x.toString(16).padStart(2, '0'); return h.slice(0, chars); }
export const basic = (user: string, password: string) => { let s = ''; for (const b of new TextEncoder().encode(`${user}:${password}`)) s += String.fromCharCode(b); return `Basic ${btoa(s)}`; };
/** What came back, as words; null when there's more of it than that. */
export async function textUpTo(r: Response, most: number): Promise<string | null> {
  if (Number(r.headers.get('content-length') ?? 0) > most) { await r.body?.cancel(); return null; } if (!r.body) return ''; const read = r.body.getReader(), dec = new TextDecoder(); let out = '', n = 0;
  for (;;) { const { done, value } = await read.read(); if (done) return out + dec.decode(); if ((n += value.byteLength) > most) { await read.cancel().catch(() => {}); return null; } out += dec.decode(value, { stream: true }); }
}
/** Several at once, but not all at once; in order. */
export async function each<T, R>(all: T[], at: number, f: (x: T, i: number) => Promise<R>): Promise<R[]> { const out = new Array<R>(all.length); let next = 0; await Promise.all(Array.from({ length: Math.min(at, all.length) }, async () => { while (next < all.length) { const i = next++; out[i] = await f(all[i]!, i); } })); return out; }
/** A cursor is this connector's own note to itself. One it can't read means starting again. */
export function cursorOf<T extends object>(since: string | null): Partial<T> { if (!since) return {}; try { const v: unknown = JSON.parse(since); return v && typeof v === 'object' && !Array.isArray(v) ? v as Partial<T> : {}; } catch { return {}; } }
