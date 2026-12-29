// Keeps reading the page as it changes, for whatever the iPhone app has no page of its own made for (reader.ts), and whatever opens over any page: a sheet, a question
// or a menu, which it shows as one of its own. Only run.tsx uses it, and only for an app whose `can.native` is 3 or more.
import { drawElsewhere } from '@inflite/ui/map/seen.ts';
import { render, h } from 'preact';
import { Glyph, glyphNames } from '@inflite/ui';
import type { Does } from './made.ts';
import type { Paper } from './paper.ts';
import { read, type Eyes, type Read } from './reader.ts';

/** Where what's open over a page is said to be. */
export const SHEET = '/~over';
export interface Reads {
  /** What's on this page. Null: it can't all be read, so it's the web's own that shows. */ page: (paper: Omit<Paper, 'at'> | null, does: Does) => void;
  /** What's open over it. Null: nothing is. False: something that can't be read. */ over: (paper: Omit<Paper, 'at'> | null | false, does: Does) => void;
  /** Whether this page is one to be read. */ wanted: () => boolean; pic: (key: string, src: string) => void;
}
const OPEN = 'dialog[open]', MENU = '.i-pop[role="menu"]', FIELD = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"]), textarea';
let names: Map<string, string> | undefined;
/** Which glyph a drawing is: they're drawn once here, to know them by. */
function glyph(inner: string): string | undefined {
  if (!names) { names = new Map(); const box = document.createElement('div'); for (const n of glyphNames) { render(h(Glyph, { name: n }), box); names.set(box.firstElementChild?.innerHTML ?? '', n); } render(null, box); }
  return names.get(inner);
}
/** A picture's key: the same for the same picture, and short however long its address is. */
export function keyFor(src: string): string { let a = 5381, b = 52711; for (let i = 0; i < src.length; i++) { const c = src.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) ^ c; } return `read:${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; }

/** What's read, as a paper. Nothing in it that's undefined, and nothing said of it but what's there. */
export const paperOf = (r: Read, o: { menu?: boolean; focus?: string } = {}): Omit<Paper, 'at'> => ({ title: r.title, ...(r.says ? { says: r.says } : {}), look: 'plain', parts: r.parts, ...(r.acts.length ? { acts: r.acts } : {}), ...(r.waiting ? { waiting: true } : {}), ...(o.menu ? { menu: true } : {}), ...(o.focus ? { focus: o.focus } : {}) });

/** Begins. What it gives back reads it all again at once, for whatever's about to be pressed, or stops. */
export function reading(to: Reads): { now: () => void; soon: () => void; stop: () => void } {
  const eyes: Eyes = { glyph, pic: (img) => { const src = img.currentSrc || img.src; if (!src || !img.complete || !img.naturalWidth) return undefined; const key = keyFor(src); to.pic(key, src); return key; } };
  let due: ReturnType<typeof setTimeout> | undefined, was = 0, at = '', since = 0, typing: Element | null = null;
  /** What they'd have been typing in: it's the app's own keyboard that's wanted, so this page lets go of it. */
  const focusOf = (root: Element, r: Read): string | undefined => { const on = typing; if (!on || !root.contains(on)) return undefined; const all = [...root.querySelectorAll(FIELD)].filter((x) => x.getClientRects().length), n = all.indexOf(on), ids: string[] = []; const go = (ps: Read['parts']) => { for (const p of ps) { if (p.k === 'input' || p.k === 'people') ids.push(p.id); if ('parts' in p) go(p.parts); } }; go(r.parts); return ids.length === all.length ? ids[n] : undefined; };
  function look(): void {
    clearTimeout(due); due = undefined; was = performance.now(); const over = [...document.querySelectorAll<HTMLElement>(OPEN)].at(-1), menu = over ? null : [...document.querySelectorAll<HTMLElement>(MENU)].find((x) => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
    if (over) { if (!over.matches('.i-sheet')) to.over(false, {}); else { const r = read(over, eyes); if (r.lost.length) to.over(false, {}); else if (!r.waiting || r.parts.length) to.over(paperOf(r, { focus: focusOf(over, r) }), { ...r.does, close: () => { const c = over.querySelector<HTMLElement>(':scope > header .i-round'); if (c) c.click(); else over.dispatchEvent(new Event('cancel', { cancelable: true })); } }); } }
    else if (menu) { const r = read(menu, eyes); to.over({ ...paperOf(r, { menu: true }), title: menu.getAttribute('aria-label') ?? '' }, { ...r.does, close: () => { document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); } }); } else to.over(null, {});
    if (!to.wanted()) return drawElsewhere(false); const pane = document.querySelector<HTMLElement>('#pane'), root = pane?.getClientRects().length ? pane : document.querySelector<HTMLElement>('#main'), path = location.pathname; if (path !== at) { at = path; since = was; } if (!root) return;
    const r = read(root, eyes); /* (the app draws the maps on a page that's its own) */ drawElsewhere(!r.lost.length); if (r.lost.length) return to.page(null, {}); const none = !r.parts.length;
    // (a page that's on its way has a moment to come before it's said to be waiting, and one that has nothing on it at all isn't one to draw)
    if (none && !r.waiting && !r.title) { if (was - since > 1500) to.page(null, {}); else soon(300); return; } if (none && r.waiting && was - since < 350) { soon(120); return; }
    to.page(paperOf(r, over ? {} : { focus: focusOf(root, r) }), r.does);
  }
  function soon(ms = 0): void { if (due) return; due = setTimeout(look, Math.max(ms, 40, 110 - (performance.now() - was))); }
  const any = () => soon(), typed = (e: Event) => { if ((e.target as Element).matches?.(FIELD)) typing = e.target as Element; soon(); }, left = () => { typing = null; };
  const see = new MutationObserver((all) => { if (all.some((m) => !(m.target as Element).closest?.('.i-dock, .i-toast'))) soon(); }); see.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  const heard = [['input', any], ['change', any], ['transitionend', any], ['animationend', any], ['load', any], ['mapped', any], ['focusin', typed], ['resize', any]] as const; for (const [n, f] of heard) addEventListener(n, f, true); look();
  return { now: look, soon: () => soon(), stop: () => { drawElsewhere(false); clearTimeout(due); see.disconnect(); left(); for (const [n, f] of heard) removeEventListener(n, f, true); } };
}
