// The five shared patterns (moment, person, plan, receipt, sheet), and the frame they sit in.
import type { ComponentChildren, TargetedClipboardEvent, TargetedDragEvent, TargetedKeyboardEvent } from 'preact';
import { signal } from '@preact/signals';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Button, Check, Orb, RoundButton, Source, Tile, typedIn } from './base.tsx';
import { Glyph, type GlyphName } from './glyphs.tsx';

type Kids = { children?: ComponentChildren };
/** Opening something is a link when it has an address, a button when it doesn't. */
const Open = ({ href, onOpen, children }: Kids & { href?: string; onOpen?: () => void }) =>
  href ? <a class="i-open" href={href}>{children}</a> : onOpen ? <button type="button" class="i-open" onClick={onOpen}>{children}</button> : <b>{children}</b>;

/* 1. moment: one line of a day. Once it's past it's only its time and its name (and its lock, if it's sealed), and what can still be done about it is where it opens.
   (When it doesn't open, it keeps what it says.) */
export interface MomentProps { time: string; dateTime?: string; title: ComponentChildren; detail?: ComponentChildren; source?: string; sealed?: boolean; shared?: boolean; actions?: ComponentChildren; href?: string; onOpen?: () => void; on?: boolean; past?: boolean }
export function Moment({ time, dateTime, title, detail, source, sealed, shared, actions, href, onOpen, on, past }: MomentProps) {
  const line = past && !!(href || onOpen); if (line) { detail = source = undefined; actions = undefined; }
  const from = source && <Source sealed={sealed} shared={shared}>{source}</Source>;
  return <div class="i-moment" data-past={line ? 'line' : past || undefined}>{dateTime ? <time dateTime={dateTime}>{time}</time> : <span>{time}</span>}
    <div class="i-card" data-on={on || undefined}><Open href={href} onOpen={onOpen}>{title}</Open>{line && sealed && <Shut />}{detail && <p>{detail}</p>}{actions ? <div class="i-acts">{actions}{from}</div> : from}</div></div>;
}
/** The line between what has happened and what is next. */
export const Now = ({ children }: Kids) => <div class="i-now">{children}</div>;

/* 2. person, and the row every list is made of */
export interface RowProps { title: ComponentChildren; detail?: ComponentChildren; end?: ComponentChildren; lead?: ComponentChildren; href?: string; onOpen?: () => void; on?: boolean; wrap?: boolean; /** only this person's devices can open it: a lock says so */ sealed?: boolean;
  /** buttons that come with the pointer or the focus, and only on a wide screen with a mouse. So each must be in the row's own menu too, and `end` a RowEnd, which gives way to them */ later?: ComponentChildren; unread?: number }
const Shut = () => <Glyph name="lock" label="Sealed" />;
export const Row = ({ title, detail, end, lead, href, onOpen, on, wrap, sealed, later, unread }: RowProps) => <div class="i-li" data-on={on || undefined} data-one={wrap ? undefined : true}>{lead}<div class="i-li-b"><Open href={href} onOpen={onOpen}>{title}</Open>{detail && <p>{detail}</p>}</div>{(sealed || later || unread || (end !== undefined && end !== null && end !== false)) && <div class="i-li-end">{later && <div class="i-later">{later}</div>}{sealed && <Shut />}{end}{unread ? <span class="i-unread"><span class="i-sr">Unread: </span>{unread}</span> : null}</div>}</div>;
export const Rows = ({ children }: Kids) => <div class="i-ls">{children}</div>;
export const Person = ({ id, name, src, detail, end, unread, href, onOpen, on, glyph, group, you, sealed }: { sealed?: boolean; group?: boolean; /** yourself: the colour you are everywhere */ you?: boolean; id: string; name: string; src?: string; detail?: ComponentChildren; end?: ComponentChildren; unread?: number; href?: string; onOpen?: () => void; on?: boolean; glyph?: GlyphName }) =>
  <Row lead={<Avatar id={id} name={name} src={src} glyph={glyph} group={group} hue={you ? 'navy' : undefined} />} title={name} detail={detail} href={href} onOpen={onOpen} on={on} sealed={sealed} end={end} unread={unread} />;

/** A thing in a list: Person's twin, for whatever isn't one. */
export const Thing = ({ glyph, src, ...row }: Omit<RowProps, 'lead'> & { glyph: GlyphName; /** its own picture, small */ src?: string }) => <Row {...row} lead={<Tile glyph={glyph} src={src} />} />;

/* 3. plan: what Ask proposes. Nothing happens until it's approved. */
export interface PlanLine { id: string; when?: string; text: ComponentChildren; on: boolean }
export function Plan({ title = 'Here’s a plan', lines, onApprove, onChange, onToggle, busy, held, note = 'Nothing happens until you approve.' }: { title?: string; lines: PlanLine[]; onApprove: () => void; onChange: () => void; onToggle?: (id: string, on: boolean) => void; busy?: boolean; /** it can't be approved as it is: the note says why */ held?: boolean; note?: ComponentChildren }) {
  const n = lines.filter((l) => l.on).length;
  return <div class="i-card i-plan"><b>{title}</b><ol>{lines.map((l) => <li key={l.id} data-off={l.on ? undefined : true}><span>{l.when && <><strong>{l.when}</strong> </>}{l.text}</span>{onToggle && lines.length > 1 && <Check label={`Include: ${l.when ?? ''} ${typeof l.text === 'string' ? l.text : ''}`} on={l.on} onChange={(v) => onToggle(l.id, v)} />}</li>)}</ol>
    <div class="i-acts"><Button kind="go" onClick={onApprove} disabled={busy || held || !n}>{lines.length === 1 ? 'Approve' : n === lines.length ? `Approve all ${n}` : `Approve ${n}`}</Button><Button onClick={onChange} disabled={busy}>Change</Button></div><p class="i-note" aria-live="polite">{note}</p></div>;
}

/* 4. receipt: what was done, and the way back */
export const Receipt = ({ title, children, onUndo, undone, action, undoLabel = 'Undo' }: Kids & { title: string; onUndo?: () => void; undone?: boolean; action?: ComponentChildren; undoLabel?: string }) =>
  <div class="i-card" role="status"><b>{undone ? 'Undone' : title}</b>{children && <p>{children}</p>}<div class="i-acts">{onUndo && !undone && <Button onClick={onUndo}>{undoLabel}</Button>}{action}</div></div>;
interface Toast { id: number; text: string; undo?: () => void; undoLabel?: string; /** it's about what's in the open item's column */ pane: boolean }
const toast = signal<Toast | null>(null); let toastTimer: ReturnType<typeof setTimeout> | undefined, toastId = 0, inPane = false;
/** (what's said is nearly always about whatever was last pressed, so it's shown over the column that's in) */
const used = (e: Event) => { const at = (e.target as Element | null)?.closest?.('.i-pane, .i-list, .i-side'); if (at) inPane = at.classList.contains('i-pane'); };
/** A receipt that passes: one line, with Undo when there's a way back. It stays while focus or a pointer is on it. */
export function say(text: string, undo?: () => void, undoLabel = 'Undo') { clearTimeout(toastTimer); toast.value = { id: ++toastId, text, undo, undoLabel, pane: inPane }; toastTimer = setTimeout(() => { toast.value = null; }, undo ? 9000 : 5000); }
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
export function Sheet({ title, onClose, children, footer, open = true }: Kids & { title: string; onClose: () => void; footer?: ComponentChildren; open?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  const ask = useRef(onClose), from = useRef<HTMLElement[] | undefined>(undefined); ask.current = onClose; if (!open) from.current = undefined; else from.current ??= cursorAt();
  useEffect(() => {
    const d = ref.current, was = from.current ?? []; if (!d || !open) return; const it = { d, was }; up.push(it); if (!d.open) d.showModal();
    // (a browser shuts it by itself at a second Escape, or a second Back, without asking. It's put back, and asked for as ever.)
    const shut = () => { if (d.isConnected && !d.open) { d.showModal(); ask.current(); } };
    d.addEventListener('close', shut); return () => { d.removeEventListener('close', shut); if (d.open) d.close();
      // (back to what opened it: a browser forgets, when something in the sheet took the cursor as it opened)
      queueMicrotask(() => { up.splice(up.indexOf(it), 1); const on = document.activeElement; if (!on || on === document.body) was.find((x) => x.isConnected && !x.matches(':disabled') && x.getClientRects().length)?.focus(); }); };
  }, [open]);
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
export const places: { id: Place; label: string; href: string }[] = [{ id: 'day', label: 'Day', href: '/' }, { id: 'people', label: 'People', href: '/people' }, { id: 'library', label: 'Library', href: '/library' }, { id: 'ask', label: 'Ask', href: '/ask' }];
export interface SideLink { label: string; href: string; on?: boolean }
/** `pane` is the open item: the third column on a wide screen, over the list on a narrow one. When it isn't `paneOpen` it's only
 *  something worth seeing beside the list, on a wide screen: `onUsePane` hears the first time someone does anything with it, and
 *  `onScrollPane` when they only look further down it, or come to it by key. `wide` gives a deep app both columns. `whole` gives the screen all of it: no places, dock or anything beside it.
 *  An open item is read 760px wide at most and an app 1080px, whatever the screen: a part made to fill it, as a week or a chat is, has `data-fill` on its
 *  outermost element. */
export function Frame({ place, pinned = [], spaces = [], pane, paneOpen, onClosePane, onUsePane, onScrollPane, settings, wide, whole, children, paneTitle }: Kids & { place?: Place; pinned?: SideLink[]; spaces?: SideLink[]; pane?: ComponentChildren; paneOpen?: boolean; onClosePane?: () => void; onUsePane?: () => void; onScrollPane?: () => void; /** it's Settings that's open */ settings?: boolean; wide?: boolean; whole?: boolean; paneTitle?: string }) {
  // (on a phone the open item covers everything else: nothing under it can be reached until it's closed)
  const covered = useNarrow() && !!pane && !!paneOpen;
  // (Escape closes it from anywhere inside it but words being written, or when nothing has the focus, as when it was the first thing opened. A sheet over it has Escape to itself, though what had the focus in there may have gone)
  const close = useRef(onClosePane); close.current = onClosePane;
  useEffect(() => {
    if (!pane || !paneOpen) return; const key = (e: KeyboardEvent) => { const on = e.target as Element; if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]') && (on === document.body || on.closest('#pane')) && !on.closest('dialog, input:not([type="range"]), textarea, select, [contenteditable]')) close.current?.(); };
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
  }, [!!pane, paneOpen]);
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
    <nav class="i-dock" aria-label="Places" inert={covered}>{places.map((p) => <a key={p.id} href={p.href} aria-current={p.id === place ? 'page' : undefined}>{p.id === 'ask' ? <Orb /> : <Glyph name={p.id} />}{p.label}</a>)}</nav><Toasts /></div>;
}
const PHONE = '(max-width: 699.98px)', WIDE = '(min-width: 1080px)';
/** Hears whether there's room for the open item beside its list, now and whenever that changes. */
export function whenWide(hear: (on: boolean) => void): void { const m = matchMedia(WIDE); m.addEventListener('change', () => hear(m.matches)); hear(m.matches); }
/** True on a phone: for what an open item covers, and the few words that are said shorter there. */
export function useNarrow(): boolean { const [on, set] = useState(() => typeof matchMedia === 'function' && matchMedia(PHONE).matches); useEffect(() => { const m = matchMedia(PHONE), f = () => set(m.matches); m.addEventListener('change', f); /* (it may have changed since it was drawn) */ f(); return () => m.removeEventListener('change', f); }, []); return on; }
/** What a place's `sections` come to where there's room: its parts, in a row, and the rest for a menu. One part by itself isn't worth a row. */
export function partsOf(all: MenuItem[]): { pills: MenuItem[]; rest: MenuItem[] } { const pills = all.filter((m) => m.href && !m.aside); return pills.length > 1 ? { pills, rest: all.filter((m) => !pills.includes(m)) } : { pills: [], rest: all }; }
/** A place's title: large at the top, a slim bar once it has scrolled away. `sections` is everything the place has and can do, once: on a phone they're a
 *  menu behind the title, and with more room its parts are a row under it and the rest are in “More for” it, so nothing's out of reach at any width. A
 *  screen with no parts gives none, and puts a Menu of its own in `end`. */
export function Title({ title, detail, part, end, sections, back, slim: said }: { title: string; /** what it's in, when that isn't one of the four places */ back?: { label: string; href: string }; detail?: ComponentChildren; /** which of its parts is open, where `detail` has nothing to say: only for a phone, as the row of them says it anywhere else */ part?: string; end?: ComponentChildren; sections?: MenuItem[]; /** what the slim bar says, when it isn't the title: the day being read */ slim?: string }) {
  const mark = useRef<HTMLElement>(null), [slim, set] = useState(false), narrow = useNarrow(), { pills, rest } = partsOf(sections ?? []), inside = narrow && !!sections?.length, more = !narrow && rest.length > 0, under = detail || (narrow && part);
  useEffect(() => { if (!mark.current || !('IntersectionObserver' in globalThis)) return; const o = new IntersectionObserver(([e]) => set(!e!.isIntersecting)); o.observe(mark.current); return () => o.disconnect(); }, []);
  return <><div class="i-slim" data-on={slim || undefined} aria-hidden="true"><div>{said ?? title}</div></div><header class="i-title" ref={mark}>{back && <RoundButton glyph="back" label={back.label} href={back.href} kind="plain" />}<div>{inside ? <Menu label="Sections" title={title} items={sections!} /> : <h1>{title}</h1>}{under && <p>{under}</p>}</div>{(more || end) && <div class="i-title-end">{more && <Menu label={`More for ${title}`} items={rest} />}{end}</div>}</header>
    {!narrow && pills.length > 0 && <nav class="i-parts" aria-label={title}>{pills.map((m) => <a key={m.label} href={m.href} aria-current={m.on ? 'page' : undefined}>{m.label}</a>)}</nav>}</>;
}
/** You: opens settings, from every place. */
export const You = ({ id, name, src }: { id: string; name: string; src?: string }) => <a class="i-open" href="/settings" aria-label="Settings"><Avatar id={id} name={name} src={src} hue="navy" /></a>;

/** The open item. `main` is the one or two things most likely to be wanted, and `more` is everything else that can be done with it, Remove last.
 *  (`actions`, a row at its foot, is for screens that haven't these yet.) */
export const Detail = ({ title, lead, children, main, more, actions, from }: Kids & { title: ComponentChildren; lead?: ComponentChildren; main?: ComponentChildren; more?: MenuItem[]; actions?: ComponentChildren; from?: ComponentChildren }) =>
  <article class="i-detail"><header class="i-detail-h"><div><h2>{title}</h2>{lead && <p>{lead}</p>}</div>{!!more?.length && <Menu label={typeof title === 'string' ? `More for ${title}` : 'More'} items={more} />}</header>{main && <div class="i-acts-main">{main}</div>}{children}{actions && <div class="i-acts">{actions}</div>}{from && <p class="i-note">{from}</p>}</article>;
/** What's known about it, in as many columns as fit. `'long'` gives an answer a line to itself, as one of more than a few words has anyway. */
export const Facts = ({ items }: { items: [name: string, answer: ComponentChildren, long?: 'long'][] }) => <dl class="i-dl">{items.map(([k, v, long]) => <div key={k} data-long={long || (typeof v === 'string' && v.length > 44) || undefined}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
/** What was changed for them, and by what: one quiet line with the way back, never a card over the thing itself. */
export const Changed = ({ children, onUndo }: Kids & { onUndo?: () => void }) => <div class="i-changed"><p>{children}</p>{onUndo && <Button kind="plain" onClick={onUndo}>Undo</Button>}</div>;
/** A reason that's the news itself, as when Ask has moved something: a card, with Undo. */
export const Why = ({ title, children, onUndo }: Kids & { title: string; onUndo?: () => void }) => <div class="i-card"><b>{title}</b>{children && <p>{children}</p>}{onUndo && <div class="i-acts"><Button onClick={onUndo}>Undo</Button></div>}</div>;
export const Card = ({ title, children, actions, href, onOpen, on }: Kids & { title?: ComponentChildren; actions?: ComponentChildren; href?: string; onOpen?: () => void; on?: boolean }) =>
  <div class="i-card" data-on={on || undefined} style={{ position: 'relative' }}>{title && <Open href={href} onOpen={onOpen}>{title}</Open>}{children && <div class="i-card-p">{children}</div>}{actions && <div class="i-acts">{actions}</div>}</div>;

export interface Hour { time: string; temp: number; rain?: boolean; label?: string }
export const WeatherStrip = ({ hours, label = 'Weather by the hour' }: { hours: Hour[]; label?: string }) => <div class="i-wx" role="list" aria-label={label} tabIndex={0}>{hours.map((h) => <div role="listitem" key={h.time} data-rain={h.rain || undefined}>{h.time}<b>{String(Math.round(h.temp)).replace('-', '−')}°</b><i />{h.rain && <span class="i-sr">{h.label ?? 'rain'}</span>}</div>)}</div>;
export type AppId = 'weather' | 'fitness' | 'money' | 'mail' | 'astra' | 'status';
const appNames: Record<AppId, string> = { weather: 'Weather', fitness: 'Fitness', money: 'Money', mail: 'Mail', astra: 'Astra', status: 'Status' };
export const Apps = ({ show = ['weather', 'fitness', 'money', 'mail'] }: { show?: AppId[] }) => <nav class="i-apps" aria-label="Apps">{show.map((a) => <a href={`/${a}`} key={a}><i style={{ '--app': `var(--app-${a})` }}><Glyph name={a} /></i>{appNames[a]}</a>)}</nav>;

/* messages */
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
/** Joining and signing in. `actions` sit at the foot. */
export const Welcome = ({ title, orb, children, actions, lead }: Kids & { title: string; orb?: boolean; lead?: ComponentChildren; actions?: ComponentChildren }) => <main class="i-welcome" id="main"><div>{orb && <Orb size="medium" />}<h1 tabIndex={-1}>{title}</h1>{lead && <p>{lead}</p>}{children}{actions && <div class="i-end">{actions}</div>}</div></main>;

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
