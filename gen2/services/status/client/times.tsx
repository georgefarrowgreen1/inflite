// The chart on a part's page, drawn again here so that it can be moved along.
import { render } from 'preact';
import { Times, type Quarter } from '../src/times.tsx';

/** In place of the one that came, with the cursor still in it if it was, and where it's been moved to since by a key, or by what pointed `along` it: a finger has gone again by now. */
export function draw(at: HTMLElement, along?: number): void {
  const quarters = JSON.parse(at.dataset.times!) as Quarter[], slider = () => at.querySelector('input'), was = slider(), within = at.contains(document.activeElement), moved = was && was.value !== was.defaultValue ? was.value : null;
  at.replaceChildren(); render(<Times quarters={quarters} summary={at.dataset.summary ?? ''} />, at); const is = slider(); if (within) is?.focus({ preventScroll: true });
  if (is && moved !== null) { is.value = moved; is.dispatchEvent(new Event('input', { bubbles: true })); }
  if (along !== undefined) at.querySelector('.i-chart-plot')?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, isPrimary: true, pointerType: 'mouse', clientX: along }));
}
