// What someone has, as a view over water: the land is what's invested, and its ridge is what that has been worth, up to today; the water in
// front of it is what's in their accounts. Then what's coming up, by day, and the few figures that are worth a glance.
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { Hidden } from '../base.tsx'; import { Glyph, type GlyphName } from '../glyphs.tsx';
import { Move } from './chart.tsx';

type Kids = { children?: ComponentChildren }; const share = (n: number) => Math.max(0, Math.min(1, n));

/* ---- drawing ---- */
const WIDE = 400, TALL = 200, END = 372, r = (n: number) => +n.toFixed(1); type At = [x: number, y: number];
/** A line through all of them that never goes above or below what's there. */
function through(p: At[]): string {
  const m = p.map((_, i) => { const a = p[i - 1], b = p[i]!, c = p[i + 1]; if (!a || !c) { const [f, t] = a ? [a, b] : [b, c!]; return (t[1] - f[1]) / (t[0] - f[0]); } const d = (b[1] - a[1]) / (b[0] - a[0]), e = (c[1] - b[1]) / (c[0] - b[0]); return d * e <= 0 ? 0 : 2 * d * e / (d + e); });
  return p.map(([x, y], i) => { if (!i) return `M${r(x)} ${r(y)}`; const [a, b] = p[i - 1]!, w = (x - a) / 3; return `C${r(a + w)} ${r(b + m[i - 1]! * w)} ${r(x - w)} ${r(y - m[i]! * w)} ${r(x)} ${r(y)}`; }).join('');
}
/** At most `most` of them, evenly, and always the last. */
const some = <T,>(all: T[], most: number) => { const step = Math.max(1, Math.ceil(all.length / most)); return all.filter((_, i) => (all.length - 1 - i) % step === 0); };
/** Where each is, the lowest a little over the water and the highest a little under the sky. */
function ridgeOf(values: number[]): At[] { const lo = Math.min(...values), hi = Math.max(...values), flat = hi - lo < hi * .002; return values.map((v, i) => [i / (values.length - 1) * END, flat ? 84 : 118 - (v - lo) / (hi - lo) * 84]); }
/** Hills that are only there to be looked at: the land's shape as well, where there's nothing to say how it has gone. */
const FAR = `M0 92C40 74 62 52 96 58S150 96 186 84S246 34 288 44S350 88 ${WIDE} 70V${TALL}H0Z`, NEARER = `M0 128C46 100 84 112 124 122S206 82 252 96S338 138 ${WIDE} 108V${TALL}H0Z`, SHORE = `M0 128C52 100 96 86 148 98S236 138 282 122S356 84 ${WIDE} 96V${TALL}H0Z`, FOLD = `M0 168C60 140 118 150 176 160S290 122 ${WIDE} 150V${TALL}H0Z`;
/** A few pines on the shore, each its middle, how tall it is and how wide. */
const PINES = ([[14, 26, 13], [27, 38, 17], [41, 30, 14], [61, 22, 11], [79, 44, 19], [95, 33, 15], [108, 24, 12], [119, 36, 16]] as const).map(([x, tall, wide]) => [0, 1, 2].map((k) => { const top = 48 - tall + k * tall * .27, half = wide / 2 * (.55 + k * .225); return `M${x} ${r(top)}L${r(x + half)} ${r(top + tall * .44)}H${r(x - half)}Z`; }).join('')).join('');

/* ---- the view ---- */
export type ViewLight = 'dawn' | 'day' | 'dusk' | 'night';
export interface Part { name: string; /** not said when it's all there is */ value?: string; href: string; detail?: string; /** how it has moved, and that in words */ by?: number; said?: string }
/** What it was worth on a day, both in words, and how much. */
export interface RidgeDay { day: string; said: string; value: number }
const Tag = ({ of }: { of: Part }) => <a class="i-worth-tag" href={of.href}><span>{of.name}</span>{of.value && <b>{of.value}</b>}{of.said ? <Move by={of.by ?? 0} said={of.said} /> : of.detail && <small>{of.detail}</small>}</a>;
/** `ridge`: what the land has been worth, oldest first, ending now. `deep`: how much of the whole is water, 0 to 1. `label`: what the ridge is, for whoever can't see it. */
export function Worth({ name, value, ridge, label, land, water, deep, light, children }: Kids & { name: string; value: string; ridge?: RidgeDay[]; label?: string; land?: Part; water?: Part; deep: number; light: ViewLight }) {
  const id = useId(), days = land && ridge && ridge.length > 1 ? some(ridge, 34) : null, p = days && ridgeOf(days.map((d) => d.value)), line = p && through(p), [, end] = p?.[p.length - 1] ?? [0, 0], ground = line ? `${line}C${END + 10} ${r(end)} ${WIDE - 12} ${r(end + 12)} ${WIDE} ${r(end + 16)}V${TALL}H0Z` : SHORE;
  const hills = (of: 'land' | 'water') => <svg class="i-worth-hills" viewBox={`0 0 ${WIDE} ${TALL}`} preserveAspectRatio="none" aria-hidden="true"><defs>{(['near', 'land'] as const).map((k) => <linearGradient key={k} id={`${id}${of}${k}`} x1="0" x2="0" y1="0" y2="1"><stop offset=".08" data-of={`${k}-top`} /><stop offset=".82" data-of={`${k}-foot`} /></linearGradient>)}</defs><path data-of="far" d={FAR} /><path fill={`url(#${id}${of}near)`} d={NEARER} />{land && <><path fill={`url(#${id}${of}land)`} d={ground} /><path data-of="fold" d={FOLD} /></>}</svg>;
  const pines = <svg class="i-worth-pines" viewBox="0 0 130 48" preserveAspectRatio="none" aria-hidden="true"><path d={PINES} /></svg>;
  return <section class="i-worth" aria-labelledby={id} data-sky={light} style={{ '--deep': share(deep) }}>
    <div class="i-worth-land"><i class="i-worth-orb" aria-hidden="true" />{hills('land')}{pines}<div class="i-worth-head"><h2 id={id}>{name}</h2><b>{value}</b>{children}</div>{days && p && <Ridge key={line} days={days} p={p} line={line!} label={label ?? ''} />}{land && <Tag of={land} />}</div>
    <div class="i-worth-water">{hills('water')}{pines}<i class="i-worth-ripples" aria-hidden="true" />{water && <Tag of={water} />}</div></section>;
}
/** The ridge itself, which says what it was worth on the day that's touched, or gone to by key. Let go of, it's today again. */
function Ridge({ days, p, line, label }: { days: RidgeDay[]; p: At[]; line: string; label: string }) {
  const last = days.length - 1, [at, set] = useState(last), box = useRef<HTMLDivElement>(null), back = useRef(0), [x, y] = p[at]!, off = at !== last; useEffect(() => () => clearTimeout(back.current), []);
  const to = (e: PointerEvent) => { clearTimeout(back.current); const b = box.current!.getBoundingClientRect(), n = (e.clientX - b.left) / b.width * WIDE / END * last; set(Math.max(0, Math.min(last, Math.round(n)))); }, home = (after = 0) => { clearTimeout(back.current); back.current = window.setTimeout(() => set(last), after); };
  const key = (e: KeyboardEvent) => { const n = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, PageDown: at - 5, PageUp: at + 5, Home: 0, End: last }[e.key]; if (n === undefined) return; e.preventDefault(); clearTimeout(back.current); set(Math.max(0, Math.min(last, n))); };
  return <div class="i-worth-ridge" ref={box} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={last} aria-valuenow={at} aria-valuetext={`${days[at]!.day}, ${days[at]!.said}`} onKeyDown={key} onBlur={() => home()} style={{ '--x': `${r(x / WIDE * 100)}%`, '--y': r(y / TALL * 100) / 100 }}
    onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); to(e); }} onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) to(e); }} onPointerUp={(e) => { if (e.pointerType !== 'mouse') home(1400); }} onPointerCancel={() => home()} onPointerLeave={(e) => { if (e.pointerType === 'mouse') home(); }}>
    <svg class="i-worth-hills" viewBox={`0 0 ${WIDE} ${TALL}`} preserveAspectRatio="none" aria-hidden="true"><path data-of="ridge" d={line} /></svg><i class="i-worth-now" aria-hidden="true" />{off && <span class="i-worth-then" aria-hidden="true" data-from={x < WIDE * .3 ? 'start' : x > WIDE * .7 ? 'end' : undefined}><small>{days[at]!.day}</small><b>{days[at]!.said}</b></span>}</div>;
}
/** Where it'll be, while Money's being fetched. */
export const WorthWait = ({ label }: { label: string }) => <div class="i-worth" role="status" aria-label={label} data-wait />;

/* ---- what they have ---- */
/** What's at the front of a line of it: the colour it is in the view, with how it has gone, or what it is. */
export function WorthMark({ of, line, glyph }: { of: 'land' | 'water' | 'owed'; line?: number[]; glyph: GlyphName }) {
  const few = some(line ?? [], 9), lo = Math.min(...few), hi = Math.max(...few), p = few.length > 2 && hi > lo ? few.map((v, i): At => [i / (few.length - 1) * 40, 31 - (v - lo) / (hi - lo) * 18]) : null, d = p && through(p);
  return <span class="i-worth-mark" data-sky={of === 'water' ? 'night' : 'dusk'} data-of={of} aria-hidden="true">{d ? <svg viewBox="0 0 40 40"><path data-of="land" d={`${d}V40H0Z`} /><path data-of="ridge" d={d} /></svg> : <Glyph name={glyph} />}</span>;
}

/* ---- what's coming up ---- */
export interface DueRow { key: string; /** its day, as "Dec" and 23, and all of it in words. None: it has no day */ month?: string; n?: number; day?: string; late?: boolean; title: string; detail?: string; amount: string; often?: string; more?: boolean; onOpen: () => void; act?: ComponentChildren }
export const DueRows = ({ label, rows, foot }: { label: string; rows: DueRow[]; foot?: ComponentChildren }) =>
  <div class="i-worth-card"><ul role="list" aria-label={label}>{rows.map((x) => <li key={x.key} data-late={x.late || undefined}>
    <span class="i-worth-day">{x.n === undefined ? <Glyph name="money" /> : <><small aria-hidden="true">{x.month}</small><b aria-hidden="true">{x.n}</b><Hidden>{x.day}</Hidden></>}</span><span class="i-worth-b"><button type="button" class="i-open" onClick={x.onOpen}>{x.title}</button>{x.detail && <small>{x.detail}</small>}</span><span class="i-worth-end"><b data-more={x.more || undefined}>{x.amount}{x.often && <small>{x.often}</small>}</b>{x.act}</span></li>)}</ul>{foot && <div>{foot}</div>}</div>;

/* ---- a glance ---- */
export const Glances = ({ children }: Kids) => <div class="i-worth-glances">{children}</div>;
/** One figure and what it is. `used`: how much of something is, 0 to 1. `line`: where it's going, drawn beside it. */
export function Glance({ value, name, href, used, line }: { value: string; name: string; href: string; used?: number; line?: number[] }) {
  const hi = Math.max(1, ...line ?? []), d = line && line.length > 2 ? through(some(line, 11).map((v, i, all): At => [i / (all.length - 1) * 100, 46 - v / hi * 40])) : null;
  return <a class="i-worth-glance" href={href} data-line={!!d || undefined}><b>{value}</b><span>{name}</span>{used !== undefined && <i aria-hidden="true" style={{ '--v': share(used) }} />}{d && <svg viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true"><path data-of="land" d={`${d}V48H0Z`} /><path data-of="ridge" d={d} /></svg>}</a>;
}
/** What it all brings in, and how much of that is from the water and how much from the land. */
export const Earns = ({ value, name, parts }: { value: string; name: string; parts: { of: 'water' | 'land'; name: string; value: string; share: number; href: string }[] }) => <section class="i-worth-earns">{parts.length < 2 ? <a href={parts[0]?.href} data-whole><b>{value}</b><span>{name}</span></a> : <><p><b>{value}</b><span>{name}</span></p>
  <div class="i-worth-bar" aria-hidden="true">{parts.map((x) => <i key={x.of} data-of={x.of} style={{ '--v': share(x.share) }} />)}</div><div>{parts.map((x) => <a key={x.of} data-of={x.of} href={x.href}><i aria-hidden="true" /><span>{x.name}</span><b>{x.value}</b></a>)}</div></>}</section>;

/* ---- a month, in and out ---- */
export const InOut = ({ title, said, parts, href }: { title: string; said: string; parts: { name: string; value: string; share: number; of: 'in' | 'out' }[]; href: string }) =>
  <div class="i-worth-month"><p><a class="i-open" href={href}>{title}</a><span>{said}</span></p>{parts.map((x) => <div key={x.of} data-of={x.of}><span>{x.name}</span><i aria-hidden="true"><i style={{ '--v': share(x.share) }} /></i><b>{x.value}</b></div>)}</div>;

/* ---- what it went on ---- */
/** Which of the six (`--sort-1` and on) a place from 0 to .7 is nearest to. */
const PLACES = [.04, .18, .33, .46, .58, .7], sortInk = (ink: number): number => PLACES.reduce((best, x, i) => Math.abs(x - ink) < Math.abs(PLACES[best]! - ink) ? i : best, 0) + 1;
/** One sort of spending. `ink` is its place, and the nearest of six colours is what it's drawn in, the same as in the iPhone app (ios/Native/Sums/ShelfHue.swift), so that a colour means one thing in both; null is grey. `share`: how much of the longest it is. */
export interface SpendRow { id: string; name: string; detail?: string; value: string; share: number; ink: number | null; href: string }
export const Spends = ({ label, rows }: { label: string; rows: SpendRow[] }) => <div class="i-worth-card i-worth-spends"><ul role="list" aria-label={label}>{rows.map((x) => <li key={x.id}><span class="i-worth-b"><a class="i-open" href={x.href}>{x.name}</a>{x.detail && <small>{x.detail}</small>}</span><span class="i-worth-end"><b>{x.value}</b></span>
  <i aria-hidden="true"><i data-sort={x.ink === null ? 'none' : sortInk(x.ink)} style={{ '--v': share(x.share) }} /></i></li>)}</ul></div>;

/* ---- what isn't here yet ---- */
export const Adds = ({ all }: { all: { glyph: GlyphName; name: string; /** what pressing it does, said whole */ label: string; onOpen: () => void }[] }) => <div class="i-worth-adds">{all.map((x) => <button type="button" key={x.name} aria-label={x.label} onClick={x.onOpen}><Glyph name={x.glyph} />{x.name}</button>)}</div>;
