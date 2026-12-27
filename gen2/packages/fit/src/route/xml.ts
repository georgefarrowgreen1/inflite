// Just enough XML to read a route file by: in one pass, however it's made, since a file may come from anyone. Not a parser for anything else.
import { NotARoute } from './check.ts';

export const DAMAGED = 'This is damaged, or part of it is missing.';
const damaged = (): never => { throw new NotARoute('file', DAMAGED); };
/** A tag, by its own name without whose it is (`gpx:trkpt` is `trkpt`). `words`: what's written straight in it. */
export interface Tag { name: string; attrs: string; words: string; in: Tag | null }

const ENTITY: { [name: string]: string } = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' };
const plain = (s: string) => s.includes('&') ? s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{2,4}));/gi, (all, d: string, x: string, name: string) => { const n = d ? Number(d) : x ? parseInt(x, 16) : 0; return name ? ENTITY[name] ?? all : n && n <= 0x10ffff ? String.fromCodePoint(n) : ''; }) : s;
/** Further inside one another than any file's are, and each one open is kept. */
const DEEP = 100;
/** Calls `begin` as each tag begins and `end` as it ends, by when its words are known. Throws a `NotARoute` when a tag's never closed, or one's closed that isn't open. */
export function readXml(text: string, begin: (t: Tag) => void, end: (t: Tag) => void): void {
  let tag: Tag | null = null, i = 0, deep = 0;
  const past = (what: string, from: number) => { const z = text.indexOf(what, from); return z < 0 ? damaged() : z + what.length; }, say = (s: string) => { if (tag && tag.words.length < 5000) tag.words += s; };
  for (;;) {
    const at = text.indexOf('<', i); if (at < 0) break; if (at > i) say(plain(text.slice(i, Math.min(at, i + 5000))));
    if (text.startsWith('<!--', at)) { i = past('-->', at + 4); continue; }
    if (text.startsWith('<![CDATA[', at)) { i = past(']]>', at + 9); say(text.slice(at + 9, Math.min(i - 3, at + 5009))); continue; }
    if (text.startsWith('<?', at)) { i = past('?>', at + 2); continue; }
    // (what one may say of itself can make a few bytes into gigabytes, and no route needs it)
    if (text.startsWith('<!', at)) throw new NotARoute('file', 'InFlite can’t read a file like this one. Save it as GPX, FIT or TCX, then bring that in.');
    // a > in quotes doesn't end it
    let z = at + 1; for (;;) { const c = text.charCodeAt(z); if (Number.isNaN(c)) damaged(); if (c === 62) break; if (c === 34 || c === 39) z = past(c === 34 ? '"' : '\'', z + 1); else z++; }
    i = z + 1; const shut = text.charCodeAt(at + 1) === 47, whole = !shut && text.charCodeAt(z - 1) === 47, from = shut ? at + 2 : at + 1, name = /^[^\s/>]{1,100}/.exec(text.slice(from, Math.min(z, from + 101)))?.[0] ?? damaged(), own = name.slice(name.lastIndexOf(':') + 1).toLowerCase();
    if (shut) { if (tag?.name !== own) damaged(); const t: Tag = tag!; end(t); tag = t.in; deep--; continue; }
    const t: Tag = { name: own, attrs: text.slice(from + name.length, Math.min(whole ? z - 1 : z, from + name.length + 1000)), words: '', in: tag }; begin(t); if (whole) end(t); else if (++deep > DEEP) damaged(); else tag = t;
  }
  if (tag) damaged();
}
/** What a tag says of itself: `attr(t, 'lat')`. */
export function attr(t: Tag, name: string): string | null { for (const [, n, a, b] of t.attrs.matchAll(/(?<![^\s])([\w:.-]{1,50})\s{0,9}=\s{0,9}(?:"([^"]*)"|'([^']*)')/g)) if (n!.toLowerCase() === name) return plain(a ?? b ?? ''); return null; }
/** A number as a file writes it, or null. Some write 51,5 for 51.5. */
export const num = (s: string | null | undefined): number | null => { const w = s?.trim().replace(/^([-+]?\d+),(\d+)$/, '$1.$2'); return w && Number.isFinite(Number(w)) ? Number(w) : null; };
/** Words as they go in a file: nothing in them is a tag, and nothing is there that XML won't have. */
export const esc = (s: string): string => s.replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').replace(/[&<>"']/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot', '\'': 'apos' }[c]!};`);
