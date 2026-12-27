// Which icon InFlite has.
/** One of a few pictures, each with its name under it. Each has one for either theme, and the one that's showing is drawn. */
export function IconPicks({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string; light: string; dark: string }[] }) {
  const on = options.findIndex((o) => o.value === value), move = (e: KeyboardEvent) => { const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return; e.preventDefault(); const i = (Math.max(on, 0) + by + options.length) % options.length; onChange(options[i]!.value); ((e.currentTarget as HTMLElement).children[i] as HTMLElement).focus(); };
  return <div class="i-icon-pick" role="radiogroup" aria-label={label} onKeyDown={move}>{options.map((o, i) => <button type="button" role="radio" key={o.value} aria-checked={i === on} tabIndex={i === Math.max(on, 0) ? 0 : -1} onClick={() => onChange(o.value)}><img src={o.light} alt="" width={64} height={64} data-in="light" /><img src={o.dark} alt="" width={64} height={64} data-in="dark" /><span>{o.label}</span></button>)}</div>;
}
