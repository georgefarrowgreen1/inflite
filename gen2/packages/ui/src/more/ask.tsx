// Ask: a conversation that follows what's new, and a place that takes the cursor when what was in it has changed.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Typed } from './lakeside.tsx';

type Kids = { children?: ComponentChildren };
/** What's been asked and what came of it. `last` changes when there's something new to see, which is then brought above the box. */
export function AskThread({ label, last, children }: Kids & { label: string; last: string }) {
  const foot = useRef<HTMLDivElement>(null), was = useRef(last);
  useEffect(() => { if (was.current === last) return; was.current = last; foot.current?.scrollIntoView({ block: 'end' }); }, [last]);
  return <div class="i-thread i-ask-thread" role="log" aria-label={label}>{children}<div class="i-ask-foot" ref={foot} /></div>;
}
/** One answer. When `now` changes its buttons have gone with what they did, so the cursor comes here, by the time that's seen, and it's read out. */
export function AskTurn({ now = '', label, children }: Kids & { now?: string; label: string }) {
  const box = useRef<HTMLDivElement>(null), was = useRef(now);
  useLayoutEffect(() => { if (was.current === now) return; was.current = now; const at = document.activeElement; if (!at || at === document.body || box.current?.contains(at)) box.current?.focus({ preventScroll: true }); }, [now]);
  return <div class="i-ask-turn" ref={box} tabIndex={-1} role="group" aria-label={label}>{children}</div>;
}
/** All of it. `open`: nothing's been asked yet, so it fills the screen, with the orb in the middle and the box at the foot. */
export const AskRoom = ({ open, children }: Kids & { open?: boolean }) => <div class="i-ask-room" data-open={open || undefined}>{children}</div>;
/** The orb over it. */
export const AskHead = ({ children }: Kids) => <div class="i-ask-head">{children}</div>;
/** What could be asked, typed out one after another. Pressed, it's that one that's asked. */
export function AskTry({ lines, onAsk }: { lines: string[]; onAsk: (line: string) => void }) { const [line, set] = useState(lines[0] ?? ''); return <button type="button" class="i-ask-try" onClick={() => onAsk(line)}><span class="i-sr">Ask: {line}</span><Typed lines={lines} onLine={set} /></button>; }
/** Holds the box at the foot, with what scrolls behind it hidden rather than showing through beside the dock. */
export const AskBox = ({ children }: Kids) => <div class="i-ask-box">{children}</div>;
