// What a phone on the handlebars needed beside ride.tsx's parts: the roads on from a junction as buttons, and a picture that something else draws.
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

/** `turn`: which way it goes, in radians: 0 is straight on, and less is left; null draws no arrow. `note` is the one more thing worth knowing, `tight` when that's a warning. `before` and `after` are what the arrow and the colour say, in words, for a screen reader: "Left onto", "later than you said". */
export interface RoadOn { id: string; name: string; turn: number | null; detail: string; note?: string; tight?: boolean; before?: string; after?: string }
/** The roads on from here, from left to right as they'll be met. One's always chosen, and pressing another changes it. */
export const Ways = ({ label, all, value, onPick, disabled }: { label: string; all: RoadOn[]; value: string; onPick: (id: string) => void; disabled?: boolean }) =>
  <div class="i-ways" role="group" aria-label={label} data-many={all.length}>{all.map((w) => <button type="button" key={w.id} aria-pressed={w.id === value} disabled={disabled} onClick={() => onPick(w.id)}>
    {w.turn !== null && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21v-9" /><path transform={`rotate(${Math.round(w.turn * 180 / Math.PI)} 12 12)`} d="M12 12V3m-4.5 4.5L12 3l4.5 4.5" /></svg>}<b>{w.before && <i class="i-sr">{`${w.before} `}</i>}{w.name}</b><span>{w.detail}</span>{w.note && <span data-tight={w.tight || undefined}>{w.note}{w.after && <i class="i-sr">{`, ${w.after}`}</i>}</span>}</button>)}</div>;

/** A picture drawn by hand, as a road's map is, again whenever `of` is something new and whenever it's another size. */
export function Drawn<T>({ label, of, draw }: { label: string; of: T; draw: (el: HTMLCanvasElement, of: T) => void }) {
  const el = useRef<HTMLCanvasElement>(null), now = useRef({ of, draw }); now.current = { of, draw };
  useLayoutEffect(() => { if (el.current) draw(el.current, of); }, [of, draw]);
  useEffect(() => { const c = el.current; if (!c) return; const o = new ResizeObserver(() => now.current.draw(c, now.current.of)); o.observe(c); return () => o.disconnect(); }, []);
  return <canvas class="i-ways-map" ref={el} role="img" aria-label={label} />;
}
