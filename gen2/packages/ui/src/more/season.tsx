// Training as ground to go over: a year whose height is fitness, a session whose hills are its own efforts, and what's written on and under them. The
// land is worked out in land.ts from the figures and the room there is; here it's lit and drawn. Nothing on it is only a colour: every summit, every
// week and every time away is in words as well, where it's touched, gone to by key, or read out.
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Hidden } from '../base.tsx'; import { Glyph, type GlyphName } from '../glyphs.tsx';
import { facetsOf, farOf, foldsOf, landOf, pathOf, pinesOf, placed, starsOf, type Height, type Land } from './land.ts';

type Kids = { children?: ComponentChildren }; const within = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n)), pct = (n: number) => `${+(within(n, 0, 1) * 100).toFixed(2)}%`, px = (n: number) => `${n.toFixed(1)}px`;

/* ---- the room there is ---- */
interface Room { wide: number; tall: number; /** where the words over it end, and those under it begin */ from: number; to: number; /** the smallest writing there */ em: number }
/** Measured, as it's drawn to fit: a phone, a computer, and writing as large as someone has it. `again`: something that changes how much is written. */
function useRoom(again: unknown) {
  const box = useRef<HTMLElement>(null), head = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null), [room, set] = useState<Room | null>(null);
  useLayoutEffect(() => { const el = box.current; if (!el) return;
    const see = () => { const f = foot.current, h = head.current, next: Room = { wide: el.clientWidth, tall: el.clientHeight, from: h ? h.offsetTop + h.offsetHeight : 0, to: f ? f.offsetTop : el.clientHeight, em: parseFloat(getComputedStyle(document.documentElement).fontSize) * .78 }; if (next.wide) set((was) => was && (Object.keys(next) as (keyof Room)[]).every((k) => Math.abs(was[k] - next[k]) < 1) ? was : next); };
    see(); const o = new ResizeObserver(see); o.observe(el); return () => o.disconnect(); }, [again]);
  return { box, head, foot, room };
}

/* ---- the picture ---- */
interface Stop { at: number; /** a month's number, or one of a session's own three greens and gold */ of: string }
interface Lit { land: Land; id: string; sun: [x: number, y: number, r: number]; ground: Stop[]; stars?: boolean; /** from here on it's still to come, so it isn't lit yet */ dim?: number; children?: ComponentChildren; pines?: boolean }
/** Sky, sun, two ranges a long way off, the ground with its spurs and folds, and pines. All of its colours are in season.css, by which sky it's under. */
function Picture({ land, id, sun: [sx, sy, sr], ground, stars, dim, children, pines = true }: Lit) {
  const { wide, tall, top, foot } = land.of, drawn = useMemo(() => ({ far: farOf(land), ridge: pathOf(land.ridge(), tall), facets: facetsOf(land), folds: foldsOf(land), pines: pines ? pinesOf(wide, foot + 30) : '' }), [land, pines]), night = useMemo(() => starsOf(wide, foot * .55), [wide, foot]), low = foot / tall, u = (k: string) => `url(#${id}${k})`;
  return <svg class="i-season-pic" viewBox={`0 0 ${wide} ${tall}`} aria-hidden="true"><defs>
    <linearGradient id={`${id}s`} x1="0" x2="0" y1="0" y2="1">{([[0, 1], [low * .38, 2], [low * .68, 3], [low * .95, 4]] as const).map(([at, n]) => <stop key={n} offset={at} data-sky-is={n} />)}</linearGradient>
    <linearGradient id={`${id}y`}>{ground.map((x, i) => <stop key={i} offset={x.at} data-ground={x.of} />)}</linearGradient>
    <linearGradient id={`${id}d`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={top} y2={tall}>{([[0, 0], [.32, .08], [.66, .62], [.9, 1]] as const).map(([at, by]) => <stop key={at} offset={at} data-foot stop-opacity={by} />)}</linearGradient>
    <linearGradient id={`${id}h`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" data-haze stop-opacity="0" /><stop offset="1" data-haze stop-opacity=".75" /></linearGradient>
    <radialGradient id={`${id}g`}>{([[0, .9], [.17, .6], [.34, .3], [.6, .1], [1, 0]] as const).map(([at, by]) => <stop key={at} offset={at} data-glow stop-opacity={by} />)}</radialGradient>
    <clipPath id={`${id}c`}><path d={drawn.ridge} /></clipPath></defs>
    <rect width={wide} height={tall} fill={u('s')} />{stars && <g data-of="stars">{night.map((x, i) => <circle key={i} cx={x.x} cy={x.y} r={x.r} opacity={x.by} />)}</g>}
    <circle cx={sx} cy={sy} r={sr * 6} fill={u('g')} /><circle data-of="sun" cx={sx} cy={sy} r={sr} />
    {drawn.far.map((x, i) => <g key={i}><path data-of={i ? 'near' : 'far'} d={x.d} /><rect y={x.from} width={wide} height={Math.max(0, tall - x.from)} fill={u('h')} opacity={.55 - .2 * i} /></g>)}
    <path d={drawn.ridge} fill={u('y')} /><g clip-path={u('c')}>{drawn.facets.map((x, i) => <path key={i} data-of={x.lit ? 'lit' : 'shade'} d={x.d} opacity={x.by} />)}{drawn.folds.map((x, i) => <path key={`f${i}`} data-of="shade" d={x.d} opacity={x.by} />)}{dim !== undefined && <rect data-of="dim" x={dim} width={Math.max(0, wide - dim)} height={tall} />}</g>
    <rect width={wide} height={tall} fill={u('d')} />{pines && <g data-of="foot"><path d={drawn.pines} /><rect y={foot + 26} width={wide} height={Math.max(0, tall - foot - 26)} /></g>}{children}</svg>;
}
const Dot = ({ x, y, of, small }: { x: number; y: number; of: 'you' | 'there'; small?: boolean }) => <i class="i-season-dot" data-of={of} data-small={small || undefined} aria-hidden="true" style={{ left: px(x), top: px(y) }} />;

/* ---- the year ---- */
export type SeasonSky = 'season' | 'dawn' | 'day' | 'dusk' | 'night';
/** A week of it: how far along, how fit, and what it is in words. */
export interface SeasonAt { at: number; value: number; title: string; detail?: string }
export interface SeasonFlag { at: number; name: string; detail?: string; main?: boolean; /** it isn't theirs yet: it's what they're asking about */ asked?: boolean }
export interface SeasonAway { from: number; to: number; name: string; glyph: GlyphName }
/** `of`: 1 to 12, for its colour. `share`: how many of the days are in it. */
export interface SeasonMonth { of: number; name: string; letter: string; share: number; now?: boolean }
export interface SeasonProps extends Kids { title: string; detail?: string; /** what the picture is, for whoever can't see it */ label: string; weeks: SeasonAt[]; /** how far along today is */ now: number; months: SeasonMonth[]; flags?: SeasonFlag[]; away?: SeasonAway[]; /** as it is without what's being asked about */ was?: Height[]; wasSaid?: string; light?: SeasonSky; /** only the picture, in a sheet */ small?: boolean }
/** What's level and what's as high as it goes. A year that hardly moves is low hills, not a wall. */
const lows = (all: number[]) => { const lo = Math.min(...all), hi = Math.max(...all), span = Math.max(hi - lo, 9, hi * .25), spare = span - (hi - lo); return { lo: lo - span * .11 - spare * .25, hi: hi + spare * .75 }; };

/** Where they've been, where they are, and where it's going. Drag along it, or go by key, and it says what any week is; let go, and it's today again. */
export function Season({ title, detail, label, weeks, now, months, flags = [], away = [], was, wasSaid, light = 'season', small, children }: SeasonProps) {
  const id = useId(), { box, head, foot, room } = useRoom(`${title}${detail}${!!children}`), home = Math.max(0, weeks.findLastIndex((w) => w.at <= now + 1e-9)), [at, set] = useState<number | null>(null), one = at === null || at === home ? null : weeks[at];
  const drawn = useMemo(() => { if (!room || weeks.length < 2) return null; const { wide, tall } = room, end = room.to - (small ? 12 : was ? 20 : 6), high = small ? 78 : was ? 216 : wide > 640 ? 208 : 176, top = Math.max(end - high, room.from + (small ? 34 : flags.length ? room.em * 4.3 : 24)), land = landOf({ points: weeks, ...lows([...weeks, ...was ?? []].map((w) => w.value)), wide, tall, top: Math.min(top, end - 40), foot: end, rough: small ? .6 : 1 }); return { land, before: was && landOf({ ...land.of, points: was }) }; }, [room, weeks, was, small, flags.length]);
  const total = months.reduce((n, m) => n + m.share, 0) || 1; let sofar = 0; const ground = months.map((m): Stop => { const mid = (sofar + m.share / 2) / total; sofar += m.share; return { at: +mid.toFixed(4), of: String(m.of) }; });
  let over: ComponentChildren, lines: ComponentChildren, sun: Lit['sun'] = [0, 0, 0], drag: ComponentChildren;
  if (drawn && room) { const { land, before } = drawn, { wide, em } = room, x = (n: number) => within(n, 0, 1) * wide, nx = x(now), main = flags.find((f) => f.main) ?? flags[0], roomy = wide > 640, y = (n: number) => Math.min(land.over(n), before ? before.over(n) : Infinity);
    const peak = main ? x(main.at) : wide * .62, r = small ? 11 : was ? 17 : roomy ? 27 : 20; sun = [peak - r * 2.6 > r + 8 ? peak - (small ? 30 : r * 2.4) : peak + r * 2.8, Math.min(land.of.foot - 60, (main ? y(peak) : land.of.top) + (small ? 6 : 12)), r]; if (light === 'day' && was) sun = [38, land.of.top + 24, 17];
    const pills = away.filter((a) => x(a.to) > 6 && x(a.from) < wide - 6).map((a) => ({ a, x: x((a.from + a.to) / 2), y: land.y(x((a.from + a.to) / 2)) + 15, w: a.name.length * em * .58 + 34, h: em * 2 })), taken: { x: number; y: number; w: number; h: number }[] = [{ x: sun[0] - r * .8, y: sun[1] - r * .8, w: r * 1.6, h: r * 1.6 }, { x: nx - 18, y: land.y(nx) - 12, w: 36, h: 24 + em * 1.4 }];
    if (!small && !was) for (const p of pills) { p.x = within(p.x, p.w / 2 + 8, wide - p.w / 2 - 8); for (let k = 0; k < 4; k++) { const hit = taken.find((o) => p.x - p.w / 2 < o.x + o.w && o.x < p.x + p.w / 2 && p.y < o.y + o.h && o.y < p.y + p.h); if (!hit) break; const by = hit.x + hit.w + 3 - (p.x - p.w / 2); if (k === 0 && by > 0 && by < 26 && p.x + by < wide - p.w / 2 - 8) p.x += by; else p.y = hit.y + hit.h + 3; } if (p.y + p.h > land.of.foot - 2) { p.w = 0; continue; } taken.push({ x: p.x - p.w / 2, y: p.y, w: p.w, h: p.h }); }
    const spots = flags.map((f) => ({ ...f, x: x(f.at), y: y(x(f.at)) - (f.asked ? 6 : 0) })), put = small ? [] : placed(spots, { wide, top: room.from + 4, em, taken, ground: (a, b) => { let m = Infinity; for (let n = a; n <= b; n += 4) m = Math.min(m, y(n)); return m; } });
    lines = <>{before && <path data-of="was" d={pathOf(before.ridge(nx))} />}{was && !small ? <><path data-of="gone" data-faint d={pathOf(land.ridge(0, nx))} /><path data-of="gone" d={pathOf(land.ridge(nx))} /></> : <><path data-of="glow" d={pathOf(land.ridge(0, nx))} /><path data-of="gone" d={pathOf(land.ridge(0, nx))} /><path data-of="come" d={pathOf(land.ridge(nx))} /></>}{away.map((a, i) => x(a.to) > x(a.from) && <path key={i} data-of="away" d={pathOf(land.ridge(x(a.from), Math.max(x(a.to), x(a.from) + 3)))} />)}</>;
    over = <div class="i-season-over" aria-hidden="true"><Dot x={nx} y={land.y(nx)} of="you" small={small || !!was} />{!small && <>{!was && <span class="i-season-you" style={{ left: px(within(nx, 18, wide - 18)), top: px(land.y(nx) + 13) }}>You</span>}
      {spots.map((f, i) => { const p = put[i]; return <>{f.asked && <Dot x={f.x} y={land.y(f.x)} of="there" small />}{p && <span key={i} class="i-season-flag" data-main={f.main || undefined} data-side={p.side} style={{ left: px(p.x), top: px(p.y) }}><b>{f.name}</b>{f.detail && <small>{f.detail}</small>}</span>}</>; })}
      {!was && pills.filter((p) => p.w).map((p, i) => <span key={i} class="i-season-pill" style={{ left: px(p.x), top: px(p.y) }}><Glyph name={p.a.glyph} />{p.a.name}</span>)}{one && <><i class="i-season-line" style={{ left: px(x(one.at)), top: px(land.y(x(one.at))), height: px(Math.max(0, land.of.foot - land.y(x(one.at)))) }} /><Dot x={x(one.at)} y={land.y(x(one.at))} of="there" /></>}</>}</div>;
    if (!small && !was) drag = <Along weeks={weeks} at={at ?? home} home={home} label={label} set={set} style={{ top: px(land.of.top - 30), height: px(land.of.foot - land.of.top + 36) }} />; }
  const pic = drawn && <Picture land={drawn.land} id={id} sun={sun} ground={ground} stars={light === 'season' || light === 'night'} dim={was ? undefined : drawn.land.of.wide * now} pines={!small}>{lines}</Picture>;
  if (small) return <div class="i-season" data-small data-sky={light} role="img" aria-label={label} ref={box as { current: HTMLDivElement | null }}>{pic}{over}</div>;
  return <section class="i-season" data-of={was ? 'if' : 'year'} data-sky={light} aria-labelledby={`${id}t`} ref={box}>{pic}{over}{was && <Hidden>{label}</Hidden>}
    <div class="i-season-head" ref={head}><h2 id={`${id}t`}>{one ? one.title : title}</h2>{(one ? one.detail : detail) && <p>{one ? one.detail : detail}</p>}</div><i class="i-season-gap" />{drag}
    <div class="i-season-foot" ref={foot}>{was ? wasSaid && <p class="i-season-key"><i aria-hidden="true" />{wasSaid}</p> : <div class="i-season-months" aria-hidden="true">{months.map((m, i) => <span key={i} data-now={m.now || undefined} style={{ flexGrow: m.share }}><i>{m.letter}</i><b>{m.name}</b></span>)}</div>}{children && <div class="i-season-acts">{children}</div>}</div></section>;
}
/** What's touched or gone to by key. A finger that goes up or down still moves the page. */
function Along({ weeks, at, home, label, set, style }: { weeks: SeasonAt[]; at: number; home: number; label: string; set: (at: number | null) => void; style: Record<string, string> }) {
  const last = weeks.length - 1, box = useRef<HTMLDivElement>(null), back = useRef(0), w = weeks[at]!; useEffect(() => () => clearTimeout(back.current), []);
  const to = (e: PointerEvent) => { clearTimeout(back.current); const b = box.current!.getBoundingClientRect(), n = (e.clientX - b.left) / b.width; let best = 0; weeks.forEach((x, i) => { if (Math.abs(x.at - n) < Math.abs(weeks[best]!.at - n)) best = i; }); set(best); }, leave = (after = 0) => { clearTimeout(back.current); back.current = window.setTimeout(() => set(null), after); };
  const key = (e: KeyboardEvent) => { const n = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, PageDown: at - 4, PageUp: at + 4, Home: 0, End: last, Escape: home }[e.key]; if (n === undefined) return; e.preventDefault(); clearTimeout(back.current); set(within(n, 0, last)); };
  return <div class="i-season-along" ref={box} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={last} aria-valuenow={at} aria-valuetext={`${at === home ? 'This week. ' : ''}${w.title}. Fitness ${Math.round(w.value)}.${w.detail ? ` ${w.detail}` : ''}`} style={style} onKeyDown={key} onBlur={() => leave()}
    onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); to(e); }} onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) to(e); }} onPointerUp={(e) => { if (e.pointerType !== 'mouse') leave(3200); }} onPointerCancel={() => leave()} onPointerLeave={(e) => { if (e.pointerType === 'mouse') leave(); }} />;
}

/* ---- the day ---- */
export type AnswerIs = 'hard' | 'easy' | 'rest'; const UNDER: Record<AnswerIs, SeasonSky> = { hard: 'day', easy: 'dawn', rest: 'night' }, HIGH: Record<AnswerIs, number> = { hard: 142, easy: 96, rest: 58 };
/** Today's one answer, in two words, over the hills that are today's session. `why` is a line; the buttons are its children. */
export function DayAnswer({ is, day, word, why, what, href, hills, children }: Kids & { is: AnswerIs; day: string; word: string; why?: string; what: string; /** the session itself */ href?: string; hills: Height[] }) {
  const id = useId(), { box, head, foot, room } = useRoom(`${word}${why}${what}`), land = useMemo(() => { if (!room) return null; const end = room.to - 18, top = Math.min(end - 40, Math.max(end - HIGH[is], room.from + 16)), most = Math.max(...hills.map((h) => h.value), .01); return landOf({ points: hills, lo: 0, hi: most, wide: room.wide, tall: room.tall, top, foot: end, rough: .7, steep: 1, seed: is === 'hard' ? 6 : is === 'easy' ? 9 : 12 }); }, [room, hills, is]);
  const sun: Lit['sun'] = !land ? [0, 0, 0] : is === 'hard' ? [land.of.wide - 52, 66, 22] : is === 'easy' ? [land.of.wide * .72, land.over(land.of.wide * .72) - 4, 24] : [land.of.wide - 72, 92, 17];
  return <section class="i-season" data-of={is} data-sky={UNDER[is]} aria-labelledby={id} ref={box}>{land && <Picture land={land} id={id} sun={sun} ground={[{ at: 0, of: 'a' }, { at: .6, of: 'b' }, { at: 1, of: 'c' }]} stars={is === 'rest'}>{is !== 'rest' && <path data-of="gone" d={pathOf(land.ridge(0, land.of.wide, 2))} />}</Picture>}
    <div class="i-season-head" data-big ref={head}><p>{day}</p><h2 id={id}>{word}</h2>{why && <p>{why}</p>}</div><i class="i-season-gap" /><div class="i-season-foot" ref={foot}><b class="i-season-what">{href ? <a href={href}>{what}</a> : what}</b>{children && <div class="i-season-acts">{children}</div>}</div></section>;
}
/** What was done, drawn as it went, with the best of it in gold. */
export function DayDone({ was, title, hills, best, figures, children }: Kids & { was: string; title: string; hills: Height[]; best?: { from: number; to: number; said: string } | null; figures: { value: string; name: string }[] }) {
  const id = useId(), { box, head, foot, room } = useRoom(`${title}${figures.length}`), land = useMemo(() => { if (!room || hills.length < 2) return null; const v = hills.map((h) => h.value), hi = Math.max(...v), lo = Math.min(...v), end = room.to - 12, top = Math.min(end - 40, Math.max(end - 154, room.from + (best ? 44 : 20))); return landOf({ points: hills, lo: lo - Math.max(hi - lo, hi * .1) * .12, hi, wide: room.wide, tall: room.tall, top, foot: end, rough: .8, steep: 1, seed: 21 }); }, [room, hills, best]);
  const part = land && best ? [Math.max(4, best.from * land.of.wide), Math.min(land.of.wide - 4, Math.max(best.to * land.of.wide, best.from * land.of.wide + 14))] as const : null, mid = part ? (part[0] + part[1]) / 2 : 0, wide = land?.of.wide ?? 1, ground: Stop[] = part ? [{ at: 0, of: 'a' }, { at: within(part[0] / wide - .12, 0, 1), of: 'b' }, { at: within(mid / wide, 0, 1), of: 'gold' }, { at: within(part[1] / wide + .1, 0, 1), of: 'b' }, { at: 1, of: 'c' }] : [{ at: 0, of: 'a' }, { at: .6, of: 'b' }, { at: 1, of: 'c' }];
  return <section class="i-season" data-of="done" data-sky="day" aria-labelledby={id} ref={box}>{land && <Picture land={land} id={id} sun={[34, land.of.top + 22, 19]} ground={ground}><path data-of="white" d={pathOf(land.ridge(0, wide, 2))} />{part && <path data-of="best" d={pathOf(land.ridge(part[0], part[1], 2))} />}</Picture>}
    {land && part && <span class="i-season-best" aria-hidden="true" style={{ left: px(within(mid, 40, wide - 40)), top: px(Math.min(land.over(mid, 12), ...land.ridge(part[0], part[1], 4).map(([, y]) => y)) - 12) }}>{best!.said}</span>}
    <div class="i-season-head" data-done ref={head}><p>{was}</p><h2 id={id}>{title}</h2></div><i class="i-season-gap" /><div class="i-season-foot" ref={foot}><dl class="i-season-figs">{figures.map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.value}</dd></div>)}</dl>{children && <div class="i-season-acts">{children}</div>}</div></section>;
}
/** Where any of them will be, while it's on its way. */
export const SeasonWait = ({ label, of = 'year' }: { label: string; of?: 'year' | 'easy' | 'if' | 'done' }) => <div class="i-season" role="status" aria-label={label} data-of={of} data-wait />;

/* ---- under it ---- */
/** What's under it: one after another on a phone, and side by side where there's room. */
export const SeasonCols = ({ children }: Kids) => <div class="i-season-cols">{children}</div>;
/** What's against what's usual: a bar as long as it goes, the usual part of it, and where this one is. `at`, `lo` and `hi` are 0 to 1 along it. */
export interface WhyRow { key: string; glyph: GlyphName; name: string; value: string; usual?: string; at?: number; lo?: number; hi?: number; off?: boolean }
export const WhyRows = ({ label, rows }: { label: string; rows: WhyRow[] }) => <ul class="i-season-why" role="list" aria-label={label}>{rows.map((x) => <li key={x.key} data-off={x.off || undefined}><Glyph name={x.glyph} /><b>{x.name}</b><span>{x.value}</span>{x.at !== undefined && <i aria-hidden="true" style={{ '--at': pct(x.at), '--lo': pct(x.lo ?? 0), '--hi': pct(x.hi ?? 0) }} />}{x.usual && <small>{x.usual}</small>}</li>)}</ul>;
/** What's coming, by its day. `of` is its colour: the main one is gold, and time away is light blue. A row with a picture instead of a day has `glyph`. */
export interface ComingRow { key: string; month?: string; n?: number; day?: string; glyph?: GlyphName; of?: 'main' | 'away' | 'late'; title: string; detail?: string; href?: string; onOpen?: () => void }
export const ComingRows = ({ label, rows }: { label: string; rows: ComingRow[] }) => <ul class="i-season-coming" role="list" aria-label={label}>{rows.map((x) => <li key={x.key}><span class="i-season-day" data-of={x.of}>{x.glyph ? <Glyph name={x.glyph} /> : <><small aria-hidden="true">{x.month}</small><b aria-hidden="true">{x.n}</b></>}</span><span><Opens of={x} />{x.detail && <small>{x.detail}</small>}</span></li>)}</ul>;
const Opens = ({ of: x }: { of: ComingRow }) => { const inside = <>{x.title}{x.day && <Hidden>{`, ${x.day}`}</Hidden>}</>; return x.href ? <a class="i-open" href={x.href}>{inside}</a> : x.onOpen ? <button type="button" class="i-open" onClick={x.onOpen}>{inside}</button> : <b>{inside}</b>; };
/** A week, a day to a column: what's to do is the outline, and what's done fills it. */
export interface BarDay { date: string; name: string; /** all of it, in words */ said: string; href: string; todo: number; done: number; word: string }
export function WeekTo({ days, today, foot, aside }: { days: BarDay[]; today: string; foot: string; aside?: string }) {
  const most = Math.max(45, ...days.map((d) => Math.max(d.todo, d.done))); return <div class="i-season-week"><ul role="list">{days.map((d) => <li key={d.date}><a href={d.href} aria-current={d.date === today ? 'date' : undefined}><Hidden>{d.said}</Hidden><b aria-hidden="true">{d.name}</b><i aria-hidden="true" data-none={!d.todo && !d.done || undefined} data-done={!!d.done || undefined} style={{ '--h': pct(Math.max(d.todo, d.done) / most), '--v': pct(d.done / Math.max(1, d.todo, d.done)) }} /><small class="i-season-word" aria-hidden="true">{d.word}</small></a></li>)}</ul><p><b>{foot}</b>{aside && <span>{aside}</span>}</p></div>;
}
/** What would be different: each figure with what it is now beside it, if it isn't the same, then what else changes. */
export const WouldBe = ({ figures, says }: { figures: { value: string; was?: string; name: string }[]; says: string[] }) => <div class="i-season-would"><dl>{figures.map((f) => <div key={f.name}><dt>{f.name}</dt><dd><b>{f.value}</b>{f.was && <s><Hidden>now </Hidden>{f.was}</s>}</dd></div>)}</dl>{says.length > 0 && <ul role="list">{says.map((s) => <li key={s}><Glyph name="check" />{s}</li>)}</ul>}</div>;
/** One of a few, in words. The one that's chosen is gold. `as`: in a line that turns, a list down the page, or all the same width. */
export function Picks<T extends string>({ label, value, onChange, options, as = 'line', named }: { label: string; value: T | ''; onChange: (v: T) => void; options: { value: T; label: string }[]; as?: 'line' | 'list' | 'even'; /** its label is there to be read */ named?: boolean }) {
  const id = useId(), on = options.findIndex((o) => o.value === value), move = (e: KeyboardEvent) => { const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!by) return; e.preventDefault(); const i = ((on < 0 && by < 0 ? 0 : on) + by + options.length) % options.length; onChange(options[i]!.value); ((e.currentTarget as HTMLElement).children[i] as HTMLElement).focus(); };
  return <div class="i-season-pick">{named && <b id={id}>{label}</b>}<div role="radiogroup" aria-label={named ? undefined : label} aria-labelledby={named ? id : undefined} data-as={as} onKeyDown={move}>{options.map((o, i) => <button type="button" key={o.value} role="radio" aria-checked={i === on} tabIndex={i === Math.max(on, 0) ? 0 : -1} onClick={() => onChange(o.value)}>{o.label}</button>)}</div></div>;
}
/** What would be done about it, and when it's somebody else's to look at. That's never folded away or made quiet. */
export const Outcome = ({ title, detail, care }: { title: string; detail?: string; care: string }) => <div class="i-season-outcome" aria-live="polite"><b>{title}</b>{detail && <p>{detail}</p>}<p data-care><Glyph name="doctor" /><span>{care}</span></p></div>;
/** One number that has moved, and what that means. */
export const Moved = ({ by, children }: Kids & { by: string }) => <div class="i-season-moved"><b>{by}</b><span>{children}</span></div>;
