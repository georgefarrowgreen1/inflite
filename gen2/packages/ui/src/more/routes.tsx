// A route: its places, the wind along it, and when to set off.
import type { ComponentChildren, TargetedPointerEvent } from 'preact';
import { useId, useRef, useState } from 'preact/hooks';
import { Button, Line, RoundButton, Switch } from '../base.tsx';
import { Glyph } from '../glyphs.tsx';
import { Menu, Row, type MenuItem } from '../patterns.tsx';

/** One place a route goes through. `wrong`: why it can't be reached. */
export interface RoutePlace { id: string; name: string; detail?: string; wrong?: string }
/** What of it scrolls, for moving a line past the edge of what's seen. */
const scrolls = (el: Element): Element => { for (let x: Element | null = el; x; x = x.parentElement) if (x.scrollHeight > x.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(x).overflowY)) return x; return document.scrollingElement!; };
/** The places in order, numbered, the start first. Each moves by its grip or from its menu, by one step, and can be taken out. `add`: what's at the end,
 *  to choose another. `back`: riding back to the start. */
export function RoutePlaces({ places, onMove, onOut, onOpen, add, back, disabled }: { places: RoutePlace[]; onMove: (from: number, to: number) => void; onOut: (id: string) => void; onOpen?: (id: string) => void; add?: ComponentChildren; back?: { on: boolean; onChange: (on: boolean) => void }; disabled?: boolean }) {
  const box = useRef<HTMLDivElement>(null), drag = useRef<{ id: string; from: number; to: number; y: number; at: number; tops: { top: number; h: number }[]; pane: Element } | null>(null), moved = useRef(false), [held, hold] = useState<string | null>(null), [said, say] = useState(''), n = places.length;
  const lines = () => [...box.current!.querySelectorAll<HTMLElement>('.i-route-place')], hands = (id: string | undefined, of: string) => requestAnimationFrame(() => requestAnimationFrame(() => (id && box.current?.querySelector<HTMLElement>(`[data-place="${CSS.escape(id)}"] ${of}`) || box.current)?.focus({ preventScroll: true })));
  const move = (id: string, to: number) => { const from = places.findIndex((p) => p.id === id), at = Math.max(0, Math.min(n - 1, to)); if (from < 0 || from === at) return; onMove(from, at); say(`${places[from]!.name}, now ${at ? `${at} of ${n - 1}` : 'the start'}`); hands(id, '.i-route-grip button'); };
  // (whatever's come in its place has the keys, or the page would lose them with it)
  const take = (id: string) => { const i = places.findIndex((p) => p.id === id); onOut(id); say(`${places[i]!.name} is taken out`); hands((places[i + 1] ?? places[i - 1])?.id, '[data-out] button'); };
  const down = (e: TargetedPointerEvent<HTMLDivElement>, id: string, i: number) => { const on = (e.target as Element).closest('[aria-haspopup]'); moved.current = false; if (e.button || !on || n < 2) return; on.setPointerCapture(e.pointerId); const pane = scrolls(e.currentTarget); drag.current = { id, from: i, to: i, y: e.clientY, at: pane.scrollTop, pane, tops: lines().map((r) => { const b = r.getBoundingClientRect(); return { top: b.top, h: b.height }; }) }; };
  const over = (e: TargetedPointerEvent<HTMLDivElement>) => {
    const d = drag.current; if (!d) return; const by = e.clientY - d.y + d.pane.scrollTop - d.at; if (!moved.current && Math.abs(by) < 5) return; if (!moved.current) { moved.current = true; hold(d.id); }
    const seen = d.pane === document.scrollingElement ? { top: 0, bottom: innerHeight } : d.pane.getBoundingClientRect(); if (e.clientY < seen.top + 50) d.pane.scrollBy(0, -10); else if (e.clientY > seen.bottom - 50) d.pane.scrollBy(0, 10);
    const me = d.tops[d.from]!, mid = me.top + me.h / 2 + by; let to = 0; d.tops.forEach((r, i) => { if (i !== d.from && mid > r.top + r.h / 2) to++; }); d.to = to; lines().forEach((r, i) => { r.style.translate = i === d.from ? `0 ${by}px` : i > d.from && i <= to ? `0 ${-me.h}px` : i < d.from && i >= to ? `0 ${me.h}px` : ''; });
  };
  const up = (keep: boolean) => { const d = drag.current; drag.current = null; if (!d) return; for (const r of lines()) r.style.translate = ''; hold(null); if (keep && moved.current && d.to !== d.from) move(d.id, d.to); };
  const ways = (p: RoutePlace, i: number): MenuItem[] => [...(i ? [{ label: 'Move up', glyph: 'up' as const, onPick: () => move(p.id, i - 1) }] : []), ...(i < n - 1 ? [{ label: 'Move down', glyph: 'fell' as const, onPick: () => move(p.id, i + 1) }] : []), { label: 'Take it out', glyph: 'close', onPick: () => take(p.id) }];
  return <div class="i-route-places i-ls" ref={box} tabIndex={-1} role="group" aria-label="Places">{n > 0 && <div role="list" aria-label="In order">{places.map((p, i) => <div role="listitem" class="i-route-place" key={p.id} data-place={p.id} data-held={held === p.id || undefined}>
    <Row wrap title={p.name} detail={p.wrong ? <span class="i-route-wrong">{p.wrong}</span> : p.detail} onOpen={onOpen && (() => onOpen(p.id))} lead={<><span class="i-route-pin" data-start={!i || undefined} data-wrong={!!p.wrong || undefined} aria-hidden="true">{p.wrong ? <Glyph name="alert" /> : i || 'S'}</span><span class="i-sr">{i ? `${i}: ` : 'Start: '}</span></>}
      end={!disabled && <><span data-out><RoundButton glyph="close" kind="plain" label={`Take out ${p.name}`} onClick={() => take(p.id)} /></span>{n > 1 && <div class="i-route-grip" onPointerDown={(e) => down(e, p.id, i)} onPointerMove={over} onPointerUp={() => up(true)} onPointerCancel={() => up(false)}
        // (a finger on it moves it, and never the page; and the press that ends a pull isn't a press on the menu)
        onTouchMove={(e) => { if (e.cancelable) e.preventDefault(); }} onClickCapture={(e) => { if (moved.current) { moved.current = false; e.stopPropagation(); e.preventDefault(); } }}
        onKeyDownCapture={(e) => { if (e.key === 'Escape' && drag.current) { e.preventDefault(); e.stopPropagation(); return up(false); } if (!(e.target as HTMLElement).matches('[aria-haspopup][aria-expanded="false"]')) return; const to = ({ ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: n - 1 } as Record<string, number>)[e.key]; if (to === undefined) return; e.preventDefault(); e.stopPropagation(); move(p.id, to); }}><Menu label={`Move ${p.name}, ${i + 1} of ${n}`} glyph="grip" items={ways(p, i)} /></div>}</>} /></div>)}</div>}
    {add && <div class="i-route-add">{add}</div>}{back && <Row title="Ride back to the start" wrap end={<Switch label="Ride back to the start" on={back.on} disabled={disabled} onChange={back.onChange} />} />}<span class="i-sr" aria-live="polite">{said}</span></div>;
}

/** Part of a route, by how the wind is for someone riding it. `turn`: which way it blows, in degrees clockwise from straight behind them. */
export interface WindPart { /** metres along */ from: number; to: number; is: 'against' | 'across' | 'behind'; turn: number; /** km/h */ speed: number }
const WIND = { against: 'Against', across: 'Across', behind: 'Behind' };
/** Under the height chart and as wide: an arrow and a word for each part. `summary` says all of it. The way they're riding is to the right, as the chart goes. */
export function WindStrip({ parts, summary }: { parts: WindPart[]; summary: string }) {
  const first = parts[0]?.from ?? 0, all = (parts.at(-1)?.to ?? 0) - first; if (!(all > 0)) return null;
  // (one after another of the same sort is one: a word for each kilometre couldn't be read. The arrow's the longest of them's)
  const some: WindPart[] = []; let long = 0; for (const p of parts) { const l = some.at(-1); if (l && l.is === p.is) { const mine = p.to - p.from; l.to = p.to; if (mine > long) { long = mine; l.turn = p.turn; } l.speed = Math.max(l.speed, p.speed); } else { some.push({ ...p }); long = p.to - p.from; } }
  return <figure class="i-route-wind" role="img" aria-label={summary}><div aria-hidden="true">{some.map((p) => <span key={p.from} data-is={p.is} style={{ '--w': (p.to - p.from) / all }}><span><svg viewBox="0 0 24 24" style={{ rotate: `${Math.round(p.turn)}deg`, '--hard': Math.min(1, p.speed / 40) }}><path d="M4 12h15m-6-6 6 6-6 6" /></svg><b>{WIND[p.is]}</b></span></span>)}</div></figure>;
}

const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); }, clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, QUARTER = 15;
/** When to set off, in quarter hours. Times are 'HH:MM', and it says its own. `mark`: one worth finding again: 'The ride's time'. */
export function StartSlider({ label, value, first, last, onChange, mark, disabled }: { label: string; value: string; first: string; last: string; onChange: (at: string) => void; mark?: { at: string; label: string }; disabled?: boolean }) {
  const id = useId(), lo = Math.ceil(mins(first) / QUARTER) * QUARTER, hi = Math.max(lo, Math.floor(mins(last) / QUARTER) * QUARTER), at = Math.max(lo, Math.min(hi, mins(value))), m = mark && mins(mark.at), there = m !== undefined && m >= lo && m <= hi, along = (x: number) => hi > lo ? (x - lo) / (hi - lo) : 0;
  return <div class="i-route-start"><div><label for={id}>{label}</label><output for={id}>{clock(at)}</output></div>
    <div class="i-route-slide" style={{ '--m': there ? along(m) : undefined }}><input id={id} type="range" min={lo} max={hi} step={QUARTER} value={at} disabled={disabled} aria-valuetext={`${clock(at)}${mark && m === at ? `, ${mark.label.charAt(0).toLowerCase()}${mark.label.slice(1)}` : ''}`} onInput={(e) => onChange(clock(Number(e.currentTarget.value)))}
      // (an hour at a time by Page Up and Page Down, whatever the browser's own idea of a page is)
      onKeyDown={(e) => { const by = { PageUp: 60, PageDown: -60 }[e.key]; if (!by) return; e.preventDefault(); const to = Math.max(lo, Math.min(hi, at + by)); if (to !== at) onChange(clock(to)); }} />{there && <i aria-hidden="true" />}</div>
    <div aria-hidden="true"><span>{clock(lo)}</span><span>{clock(hi)}</span></div>{mark && there && <Line><Button kind="plain" glyph="clock" disabled={disabled || m === at} onClick={() => onChange(mark.at)}>{`${mark.label}, ${mark.at}`}</Button></Line>}</div>;
}
