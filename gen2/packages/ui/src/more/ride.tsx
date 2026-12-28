// What's read and pressed while riding: large, few, and the same for a real road and Astra's.
import type { ComponentChildren, RefObject, TargetedKeyboardEvent, TargetedPointerEvent } from 'preact';
import { toChildArray } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../base.tsx';
import { Sheet } from '../patterns.tsx';
import type { Effort } from './training.tsx';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Whether something has more in it than it can show, so that a keyboard can reach it to scroll. */
function useOver(ref: RefObject<HTMLElement | null>, there = true): 0 | undefined {
  const [over, set] = useState(false); useEffect(() => { const el = ref.current; if (!el) return; const see = () => set(el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)); see(); const o = new ResizeObserver(see); o.observe(el); for (const c of el.children) o.observe(c); return () => o.disconnect(); }, [there]); return over ? 0 : undefined;
}

/* ---- readings ---- */
/** `value` as it's shown, "–" when there's nothing to say, and `said` in words: "148 beats a minute", "No heart rate". It never says itself: it changes all the time. */
export interface RideReading { value: string; unit: string; said: string }
/** (how wide a value is, near enough, in figures: it's made smaller only when it wouldn't fit) */
const across = (v: string) => Math.max(2, [...v].reduce((n, c) => n + (/[:.,’' ]/.test(c) ? .45 : 1), 0));
export const Reading = ({ value, unit, said, size }: RideReading & { size: 'main' | 'cell' }) => <div class="i-ride-read" data-size={size} data-none={value === '–' || undefined} style={{ '--n': across(value) }}><b class="i-ride-n" aria-hidden="true">{value}</b><span aria-hidden="true">{unit}</span><span class="i-sr">{said}</span></div>;

/** One page at a time: swiped, or turned by the dots or the arrow keys. */
export function Pages({ label, at, onAt, children }: { label: string; at: number; onAt: (at: number) => void; children?: ComponentChildren }) {
  const all = toChildArray(children), n = all.length, i = Math.min(Math.max(0, at), n - 1), box = useRef<HTMLDivElement>(null), dots = useRef<HTMLDivElement>(null), due = useRef<ReturnType<typeof setTimeout>>(undefined), aim = useRef<number | null>(null), tell = useRef(onAt), was = useRef(i); tell.current = onAt;
  useLayoutEffect(() => { const el = box.current; if (!el) return; const left = i * el.clientWidth; /* (one that was asked for a moment ago may not have moved yet) */ if (aim.current !== null || Math.abs(el.scrollLeft - left) > 1) { clearTimeout(due.current); aim.current = i; el.scrollTo({ left, behavior: was.current === i || still() ? 'instant' : 'smooth' }); } was.current = i; }, [i, n]);
  // (turned on its side, a page is another width, and the one that was open still is)
  useEffect(() => { const el = box.current; if (!el) return; const o = new ResizeObserver(() => el.scrollTo({ left: was.current * el.clientWidth, behavior: 'instant' })); o.observe(el); return () => { o.disconnect(); clearTimeout(due.current); }; }, [n > 1]);
  // (once it has stopped, where it stopped is the page that's open: unless it was on its way to one that was asked for, and was held up)
  const mine = () => { aim.current = null; }, rest = () => { const el = box.current; if (!el?.clientWidth) return; const k = Math.round(el.scrollLeft / el.clientWidth), to = aim.current; aim.current = null; if (to !== null && k !== to) el.scrollTo({ left: to * el.clientWidth, behavior: 'instant' }); else if (k !== was.current) tell.current(k); };
  if (n < 2) return <>{children}</>;
  const go = (to: number) => { const k = Math.min(n - 1, Math.max(0, to)); if (k !== i) onAt(k); return k; }, key = (e: TargetedKeyboardEvent<HTMLElement>) => { const d = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key]; if (d === undefined) return; e.preventDefault(); const k = go(d); if (dots.current!.contains(e.target as Node)) (dots.current!.children[k] as HTMLElement).focus(); };
  return <section class="i-ride-pages" aria-label={label}><div ref={box} tabIndex={0} role="group" aria-label={label} onKeyDown={(e) => { if (e.target === e.currentTarget) key(e); }} onPointerDown={mine} onWheel={mine} onScroll={() => { clearTimeout(due.current); due.current = setTimeout(rest, 120); }}>{all.map((c, k) => <div key={k} inert={k !== i}>{c}</div>)}</div>
    <div class="i-ride-dots" ref={dots} role="group" aria-label={`${label}, pages`} onKeyDown={key}>{all.map((_, k) => <button type="button" key={k} aria-label={`Page ${k + 1} of ${n}`} aria-current={k === i ? 'true' : undefined} onClick={() => go(k)} />)}</div><p class="i-sr" role="status">{`Page ${i + 1} of ${n}`}</p></section>;
}
const Cells = ({ all }: { all: RideReading[] }) => <ul class="i-ride-cells">{all.map((r, i) => <li class="i-ride-cell" key={i}><Reading {...r} size="cell" /></li>)}</ul>;

/* ---- the screen ---- */
/** The step of a session that's on now. `shape` is the whole session drawn small, with where they are in it. */
export interface RideStep { said: string; detail?: string; left: string; next?: string; shape?: ComponentChildren }
/**
 * Everything while riding. One reading is large, the rest are cells (a list of lists is pages of them), and `side` is a map, a line or what can be chosen next.
 * `note` is one thing they should know, over the readings until it's dealt with. `late`: nothing new has come for a few seconds, so the readings go quiet. `locked`: what's beside them can't
 * be pressed by accident. `dim`: only readings, on black; any touch is `onWake`. `told` is said aloud when it changes: each kilometre, once.
 */
export function RideScreen({ label, top, note, main, cells, step, side, foot, dim, late, locked, onWake, told }: { label: string; top: ComponentChildren; note?: ComponentChildren; main: RideReading; cells: RideReading[] | RideReading[][]; step?: RideStep; side?: ComponentChildren; foot: ComponentChildren; dim?: boolean; late?: boolean; locked?: boolean; onWake?: () => void; told?: string }) {
  const [at, set] = useState(0), all = useRef<HTMLDivElement>(null), figs = useRef<HTMLDivElement>(null), by = useRef<HTMLDivElement>(null), wake = useRef<HTMLButtonElement>(null), waking = useRef<ReturnType<typeof setTimeout>>(undefined), a = useOver(all), b = useOver(figs), c = useOver(by, !dim && !!side), many = Array.isArray(cells[0]) ? cells as RideReading[][] : null;
  useEffect(() => { if (dim) wake.current?.focus({ preventScroll: true }); return () => clearTimeout(waking.current); }, [dim]);
  // (a tap is a press, and what's under it only comes once that's over. A finger that slid or stayed ends in no press, so that's waited for, then made up for)
  const touched = () => { clearTimeout(waking.current); waking.current = setTimeout(() => onWake?.(), 300); };
  return <div class="i-ride" data-dim={dim || undefined} data-late={late || undefined}><h1 class="i-sr">{label}</h1>{!dim && <div class="i-ride-head"><div class="i-ride-top">{top}</div>{note}</div>}
    <div class="i-ride-in" ref={all} tabIndex={a} role={a === 0 ? 'group' : undefined} aria-label={a === 0 ? 'Readings' : undefined}><div class="i-ride-figs" ref={figs} tabIndex={b} role={b === 0 ? 'group' : undefined} aria-label={b === 0 ? 'Readings' : undefined}>
      <div class="i-ride-now">{step && <div class="i-ride-step">{step.detail && <small>{step.detail}</small>}<p>{step.said}</p></div>}<Reading {...main} size="main" />{step && !dim && step.shape && <div class="i-ride-shape">{step.shape}</div>}{step && <p class="i-ride-left"><b>{step.left}</b>{!dim && step.next && <span>{step.next}</span>}</p>}</div>
      {many ? <Pages label="More readings" at={at} onAt={set}>{many.map((c, i) => <Cells key={i} all={c} />)}</Pages> : cells.length > 0 && <Cells all={cells as RideReading[]} />}</div>{!dim && side && <div class="i-ride-side" inert={locked} ref={by} tabIndex={c} role={c === 0 ? 'group' : undefined} aria-label={c === 0 ? 'The way' : undefined}>{side}</div>}</div>
    {!dim && <div class="i-ride-foot">{foot}</div>}{dim && onWake && <button type="button" class="i-ride-wake" ref={wake} aria-label="Show everything again" onClick={onWake} onPointerUp={touched} onPointerCancel={touched} onContextMenu={(e) => e.preventDefault()} />}<p class="i-sr" role="status">{told}</p></div>;
}

/** Before a ride and after it: what's decided, with what goes beside it in a second column where there's room for one, and what's pressed always at its foot, where it is while riding. */
export const RidePage = ({ title, detail, back, children, side, foot }: { title: string; detail?: ComponentChildren; /** a round button: the way out of it */ back?: ComponentChildren; children?: ComponentChildren; side?: ComponentChildren; foot: ComponentChildren }) => <div class="i-ride-page"><header>{back}<div><h1>{title}</h1>{detail && <p>{detail}</p>}</div></header>
  <div class="i-ride-cols" data-two={side ? true : undefined}><div class="i-stack">{children}</div>{side && <div class="i-stack">{side}</div>}</div><div class="i-ride-foot">{foot}</div></div>;

/* ---- what's pressed ---- */
/**
 * Something that mustn't happen by accident: it's done once it has been held for `ms`, and says `held` meanwhile. From a keyboard, or
 * pressed briefly a second time (which is how a screen reader presses), it asks `ask` instead.
 */
export function HoldButton({ label, held, onDone, ms = 1000, ask, yes, no = 'Not yet' }: { label: string; held: string; onDone: () => void; ms?: number; /** the question, whole, and its answers: "Finish the ride?", "Finish" */ ask: string; yes: string; no?: string }) {
  const [on, set] = useState(false), [asking, askNow] = useState(false), [short, hint] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined), forget = useRef<ReturnType<typeof setTimeout>>(undefined), did = useRef(false), done = useRef(onDone); done.current = onDone;
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(forget.current); }, []);
  const stop = () => { clearTimeout(timer.current); set(false); }, start = (e: TargetedPointerEvent<HTMLButtonElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); did.current = false; set(true); clearTimeout(timer.current); timer.current = setTimeout(() => { did.current = true; set(false); hint(false); done.current(); }, ms); };
  return <><button type="button" class="i-btn i-ride-hold" data-on={on || undefined} style={{ '--ms': `${ms}ms` }} onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onContextMenu={(e) => e.preventDefault()}
    onClick={(e) => { const over = did.current; did.current = false; if (over && e.detail) return; if (!e.detail || short) { hint(false); askNow(true); return; } hint(true); clearTimeout(forget.current); forget.current = setTimeout(() => hint(false), 4000); }}><span>{on || short ? held : label}</span></button>
    {asking && <Sheet title={ask} onClose={() => askNow(false)} footer={<><Button onClick={() => askNow(false)}>{no}</Button><Button kind="go" onClick={() => { askNow(false); onDone(); }}>{yes}</Button></>} />}</>;
}
/** On every other screen while it's recording: how it's going, and the way back to it. */
export const RecordBar = ({ said, href, paused }: { said: string; href: string; paused?: boolean }) => <a class="i-ride-bar" href={href} data-paused={paused || undefined}><i aria-hidden="true" /><span>{said}</span><b>Open</b></a>;

let drawn: boolean | undefined;
/** Whether a world can be drawn on this device at all (WebGL2). Looked at once, and what was made to look with is given back. */
export function canDraw(): boolean { if (drawn === undefined) try { const gl = document.createElement('canvas').getContext('webgl2'); drawn = !!gl; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { drawn = false; } return drawn; }

/** A way in to somewhere, with its picture behind the words. On navy in both themes, so they always read. */
export function Door({ src, title, detail, actions }: { src?: string; title: string; detail?: ComponentChildren; actions?: ComponentChildren }) {
  const [bad, set] = useState<string>(); // (which didn't come: another might)
  return <section class="i-ride-door">{src && src !== bad && <img src={src} alt="" onError={() => set(src)} />}<div class="i-ride-door-in"><h2>{title}</h2>{detail && <p>{detail}</p>}{actions && <div class="i-acts">{actions}</div>}</div></section>;
}

/** The road to come, from where they are at the left. `length` and `climb` are written beside it, `said` is all of it in words, and a `level` colours how steep it is from there. */
export function ClimbAhead({ points, length, climb, said }: { points: { at: number; height: number; level?: Effort }[]; length: string; climb: string; said: string }) {
  const a = points[0], z = points.at(-1), far = a && z ? z.at - a.at : 0, hs = points.map((p) => p.height), lo = Math.min(...hs), up = Math.max(...hs) - lo;
  // (a road that's nearly flat isn't drawn as a mountain: the picture is never less than a sixteenth as tall as it's long)
  const tall = Math.max(up, far / 16, 1), x = (p: { at: number }) => ((p.at - a!.at) / far * 100).toFixed(2), y = (p: { height: number }) => (92 - (p.height - lo) / tall * 84).toFixed(2);
  return <figure class="i-ride-climb"><p aria-hidden="true"><b>{climb}</b><span>{length}</span></p>{far > 0 && <div role="img" aria-label={said}><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{points.slice(1).map((p, i) => <path key={i} data-part="ground" data-level={points[i]!.level} d={`M${x(points[i]!)} 100V${y(points[i]!)}L${x(p)} ${y(p)}V100Z`} />)}<path data-part="line" d={points.map((p, i) => `${i ? 'L' : 'M'}${x(p)} ${y(p)}`).join('')} /></svg><i style={{ '--y': `${y(a!)}%` }} /></div>}{!(far > 0) && <span class="i-sr">{said}</span>}</figure>;
}

/* ---- who's where ---- */
export const placed = (n: number): string => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/** `colour` is a side's or a jersey's, and `note` says which it is. No `place`: they haven't one. */
export interface Standing { id: string; place: number | null; colour?: 'red' | 'blue' | 'teal' | 'violet' | 'amber' | 'slate' | 'green' | 'navy'; name: string; gap: string; note?: string }
/** The order they're in. Someone who moves up is seen to, and it's read out only when it's `you`. */
export function Standings({ rows, you }: { rows: Standing[]; you?: string }) {
  const list = useRef<HTMLOListElement>(null), tops = useRef(new Map<string, number>()), mine = rows.find((r) => r.id === you)?.place ?? null, had = useRef(mine), [told, tell] = useState('');
  useLayoutEffect(() => {
    const now = new Map<string, number>(), calm = parseFloat(getComputedStyle(list.current!).getPropertyValue('--calm')) * 1000 || 0;
    for (const li of list.current!.children as unknown as HTMLElement[]) { const id = li.dataset.id!, was = tops.current.get(id), top = li.offsetTop; now.set(id, top); if (was !== undefined && was !== top && calm && !still()) li.animate([{ translate: `0 ${was - top}px` }, { translate: '0 0' }], { duration: calm, easing: 'ease-out' }); } tops.current = now;
  });
  useEffect(() => { if (mine !== had.current && mine !== null) tell(`You’re ${placed(mine)}`); had.current = mine; }, [mine]);
  return <div class="i-ride-order"><ol class="i-ls" ref={list}>{rows.map((r) => <li key={r.id} class="i-li" data-id={r.id} data-on={r.id === you || undefined}><span class="i-ride-place">{r.place ?? '–'}</span>{r.colour && <i style={{ '--hue': `var(--hue-${r.colour})` }} aria-hidden="true" />}<div class="i-li-b"><b>{r.name}{r.id === you && <span class="i-sr"> (you)</span>}</b>{r.note && <p>{r.note}</p>}</div><div class="i-li-end">{r.gap}</div></li>)}</ol><p class="i-sr" role="status">{told}</p></div>;
}
