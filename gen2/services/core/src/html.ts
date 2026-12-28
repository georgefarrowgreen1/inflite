// A note's body is a little HTML. What's kept is rebuilt from a short list of tags with no attributes but a link's
// address, or for a picture which of their own files it is and what's in it; everything else is shown as the text it is. Doing it twice changes nothing.
const TAGS = new Set(['p', 'br', 'div', 'b', 'strong', 'i', 'em', 'u', 's', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'hr', 'a', 'img']), VOID = new Set(['br', 'hr', 'img']);
const SILENT = /<(script|style|template|noscript|svg|math|iframe|object|title|textarea|xmp)\b|<!--/gi, OVER = new Map<string, RegExp>();
/** Without what's never read: a script and the like, or a comment, to its end, or to the note's when it has none. Once through, however long it is. */
function heard(s: string): string {
  let out = '', at = 0; const last = s.lastIndexOf('>'); SILENT.lastIndex = 0;
  for (let m; (m = SILENT.exec(s));) {
    let to: number; if (!m[1]) { const e = s.indexOf('-->', SILENT.lastIndex); to = e < 0 ? s.length : e + 3; } else {
      if (m.index > last) continue; const tag = m[1].toLowerCase(), over = OVER.get(tag) ?? new RegExp(`</${tag}\\s*>`, 'gi'); OVER.set(tag, over); over.lastIndex = s.indexOf('>', SILENT.lastIndex) + 1; to = over.exec(s) ? over.lastIndex : s.length;
    }
    out += s.slice(at, m.index); at = SILENT.lastIndex = to;
  }
  return out + s.slice(at);
}
/** Up to the last tag there can be: what's after it is only words, and isn't looked through for one. */
const tagged = (s: string): [string, string] => { const end = s.lastIndexOf('>') + 1; return [s.slice(0, end), s.slice(end)]; };
const plain = (s: string) => s.replace(/&(?!(?:[a-z][a-z0-9]{1,30}|#\d{1,7}|#x[0-9a-f]{1,6});)/gi, '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ', '#39': '’' };
const point = (n: number) => n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '';
const unescape = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,30});/gi, (all, e: string) => NAMED[e.toLowerCase()] ?? (e[0] === '#' ? point(e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : all));
function address(rest: string) {
  const m = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(rest); if (!m) return null;
  const u = unescape(m[1] ?? m[2] ?? m[3] ?? '').trim();
  return /^(https?:\/\/|mailto:|tel:)[^\s"'<>\\\u0000-\u001f]+$/i.test(u) ? u.replaceAll('&', '&amp;') : null;
}
/** What a link says it goes to when that's nowhere a link can go: it's said too, or something could be put there that's never seen. */
const hidden = (rest: string) => { const m = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(rest); return unescape(m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim().slice(0, 2000); };
/** A picture is a file in the Library: nothing in a note is ever fetched from anywhere else. */
function picture(rest: string) {
  const src = /\ssrc\s*=\s*"(\/v2\/files\/itm_[A-Za-z0-9_-]{1,80})"/i.exec(rest)?.[1], alt = unescape(/\salt\s*=\s*"([^"]*)"/i.exec(rest)?.[1] ?? '').slice(0, 300).trim();
  return src ? `<img src="${src}" alt="${alt.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')}">` : '';
}
export function safeHtml(s: string): string {
  let out = '', at = 0; const [body, rest] = tagged(heard(s.replaceAll('\0', '')));
  for (const m of body.matchAll(/<(\/?)([a-z][a-z0-9]*)(\s[^>]*|\/)?>/gi)) {
    out += plain(body.slice(at, m.index)); at = m.index + m[0].length;
    const tag = m[2]!.toLowerCase(), end = m[1] === '/'; if (!TAGS.has(tag) || (end && VOID.has(tag))) continue;
    if (tag === 'img') { out += picture(m[3] ?? ''); continue; }
    if (tag === 'a' && !end) { const to = address(m[3] ?? ''); out += to ? `<a href="${to}">` : '<a>'; } else out += `<${end ? '/' : ''}${tag}>`;
  }
  return out + plain(body.slice(at) + rest);
}
/** What it says, without the tags. */
export const textOf = (html: string) => { const [body, rest] = tagged(heard(html)); return unescape(body.replace(/<\/?(p|br|div|h[1-3]|li|ul|ol|blockquote|pre|hr)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, '') + rest).replace(/[ \t]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').trim(); };
/** What notes from a calendar say, with only what's plainly a tag taken out: anything else between angle brackets is words, and so is a comment or a script. */
export const asWritten = (html: string) => unescape(html.replace(/<\/?(?:p|br|div|h[1-6]|li|ul|ol|blockquote|pre|hr)\s*\/?>/gi, '\n').replace(/<\/?(?:a|b|strong|i|em|u|s|span|code|html|body|font)\s*\/?>|<a\s+href\s*=\s*(?:"[^"<>]*"|'[^'<>]*')\s*(?:target="_blank"\s*)?>/gi, ''));
/** Its pictures: which file each is, and what it says is in it. */
export const picturesOf = (html: string): { file: string; says: string }[] => [...tagged(heard(html))[0].matchAll(/<img(\s[^>]*)>/gi)].flatMap((m) => { const p = /^<img src="([^"]*)" alt="([^"]*)">$/.exec(picture(m[1]!)); return p ? [{ file: p[1]!, says: unescape(p[2]!) }] : []; });
/** Its links: where each goes, and the words it's on. */
export function linksOf(html: string): { to: string; says: string }[] {
  const out: { to: string; says: string }[] = []; let open: { to: string; at: number } | null = null; const shut = (end: number) => { if (open?.to) out.push({ to: unescape(open.to), says: textOf(html.slice(open.at, end)).replace(/\s+/g, ' ') }); open = null; };
  for (const m of tagged(html)[0].matchAll(/<(\/?)a(\s[^>]*)?>/gi)) { shut(m.index); if (!m[1]) open = { to: address(m[2] ?? '') ?? hidden(m[2] ?? ''), at: m.index + m[0].length }; } shut(html.length); return out;
}
