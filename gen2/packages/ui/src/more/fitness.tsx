// What Fitness needed: a week to turn, a route drawn from where it goes, and a page of the first generation's own.
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Avatar } from '../base.tsx'; import { Glyph } from '../glyphs.tsx'; import { Menu, useNarrow, type MenuItem } from '../patterns.tsx';

/** A route as a line, north at the top, with where it starts and ends. `d` and the ends are in a box `w` by `h`. A `mark` is only its shape, as large as a tile, for a row that says the rest, or says so itself with a `label`. */
export function RouteLine({ d, w, h, from, to, label, size }: { d: string; w: number; h: number; from: [number, number]; to?: [number, number] } & ({ size: 'mark'; label?: string } | { size?: undefined; label: string })) {
  if (size) return <span class="i-fitness-mark" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}><svg viewBox={`0 0 ${w} ${h}`}><path d={d} /></svg></span>;
  return <figure class="i-fitness-route" role="img" aria-label={label}><svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><path data-part="under" d={d} /><path data-part="line" d={d} />{to && <circle data-part="end" cx={to[0]} cy={to[1]} r="6" />}<circle data-part="start" cx={from[0]} cy={from[1]} r="7" /></svg></figure>;
}

/** Puts the one that's open in the middle of a Title's `row`, or as near as it goes, each time another is, and when the row or what's in it is another size; and the whole of whichever a key takes focus to. (Here, as it isn't for the first load) */
export function useAlong(on: string | undefined): void { const narrow = useNarrow(); useLayoutEffect(() => {
  const el = document.querySelector<HTMLElement>('.i-parts[data-row]'), it = el?.querySelector<HTMLElement>('[aria-current]'); if (!el || !it) return; const put = () => { el.scrollLeft = it.offsetLeft - (el.clientWidth - it.offsetWidth) / 2; };
  // (measured to the fraction: offsetLeft and offsetWidth are rounded, and between them could leave most of a pixel of it cut off)
  const into = () => { const a = el.querySelector(':focus-visible'); if (!a) return; const at = a.getBoundingClientRect(), row = el.getBoundingClientRect(), now = el.scrollLeft, from = Math.floor(now + at.left - row.left), to = Math.ceil(now + at.right - row.right); el.scrollLeft = Math.min(from, Math.max(to, now)); }; el.addEventListener('focusin', into);
  // (another size doesn't take the row from under whoever's going along it with a key)
  const sizes = new ResizeObserver(() => { put(); into(); }); put(); for (const x of [el, ...el.children]) sizes.observe(x);
  return () => { sizes.disconnect(); el.removeEventListener('focusin', into); };
}, [on, narrow]); }
/** Whose page it is: their face, and what's to be said of them. */
export const WhoHead = ({ id, name, src, children }: { id: string; name: string; src?: string; children?: ComponentChildren }) => <header class="i-fitness-who"><Avatar id={id} name={name} src={src} size="large" hue="navy" /><div><h2>{name}</h2>{children}</div></header>;

/* ---- a week, and what's carried from one of its days to another ---- */
interface Held { id: string; label: string; /** the day it would go to */ to: string }
const Week = createContext<{ held: Held | null; hold: (h: Held | null) => void; drop: () => void; near: (y: number) => string | null; beside: (day: string, by: number) => string } | null>(null);
/** `onMove`: something in it was put on another day, by hand or by key. What that means is the screen's to say, and to undo. */
export function WeekDays({ children, onMove }: { children?: ComponentChildren; onMove?: (id: string, day: string) => void }) {
  const box = useRef<HTMLDivElement>(null), [held, set] = useState<Held | null>(null), [told, tell] = useState(''), from = useRef(''), gone = useRef<Held | null>(null), carried = useRef(false), days = () => [...box.current!.querySelectorAll<HTMLElement>('[data-date]')], name = (day: string) => days().find((d) => d.dataset.date === day)?.querySelector('h3')?.textContent ?? '';
  // (on its new day it's drawn afresh, perhaps once a question has been answered. If nothing else has the cursor by then, its handle does)
  useLayoutEffect(() => { const g = gone.current, el = g && days().find((d) => d.dataset.date === g.to)?.querySelector<HTMLElement>(`[data-carry="${CSS.escape(g.id)}"] > .i-fitness-grip`); if (!el) return; gone.current = null; const on = document.activeElement; if (!on || on === document.body) el.focus({ preventScroll: true }); });
  const hold = (h: Held | null) => { /* (a handle taken away with its day says it has lost the cursor, after it was put down) */ if (!h && !carried.current) return; carried.current = !!h; if (h && !held) { from.current = h.to; gone.current = null; } set(h); if (!h) tell('Left where it was'); else if (!held) tell(`${h.label}, on ${name(h.to)}. Up and down choose a day, Space puts it there, Escape leaves it.`); else if (h.to !== held.to) tell(name(h.to)); };
  const drop = () => { if (!held) return; carried.current = false; set(null); if (held.to === from.current) return tell('Left where it was'); tell(`${held.label}, to ${name(held.to)}`); gone.current = held; onMove?.(held.id, held.to); };
  const near = (y: number) => { let best: string | null = null, by = Infinity; for (const d of days()) { const r = d.getBoundingClientRect(), off = Math.max(r.top - y, y - r.bottom, 0); if (off < by) { by = off; best = d.dataset.date!; } } return best; }, beside = (day: string, by: number) => { const all = days(), i = all.findIndex((d) => d.dataset.date === day); return all[Math.min(all.length - 1, Math.max(0, i + by))]?.dataset.date ?? day; };
  return <Week.Provider value={onMove ? { held, hold, drop, near, beside } : null}><div class="i-fitness-week" ref={box}>{children}{onMove && <p class="i-sr" role="status">{told}</p>}</div></Week.Provider>;
}
/** A day of the week: its name at the side on anything but a phone, and what's in it. `on` is today, and `day` is what something carried to it is given. */
export function WeekDay({ name, date, day, on, children }: { name: string; date?: string; day?: string; on?: boolean; children?: ComponentChildren }) {
  const held = useContext(Week)?.held; return <section class="i-fitness-day" data-on={on || undefined} data-date={day} data-over={held && held.to === day || undefined}><h3 class="i-fitness-day-h">{name}{date && <> <span>{date}</span></>}</h3><div>{children}</div></section>;
}
/** A session in its day, all of it one thing to press: what it is and what it's for, its shape beside that, and everything that can be done with it in a menu at its corner. `past`: it's over, so it's quieter than what's to come. */
export const SessionCard = ({ title, href, detail, note, shape, more, actions, past, on }: { title: string; href: string; detail?: ComponentChildren; /** why it's there, or what became of it */ note?: ComponentChildren; /** a small Shape */ shape?: ComponentChildren; more?: MenuItem[]; actions?: ComponentChildren; past?: boolean; on?: boolean }) =>
  <div class="i-card i-fitness-card" data-past={past || undefined} data-on={on || undefined}><div><a class="i-open" href={href}>{title}</a>{detail && <p>{detail}</p>}{note && <p>{note}</p>}</div>{shape}{!!more?.length && <Menu label={`More for ${title}`} items={more} />}{actions && <div class="i-acts">{actions}</div>}</div>;
/** Something in a day that can go to another: by its handle, or with Space there, then the arrow keys. A phone has no handle, so its menu must have Move as well. */
export function Carry({ id, day, label, children }: { id: string; day: string; label: string; children?: ComponentChildren }) {
  const week = useContext(Week), [by, set] = useState(0), start = useRef(0), mine = week?.held?.id === id; if (!week) return <>{children}</>;
  const stop = () => { set(0); if (mine) week.hold(null); };
  return <div class="i-fitness-carry" data-carry={id} data-lift={mine || undefined} style={{ '--by': `${mine ? by : 0}px` }}><div>{children}</div><button type="button" class="i-fitness-grip" aria-label={`Move ${label} to another day`} aria-pressed={mine} onContextMenu={(e) => e.preventDefault()} onBlur={stop}
    onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId); start.current = e.clientY; week.hold({ id, label, to: day }); }}
    onPointerMove={(e) => { if (!mine || !e.currentTarget.hasPointerCapture(e.pointerId)) return; set(e.clientY - start.current); const to = week.near(e.clientY); if (to && to !== week.held!.to) week.hold({ id, label, to }); }} onPointerUp={() => { if (!mine) return; set(0); week.drop(); }} onPointerCancel={stop}
    onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (e.repeat) return; if (mine) week.drop(); else week.hold({ id, label, to: day }); return; } if (!mine) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return stop(); } const d = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); week.hold({ id, label, to: week.beside(week.held!.to, d) }); } }}><Glyph name="grip" /></button></div>;
}
/**
 * A page of our own site, inside this one, with its styles and its keys kept to itself. `shown` hides it while it's getting
 * ready, `inner` is given the element once and clears up after itself, and `onPage` fills the whole screen.
 */
export function PageFrame({ src, title, shown, whole, inner }: { src: string; title: string; shown: boolean; whole?: boolean; inner: (el: HTMLIFrameElement) => void | (() => void) }) {
  const ref = useRef<HTMLIFrameElement>(null); useLayoutEffect(() => inner(ref.current!), [src]);
  return <iframe class="i-fitness-page" ref={ref} src={src} title={title} data-shown={shown || undefined} data-whole={whole || undefined} allow="bluetooth; fullscreen; screen-wake-lock" />;
}
