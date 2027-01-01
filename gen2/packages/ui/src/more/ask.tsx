// Ask: a conversation that follows what's new, and a place that takes the cursor when what was in it has changed.
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Orb } from '../base.tsx';
import { AskSky } from './ask-sky.tsx';
import { Typed } from './lakeside.tsx';

type Kids = { children?: ComponentChildren };
/** What's been asked and what came of it. `last` changes when there's something new to see, which is then brought above the box. */
export function AskThread({ label, last, children }: Kids & { label: string; last: string }) {
  const foot = useRef<HTMLDivElement>(null), was = useRef(last);
  useEffect(() => { if (was.current === last) return; was.current = last; foot.current?.scrollIntoView({ block: 'end' }); }, [last]);
  // (a map comes after what's said about it, and is followed too, until they've moved the page themselves)
  const box = useRef<HTMLDivElement>(null), follows = useRef(false); useEffect(() => { follows.current = foot.current !== null && was.current !== first.current; }, [last]); const first = useRef(last);
  useEffect(() => { const el = box.current; if (!el) return; const stop = () => { follows.current = false; }, seen = new ResizeObserver(() => { if (follows.current) foot.current?.scrollIntoView({ block: 'end' }); }); seen.observe(el); for (const x of ['wheel', 'touchmove', 'pointerdown'] as const) addEventListener(x, stop, { passive: true }); return () => { seen.disconnect(); for (const x of ['wheel', 'touchmove', 'pointerdown'] as const) removeEventListener(x, stop); }; }, []);
  return <div class="i-thread i-ask-thread" ref={box} role="log" aria-label={label}>{children}<div class="i-ask-foot" ref={foot} /></div>;
}
/** One answer. When `now` changes its buttons have gone with what they did, so the cursor comes here, by the time that's seen, and it's read out. */
export function AskTurn({ now = '', label, asked, children }: Kids & { now?: string; label: string; /** it's drawn because of what was just pressed, so it's read out from the start */ asked?: boolean }) {
  const box = useRef<HTMLDivElement>(null), was = useRef(asked ? null : now);
  useLayoutEffect(() => { if (was.current === now) return; was.current = now; const at = document.activeElement; if (!at || at === document.body || box.current?.contains(at)) box.current?.focus({ preventScroll: true }); }, [now]);
  return <div class="i-ask-turn" ref={box} tabIndex={-1} role="group" aria-label={label}>{children}</div>;
}
/** All of it. `open`: nothing's been asked yet, so it fills the screen, with the orb in the middle and the box at the foot. */
export const AskRoom = ({ open, children }: Kids & { open?: boolean }) => <div class="i-ask-room" data-open={open || undefined}>{children}</div>;
/** The orb over it. */
export const AskHead = ({ children }: Kids) => <div class="i-ask-head">{children}</div>;
/** What could be asked, typed out one after another. Pressed, it's that one that's asked. */
export function AskTry({ lines, onAsk }: { lines: string[]; onAsk: (line: string) => void }) { const [line, set] = useState(lines[0] ?? ''); return <button type="button" class="i-ask-try" onClick={() => onAsk(line)}><span class="i-sr">Ask: {line}</span><Typed lines={lines} onLine={set} /></button>; }
/** Holds the box at the foot, with what scrolls behind it hidden rather than showing through beside the dock. */
/** What's to be asked of other people, as they'll see it: what it is, the question, and each time on a line of its own. */
export const AskTimes = ({ title, times, children }: { title: string; times: string[]; children?: ComponentChildren }) => <section class="i-card i-ask-times"><h2>{title}</h2>{children && <p>{children}</p>}<ul role="list">{times.map((t) => <li key={t}>{t}</li>)}</ul></section>;
export const AskBox = ({ children }: Kids) => <div class="i-ask-box">{children}</div>;

/** A few letters of what's said that can be pressed, or held, to see where they're from. `put`: them, as they are there. `in`: the answer, or the line under it. `heard`: what it's called by whoever hears it. */
export interface AskHold { id: string; put: string; in: 'title' | 'says'; heard: string }
/** How long it's held before it opens, in ms: what an iPhone takes. */
const HELD = 450;
/** One of them, where it is in the sentence. It's in the same letters as the rest of it and wraps as they do, which a button of the browser's own can't. */
function Figure({ of, on, controls, onHold }: { of: AskHold; on: boolean; controls: string; onHold: (id: string | null) => void }) {
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), at = useRef<[number, number] | undefined>(undefined), held = useRef(false), stop = () => { clearTimeout(t.current); at.current = undefined; }, press = () => onHold(on ? null : of.id); useEffect(() => stop, []);
  return <span class="i-ask-held" role="button" tabIndex={0} aria-label={of.heard} aria-expanded={on} aria-controls={on ? controls : undefined}
    onKeyDown={(e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (!e.repeat) press(); }}
    // (held, it's open before they've let go, and letting go isn't a press that shuts it again. Moved, they're only scrolling)
    onPointerDown={(e) => { held.current = false; stop(); if (e.pointerType === 'mouse' || on) return; at.current = [e.clientX, e.clientY]; t.current = setTimeout(() => { held.current = true; onHold(of.id); }, HELD); }} onPointerMove={(e) => { if (at.current && Math.hypot(e.clientX - at.current[0], e.clientY - at.current[1]) > 10) stop(); }} onPointerUp={stop} onPointerCancel={stop}
    onContextMenu={(e) => { if (held.current || at.current) e.preventDefault(); }} onClick={() => { if (held.current) { held.current = false; return; } press(); }}>{of.put}</span>;
}
/** What Ask says back: its first sentence is the answer, in large, and whatever else there is comes under it, quietly. `holds`: what in it can be held, in the order they're read, `held` the one that is, and `from` what that opens (AskFrom). */
export function AskSaid({ children: text, detail, foot, holds, held, from, onHold }: { children: string; detail?: string; foot?: string; holds?: readonly AskHold[]; held?: string | null; from?: ComponentChildren; onHold?: (id: string | null) => void }) {
  const all = text.split(/(?<=[^A-Z][.?!])\s+(?=[\p{Lu}“£$€\d])/u), first = all[0]!, rest = all.slice(1).join(' '), box = useRef<HTMLDivElement>(null), id = useId(), left = { title: holds?.filter((h) => h.in === 'title') ?? [], says: holds?.filter((h) => h.in === 'says') ?? [] };
  // (each is looked for from where the last one ended, and one that isn't there is words like the rest)
  const drawn = (line: string, of: AskHold[]): ComponentChildren => { if (!onHold || !of.length) return line; const out: ComponentChildren[] = []; let at = 0; while (of.length) { const i = line.indexOf(of[0]!.put, at); if (i < 0) break; const h = of.shift()!; out.push(line.slice(at, i), <Figure key={h.id} of={h} on={h.id === held} controls={id} onHold={onHold} />); at = i + h.put.length; } return at ? [...out, line.slice(at)] : line; };
  const shut = (e: KeyboardEvent) => { if (e.key !== 'Escape' || !held) return; e.stopPropagation(); box.current?.querySelector<HTMLElement>('.i-ask-held[aria-expanded="true"]')?.focus({ preventScroll: true }); onHold?.(null); };
  return <div class="i-ask-said" data-long={first.length > 72 || undefined} ref={box} onKeyDown={onHold && shut}><span class="i-sr">Ask: </span><p>{drawn(first, left.title)}</p>{rest && <p>{drawn(rest, left.title)}</p>}{detail && <p>{drawn(detail, left.says)}</p>}{held && from && <div id={id} role="group" aria-label={holds?.find((h) => h.id === held)?.heard}>{from}</div>}{foot && <small>{foot}</small>}</div>;
}
/** One step of where a figure's from. `gap`: minutes to the next, for how far apart they are. `on`: the one that was held. */
export interface AskStep { id: string; time?: string; title: string; detail?: string; gap?: number; on?: true }
/** Under what's said, where a figure on it is from: the day down a thin line, as far apart as it is, with that figure the only one that's lit. `says`: what's left over. `children`: the way to what it comes down to. */
export const AskFrom = ({ steps, says, children }: Kids & { steps: readonly AskStep[]; says?: string }) => <div class="i-card i-ask-from"><ol role="list" data-timed={steps.some((x) => x.time) || undefined}>{steps.map((x) => <li key={x.id} aria-current={x.on ? 'true' : undefined} style={x.gap ? { '--gap': `${Math.round(Math.min(56, Math.max(14, 4.2 * Math.sqrt(x.gap))))}px` } : undefined}>{x.time && <b>{x.time}</b>}<span><b>{x.title}</b>{x.detail && <small>{x.detail}</small>}</span></li>)}</ol>{says && <p>{says}</p>}{children && <div class="i-acts">{children}</div>}</div>;
/** It's thinking: the orb, small, where the answer will be. */
export const AskThinks = ({ children, end }: Kids & { end?: ComponentChildren }) => <div class="i-ask-thinks"><Orb size="medium" busy /><span aria-live="polite">{children}</span>{end}</div>;
/** What can be said next, to press. Short ones are side by side, and ones with more to say are a list. */
export const AskPicks = ({ items, onPick }: { items: { label: string; detail?: string; as: string }[]; onPick: (as: string) => void }) => <div class="i-ask-picks" data-rows={items.some((x) => (x.label + (x.detail ?? '')).length > 30) || undefined}>{items.map((x) => <button key={x.as} type="button" onClick={() => onPick(x.as)}><b>{x.label}</b>{x.detail && <small>{x.detail}</small>}</button>)}</div>;

/* ---- a day to look at, in an answer ---- */
/** Minutes are of the day. `hours`: how much rain, 0 to 1, with all of it in words; `blocks`: what's in the day, by what it means to the answer. */
export interface RibbonDay { name: string; rise: number; set: number; now?: number; hours?: { at: number; tall: number; say: string }[]; blocks?: { from: number; to: number; title: string; is: 'busy' | 'free' | 'best' }[] }
/** A day as its light goes, from `from` to `to`, with the rain that's falling in it and what's in the way. One is tall, and says each hour as a finger, a pointer or the arrow keys come to it; several are a row each. */
export function AskRibbon({ src, label, from, to, days, foot }: { /** the lake, in a day's lights */ src?: string; label: string; from: number; to: number; days: RibbonDay[]; /** in words, until an hour's picked */ foot?: string }) {
  const one = days.length === 1 ? days[0]! : null, all = to - from, at = (m: number) => Math.min(100, Math.max(0, (m - from) / all * 100)), hours = one?.hours?.filter((h) => h.at >= from && h.at < to) ?? [], [on, pick] = useState<number | null>(null), hour = on === null ? undefined : hours[on], marks = Array.from({ length: Math.floor(all / 180) + 1 }, (_, i) => Math.ceil(from / 180) * 180 + i * 180).filter((m) => m <= to), clock = (m: number) => String(Math.floor(m / 60) % 24).padStart(2, '0');
  return <div class="i-ribbon" data-one={!!one || undefined} role={hours.length ? 'group' : 'img'} aria-label={label}>
    <div class="i-ribbon-days">{days.map((d) => <div key={d.name} class="i-ribbon-day">{!one && <b aria-hidden="true">{d.name}</b>}<div class="i-ribbon-light">
      <AskSky src={src} d={d} hours={one ? hours : d.hours?.filter((h) => h.at >= from && h.at < to) ?? []} from={from} to={to} tall={!!one} on={hour} />
      {d.blocks?.map((b) => { const w = at(b.to) - at(b.from); return w > 0 && <span key={`${b.is}${b.from}`} data-is={b.is} style={{ insetInlineStart: `${at(b.from)}%`, width: `${w}%` }} aria-hidden="true">{one && b.title && <b>{b.title}</b>}</span>; })}
      {!one && !!d.blocks?.length && d.now !== undefined && d.now > from && d.now < to && <em style={{ insetInlineStart: `${at(d.now)}%` }} aria-hidden="true" />}
      {hours.length > 0 && <input type="range" min={0} max={hours.length - 1} value={on ?? 0} aria-label="Hour" aria-valuetext={(hour ?? hours[0]!).say} onInput={(e) => pick(Number(e.currentTarget.value))} onPointerMove={(e) => { if (e.pointerType !== 'mouse') return; const box = e.currentTarget.getBoundingClientRect(), m = from + (e.clientX - box.left) / box.width * all, i = hours.findIndex((h) => m >= h.at && m < h.at + 60); if (i >= 0) pick(i); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') pick(null); }} onBlur={() => pick(null)} />}
    </div></div>)}</div>
    <div class="i-ribbon-clock" aria-hidden="true">{marks.map((m) => <span key={m} data-end={m === from ? 'from' : m === to ? 'to' : undefined} style={{ insetInlineStart: `${at(m)}%` }}>{clock(m)}</span>)}</div>
    {(foot || hours.length > 0) && <p aria-hidden="true">{hour?.say ?? foot ?? ' '}</p>}
  </div>;
}
/** Days or weeks as bars, each with its name over it where it has one. `part`: how tall, 0 to 1. Blank is done; `next`: still to do; `pale`: not over, or not come; `missed`: an outline. `label` says it all in words. */
export const AskBars = ({ bars, label }: { bars: { part: number; name?: string; is?: 'next' | 'pale' | 'missed' }[]; label: string }) =>
  <div class="i-ask-bars" role="img" aria-label={label}>{bars.map((b, i) => <span key={i}>{b.name && <small>{b.name}</small>}<i data-is={b.is} style={{ '--part': Math.min(1, Math.max(0, b.part)) }} /></span>)}</div>;
