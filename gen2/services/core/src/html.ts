// A note's body is a little HTML. What's kept is rebuilt from a short list of tags with no attributes but a link's
// address, or for a picture which of their own files it is and what's in it; everything else is shown as the text it is. Doing it twice changes nothing.
const TAGS = new Set(['p', 'br', 'div', 'b', 'strong', 'i', 'em', 'u', 's', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'hr', 'a', 'img']), VOID = new Set(['br', 'hr', 'img']);
const SILENT = /<(script|style|template|noscript|svg|math|iframe|object|title|textarea|xmp)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)|<!--[\s\S]*?(?:-->|$)/gi;
const plain = (s: string) => s.replace(/&(?!(?:[a-z][a-z0-9]{1,30}|#\d{1,7}|#x[0-9a-f]{1,6});)/gi, '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ', '#39': '’' };
const point = (n: number) => n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '';
const unescape = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,30});/gi, (all, e: string) => NAMED[e.toLowerCase()] ?? (e[0] === '#' ? point(e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : all));
function address(rest: string) {
  const m = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(rest); if (!m) return null;
  const u = unescape(m[1] ?? m[2] ?? m[3] ?? '').trim();
  return /^(https?:\/\/|mailto:|tel:)[^\s"'<>\\\u0000-\u001f]+$/i.test(u) ? u.replaceAll('&', '&amp;') : null;
}
/** A picture is a file in the Library: nothing in a note is ever fetched from anywhere else. */
function picture(rest: string) {
  const src = /\ssrc\s*=\s*"(\/v2\/files\/itm_[A-Za-z0-9_-]{1,80})"/i.exec(rest)?.[1], alt = unescape(/\salt\s*=\s*"([^"]*)"/i.exec(rest)?.[1] ?? '').slice(0, 300).trim();
  return src ? `<img src="${src}" alt="${alt.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')}">` : '';
}
export function safeHtml(s: string): string {
  let out = '', at = 0; s = s.replaceAll('\0', '').replace(SILENT, '');
  for (const m of s.matchAll(/<(\/?)([a-z][a-z0-9]*)(\s[^>]*|\/)?>/gi)) {
    out += plain(s.slice(at, m.index)); at = m.index + m[0].length;
    const tag = m[2]!.toLowerCase(), end = m[1] === '/'; if (!TAGS.has(tag) || (end && VOID.has(tag))) continue;
    if (tag === 'img') { out += picture(m[3] ?? ''); continue; }
    if (tag === 'a' && !end) { const to = address(m[3] ?? ''); out += to ? `<a href="${to}">` : '<a>'; } else out += `<${end ? '/' : ''}${tag}>`;
  }
  return out + plain(s.slice(at));
}
/** What it says, without the tags. */
export const textOf = (html: string) => unescape(html.replace(SILENT, '').replace(/<\/?(p|br|div|h[1-3]|li|ul|ol|blockquote|pre|hr)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')).replace(/[ \t]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').trim();
