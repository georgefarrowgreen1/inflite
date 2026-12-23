// What Investments needed: what something's worth with how it has moved under it, a list gone through with the arrow keys, and one put in order by hand.
import type { ComponentChildren, TargetedPointerEvent } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { Glyph } from '../glyphs.tsx';
import { Menu, type MenuItem } from '../patterns.tsx';
import { Spark } from './chart.tsx';

/** For the end of a line. */
export const Valued = ({ value, quiet, line, children }: { value: ComponentChildren; /** it's in place of a value */ quiet?: boolean; /** what its price has done, drawn small where there's room beside its name */ line?: number[]; children?: ComponentChildren }) => <>{line && <span class="i-invest-spark"><Spark values={line} /></span>}<span class="i-invest-end"><b data-quiet={quiet || undefined}>{value}</b>{children}</span></>;

/** Up and down go from one line's link to the next, and `onAt` hears where they've come to: what's open beside a list can then follow. */
export function Stepped({ children, onAt }: { children: ComponentChildren; onAt?: (href: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  return <div ref={box} onKeyDown={(e) => {
    const by = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[e.key], on = e.target as HTMLElement; if (!by || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !on.matches('.i-li-b > a.i-open')) return;
    e.preventDefault(); const all = [...box.current!.querySelectorAll<HTMLAnchorElement>('.i-li-b > a.i-open')], to = all[all.indexOf(on as HTMLAnchorElement) + by]; if (!to) return; to.focus(); onAt?.(to.getAttribute('href')!);
  }}>{children}</div>;
}

/** Things to read somewhere else, each in a tab of its own. */
export const Reads = ({ all }: { all: { title: string; detail: string; href: string }[] }) => <div class="i-ls">{all.map((x) => <div class="i-li" key={x.href}><div class="i-li-b"><a class="i-open" href={x.href} target="_blank" rel="noopener noreferrer">{x.title}</a><p>{x.detail}</p></div><div class="i-li-end"><Glyph name="link" /></div></div>)}</div>;

export interface Placed { id: string; name: string; row: ComponentChildren; /** it can't be moved */ fixed?: boolean }
/** Lines in an order of someone's own. Each has a handle: drag it, press an arrow key on it, or press it for the same as a menu. */
export function Ordered({ all, onMove }: { all: Placed[]; onMove: (id: string, to: number) => void }) {
  const box = useRef<HTMLDivElement>(null), drag = useRef<{ id: string; from: number; to: number; y: number; at: number; tops: { top: number; h: number }[]; pane: Element } | null>(null), moved = useRef(false), [held, hold] = useState<string | null>(null), [said, say] = useState('');
  const lines = () => [...box.current!.querySelectorAll<HTMLElement>(':scope > .i-invest-line')];
  const move = (id: string, to: number) => { const from = all.findIndex((x) => x.id === id), n = Math.max(0, Math.min(all.length - 1, to)); if (from < 0 || from === n) return; onMove(id, n); say(`${all[from]!.name}, now ${n + 1} of ${all.length}`); requestAnimationFrame(() => requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-line="${CSS.escape(id)}"] .i-invest-grip button`)?.focus({ preventScroll: true }))); };
  const down = (e: TargetedPointerEvent<HTMLDivElement>, id: string, i: number) => {
    const on = (e.target as Element).closest('[aria-haspopup]'); moved.current = false; if (e.button || !on) return; on.setPointerCapture(e.pointerId); let pane: Element | null = e.currentTarget; while (pane && !(pane.scrollHeight > pane.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(pane).overflowY))) pane = pane.parentElement; pane ??= document.scrollingElement!;
    drag.current = { id, from: i, to: i, y: e.clientY, at: pane.scrollTop, pane, tops: lines().map((r) => { const b = r.getBoundingClientRect(); return { top: b.top, h: b.height }; }) };
  };
  const over = (e: TargetedPointerEvent<HTMLDivElement>) => {
    const d = drag.current; if (!d) return; const by = e.clientY - d.y + d.pane.scrollTop - d.at; if (!moved.current && Math.abs(by) < 5) return; if (!moved.current) { moved.current = true; hold(d.id); } const edge = 70; if (e.clientY < edge) d.pane.scrollBy(0, -12); else if (e.clientY > innerHeight - edge) d.pane.scrollBy(0, 12);
    const me = d.tops[d.from]!, mid = me.top + me.h / 2 + by; let to = 0; d.tops.forEach((r, i) => { if (i !== d.from && mid > r.top + r.h / 2) to++; }); d.to = to; lines().forEach((r, i) => { r.style.translate = i === d.from ? `0 ${by}px` : i > d.from && i <= to ? `0 ${-me.h}px` : i < d.from && i >= to ? `0 ${me.h}px` : ''; });
  };
  const up = (keep: boolean) => { const d = drag.current; drag.current = null; for (const r of lines()) r.style.translate = ''; hold(null); if (d && keep && moved.current && d.to !== d.from) move(d.id, d.to); };
  const ways = (x: Placed, i: number): MenuItem[] => [...(i ? [{ label: 'Move up', glyph: 'up' as const, onPick: () => move(x.id, i - 1) }] : []), ...(i < all.length - 1 ? [{ label: 'Move down', glyph: 'fell' as const, onPick: () => move(x.id, i + 1) }] : [])];
  return <div class="i-ls" ref={box}>{all.map((x, i) => <div class="i-invest-line" key={x.id} data-line={x.id} data-held={held === x.id || undefined}>{all.length > 1 && !x.fixed && <div class="i-invest-grip" onPointerDown={(e) => down(e, x.id, i)} onPointerMove={over} onPointerUp={() => up(true)} onPointerCancel={() => up(false)}
    // (a finger on it is moving it, and never the page; and the press that ends a drag isn't a press on the menu)
    onTouchMove={(e) => { if (e.cancelable) e.preventDefault(); }} onClickCapture={(e) => { if (moved.current) { moved.current = false; e.stopPropagation(); e.preventDefault(); } }}
    onKeyDownCapture={(e) => { const on = e.target as HTMLElement; if (!on.matches('[aria-haspopup][aria-expanded="false"]')) return; const to = ({ ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: all.length - 1 } as Record<string, number>)[e.key]; if (to === undefined) return; e.preventDefault(); e.stopPropagation(); move(x.id, to); }}><Menu label={`Move ${x.name}, ${i + 1} of ${all.length}`} glyph="grip" items={ways(x, i)} /></div>}{x.row}</div>)}<span class="i-sr" aria-live="polite">{said}</span></div>;
}
