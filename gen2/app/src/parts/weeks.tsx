// What Week and Month have in common: the arrows either side of which one it is, the keys that do the same, and adding at a time that was pressed.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, RoundButton, WeekTurn } from '@inflite/ui';
import { at, go } from '../router.ts';
import { AddSheet } from './add.tsx';

/** `before` and `after` are where the arrows lead, and `today` the way back when this isn't where today is. */
export interface Turns { title: string; what: 'week' | 'month'; before: string; after: string; today?: string }
const BUSY = 'input, textarea, select, [contenteditable], [role=menu], [role=radiogroup], #pane, dialog';
/** Left and right turn it and T is today, unless whoever pressed them is in something with a use for them of its own. */
function useKeys({ before, after, today }: Turns): void {
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => { const w = at.peek(), t = e.target as Element;
      // (what's just been opened has the keys from then on, though it takes a moment for the cursor to get there)
      if (w.pane && t.closest?.('a')?.getAttribute('href') === w.path) return;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || t.closest?.(BUSY) || document.querySelector('dialog[open], [role=menu]')) return; const to = e.key === 'ArrowLeft' ? before : e.key === 'ArrowRight' ? after : e.key.toLowerCase() === 't' ? today : undefined; if (to) { e.preventDefault(); go(to); } };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [before, after, today]);
}
/** A new address is a new place, so the router takes the cursor to the top of it. What's turned with an arrow, or a day that's chosen, is the same place still:
 *  the cursor stays with what was pressed, to be pressed again. For the element round all of it. */
export function useStay(): (e: MouseEvent) => void {
  const pressed = useRef<HTMLElement | null>(null), where = at.value.path;
  // (after the router's own, which is two frames on)
  useLayoutEffect(() => { const was = pressed.current; pressed.current = null; if (!was) return; let n = 3, id = requestAnimationFrame(function next() { if (--n) { id = requestAnimationFrame(next); return; } if (was.isConnected && document.activeElement?.id === 'main') was.focus({ preventScroll: true }); }); return () => cancelAnimationFrame(id); }, [where]);
  return (e) => { pressed.current = (e.target as Element).closest<HTMLElement>('a'); };
}
export function Turning(t: Turns) {
  useKeys(t); return <WeekTurn title={t.title} end={t.today && <Button href={t.today} label={`Today’s ${t.what}`}>Today</Button>}><RoundButton glyph="back" label={`The ${t.what} before`} href={t.before} /><RoundButton glyph="next" label={`The ${t.what} after`} href={t.after} /></WeekTurn>;
}
/** "Add something", with the day it would be on. */
export function AddThere({ day }: { day: string }) { const [open, set] = useState(false); return <><Button onClick={() => set(true)}>Add something</Button>{open && <AddSheet over={{ day }} onClose={() => set(false)} />}</>; }
