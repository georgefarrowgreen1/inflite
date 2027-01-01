// What somebody who's been asked to something sees, from the link in their email: who's asking, what and when, and two answers. They may never have heard of
// InFlite, so it's all on one page, with nothing round it and nothing to sign in to.
import type { ComponentChildren } from 'preact'; import { useId, useLayoutEffect, useRef } from 'preact/hooks';
import { Glyph } from '../glyphs.tsx';

type Kids = { children?: ComponentChildren };
export const AskedPage = ({ who, title, day, place, children, actions }: Kids & { who?: string; title: string; day?: string; place?: string; actions?: ComponentChildren }) => <main class="i-asked" id="main"><div>
  <p class="i-asked-name">InFlite</p>{who && <p>{who}</p>}<h1 tabIndex={-1}>{title}</h1>{day && <p class="i-asked-day">{day}</p>}{place && <p>{place}</p>}{children}{actions && <div class="i-asked-end">{actions}</div>}</div></main>;
/** One of those over everything else, a sheet that's open among it, for as long as it's here: it's the page then, and Escape doesn't put it away. */
export function AskedOver({ children }: Kids) {
  const at = useRef<HTMLDialogElement>(null), opens = () => { if (at.current && !at.current.open) at.current.showModal(); }; useLayoutEffect(opens, []);
  // (a browser lets a second Escape by, whatever's said of `cancel`: this would shut and be opened again, and one more in between would be the sheet's underneath. So none comes to anything)
  useLayoutEffect(() => { const none = (e: KeyboardEvent) => { if (e.key === 'Escape') e.preventDefault(); }; addEventListener('keydown', none, true); return () => { removeEventListener('keydown', none, true); }; }, []);
  return <dialog class="i-asked-over" ref={at} onCancel={(e) => { e.preventDefault(); }} onClose={opens}>{children}</dialog>;
}
/** One answer of a few, each as big as a thumb. */
export function Answers({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string; quiet?: boolean }[] }) {
  const name = useId();
  return <fieldset class="i-answers"><legend class="i-sr">{label}</legend>{options.map((o) => <label key={o.value} data-quiet={o.quiet || undefined}><input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} /><span>{o.label}</span><Glyph name="check" /></label>)}</fieldset>;
}
