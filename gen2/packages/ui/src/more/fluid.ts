// What makes InFlite move as if it had some weight: a list closes up over what's left it and makes room for what's come, what was waited for comes up where
// the grey was, and whatever's been let go of goes on at the speed it had. It's for what's on the screen only, nobody waits for it, and there's none of it
// for someone who's asked for less motion. A screen does nothing for it: it's told by Preact when something's about to be drawn.
import { options } from 'preact'; import { spring, sprung } from './spring.ts';

/* ---- lists ---- */
/** Where everything in a list was, from the list's own top. */
interface Was { list: HTMLElement; tall: number; kids: Element[]; tops: number[] }
const LISTS = '.i-ls, .i-today-part > ul', MOST = 60, LONG = 380;
let typed = -1e9;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches, wants = () => !document.hidden && !still() && performance.now() - typed > 400;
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
/** Where everything in one is now, and then what takes it there. All of them are looked at before any of them moves: to look after that is to lay the page out again. */
function settle(all: Was[]): () => void {
  const some = all.flatMap((w) => { const m = w.list.isConnected && w.list.children.length <= MOST ? moved(w.kids, [...w.list.children]) : null; return m ? [{ ...w, m }] : []; });
  // (one that's still on its way from the last time is where it's going, as far as this can tell)
  for (const { list } of some) for (const a of list.getAnimations({ subtree: true })) if (a.id === 'i-glide') a.cancel(); const go = some.map(goes); return () => { for (const g of go) g(); };
}
function goes({ list, tall, tops, m }: Was & { m: NonNullable<ReturnType<typeof moved<Element>>> }): () => void {
  const r = list.getBoundingClientRect(), how = { duration: LONG, easing: spring(), id: 'i-glide' }, to = m.stayed.map(([x, i]) => [x, tops[i]! - (x.getBoundingClientRect().top - r.top)] as const); return () => {
  if (Math.abs(r.height - tall) > 1) list.animate({ height: [`${tall}px`, `${r.height}px`] }, how);
  for (const [x, by] of to) if (Math.abs(by) > 1) x.animate({ translate: [`0 ${by}px`, '0 0'] }, how);
  // (once there's room for it, so that its words aren't seen through the next one's)
  for (const x of m.came) x.animate({ opacity: [0, 1] }, { duration: 200, delay: 150, fill: 'backwards', easing: 'ease-out', id: 'i-glide' });
  };
}

/* ---- what was waited for ---- */
/** What's round the grey that's been on the screen for long enough to be seen (ui.css). */
const since = new WeakMap<Element, number>();
function grey(): HTMLElement[] {
  const now = performance.now(), all: HTMLElement[] = []; for (const g of document.querySelectorAll('.i-skel:first-child')) { const by = g.parentElement!, at = since.get(by); if (at === undefined) since.set(by, now); else if (now - at > 220 && by.parentElement) all.push(by); } return all;
}

/* ---- which one's chosen ---- */
/** The light behind whichever of a row is chosen goes along to the next one, whether it's the same row still or the next page's own. */
const ROWS = '.i-dock, .i-side, .i-parts, .i-seg', CHOSEN = ':scope > :is([aria-current], [aria-checked="true"])', keyOf = (row: Element) => row.className + (row.ariaLabel ?? '') + row.children.length;
type Lit = Map<string, { on: Element; at: DOMRect }>;
function lit(): Lit { const all: Lit = new Map(); for (const row of document.querySelectorAll(ROWS)) { const on = row.querySelector(CHOSEN), at = on?.getBoundingClientRect(); if (on && at?.width) all.set(keyOf(row), { on, at }); } return all; }
function glide(was: Lit, is: Lit): void {
  for (const [key, { on, at }] of is) {
    const from = was.get(key); if (!from || from.on === on || Math.abs(from.at.left - at.left) + Math.abs(from.at.top - at.top) < 2) continue;
    on.animate({ translate: [`${from.at.left - at.left}px ${from.at.top - at.top}px`, '0 0'], /* (one as large as the last only moves) */ ...(Math.abs(from.at.width - at.width) > 1 ? { width: [`${from.at.width}px`, `${at.width}px`] } : {}) }, { duration: LONG, easing: spring(), pseudoElement: '::before', id: 'i-glide' });
  }
}

/* ---- numbers ---- */
/** The figures a screen's about. The new one's there from the start, for whoever reads it: what goes is only a picture of the last. */
const FIGURES = '.i-worth-head > b, .i-worth-tag > b, .i-worth-glance > b, .i-drawn-fig dd, .i-season-figs dd, .i-season-would dd, .i-weather-now b, .i-drawn-to b';
/** What a figure comes to, as far as its size goes: 1,204.50 is more than 1,190. Null when there's none in it. */
export const sizeOf = (text: string): number | null => { const m = /[-−]?\d[\d,]*(?:\.\d+)?/.exec(text); return m ? Number(m[0].replace('−', '-').replaceAll(',', '')) : null; };
const figures = () => [...document.querySelectorAll<HTMLElement>(FIGURES)].map((e) => [e, e.textContent ?? ''] as const);
function roll(all: ReturnType<typeof figures>): void {
  for (const [e, was] of all) {
    const is = e.textContent ?? ''; if (is === was || !e.isConnected) continue; const a = sizeOf(was), b = sizeOf(is); if (a === null || b === null || a === b) continue; const by = b > a ? 1 : -1, how = { duration: LONG, easing: spring(), id: 'i-glide' };
    e.dataset.was = was; e.animate({ translate: [`0 ${.5 * by}em`, '0 0'] }, how); e.animate({ opacity: [0, 1] }, { duration: 200, id: 'i-glide' });
    e.animate({ translate: [`0 ${-.5 * by}em`, `0 ${-1.1 * by}em`], opacity: [1, 0] }, { ...how, duration: 200, pseudoElement: '::after' }).finished.catch(() => {}).then(() => { if (e.dataset.was === was) delete e.dataset.was; });
  }
}

/* ---- charts ---- */
const LINES = ':is(.i-chart-plot, .i-chart-traces) svg path, .i-chart-spark path, .i-worth-hills path', PART = /([MLHVZ])([^MLHVZ]*)/g;
const cornersOf = (d: string) => [...d.matchAll(PART)].map((m) => ({ by: m[1]!, at: (m[2]!.match(/-?[\d.]+/g) ?? []).map(Number) }));
/** One line on its way to being another, at `t` from 0 to 1, whether or not they've as many corners. Null for one that isn't only straight pieces. */
export function between(from: string, to: string): ((t: number) => string) | null {
  if (!from || !to || /[^MLHVZ\d\s,.e-]/.test(from + to)) return null; const a = cornersOf(from).filter((x) => x.at.length === 2), b = cornersOf(to), n = b.filter((x) => x.at.length === 2).length; if (a.length < 2 || n < 2 || n > 1500 || b.some((x) => x.by === 'H' || x.by === 'V')) return null;
  let k = 0; const all = b.map((x) => { if (x.at.length !== 2) return { ...x, was: x.at }; const f = k++ / (n - 1) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(f)), p = a[i]!.at, q = a[i + 1]!.at; return { ...x, was: [0, 1].map((j) => p[j]! + (q[j]! - p[j]!) * (f - i)) }; });
  return (t) => t >= 1 ? to : all.map((x) => x.by + x.at.map((v, j) => (x.was[j]! + (v - x.was[j]!) * t).toFixed(2)).join(' ')).join('');
}
const drawing = new WeakMap<Element, number>(), linesNow = () => [...document.querySelectorAll(LINES)].map((e) => [e, e.getAttribute('d') ?? ''] as const);
function reshape(all: ReturnType<typeof linesNow>): void {
  for (const [e, was] of all) {
    const to = e.getAttribute('d') ?? ''; if (to === was || !e.isConnected) continue; const way = between(was, to); if (!way) continue; const mine = (drawing.get(e) ?? 0) + 1, from = performance.now(); drawing.set(e, mine); e.setAttribute('d', way(0));
    // (drawn again meanwhile, it's for whoever drew it last)
    let last = way(0); const step = () => { if (drawing.get(e) !== mine || e.getAttribute('d') !== last) return; const t = (performance.now() - from) / LONG; last = t >= 1 ? to : way(sprung(t)); e.setAttribute('d', last); if (t < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
  }
}

/** Bars go to their new height from the ground up: by how tall they look, not by how tall they are. */
const barsNow = () => [...document.querySelectorAll<HTMLElement>('.i-chart-bars i')].map((e) => [e, parseFloat(e.style.getPropertyValue('--v'))] as const);
function stretch(all: ReturnType<typeof barsNow>): void {
  for (const [e, was] of all) { const is = parseFloat(e.style.getPropertyValue('--v')); if (e.isConnected && was !== is && was >= 0 && is >= 0) e.animate({ scale: [`1 ${Math.max(.5, was) / Math.max(.5, is)}`, '1 1'] }, { duration: LONG, easing: spring(), id: 'i-glide' }); }
}

/* ---- the places, at the foot of a phone ---- */
const midOf = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2] as const;
/** Small or not, all at once; and what's seen of it goes there from where it was, without the page being laid out again on the way. */
function sized(el: HTMLElement, small: boolean): void {
  if (el.hasAttribute('data-small') === small) return; const links = [...el.children] as HTMLElement[], look = () => ({ all: el.getBoundingClientRect(), wide: links.at(-1)!.offsetLeft - links[0]!.offsetLeft, on: links.map((a) => [a.getBoundingClientRect(), midOf(a.firstElementChild!.getBoundingClientRect())] as const) });
  const a = look(); el.toggleAttribute('data-small', small); if (still() || !a.all.width) return; for (const x of el.getAnimations({ subtree: true })) if (x.id === 'i-dock') x.cancel(); const b = look(), how = { duration: 300, easing: spring(), id: 'i-dock' };
  // (turned back on its way, it goes from as wide as it looks)
  const seen = a.all.width * (midOf(a.on.at(-1)![0])[0] - midOf(a.on[0]![0])[0]) / a.wide, part = a.all.width === b.all.width ? 1 : (seen - b.all.width) / (a.all.width - b.all.width), high = b.all.height + (a.all.height - b.all.height) * part;
  el.animate({ scale: [`${seen / b.all.width} ${high / b.all.height}`, '1 1'] }, { ...how, pseudoElement: '::before' });
  links.forEach((link, i) => {
    const [was, [x0, y0]] = a.on[i]!, [is, [x1, y1]] = b.on[i]!, [p0, q0] = midOf(was), [p1, q1] = midOf(is); link.animate({ translate: [`${x0 - x1}px ${y0 - y1}px`, '0 0'] }, how);
    if (link.ariaCurrent) link.animate({ translate: [`${p0 - p1 - x0 + x1}px ${q0 - q1 - y0 + y1}px`, '0 0'], scale: [`${was.width / is.width} ${was.height / is.height}`, '1 1'] }, { ...how, pseudoElement: '::before' });
  });
}
/** They make themselves small while someone's reading down a page, and come back as soon as they go up it, or anywhere else. Not where something stands on them. */
function dock(): void {
  let was = 0, turned = 0; const full = () => { const el = document.querySelector<HTMLElement>('.i-dock'); if (el) sized(el, false); };
  addEventListener('scroll', () => {
    const el = document.querySelector<HTMLElement>('.i-dock'); if (!el) return; const y = Math.min(Math.max(0, scrollY), document.documentElement.scrollHeight - innerHeight), by = y - was; was = y; if (!by) return; if (Math.sign(by) !== Math.sign(turned)) turned = 0; turned += by;
    if (y < 40 || turned < -12) { full(); return; } if (turned > 40 && !still() && !el.matches(':focus-within') && !document.querySelector('#main :is(.i-ask-box, .i-say-dock, .i-library-tools, .i-library-bar)')) sized(el, true);
  }, { passive: true });
  addEventListener('focusin', (e) => { if ((e.target as Element).closest?.('.i-dock')) full(); }); addEventListener('popstate', full);
}

/** From here on. (A file that's only wanted for what it does is left out of the build, so it's asked) */
export function flows(): void {
  if (!('animate' in Element.prototype)) return; dock();
  document.addEventListener('input', (e) => { if (!(e.target as Element).matches('[type="checkbox"], [type="radio"], [type="range"]')) typed = performance.now(); }, true);
  const now = () => ({ at: performance.now(), lists: had(), greys: grey().map((g) => [g, g.parentElement!] as const), light: lit(), says: figures(), lines: linesNow(), bars: barsNow() });
  let was: ReturnType<typeof now> | null = null;
  // (however much is drawn before the next frame, it's looked at once before and once after. Nobody's seen any of what was between)
  const after = () => {
    const w = was!; was = null; if (document.hidden || performance.now() - w.at > 2000) return; const lists = settle(w.lists), light = lit(); lists(); glide(w.light, light); roll(w.says); reshape(w.lines); stretch(w.bars);
    for (const [g, by] of w.greys) if (!g.isConnected && by.isConnected) by.animate({ opacity: [.35, 1] }, { duration: 240, easing: 'ease-out' });
    // (what's just gone grey is looked at from now)
    grey();
  };
  options.debounceRendering = (draw) => queueMicrotask(() => { if (!was && wants()) { was = now(); requestAnimationFrame(after); } draw(); });
}
