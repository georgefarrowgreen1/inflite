// What the day, an item, a trip and a space needed: a month to pick from, days that join on above without the page
// jumping, a file's own preview, and words and links that lead out of InFlite.
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Tile } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { linked } from './linked.ts';

type Kids = { children?: ComponentChildren };

/* ---- a month ---- */
/** `n`: how much is on that day. `label` is all of it in words: "Saturday 26 December, 3 things". */
export interface MonthDay { day: string; label: string; n: number; href: string; today?: boolean; on?: boolean; /** it belongs to the month before or after */ out?: boolean }
export const Month = ({ label, heads, weeks, onPick }: { label: string; heads: { short: string; long: string }[]; weeks: MonthDay[][]; onPick?: () => void }) =>
  <table class="i-day-month"><caption class="i-sr">{label}</caption><thead><tr>{heads.map((h) => <th key={h.long} scope="col" abbr={h.long}><span aria-hidden="true">{h.short}</span><span class="i-sr">{h.long}</span></th>)}</tr></thead>
    <tbody>{weeks.map((w) => <tr key={w[0]!.day}>{w.map((d) => <td key={d.day}><a href={d.href} aria-label={d.label} aria-current={d.today ? 'date' : undefined} data-on={d.on || undefined} data-out={d.out || undefined} onClick={onPick}><b>{Number(d.day.slice(8))}</b><i aria-hidden="true">{Array.from({ length: Math.min(3, d.n) }, (_, i) => <u key={i} />)}</i></a></td>)}</tr>)}</tbody></table>;

/* ---- days without end ---- */
/** What scrolls: the list's own box on a wide screen, the page on any other. Null for the page. */
const rollerOf = (e: Element | null) => { for (let x = e?.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowY)) return x; return null; };
const topOf = (box: HTMLElement | null) => box ? box.scrollTop : scrollY;
/** One stretch of days, named, so that `Days` can say which is being read. */
export const DayPart = ({ day, label, children }: Kids & { day: string; label: string }) => <section class="i-day" data-day={day} aria-label={label}>{children}</section>;
/** Said in place of lines, under a day's name. */
export const DayNote = ({ children }: Kids) => <p class="i-day-note">{children}</p>;
/** Days that go on both ways. What's before is only fetched once someone scrolls up past the top (or uses the button that
 *  shows itself to a keyboard), and joins on above what they were reading without moving it. */
export function Days({ before, onBefore, beforeLabel, onAfter, onReading, children }: Kids & { before?: ComponentChildren; onBefore?: () => void; beforeLabel: string; /** the end is near: leave it out while more is on its way */ onAfter?: () => void; /** the day at the top, or null at the start */ onReading?: (day: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null), above = useRef<HTMLDivElement>(null), end = useRef<HTMLDivElement>(null), tall = useRef(0), on = !!before, told = useRef({ onBefore, onAfter, onReading }); told.current = { onBefore, onAfter, onReading };
  // (held by its foot: whatever grows above, what's being read stays where it is)
  useLayoutEffect(() => {
    const el = above.current!; const see = () => { const h = el.offsetHeight, by = h - tall.current; tall.current = h; if (by) (rollerOf(box.current) ?? window).scrollBy({ top: by, behavior: 'instant' }); };
    /* (with nothing above it yet there's nothing to keep in place, and to ask would lay the whole page out) */ if (el.firstChild) see(); const o = new ResizeObserver(see); o.observe(el); return () => o.disconnect();
  }, []);
  useEffect(() => {
    const roller = rollerOf(box.current), el: HTMLElement | Window = roller ?? window; let last = 0, start = 0; if (!onBefore) return;
    const want = () => { if (topOf(roller) > 1 || document.querySelector('dialog[open]') || Date.now() - last < 400) return; last = Date.now(); told.current.onBefore?.(); };
    const wheel = (e: Event) => { if ((e as WheelEvent).deltaY < 0) want(); }, down = (e: Event) => { start = (e as TouchEvent).touches[0]!.clientY; }, move = (e: Event) => { if ((e as TouchEvent).touches[0]!.clientY - start > 24) want(); };
    const key = (e: KeyboardEvent) => { if (['ArrowUp', 'PageUp', 'Home'].includes(e.key) && !(e.target as Element).closest('input, textarea, select, [role=menu], [role=radiogroup], #pane, dialog')) want(); };
    el.addEventListener('wheel', wheel, { passive: true }); el.addEventListener('touchstart', down, { passive: true }); el.addEventListener('touchmove', move, { passive: true }); addEventListener('keydown', key);
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('touchstart', down); el.removeEventListener('touchmove', move); removeEventListener('keydown', key); };
  }, [!onBefore]);
  useEffect(() => { if (!onAfter || !end.current) return; const o = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) told.current.onAfter?.(); }, { root: rollerOf(box.current), rootMargin: '0px 0px 600px 0px' }); o.observe(end.current); return () => o.disconnect(); }, [!onAfter]);
  useEffect(() => {
    if (!onReading) return; const roller = rollerOf(box.current), el: HTMLElement | Window = roller ?? window; let due = 0, was: string | null = null;
    const look = () => { due = 0; const line = (roller?.getBoundingClientRect().top ?? 0) + 64; let at: string | null = null; for (const d of box.current?.querySelectorAll<HTMLElement>('[data-day]') ?? []) if (d.getBoundingClientRect().top <= line) at = d.dataset.day!; if (topOf(roller) < 8) at = null; if (at !== was) told.current.onReading?.(was = at); };
    const soon = () => { due ||= requestAnimationFrame(look); }; el.addEventListener('scroll', soon, { passive: true }); return () => { el.removeEventListener('scroll', soon); cancelAnimationFrame(due); };
  }, [!onReading]);
  return <div class="i-day-all" ref={box}><div ref={above}>{before}</div><div class="i-day-from" data-held={on || undefined}>{onBefore && <button type="button" class="i-btn i-day-before" onClick={onBefore}>{beforeLabel}</button>}{children}<div ref={end} /></div></div>;
}

/** Part of a day that's folded away: a quiet line that says what's in it, and opens with one press. With a `title`, such as a day's own name, that's what's pressed,
 *  and the line is under it only while it's shut. What's in it is always on the page, so that it's printed, and a browser that can look in it opens it when it finds something. */
export function DayFold({ title, label, open, onToggle, picture, children }: Kids & { title?: string; label: string; open: boolean; onToggle: (open: boolean) => void; /** what's in it, drawn small at the row's end while it's shut */ picture?: ComponentChildren }) {
  const id = useId(), box = useRef<HTMLDivElement>(null), told = useRef(onToggle); told.current = onToggle;
  useLayoutEffect(() => { box.current!.toggleAttribute('hidden', !open); if (!open) box.current!.setAttribute('hidden', 'until-found'); }, [open]);
  useEffect(() => { const e = box.current!, found = () => told.current(true); e.addEventListener('beforematch', found); return () => e.removeEventListener('beforematch', found); }, []);
  const button = (words: string) => <button type="button" aria-expanded={open} aria-controls={id} aria-describedby={title && !open ? `${id}s` : undefined} onClick={() => onToggle(!open)}><span class="i-day-fold-words">{words}</span><Glyph name="down" /></button>;
  return <div class="i-day-fold"><div class="i-day-fold-h" data-titled={!!title || undefined}>{title ? <h2>{button(title)}</h2> : button(label)}{title && !open && <p class="i-day-fold-says" id={`${id}s`}>{label}</p>}{picture && !open && <div class="i-day-fold-pic">{picture}</div>}</div><div class="i-day-fold-in" id={id} ref={box} hidden={!open}>{children}</div></div>;
}

/* ---- leading out ---- */
/** A button that opens something outside InFlite, or a file, beside it. `save` keeps a copy instead. */
export const Out = ({ href, children, glyph, save, label, kind }: Kids & { href: string; kind?: 'go'; glyph?: GlyphName; save?: string; label?: string }) =>
  <a class="i-btn" href={href} data-kind={kind} aria-label={label} {...(save === undefined ? { target: '_blank', rel: 'noopener noreferrer' } : { download: save })}>{glyph && <Glyph name={glyph} />}{children}</a>;
/** Names that open something, one after another in a sentence's place. `apart`: they stand by themselves, each large enough to press. */
export const Links = ({ items, apart }: { items: { label: string; href: string; out?: boolean }[]; apart?: boolean }) => <p class="i-day-links" data-apart={apart || undefined}>{items.map((x, i) => <span key={x.href}><a href={x.href} {...(x.out ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{x.label}</a>{!apart && i < items.length - 1 ? ', ' : ''}</span>)}</p>;
type Linked = { text: string; /** where an email address in it leads; without this it's left as words */ mailTo?: (address: string) => string };
/** Words someone else wrote, with the addresses in them made into links. */
export const Linkify = ({ text, mailTo }: Linked) => <>{linked(text, mailTo).map((b, i) => b.href ? <a key={i} href={b.href} {...(b.href.startsWith('/') ? {} : { target: '_blank', rel: 'noopener noreferrer nofollow' })}><bdi dir="ltr">{b.text}</bdi></a> : b.text)}</>;
/** The same by themselves, as they were typed: their own lines and gaps are kept. */
export const Written = ({ children: text, mailTo, quiet }: { children: string; mailTo?: Linked['mailTo']; quiet?: boolean }) => <div class="i-day-said" dir="auto" data-quiet={quiet || undefined}><Linkify text={text.trim()} mailTo={mailTo} /></div>;

/* ---- what's in a file ---- */
/** A picture, a recording or a film, shown where it is; `fail` is what to say when this device can't. Pages are a quiet card with the two ways to them, so
 *  a screen adds neither of its own: a browser's own viewer, with its own tools, never goes inside ours. `onOpen`: a picture that's pressed is looked at
 *  larger, which there has to be a button for too. */
export function Preview({ kind, src, label, fail, onOpen }: { kind: 'picture' | 'pages' | 'sound' | 'film'; src: string; label: string; fail: ComponentChildren; onOpen?: () => void }) {
  const [bad, set] = useState(false), lost = () => set(true); useEffect(() => { set(false); }, [src]);
  if (bad) return <div class="i-day-lost" role="status">{fail}</div>;
  if (kind === 'picture') return <img class="i-day-pic" src={src} alt={label} data-opens={!!onOpen || undefined} onClick={onOpen} onError={lost} />;
  if (kind === 'pages') return <div class="i-card i-day-pages"><Tile glyph="file" /><p>It opens in a tab of its own.</p><div class="i-acts"><Out href={src}>Open it</Out><Out href={src} save={label}>Download</Out></div></div>;
  return kind === 'sound' ? <audio class="i-day-play" src={src} controls preload="metadata" aria-label={label} onError={lost} /> : <video class="i-day-play" src={src} controls preload="metadata" playsInline aria-label={label} onError={lost} />;
}
