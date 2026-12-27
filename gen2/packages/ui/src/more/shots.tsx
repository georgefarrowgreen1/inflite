// A few pictures side by side, one of which is chosen by swiping to it, by pressing it, or with the arrow keys.
import type { TargetedKeyboardEvent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** `clear`: there's nothing behind them, so they're shown on what stands for whatever they'll be put over. One without `src` is still being drawn. */
export function Shots<T extends string>({ label, options, value, onChange, clear }: { label: string; options: readonly { value: T; label: string; src?: string }[]; value: T; onChange: (v: T) => void; clear?: boolean }) {
  const row = useRef<HTMLDivElement>(null), still = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), on = Math.max(0, options.findIndex((o) => o.value === value));
  const off = (i: number) => { const r = row.current!, e = r.children[i] as HTMLElement; return e.offsetLeft + e.offsetWidth / 2 - r.clientWidth / 2; };
  const to = (i: number, quick = false) => row.current!.scrollTo({ left: off(i), behavior: quick || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  // (once it's come to rest, and not at each one that's passed on the way)
  const rest = () => { clearTimeout(still.current); still.current = setTimeout(() => { const r = row.current; if (!r) return; const near = options.map((_, i) => Math.abs(off(i) - r.scrollLeft)), i = near.indexOf(Math.min(...near)); if (options[i]!.value !== value) onChange(options[i]!.value); }, 110); };
  useEffect(() => { to(on, true); return () => clearTimeout(still.current); }, []);
  const keys = (e: TargetedKeyboardEvent<HTMLDivElement>) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = Math.min(options.length - 1, Math.max(0, on + d)); onChange(options[i]!.value); (row.current!.children[i] as HTMLElement).focus({ preventScroll: true }); to(i); };
  return <div class="i-shots" role="radiogroup" aria-label={label} ref={row} onScroll={rest} onKeyDown={keys} data-clear={clear || undefined}>{options.map((o, i) => <button type="button" role="radio" key={o.value} aria-checked={i === on} tabIndex={i === on ? 0 : -1} onClick={() => { onChange(o.value); to(i); }}><span>{o.src && <img src={o.src} alt="" draggable={false} />}</span>{o.label}</button>)}</div>;
}
