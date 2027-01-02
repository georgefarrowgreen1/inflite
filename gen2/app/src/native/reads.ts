// Keeps reading the page as it changes, for whatever the iPhone app has no page of its own made for (reader.ts), and whatever opens over any page: a sheet, a question
// or a menu, which it shows as one of its own. Only run.tsx uses it, and only for an app whose `can.native` is 3 or more.
import { drawElsewhere } from '@inflite/ui/map/seen.ts';
import { render, h } from 'preact';
import { Glyph, glyphNames } from '@inflite/ui';
import type { Does } from './made.ts';
import type { Paper } from './paper.ts';
import { ENGINE, STUDIO, WORLD } from './engine.ts';
import { innerPage, rootOf, taken } from './ride-studio.ts';
import { closeOver, coverOver } from './locks-over.tsx';
import { inked, read as readAll, type Eyes, type Read } from './reader.ts';
import { deep14, whole } from './here.ts';
import { added } from './letter-add.ts';
import './near-adds.ts'; import './money-hid.ts';
import { overDoes } from './near-over.ts';
import { seers } from './seers.ts';
import { signed, tidied } from './tidy.ts';
import { wholeOver } from './whole.ts';
import { wayHere } from './way-read.ts';
import { unread } from './unread.ts';
import { effect } from '@preact/signals';
import { load } from '../data.ts';
import { at as where, go } from '../router.ts';

/** Where what's open over a page is said to be. */
export const SHEET = '/~over';
export interface Reads {
  /** What's on this page. Null: it can't all be read, so it's the web's own that shows, in an app from before every page was its own. */ page: (paper: Omit<Paper, 'at'> | null, does: Does) => void;
  /** What's open over it. Null: nothing is. False: something that can't be read. */ over: (paper: Omit<Paper, 'at'> | null | false, does: Does) => void;
  /** Whether this page is one to be read. */ wanted: () => boolean; pic: (key: string, src: string) => void; /** a drawing: `make` is only called for one that hasn't been sent */ drawn?: (key: string, make: () => Promise<Blob>) => void;
}
const OPEN = 'dialog[open]', MENU = '.i-pop[role="menu"]', FIELD = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"]), textarea';
let names: Map<string, string> | undefined;
/** Which glyph a drawing is: they're drawn once here, to know them by. */
export function glyph(inner: string): string | undefined {
  if (!names) { names = new Map(); const box = document.createElement('div'); for (const n of glyphNames) { render(h(Glyph, { name: n }), box); names.set(box.firstElementChild?.innerHTML ?? '', n); } render(null, box); }
  return names.get(inner);
}
/** A picture's key: the same for the same picture, and short however long its address is. */
export function keyFor(src: string): string { let a = 5381, b = 52711; for (let i = 0; i < src.length; i++) { const c = src.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) ^ c; } return `read:${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; }

/** What's there, as the app sets it out. */
const read = (root: Element, eyes: Eyes): Read => { const big = whole(), r = tidied(readAll(root, { ...eyes, whole: big }), root.matches('dialog, [role="menu"]') && !root.matches(STUDIO)); return big ? { ...r, parts: signed(r.parts, location.pathname) } : r; };

/** What's read, as a paper. Nothing in it that's undefined, and nothing said of it but what's there. */
export const paperOf = (r: Read, o: { menu?: boolean; focus?: string } = {}): Omit<Paper, 'at'> => ({ title: r.title, ...(r.says ? { says: r.says } : {}), look: 'plain', parts: r.parts, ...(r.acts.length ? { acts: r.acts } : {}), ...(r.waiting ? { waiting: true } : {}), ...(o.menu ? { menu: true } : {}), ...(o.focus ? { focus: o.focus } : {}) });

/** Whether Astra's setting up a ride, or its garage, which is a page of its own. */
export const studioOpen = (): boolean => !!document.querySelector(`${STUDIO}[open]`);
/** Begins. What it gives back reads it all again at once, for whatever's about to be pressed, or stops. */
export function reading(to: Reads): { now: () => void; soon: () => void; stop: () => void } {
  /** A flat drawing, over what's behind it, as the picture it is just now. One that's drawn in 3D has none to give. */
  const draws = (c: HTMLCanvasElement): string | undefined => {
    const flat = c.getContext('2d'); if (!flat || !c.width || !c.height) return undefined; let under: Element | null = c, ground: string | undefined; while (under && !(ground = inked(getComputedStyle(under).backgroundColor))) under = under.parentElement;
    const by = Math.min(1, 720 / Math.max(c.width, c.height)), on = new OffscreenCanvas(Math.max(1, Math.round(c.width * by)), Math.max(1, Math.round(c.height * by))), x = on.getContext('2d')!; if (ground) { x.fillStyle = ground; x.fillRect(0, 0, on.width, on.height); } x.drawImage(c, 0, 0, on.width, on.height);
    const all = x.getImageData(0, 0, on.width, on.height).data, step = Math.max(4, Math.floor(all.length / 4 / 20000) * 4); let a = 5381; for (let i = 0; i < all.length; i += step) a = Math.imul(a, 33) ^ (all[i]! << 16 | all[i + 1]! << 8 | all[i + 2]!);
    const key = `read:drawn-${(a >>> 0).toString(36)}`; to.drawn?.(key, () => on.convertToBlob({ type: 'image/jpeg', quality: .85 })); return key;
  };
  /** How a film looks just now, once there's any of it. One from somewhere else can't be looked into. */
  const still = (v: HTMLVideoElement): string | undefined => { if (v.readyState < 2 || !v.videoWidth) return undefined; const key = `${keyFor(v.currentSrc || v.src)}-film`, by = Math.min(1, 720 / v.videoWidth), on = new OffscreenCanvas(Math.max(1, Math.round(v.videoWidth * by)), Math.max(1, Math.round(v.videoHeight * by))); try { on.getContext('2d')!.drawImage(v, 0, 0, on.width, on.height); on.getContext('2d')!.getImageData(0, 0, 1, 1); } catch { return undefined; } to.drawn?.(key, () => on.convertToBlob({ type: 'image/jpeg', quality: .85 })); return key; };
  const eyes: Eyes = { still, drew: (src) => { const key = keyFor(src); to.pic(key, src); return key; }, glyph, pic: (img) => { const src = img.currentSrc || img.src; if (!src || !img.complete || !img.naturalWidth) return undefined; const key = keyFor(src); to.pic(key, src); return key; }, draws, who: (space) => seers(space, (src) => { const key = keyFor(src); to.pic(key, src); return key; }) };
  let due: ReturnType<typeof setTimeout> | undefined, was = 0, at = '', since = 0, typing: Element | null = null, opened: Element | null = null, openedAt = 0;
  /** What they'd have been typing in: it's the app's own keyboard that's wanted, so this page lets go of it. */
  const focusOf = (root: Element, r: Read): string | undefined => { const on = typing; if (!on || !root.contains(on)) return undefined; const all = [...root.querySelectorAll(FIELD)].filter((x) => x.getClientRects().length), n = all.indexOf(on), ids: string[] = []; const go = (ps: Read['parts']) => { for (const p of ps) { if (p.k === 'input' || p.k === 'people') ids.push(p.id); if ('parts' in p) go(p.parts ?? []); } }; go(r.parts); return ids.length === all.length ? ids[n] : undefined; };
  /** Whether it's been open for a moment: one that's on its way for longer is shown to be. */
  const shown = (e: Element): boolean => { if (e !== opened) { opened = e; openedAt = performance.now(); } const long = performance.now() - openedAt > 350; if (!long) setTimeout(() => soon(), 400); return long; };
  // (something here that goes wrong as it's read would leave the app with nothing said of it, and nothing'd look again. It's what can't be shown then, until it can)
  function look(): void {
    clearTimeout(due); due = undefined; was = performance.now(); let over: HTMLElement | null | undefined; try { over = openIt(); } catch (e) { if (!whole()) throw e; to.over(false, {}); } try { under(!!over); } catch (e) { if (!whole()) throw e; to.page(null, {}); }
  }
  /** What's open over the page: said, and given back. */
  function openIt(): HTMLElement | null | undefined {
    const top = [...document.querySelectorAll<HTMLElement>(OPEN)].at(-1), over = top?.matches(STUDIO)/* (and five seconds beside a friend, and a wait to watch one, which the app's own page says: ride-page.tsx) */  || taken.peek() && top?.matches('.as-friend-countdown, .al-theatre') ? undefined : top, menu = over ? null : [...document.querySelectorAll<HTMLElement>(MENU)].find((x) => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
    const close = () => { closeOver(over!); }, under = over && coverOver(over);
    const own = over && !under && deep14() ? wholeOver(over) : null; if (under) to.over(under.paper, { ...under.does, close }); else if (own) to.over(own.paper, { ...own.does, close }); else if (over) { const all = whole(); /* (the world a ride's in is the engine's to draw, and nothing's put over it: an app that draws the rest has its own way to say what's there, ride-glass.tsx) */ if (!all && !over.matches(`.i-sheet, ${ENGINE}`) || over.matches(WORLD)) to.over(false, {}); else { const r = read(over, eyes); if (all) unread(location.pathname, r.lost, true); if (!all && r.lost.length) to.over(false, {}); else if (!r.waiting || r.parts.length || all && shown(over)) to.over(added(paperOf(r, { focus: focusOf(over, r) }), over), { ...r.does, ...overDoes(over), close }); } }
    else if (menu) { const r = read(menu, eyes); to.over({ ...paperOf(r, { menu: true }), title: menu.getAttribute('aria-label') ?? '' }, { ...r.does, close: () => { document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); } }); } else to.over(null, {}); return over;
  }
  function under(over: boolean): void {
    if (!to.wanted()) return drawElsewhere(false); const pane = document.querySelector<HTMLElement>('#pane'), setting = document.querySelector<HTMLElement>(`${STUDIO}[open]`), root = setting ? rootOf(setting) as HTMLElement : (pane?.getClientRects().length ? pane : document.querySelector<HTMLElement>('#main')), path = location.pathname; if (path !== at) { at = path; since = was; } if (!root) return;
    /* (one that's open to anybody is said as it is with nobody in) */ const its = wayHere(root); if (its) { drawElsewhere(false); if (its.paper.parts.length > 1 || !its.paper.waiting || was - since >= 350) to.page(its.paper, its.does); else soon(120); return; }
    const r = read(root, eyes); /* (the app draws the maps on a page that's its own) */ if (whole()) unread(path, r.lost); drawElsewhere(whole() || !r.lost.length); if (!whole() && r.lost.length) return to.page(null, {}); const none = !r.parts.length;
    // (a page that's on its way has a moment to come before it's said to be waiting, and one that has nothing on it at all isn't one to draw)
    if (none && !r.waiting && !r.title) { if (was - since > 1500) to.page(whole() ? { title: '', look: 'plain', waiting: true, parts: [] } : null, {}); else soon(300); return; } if (none && r.waiting && was - since < 350) { soon(120); return; }
    const p = paperOf(r, over ? {} : { focus: focusOf(root, r) }); to.page(setting && deep14() ? innerPage(p, path === '/astra/garage') : p, r.does);
  }
  function soon(ms = 0): void { if (due) return; due = setTimeout(look, Math.max(ms, 40, 110 - (performance.now() - was))); }
  const any = () => soon(), typed = (e: Event) => { if ((e.target as Element).matches?.(FIELD)) typing = e.target as Element; soon(); }, left = () => { typing = null; };
  const see = new MutationObserver((all) => { if (all.some((m) => !(m.target as Element).closest?.('.i-dock, .i-toast'))) soon(); }); see.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  const heard = [['input', any], ['change', any], ['transitionend', any], ['animationend', any], ['load', any], ['loadeddata', any], ['play', any], ['pause', any], ['ended', any], ['mapped', any], ['focusin', typed], ['resize', any]] as const; for (const [n, f] of heard) addEventListener(n, f, true); look();
  // (something couldn't be sent, and they're to say what's to be done: it's asked over whatever page they're at)
  const settles = effect(() => { const { path, list, pane } = where.value; if (!whole() || !('settle' in (pane ?? list).query)) return; void Promise.all([load(() => import('../settle.tsx')), load(() => import('./wires.tsx'))]).then(([{ default: Settle }, { sheet }]) => { go(path.split('?')[0]!, { replace: true }); sheet((shut) => h(Settle, { onClose: shut })); }, () => {}); });
  return { now: look, soon: () => soon(), stop: () => { settles(); drawElsewhere(false); clearTimeout(due); see.disconnect(); left(); for (const [n, f] of heard) removeEventListener(n, f, true); } };
}
