// What goes round a map: where it will be, the panel beside it, and asking for one. The map itself is ../map/.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Line, Text } from '../base.tsx';
import { useNarrow } from '../patterns.tsx';

type Height = 'least' | 'half' | 'all';
const HEIGHTS: Height[] = ['least', 'half', 'all'];
/** What's beside a map, or over its foot on a phone, at one of three heights: ordinary page, first in the reading order, so that everything can be
 *  done from it without the map. `map`: the map, in the place it takes round it. `height`: just the first of it, half, or all; without one it looks after its own. */
export function MapPanel({ label, map, children, height, onHeight }: { label: string; map?: ComponentChildren; children: ComponentChildren; height?: Height; onHeight?: (to: Height) => void }) {
  const phone = useNarrow(), [own, set] = useState<Height>('half'), at = height ?? own, to = (h: Height) => { if (h === at) return; if (height === undefined) set(h); onHeight?.(h); }, by = (n: number) => to(HEIGHTS[Math.max(0, Math.min(2, HEIGHTS.indexOf(at) + n))]!);
  const all = useRef<HTMLDivElement>(null), panel = useRef<HTMLElement>(null), body = useRef<HTMLDivElement>(null), pull = useRef<{ id: number; y: number; from: number; far: boolean; t: number; speed: number; last: number } | null>(null), pulled = useRef(0), first = () => [...body.current?.children ?? []].find((x): x is HTMLElement => x instanceof HTMLElement && x.offsetHeight > 0);
  // (as tall as what's left of the screen under whatever's above it, and just the first of it is just that, whatever it is. Before it's
  //  first seen, or it would grow to that in front of them and the map would move to suit)
  useLayoutEffect(() => { const el = all.current; if (!el || !map) return; const look = () => { el.style.setProperty('--above', `${Math.max(0, Math.round(el.getBoundingClientRect().top + scrollY + (el.closest('.i-list')?.scrollTop ?? 0)))}px`); const one = first(), b = body.current; if (one && b) el.style.setProperty('--first', `${Math.ceil(one.getBoundingClientRect().bottom - b.getBoundingClientRect().top + b.scrollTop)}px`); }, o = new ResizeObserver(look), it = panel.current!; it.style.transition = 'none'; look(); it.getBoundingClientRect(); it.style.transition = ''; o.observe(document.documentElement); if (el.parentElement) o.observe(el.parentElement); const one = first(); if (one) o.observe(one); return () => o.disconnect(); }, [!!map]);
  // (just the first of it is all there is to press then: the rest is under the edge of the screen, and is a pull, a press or an arrow away)
  useLayoutEffect(() => { const el = body.current; if (!el) return; const one = first(); let under = false; for (const x of el.children) { if (map !== undefined && x instanceof HTMLElement) x.inert = under && phone && at === 'least'; if (x === one) under = true; } });
  useEffect(() => { if (at !== 'all' && body.current && phone) body.current.scrollTop = 0; }, [at]);
  const put = () => { const el = panel.current; if (el) { delete el.dataset.held; el.style.height = ''; } };
  const inside = <section class="i-map-panel" aria-label={label} data-at={at} ref={panel} onClickCapture={(e) => { if (performance.now() < pulled.current) { e.preventDefault(); e.stopPropagation(); } }}
    onPointerDown={(e) => { const on = e.target as HTMLElement, grip = on.closest<HTMLElement>('.i-map-grip'); if (e.button || !phone || map === undefined || !grip && (at !== 'least' || on.closest('input, select, textarea'))) return; grip?.setPointerCapture(e.pointerId); pull.current = { id: e.pointerId, y: e.clientY, from: e.currentTarget.getBoundingClientRect().height, far: false, t: performance.now(), speed: 0, last: e.clientY }; }}
    onPointerMove={(e) => { const g = pull.current, el = e.currentTarget; if (g?.id !== e.pointerId) return; const dy = g.y - e.clientY; if (!g.far) { if (Math.abs(dy) < 5) return; g.far = true; el.setPointerCapture(e.pointerId); } const t = performance.now(); if (t > g.t) { g.speed = (g.last - e.clientY) / (t - g.t); g.t = t; g.last = e.clientY; } el.dataset.held = ''; el.style.height = `${Math.max(60, g.from + dy)}px`; }}
    onPointerUp={(e) => { const g = pull.current, el = e.currentTarget; if (g?.id !== e.pointerId) return; pull.current = null; if (!g.far || !all.current) return; pulled.current = performance.now() + 60; const h = el.getBoundingClientRect().height + (performance.now() - g.t < 80 ? g.speed * 160 : 0), whole = all.current.clientHeight; put(); const tall = HEIGHTS.map((x) => { el.dataset.at = x; el.style.transition = 'none'; const n = el.getBoundingClientRect().height; el.style.transition = ''; return n; }); el.dataset.at = at; to(HEIGHTS[tall.reduce((best, n, i) => Math.abs(n - Math.min(whole, h)) < Math.abs(tall[best]! - Math.min(whole, h)) ? i : best, 0)]!); }}
    onPointerCancel={() => { pull.current = null; put(); }}>
    {map !== undefined && <button type="button" class="i-map-grip" aria-label={at === 'all' ? 'Show more of the map' : 'Show more of this'} onClick={() => to(at === 'all' ? 'least' : at === 'half' ? 'all' : 'half')} onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); by(e.key === 'ArrowUp' ? 1 : -1); } }} />}
    <div class="i-map-panel-in" ref={body}>{children}</div></section>;
  return map === undefined ? inside : <div class="i-map-beside" data-fill ref={all}>{inside}<div class="i-map-place" inert={phone && at === 'all'}>{map}</div></div>;
}

type Size = 'row' | 'card' | 'fill';
/** Gives the keys to what's come in place of what was pressed, unless they've gone somewhere else since. */
export const takeFocus = (el: HTMLElement | null | undefined) => { if (el && document.activeElement === document.body) el.focus({ preventScroll: true }); };
/** Where a map will be, while what draws it isn't here. `onNear`: it's come near enough to the screen to be worth fetching. */
export function MapPlace({ size, onNear, opening, take }: { size: Size; onNear?: () => void; /** it's on its way */ opening?: boolean; /** what it's a map of, when it was asked for by a button that's gone: it has the keys until there's a map */ take?: string }) {
  const at = useRef<HTMLDivElement>(null), now = useRef(onNear); now.current = onNear; useLayoutEffect(() => { if (take) takeFocus(at.current); }, []);
  useEffect(() => { if (!onNear || !at.current) return; const o = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) { o.disconnect(); now.current?.(); } }, { rootMargin: '300px' }); o.observe(at.current); return () => o.disconnect(); }, [!onNear]);
  return <div class="i-map" data-size={size} data-is="coming" ref={at} {...take ? { role: 'group', 'aria-label': take, tabIndex: -1 } : {}}>{opening && size !== 'row' && <span role="status" aria-label="Opening the map" class="i-sr" />}</div>;
}
/** For someone who'd rather be asked before a map's fetched: what's shown without one, and the way to it. */
export const MapAsk = ({ children, onShow }: { children?: ComponentChildren; onShow: () => void }) => <div class="i-map-ask">{children}<Button glyph="pin" onClick={onShow}>Show the map</Button></div>;
/** There should have been a map, and there isn't: what's shown without one, why, and another go at it. Without `onAgain`, nothing would help. `take`: the keys were on what it's in place of. */
export function MapLost({ children, onAgain, take }: { children?: ComponentChildren; onAgain?: () => void; take?: boolean }) {
  const at = useRef<HTMLDivElement>(null); useLayoutEffect(() => { if (take) takeFocus(at.current?.querySelector<HTMLElement>('.i-map-lost button')); }, []);
  return <div class="i-map-ask" ref={at}>{children}<div class="i-map-lost"><Line><Text size={2} tone="mut">{onAgain ? 'The map couldn’t be opened.' : 'This device can’t draw maps.'}</Text>{onAgain && <Button kind="plain" onClick={onAgain}>Try again</Button>}</Line></div></div>;
}
