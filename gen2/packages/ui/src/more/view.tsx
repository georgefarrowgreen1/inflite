// One picture at a time over everything, and choosing the part of one to keep. Neither fetches anything: a picture has an address, or whoever shows
// it is asked for it.
import type { ComponentChildren, TargetedPointerEvent } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Hidden, RoundButton } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { Menu, Toasts, type MenuItem } from '../patterns.tsx';
import { tellOf } from './told.ts';

/* ---- fingers ---- */
interface Spot { x: number; y: number }
/** What's been done by one finger, two, or a mouse, on something that takes every touch on it for itself. Places are from its middle. */
interface Hears {
  /** it has gone this much further, and `gone` in all since it was put down. `pair`: there were two at some point since */ move: (by: Spot, gone: Spot, pair: boolean) => void;
  /** two of them have come to be this many times as far apart as they last were, about a place that has itself moved */ pinch: (times: number, about: Spot, by: Spot) => void;
  /** the last was lifted, going this fast (pixels in a millisecond). `tap`: where, when it hardly moved */ done: (gone: Spot, speed: Spot, tap: Spot | null, pair: boolean) => void }
const NONE: Spot = { x: 0, y: 0 }, between = (a: Spot, b: Spot): Spot => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y) || 1;
function useFingers(hears: Hears) {
  const to = useRef(hears), f = useRef({ on: new Map<number, Spot>(), gone: NONE, far: false, pair: false, trail: [] as (Spot & { t: number })[] }).current; to.current = hears;
  const spot = (e: TargetedPointerEvent<HTMLElement>): Spot => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }; };
  const up = (e: TargetedPointerEvent<HTMLElement>, lost: boolean) => {
    if (!f.on.delete(e.pointerId) || f.on.size) return; const last = f.trail.at(-1), was = f.trail.find((x) => e.timeStamp - x.t < 100), ms = last && was ? last.t - was.t : 0;
    to.current.done(lost ? NONE : f.gone, ms && !lost ? { x: (last!.x - was!.x) / ms, y: (last!.y - was!.y) / ms } : NONE, f.far || f.pair || lost ? null : spot(e), f.pair);
  };
  return {
    // (what's pressed for its own sake keeps its press: a button, or the row of controls along the foot of a film)
    onPointerDown: (e: TargetedPointerEvent<HTMLElement>) => {
      const on = e.target as Element; if (e.button || on.closest('button, a')) return; const film = on.closest('video'); if (film && e.clientY > film.getBoundingClientRect().bottom - 72) return;
      if (!f.on.size) Object.assign(f, { gone: NONE, far: false, pair: false, trail: [] }); if (f.on.size > 1) return; f.on.set(e.pointerId, spot(e)); if (f.on.size > 1) f.pair = true; if (!film) e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: TargetedPointerEvent<HTMLElement>) => {
      const was = f.on.get(e.pointerId); if (!was) return; if (e.pointerType === 'mouse' && !e.buttons) return up(e, true); const now = spot(e), other = [...f.on].find(([id]) => id !== e.pointerId)?.[1]; f.on.set(e.pointerId, now);
      if (other) { const a = between(was, other), b = between(now, other); return to.current.pinch(apart(now, other) / apart(was, other), b, { x: b.x - a.x, y: b.y - a.y }); }
      const by = { x: now.x - was.x, y: now.y - was.y }; f.gone = { x: f.gone.x + by.x, y: f.gone.y + by.y }; f.trail = [...f.trail.slice(-9), { ...now, t: e.timeStamp }];
      if (!f.far && Math.hypot(f.gone.x, f.gone.y) > 6) { f.far = true; e.currentTarget.setPointerCapture(e.pointerId); } if (f.far) to.current.move(by, f.gone, f.pair);
    },
    // (the browser's told that a slide is ours, not only by touch-action: else it can take the lift for a flick, and spend the next press on stopping that)
    onTouchMove: (e: TouchEvent) => { if (f.on.size && e.cancelable) e.preventDefault(); },
    onPointerUp: (e: TargetedPointerEvent<HTMLElement>) => up(e, false), onPointerCancel: (e: TargetedPointerEvent<HTMLElement>) => up(e, true),
    // (letting go of a film after moving it isn't a press on it)
    onClickCapture: (e: Event) => { if (f.far) { f.far = false; if ((e.target as Element).closest('video')) { e.preventDefault(); e.stopPropagation(); } } },
  };
}
const within = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n));
interface Turned { clientX: number; clientY: number; deltaX: number; deltaY: number }
/** The wheel itself, and a trackpad's pinch, which most browsers say is the wheel with Ctrl held down and Safari on a Mac says is a gesture. (On an iPhone
 *  it's two fingers, which are heard already.) What gives back true has used it, and `rest` is when it has stopped. */
function useWheel(of: { current: HTMLElement | null }, hear: (e: Turned, pinch: number | null) => boolean, rest: () => void, on: unknown) {
  const to = useRef({ hear, rest }); to.current = { hear, rest };
  useEffect(() => {
    const el = of.current; if (!el) return; let still: ReturnType<typeof setTimeout> | undefined, was = 1;
    const tell = (e: Turned & Event, pinch: number | null) => { if (!to.current.hear(e, pinch)) return; e.preventDefault(); clearTimeout(still); still = setTimeout(() => to.current.rest(), 150); };
    const turned = (e: WheelEvent) => tell(e, e.ctrlKey ? Math.exp(-within(e.deltaY, -50, 50) * .01) : null);
    const squeezed = (x: Event) => { if (navigator.maxTouchPoints) return; const e = x as Event & Turned & { scale: number }, times = e.type === 'gesturestart' ? 1 : e.scale / was; was = e.type === 'gesturestart' ? 1 : e.scale; tell(e, times); };
    el.addEventListener('wheel', turned, { passive: false }); for (const x of ['gesturestart', 'gesturechange']) el.addEventListener(x, squeezed, { passive: false });
    return () => { clearTimeout(still); el.removeEventListener('wheel', turned); for (const x of ['gesturestart', 'gesturechange']) el.removeEventListener(x, squeezed); };
  }, [on]);
}

/* ---- the viewer ---- */
export interface ViewItem {
  id: string; /** its address. A sealed one has none until it has been fetched and opened */ src?: string; kind: 'picture' | 'film'; name: string; /** after which one it is: “3.1 MB”, “in House” */ detail?: string;
  /** how it stands while it has no address, or won't have one. Nothing said is `coming` */ state?: 'coming' | 'lost' | 'away'; /** how many times as wide as it's tall, when that's known before it's here */ shape?: number }
type Is = 'here' | 'coming' | 'lost' | 'away';
/** How it's being looked at: how large, how far from the middle, how far a finger has it from its place, and whether one has it now. */
interface Look extends Spot { of: string; z: number; dx: number; dy: number; held: boolean }
const STEP = 1.5, TWICE = 2.5;
/** Looking at one of several pictures or films, over everything and navy in either theme. `at` is which, and `onAt` hears when it should be another.
 *  `actions` are what can be done with this one: one or two that have glyphs are buttons, and more are a menu. `say` goes at the foot, for a chat's reply
 *  box. `onNear` is asked for each that has no address yet: the one shown, then those either side of it, and again when someone presses Try again or a
 *  connection comes back, so perhaps for one that's already on its way. `onDrawn` hears of each that can now
 *  be seen. Focus goes to Close, and back to what opened it. */
export function Viewer({ items, at, onAt, onClose, actions = [], say, onNear, onDrawn, once }: { /** it's seen this once, and then gone */ once?: boolean; items: ViewItem[]; at: number; onAt: (i: number) => void; onClose: () => void; actions?: MenuItem[]; say?: ComponentChildren; onNear?: (i: number) => void; onDrawn?: (id: string) => void }) {
  const box = useRef<HTMLDialogElement>(null), stage = useRef<HTMLDivElement>(null), title = useId(), n = within(at, 0, items.length - 1), it = items[n], id = it?.id ?? '';
  const FIT: Look = { of: id, z: 1, x: 0, y: 0, dx: 0, dy: 0, held: false }, [seen, set] = useState<Look>(FIT), v = seen.of === id ? seen : FIT, now = useRef(v); now.current = v; const look = (to: Partial<Look>) => { now.current = { ...now.current, ...to }; set(now.current); };
  // (what became of each address)
  const [got, hear] = useState<Record<string, Is>>({}), heard = (src: string, is: Is) => hear((was) => was[src] === is ? was : { ...was, [src]: is });
  const is = (x: ViewItem): Is => (x.src ? got[x.src] : x.state) ?? 'coming', whole = !!it && it.kind === 'picture' && is(it) === 'here';

  /* how large, and where */
  const pic = () => stage.current?.querySelector<HTMLImageElement>('.i-view-one[data-on] img'), most = () => { const p = pic(); return within(p ? 2 * p.naturalWidth / (p.offsetWidth || 1) : 0, 4, 12); };
  const kept = (z: number, x: number, y: number): Partial<Look> => { const p = pic(), s = stage.current; if (!p || !s || z <= 1) return { z: 1, x: 0, y: 0 }; const w = Math.max(0, (p.offsetWidth * z - s.clientWidth) / 2), h = Math.max(0, (p.offsetHeight * z - s.clientHeight) / 2); return { z, x: within(x, -w, w), y: within(y, -h, h) }; };
  /** So many times as large as it is, with what's at `about` staying under it. */
  const size = (times: number, about = NONE, by = NONE, held = false) => { if (!whole) return; const l = now.current, z = within(l.z * times, 1, most()), k = z / l.z; look({ ...kept(z, about.x - (about.x - by.x - l.x) * k, about.y - (about.y - by.y - l.y) * k), dx: 0, dy: 0, held }); };
  const pan = (x: number, y: number, held = false) => { const l = now.current; look({ ...kept(l.z, l.x + x, l.y + y), held }); }, go = (by: number) => { if (items[n + by]) onAt(n + by); };
  const way = useRef<'x' | 'y' | 'no' | null>(null), tapped = useRef<Spot & { t: number } | null>(null);
  const fingers = useFingers({
    move(by, gone, pair) {
      if (now.current.z > 1) return pan(by.x, by.y, true); if (pair) return; way.current ??= Math.abs(gone.x) > Math.abs(gone.y) ? items.length > 1 ? 'x' : 'no' : gone.y > 0 ? 'y' : 'no';
      // (at either end it gives a little, so that it's known to be the end)
      if (way.current === 'x') look({ dx: items[n + (gone.x < 0 ? 1 : -1)] ? gone.x : gone.x / 4, held: true }); else if (way.current === 'y') look({ dy: Math.max(0, gone.y), held: true });
    },
    // (a slide that a second finger joins isn't one any more)
    pinch(times, about, by) { way.current = null; size(times, about, by, true); },
    done(gone, speed, tap) {
      const to = way.current; way.current = null; look({ dx: 0, dy: 0, held: false });
      if (to === 'x' && (Math.abs(gone.x) > stage.current!.clientWidth / 4 || (Math.abs(speed.x) > .4 && Math.sign(speed.x) * gone.x > 30))) go(gone.x < 0 ? 1 : -1); if (to === 'y' && (gone.y > 140 || (speed.y > .6 && gone.y > 30))) onClose();
      const was = tapped.current, t = performance.now(); tapped.current = tap && { ...tap, t }; if (!tap || !was || t - was.t > 350 || apart(tap, was) > 40) return; tapped.current = null; if (now.current.z > 1) look(FIT); else size(TWICE, tap);
    },
  });
  useWheel(stage, (e, pinch) => { const r = stage.current!.getBoundingClientRect(); if (pinch) size(pinch, { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }, NONE, true); else if (now.current.z > 1) pan(-e.deltaX, -e.deltaY, true); return true; }, () => look({ held: false }), !!it);

  /* keys. Words being written keep theirs, and so do a menu that's open and a film's own controls */
  const key = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return; const on = e.target as Element, own = !!on.closest?.('input, textarea, select, [contenteditable], video, .i-pop'); if (on.closest?.('dialog') !== box.current && on !== document.body) return;
    const large = now.current.z > 1, far = 80, does: Record<string, () => void> = { Escape: onClose, ...(own ? {} : { '+': () => size(STEP), '=': () => size(STEP), '-': () => size(1 / STEP), _: () => size(1 / STEP), 0: () => look(FIT), ArrowLeft: () => large ? pan(far, 0) : go(-1), ArrowRight: () => large ? pan(-far, 0) : go(1), ArrowUp: () => pan(0, far), ArrowDown: () => pan(0, -far) }) };
    if (does[e.key]) { e.preventDefault(); does[e.key]!(); }
  };
  const ask = useRef({ onClose, key, onNear }); ask.current = { onClose, key, onNear };
  const from = useRef<Element | null | undefined>(undefined); if (from.current === undefined) from.current = globalThis.document?.activeElement ?? null;
  // (as it's drawn, not after: an effect's own tidying waits for the next paint, and a key pressed before then would be nobody's)
  useLayoutEffect(() => {
    const d = box.current, was = from.current; if (!d) return; if (!d.open) d.showModal(); d.querySelector<HTMLElement>('.i-view-h > .i-round:last-child')!.focus();
    // (as a sheet does: a browser may shut it without asking. It's put back until whoever opened it takes it away)
    const shut = () => { if (d.isConnected && !d.open) { d.showModal(); ask.current.onClose(); } }, resized = () => pan(0, 0), vv = globalThis.visualViewport;
    // (if nothing has the focus, whatever's underneath would hear a key first, so it's heard here before that. Only the one on top hears it)
    const lost = (e: KeyboardEvent) => { if (e.target === document.body && document.elementFromPoint(1, 1)?.closest('dialog') === d) ask.current.key(e); };
    // (an iPhone's keyboard lies over the page instead of making it shorter)
    const keys = () => d.style.setProperty('--keys', `${vv && vv.scale === 1 ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0}px`);
    d.addEventListener('close', shut); document.addEventListener('keydown', lost, true); addEventListener('resize', resized); vv?.addEventListener('resize', keys); vv?.addEventListener('scroll', keys);
    return () => {
      d.removeEventListener('close', shut); document.removeEventListener('keydown', lost, true); removeEventListener('resize', resized); vv?.removeEventListener('resize', keys); vv?.removeEventListener('scroll', keys); if (d.open) d.close();
      queueMicrotask(() => { const on = document.activeElement; if (was instanceof HTMLElement && was.isConnected && (!on || on === document.body)) was.focus(); });
    };
  }, [!!it]);
  // (what had the focus may have gone, as Try again does once it's pressed)
  useEffect(() => { if (box.current?.open && (!document.activeElement || document.activeElement === document.body)) stage.current!.focus(); });
  /* what's asked for: each as it comes near, and one that needed a connection once whoever shows it says it doesn't */
  const near = [n, n + 1, n - 1].filter((i) => items[i]), stood = useRef(new Map<string, string>()), stands = near.map((i): [string, string] => [items[i]!.id, items[i]!.state ?? 'coming']);
  const seek = (all: number[]) => { for (const i of all) if (!items[i]!.src) onNear?.(i); };
  useEffect(() => { const had = stood.current; stood.current = new Map(stands); seek(near.filter((_, k) => { const [x, now] = stands[k]!, then = had.get(x); return now === 'coming' ? !then || then === 'away' : now === 'away' && !then && navigator.onLine; })); }, [String(stands)]);
  const retry = (all: number[]) => { hear((was) => Object.fromEntries(Object.entries(was).filter(([, x]) => x === 'here'))); seek(all); };
  const back = useRef(() => {}); back.current = () => retry(near.filter((i) => items[i]!.state !== 'lost')); useEffect(() => { const on = () => back.current(); addEventListener('online', on); return () => removeEventListener('online', on); }, []);
  // (its name is read out as it opens, so what's said is only that it's now another)
  const was = useRef(id), moved = useRef(false); if (was.current !== id) { was.current = id; moved.current = true; }
  useLayoutEffect(() => tellOf(box.current, { is: 'view', items, at: n, onAt, onClose, onRetry: () => retry([n]), actions, ...(once ? { once } : {}) }));
  if (!it) return null;

  const pulled = Math.min(1, v.dy / 300), asButtons = actions.length < 3 && actions.every((a) => a.glyph), count = items.length > 1 ? `${n + 1} of ${items.length}` : '';
  return <dialog class="i-view" ref={box} aria-labelledby={title} onCancel={(e) => { e.preventDefault(); onClose(); }} style={{ '--pull': `${Math.round(pulled * 60)}%` }}>
    <div class="i-view-all" tabIndex={-1} data-pulled={pulled > 0 || undefined} onKeyDown={key} onKeyDownCapture={(e) => { if (e.key === 'Escape' && box.current!.querySelector('.i-pop')) e.preventDefault(); }}>
      <header class="i-view-h"><div><h2 id={title}>{it.name}</h2>{(count || it.detail) && <p>{[count, it.detail].filter(Boolean).join(', ')}</p>}</div>
        {asButtons ? actions.map((a) => <RoundButton key={a.label} glyph={a.glyph!} label={a.label} href={a.href} onClick={a.onPick} />) : <Menu label={`More for ${it.name}`} items={actions} />}<RoundButton glyph="close" label="Close" onClick={onClose} /></header>
      <Hidden live>{moved.current ? [it.name, count].filter(Boolean).join(', ') : ''}</Hidden>
      <div class="i-view-stage" ref={stage} tabIndex={-1} data-held={v.held || undefined} data-large={v.z > 1 || undefined} {...fingers}>
        {[n - 1, n, n + 1].map((i) => { const x = items[i]; return x && <One key={x.id} of={x} is={is(x)} side={i - n} look={i === n ? v : { ...FIT, dx: v.dx }} onIs={(as) => { heard(x.src!, as); if (as === 'here') onDrawn?.(x.id); }} onRetry={x.src || onNear ? () => retry([n]) : undefined} />; })}<Toasts sheet />
      </div>
      <footer class="i-view-foot">{(items.length > 1 || it.kind === 'picture') && <div class="i-view-do">{items.length > 1 && <Do glyph="back" label="The one before" off={!n} onClick={() => go(-1)} to="before" />}
        <span data-off={!whole || undefined}><Do glyph="minus" label="Smaller" off={v.z <= 1} onClick={() => size(1 / STEP)} /><button type="button" class="i-btn" aria-disabled={v.z <= 1} onClick={() => look(FIT)}>Fit</button><Do glyph="plus" label="Larger" off={whole && v.z >= most() - .01} onClick={() => size(STEP)} /></span>
        {items.length > 1 && <Do glyph="next" label="The one after" off={n === items.length - 1} onClick={() => go(1)} to="next" />}</div>}{say && <div class="i-view-say">{say}</div>}</footer>
    </div></dialog>;
}
/** (one that can't be used just now keeps its place and the focus: a button that's really off would let go of both) */
const Do = ({ glyph, label, off, onClick, to }: { glyph: GlyphName; label: string; off: boolean; onClick: () => void; to?: 'before' | 'next' }) => <button type="button" class="i-round" data-to={to} aria-label={label} title={label} aria-disabled={off} onClick={() => { if (!off) onClick(); }}><Glyph name={glyph} /></button>;
/** One of them in its place: the one shown, or the one either side, which is there to be slid into view and can't be reached till it has been. */
function One({ of: { src, kind, name, shape = 4 / 3 }, is, side, look: { z, x, y, dx, dy }, onIs, onRetry }: { of: ViewItem; is: Is; side: number; look: Look; onIs: (is: Is) => void; onRetry?: () => void }) {
  const film = useRef<HTMLVideoElement>(null), on = !side, lost = () => onIs(navigator.onLine ? 'lost' : 'away'); useLayoutEffect(() => { if (!on) film.current?.pause(); }, [on]);
  // (a browser that's saving data fetches nothing of a film until it's played, and says so with `suspend`)
  return <div class="i-view-one" data-on={on || undefined} aria-hidden={!on || undefined} style={{ '--side': side, '--dx': `${dx}px`, '--dy': `${dy}px`, '--shape': shape }}>
    {is === 'lost' || is === 'away' ? <div class="i-view-none" role={on ? 'status' : undefined}><Glyph name={is === 'away' ? 'cloud' : kind === 'film' ? 'video' : 'image'} /><p>{is === 'away' ? 'This needs a connection' : 'This couldn’t be opened'}</p>{is === 'lost' && on && onRetry && <Button onClick={onRetry}>Try again</Button>}</div>
      : <>{is === 'coming' && <div class="i-view-block" role="img" aria-label={`${name}, on its way`} />}
        {src && (kind === 'film' ? <video key={src} ref={film} src={src} controls={on} playsInline preload={on ? 'auto' : 'metadata'} aria-label={name} data-is={is} onLoadedMetadata={() => onIs('here')} onSuspend={() => onIs('here')} onError={lost} />
          : <img key={src} src={src} alt={name} draggable={false} data-is={is} onLoad={() => onIs('here')} onError={lost} style={{ '--z': z, '--x': `${x}px`, '--y': `${y}px` }} />)}</>}</div>;
}

/* ---- the part of one to keep ---- */
/** The square that's kept. `x` and `y` are where it begins, as a share of the picture's width and height once it's been turned; `size` is its side, as a
 *  share of the shorter of the two; and `turn` is how many quarter turns to the right come first. */
export interface Kept { x: number; y: number; size: number; turn: 0 | 1 | 2 | 3 }
const LARGEST = 4, UP = ['The right way up', 'Turned a quarter', 'Turned upside down', 'Turned three quarters'];
/** Choosing the part of a picture that shows in a round window: dragged, pinched, or by its slider and keys. `label` is what it's for. `onChange` hears
 *  the square there is as soon as the picture can be seen, and each change after. Until then, and with one that can't be read, there's nothing to save. */
export function Crop({ src, label, onChange }: { src: string; label: string; onChange: (to: Kept) => void }) {
  const box = useRef<HTMLDivElement>(null), hint = useId(), START = { of: src, w: 0, h: 0, lost: false, z: 1, x: 0, y: 0, turn: 0, turned: false, held: false }, [seen, set] = useState(START), v = seen.of === src ? seen : START, now = useRef(v); now.current = v;
  useLayoutEffect(() => tellOf(box.current, { is: 'crop', src, label, onChange }));
  const { w, h, turn } = v, short = Math.min(w, h) || 1, wide = (turn % 2 ? h : w) / short, tall = (turn % 2 ? w : h) / short, tell = useRef(onChange); tell.current = onChange;
  // (`x` and `y` are how far its middle is from the window's, as a share of the window, so they're right at any size it's drawn)
  const put = (to: Partial<typeof START>) => { const n = { ...now.current, ...to }, s = Math.min(n.w, n.h) || 1, a = ((n.turn % 2 ? n.h : n.w) / s * n.z - 1) / 2, b = ((n.turn % 2 ? n.w : n.h) / s * n.z - 1) / 2; now.current = { ...n, x: within(n.x, -a, a), y: within(n.y, -b, b) }; set(now.current); };
  const size = (z: number, about = NONE, by = NONE, held = false) => { const l = now.current, to = within(z, 1, LARGEST), k = to / l.z; put({ z: to, x: about.x - (about.x - by.x - l.x) * k, y: about.y - (about.y - by.y - l.y) * k, held }); };
  // (what's in the middle of the window stays there)
  const right = () => put({ turn: now.current.turn + 1, x: -now.current.y, y: now.current.x, turned: true, held: false }), move = (x: number, y: number, held = false) => put({ x: now.current.x + x, y: now.current.y + y, held }), of = (s: Spot): Spot => { const n = box.current!.clientWidth || 1; return { x: s.x / n, y: s.y / n }; };
  const fingers = useFingers({ move(by) { const s = of(by); move(s.x, s.y, true); }, pinch(times, about, by) { size(now.current.z * times, of(about), of(by), true); }, done() { put({ held: false }); } }), here = w > 0;
  useWheel(box, (e, pinch) => { if (!pinch) return false; const r = box.current!.getBoundingClientRect(); size(now.current.z * pinch, of({ x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }), NONE, true); return true; }, () => put({ held: false }), v.lost);
  useLayoutEffect(() => { if (here) tell.current({ x: within(.5 - (v.x + .5) / v.z / wide, 0, 1), y: within(.5 - (v.y + .5) / v.z / tall, 0, 1), size: 1 / v.z, turn: turn % 4 as Kept['turn'] }); }, [src, here, v.z, v.x, v.y, turn]);
  if (v.lost) return <p class="i-err i-crop-lost" role="alert">That picture couldn’t be read here. Try a JPEG or a PNG.</p>;
  const how = { '--w': w / short, '--h': h / short, '--z': v.z, '--x': v.x, '--y': v.y, '--turn': `${turn * 90}deg` }, drawn = <img src={src} alt="" draggable={false} data-here={here || undefined} />;
  const keys: Record<string, () => void> = { ArrowLeft: () => move(-.1, 0), ArrowRight: () => move(.1, 0), ArrowUp: () => move(0, -.1), ArrowDown: () => move(0, .1), '+': () => size(v.z * 1.25), '=': () => size(v.z * 1.25), '-': () => size(v.z / 1.25), _: () => size(v.z / 1.25), r: right, R: right };
  return <div class="i-crop-all" style={how} data-held={v.held || undefined}>
    <div class="i-crop" ref={box} role="application" tabIndex={0} aria-label={`${label}. Arrow keys move it, plus and minus size it, and R turns it.`} {...fingers} onKeyDown={(e) => { if (here && keys[e.key] && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); keys[e.key]!(); } }}>
      <img src={src} alt="" draggable={false} data-here={here || undefined} onLoad={(e) => put({ w: e.currentTarget.naturalWidth || 1, h: e.currentTarget.naturalHeight || 1 })} onError={() => put({ lost: true })} /></div>
    <div class="i-crop-seen" aria-hidden="true"><span class="i-crop-small" data-size="large">{drawn}</span><span class="i-crop-small">{drawn}</span></div>
    <div class="i-crop-do"><label for={hint}>Zoom</label><input id={hint} type="range" min={1} max={LARGEST} step={.05} value={v.z} disabled={!here} aria-valuetext={`${Math.round(v.z * 10) / 10} times`} onInput={(e) => size(Number(e.currentTarget.value))} /><Button glyph="redo" onClick={right} disabled={!here}>Turn it</Button></div>
    <Hidden live>{v.turned ? UP[turn % 4] : ''}</Hidden></div>;
}
