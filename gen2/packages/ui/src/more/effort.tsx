// One activity, looked into: what the colours of its line are, and its laps. Fetched with the page that shows them ('@inflite/ui/more/effort.tsx').
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Hidden, RoundButton } from '../base.tsx'; import { Glyph } from '../glyphs.tsx'; import { Toasts } from '../patterns.tsx';
import type { Effort } from './training.tsx'; import { tellOf, type MapOf } from './told.ts';

/** What each colour on a line stands for, in words. */
export const EffortKey = ({ label, items }: { label: string; items: { level: Effort; name: string }[] }) => <ul class="i-effort-key" aria-label={label}>{items.map((i) => <li key={i.level}><i data-level={i.level} aria-hidden="true" />{i.name}</li>)}</ul>;

export interface LapLine { n: number; time: string; far: string; main: string; heart: string; /** of the hardest one, 0 to 1 */ share: number }
/** Laps, two to a hundred: the same figure one under another, and how each stands beside the hardest. One that's pressed is the stretch that's looked at. */
export function LapList({ laps, heads, on, onPick }: { laps: LapLine[]; /** what time, distance, how hard and heart rate are called, "" for one there's none of */ heads: { time: string; far: string; main: string; heart: string }; on?: number | null; onPick: (n: number) => void }) {
  const wide = (k: 'time' | 'far' | 'main' | 'heart') => heads[k] ? `${Math.max(heads[k].length, ...laps.map((l) => l[k].length)) + .5}ch` : '0px', cells = (l: Record<keyof typeof heads, string> & { n: string | number }) => <><span>{typeof l.n === 'number' && <Hidden>Lap </Hidden>}{l.n}</span>{(['time', 'far', 'main', 'heart'] as const).map((k) => heads[k] && <span key={k} data-of={k}>{l[k]}{k === 'heart' && l.heart && typeof l.n === 'number' && <Hidden> beats a minute</Hidden>}</span>)}</>;
  return <div class="i-effort-laps" style={{ '--cols': ['3.5ch', ...(['time', 'far', 'main', 'heart'] as const).filter((k) => heads[k]).map(wide)].join(' ') }}><p aria-hidden="true">{cells({ ...heads, n: 'Lap' })}</p>
    <ol>{laps.map((l) => <li key={l.n}><button type="button" aria-pressed={on === l.n} onClick={() => onPick(l.n)}>{cells(l)}<i aria-hidden="true">{l.share > 0 && <i style={{ '--v': `${(l.share * 100).toFixed(1)}%` }} />}</i></button></li>)}</ol></div>;
}

/** What a row opens out to, in among the others, to put something in it right. */
export const RowEdit = ({ children }: { children?: ComponentChildren }) => <div class="i-effort-edit">{children}</div>;
/** A long list no wider than reads well. What's summed up of it comes before it, and stands beside it where there's room. */
export const ListBeside = ({ top, side, children }: { /** what finds something in it */ top?: ComponentChildren; side?: ComponentChildren; children?: ComponentChildren }) => <div class="i-effort-list"><div>{top && <div>{top}</div>}{side && <div data-of="side">{side}</div>}<div>{children}</div></div></div>;
/** A map that opens over the whole screen when it's pressed: the picture is the button, and this is the sign of it in its corner. */
export const MapOpens = ({ children }: { children?: ComponentChildren }) => <div class="i-effort-map">{children}<span class="i-effort-open" aria-hidden="true"><Glyph name="larger" /></span></div>;
/** A map over the whole screen, with what's under it at its foot. `map` is one with `size="fill"`. */
export function MapWhole({ title, map, children, onClose, of }: { /** the same, for the iPhone app to draw on a map of its own */ of?: MapOf; title: string; map: ComponentChildren; children?: ComponentChildren; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), ask = useRef(onClose), from = useRef(globalThis.document?.activeElement), tidy = useRef<() => void>(undefined); ask.current = onClose;
  useLayoutEffect(() => { if (of) tellOf(ref.current, { is: 'map', title, onClose, of }); });
  useEffect(() => {
    const d = ref.current, was = from.current; if (!d) return; if (!d.open) d.showModal(); d.querySelector<HTMLElement>('header .i-round')?.focus();
    // (a browser shuts it by itself at a second Escape: it's asked for as ever, as a Sheet is)
    const shut = () => { if (d.isConnected && !d.open) { d.showModal(); ask.current(); } }; d.addEventListener('close', shut);
    tidy.current = () => { d.removeEventListener('close', shut); if (d.open) d.close(); queueMicrotask(() => { const on = document.activeElement; if (was instanceof HTMLElement && was.isConnected && (!on || on === document.body)) was.focus(); }); };
  }, []);
  // (as it goes, as a Sheet's is)
  useLayoutEffect(() => () => tidy.current?.(), []);
  return <dialog class="i-effort-whole" ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}><header><h2>{title}</h2><RoundButton glyph="close" label="Close the map" onClick={onClose} /></header><div>{map}</div>{children && <footer>{children}</footer>}<Toasts sheet /></dialog>;
}
