// Making a message's HTML safe to show. It's read a piece at a time, as a browser reads it, and written out again from
// what was read: only tags, attributes and styles on the lists below, every value quoted, every other "<" escaped. So
// nothing in it can run, post, load or reach anything, whatever it was made to look like. The app shows it in a frame
// with no scripts all the same: two locks, not one.
//
// Pictures from the web tell their sender when and where a message was opened, so they stay away until asked for, and
// those that only do that (one dot, or none) never load at all. Pictures that came with the message are put into it.

export interface Cleaned { html: string; /** pictures from the web: none, left out, or let in */ images: 'none' | 'blocked' | 'shown'; /** the message's own pictures it shows */ used: Set<string> }
export interface Look { images: boolean; /** one of the message's own pictures, as a data: address */ picture(cid: string): string | null }
/** As much of a page as is ever read. */
export const MOST = 3_000_000;
const DEEP = 256, /** characters of its own pictures, however often it shows each */ PICTURES = 8_000_000;

const words = (s: string) => new Set(s.split(' '));
const KEEP = words('a abbr acronym address article aside b bdi bdo big blockquote br caption center cite code col colgroup dd del details dfn dir div dl dt em figcaption figure font footer h1 h2 h3 h4 h5 h6 header hr i img ins kbd label legend li main map mark menu nav nobr ol p pre q s samp section small span strike strong sub summary sup table tbody td tfoot th thead time tr tt u ul var wbr');
const EMPTY = words('br col hr img wbr');
/** what the browser closes by itself */
const LOOSE = words('p li td th tr dt dd tbody thead tfoot colgroup');
const ROWS = words('p td th tr tbody thead tfoot colgroup');
/** and what starting one of them ends */
const STARTS: Record<string, Set<string>> = { p: words('p'), li: words('p li'), dt: words('p dt dd'), dd: words('p dt dd'), td: words('p td th'), th: words('p td th'), tr: words('p td th tr colgroup'), tbody: ROWS, thead: ROWS, tfoot: ROWS };
const CELL = words('td th caption table'), TABLE = words('table tbody thead tfoot tr td th caption col colgroup');
/** left out with everything inside */
const GONE = words('script iframe object applet noembed noframes frameset title template xmp plaintext textarea select svg math audio video canvas');
const PLAIN = words('abbr align cellpadding cellspacing class color cols colspan compact datetime dir face headers height hspace id lang noshade nowrap open reversed role rowspan scope size span start summary title type valign value vspace width');

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: '\u00a0', tab: '\t', newline: '\n', colon: ':', sol: '/', lpar: '(', rpar: ')', semi: ';', comma: ',', period: '.', num: '#', bsol: '\\', equals: '=', quest: '?', percnt: '%', commat: '@' };
const decode = (s: string) => s.replace(/&(?:#x([0-9a-f]{1,8})|#(\d{1,8})|([a-z]{2,8}));?/gi, (all, hex?: string, num?: string, name?: string) => {
  if (name) return NAMED[name.toLowerCase()] ?? all; const n = hex ? parseInt(hex, 16) : Number(num); return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : '';
});
const quoted = (s: string) => s.replace(/\0/g, '').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const written = (s: string) => quoted(s.replace(/&/g, '&amp;'));
/** Plain words as a page has them, with their links and addresses to press. (An address is only looked for where one can begin, and is
 *  no longer than one can be, so a long run of letters is gone over once. A link is found in the words as they were typed, so the > or the quote straight after one is no part of it.) */
export const laidOut = (text: string) => text.replace(/\b(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])|(?<![\w.+-])([\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8})|[&<>"\0]/g, (all, url?: string, mail?: string) => url ? `<a href="${written(url)}" target="_blank" rel="noopener noreferrer">${written(url)}</a>` : mail ? `<a href="mailto:${mail}">${mail}</a>` : written(all)).replace(/\r?\n/g, '<br>');

/** An address out on the web: never this device, this network, or a bare number. */
export function outside(host: string) { const h = host.toLowerCase().replace(/\.$/, ''); return h.includes('.') && !h.startsWith('[') && !/^[\d.]+$/.test(h) && !/(^|\.)(localhost|local|internal|intranet|lan|home|corp|private|arpa|test|invalid|onion)$/.test(h); }
function address(raw: string): URL | null {
  let v = raw.replace(/[\t\n\r\0]/g, '').trim(); if (v.startsWith('//')) v = `https:${v}`; else if (/^www\./i.test(v)) v = `https://${v}`;
  try { return new URL(v); } catch { return null; }
}
function link(raw: string): string | null {
  if (/^#[\w.:-]{1,100}$/.test(raw)) return raw; const u = address(raw); if (!u) return null;
  if (u.protocol === 'mailto:' || u.protocol === 'tel:') return u.href;
  return (u.protocol === 'https:' || u.protocol === 'http:') && outside(u.hostname) && !u.username && !u.password ? u.href : null;
}
const RASTER = /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,[A-Za-z0-9+/=\s]+$/i;

class Page {
  out = ''; open: string[] = []; look: Look; web = false; used = new Set<string>(); shown = 0;
  constructor(look: Look) { this.look = look; }
  /** a picture's address, as it may be used: null when it may not */
  picture(raw: string): string | null {
    const v = raw.trim(), cid = /^cid:(.+)$/is.exec(v)?.[1];
    if (cid) { let id = cid.trim(); try { id = decodeURIComponent(id); } catch { /* as it's written */ } const p = this.look.picture(id); if (!p || (this.shown += p.length) > PICTURES) return null; this.used.add(id); return p; }
    if (/^data:/i.test(v)) return v.length < 1_500_000 && RASTER.test(v) ? v.replace(/\s/g, '') : null;
    const u = address(v); if (!u || !/^https?:$/.test(u.protocol) || !outside(u.hostname) || u.username || u.password) return null;
    this.web = true; if (!this.look.images || (u.port && u.port !== '443')) return null;
    u.protocol = 'https:'; return u.href;
  }
  style(css: string): string { return declarations(bare(css), this); }
  start(name: string, attrs: Map<string, string>) {
    const ends = STARTS[name]; if (ends) while (ends.has(this.open.at(-1) ?? '')) this.open.pop();
    if (this.open.length >= DEEP && !EMPTY.has(name)) return;
    let s = '', css = attrs.has('style') ? this.style(decode(attrs.get('style')!)) : '';
    if (name === 'img') {
      const size = (k: string) => { const v = attrs.get(k) ?? new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*(\\d+(?:\\.\\d+)?)px`).exec(css)?.[1]; return v === undefined ? NaN : parseFloat(v); };
      if (size('width') <= 1 || size('height') <= 1) return;
      const src = this.picture(decode(attrs.get('src') ?? '')), alt = attrs.get('alt'); if (src) s += ` src="${written(src)}"`; s += ` alt="${alt === undefined ? '' : quoted(alt)}"`;
    }
    // (what shows as someone points at a link is the browser's to say, which says where it goes, and never its writer's)
    if (name === 'a' || attrs.has('title') && this.open.includes('a')) attrs.delete('title');
    if (name === 'a') { const h = attrs.has('href') ? link(decode(attrs.get('href')!)) : null; if (h) s += ` href="${written(h)}"${h.startsWith('#') ? '' : ' target="_blank" rel="noopener noreferrer nofollow"'}`; if (attrs.has('name')) s += ` name="${quoted(attrs.get('name')!)}"`; }
    const back = attrs.get('background'); if (back) { const p = this.picture(decode(back)); if (p) css += `background-image:url("${p.replace(/["\\]/g, '')}");`; }
    for (const [k, v] of attrs) {
      if (k === 'bgcolor' && /^#?[\w]+$/.test(v)) css = `background-color:${/^[0-9a-f]{6}$/i.test(v) ? '#' : ''}${v};${css}`;
      else if (k === 'border' && /^\d{1,3}$/.test(v)) s += ` border="${v}"`;
      else if (PLAIN.has(k) || k.startsWith('aria-') && /^aria-[a-z]+$/.test(k)) s += ` ${k}="${quoted(v)}"`;
    }
    this.out += `<${name}${s}${css ? ` style="${written(css)}"` : ''}>`; if (!EMPTY.has(name)) this.open.push(name);
  }
  /** An end closes what it opened, never something outside the cell or the table it's in. */
  end(name: string) {
    let i = this.open.length - 1; for (; i >= 0 && this.open[i] !== name; i--) { const o = this.open[i]!; if (TABLE.has(name) ? o === 'table' : CELL.has(o)) return; }
    if (i >= 0) this.close(i, true);
  }
  close(to: number, last = false) { while (this.open.length > to) { const n = this.open.pop()!; if (!LOOSE.has(n) || (last && this.open.length === to)) this.out += `</${n}>`; } }
}

export function clean(html: string, look: Look): Cleaned {
  const s = html.length > MOST ? html.slice(0, MOST) : html, p = new Page(look), text = (t: string) => { p.out += t.replace(/\0/g, '').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }, never = new Set<string>();
  /** where an element's end tag starts; null when it has none */
  const ends = (name: string, from: number) => { if (never.has(name)) return null; const re = new RegExp(`</${name}(?=[\\s/>])`, 'ig'); re.lastIndex = from; const m = re.exec(s); if (!m) never.add(name); return m ? m.index : null; };
  const after = (i: number) => { const e = s.indexOf('>', i); return e < 0 ? s.length : e + 1; };
  // (written out safely it can only grow so much)
  for (let at = 0; at < s.length && p.out.length < 2 * MOST + PICTURES;) {
    const lt = s.indexOf('<', at); if (lt < 0) { text(s.slice(at)); break; }
    if (lt > at) text(s.slice(at, lt));
    if (s.startsWith('<!--', lt)) { if (s[lt + 4] === '>') { at = lt + 5; continue; } if (s.startsWith('->', lt + 4)) { at = lt + 6; continue; } const re = /--!?>/g; re.lastIndex = lt + 4; const m = re.exec(s); at = m ? m.index + m[0].length : s.length; continue; }
    const c = s[lt + 1] ?? '', closing = c === '/', first = closing ? s[lt + 2] ?? '' : c;
    if (!/[a-z]/i.test(first)) { if (c === '!' || c === '?' || closing) at = after(lt + 1); else { text('<'); at = lt + 1; } continue; }
    const t = tag(s, lt + (closing ? 2 : 1)); if (!t) break;
    at = t.at; const { name, attrs } = t;
    if (closing) { if (KEEP.has(name)) p.end(name); continue; }
    if (name === 'style') { const e = ends('style', at), css = sheet(bare(s.slice(at, e ?? s.length).slice(0, 500_000)), p); if (css) p.out += `<style>${css}</style>`; at = e === null ? s.length : after(e); continue; }
    if (GONE.has(name)) { const e = ends(name, at); if (e !== null) at = after(e); else if (name !== 'svg' && name !== 'math' && name !== 'canvas') at = s.length; continue; }
    if (name === 'body') { const colour = attrs.get('text'); if (colour && /^#?\w+$/.test(colour)) attrs.set('style', `color:${colour};${attrs.get('style') ?? ''}`); p.start('div', attrs); continue; }
    if (KEEP.has(name)) p.start(name, attrs);
  }
  p.close(0); return { html: p.out, images: !p.web ? 'none' : look.images ? 'shown' : 'blocked', used: p.used };
}
/** One tag, read as the HTML standard has it; null when the page ends inside it. */
export function tag(s: string, from: number): { name: string; attrs: Map<string, string>; at: number } | null {
  const space = (c: string) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f', n = s.length; let i = from;
  while (i < n && !space(s[i]!) && s[i] !== '/' && s[i] !== '>') i++;
  const name = s.slice(from, i).toLowerCase(), attrs = new Map<string, string>();
  for (;;) {
    while (i < n && (space(s[i]!) || s[i] === '/')) i++;
    if (i >= n) return null; if (s[i] === '>') return { name, attrs, at: i + 1 };
    const a = i; i++; while (i < n && !space(s[i]!) && s[i] !== '/' && s[i] !== '>' && s[i] !== '=') i++;
    const key = s.slice(a, i).toLowerCase(); let v = ''; let j = i; while (j < n && space(s[j]!)) j++;
    if (s[j] === '=') {
      j++; while (j < n && space(s[j]!)) j++; const q = s[j];
      if (q === '"' || q === '\'') { const e = s.indexOf(q, j + 1); if (e < 0) return null; v = s.slice(j + 1, e); i = e + 1; } else { const b = j; while (j < n && !space(s[j]!) && s[j] !== '>') j++; v = s.slice(b, j); i = j; }
    }
    if (!attrs.has(key) && attrs.size < 100) attrs.set(key, v);
  }
}

/* ---- styles ---- */
const STYLES = /^(-webkit-text-size-adjust|background(-(color|image|position|repeat|size|clip|origin))?|border(-[a-z-]+)?|box-(shadow|sizing)|caption-side|clear|color|direction|display|empty-cells|float|font(-[a-z]+)*|height|hyphens|letter-spacing|line-height|list-style(-(type|position))?|margin(-[a-z]+)?|(max|min)-(width|height)|opacity|overflow(-[a-z]+)?|padding(-[a-z]+)?|table-layout|text-[a-z-]+|vertical-align|visibility|white-space|width|word-(break|spacing|wrap)|flex(-[a-z]+)?|align-[a-z]+|justify-[a-z]+|gap|order|object-fit|unicode-bidi)$/;
const REACHES = /(?:image|image-set|src|attr|element|cross-fade|paint|expression|env|var)\s*\(|script\s*:|binding|behaviou?r|[<>@\\{}]/i;
/** Without comments, and with every escape written out, so that what's checked is what's kept. */
const bare = (css: string) => css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ' ').replace(/\\(?:([0-9a-f]{1,6})\s?|([\s\S]))/gi, (_, hex?: string, c?: string) => { if (!hex) return c === '\n' ? '' : c ?? ''; const n = parseInt(hex, 16); return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ''; }).replace(/<!--|-->|[\0<\\]/g, '').replace(/[\u0001-\u0008\u000b\u000e-\u001f\u007f]/g, '');
/** quotes and brackets that all close, so that one can't swallow what's written after it */
const even = (s: string) => { const n = (c: string) => s.split(c).length - 1; return n('"') % 2 === 0 && n('\'') % 2 === 0 && n('(') === n(')') && n('[') === n(']'); };
/** the next of these characters that isn't inside quotes or brackets; the end, when there's none */
function next(s: string, from: number, stops: string) { let q = '', deep = 0; for (let i = from; i < s.length; i++) { const c = s[i]!; if (q) { if (c === q || c === '\n') q = ''; continue; } if (c === '"' || c === '\'') q = c; else if (c === '(') deep++; else if (c === ')') deep = Math.max(0, deep - 1); else if ((deep === 0 || c === '}' || c === '{') && stops.includes(c)) return i; } return s.length; }
function declarations(css: string, p: Page): string {
  let out = '';
  for (let at = 0; at < css.length;) {
    const e = next(css, at, ';'), one = css.slice(at, e), c = one.indexOf(':'); at = e + 1; if (c < 0) continue;
    const name = one.slice(0, c).trim().toLowerCase(); let v = one.slice(c + 1).replace(/\s+/g, ' ').trim(); if (!v || v.length > 1_600_000 || !STYLES.test(name)) continue;
    // (an address is only ever let in as a background, and written out here from what it was read as. One without quotes has no bracket in it, so none is read past the next)
    const urls: string[] = [];
    v = v.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^()"']*))\s*\)/gi, (_, a?: string, b?: string, d?: string) => { const u = /^background(-image)?$/.test(name) ? p.picture(a ?? b ?? d ?? '') : null; return u ? `\u0001${urls.push(u) - 1}\u0001` : ''; }).trim();
    if (!v || /url\s*\(/i.test(v) || REACHES.test(v) || v.includes(';') || !even(v)) continue;
    out += `${name}:${v.replace(/\u0001(\d+)\u0001/g, (_, n: string) => urls[Number(n)] ? `url("${urls[Number(n)]!.replace(/["\\\n]/g, '')}")` : '').replace(/[\u0001-\u001f]/g, '')};`;
  }
  return out;
}
function sheet(css: string, p: Page, deep = 0): string {
  let out = '';
  for (let at = 0; at < css.length;) {
    const e = next(css, at, '{;}'), before = css.slice(at, e).trim(); if (css[e] !== '{') { at = e + 1; continue; }
    let i = e + 1, open = 1; while (i < css.length) { i = next(css, i, '{}'); if (css[i] === '{') open++; else if (css[i] === '}' && --open === 0) break; i++; }
    const inside = css.slice(e + 1, i); at = i + 1;
    if (/^@media\b[\w\s(),:.\-/=]*$/i.test(before)) { if (deep < 2) { const s = sheet(inside, p, deep + 1); if (s) out += `${before.replace(/\s+/g, ' ')}{${s}}`; } }
    else if (before && before.length < 2000 && even(before) && !/\/\*|\*\/|url\s*\(/i.test(before) && !REACHES.test(before.replace(/[<>]/g, ' ')) && /^[\w\s.#*,>+~:()\-[\]="'^$|%]+$/.test(before)) { const d = declarations(inside, p); if (d) out += `${before.replace(/\s+/g, ' ')}{${d}}`; }
  }
  return out;
}
