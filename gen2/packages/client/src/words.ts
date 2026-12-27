// Two people's changes to one note, put together a line at a time: what only one of them touched is as they left it, and
// what both wrote anew is there twice. Where both changed the same line it gives null: only a person can say. Pure.
const TAG = /<(\/?)([a-z][a-z0-9]*)(?:"[^"]*"|'[^']*'|[^>"'])*>/gi, VOID = new Set(['br', 'hr', 'img']), INLINE = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'a', 'code', 'br', 'img', 'span']), LISTS = new Set(['ul', 'ol']);
/** What's at the top of some HTML, in order: each block, and each run of words that isn't in one. */
function pieces(html: string): { tag: string; html: string; inner: string }[] {
  const out: { tag: string; html: string; inner: string }[] = []; let depth = 0, from = 0, open: { tag: string; after: number } | null = null;
  const loose = (to: number) => { const s = html.slice(from, to); if (s.trim()) out.push({ tag: '', html: s, inner: s }); from = to; };
  for (const m of html.matchAll(TAG)) {
    const tag = m[2]!.toLowerCase(), at = m.index, end = at + m[0].length;
    if (m[1]) { if (!depth) continue; if (!--depth && open) { out.push({ tag: open.tag, html: html.slice(from, end), inner: html.slice(open.after, at) }); from = end; open = null; } continue; }
    if (!depth && !INLINE.has(tag)) { loose(at); if (VOID.has(tag)) { out.push({ tag, html: m[0], inner: '' }); from = end; } else open = { tag, after: end }; } if (!VOID.has(tag)) depth++;
  }
  loose(html.length); return out;
}
/** A note's lines: each paragraph and heading, and each thing in a list as a list of its own. */
export const linesOf = (html: string): string[] => pieces(html).flatMap((p) => LISTS.has(p.tag) ? pieces(p.inner).map((li) => `<${p.tag}>${li.html}</${p.tag}>`) : [p.html]);
/** Lines as one note again: lists that follow each other are one list. */
export const joinLines = (lines: string[]): string => lines.join('').replace(/<\/(ul|ol)>\s*<\1>/g, '');
/** The same line, however it's spelt. */
const keyOf = (line: string) => { const s = line.replace(/<(\/?)strong>/gi, '<$1b>').replace(/<(\/?)em>/gi, '<$1i>').replace(/<(\/?)div>/gi, '<$1p>').replace(/<br\s*\/?>(?=<\/)/gi, '').replaceAll('&nbsp;', ' ').replace(/\s+/g, ' ').trim(); return /^<(?!\/|(?:b|i|u|s|a|code|br|img)\b)/i.test(s) ? s : `<p>${s}</p>`; };
/** For each of `a`, which of `b` it is, or -1: the most of them that can be paired in order. Null when that's too much work. */
export function paired(a: string[], b: string[]): Int32Array | null {
  const to = new Int32Array(a.length).fill(-1); let s = 0, x = a.length, y = b.length;
  while (s < x && s < y && a[s] === b[s]) { to[s] = s; s++; } while (x > s && y > s && a[x - 1] === b[y - 1]) to[--x] = --y;
  const n = x - s, m = y - s; if (n * m > 4e6) return null; const w = m + 1, best = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i * w + j] = a[s + i] === b[s + j] ? best[(i + 1) * w + j + 1]! + 1 : Math.max(best[(i + 1) * w + j]!, best[i * w + j + 1]!);
  for (let i = 0, j = 0; i < n && j < m;) if (a[s + i] === b[s + j]) to[s + i++] = s + j++; else if (best[(i + 1) * w + j]! >= best[i * w + j + 1]!) i++; else j++;
  return to;
}
export function mergeHtml(base: string, mine: string, theirs: string): string | null {
  const o = linesOf(base), m = linesOf(mine), t = linesOf(theirs), ko = o.map(keyOf), km = m.map(keyOf), kt = t.map(keyOf), inM = paired(ko, km), inT = paired(ko, kt); if (!inM || !inT) return null;
  const out: string[] = [], alike = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  // (one stretch that isn't the same in all three; false when both changed it)
  const stretch = (i: number, I: number, a: number, A: number, b: number, B: number): boolean => {
    const was = ko.slice(i, I), ours = km.slice(a, A), there = kt.slice(b, B); if (alike(was, ours) || alike(ours, there)) { out.push(...t.slice(b, B)); return true; } if (alike(was, there)) { out.push(...m.slice(a, A)); return true; }
    if (!was.length) { out.push(...t.slice(b, B), ...m.slice(a, A)); return true; }
    return was.length > 1 && was.length === ours.length && was.length === there.length && was.every((_, n) => stretch(i + n, i + n + 1, a + n, a + n + 1, b + n, b + n + 1));
  };
  for (let i = 0, a = 0, b = 0; ;) { let j = i; while (j < o.length && (inM[j]! < 0 || inT[j]! < 0)) j++; const end = j === o.length; if (!stretch(i, j, a, end ? m.length : inM[j]!, b, end ? t.length : inT[j]!)) return null; if (end) return joinLines(out); out.push(t[inT[j]!]!); a = inM[j]! + 1; b = inT[j]! + 1; i = j + 1; }
}
