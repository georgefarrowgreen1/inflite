// Messages and the box they're written in, a small chart, and where a first-generation app is put. The frame draws none of these, so, like cards.tsx, they come
// with the first screen that has one.
import type { ComponentChildren, TargetedClipboardEvent, TargetedDragEvent, TargetedKeyboardEvent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { RoundButton, typedIn } from './base.tsx';

type Kids = { children?: ComponentChildren };

export const Thread = ({ children, label }: Kids & { label: string }) => <div class="i-thread" role="log" aria-label={label}>{children}</div>;
export const DayMark = ({ children }: Kids) => <span class="i-day-mark">{children}</span>;
export const Message = ({ mine, who, children, foot }: Kids & { mine?: boolean; who?: string; foot?: ComponentChildren }) => <div class="i-msg" data-me={mine || undefined}><span class="i-sr">{mine ? 'You' : who}: </span>{children}{foot && <small>{foot}</small>}</div>;
/** One box that takes words: Ask, a chat, a reply. Enter sends; Shift+Enter makes a line. */
export interface SayProps { label: string; placeholder?: string; value: string; onInput: (v: string) => void; onSend: () => void; busy?: boolean; start?: ComponentChildren; end?: ComponentChildren; dock?: boolean; /** something else on the screen is the next step: that has the lime */ quiet?: boolean; /** what's typed is written down as it's typed */ kept?: boolean;
  /** there's something to send besides words, such as a photo */ ready?: boolean; /** in place of Send: a button that also sends later, say */ sendEnd?: ComponentChildren;
  /** hears a key first. What gives back true has dealt with it, and what Enter does here isn't done: on a phone it makes a line */ onKeyDown?: (e: TargetedKeyboardEvent<HTMLTextAreaElement>) => unknown;
  onPaste?: (e: TargetedClipboardEvent<HTMLTextAreaElement>) => void; /** files let go of over it. The browser is kept from opening them itself */ onDrop?: (e: TargetedDragEvent<HTMLFormElement>) => void }
export function Say({ label, placeholder, value, onInput, onSend, busy, start, end, dock, quiet, kept, ready, sendEnd, onKeyDown, onPaste, onDrop }: SayProps) {
  const [over, set] = useState(false), can = !busy && (ready || !!value.trim()), files = (e: TargetedDragEvent<HTMLFormElement>) => !!onDrop && !!e.dataTransfer?.types.includes('Files');
  return <form class={dock ? 'i-say i-say-dock' : 'i-say'} data-over={over || undefined} onSubmit={(e) => { e.preventDefault(); if (can) onSend(); }}
    onDragOver={(e) => { if (files(e)) { e.preventDefault(); e.dataTransfer!.dropEffect = 'copy'; set(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) set(false); }} onDrop={(e) => { if (files(e)) { e.preventDefault(); set(false); onDrop!(e); } }}>{start}
    <textarea rows={1} aria-label={label} placeholder={placeholder} value={value} data-kept={kept || undefined} onInput={(e) => { typedIn(e); onInput(e.currentTarget.value); }} onPaste={onPaste} onKeyDown={(e) => { if (onKeyDown?.(e) === true || e.defaultPrevented) return; if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />{end}{sendEnd ?? <RoundButton glyph="send" label="Send" type="submit" kind={quiet ? undefined : 'go'} disabled={!can} />}</form>;
}

/** A small line or bar chart that says itself in words. `points` are drawn evenly from left to right. */
export function Chart({ kind = 'line', points, labels, summary, height = 120, tone, min, format = (n) => String(Math.round(n)) }: { kind?: 'line' | 'bar'; points: number[]; labels?: string[]; summary: string; height?: number; tone?: 'ink'; min?: number; format?: (n: number) => string }) {
  if (!points.length) return null;
  const W = 600, H = 100, hi = Math.max(...points), lo = Math.min(min ?? (kind === 'bar' ? 0 : Math.min(...points)), hi), span = hi - lo || 1, step = W / points.length;
  const x = (i: number) => points.length === 1 ? W / 2 : i * W / (points.length - 1), y = (v: number) => H - (v - lo) / span * H;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p).toFixed(1)}`).join('');
  return <figure class="i-chart" role="img" aria-label={summary} style={{ '--h': `${height}px` }}><figcaption aria-hidden="true"><span>{format(hi)}</span></figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"><path data-part="grid" d={`M0 ${H}H${W}`} />{kind === 'bar' ? points.map((p, i) => <rect key={i} data-part="bar" data-tone={tone} x={(i + .18) * step} width={step * .64} y={y(p)} height={Math.max(0, H - y(p))} />) : <><path data-part="area" d={`${line}L${x(points.length - 1)} ${H}L${x(0)} ${H}Z`} /><path data-part="line" d={line} /></>}</svg>
    {labels && <figcaption aria-hidden="true">{labels.map((l, i) => <span key={i}>{l}</span>)}</figcaption>}</figure>;
}
/** Where a first-generation app is mounted while it moves across. */
export const Host = ({ inner }: { inner: (el: HTMLElement) => void | (() => void) }) => { const ref = useRef<HTMLDivElement>(null); useEffect(() => inner(ref.current!), []); return <div class="i-host" ref={ref} />; };
