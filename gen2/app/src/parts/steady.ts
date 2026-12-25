// The time, for a list that's set out by it: it stands still while the list's being used, and for a moment after, so that nothing goes from under a finger.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

/** How long since the last press, turn of the wheel or key before what's there may move. */
const QUIET = 10e3, PRESSED = ['pointerdown', 'touchstart'], LET_GO = ['pointerup', 'pointercancel', 'touchend', 'touchcancel'], USED = ['pointermove', 'touchmove', 'wheel', 'scroll', 'keydown'];
/** `now`, or what it was when somebody began using the page. When it moves on, whatever has the cursor keeps it, though its line goes somewhere else. */
export function useSteady(now: number, on = true): number {
  const [at, set] = useState(now), used = useRef(0), had = useRef<Element | null>(null);
  useEffect(() => {
    if (!on) return; const say = (n: () => number) => () => { used.current = n(); }, all = ([[PRESSED, say(() => Infinity)], [LET_GO, say(Date.now)], [USED, () => { if (used.current !== Infinity) used.current = Date.now(); }]] as const).flatMap(([names, f]) => names.map((n) => [n, f] as const)), o = { passive: true, capture: true };
    for (const [n, f] of all) addEventListener(n, f, o); return () => { for (const [n, f] of all) removeEventListener(n, f, o); };
  }, [on]);
  useEffect(() => {
    if (!on || now === at) return; let t: ReturnType<typeof setTimeout> | undefined;
    const go = () => { const left = Math.min(QUIET, used.current + QUIET - Date.now()); if (left > 0) t = setTimeout(go, left); else { had.current = document.activeElement; set(now); } }; go(); return () => clearTimeout(t);
  }, [on, now, at]);
  useLayoutEffect(() => { const e = had.current; had.current = null; if (!e || e === document.body || e === document.activeElement) return; (e.isConnected ? e as HTMLElement : document.querySelector<HTMLElement>('#main'))?.focus({ preventScroll: true }); }, [at]);
  return on ? at : now;
}
