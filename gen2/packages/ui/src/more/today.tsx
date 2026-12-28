// Today: a picture with the one thing that matters now, short lists of what's next and what there is to do, a tile or two, and the days to come.
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Glyph, type GlyphName } from '../glyphs.tsx';

type Kids = { children?: ComponentChildren };

/* ---- the picture ---- */
/** One picture gives way to the next once that's here, and never to nothing. One that doesn't come leaves navy, which its words read on as well. */
export function Scene({ src, alt, at }: { src?: string; alt: string; at?: string }) {
  const [is, set] = useState<{ src: string; at?: string; alt: string } | null>(null), [came, on] = useState(''), next = src ? { src, at, alt } : null, all = [is && is.src !== src ? is : null, next].filter((x) => !!x);
  useEffect(() => { if (!src || came !== src) return; const t = setTimeout(() => set({ src, at, alt }), 800); return () => clearTimeout(t); }, [came, src]);
  return <>{all.map((x) => <img key={x.src} src={x.src} alt={x.src === src ? x.alt : ''} data-at={x.at} data-on={x.src !== src || came === src || undefined} decoding="async" onLoad={() => on(x.src)} />)}</>;
}
export interface Chip { glyph: GlyphName; text: string; label: string; href: string }
/** `gone`: how much of it has, 0 to 1. `rain` falls over the picture, and stands still for whoever would rather it did. `at` says which part of the picture's worth keeping. */
export const Hero = ({ src, alt, at, rain, chip, title, href, detail, picture, gone, children }: Kids & { src?: string; alt: string; at?: 'ride' | 'night'; rain?: boolean; chip?: Chip; title: string; href?: string; detail?: string; /** what it is, drawn, on a plate of its own over the scene */ picture?: ComponentChildren; gone?: number }) =>
  <section class="i-today-hero" aria-label="Now"><Scene src={src} alt={alt} at={at} />{rain && <i class="i-today-rain" aria-hidden="true" />}
    {chip && <a class="i-today-chip" href={chip.href} aria-label={chip.label}><Glyph name={chip.glyph} />{chip.text}</a>}
    <div class="i-today-now"><h2>{href ? <a href={href}>{title}</a> : title}</h2>{detail && <p>{detail}</p>}{picture && <div class="i-today-plate">{picture}</div>}{gone !== undefined && <progress aria-label="How far through" max={1} value={gone} />}<div class="i-acts">{children}</div></div></section>;
/** Where it'll be, while the day's being fetched. */
export const HeroWait = ({ label }: { label: string }) => <div class="i-today-hero" role="status" aria-label={label} data-wait />;

/* ---- how it's laid out ---- */
/** One column, in this order; or two, with `side` to the right of the others. `over`: the day is, so what's to come goes before what's left of it. */
const some = (x: ComponentChildren): boolean => Array.isArray(x) ? x.some(some) : !!x;
export const TodayCols = ({ hero, side, rest, over }: { hero: ComponentChildren; side: ComponentChildren; rest: ComponentChildren; over?: boolean }) => {
  const a = <div class="i-today-col" key="side" data-part="side">{side}</div>, b = <div class="i-today-col" key="rest" data-part="rest">{rest}</div>; return <div class="i-today-cols" data-one={!some(side) || undefined}><div class="i-today-col" key="hero" data-part="hero">{hero}</div>{over ? [b, a] : [a, b]}</div>;
};
const Head = ({ id, title, end }: { id?: string; title: string; end?: ComponentChildren }) => <div class="i-today-head"><h2 id={id}>{title}</h2>{end}</div>;

/* ---- a short list ---- */
export interface TodayRow { id: string; title: string; detail?: string; /** it should have been done by now */ late?: boolean; /** what it is, or whose: a Tile or an Avatar. Not beside a tick */ lead?: ComponentChildren; time?: string; dateTime?: string; end?: string; href?: string; on?: boolean; past?: boolean; tick?: { on: boolean; onChange: () => void }; /** what it is, drawn across the row under its line. Not once it's past */ picture?: ComponentChildren; actions?: ComponentChildren }
function RowOf({ of: { title, detail, late, lead, time, dateTime, end, href, on, past, tick, picture, actions } }: { of: TodayRow }) {
  const id = useId(); return <li class="i-today-row" data-on={on || undefined} data-past={past || undefined} data-done={tick?.on || undefined}>
    <div>{tick ? <input type="checkbox" class="i-check" aria-label={title} aria-describedby={detail ? id : undefined} checked={tick.on} onChange={() => tick.onChange()} /> : lead}
      <span class="i-today-b">{href ? <a class="i-open" href={href}>{title}</a> : <b>{title}</b>}{detail && <small id={id} data-late={late || undefined}>{detail}</small>}</span>
      {(time || end) && <span class="i-today-end">{time && <time dateTime={dateTime}>{time}</time>}{end && <small>{end}</small>}</span>}</div>{picture && !past && <div class="i-today-pic">{picture}</div>}{actions && <div class="i-acts">{actions}</div>}</li>;
}
/** `early`: what comes before them, folded away until `open`. It's on the page all the same, so that it's printed, and a browser that can look in it opens it when it finds something. */
export function TodayList({ title, items, end, early, open, onOpen }: { title: string; items: TodayRow[]; end?: ComponentChildren; early?: TodayRow[]; open?: boolean; onOpen?: () => void }) {
  const id = useId(), box = useRef<HTMLUListElement>(null), told = useRef(onOpen); told.current = onOpen; const folds = !!early?.length;
  useLayoutEffect(() => { const e = box.current; if (!e) return; e.toggleAttribute('hidden', !open); if (!open) e.setAttribute('hidden', 'until-found'); }, [open, folds]);
  useEffect(() => { const e = box.current; if (!e) return; const found = () => told.current?.(); e.addEventListener('beforematch', found); return () => e.removeEventListener('beforematch', found); }, [folds]);
  return <section class="i-today-part" aria-labelledby={id}><Head id={id} title={title} end={end} /><div class="i-today-card">{folds && <ul role="list" ref={box} aria-label="Earlier" data-early hidden={!open}>{early.map((x) => <RowOf key={x.id} of={x} />)}</ul>}{items.length > 0 && <ul role="list" aria-labelledby={id}>{items.map((x) => <RowOf key={x.id} of={x} />)}</ul>}</div></section>;
}
/** Rows by themselves, for inside something that has a name already. */
export const TodayRows = ({ items }: { items: TodayRow[] }) => <div class="i-today-card"><ul role="list">{items.map((x) => <RowOf key={x.id} of={x} />)}</ul></div>;

/* ---- tiles ---- */
/** Two to a line where there's room; one by itself has all of it. */
export const TodayTiles = ({ children }: Kids) => <div class="i-today-tiles">{children}</div>;
/** The rain to come, an hour to a bar; or with none, how the hours will be. All of it is in `label`, in words. */
export const RainTile = ({ title, detail, bars, hours, label, href }: { title: string; detail?: string; bars: { time: string; tall: number; rain: boolean }[]; hours: { time: string; glyph: GlyphName; temp: string }[]; label: string; href: string }) =>
  <section class="i-today-tile"><h2><a class="i-open" href={href}>{title}</a></h2>{detail && <p>{detail}</p>}
    {bars.length > 0 ? <div class="i-today-bars" role="img" aria-label={label}>{bars.map((b, i) => <span key={b.time + i} data-rain={b.rain || undefined}><i style={{ '--tall': b.tall }} /><small>{i % 3 ? '' : b.time}</small></span>)}</div>
      : hours.length > 0 && <div class="i-today-hours" role="img" aria-label={label}>{hours.map((h) => <span key={h.time}><small>{h.time}</small><Glyph name={h.glyph} /><b>{h.temp}</b></span>)}</div>}</section>;
/** Something about somebody: their face, and what can be done. */
export const FaceTile = ({ title, detail, href, face, action }: { title: string; detail?: string; href?: string; face: ComponentChildren; action?: ComponentChildren }) =>
  <section class="i-today-tile"><h2>{href ? <a class="i-open" href={href}>{title}</a> : title}</h2>{detail && <p>{detail}</p>}<div class="i-today-face">{face}{action}</div></section>;

/* ---- the days to come ---- */
export interface ComingDay { day: string; short: string; n: number; name: string; detail: string; href: string; /** what's on it, drawn small. Left out where there's hardly room for its name */ picture?: ComponentChildren; sky?: GlyphName; skySaid?: string; high?: string }
export function ComingDays({ title, items, end }: { title: string; items: ComingDay[]; end?: ComponentChildren }) {
  const id = useId(); return <section class="i-today-part" aria-labelledby={id}><Head id={id} title={title} end={end} /><div class="i-today-card"><ul role="list" aria-labelledby={id}>{items.map((d) => <li class="i-today-row" key={d.day}><div>
    <span class="i-today-date" aria-hidden="true"><small>{d.short}</small><b>{d.n}</b></span><span class="i-today-b"><a class="i-open" href={d.href}>{d.name}</a><small>{d.detail}</small></span>{d.picture && <div class="i-today-mark">{d.picture}</div>}
    {d.high && <span class="i-today-sky">{d.sky && <Glyph name={d.sky} label={d.skySaid} />}{d.high}</span>}</div></li>)}</ul></div></section>;
}
