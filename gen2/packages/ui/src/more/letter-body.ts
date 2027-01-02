// A letter's clean copy (services/mail/src/clean.ts), made ready for the app's own frame (ios/Native/Parts/LetterFrame.swift), where no script ever runs: what the website's frame does with a script as a letter opens (services/web/src/headers.ts) is done here
// first. Everything that could act is taken out again as well, whatever it was cleaned of before: what's in a letter is somebody else's.
import { dayAndNight, hasBehind, sheetAtNight } from '../letter-night.ts';
import { own } from './mail-html.ts';

/** Nothing of these, nor anything in them. */
const OUT = 'script, iframe, frame, frameset, object, embed, applet, form, input, button, select, textarea, base, meta, link, svg, math, video, audio, source, track, canvas, template, noscript, noembed, noframes, plaintext, portal, dialog, title';
/** As narrow as an iPhone is. Anything that says it's wider is made to fit. */
const WIDE = 330;
const faint = (c: string): boolean => { const n = (c.match(/[\d.]+/g) ?? []).map(Number); return n.length < 3 || .2126 * n[0]! + .7152 * n[1]! + .0722 * n[2]! < 150; };
/** What's under the link is where it goes, and only a web page's followed. */
const WEB = /^https?:\/\//i, INSIDE = /^data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,/i, PICTURE = /^(https:\/\/|data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,)/i;
/** A look that could take a part of it out of its place, move, or ask for something, or say that it's light or dark, which is the page's to say. */
const FAR = /^((?:supported-)?color-schemes?$|position|z-index|inset|animation|transition|transform|translate|scale|rotate|filter|backdrop-filter|cursor|content|behavior|offset|-moz-binding|-webkit-(?:animation|transition|transform|filter))/i, SHEET = /(^|[{};\s])(?:-webkit-)?(?:(?:supported-)?color-schemes?|position|z-index|inset[\w-]*|animation[\w-]*|transition[\w-]*|transform[\w-]*|translate|scale|rotate|(?:backdrop-)?filter|cursor|content|behavior|offset[\w-]*|-moz-binding)\s*:[^;}]*/gi;
/** A share of the window is a share of the frame, which is as tall as the letter: it'd grow for ever. It's a share of a phone. */
const still = (v: string): string => v.replace(/(\d*\.?\d+)[sld]?v(?:h|b|max|min)\b/gi, (_, n: string) => `${Math.round(Number(n) * 667) / 100}px`);
/** A style sheet, with what's hidden in it brought out before it's looked through: a backslash, a comment or a stray “<” in the middle of a word is how one's hidden. */
function sheetOf(text: string, mine: boolean, isPaper: (rule: string) => boolean): string {
  const open = text.replace(/<!--|-->/g, ' ').replace(/[\\<]/g, '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/@import[^;]*;?/gi, ' ').replace(SHEET, '$1').replace(/(?:url|image-set)\([^)]*\)?/gi, 'none');
  return still(mine ? open.replace(/([{};\s])color\s*:\s*([^;}!]+)/gi, (_, a: string, v: string) => `${a}color:${faint(v) ? `var(--own,${v.trim()})` : v}`) : sheetAtNight(open, isPaper));
}
/** What one's look is, one thing at a time. What's hidden in it by a backslash or a comment isn't read, and isn't kept; and a line that ends inside a quote would end the quote for a browser, and not for this. */
function looksOf(style: string): [name: string, value: string][] {
  const out: [string, string][] = []; let at = '', deep = 0, q = ''; for (const c of `${still(style.replace(/[\n\r\f]+/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' '))};`) { if (c === ';' && !deep && !q) { const n = at.indexOf(':'); if (n > 0) { const k = at.slice(0, n).trim().toLowerCase(), v = at.slice(n + 1).trim(); out.push([k, k === 'background' ? v.replace(ELSEWHERE, ' ').trim() : v]); } at = ''; continue; } if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(') deep++; else if (c === ')') deep = Math.max(0, deep - 1); at += c; }
  return out.filter(([k, v]) => v && !`${k}${v}`.includes('\\') && !FAR.test(k) && (!/url\(|image-set\(|expression\(/i.test(v) || /^url\(\s*["']?data:image\/(?!svg)[^)]*\)$/i.test(v)));
}
/** A picture from outside that's behind something. It isn't shown there, and what colour's under it still is. */
const ELSEWHERE = /url\(\s*(?:"https?:[^"()\\]*"|'https?:[^'()\\]*'|https?:[^"'()\\\s]*)\s*\)/gi;
/** This page's own rules don't let a look be written in a page, and a letter's read in one: it'd be told of each, and would know nothing of any. So they go by other names while it's read. */
const away = (html: string): string => html.replace(/<style\b/gi, '<xmp data-ifl-c').replace(/<\/style\b/gi, '</xmp').replace(/(\s|["'/])style(\s*=)/gi, '$1data-ifl-s$2'), back = (html: string): string => html.replaceAll('<xmp data-ifl-c=""', '<style').replaceAll('</xmp', '</style').replaceAll('data-ifl-s=', 'style='), LOOK = 'data-ifl-s';

/** What the whole letter's on, from the outside in: as good as all of its words are in each. Many a firm's letter is a card on a sheet of pale grey, which would be a block right across the page. */
function papersOf(body: Element): Set<Element> {
  const out = new Set<Element>(), all = (body.textContent ?? '').trim().length; for (let at: Element | undefined = body; at;) { const its: Element[] = [...at.children]; at = its.find((x) => all ? (x.textContent ?? '').trim().length >= all * .9 : its.length === 1); if (at) out.add(at); } return out;
}
/** `pictures`: they've asked for its pictures. Until then there's nowhere outside named in it but where its links go.
 *  `night`: one with a look of its own can stand on the app's own page, light or dark, as its colours are said for both (../letter-night.ts). One with a picture behind its words can't. */
export function letterBody(html: string, pictures: boolean): { body: string; own: boolean; night?: true } {
  const mine = own(html), d = new DOMParser().parseFromString(away(html), 'text/html'), box = d.createElement('div');
  for (const x of d.querySelectorAll(OUT)) x.remove();
  const written = [...d.querySelectorAll('[data-ifl-c]')].filter((x) => x.localName === 'xmp').map((x) => x.textContent ?? ''); for (const x of d.querySelectorAll('xmp, [data-ifl-c]')) x.remove();
  const papers = mine ? new Set<Element>() : papersOf(d.body), isPaper = (rule: string): boolean => { if (/^(?:html|body)(?:\s*,\s*(?:html|body))*$/i.test(rule)) return true; try { const its = papers.size && !rule.startsWith('@') ? [...d.body.querySelectorAll(rule)] : []; return its.length > 0 && its.every((x) => papers.has(x)); } catch { return false; } };
  const sheets = written.map((text) => { const to = d.createElement('xmp'); to.setAttribute('data-ifl-c', ''); to.textContent = sheetOf(text, mine, isPaper); return to; });
  for (const x of [...sheets, ...d.body.childNodes]) box.appendChild(x); let wide = false, behind = false;
  for (const x of box.querySelectorAll<HTMLElement>('*')) {
    for (const { name } of [...x.attributes]) if (/^on|^attribution|^(srcset|lowsrc|dynsrc|longdesc|ping|download|target|formaction|action|autofocus|contenteditable|tabindex|accesskey|srcdoc|usemap|ismap|popover|popovertarget|inert)$/i.test(name)) x.removeAttribute(name);
    for (const k of ['src', 'background', 'poster']) { const v = x.getAttribute(k); if (v !== null && (k === 'poster' || !(pictures ? PICTURE : INSIDE).test(v.trim()))) x.removeAttribute(k); }
    if (x.localName === 'a' || x.localName === 'area') { const to = x.getAttribute('href')?.trim() ?? ''; if (WEB.test(to)) x.setAttribute('href', to); else x.removeAttribute('href'); } else x.removeAttribute('href');
    const its = looksOf(x.getAttribute(LOOK) ?? ''), px = (k: string) => { const v = its.find(([n]) => n === k)?.[1] ?? ''; return /^[\d.]+px/i.test(v) ? parseFloat(v) : 0; };
    // (a colour that was chosen for white paper can't be read on black, where there's no paper of the letter's own: the frame says what it is there)
    if (mine) { const c = x.getAttribute('color'); if (c) { x.removeAttribute('color'); if (!its.some(([k]) => k === 'color')) its.push(['color', c]); } for (const l of its) if (l[0] === 'color') { const v = l[1].replace(/!.*$/, '').replace(/[^\w#(),.%\s-]/g, '').trim(); l[1] = faint(v) ? `var(--own,${v})` : v; } }
    else { if (x.hasAttribute('background')) behind = true; for (const [was, k] of [['color', 'color'], ['bgcolor', 'background-color']] as const) { const c = x.getAttribute(was)?.trim(); if (!c) continue; x.removeAttribute(was); if (!its.some(([n]) => n === k || n === 'background' && k !== 'color') && /^#?\w+$/.test(c)) its.unshift([k, /^[\da-f]{6}$/i.test(c) ? `#${c}` : c]); } for (const l of its) { if (hasBehind(l[1])) behind = true; l[1] = dayAndNight(l[0], l[1], papers.has(x)); } }
    if (its.length) x.setAttribute(LOOK, its.map(([k, v]) => `${k}:${v}`).join(';')); else x.removeAttribute(LOOK);
    if (Math.max(Number(/^\s*(\d+)(?:px)?\s*$/.exec(x.getAttribute('width') ?? '')?.[1] ?? 0), px('width'), px('min-width')) > WIDE) { x.classList.add('ifl-w'); wide = true; }
  }
  for (const i of box.querySelectorAll<HTMLImageElement>('img:not([src])')) { const t = i.alt.trim(); if (!t) { i.remove(); continue; } const s = d.createElement('span'); s.className = 'ifl-p'; s.textContent = t; i.replaceWith(s); }
  // (what it answers is folded away, where there's anything before it)
  const q = box.querySelector('.gmail_quote, blockquote[type=cite]'); if (q) { const r = d.createRange(); r.setStart(box, sheets.length); r.setEndBefore(q); if (r.toString().trim()) { const f = d.createElement('details'), s = d.createElement('summary'); s.textContent = 'Show what it answers'; s.className = 'ifl-q'; q.parentNode!.insertBefore(f, q); f.appendChild(s); f.appendChild(q); } }
  return { body: back(`<div id="m"${wide ? ' class="ifl-f"' : ''}>${box.innerHTML}</div>`), own: mine, ...(mine || behind ? {} : { night: true as const }) };
}
