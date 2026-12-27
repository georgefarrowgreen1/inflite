// What makes InFlite move as if it had some weight: a list closes up over what's left it and makes room for what's come, what was waited for comes up where
// the grey was, and whatever's been let go of goes on at the speed it had. It's for what's on the screen only, nobody waits for it, and there's none of it
// for someone who's asked for less motion. A screen does nothing for it: it's told by Preact when something's about to be drawn.
import { options } from 'preact'; import { spring } from './spring.ts';

/* ---- lists ---- */
/** Where everything in a list was, from the list's own top. */
interface Was { list: HTMLElement; tall: number; kids: Element[]; tops: number[] }
const LISTS = '.i-ls, .i-today-part > ul', MOST = 60, LONG = 380;
let typed = -1e9;
const wants = () => !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches && performance.now() - typed > 400;
function had(): Was[] {
  const all: Was[] = []; for (const list of document.querySelectorAll<HTMLElement>(LISTS)) {
    // (one that's put in order by hand moves by itself)
    if (!list.children.length || list.children.length > MOST || list.closest('.i-ride-order')) continue; const r = list.getBoundingClientRect(); if (!r.height || r.bottom < 0 || r.top > innerHeight) continue;
    const kids = [...list.children]; all.push({ list, tall: r.height, kids, tops: kids.map((k) => k.getBoundingClientRect().top - r.top) });
  } return all;
}
/** Which of what's in a list now was there before and where, and what's new. Null when nothing's to move: it's as it was, or it's another list altogether. */
export function moved<T>(was: readonly T[], is: readonly T[]): { stayed: [T, number][]; came: T[] } | null {
  if (was.length === is.length && was.every((x, i) => x === is[i])) return null; const stayed: [T, number][] = [], came: T[] = []; for (const x of is) { const i = was.indexOf(x); if (i < 0) came.push(x); else stayed.push([x, i]); }
  return stayed.length ? { stayed, came } : null;
}
function settle({ list, tall, kids, tops }: Was): void {
  if (!list.isConnected || list.children.length > MOST) return; const m = moved(kids, [...list.children]); if (!m) return;
  // (one that's still on its way from the last time is where it's going, as far as this can tell)
  for (const a of list.getAnimations({ subtree: true })) if (a.id === 'i-glide') a.cancel(); const r = list.getBoundingClientRect(), how = { duration: LONG, easing: spring(), id: 'i-glide' };
  if (Math.abs(r.height - tall) > 1) list.animate({ height: [`${tall}px`, `${r.height}px`] }, how);
  const to = m.stayed.map(([x, i]) => [x, tops[i]! - (x.getBoundingClientRect().top - r.top)] as const); for (const [x, by] of to) if (Math.abs(by) > 1) x.animate({ translate: [`0 ${by}px`, '0 0'] }, how);
  // (once there's room for it, so that its words aren't seen through the next one's)
  for (const x of m.came) x.animate({ opacity: [0, 1] }, { duration: 200, delay: 150, fill: 'backwards', easing: 'ease-out', id: 'i-glide' });
}

/* ---- what was waited for ---- */
/** What's round the grey that's been on the screen for long enough to be seen (ui.css). */
const since = new WeakMap<Element, number>();
function grey(): HTMLElement[] {
  const now = performance.now(), all: HTMLElement[] = []; for (const g of document.querySelectorAll('.i-skel:first-child')) { const by = g.parentElement!, at = since.get(by); if (at === undefined) since.set(by, now); else if (now - at > 220 && by.parentElement) all.push(by); } return all;
}

/** From here on. (A file that's only wanted for what it does is left out of the build, so it's asked) */
export function flows(): void {
  if (!('animate' in Element.prototype)) return;
  document.addEventListener('input', () => { typed = performance.now(); }, true);
  options.debounceRendering = (draw) => queueMicrotask(() => {
    if (!wants()) return draw(); const lists = had(), greys = grey().map((g) => [g, g.parentElement!] as const); draw(); for (const l of lists) settle(l);
    for (const [g, by] of greys) if (!g.isConnected && by.isConnected) by.animate({ opacity: [.35, 1] }, { duration: 240, easing: 'ease-out' });
    // (what's just gone grey is looked at from now)
    grey();
  });
}
