// What's kept of someone's formatting, written out again from what was read: bold, italic, underline, links, lists and
// quotes. Nothing else that was typed, pasted or dropped comes with it, so a letter never carries another page's looks,
// scripts or pictures. It reads the few things a node has, so that it can be tried without a browser.
export interface Leaf { nodeType: number; nodeName: string; nodeValue?: string | null; childNodes: ArrayLike<Leaf>; getAttribute?(name: string): string | null }

const INLINE: Record<string, string> = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', CITE: 'i', U: 'u', INS: 'u' }, HEADS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
const BLOCKS = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'FIGURE', 'FIGCAPTION', 'PRE', 'ADDRESS', 'TABLE', 'TBODY', 'THEAD', 'TFOOT', 'TR', 'CENTER', 'DL', 'DT', 'DD', 'HR', 'FORM', ...HEADS]);
const GONE = new Set(['SCRIPT', 'STYLE', 'TITLE', 'HEAD', 'META', 'LINK', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'BUTTON', 'SELECT', 'TEXTAREA', 'INPUT', 'IMG', 'PICTURE', 'VIDEO', 'AUDIO', 'CANVAS']);
export const safe = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** A link that goes somewhere on the web, or writes to someone. */
export const linkTo = (raw: string): string | null => { const s = raw.trim(), t = /^(?:https?:\/\/|mailto:)/i.test(s) ? s : /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(s) ? `mailto:${s}` : /^[\w-]+(?:\.[\w-]+)+(?:[/?#:]\S*)?$/.test(s) ? `https://${s}` : ''; return t && URL.canParse(t) && !/\s/.test(t) ? t : null; };

/** `<p>` by `<p>`: lines, lists and quotes, with what's inside them. */
export function tidy(root: Leaf): string {
  const out: string[] = []; let line = '';
  const shut = () => { const t = line.replace(/^(?:<br>|\s)+|(?:<br>|\s)+$/g, ''); if (t.replace(/<[^>]*>/g, '').trim()) out.push(`<p>${t}</p>`); line = ''; };
  const inside = (n: Leaf): string => { const was = [out.splice(0), line] as const; line = ''; each(n); shut(); const got = out.splice(0).join(''); out.push(...was[0]); line = was[1]; return got; };
  const each = (n: Leaf) => { for (let i = 0; i < n.childNodes.length; i++) read(n.childNodes[i]!); };
  function read(n: Leaf): void {
    if (n.nodeType === 3) { line += safe((n.nodeValue ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').replace(/[ \t\n]+/g, ' ')); return; }
    if (n.nodeType !== 1 && n.nodeType !== 11 && n.nodeType !== 9) return; const name = n.nodeName.toUpperCase(); if (GONE.has(name)) return;
    if (name === 'BR') { line += '<br>'; return; }
    if (name === 'UL' || name === 'OL') { shut(); const items: string[] = []; for (let i = 0; i < n.childNodes.length; i++) { const li = n.childNodes[i]!; if (li.nodeType !== 1) continue; const t = inside(li).replace(/^<p>([\s\S]*?)<\/p>/, '$1'); if (t) items.push(`<li>${t}</li>`); } if (items.length) out.push(`<${name.toLowerCase()}>${items.join('')}</${name.toLowerCase()}>`); return; }
    if (name === 'BLOCKQUOTE') { shut(); const t = inside(n); if (t) out.push(`<blockquote>${t}</blockquote>`); return; }
    if (BLOCKS.has(name)) { shut(); if (HEADS.has(name)) wrap(n, 'b'); else each(n); shut(); return; }
    if (name === 'TD' || name === 'TH') { each(n); line += ' '; return; }
    const href = name === 'A' ? linkTo(n.getAttribute?.('href') ?? '') : null; if (href) return wrap(n, 'a', ` href="${safe(href)}"`); const tag = INLINE[name] ?? made(n); if (tag) wrap(n, tag); else each(n);
  }
  // (a word processor says bold with a style on a plain span; and a <b> that says "normal" isn't)
  const made = (n: Leaf) => { const s = n.getAttribute?.('style') ?? ''; return /font-weight\s*:\s*(?:bold|[6-9]00)/i.test(s) ? 'b' : /font-style\s*:\s*italic/i.test(s) ? 'i' : ''; };
  const holds = (n: Leaf): boolean => { for (let i = 0; i < n.childNodes.length; i++) { const c = n.childNodes[i]!, x = c.nodeName.toUpperCase(); if (x === 'UL' || x === 'OL' || x === 'BLOCKQUOTE' || BLOCKS.has(x) || holds(c)) return true; } return false; };
  function wrap(n: Leaf, tag: string, more = '') {
    // (put round whole paragraphs, as some programs do for a whole page, it means nothing)
    if (holds(n) || (tag === 'b' && /font-weight\s*:\s*(?:normal|400)/i.test(n.getAttribute?.('style') ?? ''))) return each(n);
    const before = line; line = ''; each(n); line = before + (line.replace(/<[^>]*>/g, '').trim() ? `<${tag}${more}>${line}</${tag}>` : line);
  }
  each(root); shut(); return out.join('');
}
/** The same as words alone, for whoever reads mail that way. */
export function wordsOf(root: Leaf): string {
  // (what it ends with is kept beside it: to ask a long string each time is to go through all of it again)
  let s = '', end = ''; const add = (t: string) => { if (t) { s += t; end = t.at(-1)!; } }, gap = () => { if (s && end !== '\n') add('\n'); };
  const each = (n: Leaf, how: { list?: 'UL' | 'OL' }) => { let k = 0; for (let i = 0; i < n.childNodes.length; i++) { const c = n.childNodes[i]!; if (how.list && c.nodeName.toUpperCase() === 'LI') { gap(); add(how.list === 'OL' ? `${++k}. ` : '• '); each(c, {}); gap(); } else read(c); } };
  function read(n: Leaf): void {
    if (n.nodeType === 3) { add((n.nodeValue ?? '').replace(/[ \t\n]+/g, ' ')); return; } if (n.nodeType !== 1) return; const name = n.nodeName.toUpperCase(); if (GONE.has(name)) return;
    if (name === 'BR') { add('\n'); return; } if (name === 'UL' || name === 'OL') { gap(); return each(n, { list: name }); }
    if (name === 'BLOCKQUOTE') { gap(); const before = s; s = ''; each(n, {}); s = `${before}${s.trim().split('\n').map((l) => `> ${l}`).join('\n')}\n`; end = '\n'; return; }
    if (BLOCKS.has(name)) { gap(); const at = s.length; each(n, {}); if (s.length === at) add('\n'); else gap(); return; }
    const at = s.length; each(n, {}); if (name !== 'A') return; const href = linkTo(n.getAttribute?.('href') ?? ''), shown = s.slice(at).trim(); if (href && shown && shown !== href && `mailto:${shown}` !== href && `https://${shown}` !== href.replace(/\/$/, '')) add(` (${href.replace(/^mailto:/, '')})`);
  }
  each(root, {}); return s.replace(/\u00a0/g, ' ').replace(/(?<![ \t])[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
}

/** How tall the frame should be. A letter can say it's as tall as its window, which would then grow for ever: it's let
 *  grow a while, then left at that and scrolled. */
export const TALLEST = 24_000;
export function heightNow(was: number, px: unknown, times: number): number { const n = Math.ceil(Number(px)); if (!Number.isFinite(n) || n <= 0) return was; return n > was && times > 60 ? was : Math.min(TALLEST, Math.max(24, n)); }

/** Whether a letter has no look of its own: only lines and paragraphs, as someone's own typing comes out of most programs. Its
 *  words can then be shown like any others here. Anything more, a colour, a picture or a link, and it's shown as it was sent. */
export const bare = (html: string): boolean => (html.match(/<[^>]*>/g) ?? []).every((t) => /^<\/?(?:p|div|br|span)(?:\s+(?:dir|lang)="[^"]*")*\s*\/?>$/i.test(t));
/** Whether it's someone's own writing, though it has a link, a list or a grey signature in it, or the style sheet Outlook puts in
 *  all of them: nothing in it is a page's, with a background, a table or pictures. It's then on InFlite's own page, dark or light. */
export const own = (html: string): boolean => !/<style[^>]*>[^<]*(?:background|url\()/i.test(html) && (html.match(/<[^>]*>/g) ?? []).every((t) => /^<\/?(?:p|div|br|span|a|b|strong|i|em|u|s|ul|ol|li|blockquote|font|small|sub|sup|h[1-6]|hr|pre|code|style)\b/i.test(t) && !/background|bgcolor/i.test(t));
