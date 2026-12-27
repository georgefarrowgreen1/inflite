// What's been said, newest at the foot, staying where it is while more comes at either end. What's in it is in ./talk.tsx, which passes this on.
import { isValidElement, toChildArray, type ComponentChild, type ComponentChildren, type TargetedKeyboardEvent, type VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../base.tsx';
import { Glyph } from '../glyphs.tsx';

export const calmly = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** What in a message is pressed for itself, and so isn't a press of the message. */
export const PRESSED = 'a[href], button, input, select, textarea, audio, video, [role=slider]';

/** Where they'd left off. Once in a thread: it stays while they're there. */
export const NewLine = () => <div class="i-talk-new" role="separator" aria-label="New"><span>New</span></div>;
/** The way back down. It goes in ChatPane's `bar`, first, and sits over it. */
export const JumpDown = ({ count = 0, onGo }: { /** how many are new since */ count?: number; onGo: () => void }) => <button type="button" class="i-talk-down" aria-label={count ? `Go to the newest message, ${count} new` : 'Go to the newest message'} onClick={onGo}>{count > 0 && <b>{count > 99 ? '99+' : count}</b>}<Glyph name="down" /></button>;

/** For the screen to say where to be. */
export interface TalkHold { /** at the newest */ foot(): void; /** at one message, which is shown for a moment. False when it isn't here to go to */ to(id: string): boolean }
/** How it's going with the ones that aren't here yet. */
export interface TalkEnd { waiting?: boolean; /** they couldn't be had, and this is why: it's only tried again when they ask */ said?: string }
export interface TalkThreadProps {
  label: string; /** how many messages there are here, and the name of the oldest: how it knows newer ones from older */ count: number; first: string;
  /** there are more before these. It's asked for as they come near, and by a button */ onOlder?: () => void; older?: TalkEnd; /** and after them, when it was opened at something said long ago */ onNewer?: () => void; newer?: TalkEnd;
  /** heard when either changes, and each time more come. `at`: the newest can be seen, so it's been read. `far`: they're a screen or more up, which is when to offer JumpDown */ onFoot: (at: boolean, far: boolean) => void;
  /** the message to be at, whatever's newest */ at?: string; /** the chat's id: coming back to it is coming back to where they were, unless something's new */ place?: string; hold?: { current: TalkHold | null };
  /** TalkGroups, DayMarks and a NewLine, each with a key. A message's own key is its id */ children?: ComponentChildren;
}
/** How many are drawn either side of the one in view, and how few there may be before it's looked at again. */
const KEEP = 300, FEW = 100;
/** And how many as it opens at the newest: a screenful, near enough. The rest are drawn once those can be seen, out of sight, so that a chat's there as soon as it's pressed. */
const soon = () => Math.ceil(innerHeight / 60);
/** This near the foot is at it. */
const FOOT = 120, MSG = '.i-talk-msg';
/** Where each was left, while this page is open: a message's name and how far down it was. */
const left = new Map<string, { id: string; y: number }>();

const inside = (c: ComponentChild) => isValidElement(c) ? toChildArray((c.props as { children?: ComponentChildren }).children) : [], weigh = (c: ComponentChild) => Math.max(1, inside(c).length);
const named = (c: ComponentChild, id: string) => isValidElement(c) && (c.key === id || (c.props as { id?: unknown }).id === id), holding = (all: ComponentChild[], id: string) => all.findIndex((c) => named(c, id) || inside(c).some((x) => named(x, id)));
const keyOf = (all: ComponentChild[], i: number) => { const c = all[i]; return String(isValidElement(c) && c.key != null ? c.key : i); };
/** Which to draw, from and to, about the one that's in view. (A run is drawn whole, however long, so there's always enough either way not to be asked again.) */
function about(all: ComponentChild[], i: number, keep: number): [number, number] {
  if (!all.length) return [0, 0]; let a = i, b = i + 1, n = 0; while (a > 0 && n < keep) n += weigh(all[--a]!); n = 0; while (b < all.length && n < keep) n += weigh(all[b++]!); return [a, b];
}
/** (a recording by its name, and a card by its title: not what's on their buttons) */
const words = (m: Element) => { const b = m.querySelector('.i-talk-words') ?? m.querySelector('.i-talk-card-h :is(a, b)') ?? m.querySelector('.i-talk-body'); return b?.querySelector('.i-talk-voice')?.getAttribute('aria-label') || b?.textContent?.trim() || b?.querySelector('[aria-label]')?.getAttribute('aria-label') || b?.querySelector('img')?.alt || 'A message'; };

function End({ end = {}, onMore, children }: { end?: TalkEnd; onMore: () => void; children: string }) {
  // (it's one button throughout, so that whoever pressed it by key is still at it)
  return <div class="i-talk-end">{end.said && !end.waiting && <span key="said">{end.said}</span>}<Button key="more" kind={end.waiting ? 'plain' : undefined} aria-disabled={end.waiting || undefined} onClick={() => { if (!end.waiting) onMore(); }}>{end.waiting ? 'Bringing them' : end.said ? 'Try again' : children}</Button></div>;
}
// (with nothing in it yet it hasn't opened: it does once there's something, as it would have with it there)
export const TalkThread = (p: TalkThreadProps) => <Thread key={`${p.count ? '' : 'none '}${p.place ?? p.label}`} {...p} />;
function Thread(p: TalkThreadProps) {
  const { label, count, first, onOlder, older, onNewer, newer, at, place, hold, children } = p, all = toChildArray(children), end = all.length - 1, box = useRef<HTMLDivElement>(null), told = useRef<HTMLParagraphElement>(null), heights = useRef(new Map<string, number>()).current;
  // (the one that what's drawn is about. Null is the newest. Older ones put before it can change its key, so where it was is known as well)
  const [mid, setMid] = useState<{ key: string; after: number } | null>(() => { const i = at ? holding(all, at) : all.findIndex((c) => isValidElement(c) && c.type === NewLine), was = place ? left.get(place) : undefined, k = i >= 0 ? i : was ? holding(all, was.id) : -1; return k < 0 ? null : { key: keyOf(all, k), after: end - k }; }), [, redraw] = useState(0), [whole, setWhole] = useState(!!mid);
  const put = mid ? all.findIndex((_, k) => keyOf(all, k) === mid.key) : end, [a, b] = about(all, put < 0 ? Math.min(end, Math.max(0, end - (mid?.after ?? 0))) : put, whole ? KEEP : soon()), tall = (from: number, to: number) => { let n = 0; for (let k = from; k < to; k++) n += heights.get(keyOf(all, k)) ?? 0; return n; };
  const now = useRef({ start: true, foot: true, far: false, count, first, newest: '', had: new Set<string>(), held: false, told: false, asked: '', askedNewer: '', aim: '', wide: 0, cur: null as Element | null, at: 0, size: '', roll: null as HTMLElement | null, view: null as { id: string; y: number; /** how far down the view that is */ down: number; top: number } | null, said: '' }).current, live = useRef({ p, all, a, b, whole }); live.current = { p, all, a, b, whole };

  /* ---- what scrolls, and where it is ---- */
  // (which of them scrolls depends on the width, so it's asked each time)
  const roll = () => { if (!box.current) return null; const e = box.current.closest<HTMLElement>('.i-pane'); return e && getComputedStyle(e).overflowY !== 'visible' ? e : document.scrollingElement as HTMLElement | null; };
  const seen = (r: HTMLElement) => r === document.scrollingElement ? { top: 0, tall: innerHeight } : { top: r.getBoundingClientRect().top, tall: r.clientHeight }, rows = () => [...box.current!.querySelectorAll<HTMLElement>(':scope > .i-talk-in')], msgs = () => [...box.current!.querySelectorAll<HTMLElement>(MSG)], byId = (id: string) => box.current!.querySelector<HTMLElement>(`${MSG}[data-id="${CSS.escape(id)}"]`);
  /** The conversation's head covers this much of the top, and a little: it's taller where words are bigger. */
  const over = () => (box.current?.closest('.i-chat')?.querySelector<HTMLElement>(':scope > .i-chat-head')?.offsetHeight ?? 52) + 12;
  const head = () => box.current?.style.setProperty('--head', `${over()}px`);
  /** The first of these, from the top down, whose foot is below `y`. */
  const below = (of: HTMLElement[], y: number) => { let lo = 0, hi = of.length - 1; while (lo < hi) { const m = lo + hi >> 1; if (of[m]!.getBoundingClientRect().bottom > y) hi = m; else lo = m + 1; } return lo; };
  /** Notes what's at the top of the screen, so that whatever changes above it, it can be put back there. */
  const note = (r: HTMLElement) => { const { top } = seen(r), y = top + over(), all = rows(); let m: HTMLElement | undefined; for (let i = below(all, y); i < all.length && !m; i++) { const of = [...all[i]!.querySelectorAll<HTMLElement>(MSG)]; m = of[below(of, y)]; } const at = m?.getBoundingClientRect().top ?? 0; now.view = m ? { id: m.dataset.id!, y: at, down: at - top, top: r.scrollTop } : null; };
  // (they may have scrolled since it was noted, and that isn't taken back)
  const back = (r: HTMLElement) => { const v = now.view, m = v && byId(v.id); if (!m) return; const by = m.getBoundingClientRect().top - (v.y - (r.scrollTop - v.top)); if (Math.abs(by) >= 1) r.scrollTop += by; }, toFoot = (r: HTMLElement) => { r.scrollTop = r.scrollHeight; now.at = r.scrollTop; now.roll = r; };
  const sizeOf = (r: HTMLElement) => `${r.clientWidth} ${r.clientHeight}`;
  /** Whether they're still at the foot. (They may have scrolled up from it a moment ago, with nothing heard of it yet. At another size, as when a phone's turned, it's the browser that has moved it.) */
  const still = (r: HTMLElement) => now.foot && !(now.roll === r && now.size === sizeOf(r) && r.scrollTop < now.at - 1 && r.scrollHeight - r.scrollTop - seen(r).tall >= FOOT);
  /** Works out where they are now, says so if it's changed, and asks for more at whichever end is near. */
  const look = (r: HTMLElement) => {
    const { p, all, a, b, whole } = live.current, v = seen(r), gap = r.scrollHeight - r.scrollTop - v.tall, last = b === all.length && !p.onNewer, foot = last && gap < FOOT, far = !last || gap > v.tall, was = now.said; now.foot = foot; now.far = far; now.said = `${foot} ${far} ${p.count} ${p.first}`; now.at = r.scrollTop; now.roll = r; now.size = sizeOf(r); note(r); if (now.said !== was && now.told) p.onFoot(foot, far);
    const of = rows(); if (!of.length) return; const above = v.top - of[0]!.getBoundingClientRect().top, under = of.at(-1)!.getBoundingClientRect().bottom - v.top - v.tall, near = v.tall * 1.5;
    if (a === 0 && above < near && p.onOlder && !p.older?.waiting && !p.older?.said && now.asked !== p.first) { now.asked = p.first; p.onOlder(); }
    const end = keyOf(all, all.length - 1); if (b === all.length && under < near && p.onNewer && !p.newer?.waiting && !p.newer?.said && now.askedNewer !== end) { now.askedNewer = end; p.onNewer(); }
    // (what's drawn moves on with them. How tall each was is kept, so that taking one out leaves its room behind)
    if (whole && !foot && (a > 0 || b < all.length)) { const at = a + below(of, v.top + over()); let up = 0, down = 0; for (let k = a; k < at; k++) up += weigh(all[k]!); for (let k = at; k < b; k++) down += weigh(all[k]!); if ((a > 0 && up < FEW) || (b < all.length && down < FEW)) { for (const e of of) heights.set(e.dataset.k!, e.getBoundingClientRect().height); setMid({ key: keyOf(all, at), after: all.length - 1 - at }); } }
  };
  /** Puts one message in the middle, and marks it for a moment. */
  const centre = (r: HTMLElement, id: string) => { const m = byId(id); if (!m) return false; const v = seen(r), q = m.getBoundingClientRect(); r.scrollTop += q.top - v.top - Math.max(over(), (v.tall - q.height) / 2); now.foot = false; m.dataset.at = ''; setTimeout(() => { delete m.dataset.at; }, 2000); if (now.held || box.current!.contains(document.activeElement)) m.focus({ preventScroll: true }); now.held = false; return true; };
  const go: TalkHold = {
    foot() { const r = roll(); if (!r) return; const on = document.activeElement, key = !!on?.matches('.i-talk-down:focus-visible, .i-talk *'); if (mid) { now.foot = true; setMid(null); } else { const v = seen(r), gap = r.scrollHeight - r.scrollTop - v.tall; r.scrollTo({ top: r.scrollHeight, behavior: gap > v.tall * 3 || calmly() ? 'instant' : 'smooth' }); } if (key) setTimeout(() => msgs().at(-1)?.focus({ preventScroll: true })); },
    to(id) { const r = roll(), i = holding(all, id); if (!r || (i < 0 && !byId(id))) return false; if (centre(r, id)) look(r); else { /* (what has the focus may be about to go) */ now.held = box.current!.contains(document.activeElement); now.aim = id; now.foot = false; setMid({ key: keyOf(all, i), after: end - i }); } return true; },
  };

  /* ---- after each time it's drawn ---- */
  useLayoutEffect(() => {
    const r = roll(), n = now; if (!r || !box.current) return; if (hold) hold.current = go;
    const of = msgs(), grew = !n.start && count > n.count && first === n.first, run = [...all].reverse().find((c) => inside(c).some(isValidElement)) as VNode<{ mine?: boolean }> | undefined, one = inside(run).at(-1) as VNode<{ id?: string }> | undefined, newest = String(one?.props.id ?? one?.key ?? '');
    // (one of theirs that's still waiting stays last, whatever comes in over it, and hasn't been said again)
    const mine = grew && newest !== n.newest && !!run?.props.mine;
    if (n.start) {
      n.start = false; const line = box.current.querySelector('.i-talk-new'), was = place ? left.get(place) : undefined, v = seen(r); toFoot(r); n.foot = true;
      // (it opens where they'd left off, if that isn't on the last screen)
      const there = !!at && centre(r, at); if (there) n.foot = false; else if (line) { const by = line.getBoundingClientRect().top - v.top - over() - v.tall / 8; if (by < 0) { r.scrollTop += by; n.foot = false; } } else if (was && byId(was.id)) { r.scrollTop += byId(was.id)!.getBoundingClientRect().top - v.top - was.y; n.foot = false; }
    } else if (n.aim) { const id = n.aim; n.aim = ''; centre(r, id); } else if (mine || still(r)) { n.foot = true; if (mid) setMid(null); toFoot(r); } else back(r);
    // (said politely, once each. What was here already, and what they said themselves, never is)
    if (grew && !mine && told.current) { const many = count - n.count, came = b < all.length ? [] : of.filter((m) => !m.hasAttribute('data-me') && !n.had.has(m.dataset.id!)).slice(-many), t = came.length && came.length < 4 ? came.map((m) => `${m.dataset.who ? `${m.dataset.who}: ` : ''}${words(m)}`).join('. ') : `${many} new message${many > 1 ? 's' : ''}`; /* (the same words again are only heard if they've changed) */ told.current.textContent = told.current.textContent === t ? `${t}\u00a0` : t; }
    n.count = count; n.first = first; n.newest = newest; n.had = new Set(of.map((m) => m.dataset.id!)); look(r); if (n.told) head();
  });
  useLayoutEffect(() => { if (at && !now.start && byId(at)?.dataset.at === undefined) go.to(at); }, [at]);
  // (what can wait until they've been seen does: where they are, which may draw the whole screen again, and the rest of what's drawn)
  useEffect(() => { let n = requestAnimationFrame(() => { n = requestAnimationFrame(() => { now.told = true; head(); live.current.p.onFoot(now.foot, now.far); setWhole(true); }); }); return () => cancelAnimationFrame(n); }, []);
  useEffect(() => {
    const el = box.current!, moved = (e: Event) => { const r = roll(); if (r && (e.target === r || e.target === document)) if (now.size === sizeOf(r)) look(r); else stay(); };
    // (a picture finds its height after the words are in, and a phone's keyboard takes half the screen. At another width every height is another)
    const stay = () => { const r = roll(); if (!r) return; head(); if (still(r)) toFoot(r); else back(r); const w = el.clientWidth; if (now.wide && w !== now.wide) { heights.clear(); redraw((x) => x + 1); } now.wide = w; look(r); }, o = new ResizeObserver(stay);
    // One stop for Tab: the message they were last at, then what's in it. (It's settled as Tab is pressed, since anything may have come since. The way to more is a stop when it's in sight or they're at the message beside it: going to it from the box would lose their place.)
    const tab = (e: KeyboardEvent) => { if (e.key !== 'Tab') return; const of = msgs(), head = over(), cur = now.cur && el.contains(now.cur) ? now.cur : now.foot || !now.view ? of.at(-1) : byId(now.view.id); for (const x of el.querySelectorAll<HTMLElement>('.i-talk-end > button')) { const q = x.getBoundingClientRect(); x.tabIndex = (q.bottom > head && q.top < innerHeight) || cur === (x.parentElement === el.firstElementChild ? of[0] : of.at(-1)) ? 0 : -1; } for (const x of el.querySelectorAll<HTMLElement>(`${MSG}, ${MSG} :is(${PRESSED})`)) { if (x.closest('[popover], dialog')) continue; const i = x.closest(MSG) === cur ? 0 : -1; if (x.tabIndex !== i) x.tabIndex = i; } };
    o.observe(el); document.addEventListener('scroll', moved, { passive: true, capture: true }); document.addEventListener('keydown', tab, true); addEventListener('resize', stay); globalThis.visualViewport?.addEventListener('resize', stay);
    return () => { o.disconnect(); document.removeEventListener('scroll', moved, { capture: true }); document.removeEventListener('keydown', tab, true); removeEventListener('resize', stay); globalThis.visualViewport?.removeEventListener('resize', stay); if (place && now.count) { if (now.foot || !now.view) left.delete(place); else left.set(place, { id: now.view.id, y: now.view.down }); } if (hold) hold.current = null; };
  }, []);
  const key = (e: TargetedKeyboardEvent<HTMLDivElement>) => {
    const m = e.target as HTMLElement; if (!m.matches(MSG) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return; const of = msgs(), i = of.indexOf(m), to = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: of.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault();
    if (e.key === 'End' && b < all.length) return go.foot(); if (e.key === 'Home' && a > 0 && go.to(first)) return; const next = of[to]; if (next) { next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'nearest' }); } else if (to < 0) onOlder?.(); else if (b === all.length) onNewer?.();
  };
  return <><div class="i-talk" role="log" aria-live="off" aria-label={label} ref={box} data-fill onKeyDown={key} onFocusIn={(e) => { now.cur = (e.target as Element).closest(MSG); }}>
    {a === 0 && onOlder && <End end={older} onMore={onOlder}>Earlier messages</End>}{a > 0 && <div style={{ height: `${tall(0, a)}px` }} />}
    {all.slice(a, b).map((c, i) => <div class="i-talk-in" key={keyOf(all, a + i)} data-k={keyOf(all, a + i)}>{c}</div>)}
    {b < all.length && <div style={{ height: `${tall(b, all.length)}px` }} />}{b === all.length && onNewer && <End end={newer} onMore={onNewer}>Newer messages</End>}</div><p class="i-sr" aria-live="polite" ref={told} /></>;
}
