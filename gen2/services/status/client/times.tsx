// The chart on a part's page, drawn again here so that it can be moved along.
import { render } from 'preact';
import { Times, type Quarter } from '../src/times.tsx';

/** In place of the one that came, with the cursor still in it if it was, and what's `along` it said, where it was pointed at: a finger has gone again by now. */
export function draw(at: HTMLElement, along?: number): void { const quarters = JSON.parse(at.dataset.times!) as Quarter[], within = at.contains(document.activeElement); at.replaceChildren(); render(<Times quarters={quarters} summary={at.dataset.summary ?? ''} />, at); if (within) at.querySelector('input')?.focus({ preventScroll: true });
  if (along !== undefined) at.querySelector('.i-chart-plot')?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, isPrimary: true, pointerType: 'mouse', clientX: along })); }
