// Which way one screen gives way to the next, once the first is up. On a phone what's opened grows out of the line it was opened from, and goes back into it;
// another place is a much quieter thing, and another day or a wider look at them goes a little to one side. Beside its list on a wide screen nothing moves:
// what's open is only what's in its column now. How each looks is @inflite/ui's (more/motion.ts).
import { grow, lineOf, room, settle, shrink, turn, type Turn } from '@inflite/ui/more/motion.ts';
import { load } from './load.ts';
import { dayAt } from './parts/words.ts';
import { at, look, way, type ScreenName, type Where } from './router.ts';

export type Move = Turn | 'grow' | 'shrink';
const VIEWS = ['day', 'week', 'month'];
/** `by`: forward in this visit's history, back, or 0 where one address took another's place. */
export function moveOf(was: Where, next: Where, by: number, room: 'phone' | 'middle' | 'wide', today: string): Move | null {
  // (joining, and what's used while riding)
  if (was.whole || next.whole || was.bare || next.bare) return null; const phone = room === 'phone', bare = (x: string) => x.split('?')[0]!;
  if (was.under === next.under) {
    if (!was.pane && !next.pane || room === 'wide' && !next.wide) return null;
    if (was.pane && next.pane) return phone && by && bare(was.path) !== bare(next.path) ? 'item' : null;
    return !phone ? next.pane ? 'over' : null : was.pane ? 'shrink' : by > 0 ? 'grow' : 'over';
  }
  // (an address that took another's place is the same place still; and the same list, narrowed or gone through, is where they are already)
  if (!by || bare(was.under) === bare(next.under) && !next.pane) return null; if (phone && next.pane) return 'item';
  const [a, b] = [was, next].map(({ list }) => ({ view: VIEWS.indexOf(list.screen), day: list.params.date ?? list.query.day ?? today })) as [{ view: number; day: string }, { view: number; day: string }];
  if (a.view < 0 || b.view < 0) return 'place'; const wider = b.view - a.view || b.day.localeCompare(a.day); return wider ? wider > 0 ? 'on' : 'back' : null;
}

/* ---- in the browser ---- */
const nth = () => (history.state as { n?: number } | null)?.n ?? 0, FIELD = 'input:not([type=range], [type=checkbox], [type=radio]), textarea, select, [contenteditable]';
/** What was last pressed, and when; and how far along they are. */
let pressed: Element | null = null, when = -1e9, n = 0;
/** Safari, which goes back and on with a swipe that shows the page moving, and doesn't always say so. */
const SWIPES = 'GestureEvent' in globalThis;
/** The line an address was opened from: what was pressed, or whatever leads there and can be seen. */
function lineTo(path: string, by?: Element | null) {
  const on = by?.closest('#main') && by.closest('a, button'), all = [...(on ? [on] : []), ...document.querySelectorAll(`#main a[href="${CSS.escape(path)}"]`)]; for (const a of all) { const r = lineOf(a); if (r) return r; } return null;
}
/** Another part of the same place, that has a row of them, is to the side it's on in that. */
function sideOf(is: Move | null, was: string, next: string): Move | null {
  if (is !== 'place') return is; const all = [...document.querySelectorAll('.i-parts a')].map((a) => a.getAttribute('href')!.split('?')[0]), [a, b] = [was, next].map((x) => all.indexOf(x.split('?')[0])) as [number, number]; return a < 0 || b < 0 ? is : b > a ? 'on' : 'back';
}
function move(was: Where, next: Where, set: () => void, after: (first?: boolean) => void, popped?: PopStateEvent): boolean {
  settle(); const by = nth() - n, mine = performance.now() - when < 700;
  // (nothing moves under a sheet, or round something that's being typed in. And what the browser has already moved isn't moved twice)
  if (popped && (popped.hasUAVisualTransition || SWIPES && !mine) || document.hidden || document.querySelector('dialog[open]') || document.activeElement?.matches(FIELD)) return false;
  const is = sideOf(moveOf(was, next, by, room(), dayAt(Intl.DateTimeFormat().resolvedOptions().timeZone, Date.now())), was.under, next.under), page = () => document.getElementById('pane'); if (!is) return false;
  if (is === 'shrink') { const p = page(); return !!p && shrink(p, set, () => { after(true); requestAnimationFrame(() => requestAnimationFrame(() => after())); }, () => lineTo(was.path)); }
  const from = is === 'grow' ? lineTo(next.path, mine ? pressed : null) : null;
  // (once it's drawn, which is as soon as this is done. It's put where it goes before it's seen)
  queueMicrotask(() => queueMicrotask(() => { if (at.peek() !== next) return; after(true); const p = page(); if (from && p) grow(p, from); else turn(is === 'grow' ? 'over' : is); })); return false;
}
if (globalThis.document && 'startViewTransition' in document) {
  addEventListener('click', (e) => { pressed = e.target as Element; when = performance.now(); }, true); addEventListener('keydown', () => { pressed = null; when = performance.now(); }, true);
  at.subscribe(() => { n = nth(); }); way.move = move;
}
/** What's pressed is on its way before the finger's up, which is about a tenth of a second sooner. A page that scrolls begins with a finger too, so it's only its file. */
export function ahead(fetchIt: (screen: ScreenName) => unknown): void {
  document.addEventListener('pointerdown', (e) => {
    const to = (e.target as Element).closest?.('a[href^="/"]:not([target], [download])')?.getAttribute('href'); if (!to || !navigator.onLine) return; const w = look(to); for (const x of [w.list, w.pane]) if (x && x.screen !== 'chat') void fetchIt(x.screen);
  }, { passive: true, capture: true });
  if (!INFLITE_ALONE) void load.quietly(() => import('./parts/aside.ts')).then((m) => m.asides()).catch(() => {});
}
