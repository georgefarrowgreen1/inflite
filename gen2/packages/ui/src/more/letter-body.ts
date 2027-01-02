// A letter's clean copy (services/mail/src/clean.ts), made ready for the app's own frame (ios/Native/Parts/LetterFrame.swift), where no script ever runs: what the website's frame does with a script as a letter opens (services/web/src/headers.ts) is done here
// first. Everything that could act is taken out again as well, whatever it was cleaned of before: what's in a letter is somebody else's.
import { own } from './mail-html.ts';

/** Nothing of these, nor anything in them. */
const OUT = 'script, iframe, frame, frameset, object, embed, applet, form, input, button, select, textarea, base, meta, link, svg, math, video, audio, source, track, canvas, template, noscript, portal, dialog, title';
/** As narrow as an iPhone is. Anything that says it's wider is made to fit. */
const WIDE = 330;
const faint = (c: string): boolean => { const n = (c.match(/[\d.]+/g) ?? []).map(Number); return n.length < 3 || .2126 * n[0]! + .7152 * n[1]! + .0722 * n[2]! < 150; };
/** What's under the link is where it goes, and only a web page's followed. */
const WEB = /^https?:\/\//i, INSIDE = /^data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,/i, PICTURE = /^(https:\/\/|data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,)/i;
const FAR = /(position|z-index|inset|animation|transition|transform|filter|cursor|content)\s*:[^;}]*/gi;

/** `pictures`: they've asked for its pictures. Until then there's nowhere outside named in it but where its links go. */
export function letterBody(html: string, pictures: boolean): { body: string; own: boolean } {
  const mine = own(html), d = new DOMParser().parseFromString(html, 'text/html'), box = d.createElement('div');
  for (const x of d.querySelectorAll(OUT)) x.remove();
  for (const s of d.querySelectorAll('style')) s.textContent = (s.textContent ?? '').replace(/@import[^;]*;?/gi, '').replace(FAR, '').replace(/url\(\s*(?!["']?data:image\/)[^)]*\)/gi, 'none').replace(mine ? /([{;\s])color\s*:\s*([^;}!]+)/gi : /(?!)/g, (_, a: string, v: string) => `${a}color:${faint(v) ? `var(--own,${v.trim()})` : v}`);
  for (const x of [...d.querySelectorAll('head style'), ...d.body.childNodes]) box.appendChild(x); let wide = false;
  for (const x of box.querySelectorAll<HTMLElement>('*')) {
    for (const { name } of [...x.attributes]) if (/^on|^(srcset|ping|download|target|formaction|action|autofocus|contenteditable|tabindex|accesskey|srcdoc|usemap|ismap)$/i.test(name)) x.removeAttribute(name);
    if (/url\(/i.test(x.getAttribute('style') ?? '')) x.setAttribute('style', x.getAttribute('style')!.replace(/url\([^)]*\)/gi, 'none')); if (x.style?.length) { for (const k of ['position', 'z-index', 'inset', 'animation', 'transition', 'transform', 'filter', 'cursor']) x.style.removeProperty(k); }
    for (const k of ['src', 'background', 'poster']) { const v = x.getAttribute(k); if (v !== null && (k === 'poster' || !(pictures ? PICTURE : INSIDE).test(v.trim()))) x.removeAttribute(k); }
    if (x.localName === 'a' || x.localName === 'area') { const to = x.getAttribute('href')?.trim() ?? ''; if (WEB.test(to)) x.setAttribute('href', to); else x.removeAttribute('href'); }
    // (a colour that was chosen for white paper can't be read on black, where there's no paper of the letter's own)
    if (mine) { const c = x.style?.color || x.getAttribute('color') || ''; if (c) { x.removeAttribute('color'); x.style.removeProperty('color'); if (!faint(c)) x.style.color = c; else x.setAttribute('style', `${x.getAttribute('style') ?? ''};color:var(--own,${c.replace(/[^\w#(),.%\s]/g, '')})`); } }
    const says = Math.max(Number(/^\s*(\d+)(?:px)?\s*$/.exec(x.getAttribute('width') ?? '')?.[1] ?? 0), ...['width', 'minWidth'].map((k) => { const v = x.style?.[k as 'width'] ?? ''; return v.endsWith('px') ? parseFloat(v) : 0; })); if (says > WIDE) { x.classList.add('ifl-w'); wide = true; }
  }
  for (const i of box.querySelectorAll<HTMLImageElement>('img:not([src])')) { const t = i.alt.trim(); if (!t) { i.remove(); continue; } const s = d.createElement('span'); s.className = 'ifl-p'; s.textContent = t; i.replaceWith(s); }
  // (what it answers is folded away, where there's anything before it)
  const q = box.querySelector('.gmail_quote, blockquote[type=cite]'); if (q) { const r = d.createRange(); r.setStart(box, 0); r.setEndBefore(q); if (r.toString().trim()) { const f = d.createElement('details'), s = d.createElement('summary'); s.textContent = 'Show what it answers'; s.className = 'ifl-q'; q.parentNode!.insertBefore(f, q); f.appendChild(s); f.appendChild(q); } }
  return { body: `<div id="m"${wide ? ' class="ifl-f"' : ''}>${box.innerHTML}</div>`, own: mine };
}
