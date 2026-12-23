// A conversation: who it's with, what's been said, and the box to answer in, filling the open item's column.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Avatar, RoundButton } from '../base.tsx';
import { Glyph } from '../glyphs.tsx';

type Kids = { children?: ComponentChildren };
/** `head` stays at the top and `bar` at the foot while what's between them scrolls. */
export function ChatPane({ head, bar, children }: Kids & { head: ComponentChildren; bar?: ComponentChildren }) {
  // (how tall that is just now, with files or an answer over the box: what passes over the page keeps clear of it. Only that's told: on the page itself, everything in it would be worked out again)
  const foot = useRef<HTMLDivElement>(null); useLayoutEffect(() => { const el = foot.current, over = () => document.querySelectorAll<HTMLElement>('.i-live'); if (!el) return; const tell = () => { const h = `${el.offsetHeight}px`; for (const e of over()) e.style.setProperty('--chat-bar', h); }, o = new ResizeObserver(tell); tell(); o.observe(el); return () => { o.disconnect(); for (const e of over()) e.style.removeProperty('--chat-bar'); }; }, [!bar]);
  return <div class="i-chat">{head}<div class="i-chat-in">{children}</div>{bar && <div class="i-chat-bar" ref={foot}>{bar}</div>}</div>;
}
export const ChatHead = ({ id, name, src, group, href, detail, end }: { id: string; name: string; src?: string; group?: boolean; href?: string; detail?: ComponentChildren; end?: ComponentChildren }) =>
  <header class="i-chat-head"><Avatar id={id} name={name} src={src} group={group} /><div><h2>{href ? <a href={href}>{name}</a> : name}</h2>{detail && <p>{detail}</p>}</div>{end}</header>;

/** What's been said, newest at the foot. It opens there, and stays there as more comes, unless someone's reading further up.
 *  `last` is the newest message; `mine`: this person has just sent it. */
export function ChatThread({ label, last, mine, children }: Kids & { label: string; last: string; mine?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), at = useRef({ top: 0, tall: 0, foot: true, first: true, last: '' });
  const roll = () => { const p = ref.current?.closest<HTMLElement>('.i-pane'); return p && getComputedStyle(p).overflowY !== 'visible' ? p : document.scrollingElement as HTMLElement | null; };
  const keep = (r: HTMLElement) => { const was = at.current; was.top = r.scrollTop; was.tall = r.scrollHeight; }, toFoot = (r: HTMLElement) => { r.scrollTop = r.scrollHeight; at.current.foot = true; };
  // (which of them scrolls depends on the width, so it's asked each time)
  useEffect(() => { const note = (e: Event) => { const r = roll(); if (!r || (e.target !== r && e.target !== document)) return; at.current.foot = r.scrollHeight - r.scrollTop - r.clientHeight < 120; keep(r); }; document.addEventListener('scroll', note, { passive: true, capture: true }); return () => document.removeEventListener('scroll', note, { capture: true }); }, []);
  useLayoutEffect(() => {
    const r = roll(), was = at.current; if (!r) return; const fresh = last !== was.last;
    if (was.first || (fresh && (was.foot || mine))) toFoot(r); else if (!fresh && r.scrollHeight > was.tall && was.top < 80) r.scrollTop = was.top + r.scrollHeight - was.tall; // (earlier ones were put above)
    was.first = false; was.last = last; keep(r);
  });
  // (a picture finds its height after the words are in, and a phone's keyboard takes half the screen)
  useEffect(() => { const el = ref.current; if (!el) return; const stay = () => { const r = roll(); if (!r) return; if (at.current.foot) toFoot(r); keep(r); }, o = new ResizeObserver(stay); o.observe(el); addEventListener('resize', stay); return () => { o.disconnect(); removeEventListener('resize', stay); }; }, []);
  return <div class="i-thread i-chat-thread" role="log" aria-label={label} ref={ref}>{children}</div>;
}
export interface ChatMark { emoji: string; name: string; n: number; mine?: boolean }
export interface ChatMsgProps extends Kids {
  mine?: boolean; /** said above it, in a group */ who?: string; /** who it's from, for a screen reader */ from: string; /** it isn't words they wrote */ quiet?: boolean; quote?: { who: string; text: string }; media?: ComponentChildren; marks?: ChatMark[]; foot?: ComponentChildren;
  /** always there under it: trying again */ below?: ComponentChildren; /** what can be done with it, once it's been pressed */ actions?: ComponentChildren; open?: boolean; onOpen?: () => void; /** its first words, to name the button */ about?: string;
}
export const ChatMsg = ({ mine, who, from, quiet, quote, media, marks = [], foot, below, actions, open, onOpen, about, children }: ChatMsgProps) => <div class="i-chat-one" data-me={mine || undefined}>
  {who && <span class="i-chat-who" aria-hidden="true">{who}</span>}
  <div class="i-msg" data-me={mine || undefined} data-quiet={quiet || undefined}>{onOpen && <button type="button" class="i-chat-press" aria-expanded={!!open} aria-label={`What you can do with ${about ? `“${about}”` : 'this message'}`} onClick={onOpen} />}
    <span class="i-sr">{from}: </span>{quote && <span class="i-chat-quote"><b>{quote.who}</b>{quote.text}</span>}{media}{children && <p class="i-chat-words">{children}</p>}{foot && <small>{foot}</small>}</div>
  {marks.length > 0 && <span class="i-chat-marks">{marks.map((m) => <span key={m.emoji} data-mine={m.mine || undefined}><span aria-hidden="true">{m.emoji}</span>{m.n > 1 && <span aria-hidden="true">{m.n}</span>}<span class="i-sr">{`${m.name}${m.n > 1 ? `, ${m.n} people` : ''}${m.mine ? ', you too' : ''}. `}</span></span>)}</span>}
  {below && <div class="i-chat-acts">{below}</div>}{open && actions && <div class="i-chat-acts" role="group" aria-label="This message">{actions}</div>}</div>;
/** One of the marks that can be left on a message. */
export const ChatMarkButton = ({ emoji, name, on, onClick }: { emoji: string; name: string; on?: boolean; onClick: () => void }) => <button type="button" class="i-round" aria-label={name} aria-pressed={!!on} data-on={on || undefined} onClick={onClick}><span aria-hidden="true">{emoji}</span></button>;
/** A photo in a message. `src` undefined: it's being opened; null: it can't be. */
export const ChatPhoto = ({ src, alt, onOpen, large }: { src: string | null | undefined; alt: string; onOpen?: () => void; large?: boolean }) => {
  const img = src === undefined ? <span class="i-chat-blank" role="status" aria-label="Opening a photo" /> : src === null ? <span class="i-chat-note">This photo can’t be opened here</span> : <img src={src} alt={alt} class={large ? 'i-chat-large' : undefined} />;
  return src && onOpen ? <button type="button" class="i-chat-photo" aria-label={`${alt}: see it larger`} onClick={onOpen}>{img}</button> : large ? img : <span class="i-chat-photo">{img}</span>;
};
/** A recording. */
export const ChatVoice = ({ src, label }: { src: string | null | undefined; label: string }) => src === undefined ? <span class="i-chat-note" role="status">Opening a recording</span> : src === null ? <span class="i-chat-note">This recording can’t be opened here</span> : <audio class="i-chat-voice" controls preload="metadata" src={src} aria-label={label} />;
/** A file to keep: a link that puts it on this device. */
export const ChatFile = ({ href, name }: { href: string | null | undefined; name: string }) => href ? <a class="i-btn i-chat-file" href={href} download={name}><Glyph name="file" /><span>{name}</span></a> : <span class="i-chat-note">{href === null ? 'This file can’t be opened here' : `Opening ${name}`}</span>;
/** What's being answered, over the box. */
export const ChatReply = ({ who, text, onClose }: { who: string; text: string; onClose: () => void }) => <div class="i-chat-reply"><div><b>{who}</b><p>{text}</p></div><RoundButton glyph="close" kind="plain" label="Don’t answer that one" onClick={onClose} /></div>;
