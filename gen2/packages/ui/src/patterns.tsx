// The shared patterns (person, receipt, sheet), and the frame they sit in. The other two, a moment and a plan, are in cards.tsx: all of this file is in the first
// load, so it has only what the frame draws with, and what goes with that.
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Button, Orb, RoundButton, Tile } from './base.tsx';
import { Glyph, type GlyphName } from './glyphs.tsx';
import { Open, Shut } from './open.tsx';

type Kids = { children?: ComponentChildren };

/* 2. person, and the row every list is made of */
export interface RowProps { title: ComponentChildren; detail?: ComponentChildren; end?: ComponentChildren; lead?: ComponentChildren; href?: string; onOpen?: () => void; on?: boolean; wrap?: boolean; /** only this person's devices can open it: a lock says so */ sealed?: boolean;
  /** buttons that come with the pointer or the focus, and only on a wide screen with a mouse. So each must be in the row's own menu too, and `end` a RowEnd, which gives way to them */ later?: ComponentChildren; unread?: number }
export const Row = ({ title, detail, end, lead, href, onOpen, on, wrap, sealed, later, unread }: RowProps) => <div class="i-li" data-on={on || undefined} data-one={wrap ? undefined : true}>{lead}<div class="i-li-b"><Open href={href} onOpen={onOpen}>{title}</Open>{detail && <p>{detail}</p>}</div>{(sealed || later || unread || (end !== undefined && end !== null && end !== false)) && <div class="i-li-end">{later && <div class="i-later">{later}</div>}{sealed && <Shut />}{end}{unread ? <span class="i-unread"><span class="i-sr">Unread: </span>{unread}</span> : null}</div>}</div>;
export const Rows = ({ children }: Kids) => <div class="i-ls">{children}</div>;
export const Person = ({ id, name, src, detail, end, unread, href, onOpen, on, glyph, group, you, sealed }: { sealed?: boolean; group?: boolean; /** yourself: the colour you are everywhere */ you?: boolean; id: string; name: string; src?: string; detail?: ComponentChildren; end?: ComponentChildren; unread?: number; href?: string; onOpen?: () => void; on?: boolean; glyph?: GlyphName }) =>
  <Row lead={<Avatar id={id} name={name} src={src} glyph={glyph} group={group} hue={you ? 'navy' : undefined} />} title={name} detail={detail} href={href} onOpen={onOpen} on={on} sealed={sealed} end={end} unread={unread} />;

/** A thing in a list: Person's twin, for whatever isn't one. */
export const Thing = ({ glyph, src, ...row }: Omit<RowProps, 'lead'> & { glyph: GlyphName; /** its own picture, small */ src?: string }) => <Row {...row} lead={<Tile glyph={glyph} src={src} />} />;


/* 4. receipt: what was done, and the way back */
export const Receipt = ({ title, children, onUndo, undone, action, undoLabel = 'Undo' }: Kids & { title: string; onUndo?: () => void; undone?: boolean; action?: ComponentChildren; undoLabel?: string }) =>
  <div class="i-card" role="status"><b>{undone ? 'Undone' : title}</b>{children && <p>{children}</p>}<div class="i-acts">{onUndo && !undone && <Button onClick={onUndo}>{undoLabel}</Button>}{action}</div></div>;
interface Toast { id: number; text: string; undo?: () => void; undoLabel?: string; /** it's about what's in the open item's column */ pane: boolean }
const toast = signal<Toast | null>(null); let toastTimer: ReturnType<typeof setTimeout> | undefined, toastId = 0, inPane = false;
/** (what's said is nearly always about whatever was last pressed, so it's shown over the column that's in) */
const used = (e: Event) => { const at = (e.target as Element | null)?.closest?.('.i-pane, .i-list, .i-side'); if (at) inPane = at.classList.contains('i-pane'); };
/** A receipt that passes: one line, with Undo when there's a way back. It stays while focus or a pointer is on it. */
export function say(text: string, undo?: () => void, undoLabel = 'Undo') { clearTimeout(toastTimer); toast.value = { id: ++toastId, text, undo, undoLabel, pane: inPane }; toastTimer = setTimeout(() => { toast.value = null; }, undo ? 9000 : 5000); }
/** Takes down what's been said, as whoever it was said to has gone. */
export const unsay = () => { toast.value = null; };
/** (nothing behind an open sheet can be seen well or touched, so the last one opened says what's happened since) */
const over = signal<object[]>([]);
export function Toasts({ sheet }: { sheet?: boolean }) {
  const me = useRef({}).current, from = useRef(sheet ? toastId : 0).current; useEffect(() => { if (!sheet) return; over.value = [...over.peek(), me]; return () => { over.value = over.peek().filter((x) => x !== me); }; }, []);
  useEffect(() => { if (sheet) return; for (const n of ['pointerdown', 'keydown']) document.addEventListener(n, used, true); return () => { for (const n of ['pointerdown', 'keydown']) document.removeEventListener(n, used, true); }; }, []);
  const last = toast.value, t = last && last.id > from && over.value.at(-1) === (sheet ? me : undefined) ? last : null, hold = () => clearTimeout(toastTimer), go = () => { clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.value = null; }, 4000); };
  // (Undo goes as it's pressed, so the cursor goes to the sheet it was over, or the column)
  const box = useRef<HTMLDivElement>(null), undo = (x: Toast) => { toast.value = null; x.undo!(); setTimeout(() => { if (document.activeElement && document.activeElement !== document.body) return; const at = box.current?.closest('dialog')?.querySelector<HTMLElement>(':scope > div') ?? ((x.pane && document.getElementById('pane')) || document.getElementById('main')); at?.focus({ preventScroll: true }); }, 50); };
  return <div class="i-live" aria-live="polite" ref={box}>{t && <div class="i-toast" key={t.id} data-pane={t.pane || undefined} onPointerEnter={hold} onPointerLeave={go} onFocusIn={hold} onFocusOut={go}><span>{t.text}</span>{t.undo && <Button onClick={() => undo(t)}>{t.undoLabel}</Button>}</div>}</div>;
}

/* 5. sheet: one job, over whatever you were doing */
/** The sheets that are up, or only now being shut as what was pressed in them opens another, and where the cursor goes after each. */
const up: { d: Element; was: HTMLElement[] }[] = [];
/** What has the cursor now, and what may have it if that's gone by the time it's given back: whatever the sheet it's in was opened from; or the message it's in, the next one or the one before, and then what they were all in. */
function cursorAt(): HTMLElement[] {
  const at = globalThis.document?.activeElement; if (!(at instanceof HTMLElement) || at === document.body) return up.at(-1)?.was ?? []; const sheet = at.closest('dialog'); if (sheet) return [at, ...up.find((x) => x.d === sheet)?.was ?? []];
  // (a list that's lost what was pressed says for itself where the cursor goes next: main and pane are only for a chat, which has nothing better)
  const msg = at.closest<HTMLElement>('[role="article"]'), pane = msg?.closest<HTMLElement>('#pane, #main'); if (!msg || !pane) return [at]; const all = [...pane.querySelectorAll<HTMLElement>('[role="article"]')], n = all.indexOf(msg); return [at, ...all.slice(n), ...all.slice(0, n).reverse(), pane];
}
/** Takes one that's being shut back down, once that's here (more/motion.ts): told before it goes, and again once it has. */
export const goes: { down?: (sheet: HTMLElement) => () => void } = {};
export function Sheet({ title, onClose, children, footer, open = true }: Kids & { title: string; onClose: () => void; footer?: ComponentChildren; open?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), tidy = useRef<() => void>(undefined);
  const ask = useRef(onClose), from = useRef<HTMLElement[] | undefined>(undefined); ask.current = onClose; if (!open) from.current = undefined; else from.current ??= cursorAt();
  useEffect(() => {
    const d = ref.current, was = from.current ?? []; if (!d || !open) return; const it = { d, was }; up.push(it); if (!d.open) d.showModal();
    // (a browser shuts it by itself at a second Escape, or a second Back, without asking. It's put back, and asked for as ever.)
    const shut = () => { if (d.isConnected && !d.open) { d.showModal(); ask.current(); } };
    d.addEventListener('close', shut); tidy.current = () => { d.removeEventListener('close', shut); const gone = d.open && goes.down?.(d); if (d.open) d.close();
      // (back to what opened it: a browser forgets, when something in the sheet took the cursor as it opened)
      queueMicrotask(() => { up.splice(up.indexOf(it), 1); if (gone && !d.isConnected) gone(); const on = document.activeElement; if (!on || on === document.body) was.find((x) => x.isConnected && !x.matches(':disabled') && x.getClientRects().length)?.focus(); }); };
  }, [open]);
  // (as it goes, not after: an effect's own tidying waits for the next paint, and a key pressed before then would be nobody's)
  useLayoutEffect(() => () => { tidy.current?.(); tidy.current = undefined; }, [open]);
  if (!open) return null;
  return <dialog class="i-sheet" ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <header><h2 id={id}>{title}</h2><RoundButton glyph="close" label="Close" onClick={onClose} /></header><div tabIndex={-1}>{children}</div>{footer && <footer>{footer}</footer>}<Toasts sheet /></dialog>;
}

/** Keeps what's just opened inside the window: along it as far as it needs to go, and over what opened it when there's no room under that. */
function within(pop: HTMLElement) {
  const r = pop.getBoundingClientRect(), by = r.left < 8 ? 8 - r.left : Math.min(0, document.documentElement.clientWidth - 8 - r.right); if (by) pop.style.transform = `translateX(${by}px)`;
  // (a sheet scrolls to all of it, and has a foot of its own)
  const dock = document.querySelector('.i-dock')?.getBoundingClientRect(), foot = dock?.height ? dock.top : innerHeight - 8; if (r.bottom > foot && r.height + 8 < pop.parentElement!.getBoundingClientRect().top && !pop.closest('dialog')) Object.assign(pop.style, { top: 'auto', bottom: '100%' });
}
/** A short list of actions from one button. */
export interface MenuItem { label: string; glyph?: GlyphName; onPick?: () => void; href?: string; on?: boolean; /** it has an address, but isn't a part of the place: Title keeps it in a menu */ aside?: true }
export function Menu({ label, glyph = 'more', items, title }: { label: string; glyph?: GlyphName; items: MenuItem[]; title?: ComponentChildren }) {
  const [open, set] = useState(false), box = useRef<HTMLDivElement>(null);
  // (the cursor's in it by the time it's seen, so a key pressed straight away isn't lost)
  useLayoutEffect(() => {
    if (!open) return; const el = box.current!; within(el.querySelector('.i-pop')!); (el.querySelector('.i-pop [aria-current], .i-pop button, .i-pop a') as HTMLElement | null)?.focus();
    const away = (e: Event) => { if (!el.contains(e.target as Node)) set(false); }; document.addEventListener('pointerdown', away); return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const shut = () => { set(false); (box.current!.querySelector('[aria-haspopup]') as HTMLElement | null)?.focus(); };
  return <div class="i-anchor" ref={box} onKeyDown={(e) => {
    if (!open) return; if (e.key === 'Escape') { e.stopPropagation(); return shut(); } const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const all = [...box.current!.querySelectorAll<HTMLElement>('.i-pop button, .i-pop a')]; all[(all.indexOf(document.activeElement as HTMLElement) + d + all.length) % all.length]?.focus();
  }}>{title ? <button type="button" class="i-menu-title" aria-haspopup="menu" aria-expanded={open} onClick={() => set(!open)}><h1>{title}</h1><Glyph name="down" /><span class="i-sr">{label}</span></button> : <RoundButton glyph={glyph} label={label} popup="menu" expanded={open} onClick={() => set(!open)} kind="plain" />}
    {open && <div class="i-pop" role="menu" style={title ? { insetInlineStart: 0, top: '100%' } : { insetInlineEnd: 0, top: '100%' }}>{items.map((m) => m.href ? <a role="menuitem" key={m.label} href={m.href} aria-current={m.on ? 'page' : undefined} onClick={() => set(false)}>{m.glyph && <Glyph name={m.glyph} />}{m.label}</a> : <button type="button" role="menuitem" key={m.label} aria-current={m.on ? 'true' : undefined} onClick={() => { shut(); m.onPick?.(); }}>{m.glyph && <Glyph name={m.glyph} />}{m.label}</button>)}</div>}</div>;
}

/* the frame */
export type Place = 'day' | 'people' | 'library' | 'ask';
export const places: { id: Place; label: string; href: string }[] = [{ id: 'day', label: 'Today', href: '/' }, { id: 'people', label: 'People', href: '/people' }, { id: 'library', label: 'Library', href: '/library' }, { id: 'ask', label: 'Ask', href: '/ask' }];
export interface SideLink { label: string; href: string; on?: boolean; /** for an app by itself: what it's marked with, and what's at its end */ glyph?: GlyphName; end?: string }
/** Closes the open item by key: from anywhere inside it but words being written, or when nothing has the focus, as when it was the first thing opened. A sheet
 *  over it has Escape to itself, though what had the focus in there may have gone. */
function useEscape(open: boolean, onClose?: () => void): void {
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    if (!open) return; const key = (e: KeyboardEvent) => { const on = e.target as Element; if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]') && (on === document.body || on.closest('#pane')) && !on.closest('dialog, input:not([type="range"]), textarea, select, [contenteditable]')) close.current?.(); };
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
  }, [open]);
}
/** `pane` is the open item: the third column on a wide screen, over the list on a narrow one. When it isn't `paneOpen` it's only
 *  something worth seeing beside the list, on a wide screen: `onUsePane` hears the first time someone does anything with it, and
 *  `onScrollPane` when they only look further down it, or come to it by key. `wide` gives a deep app both columns. `whole` gives the screen all of it: no places, dock or anything beside it.
 *  An open item is read 760px wide at most and an app 1080px, whatever the screen: a part made to fill it, as a week or a chat is, has `data-fill` on its
 *  outermost element. */
export function Frame({ place, pinned = [], spaces = [], pane, paneOpen, onClosePane, onUsePane, onScrollPane, settings, wide, whole, children, paneTitle }: Kids & { place?: Place; pinned?: SideLink[]; spaces?: SideLink[]; pane?: ComponentChildren; paneOpen?: boolean; onClosePane?: () => void; onUsePane?: () => void; onScrollPane?: () => void; /** it's Settings that's open */ settings?: boolean; wide?: boolean; whole?: boolean; paneTitle?: string }) {
  // (on a phone the open item covers everything else: nothing under it can be reached until it's closed)
  const covered = useNarrow() && !!pane && !!paneOpen;
  useEscape(!!pane && !!paneOpen, onClosePane);
  // (a finger may only be scrolling it, so for one it's the tap that counts. A letter with a look of its own is a page of its own:
  //  all that's heard of a press in there is that the focus has gone to it, as it also does when it's reached with Tab)
  const use = paneOpen ? undefined : onUsePane, side = useRef<HTMLElement>(null), used = useRef(use), tabbed = useRef(0); used.current = use;
  useEffect(() => {
    if (!pane || paneOpen) return; const key = (e: KeyboardEvent) => { if (e.key === 'Tab') tabbed.current = e.timeStamp; }, gone = (e: Event) => { const by = e.timeStamp - tabbed.current; setTimeout(() => { const on = document.activeElement; if (on instanceof HTMLIFrameElement && side.current?.contains(on) && by > 300) used.current?.(); }); };
    addEventListener('keydown', key, true); addEventListener('blur', gone); return () => { removeEventListener('keydown', key, true); removeEventListener('blur', gone); };
  }, [!!pane, paneOpen]);
  if (whole) return <div class="i-whole"><main id="main" tabIndex={-1}>{children}</main><Toasts /></div>;
  // (a space is in Library, but where it has a line of its own only that one is marked)
  const nearer = [...pinned, ...spaces].some((l) => l.on), group = (name: string, all: SideLink[]) => all.length > 0 && <><small>{name}</small>{all.map((l) => <a key={l.href} href={l.href} aria-current={l.on ? 'page' : undefined}>{l.label}</a>)}</>;
  return <div class="i-frame" data-wide={wide || undefined} data-solo={!wide && !pane || undefined}>
    <nav class="i-side" aria-label="Places">{places.map((p) => <a key={p.id} href={p.href} aria-current={p.id === place && !nearer ? 'page' : undefined}>{p.label}</a>)}{group('Pinned', pinned)}{group('Spaces', spaces)}<div class="i-side-end"><a href="/settings" aria-current={settings ? 'page' : undefined}>Settings</a></div></nav>
    <div class="i-list" inert={covered}><main id="main" tabIndex={-1}>{children}</main></div>
    {pane && <section class="i-pane" id={paneOpen ? 'pane' : 'beside'} tabIndex={-1} data-open={paneOpen || undefined} aria-label={paneTitle ?? 'Details'} ref={side}
      onPointerDownCapture={(e) => { if (e.button === 0 && e.pointerType === 'mouse') use?.(); }} onClickCapture={() => use?.()} onKeyDownCapture={(e) => { if (/^(Page|Arrow|Home|End)/.test(e.key)) onScrollPane?.(); else if (!/^(Tab|Shift|Control|Alt|Meta|Escape)/.test(e.key)) use?.(); }} onWheel={onScrollPane} onTouchMove={onScrollPane} onFocusCapture={onScrollPane}>{paneOpen && onClosePane && <div class="i-back"><RoundButton glyph="back" label="Back" onClick={onClosePane} kind="plain" /></div>}{pane}</section>}
    <nav class="i-dock" aria-label="Places" inert={covered}>{places.map((p) => <a key={p.id} href={p.href} aria-current={p.id === place ? 'page' : undefined}>{p.id === 'ask' ? <Orb awake={p.id === place} /> : <Glyph name={p.id} />}{p.label}</a>)}</nav><Toasts /></div>;
}
/** An app by itself, at an address of its own: no places and no dock. What it has is beside it where there's room, and at the end of everything is the way to
 *  the rest of InFlite. `parts` are its other pages, and `kept` what's theirs in it, under `keptAs`. */
export function FrameAlone({ name, parts, kept, keptAs, home, pane, onClosePane, paneTitle, children }: Kids & { name: string; parts: SideLink[]; kept: SideLink[]; keptAs: string; home: string; pane?: ComponentChildren; onClosePane?: () => void; paneTitle?: string }) {
  const covered = useNarrow() && !!pane; useEscape(!!pane, onClosePane);
  const line = (l: SideLink) => <a key={l.href} href={l.href} aria-current={l.on ? 'page' : undefined}>{l.glyph && <Glyph name={l.glyph} />}<span>{l.label}</span>{l.end && <b>{l.end}</b>}</a>;
  return <div class="i-frame" data-alone data-wide><nav class="i-side" aria-label={name}>{parts.map(line)}{kept.length > 0 && <><small>{keptAs}</small>{kept.map(line)}</>}<div class="i-side-end"><a href={home}>Open InFlite</a></div></nav>
    <div class="i-list" inert={covered}><main id="main" tabIndex={-1}>{children}</main><footer class="i-alone-out"><a href={home}>Open InFlite</a></footer></div>
    {pane && <section class="i-pane" id="pane" tabIndex={-1} data-open aria-label={paneTitle ?? 'Details'}>{onClosePane && <div class="i-back"><RoundButton glyph="back" label="Back" onClick={onClosePane} kind="plain" /></div>}{pane}</section>}<Toasts /></div>;
}
const PHONE = '(max-width: 699.98px)', WIDE = '(min-width: 1080px)';
/** Hears whether there's room for the open item beside its list, now and whenever that changes. */
export function whenWide(hear: (on: boolean) => void): void { const m = matchMedia(WIDE); m.addEventListener('change', () => hear(m.matches)); hear(m.matches); }
/** True on a phone: for what an open item covers, and the few words that are said shorter there. */
export function useNarrow(): boolean { const [on, set] = useState(() => typeof matchMedia === 'function' && matchMedia(PHONE).matches); useEffect(() => { const m = matchMedia(PHONE), f = () => set(m.matches); m.addEventListener('change', f); /* (it may have changed since it was drawn) */ f(); return () => m.removeEventListener('change', f); }, []); return on; }
/** What a place's `sections` come to where there's room: its parts, in a row, and the rest for a menu. One part by itself isn't worth a row. */
export function partsOf(all: MenuItem[]): { pills: MenuItem[]; rest: MenuItem[] } { const pills = all.filter((m) => m.href && !m.aside); return pills.length > 1 ? { pills, rest: all.filter((m) => !pills.includes(m)) } : { pills: [], rest: all }; }
/** A place's title: large at the top, a slim bar once it has scrolled away. `sections` is everything the place has and can do, once: on a phone they're a
 *  menu behind the title, and with more room its parts are a row under it and the rest are in “More for” it, so nothing's out of reach at any width. With `row` its parts are a row on a phone too, that goes
 *  along sideways where it's longer than there's room for, and the menu has the rest (`useAlong`, for whoever asks for one). A
 *  screen with no parts gives none, and puts a Menu of its own in `end`. */
export function Title({ title, detail, part, end, sections, row, back, slim: said }: { title: string; /** what it's in, when that isn't one of the four places */ back?: { label: string; href: string }; detail?: ComponentChildren; /** which of its parts is open, where `detail` has nothing to say: only for a phone, as the row of them says it anywhere else */ part?: string; end?: ComponentChildren; sections?: MenuItem[]; row?: boolean; /** what the slim bar says, when it isn't the title: the day being read */ slim?: string }) {
  const mark = useRef<HTMLElement>(null), [slim, set] = useState(false), narrow = useNarrow(), { pills, rest } = partsOf(sections ?? []), rowed = narrow && !!row && pills.length > 0, inner = rowed ? rest : sections ?? [], inside = narrow && inner.length > 0, more = !narrow && rest.length > 0, under = detail || (narrow && part);
  useEffect(() => { if (!mark.current || !('IntersectionObserver' in globalThis)) return; const o = new IntersectionObserver(([e]) => set(!e!.isIntersecting)); o.observe(mark.current); return () => o.disconnect(); }, []);
  return <><div class="i-slim" data-on={slim || undefined} aria-hidden="true"><div>{said ?? title}</div></div><header class="i-title" ref={mark}>{back && <RoundButton glyph="back" label={back.label} href={back.href} kind="plain" />}<div>{inside ? <Menu label="Sections" title={title} items={inner} /> : <h1>{title}</h1>}{under && <p>{under}</p>}</div>{(more || end) && <div class="i-title-end">{more && <Menu label={`More for ${title}`} items={rest} />}{end}</div>}</header>
    {(!narrow || rowed) && pills.length > 0 && <nav class="i-parts" aria-label={title} data-row={rowed || undefined}>{pills.map((m) => <a key={m.label} href={m.href} aria-current={m.on ? 'page' : undefined}>{m.label}</a>)}</nav>}</>;
}
/** You: opens settings, from every place. */
export const You = ({ id, name, src }: { id: string; name: string; src?: string }) => <a class="i-open" href="/settings" aria-label="Settings"><Avatar id={id} name={name} src={src} hue="navy" /></a>;

/** `whole`: anywhere on it opens it, and it has a row's arrow to say so. For one with nothing else on it to press. */
export const Card = ({ title, children, actions, href, onOpen, on, whole }: Kids & { whole?: boolean; title?: ComponentChildren; actions?: ComponentChildren; href?: string; onOpen?: () => void; on?: boolean }) =>
  <div class="i-card" data-on={on || undefined} data-whole={whole || undefined} style={{ position: 'relative' }}>{title && <Open href={href} onOpen={onOpen}>{title}</Open>}{whole && <Glyph name="next" />}{children && <div class="i-card-p">{children}</div>}{actions && <div class="i-acts">{actions}</div>}</div>;

/** Joining and signing in. `actions` sit at the foot, and `links` under them: smaller, side by side. No title: which page it'll be isn't known yet. `front`: in a Lakeside, it stands on the
 *  picture itself, where any other step is a sheet over it. */
export const Welcome = ({ title, hello, orb, children, actions, links, lead, front }: Kids & { title?: string; /** shown in place of the title, which is still what's read out */ hello?: ComponentChildren; orb?: boolean; lead?: ComponentChildren; actions?: ComponentChildren; links?: ComponentChildren; front?: boolean }) => <main class="i-welcome" id="main" data-front={front || undefined}><div>{orb && <Orb size="medium" />}{title && <h1 tabIndex={-1}>{hello ? <><span class="i-sr">{title}</span>{hello}</> : title}</h1>}{lead && <p>{lead}</p>}{children}{actions && <div class="i-end">{actions}{links && <div class="i-welcome-links">{links}</div>}</div>}</div></main>;
