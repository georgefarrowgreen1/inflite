// A conversation: what's said, by whom, with pictures, recordings and what can be done with each. It's laid out in a ChatPane, with a Say to answer in.
import { createContext, type ComponentChildren, type TargetedKeyboardEvent, type TargetedMouseEvent, type TargetedPointerEvent } from 'preact';
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Check, Field, Tile } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { Sheet, useNarrow, type MenuItem } from '../patterns.tsx';
import { PRESSED } from './talk-thread.tsx';
import type { Emoji } from './emoji.ts';
export { JumpDown, NewLine, TalkThread, type TalkEnd, type TalkHold, type TalkThreadProps } from './talk-thread.tsx';
export { SPEEDS, VoicePlay, VoiceRecord, playVoice, stopVoice } from './talk-voice.tsx';

type Kids = { children?: ComponentChildren };

/* ---- something small, over everything, beside what it's about ---- */
interface Spot { left: number; right: number; top: number; bottom: number }
/** (It can have the focus itself, or a press on what isn't a button in it would give that to the message it's in.) Follows what it's beside as that scrolls, turns to whichever side has room, and shuts for Escape, a press elsewhere, or when the focus goes. */
function Pop({ by, role, label, end, onClose, onKeyDown, children }: Kids & { by: (pop: Element) => Spot | undefined; role: 'menu' | 'dialog'; label: string; /** in line with its other edge */ end?: boolean; onClose: () => void; onKeyDown?: (e: TargetedKeyboardEvent<HTMLDivElement>) => void }) {
  const ref = useRef<HTMLDivElement>(null), shut = useRef(onClose), spot = useRef(by), opener = useRef(false); shut.current = onClose; spot.current = by;
  useLayoutEffect(() => {
    const el = ref.current!, was = document.activeElement; el.showPopover?.();
    const lay = () => { const s = spot.current(el); if (!s) return; const w = el.offsetWidth, h = el.offsetHeight, clamp = (v: number, most: number) => Math.max(8, Math.min(v, most - 8)); el.style.left = `${clamp(end ? s.right - w : s.left, innerWidth - w)}px`; el.style.top = `${clamp(s.bottom + 4 + h < innerHeight - 8 || s.top - 4 - h < 8 ? s.bottom + 4 : s.top - 4 - h, innerHeight - h)}px`; el.toggleAttribute('data-up', el.offsetTop < s.top); };
    const away = (e: Event) => { /* (what opened it shuts it by itself, and would only open it again if this had) */ opener.current = !!(e.target as Element).closest?.('[aria-haspopup][aria-expanded="true"]'); if (!opener.current && !el.contains(e.target as Node)) shut.current(); }, o = new ResizeObserver(lay); lay(); o.observe(el);
    el.querySelector<HTMLElement>('input, button, a[href]')?.focus({ preventScroll: true }); document.addEventListener('pointerdown', away, true); addEventListener('scroll', lay, { passive: true, capture: true }); addEventListener('resize', lay);
    // (and once it's going it says nothing more: giving the focus back would shut what it opened, as More marks does)
    return () => { shut.current = () => {}; o.disconnect(); document.removeEventListener('pointerdown', away, true); removeEventListener('scroll', lay, { capture: true }); removeEventListener('resize', lay); if (el.contains(document.activeElement) || document.activeElement === document.body) { if (was instanceof HTMLElement && was.isConnected) was.focus({ preventScroll: true }); } };
  }, []);
  return <div class="i-pop i-talk-pop" popover="manual" role={role} aria-label={label} tabIndex={-1} ref={ref} onContextMenu={(e) => e.stopPropagation()} onFocusOut={(e) => { const to = e.relatedTarget as Node | null; if (to && !opener.current && !e.currentTarget.contains(to)) shut.current(); }}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); onClose(); } else onKeyDown?.(e); }}>{children}</div>;
}

/* ---- emoji ---- */
type Known = typeof import('./emoji.ts'); let known: Known | undefined;
function Emojis({ onPick }: { onPick: (emoji: string) => void }) {
  const [all, set] = useState(known), [lost, lose] = useState(false), [q, ask] = useState(''), box = useRef<HTMLDivElement>(null);
  const load = () => { lose(false); void import('./emoji.ts').then((m) => { known = m; set(m); }, () => lose(true)); }; useEffect(() => { if (!all) load(); }, []);
  const found = all && q.trim() ? all.find(q) : null, one = (e: Emoji, i: number) => <button type="button" key={e.emoji} aria-label={e.name} title={e.name} tabIndex={i ? -1 : 0} onClick={() => onPick(e.emoji)}>{e.emoji}</button>;
  // (one stop for Tab in all of them; the arrows go about, up and down by where they are)
  const key = (e: TargetedKeyboardEvent<HTMLDivElement>) => {
    const of = [...box.current!.querySelectorAll<HTMLElement>('button')], i = of.indexOf(document.activeElement as HTMLElement); if (i < 0 || !/^(Arrow|Home$|End$)/.test(e.key)) return; e.preventDefault();
    const at = of[i]!.getBoundingClientRect(), row = (d: 1 | -1) => { let best: HTMLElement | undefined, far = Infinity, line: number | undefined; for (let k = i + d; of[k]; k += d) { const r = of[k]!.getBoundingClientRect(); if (Math.abs(r.top - at.top) < 4) continue; line ??= r.top; if (Math.abs(r.top - line) > 4) break; const by = Math.abs(r.left - at.left); if (by < far) { far = by; best = of[k]; } } return best; };
    const to = e.key === 'ArrowRight' ? of[i + 1] : e.key === 'ArrowLeft' ? of[i - 1] : e.key === 'ArrowDown' ? row(1) : e.key === 'ArrowUp' ? row(-1) : e.key === 'Home' ? of[0] : of.at(-1);
    if (to) { of[i]!.tabIndex = -1; to.tabIndex = 0; to.focus(); } else if (e.key === 'ArrowUp') box.current!.closest('.i-talk-emoji')!.querySelector('input')!.focus();
  };
  const down = (e: KeyboardEvent) => { if (e.key === 'ArrowDown' && (e.target as Element).matches('input')) { e.preventDefault(); box.current?.querySelector<HTMLElement>('button[tabindex="0"]')?.focus(); } };
  return <div class="i-talk-emoji" onKeyDown={down}><Field label="Find an emoji" hideLabel type="search" placeholder="Find one: cake, train, thumbs up" value={q} onInput={ask} autoComplete="off" onEnter={() => { const e = found?.[0]; if (e) onPick(e.emoji); }} />
    {lost ? <p class="i-talk-quiet">The emoji couldn’t be loaded. <Button kind="plain" onClick={load}>Try again</Button></p> : !all ? <p class="i-talk-quiet">Getting them</p> : <div class="i-talk-all" ref={box} onKeyDown={key}>{found ? found.length ? <div role="group" aria-label="Found">{found.map(one)}</div> : <p class="i-talk-quiet">Nothing’s called that. Try another word.</p>
      : all.groups.map((g, n) => <section key={g.name}><p class="i-talk-name" aria-hidden="true">{g.name}</p><div role="group" aria-label={g.name}>{g.all.map((e, i) => one(e, n + i))}</div></section>)}</div>}<span class="i-sr" role="status">{found ? `${found.length || 'None'} found` : ''}</span></div>;
}
/** Chooses an emoji: beside what opened it, or in a sheet on a phone. It stays open, so that several can be chosen: `onClose` puts it away.
    The button for it is given `popup="dialog"` and `expanded`: that's how it's found, and why pressing it again shuts this. */
export function EmojiPick({ onPick, onClose, by }: { onPick: (emoji: string) => void; onClose: () => void; /** what it's beside, when that isn't a button that says so */ by?: () => Spot | undefined }) {
  const narrow = useNarrow(), from = useRef(document.activeElement).current;
  return narrow ? <Sheet title="Choose an emoji" onClose={onClose}><Emojis onPick={onPick} /></Sheet> : <Pop role="dialog" label="Choose an emoji" end by={by ?? ((pop) => (/* (not every browser gives a button the focus as it's pressed) */ document.querySelector('[aria-haspopup="dialog"][aria-expanded="true"]') ?? (from && from !== document.body && from.isConnected ? from : pop.parentElement))?.getBoundingClientRect())} onClose={onClose}><Emojis onPick={onPick} /></Pop>;
}
/** Whether that's all there is: one to three emoji, which are shown large. */
export function onlyEmoji(text: string): boolean { const t = text.trim(); if (!t || t.length > 60 || !/^(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\u20e3\u{e0020}-\u{e007f}#*0-9]|\s)+$/u.test(t) || !/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(t)) return false; const each = [...new Intl.Segmenter().segment(t)].map((s) => s.segment).filter((s) => s.trim()); return each.length <= 3 && each.every((s) => /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(s)); }

/* ---- a run ---- */
const Run = createContext<{ mine?: boolean; who?: string; time?: string }>({});
/**
 * What one person said, one thing after another: under five minutes apart, on the same day. `time` is said once, under it, and `foot` after that is how the
 * newest of yours stands: "Sent", "Read 14:05". `onFoot` makes it a button, for who's read it. `who` is always given for someone else's. With an `avatar`, as
 * in a group, their name is shown over it too.
 */
export const TalkGroup = ({ mine, who, avatar, time, foot, onFoot, children }: Kids & { mine?: boolean; who?: string; avatar?: ComponentChildren; time?: string; foot?: string; onFoot?: () => void }) => <Run.Provider value={{ mine, who, time }}><div class="i-talk-run" data-me={mine || undefined} data-group={avatar ? true : undefined}>
  {avatar && who && <span class="i-talk-who" aria-hidden="true">{who}</span>}<div class="i-talk-row">{avatar && <span class="i-talk-av" aria-hidden="true">{avatar}</span>}<div class="i-talk-said">{children}</div></div>
  {(time || foot) && <small class="i-talk-foot">{time && <span aria-hidden="true">{time}</span>}{foot && (onFoot ? <button type="button" onClick={onFoot}>{foot}</button> : <span>{foot}</span>)}</small>}</div></Run.Provider>;
/** They're writing. It goes last in the thread, and the head of the chat says so in words. */
export const TalkTyping = ({ who, many }: { who: string; /** it's more than one person */ many?: boolean }) => <div class="i-talk-typing" role="img" aria-label={`${who} ${many ? 'are' : 'is'} typing`}><i /><i /><i /></div>;

/* ---- one message ---- */
export interface TalkMark { emoji: string; /** "Love": what it says, for someone who can't see it */ name?: string; n: number; mine?: boolean }
export interface TalkDo extends MenuItem { /** the key that does it while the message has the focus, as in KeyboardEvent.key */ key?: string }
export interface TalkMsgProps extends Kids {
  id: string; /** going: it's just been said. waiting: for a connection. lost: it hasn't gone, and won't by itself */ state?: 'going' | 'waiting' | 'lost'; /** 0 to 1, while its files go up */ done?: number;
  /** a few words over it: "Forwarded" */ over?: string; /** what it answers. `onOpen` goes there */ quote?: { who: string; text: string; onOpen?: () => void }; edited?: boolean; /** it isn't their words: "You took this back" */ quiet?: boolean; /** nothing but one to three emoji: see onlyEmoji() */ big?: boolean;
  /** TalkPhotos and TalkCards, which have no bubble. `children` are in one: words (in Linkify), a VoicePlay, a ChatFile */ media?: ComponentChildren; /** always there under it: trying again, for one that's lost */ below?: ComponentChildren;
  marks?: TalkMark[]; /** the marks that head what can be done, and what one of them does. Null takes theirs off */ six?: readonly (readonly [emoji: string, name: string])[]; onMark?: (emoji: string | null) => void;
  /** what can be done with it: held or pressed on a phone, right-clicked, the ⋯ beside it, or Enter */ menu?: TalkDo[]; /** dragged to the right by a finger, and `r`. It must be in the menu as well */ onReply?: () => void;
  /** several are being chosen: pressing it chooses it, and does nothing else */ pick?: { on: boolean; onChange: (on: boolean) => void };
}
const PULL = 56, HOLD = 450, STANDS = { going: 'Sending', waiting: 'Waiting to send', lost: 'Not sent' };
/** A letter as it's shown on its key. */
const cap = (key: string) => key.length === 1 ? key.toUpperCase() : key === 'Delete' ? 'Del' : key;
export function TalkMsg({ id, state, done, over, quote, edited, quiet, big, media, below, marks = [], six = [], onMark, menu = [], onReply, pick, children }: TalkMsgProps) {
  const { mine, who, time } = useContext(Run), uid = useId(), narrow = useNarrow(), box = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), [open, set] = useState<null | 'do' | 'marks'>(null), [said, say] = useState(''), at = useRef<Spot | null>(null);
  const kind = useRef(''), swallow = useRef(false), down = useRef<{ x: number; y: number; id: number; held?: ReturnType<typeof setTimeout>; by: number | null } | null>(null), can = !pick && (menu.length > 0 || (!!onMark && six.length > 0)), had = marks.find((m) => m.mine)?.emoji, words = children !== undefined && children !== null && children !== false && children !== '';
  const show = (spot: Spot | null = null) => { if (!can) return; /* (a finger that's held it hasn't given it the cursor, which has to have somewhere to come back to) */ if (!box.current!.contains(document.activeElement)) box.current!.focus({ preventScroll: true }); at.current = spot; say(body.current?.querySelector('.i-talk-words')?.textContent?.trim() || body.current?.querySelector('[aria-label]')?.getAttribute('aria-label') || ''); set('do'); }, shut = () => set(null), by = () => at.current ?? box.current?.querySelector('.i-talk-body')?.getBoundingClientRect();
  const mark = (e: string) => { shut(); onMark?.(e === had ? null : e); }, run = (m: TalkDo) => { shut(); m.onPick?.(); };

  /* ---- by finger, mouse and key ---- */
  // (what it opens is inside it, and what's done there isn't done to it)
  const its = (e: { target: EventTarget | null }) => (e.target as Element).closest('.i-talk-msg, .i-pop, dialog') === box.current;
  const pull = (to: number | null) => { const el = box.current; if (!el) return; if (to === null) { delete el.dataset.pull; el.style.removeProperty('--by'); } else { el.dataset.pull = to >= PULL ? 'on' : 'off'; el.style.setProperty('--by', `${to}px`); } };
  const letGo = () => { clearTimeout(down.current?.held); down.current = null; pull(null); }; useEffect(() => letGo, []);
  const press = (e: TargetedPointerEvent<HTMLDivElement>) => {
    swallow.current = false; if (!its(e)) return; kind.current = e.pointerType; if (e.pointerType === 'mouse' || !e.isPrimary || pick) return letGo(); if ((e.target as Element).closest('[role=slider]')) return;
    down.current = { x: e.clientX, y: e.clientY, id: e.pointerId, by: null, held: (e.target as Element).closest('a[href]') ? undefined : setTimeout(() => { swallow.current = true; down.current = null; show(); }, HOLD) };
  };
  const move = (e: TargetedPointerEvent<HTMLDivElement>) => {
    const d = down.current; if (!d || d.id !== e.pointerId) return; const x = e.clientX - d.x, y = e.clientY - d.y;
    // (up or down is the page's own to scroll, and a drag from the very edge is the phone's way back)
    if (d.by === null) { if (Math.hypot(x, y) < 10) return; clearTimeout(d.held); if (!onReply || x < Math.abs(y) * 1.5 || d.x < 24) { down.current = null; return; } swallow.current = true; box.current!.setPointerCapture(e.pointerId); }
    d.by = Math.max(0, x < PULL ? x : PULL + (x - PULL) / 4); pull(d.by);
  };
  const lift = (e: TargetedPointerEvent<HTMLDivElement>) => { /* (the click, if there's one, comes at once) */ setTimeout(() => { swallow.current = false; }, 60); const d = down.current; if (!d) return; const go = e.type === 'pointerup' && (d.by ?? 0) >= PULL; letGo(); if (go) onReply!(); };
  const menuAsked = (e: TargetedMouseEvent<HTMLDivElement>) => {
    // (a link has the browser's own, and so has anything they've selected to copy)
    if (!its(e) || (e.target as Element).closest('a[href]')) return; if (kind.current && kind.current !== 'mouse') { e.preventDefault(); if (!swallow.current && !down.current?.by && !(e.target as Element).closest('[role=slider]')) { clearTimeout(down.current?.held); down.current = null; swallow.current = true; show(); } return; }
    const sel = getSelection(); if (!can || (sel && !sel.isCollapsed && box.current!.contains(sel.anchorNode))) return; e.preventDefault(); show(e.button === 2 ? { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY } : null);
  };
  const click = (e: TargetedMouseEvent<HTMLDivElement>) => { if (!its(e)) return; const was = kind.current; kind.current = ''; if (pick) { if (!(e.target as Element).closest('.i-check')) { e.preventDefault(); e.stopPropagation(); pick.onChange(!pick.on); } return; } if (was === 'mouse' || (e.target as Element).closest(PRESSED)) return; show(); };
  const key = (e: TargetedKeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey) return; if (e.key === 'Enter' || (pick && e.key === ' ')) { e.preventDefault(); if (pick) pick.onChange(!pick.on); else show(); return; } if (pick || e.shiftKey) return;
    const m = menu.find((x) => x.key === e.key); if (m?.onPick) { e.preventDefault(); run(m); } else if (e.key === 'r' && onReply) { e.preventDefault(); onReply(); }
  };
  const alike = { marks: onMark ? six : [], had, onMark: mark, onMore: () => set('marks'), menu, onRun: run, onClose: shut };
  return <div class="i-talk-msg" role="article" tabIndex={-1} aria-labelledby={`${uid}h ${uid}b ${uid}m`} data-id={id} data-who={mine ? undefined : who} data-me={mine || undefined} data-state={state} data-big={(big && !quote && !media) || undefined} data-picking={pick ? true : undefined} data-on={pick?.on || undefined} ref={box}
    onPointerDown={press} onPointerMove={move} onPointerUp={lift} onPointerCancel={lift} onTouchMove={(e) => { /* (or the browser may think it a flick, and drop the next press) */ if (down.current?.by != null) e.preventDefault(); }} onContextMenu={menuAsked} onClickCapture={(e) => { if (swallow.current) { swallow.current = false; e.preventDefault(); e.stopPropagation(); } else if (pick) click(e); }} onClick={(e) => { if (!pick) click(e); }} onKeyDown={key}>
    <span class="i-sr" id={`${uid}h`}>{`${mine ? 'You' : who ?? ''}${time ? `, ${time}` : ''}: `}</span>{onReply && <span class="i-talk-pull" aria-hidden="true"><Glyph name="reply" /></span>}
    <div class="i-talk-body" id={`${uid}b`} ref={body}>{media}{(words || quote || over || edited) && <div class="i-talk-bub" data-quiet={quiet || undefined}>{over && <small>{over}</small>}
      {quote && (quote.onOpen ? <button type="button" class="i-talk-quote" onClick={quote.onOpen}><span class="i-sr">Answering </span><b>{quote.who}</b>{' '}<span>{quote.text}</span></button> : <div class="i-talk-quote"><span class="i-sr">Answering </span><b>{quote.who}</b>{' '}<span>{quote.text}</span></div>)}
      {words && <p class="i-talk-words" dir="auto">{children}</p>}{edited && <small class="i-talk-edited"> edited</small>}</div>}{done !== undefined && done < 1 && <progress class="i-talk-up" max={1} value={done} aria-label="Sending" />}</div>
    <span class="i-talk-marks" id={`${uid}m`}>{marks.map((m) => <span key={m.emoji} data-mine={m.mine || undefined}><span aria-hidden="true">{m.emoji}</span>{m.n > 1 && <span aria-hidden="true">{m.n}</span>}<span class="i-sr">{` ${m.name ?? m.emoji}${m.n > 1 ? `, ${m.n} people` : ''}${m.mine ? ', you too' : ''}. `}</span></span>)}{state && <span class="i-sr">{` ${STANDS[state]}.`}</span>}</span>
    {state === 'waiting' && <span class="i-talk-wait"><Glyph name="clock" /></span>}{(state === 'lost' || below) && <div class="i-talk-below">{state === 'lost' && <span aria-hidden="true"><Glyph name="alert" />{STANDS.lost}</span>}{below}</div>}
    {can && <button type="button" class="i-talk-more" aria-label="What you can do with this" aria-describedby={`${uid}b`} aria-haspopup="menu" aria-expanded={open === 'do'} onClick={(e) => { e.stopPropagation(); if (open) shut(); else show(); }}><Glyph name="more" /></button>}
    {pick && <span class="i-talk-pick"><Check label={`Choose this message`} on={pick.on} onChange={pick.onChange} /></span>}
    {open === 'do' && (narrow ? <Sheet title={mine ? 'Your message' : who ? `${who}’s message` : 'This message'} onClose={shut}>{said && <p class="i-talk-top">{said}</p>}<Doing {...alike} /></Sheet> : <Pop role="menu" label="What you can do with this" end={mine && !at.current} by={by} onClose={shut} onKeyDown={(e) => about(e, menu, run)}><Doing {...alike} asMenu /></Pop>)}
    {open === 'marks' && <EmojiPick by={by} onPick={mark} onClose={shut} />}</div>;
}
/** Up and down through the lines, across the marks, and each thing's own key. */
function about(e: TargetedKeyboardEvent<HTMLDivElement>, menu: TalkDo[], run: (m: TalkDo) => void) {
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role^=menuitem]')], six = all.filter((x) => x.closest('.i-talk-six')), on = document.activeElement as HTMLElement, i = all.indexOf(on), top = six.includes(on), n = all.length;
  const to = e.key === 'ArrowDown' ? top ? six.length % n : (i + 1) % n : e.key === 'ArrowUp' ? top ? n - 1 : i <= six.length ? (six.length ? 0 : n - 1) : i - 1 : top && e.key === 'ArrowRight' ? (i + 1) % six.length : top && e.key === 'ArrowLeft' ? (i - 1 + six.length) % six.length : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
  if (to >= 0) { e.preventDefault(); all[to]?.focus(); return; } const m = menu.find((x) => x.key === e.key); if (m && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); run(m); }
}
/** The six marks, more of them, and what else can be done. In a menu they're its lines, and in a sheet they're buttons. */
function Doing({ marks, had, onMark, onMore, menu, onRun, onClose, asMenu }: { marks: readonly (readonly [string, string])[]; had?: string; onMark: (e: string) => void; onMore: () => void; menu: TalkDo[]; onRun: (m: TalkDo) => void; onClose: () => void; asMenu?: boolean }) {
  // (theirs is among them even when it isn't one of the six, so that it can be taken off)
  const all: (readonly [string, string])[] = had && !marks.some(([e]) => e === had) ? [...marks.slice(0, 5), [had, `${had}, yours`]] : [...marks];
  return <>{all.length > 0 && <div class="i-talk-six" role="group" aria-label="Marks">{all.map(([e, name]) => <button type="button" key={e} {...(asMenu ? { role: 'menuitemcheckbox' as const, 'aria-checked': e === had } : { 'aria-pressed': e === had })} aria-label={name} title={name} onClick={() => onMark(e)}><span aria-hidden="true">{e}</span></button>)}<button type="button" role={asMenu ? 'menuitem' : undefined} aria-label="More marks" title="More marks" onClick={onMore}><Glyph name="plus" /></button></div>}
    {menu.length > 0 && <div class="i-talk-do" role={asMenu ? 'group' : undefined} aria-label={asMenu ? 'This message' : undefined}>{menu.map((m) => { const as = { role: asMenu ? 'menuitem' as const : undefined, 'aria-keyshortcuts': m.key }, inside = <>{m.glyph && <Glyph name={m.glyph} />}<span>{m.label}</span>{m.key && <kbd aria-hidden="true">{cap(m.key)}</kbd>}</>; return m.href ? <a key={m.label} href={m.href} {...as} onClick={onClose}>{inside}</a> : <button type="button" key={m.label} {...as} onClick={() => onRun(m)}>{inside}</button>; })}</div>}</>;
}

/* ---- what's in one, or about to be ---- */
/** `src` undefined: it's being opened; null: it can't be here, and `said` is why. Its shape is known first, so nothing jumps when it comes. */
export interface TalkPhoto { id: string; src: string | null | undefined; /** what it's of */ alt?: string; w?: number; h?: number; /** a very small one, to show until it's here */ tiny?: string; film?: boolean; secs?: number; said?: string }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Photos and films: four at most, then how many more there are. Opening any of them is opening them all. One that's here and can't be drawn is as one that
 *  can't be here, but for a film with a small picture of itself: it may still play when it's opened. */
export function TalkPhotos({ items, onOpen }: { items: TalkPhoto[]; onOpen: (id: string) => void }) {
  const [bad, lost] = useState<string[]>([]), broke = (x: TalkPhoto) => !!x.src && bad.includes(x.src), n = items.length, shown = items.slice(0, 4).map((x) => broke(x) && !(x.film && x.tiny) ? { ...x, src: null } : x), rest = n - shown.length; if (!n) return null;
  return <div class="i-talk-pics" data-n={shown.length} role={n > 1 ? 'group' : undefined} aria-label={n > 1 ? `${n} ${items.every((x) => x.film) ? 'films' : items.some((x) => x.film) ? 'photos and films' : 'photos'}` : undefined}>{shown.map((x, i) => {
    const what = `${x.alt || (x.film ? 'Film' : 'Photo')}${n > 1 ? `, ${i + 1} of ${n}` : ''}${x.film && x.secs ? `, ${clock(x.secs)}` : ''}`, last = rest > 0 && i === 3, shape = n === 1 && x.w && x.h ? { '--shape': String(Math.min(1.9, Math.max(.7, x.w / x.h))) } : undefined;
    return <button type="button" key={x.id} style={shape} aria-label={`${what}${x.src === null ? `. ${x.said ?? 'It can’t be opened here'}` : x.src === undefined ? '. Opening it' : ''}${last ? `, and ${rest} more` : ''}`} data-src={x.src === null ? 'none' : x.src ? undefined : 'soon'} onClick={() => onOpen(x.id)}>
      {/* (the small one stays under it: a big photo is a moment being drawn, and some phones draw nothing of a film until it plays) */}
      {x.tiny && x.src !== null && <img class="i-talk-tiny" src={x.tiny} alt="" />}{x.src && !broke(x) && (x.film ? <video src={x.src} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" onError={() => lost((b) => [...b, x.src!])} /> : <img src={x.src} alt="" draggable={false} onError={() => lost((b) => [...b, x.src!])} />)}
      {x.src === null && !last && <span class="i-talk-none"><Glyph name="image" />{n < 3 && <small>{x.said ?? 'It can’t be opened here'}</small>}</span>}{x.film && x.src !== null && !last && <span class="i-talk-film"><Glyph name="play" />{!!x.secs && clock(x.secs)}</span>}{last && <b>+{rest}</b>}</button>; })}</div>;
}
/** Something shared: an event, times to choose from, a note, a place. It's a message and not a Card, so it may hold Rows. */
export const TalkCard = ({ glyph, title, detail, href, actions, children }: Kids & { glyph: GlyphName; title: string; detail?: ComponentChildren; /** where it opens */ href?: string; actions?: ComponentChildren }) => <div class="i-talk-card"><div class="i-talk-card-h"><Tile glyph={glyph} /><div>{href ? <a class="i-talk-card-a" href={href}>{title}</a> : <b>{title}</b>}{detail && <p>{detail}</p>}</div></div>{children}{actions && <div class="i-talk-acts">{actions}</div>}</div>;

/** Something going with what's being written. */
export interface StripItem { id: string; /** "Photo", or a file's own name */ name: string; /** its picture. Without one it's a file, by its name */ src?: string; glyph?: GlyphName; /** a short word on it: "Once", "1:14" */ note?: string }
/** What's about to go, over the box. With `onMove` they're put in order: dragged, by the arrow keys, or from what each one offers when it's pressed, where `menu` is as well. */
export function Strip({ items, onRemove, onMove, menu }: { items: StripItem[]; onRemove: (id: string) => void; onMove?: (id: string, to: number) => void; menu?: (id: string) => MenuItem[] }) {
  const box = useRef<HTMLUListElement>(null), [open, set] = useState<string | null>(null), [told, tell] = useState(''), drag = useRef<{ id: string; x: number; y: number; on: boolean; held?: ReturnType<typeof setTimeout> } | null>(null), swallow = useRef(false), last = useRef(0), of = (id: string) => box.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`), n = items.length;
  const move = (id: string, to: number) => { const i = items.findIndex((x) => x.id === id); if (!onMove || to < 0 || to >= n || to === i) return; onMove(id, to); tell(`${items[i]!.name}: ${to + 1} of ${n}`); setTimeout(() => { of(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }); };
  const stop = () => { clearTimeout(drag.current?.held); const el = drag.current && of(drag.current.id); if (el) { delete el.dataset.drag; el.style.translate = ''; } drag.current = null; }; useEffect(() => stop, []);
  const begin = () => { const d = drag.current; if (!d) return; d.on = true; swallow.current = true; set(null); const el = of(d.id); if (el) el.dataset.drag = ''; };
  // (it's the page that hears the rest: putting them in another order takes the one that's held out of the page for a moment, and what it had hold of with it)
  const press = (e: TargetedPointerEvent<HTMLButtonElement>, id: string) => {
    swallow.current = false; if (!onMove || e.button || n < 2 || !e.isPrimary) return; drag.current = { id, x: e.clientX, y: e.clientY, on: false, held: e.pointerType === 'mouse' ? undefined : setTimeout(begin, 250) };
    const go = (x: PointerEvent) => sliding.current(x), up = () => { for (const [t, f] of [['pointermove', go], ['pointerup', up], ['pointercancel', up]] as const) document.removeEventListener(t, f as EventListener); stop(); /* (the click, if there's one, comes at once) */ setTimeout(() => { swallow.current = false; }, 60); }; for (const [t, f] of [['pointermove', go], ['pointerup', up], ['pointercancel', up]] as const) document.addEventListener(t, f as EventListener);
  };
  // (a finger that moves at once is looking along them; one that waits a moment has picked one up)
  const slide = (e: PointerEvent) => {
    const d = drag.current; if (!d) return; if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return; if (e.pointerType === 'mouse') begin(); else return stop(); }
    const el = of(d.id); if (!el) return stop(); const all = [...box.current!.children] as HTMLElement[], i = all.indexOf(el), mid = (x: Element) => { const r = x.getBoundingClientRect(); return r.left + r.width / 2; }; last.current = e.clientX; el.style.translate = `${e.clientX - d.x}px 0`; const c = mid(el);
    const to = [i - 1, i + 1].find((k) => all[k] && (k < i ? c < mid(all[k]!) : c > mid(all[k]!))); if (to !== undefined) { d.x += to > i ? all[to]!.offsetLeft + all[to]!.offsetWidth - el.offsetLeft - el.offsetWidth : all[to]!.offsetLeft - el.offsetLeft; move(d.id, to); }
  };
  const sliding = useRef(slide); sliding.current = slide; useLayoutEffect(() => { const d = drag.current, el = d?.on && of(d.id); if (el) { el.dataset.drag = ''; el.style.translate = `${last.current - d.x}px 0`; } });
  useEffect(() => { const el = box.current; if (!el) return; const hold = (e: TouchEvent) => { if (drag.current?.on) e.preventDefault(); }; el.addEventListener('touchmove', hold, { passive: false }); return () => el.removeEventListener('touchmove', hold); }, [n > 0]);
  const offers = (id: string, i: number): MenuItem[] => [...(menu?.(id) ?? []), ...(onMove && n > 1 ? [...(i > 0 ? [{ label: 'Move it earlier', glyph: 'back' as const, onPick: () => move(id, i - 1) }] : []), ...(i < n - 1 ? [{ label: 'Move it later', glyph: 'next' as const, onPick: () => move(id, i + 1) }] : [])] : []), { label: 'Take it out', glyph: 'bin', onPick: () => out(id, i) }];
  // (the focus goes to the next one, or it would be lost with what had it)
  const out = (id: string, i: number) => { const next = items[i + 1] ?? items[i - 1]; onRemove(id); tell(`${items[i]!.name} taken out`); setTimeout(() => { if (next && (!document.activeElement || document.activeElement === document.body)) of(next.id)?.querySelector<HTMLElement>('button')?.focus(); }); };
  if (!n) return <span class="i-sr" role="status">{told}</span>;
  return <><ul class="i-talk-strip" aria-label="What’s about to go" ref={box}>{items.map((x, i) => <li key={x.id} data-id={x.id} data-file={x.src ? undefined : true}>
    <button type="button" class="i-talk-thumb" aria-label={`${x.name}${n > 1 ? `, ${i + 1} of ${n}` : ''}${x.note ? `, ${x.note}` : ''}`} aria-haspopup="menu" aria-expanded={open === x.id} onPointerDown={(e) => press(e, x.id)} onContextMenu={(e) => e.preventDefault()} onClick={() => { if (swallow.current) { swallow.current = false; return; } set(open === x.id ? null : x.id); }}
      onKeyDown={(e) => { const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key]; if (to !== undefined && onMove) { e.preventDefault(); move(x.id, to); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); out(x.id, i); } }}>{x.src ? <img src={x.src} alt="" draggable={false} /> : <><Glyph name={x.glyph ?? 'file'} /><span>{x.name}</span></>}{x.note && <small>{x.note}</small>}</button>
    <button type="button" class="i-talk-x" aria-label={`Take out ${x.name}${n > 1 ? `, ${i + 1} of ${n}` : ''}`} onClick={() => out(x.id, i)}><Glyph name="close" /></button>
    {open === x.id && <Pop role="menu" label={x.name} by={() => of(x.id)?.getBoundingClientRect()} onClose={() => set(null)} onKeyDown={(e) => about(e, [], () => {})}><Doing asMenu marks={[]} onMark={() => {}} onMore={() => {}} menu={offers(x.id, i)} onRun={(m) => { set(null); m.onPick?.(); }} onClose={() => set(null)} /></Pop>}</li>)}</ul><span class="i-sr" role="status">{told}</span></>;
}

/** Send, and the clock beside it that sends later: for Say's `sendEnd`. Holding Send is the clock too. */
export function SendSplit({ onSend, onLater, disabled, quiet }: { onSend: () => void; onLater: () => void; disabled?: boolean; /** something else has the lime */ quiet?: boolean }) {
  const due = useRef<ReturnType<typeof setTimeout>>(undefined), held = useRef(false), off = () => clearTimeout(due.current); useEffect(() => off, []);
  // (the box keeps the cursor, and a phone its keyboard)
  return <span class="i-talk-send" onMouseDown={(e) => e.preventDefault()}><button type="button" aria-label="Send later" title="Send later" disabled={disabled} onClick={onLater}><Glyph name="clock" /></button>
    <button type="button" class="i-round" data-kind={quiet ? undefined : 'go'} aria-label="Send" title="Send" disabled={disabled} onPointerDown={() => { held.current = false; due.current = setTimeout(() => { held.current = true; onLater(); }, HOLD); }} onPointerUp={off} onPointerLeave={off} onPointerCancel={off} onContextMenu={(e) => e.preventDefault()} onClick={(e) => { off(); /* (a press that ended somewhere else has no click of its own, and a key's isn't one) */ const was = held.current; held.current = false; if (!was || !e.detail) onSend(); }}><Glyph name="send" /></button></span>;
}
