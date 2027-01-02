// What Mail needed: a letter in its own frame, plain words, a head for each message, and somewhere to write one.
import { Fragment, type ComponentChildren, type Ref } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Source, typedIn } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { WriteArea, overKeys, type Marks, type Tool, type Writer, type Writing } from './library.tsx';
import { bare, heightNow, own, safe, tidy, wordsOf } from './mail-html.ts';
import { tellOf } from './told.ts'; import { letterIn } from './letter-held.ts'; import { useDark } from '../map/theme.ts'; import { farEnough, speedOf, wayOf } from './spring.ts';

type Kids = { children?: ComponentChildren };

/* ---- reading ---- */
/** Someone else's letter. It's shown in a frame with no origin of its own, which can't reach this page, sign in as anyone or
 *  send anything; `images` lets it fetch its pictures. One that's only someone's writing is on this page's own colours. The words in `children` are shown instead if the frame can't be opened. */
export function LetterFrame({ html, images, label, children }: Kids & { html: string; images?: boolean; label: string }) {
  const ref = useRef<HTMLIFrameElement>(null), [px, setPx] = useState(0), [lost, setLost] = useState(false), n = useRef(0), ready = useRef(false), night = useDark(), mine = own(html), dark = mine ? night : undefined;
  const show = () => ref.current?.contentWindow?.postMessage({ t: 'mail', html, dark }, '*');
  // (heard from before it's drawn: the frame says it's ready once, and on a busy page that's sooner than an effect)
  useLayoutEffect(() => {
    const hear = (e: MessageEvent<{ t?: unknown; px?: unknown } | null>) => {
      if (!ref.current || e.source !== ref.current.contentWindow || typeof e.data !== 'object' || !e.data) return;
      if (e.data.t === 'ready') { ready.current = true; setLost(false); show(); } else if (e.data.t === 'height') { const tall = e.data.px; setPx((was) => heightNow(was, tall, ++n.current)); }
    };
    addEventListener('message', hear); const late = setTimeout(() => { if (!ready.current) setLost(true); }, 6000); return () => { removeEventListener('message', hear); clearTimeout(late); };
  }, [html, dark]);
  useEffect(() => { n.current = 0; if (ready.current) show(); }, [html, dark]);
  // (for the iPhone app, which draws it itself: letter-held.ts for one that reads this page, and told.ts for one that has a letter as a part of its own)
  const box = useRef<HTMLDivElement>(null); useLayoutEffect(() => { if (!box.current) return; letterIn.set(box.current, { html, images: !!images }); tellOf(box.current, { is: 'letter', html, images: !!images, label }); }, [html, images, label, lost]);
  if (lost) return <>{children}</>;
  return <div class="i-mail-frame" ref={box} data-own={mine || undefined} data-ready={px > 0 || undefined}><iframe key={images ? 'all' : 'none'} ref={ref} title={label} src={`/frame/mail${images ? '?images=1' : ''}`} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" style={{ height: `${px || 160}px` }} /></div>;
}
/** Words with an address in them. On a short line an address breaks after its @ or before a dot, never inside a word. */
export const Address = ({ children }: { children: string }) => <>{children.split(/(?<=@)|(?=\.\w)/).map((x, i) => <Fragment key={i}>{i > 0 && <wbr />}{x}</Fragment>)}</>;
/** The words of a letter that has no look of its own, or null for one that's shown as it was sent. */
export const wordsAlone = (html: string): string | null => bare(html) ? wordsOf(read(html)) : null;
/** Who a message is from, to whom and when: its own heading, and what opens and shuts it. */
export function LetterHead({ id, name, src, face = name, address, to, time, dateTime, end, open, onToggle, onWho, headRef, group, you, mark, note }: { /** how sure it is who they are: see Avatar */ mark?: 'new' | 'not'; /** what's to be known of them, under their name */ note?: string; /** opens what's known of who it's from. One that opens and shuts does that when its name's pressed, and has this in its menu */ onWho?: () => void; group?: boolean; /** yours: the colour you are everywhere */ you?: boolean; id: string; name: string; /** their photo, when they have one */ src?: string; /** whose letter goes in the circle, when `name` is “You” */ face?: string; address?: string; to?: ComponentChildren; time: string; dateTime: string; end?: ComponentChildren; open?: boolean; onToggle?: () => void; headRef?: Ref<HTMLElement> }) {
  return <header class="i-mail-head" ref={headRef} tabIndex={-1}><Avatar id={id} src={mark ? undefined : src} glyph={mark === 'not' ? 'close' : undefined} group={group} hue={you ? 'navy' : undefined} size={mark} name={face.replace(/[\u2066-\u2069]/g, '')} /><div>{onToggle ? <h3><button type="button" class="i-mail-who" aria-expanded={open} onClick={onToggle}>{name}</button></h3> : onWho ? <h3><button type="button" class="i-mail-who" aria-haspopup="dialog" onClick={onWho}>{name}</button></h3> : <h3>{name}</h3>}{note && <p data-bad={mark === 'not' || undefined}>{note}</p>}{address && <p><Address>{address}</Address></p>}{to && <p>{to}</p>}</div><time dateTime={dateTime}>{time}</time>{end}</header>;
}
/** What a letter asks before it's read: one quiet strip under its heading, in one sentence, with two buttons at most. There's only ever one, so whoever shows it chooses what matters most. `warn`: who sent it is in doubt. */
export const Asks = ({ children, actions, warn }: Kids & { actions?: ComponentChildren; warn?: boolean }) => <div class="i-mail-asks" data-warn={warn || undefined} role={warn ? 'note' : undefined}>{warn && <Glyph name="alert" />}<p>{children}</p>{actions && <div>{actions}</div>}</div>;
/** Where the links go in a letter that isn't what it says it is: what each said, crossed out, and where it would have led. None of them can be followed. */
export const DeadLinks = ({ links }: { links: { says: string; to: string }[] }) => <ul class="i-mail-dead">{links.map((l, i) => <li key={i}>{l.says && <s>{l.says}</s>}<span>{l.says ? 'Really goes to ' : 'A link to '}<Address>{l.to}</Address></span></li>)}</ul>;
/** The files in a letter, as they'd lie on a desk. Pressing one opens it, or keeps a copy when it can't be shown; one with neither is only told of. */
export interface AFile { id: string; name: string; note: string; /** its own picture */ src?: string; glyph: GlyphName; href?: string; /** the name to keep it by: then pressing it does that */ save?: string; onOpen?: () => void; /** it won't be opened, and why is in `note` */ bad?: boolean; /** kept from the letter without opening it */ keep?: { href: string; name: string } }
export const LetterFiles = ({ files }: { files: AFile[] }) => <ul class="i-mail-files">{files.map((f) => {
  const inside = <><span class="i-mail-sheet" data-lit={!!f.src || (!!(f.href || f.onOpen) && !f.save) || undefined}>{f.src ? <img src={f.src} alt="" loading="lazy" /> : <Glyph name={f.glyph} />}</span><b>{f.name}</b></>, says = `${f.save ? 'Download' : 'Open'} ${f.name}`;
  return <li key={f.id} data-bad={f.bad || undefined} data-kept={!!f.keep || undefined}>{f.onOpen ? <button type="button" class="i-mail-file" aria-label={says} onClick={f.onOpen}>{inside}</button> : f.href ? <a class="i-mail-file" aria-label={says} href={f.href} {...(f.save ? { download: f.save } : { target: '_blank', rel: 'noopener' })}>{inside}</a> : <div class="i-mail-file">{inside}</div>}<span>{f.note}</span>{f.keep && <a class="i-mail-keep" href={f.keep.href} download={f.keep.name} aria-label={`Download ${f.name}`}><Glyph name="fell" /></a>}</li>;
})}</ul>;
/** One message among others. */
export const Letter = ({ children }: Kids) => <section class="i-mail-letter">{children}</section>;
/** A row's own lines: what it's about, how it begins, and what's worth knowing first. */
export const LetterLines = ({ subject, preview, children }: Kids & { subject: ComponentChildren; preview?: ComponentChildren }) => <span class="i-mail-lines"><span>{subject}</span>{preview && <span>{preview}</span>}{children && <span class="i-mail-marks">{children}</span>}</span>;
/** Its sender, with a dot while it's unread. */
export const LetterFrom = ({ children, unread }: Kids & { unread?: boolean }) => <span class="i-mail-from" data-unread={unread || undefined}>{unread && <span class="i-sr">Unread: </span>}{children}</span>;
/** A small mark that says what something is, with the glyph for it. */
export const Mark = ({ glyph, label, children, warn }: Kids & { glyph: GlyphName; label?: string; warn?: boolean }) => <span class="i-mail-mark" data-warn={warn || undefined} title={typeof children === 'string' ? children : undefined}><Source><Glyph name={glyph} label={label} /><span>{children}</span></Source></span>;
/** The end of a row: when, over its menu. (Where the row has `later`, and it comes with the pointer, that has the menu in it and this only says when) */
export const RowEnd = ({ time, dateTime, children }: Kids & { time: string; dateTime: string }) => <span class="i-mail-end"><time class="i-mail-end-time" dateTime={dateTime}>{time}</time>{children && <span class="i-mail-end-marks">{children}</span>}</span>;
/** What letting go there does. */
export interface Aside { glyph: GlyphName; label: string; onDo: () => void }
export { farEnough, wayOf };
/** A row that a finger can take sideways, to the right for `right` and to the left for `left`. What's uncovered says what letting go does, and short of
 *  that it goes back. Going down the page is left to the browser. It's a short cut: whatever it does is in the row's own menu too. */
export function Swipe({ right, left, children }: Kids & { right?: Aside; left?: Aside }) {
  const box = useRef<HTMLDivElement>(null), from = useRef<{ id: number; x: number; y: number; along: boolean; been: { at: number; to: number }[] } | null>(null), slid = useRef(false), [by, set] = useState(0), [off, go] = useState(false), is = by > 0 ? right : by < 0 ? left : undefined, on = farEnough(by, box.current?.offsetWidth ?? 0);
  const start = (e: PointerEvent) => { slid.current = false; if (e.pointerType === 'touch' && e.isPrimary && (right || left)) from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, along: false, been: [] }; };
  const move = (e: PointerEvent) => {
    const f = from.current; if (!f || e.pointerId !== f.id) return; const x = e.clientX - f.x, way = f.along ? 'along' : wayOf(x, e.clientY - f.y); if (way === 'down') { from.current = null; return; } if (!way) return;
    if (!f.along) { f.along = slid.current = true; box.current?.setPointerCapture(e.pointerId); } f.been.push({ at: e.timeStamp, to: x }); if (f.been.length > 12) f.been.shift(); set((x > 0 ? right : left) ? x : 0);
  };
  const end = (e: PointerEvent, letGo: boolean) => {
    const f = from.current; if (!f || e.pointerId !== f.id) return; from.current = null; const x = e.clientX - f.x, wide = box.current?.offsetWidth ?? 0, its = x > 0 ? right : left, speed = speedOf(f.been, e.timeStamp) * Math.sign(x);
    // (thrown is as good as far enough, and thrown back is a change of mind)
    if (!letGo || !f.along || !its || speed < -.3 || !(farEnough(x, wide) || Math.abs(x) > 40 && speed > .6)) { set(0); return; }
    // (it goes the rest of the way, and what's left closes up over it. One that stays comes back)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { set(0); its.onDo(); return; } go(true); set(Math.sign(x) * wide); setTimeout(() => { its.onDo(); go(false); set(0); }, 150);
  };
  // (a press that was the end of taking it sideways doesn't open it. One by a key or a screen reader has no finger behind it, and always does)
  return <div class="i-mail-swipe" ref={box} data-going={by ? true : undefined} data-off={off || undefined} style={by ? { '--by': `${by}px` } : undefined} onPointerDown={start} onPointerMove={move} onPointerUp={(e) => end(e, true)} onPointerCancel={(e) => end(e, false)} onClickCapture={(e) => { const was = slid.current; slid.current = false; if (was && e.detail) { e.preventDefault(); e.stopPropagation(); } }}>
    {is && <span class="i-mail-under" data-on={on || undefined} data-side={by > 0 ? 'right' : 'left'} aria-hidden="true"><Glyph name={is.glyph} />{is.label}</span>}{children}</div>;
}
/** What can be done with the open item, beside its Back button. */
export const ToolBar = ({ children, label }: Kids & { label: string }) => <div class="i-mail-bar" role="group" aria-label={label}>{children}</div>;
/* ---- who it's to ---- */
export interface Token { key: string; name: string; title?: string; bad?: boolean }
export interface TokenOption { key: string; name: string; detail?: string }
/** People, typed or picked, each one taken out by its own button or by Backspace. `onAdd` is given whatever was typed. */
export function Tokens({ label, tokens, value, onInput, onAdd, onRemove, options, onPick, whole, error, end, autoFocus }: { label: string; tokens: Token[]; value: string; /** it's an address as it stands, so Enter puts in that, and not somebody whose address only begins with it */ whole?: boolean; onInput: (v: string) => void; onAdd: (v: string) => void; onRemove: (key: string) => void; options: TokenOption[]; onPick: (key: string) => void; error?: string; end?: ComponentChildren; autoFocus?: boolean }) {
  const id = useId(), input = useRef<HTMLInputElement>(null), [on, setOn] = useState(0), [open, setOpen] = useState(false), shown = open && options.length > 0, now = Math.min(on, options.length - 1);
  const add = () => { if (value.trim()) onAdd(value); setOpen(false); }, pick = (k: string) => { onPick(k); setOn(0); setOpen(false); input.current?.focus(); };
  const key = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    if (shown && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setOn((now + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length); }
    else if (e.key === 'Escape' && shown) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'Enter' || ((e.key === ',' || e.key === ';') && value.trim())) { e.preventDefault(); if (shown && e.key === 'Enter' && value.trim() && !(whole && !now)) pick(options[now]!.key); else add(); }
    else if (e.key === 'Backspace' && !value && tokens.length) { e.preventDefault(); onRemove(tokens[tokens.length - 1]!.key); }
  };
  return <div class="i-field i-mail-to" data-bad={!!error || undefined}><label id={`${id}n`} onClick={() => input.current?.focus()}>{label}</label>
    <div class="i-in" onClick={(e) => { if (!(e.target as Element).closest('button')) input.current?.focus(); }}>{tokens.map((t) => <span class="i-mail-token" key={t.key} data-bad={t.bad || undefined} title={t.title}><span>{t.name}</span><button type="button" aria-label={`Take out ${t.name}`} onClick={() => { onRemove(t.key); input.current?.focus(); }}><Glyph name="close" /></button></span>)}
      <input id={id} ref={input} value={value} type="text" aria-labelledby={`${id}n`} inputMode="email" autoComplete="off" autoCapitalize="off" spellcheck={false} autoFocus={autoFocus} role="combobox" aria-autocomplete="list" aria-expanded={shown} aria-controls={`${id}l`} aria-activedescendant={shown ? `${id}o${now}` : undefined} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}e` : undefined}
        onInput={(e) => { const v = e.currentTarget.value; setOpen(true); setOn(0); if (/[,;\n]\s*\S*@|@\S+[,;\n]/.test(v)) onAdd(v); else onInput(v); }} onPaste={(e) => { const t = e.clipboardData?.getData('text/plain') ?? ''; if (/[,;\n<]/.test(t.trim())) { e.preventDefault(); onAdd(t); } }} onKeyDown={key} onBlur={add} />{end}</div>
    <div class="i-pop i-mail-options" role="listbox" id={`${id}l`} aria-label={`${label}: people you know`} hidden={!shown}>{options.map((o, i) => <div key={o.key} id={`${id}o${i}`} role="option" aria-selected={i === now} onPointerDown={(e) => { e.preventDefault(); }} onClick={() => pick(o.key)}><b>{o.name}</b>{o.detail && <span><Address>{o.detail}</Address></span>}</div>)}</div>
    {error && <p class="i-err" id={`${id}e`} role="alert">{error}</p>}</div>;
}

/* ---- writing ---- */
/** (in a template nothing runs, loads or is styled) */
const read = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
/** A letter being written: where a note is written, with fewer tools (`styleTools`). `html` is what it begins with and is only read
 *  once; `onInput` hears the formatting, tidied, and the same as plain words. What's pasted keeps its bold, links and lists. */
export function Editor({ label, html, placeholder, writer, onInput, onMarks, onFiles, onLink, onSend }: { label: string; html: string; placeholder?: string; writer: { current: Writer | null }; onInput: (html: string, text: string) => void; /** what's round the cursor, for `styleTools` */ onMarks: (m: Marks) => void; onFiles?: (files: File[]) => void; /** asks where a link goes: `writer` puts it in */ onLink: (at: Marks | null) => void; /** Control or Command with Enter */ onSend?: () => void }) {
  const begun = useRef<string | null>(null); begun.current ??= tidy(read(html));
  return <div class="i-in i-mail-write" onKeyDown={(e) => { if (onSend && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSend(); } }}><WriteArea label={label} html={begun.current} placeholder={placeholder} writer={writer} onMarks={onMarks} onInput={(raw) => { const now = read(raw); onInput(tidy(now), wordsOf(now)); }} onFiles={onFiles} onKey={(_, at) => onLink(at)}
    onPaste={(from) => from.html ? tidy(read(from.html)) : from.text.trim().split(/\r?\n/).map((l) => `<p>${safe(l) || '<br>'}</p>`).join('')} /></div>;
}
/** The fewer tools a letter has, for wherever they're put. */
export function styleTools(marks: Marks | null, writer: { current: Writer | null }, onLink: (at: Marks | null) => void): Tool[] {
  const go = (what: Writing) => () => writer.current?.go(what), quoted = marks?.block === 'quote';
  return [{ label: 'Bold', letter: 'bold', on: marks?.bold, onPick: go('bold') }, { label: 'Italic', letter: 'italic', on: marks?.italic, onPick: go('italic') }, { label: 'List', glyph: 'list', on: marks?.block === 'bullets', onPick: go('bullets') }, { label: 'Quote', glyph: 'quote', on: quoted, onPick: go(quoted ? 'text' : 'quote') }, { label: marks?.link ? 'Change the link' : 'Link', glyph: 'link', on: !!marks?.link, onPick: () => onLink(marks) }];
}
/** The address they're choosing, as large as it'll go: the name they type, and what always comes after it. It's read out with the name, and goes under it when there's no room. `good`: it can be theirs. */
export function AddressField({ label, after, hint, error, good, value, onInput, maxLength, onEnter }: { label: string; after: string; hint?: string; error?: string; good?: boolean; value: string; onInput: (v: string) => void; maxLength?: number; onEnter?: () => void }) {
  const id = useId(), more = [error && `${id}e`, `${id}a`, hint && !error && `${id}h`].filter(Boolean).join(' '), long = value.length + after.length, at = useRef<HTMLInputElement>(null);
  return <div class="i-naming" data-is={error ? 'bad' : good ? 'good' : undefined}><label class="i-sr" for={id}>{label}</label>
    <div class="i-naming-line" data-fit={long > 24 ? 'long' : long > 19 ? 'some' : undefined} onClick={(e) => { if (e.target !== at.current) at.current!.focus(); }}><span class="i-naming-name" data-said={value} data-few={value.length < 4 || undefined}><input id={id} ref={at} type="text" value={value} maxLength={maxLength} size={1} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellcheck={false} enterkeyhint="go" aria-invalid={error ? true : undefined} aria-describedby={more}
      onInput={(e) => { typedIn(e); onInput(e.currentTarget.value); }} onKeyDown={onEnter ? (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); onEnter(); } } : undefined} /></span><span id={`${id}a`}>{after}</span></div>
    {error ? <p class="i-err" id={`${id}e`} role="alert">{error}</p> : hint && <p class="i-hint" id={`${id}h`}>{good && <Glyph name="check" />}{hint}</p>}</div>;
}
/** The page it's chosen on: one thing in the middle, and what to press at the foot of it, over a phone's keyboard. */
export function NamingPage({ children, foot }: Kids & { foot: ComponentChildren }) {
  const at = useRef<HTMLDivElement>(null); useEffect(() => overKeys(at.current!), []); return <div class="i-naming-page" ref={at}><div>{children}</div><footer>{foot}</footer></div>;
}
