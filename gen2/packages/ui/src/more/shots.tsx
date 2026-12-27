// One picture, large, and every one it could have been in a row under it: pressed, or gone along with the arrow keys. They're all in sight, so there's nothing to swipe.
import type { TargetedKeyboardEvent } from 'preact';

/** `clear`: there's nothing behind them, so they're shown on what stands for whatever they'll be put over. One without `src` is still being drawn. */
export function Shots<T extends string>({ label, options, value, onChange, clear }: { label: string; options: readonly { value: T; label: string; src?: string }[]; value: T; onChange: (v: T) => void; clear?: boolean }) {
  const on = Math.max(0, options.findIndex((o) => o.value === value));
  const keys = (e: TargetedKeyboardEvent<HTMLDivElement>) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (on + d + options.length) % options.length; onChange(options[i]!.value); (e.currentTarget.children[i] as HTMLElement).focus(); };
  return <div class="i-shots" data-clear={clear || undefined}>
    <div class="i-shots-one">{options.map((o, i) => o.src && <img key={o.value} src={o.src} alt={i === on ? o.label : ''} aria-hidden={i === on ? undefined : true} data-on={i === on || undefined} draggable={false} />)}</div>
    <div class="i-shots-all" role="radiogroup" aria-label={label} onKeyDown={keys}>{options.map((o, i) => <button type="button" role="radio" key={o.value} aria-checked={i === on} tabIndex={i === on ? 0 : -1} onClick={() => onChange(o.value)}><span>{o.src && <img src={o.src} alt="" draggable={false} />}</span>{o.label}</button>)}</div></div>;
}
