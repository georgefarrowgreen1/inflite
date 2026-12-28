// Taking a line or a whole day sideways with a finger. What each would do is for the app to say (app/src/motion.ts), and there's another way to all of it,
// for everyone without a finger on it. A mouse never does this, so words can still be chosen with one.
import { h, render } from 'preact'; import { Glyph, type GlyphName } from '../glyphs.tsx'; import { farEnough, speedOf, spring, wayOf } from './spring.ts';

/** What taking a line one way does, said behind it as it goes. `stays`: it's still there afterwards, so it comes back. */
export interface Slide { glyph: GlyphName; label: string; bad?: boolean; stays?: boolean; onDo: () => unknown }
/** What a finger's on: a line with something either side of it, or a page with another either side. */
/** `or`: what a finger has instead, going a way that this line has nothing for. `soon`: a page is on its way to one side, so what's there may be got ready. */
export type Slides = { row: HTMLElement; right?: Slide; left?: Slide; or?: Slides | null } | { page: HTMLElement; right?: () => void; left?: () => void; soon?: (side: 'right' | 'left') => void };
const EDGE = 24, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Whether something between a finger and what it would move goes sideways itself, or has another use for a finger. */
function taken(on: Element, by: Element): boolean {
  if (on.closest('input:not([type="checkbox"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], canvas, .i-map, .i-mail-swipe')) return true;
  for (let x: Element | null = on; x && x !== by; x = x.parentElement) { const how = getComputedStyle(x); if (how.touchAction === 'none' || x.scrollWidth > x.clientWidth + 1 && /auto|scroll/.test(how.overflowX)) return true; } return false;
}
export function slides(what: (on: Element) => Slides | null): void {
  let it: Slides | null = null, id = -1, x0 = 0, y0 = 0, along = false, been: { at: number; to: number }[] = [], under: HTMLElement | null = null, side = 0, slid = false;
  const over = () => { it = null; along = false; id = -1; };
  const put = (row: HTMLElement, by: number) => row.style.setProperty('--by', `${by}px`);
  /** What's behind a line: put last in it, where nothing that draws the line minds. */
  const show = (row: HTMLElement, by: number, s?: Slide) => {
    const to = Math.sign(by); if (to !== side) { under?.remove(); under = null; side = to; if (s) { under = document.createElement('span'); under.className = 'i-slide'; under.ariaHidden = 'true'; under.dataset.side = to > 0 ? 'right' : 'left'; if (s.bad) under.dataset.bad = ''; render([h(Glyph, { name: s.glyph }), s.label], under as never); row.append(under as never); } }
    under?.toggleAttribute('data-on', farEnough(by, row.offsetWidth));
  };
  const clear = (row: HTMLElement) => { delete row.dataset.sliding; row.style.removeProperty('--by'); under?.remove(); under = null; side = 0; };
  /** From where it is to where it's going, and then whatever that does. */
  const send = (row: HTMLElement, from: number, to: number, then?: () => unknown) => {
    // (one that's going stays out of sight until it's gone, or until it turns out that it can't)
    const kids = [...row.children].filter((k) => k !== under) as HTMLElement[], end = async () => { try { await Promise.race([then?.(), new Promise((r) => setTimeout(r, 1500))]); } finally { requestAnimationFrame(() => clear(row)); } }; if (still()) { void end(); return; } put(row, to);
    const all = kids.map((k) => k.animate({ translate: [`${from}px 0`, `${to}px 0`] }, to ? { duration: 150, easing: 'ease-out' } : { duration: 320, easing: spring() })); if (!to && under) under.animate({ opacity: [1, 0] }, { duration: 160, fill: 'forwards' });
    void Promise.allSettled(all.map((a) => a.finished)).then(end);
  };
  addEventListener('pointerdown', (e) => {
    slid = false; if (along || e.pointerType !== 'touch') return; if (!e.isPrimary) { over(); return; } const on = e.target as Element; it = null; if (e.clientX < EDGE || e.clientX > innerWidth - EDGE || document.querySelector('.i-slide') || (visualViewport?.scale ?? 1) > 1.01) return;
    const w = what(on); if (!w || !w.right && !w.left && !('or' in w && w.or) || taken(on, 'row' in w ? w.row : w.page)) return; it = w; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; along = false; been = [];
  }, { passive: true });
  addEventListener('pointermove', (e) => {
    if (!it || e.pointerId !== id) return; const x = e.clientX - x0; if (!along) { const way = wayOf(x, e.clientY - y0); if (way === 'down') { over(); return; } if (!way) return; if ('row' in it && it.or && !(x > 0 ? it.right : it.left)) it = it.or; along = slid = true; if ('page' in it) it.soon?.(x > 0 ? 'right' : 'left'); if ('row' in it) it.row.dataset.sliding = ''; /* (or all of it's painted again for every step a finger takes) */ else if (!still()) it.page.style.willChange = 'translate, opacity'; }
    been.push({ at: e.timeStamp, to: x }); if (been.length > 12) been.shift(); const its = x > 0 ? it.right : it.left;
    if ('row' in it) { const by = its ? x : x / 6; put(it.row, by); show(it.row, by, its as Slide | undefined); }
    // (a page is heavier than a line, and one with nothing that way hardly goes)
    else if (!still()) { it.page.style.translate = `${its ? x * .55 : x * .12}px 0`; it.page.style.opacity = its ? String(1 - Math.min(.4, Math.abs(x) / innerWidth * .6)) : ''; }
  }, { passive: true });
  const end = (e: PointerEvent, letGo: boolean) => {
    if (!it || e.pointerId !== id) return; const w = it, was = along, x = e.clientX - x0, speed = speedOf(been, e.timeStamp) * Math.sign(x); over(); if (!was) return;
    const wide = 'row' in w ? w.row.offsetWidth : innerWidth * .75, its = x > 0 ? w.right : w.left, does = letGo && its && speed >= -.3 && (farEnough(x, wide) || Math.abs(x) > 40 && speed > .6);
    if ('row' in w) { const s = its as Slide | undefined, from = s ? x : x / 6; if (does && s && !s.stays) send(w.row, from, Math.sign(x) * wide, s.onDo); else { if (does) void s!.onDo(); send(w.row, from, 0); } return; }
    const { page } = w, back = () => { page.style.translate = page.style.opacity = page.style.willChange = ''; }; if (still()) { if (does) (its as () => void)(); return; } const at = { translate: page.style.translate || '0px 0', opacity: page.style.opacity || '1' };
    if (!does) { back(); page.animate([at, { translate: '0px 0', opacity: '1' }], { duration: 320, easing: spring() }); return; }
    // (it goes on the way it was going, and the next comes in from the other side as it always does. That's drawn while this one goes, which the screen sees to by
    // itself once it has begun: two frames on)
    const a = page.animate([at, { translate: `${Math.sign(x) * innerWidth * .5}px 0`, opacity: '0' }], { duration: 110, easing: 'ease-out', fill: 'forwards' });
    requestAnimationFrame(() => requestAnimationFrame(() => { try { (its as () => void)(); } finally { back(); a.cancel(); } }));
  };
  addEventListener('pointerup', (e) => end(e, true)); addEventListener('pointercancel', (e) => end(e, false));
  // (a press that was the end of it doesn't open anything)
  addEventListener('click', (e) => { if (slid && e.detail) { slid = false; e.preventDefault(); e.stopPropagation(); } }, true);
}
