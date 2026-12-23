// What Mail needed: a letter in its own frame, plain words, a head for each message, and somewhere to write one.
import { Fragment, type ComponentChildren, type Ref } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Source } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { Tools, WriteArea, type Marks, type Writer, type Writing } from './library.tsx';
import { bare, heightNow, safe, tidy, wordsOf } from './mail-html.ts';

type Kids = { children?: ComponentChildren };

/* ---- reading ---- */
/** Someone else's letter. It's shown in a frame with no origin of its own, which can't reach this page, sign in as anyone or
 *  send anything; `images` lets it fetch its pictures. The words in `children` are shown instead if the frame can't be opened. */
export function LetterFrame({ html, images, label, children }: Kids & { html: string; images?: boolean; label: string }) {
  const ref = useRef<HTMLIFrameElement>(null), [px, setPx] = useState(0), [lost, setLost] = useState(false), n = useRef(0), ready = useRef(false);
  const show = () => ref.current?.contentWindow?.postMessage({ t: 'mail', html }, '*');
  // (heard from before it's drawn: the frame says it's ready once, and on a busy page that's sooner than an effect)
  useLayoutEffect(() => {
    const hear = (e: MessageEvent<{ t?: unknown; px?: unknown } | null>) => {
      if (!ref.current || e.source !== ref.current.contentWindow || typeof e.data !== 'object' || !e.data) return;
      if (e.data.t === 'ready') { ready.current = true; setLost(false); show(); } else if (e.data.t === 'height') { const tall = e.data.px; setPx((was) => heightNow(was, tall, ++n.current)); }
    };
    addEventListener('message', hear); const late = setTimeout(() => { if (!ready.current) setLost(true); }, 6000); return () => { removeEventListener('message', hear); clearTimeout(late); };
  }, [html]);
  useEffect(() => { n.current = 0; if (ready.current) show(); }, [html]);
  if (lost) return <>{children}</>;
  return <div class="i-mail-frame" data-ready={px > 0 || undefined}><iframe key={images ? 'all' : 'none'} ref={ref} title={label} src={`/frame/mail${images ? '?images=1' : ''}`} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" style={{ height: `${px || 160}px` }} /></div>;
}
/** Words with an address in them. On a short line an address breaks after its @ or before a dot, never inside a word. */
export const Address = ({ children }: { children: string }) => <>{children.split(/(?<=@)|(?=\.\w)/).map((x, i) => <Fragment key={i}>{i > 0 && <wbr />}{x}</Fragment>)}</>;
/** The words of a letter that has no look of its own, or null for one that's shown as it was sent. */
export const wordsAlone = (html: string): string | null => bare(html) ? wordsOf(read(html)) : null;
/** Who a message is from, to whom and when: its own heading, and what opens and shuts it. */
export function LetterHead({ id, name, face = name, address, to, time, dateTime, end, open, onToggle, headRef, group, you }: { group?: boolean; /** yours: the colour you are everywhere */ you?: boolean; id: string; name: string; /** whose letter goes in the circle, when `name` is “You” */ face?: string; address?: string; to?: ComponentChildren; time: string; dateTime: string; end?: ComponentChildren; open?: boolean; onToggle?: () => void; headRef?: Ref<HTMLElement> }) {
  return <header class="i-mail-head" ref={headRef} tabIndex={-1}><Avatar id={id} group={group} hue={you ? 'navy' : undefined} name={face.replace(/[\u2066-\u2069]/g, '')} /><div>{onToggle ? <h3><button type="button" class="i-mail-who" aria-expanded={open} onClick={onToggle}>{name}</button></h3> : <h3>{name}</h3>}{address && <p><Address>{address}</Address></p>}{to && <p>{to}</p>}</div><time dateTime={dateTime}>{time}</time>{end}</header>;
}
/** What a letter asks before it's read: one quiet strip under its heading, in one sentence, with two buttons at most. There's only ever one, so whoever shows it chooses what matters most. `warn`: who sent it is in doubt. */
export const Asks = ({ children, actions, warn }: Kids & { actions?: ComponentChildren; warn?: boolean }) => <div class="i-mail-asks" data-warn={warn || undefined} role={warn ? 'note' : undefined}>{warn && <Glyph name="alert" />}<p>{children}</p>{actions && <div>{actions}</div>}</div>;
/** A signature exactly as it'll go, line for line, with what takes it off beside it. */
export const Signed = ({ children, action }: { children: string; action?: ComponentChildren }) => <div class="i-mail-signed"><p><span class="i-sr">Your signature: </span>{children}</p>{action}</div>;
/** One message among others. */
export const Letter = ({ children }: Kids) => <section class="i-mail-letter">{children}</section>;
/** A row's own lines: what it's about, how it begins, and what's worth knowing first. */
export const LetterLines = ({ subject, preview, children }: Kids & { subject: ComponentChildren; preview?: ComponentChildren }) => <span class="i-mail-lines"><span>{subject}</span>{preview && <span>{preview}</span>}{children && <span class="i-mail-marks">{children}</span>}</span>;
/** Its sender, with a dot while it's unread. */
export const LetterFrom = ({ children, unread }: Kids & { unread?: boolean }) => <span class="i-mail-from" data-unread={unread || undefined}>{unread && <span class="i-sr">Unread: </span>}{children}</span>;
/** A small mark that says what something is, with the glyph for it. */
export const Mark = ({ glyph, label, children, warn }: Kids & { glyph: GlyphName; label?: string; warn?: boolean }) => <span class="i-mail-mark" data-warn={warn || undefined}><Source><Glyph name={glyph} label={label} />{children}</Source></span>;
/** The end of a row: when, over what can be done about it. */
export const RowEnd = ({ time, dateTime, children }: Kids & { time: string; dateTime: string }) => <span class="i-mail-end"><time dateTime={dateTime}>{time}</time>{children && <span>{children}</span>}</span>;
/** What can be done with the open item, beside its Back button. */
export const ToolBar = ({ children, label }: Kids & { label: string }) => <div class="i-mail-bar" role="group" aria-label={label}>{children}</div>;
/* ---- who it's to ---- */
export interface Token { key: string; name: string; title?: string; bad?: boolean }
export interface TokenOption { key: string; name: string; detail?: string }
/** People, typed or picked, each one taken out by its own button or by Backspace. `onAdd` is given whatever was typed. */
export function Tokens({ label, tokens, value, onInput, onAdd, onRemove, options, onPick, error, end, autoFocus }: { label: string; tokens: Token[]; value: string; onInput: (v: string) => void; onAdd: (v: string) => void; onRemove: (key: string) => void; options: TokenOption[]; onPick: (key: string) => void; error?: string; end?: ComponentChildren; autoFocus?: boolean }) {
  const id = useId(), input = useRef<HTMLInputElement>(null), [on, setOn] = useState(0), [open, setOpen] = useState(false), shown = open && options.length > 0, now = Math.min(on, options.length - 1);
  const add = () => { if (value.trim()) onAdd(value); setOpen(false); }, pick = (k: string) => { onPick(k); setOn(0); setOpen(false); input.current?.focus(); };
  const key = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    if (shown && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setOn((now + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length); }
    else if (e.key === 'Escape' && shown) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'Enter' || ((e.key === ',' || e.key === ';') && value.trim())) { e.preventDefault(); if (shown && e.key === 'Enter' && value.trim()) pick(options[now]!.key); else add(); }
    else if (e.key === 'Backspace' && !value && tokens.length) { e.preventDefault(); onRemove(tokens[tokens.length - 1]!.key); }
  };
  return <div class="i-field i-mail-to" data-bad={!!error || undefined}><label id={`${id}n`} onClick={() => input.current?.focus()}>{label}</label>
    <div class="i-in" onClick={(e) => { if (e.target === e.currentTarget) input.current?.focus(); }}>{tokens.map((t) => <span class="i-mail-token" key={t.key} data-bad={t.bad || undefined} title={t.title}><span>{t.name}</span><button type="button" aria-label={`Take out ${t.name}`} onClick={() => { onRemove(t.key); input.current?.focus(); }}><Glyph name="close" /></button></span>)}
      <input id={id} ref={input} value={value} type="text" aria-labelledby={`${id}n`} inputMode="email" autoComplete="off" autoCapitalize="off" spellcheck={false} autoFocus={autoFocus} role="combobox" aria-autocomplete="list" aria-expanded={shown} aria-controls={`${id}l`} aria-activedescendant={shown ? `${id}o${now}` : undefined} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}e` : undefined}
        onInput={(e) => { const v = e.currentTarget.value; setOpen(true); setOn(0); if (/[,;\n]\s*\S*@|@\S+[,;\n]/.test(v)) onAdd(v); else onInput(v); }} onPaste={(e) => { const t = e.clipboardData?.getData('text/plain') ?? ''; if (/[,;\n<]/.test(t.trim())) { e.preventDefault(); onAdd(t); } }} onKeyDown={key} onBlur={add} />{end}</div>
    <div class="i-pop i-mail-options" role="listbox" id={`${id}l`} aria-label={`${label}: people you know`} hidden={!shown}>{options.map((o, i) => <div key={o.key} id={`${id}o${i}`} role="option" aria-selected={i === now} onPointerDown={(e) => { e.preventDefault(); }} onClick={() => pick(o.key)}><b>{o.name}</b>{o.detail && <span><Address>{o.detail}</Address></span>}</div>)}</div>
    {error && <p class="i-err" id={`${id}e`} role="alert">{error}</p>}</div>;
}

/* ---- writing ---- */
/** (in a template nothing runs, loads or is styled) */
const read = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
/** A letter being written: where a note is written, with fewer tools, over it. `html` is what it begins with and is only read
 *  once; `onInput` hears the formatting, tidied, and the same as plain words. What's pasted keeps its bold, links and lists. */
export function Editor({ label, html, writer, onInput, onFiles, onLink, onSend }: { label: string; html: string; writer: { current: Writer | null }; onInput: (html: string, text: string) => void; onFiles?: (files: File[]) => void; /** asks where a link goes: `writer` puts it in */ onLink: (at: Marks | null) => void; /** Control or Command with Enter */ onSend?: () => void }) {
  const [marks, setMarks] = useState<Marks | null>(null), begun = useRef<string | null>(null); begun.current ??= tidy(read(html)); const go = (what: Writing) => () => writer.current?.go(what), quoted = marks?.block === 'quote';
  return <div class="i-mail-editor" onKeyDown={(e) => { if (onSend && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSend(); } }}>
    <Tools top label="Formatting" all={[{ label: 'Bold', letter: 'bold', on: marks?.bold, onPick: go('bold') }, { label: 'Italic', letter: 'italic', on: marks?.italic, onPick: go('italic') }, { label: 'List', glyph: 'list', on: marks?.block === 'bullets', onPick: go('bullets') }, { label: 'Quote', glyph: 'quote', on: quoted, onPick: go(quoted ? 'text' : 'quote') }, { label: marks?.link ? 'Change the link' : 'Link', glyph: 'link', on: !!marks?.link, onPick: () => onLink(marks) }]} />
    <div class="i-in i-mail-write"><WriteArea label={label} html={begun.current} writer={writer} onMarks={setMarks} onInput={(raw) => { const now = read(raw); onInput(tidy(now), wordsOf(now)); }} onFiles={onFiles} onKey={(_, at) => onLink(at)}
      onPaste={(from) => from.html ? tidy(read(from.html)) : from.text.trim().split(/\r?\n/).map((l) => `<p>${safe(l) || '<br>'}</p>`).join('')} /></div></div>;
}
/** The foot of something being written: what sends it, and how it's been kept. */
export const WriteFoot = ({ children, note }: Kids & { note?: ComponentChildren }) => <div class="i-mail-foot"><div class="i-line">{children}</div>{note && <p aria-live="polite">{note}</p>}</div>;
