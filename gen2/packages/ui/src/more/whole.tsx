// For words that must all be there to be read: before someone says yes to them.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

/** Round a Field with rows: its box is as tall as what's in it, whatever the width and the size of the letters, so that none of it is out of sight. Some browsers don't do that by themselves. */
export function Whole({ children }: { children?: ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null);
  const fit = () => {
    const b = box.current, t = b?.querySelector('textarea'); if (!b || !t) return;
    // (held open while it's measured, or the page would be shorter for a moment, and jump)
    b.style.minHeight = `${b.offsetHeight}px`; t.style.height = 'auto'; t.style.height = `${t.scrollHeight + t.offsetHeight - t.clientHeight}px`; b.style.minHeight = '';
  };
  useLayoutEffect(fit);
  // (the label is as wide as the box, and as tall as its letters, and the box's own height is nothing to it)
  useEffect(() => { const label = box.current?.querySelector('label'), o = new ResizeObserver(fit); if (label) o.observe(label); void document.fonts?.ready.then(fit); return () => o.disconnect(); }, []);
  return <div class="i-whole" ref={box}>{children}</div>;
}
