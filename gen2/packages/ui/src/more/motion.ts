// How one screen gives way to the next. Which way it goes is for the app to say (app/src/motion.ts): this is only how it looks, with motion.css. What's there
// already is the next screen, live from its first moment, but for `shrink`, where the browser keeps a picture of what's gone for as long as it takes.
import { options } from 'preact'; import { goes } from '../goes.ts'; import { speedOf, spring } from './spring.ts'; import { flows } from './fluid.ts';

/** A turn of the list or of what's open: `place` for another place, `on` and `back` for a little to one side, `item` for another item where one was, `over` for one that comes up over its list. */
export type Turn = 'place' | 'on' | 'back' | 'item' | 'over';
const root = () => document.documentElement, token = (name: string) => getComputedStyle(root()).getPropertyValue(name).trim();
/** None at all for someone who's asked for less motion: the tokens are nothing then. */
const long = () => parseFloat(token('--move')) * 1000 || 0;
/** Whether what's open covers its list, comes up over part of it, or is beside it. */
export const room = () => matchMedia('(max-width: 699.98px)').matches ? 'phone' : matchMedia('(min-width: 1080px)').matches ? 'wide' : 'middle';
let ending: ReturnType<typeof setTimeout> | undefined;
export function turn(way: Turn): void {
  const { dataset } = root(), again = dataset.turn; stop(); if (!long()) return; /* (only one that's still going has to be seen to stop before it can start) */ if (again) void root().offsetWidth; dataset.turn = way; ending = setTimeout(stop, 400);
}
let growing: Animation[] = [];
const stop = () => { clearTimeout(ending); delete root().dataset.turn; for (const a of growing) a.cancel(); growing = []; };

/** Where the line something was opened from is on the screen: all of its row or its card. Null when it can't be seen. */
export function lineOf(from: Element | null | undefined): DOMRect | null {
  const r = (from?.matches('.i-open') && from.closest('.i-li, .i-card') || from)?.getBoundingClientRect(); return r && r.width > 0 && r.bottom > 20 && r.top < innerHeight - 20 ? r : null;
}
/** All of a page but what's outside one line of it. */
const only = (line: DOMRect, page: DOMRect) => `inset(${[line.top - page.top, page.right - line.right, page.bottom - line.bottom, line.left - page.left].map((x) => `${Math.max(0, x)}px`).join(' ')} round ${token('--r-tile')})`;
const ALL = 'inset(0px 0px 0px 0px round 0px)';
/** What's just been opened over its list grows out of the line it was opened from, which is the same colour, and what's in it comes as it does. */
export function grow(page: HTMLElement, line: DOMRect): void {
  stop(); const duration = long(); if (!duration) return; const easing = token('--ease');
  growing = [page.animate({ clipPath: [only(line, page.getBoundingClientRect()), ALL] }, { duration, easing }), ...[...page.children].map((x) => x.animate({ opacity: [0, 1] }, { duration }))];
}

/** Whether something's still to be drawn, and what draws it now; and the page that's on its way out. */
let held: (() => void) | null = null, going: ViewTransition | undefined;
/** Draws what was being held, if anything was: something else is about to happen. */
export const settle = (): void => { held?.(); going?.skipTransition(); stop(); };
/** What was open goes back into its line. `set` says what's there now, and nothing's drawn from it until the browser has its picture of what was, a frame or
 *  two later. Then it's drawn at once, whatever of it has come; `drawn` hears, and `line` finds where it goes. Whether the browser can. */
export function shrink(page: HTMLElement, set: () => void, drawn: () => void, line: () => DOMRect | null): boolean {
  const duration = long(), before = options.debounceRendering; if (!duration || !document.startViewTransition || !page.checkVisibility()) return false; stop();
  const size = page.getBoundingClientRect(); let render: (() => void) | undefined, to: DOMRect | null = null; page.dataset.leaving = '';
  options.debounceRendering = (go) => { if (held) render = go; else queueMicrotask(go); };
  const draw = held = () => { if (held !== draw) return; held = null; clearTimeout(late); options.debounceRendering = before; render?.(); delete page.dataset.leaving; drawn(); to = line(); };
  // (a browser that's busy, or that isn't drawing this page, mustn't keep anyone waiting)
  const late = setTimeout(() => { draw(); t.skipTransition(); }, 250); set(); const t = going = document.startViewTransition(draw), over = () => {};
  t.ready.then(() => {
    // (what's in it goes first. Then what's left is a line with nothing on it, which makes way for the one that's there)
    const of = (part: string, frames: PropertyIndexedKeyframes, how: KeyframeAnimationOptions = {}) => root().animate(frames, { duration, fill: 'both', pseudoElement: `::view-transition-${part}(i-page)`, ...how }), half = duration / 2, mine = [of('old', { opacity: [1, 0] }, { duration: half }), of('group', { opacity: [1, 0] }, { duration: half, delay: to ? half : 0 })];
    if (to) mine.push(of('group', { clipPath: [ALL, only(to, size)] }, { easing: token('--ease') })); const done = () => { for (const a of mine) a.cancel(); }; t.finished.then(done, done);
  }).catch(over); return true;
}

/* ---- a sheet, going back down ---- */
/** What was in it, for as long as it takes: only a picture, which nothing can press, read or put the cursor in. */
let last: HTMLElement | undefined, /** how fast one was going when it was let go of */ thrown = 0;
/** A copy of what's in it: whatever gives the cursor back asks if what was pressed is still here, and it mustn't be. Only its pictures are the ones that were there, which
 *  a copy would have to fetch or draw again. */
function picture(sheet: HTMLElement): Node[] {
  const copy = sheet.cloneNode(true) as HTMLElement, was = sheet.querySelectorAll('select'), drawn = sheet.querySelectorAll('img, canvas');
  /* (what's said is said on the page now) */ copy.querySelector('.i-live')?.remove(); copy.querySelectorAll('select').forEach((x, i) => { x.selectedIndex = was[i]!.selectedIndex; }); copy.querySelectorAll('img, canvas').forEach((x, i) => x.replaceWith(drawn[i]!)); return [...copy.childNodes];
}
goes.down = (sheet) => {
  last?.remove(); const duration = long(), speed = thrown, { top, left, width, height } = sheet.getBoundingClientRect(), at = [...sheet.children].map((x) => x.scrollTop);
  // (another one behind it, or opened by it, is over everything. And what's playing, or a page of its own, would start again)
  return () => {
    if (!duration || document.hidden || !height || document.querySelector('dialog[open]') || sheet.querySelector('iframe, video, audio')) return; const all = last = document.createElement('div'), it = document.createElement('div'); all.className = 'i-gone'; all.inert = true; all.ariaHidden = 'true'; it.className = 'i-sheet';
    Object.assign(it.style, { top: `${top}px`, left: `${left}px`, width: `${width}px`, height: `${height}px` }); for (const x of picture(sheet)) it.appendChild(x); all.appendChild(it); document.body.appendChild(all); [...it.children].forEach((x, i) => { x.scrollTop = at[i]!; });
    // (the words go first, as they do from a page that's going back into its line)
    const done = () => all.remove(), r = `round ${token('--r-sheet')} ${token('--r-sheet')} 0 0`, how = { duration, fill: 'forwards' } as const; for (const x of it.children) x.animate({ opacity: [1, 0] }, { ...how, duration: duration / 2 }); all.animate({ opacity: [1, 0] }, { ...how, pseudoElement: '::before' });
    // (one that was thrown goes on down, and all that's in it with it, no slower than it was going)
    if (speed) { it.animate({ translate: ['0 0', `0 ${height}px`] }, { ...how, duration: Math.min(260, Math.max(110, height / speed)), easing: 'cubic-bezier(.2, .5, .5, 1)' }).finished.then(done, done); return; }
    it.animate({ clipPath: [`inset(0px 0px 0px 0px ${r})`, `inset(100% 0px 0px 0px ${r})`] }, { ...how, easing: 'ease-in' }).finished.then(done, done);
  };
};

/* ---- a sheet, pulled down with a thumb ---- */
const pulls = new WeakSet<HTMLElement>();
/** Whether something under the finger has a use for it: what scrolls and isn't at its top, what's typed in, a map, or whatever is dragged itself. */
function taken(on: Element, sheet: HTMLElement): boolean {
  if (on.closest('input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable]:not([contenteditable="false"])')) return true;
  for (let x: Element | null = on; x && x !== sheet; x = x.parentElement) { if (x.scrollTop > 0) return true; const how = getComputedStyle(x); if (how.touchAction === 'none' || how.flexDirection === 'column-reverse' && x.scrollHeight > x.clientHeight) return true; }
  return false;
}
/** From its top, or from anywhere in it while there's nothing above to scroll back to. Far enough or quick enough and it's shut, just as Close shuts it; if not, or if it won't be, it goes back up. */
goes.up = (sheet, typed) => {
  if (pulls.has(sheet)) return; pulls.add(sheet); let from: { x: number; y: number } | null = null, by = 0, been: { at: number; to: number }[] = [];
  const back = () => { sheet.style.transition = `translate ${long() ? 360 : 0}ms ${spring()}`; sheet.style.translate = sheet.style.willChange = ''; }, put = () => { sheet.style.willChange = 'translate'; sheet.style.transition = 'none'; sheet.style.translate = `0 ${by}px`; };
  /** Where it is on its way back up: a finger may catch it there. */
  const at = () => { const y = parseFloat(getComputedStyle(sheet).translate.split(' ')[1] ?? ''); return y > 2 ? y : 0; };
  sheet.addEventListener('touchstart', (e) => {
    const t = e.touches[0]!, on = e.target as Element; if (by && from) back(); by = 0; from = null; been = []; if (e.touches.length > 1 || on.closest('dialog') !== sheet || /* (looked at closer, a finger moves the page about) */ (visualViewport?.scale ?? 1) > 1.01) return;
    const caught = at(); if (caught) { by = caught; from = { x: t.clientX, y: t.clientY - caught }; put(); return; }
    // (words that would go with it: only its top will do then, so that nobody loses them by scrolling back up)
    if (!on.closest('.i-sheet > header') && (typed(sheet) || taken(on, sheet))) return; from = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  // (settled by the first move: once a browser has begun to scroll it can't be asked not to)
  sheet.addEventListener('touchmove', (e) => {
    if (!from) return; const t = e.touches[0]!, x = t.clientX - from.x, y = t.clientY - from.y; if (!by && !x && !y) return; if (!by && y <= Math.abs(x)) { from = null; return; }
    if (e.cancelable) e.preventDefault(); by = Math.max(1, y); been.push({ at: e.timeStamp, to: y }); if (been.length > 12) been.shift(); put();
  }, { passive: false });
  const end = (e: TouchEvent) => {
    if (!from || !by) return; const speed = speedOf(been, e.timeStamp), far = e.type === 'touchend' && speed > -.2 && (by > Math.min(120, sheet.offsetHeight / 3) || by > 30 && speed > .5); from = null; by = 0; if (!far) { back(); return; }
    // (it goes on down from where it was let go)
    thrown = Math.max(.9, speed); sheet.dispatchEvent(new Event('cancel', { cancelable: true })); setTimeout(() => { thrown = 0; back(); }, 80);
  };
  sheet.addEventListener('touchend', end); sheet.addEventListener('touchcancel', end);
};

/* ---- what's drawn, as it's seen ---- */
if (globalThis.document) flows();
if (globalThis.document && 'IntersectionObserver' in globalThis) {
  const waiting = new Map<Element, Animation[]>(), seen = new IntersectionObserver((all) => { for (const { target, isIntersecting } of all) if (isIntersecting) { seen.unobserve(target); waiting.get(target)?.forEach((a) => a.play()); waiting.delete(target); } }, { rootMargin: '0px 0px -60px' });
  const hold = (it: Element) => {
    const by = it.parentElement; if (!by || by.getBoundingClientRect().top < innerHeight - 60) return;
    const mine = it.getAnimations().filter((a) => (a as CSSAnimation).animationName === 'i-draws'); for (const a of mine) { a.pause(); a.currentTime = 0; } waiting.set(by, [...waiting.get(by) ?? [], ...mine]); seen.observe(by);
  };
  // (it's begun by the styles, so without this it's drawn whether or not anyone's there yet. Some may have begun before this was here)
  document.addEventListener('animationstart', (e) => { if (e.animationName === 'i-draws') hold(e.target as Element); }, true); for (const a of document.getAnimations()) if ((a as CSSAnimation).animationName === 'i-draws') hold((a.effect as KeyframeEffect).target!);
  // (an iPhone shows nothing as pressed until something listens for a touch)
  document.addEventListener('touchstart', () => {}, { passive: true });
}
