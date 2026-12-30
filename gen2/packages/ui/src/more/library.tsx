// What the Library, a note and a list need: somewhere to write, things to tick and put in order, a bar of tools that keeps
// its place over a phone's keyboard, dropping files on a page, and moving through what was found with the arrow keys.
import type { ComponentChildren, TargetedKeyboardEvent, TargetedPointerEvent } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Check, Label, RoundButton } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { Row, Thing, type MenuItem } from '../patterns.tsx';

type Kids = { children?: ComponentChildren };
const mod = (e: KeyboardEvent) => (e.ctrlKey || e.metaKey) && !e.altKey;
const typing = (e: EventTarget | null) => e instanceof Element && !!e.closest('input, textarea, select, [contenteditable="true"], dialog');

/* ---- the page a note is on ---- */
/** Tells what's written on how much of the window a keyboard lies over (an iPhone's lies over the page instead of making it shorter): `--keys`. */
export function overKeys(el: HTMLElement): () => void {
  const vv = globalThis.visualViewport, size = () => el.style.setProperty('--keys', `${vv && vv.scale === 1 ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0}px`);
  size(); vv?.addEventListener('resize', size); vv?.addEventListener('scroll', size); return () => { vv?.removeEventListener('resize', size); vv?.removeEventListener('scroll', size); };
}
/** A note, or a list, being written. Going back and forward a step is the page's own, whatever has the cursor. */
export function NotePage({ children, onBack, onOn, label, bar }: Kids & { label: string; /** how it stands, and what can be done with it: on the same line as Back, where there's one */ bar?: ComponentChildren; onBack: () => void; onOn: () => void }) {
  const ref = useRef<HTMLElement>(null), go = useRef({ onBack, onOn }); go.current = { onBack, onOn };
  useEffect(() => {
    const el = ref.current!, off = overKeys(el);
    const before = (e: Event) => { const t = (e as InputEvent).inputType; if (t !== 'historyUndo' && t !== 'historyRedo') return; e.preventDefault(); if (t === 'historyUndo') go.current.onBack(); else go.current.onOn(); };
    el.addEventListener('beforeinput', before, true); return () => { off(); el.removeEventListener('beforeinput', before, true); };
  }, []);
  return <article class="i-library-note" ref={ref} aria-label={label} onKeyDown={(e) => { if (!mod(e) || (e.target as Element).closest('dialog')) return; const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); if (e.shiftKey) go.current.onOn(); else go.current.onBack(); } else if (k === 'y') { e.preventDefault(); go.current.onOn(); } }}>{bar && <div class="i-library-head">{bar}</div>}{children}</article>;
}
/** The name of a note or a list, written where it's read. Enter goes on to what's in it. */
export function NameField({ label, value, placeholder, onInput, onEnter, autoFocus, maxLength = 500 }: { label: string; value: string; placeholder?: string; onInput: (v: string) => void; onEnter?: () => void; autoFocus?: boolean; maxLength?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null); useEffect(() => { if (autoFocus) ref.current!.focus(); }, []);
  return <textarea class="i-library-name" ref={ref} rows={1} aria-label={label} placeholder={placeholder} value={value} maxLength={maxLength} autoComplete="off" onInput={(e) => { const v = e.currentTarget.value, one = v.replace(/\s*\n\s*/g, ' '); if (one !== v) e.currentTarget.value = one; onInput(one); }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); onEnter?.(); } }} />;
}

/* ---- writing ---- */
export type Writing = 'bold' | 'italic' | 'heading' | 'small-heading' | 'text' | 'quote' | 'bullets' | 'numbers' | 'link' | 'unlink' | 'insert';
/** What's round the cursor. */
export interface Marks { bold: boolean; italic: boolean; block: 'heading' | 'small-heading' | 'text' | 'quote' | 'bullets' | 'numbers'; link: string | null; /** a picture that's been chosen: which one, counting from the top */ picture: number | null; words: string }
/** A line of what's written, and how many characters along it. */
export interface Cursor { line: number; at: number }
export interface Writer { set(html: string, at?: Cursor | null): void; at(): Cursor | null; focus(end?: boolean): void; go(what: Writing, value?: string): void; /** part way through a character that takes several keys: nothing may be put in now */ busy(): boolean; /** says what's in a picture, or takes it out */ picture(n: number, alt: string | null): void }
const SAYS: Partial<Record<Writing, [string, string?]>> = { bold: ['bold'], italic: ['italic'], heading: ['formatBlock', '<h2>'], 'small-heading': ['formatBlock', '<h3>'], text: ['formatBlock', '<p>'], quote: ['formatBlock', '<blockquote>'], bullets: ['insertUnorderedList'], numbers: ['insertOrderedList'], unlink: ['unlink'] };
const LINE = /^(P|DIV|H[1-6]|BLOCKQUOTE|PRE|LI|HR)$/, LIST = /^(UL|OL)$/;
/** The lines there are now, each as the element that holds it: a paragraph, a heading, or one thing in a list. */
function linesIn(root: Element): Element[] {
  const out: Element[] = []; for (const e of root.children) if (LIST.test(e.tagName)) out.push(...[...e.children].filter((x) => x.tagName === 'LI')); else if (LINE.test(e.tagName)) { const inner = [...e.children].some((x) => LINE.test(x.tagName) || LIST.test(x.tagName)) ? linesIn(e) : []; if (inner.length) out.push(...inner); else out.push(e); } return out;
}
const length = (r: Range) => r.toString().length + r.cloneContents().querySelectorAll('br').length;
function placeOf(root: Element): Cursor | null {
  const s = getSelection(); if (!s?.focusNode || !root.contains(s.focusNode)) return null; const all = linesIn(root), line = all.findIndex((e) => e.contains(s.focusNode)); if (line < 0) return { line: 0, at: 0 };
  const r = document.createRange(); r.setStart(all[line]!, 0); r.setEnd(s.focusNode, s.focusOffset); return { line, at: length(r) };
}
function goTo(root: Element, p: Cursor) {
  const all = linesIn(root), el = all[Math.min(p.line, all.length - 1)] ?? root, r = document.createRange(); let left = p.at; r.selectNodeContents(el); r.collapse(false);
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (n instanceof Text) { if (n.length >= left) { r.setStart(n, left); r.collapse(true); break; } left -= n.length; } else if ((n as Element).tagName === 'BR') { if (!left) { r.setStartBefore(n); r.collapse(true); break; } left--; } }
  const s = getSelection()!; s.removeAllRanges(); s.addRange(r);
}
const same = (a: Marks | null, b: Marks) => !!a && (Object.keys(b) as (keyof Marks)[]).every((k) => a[k] === b[k]);
/** Where a note is written. It keeps its own words while it's open: `html` is what it begins with, which has to be clean, and
 *  `writer` puts anything else in. What it gives back is a browser's own HTML, to be cleaned before it's kept. */
export function WriteArea({ label, html, placeholder, writer, onInput, onMarks, onPaste, onFiles, onKey }: {
  label: string; html: string; placeholder?: string; writer: { current: Writer | null }; onInput: (html: string, run: string) => void; onMarks?: (m: Marks) => void;
  /** something pasted or dropped, as clean HTML; '' puts in nothing */ onPaste: (from: { html: string; text: string }) => string; onFiles?: (files: File[]) => void; /** ⌘K, with what's chosen as it's pressed: the last `onMarks` may not have been drawn yet */ onKey?: (key: 'link', at: Marks | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null), range = useRef<Range | null>(null), /** where the cursor was when it went elsewhere: a browser forgets, once a sheet has been open */ left = useRef<Range | null>(null), composing = useRef(false), had = useRef<Marks | null>(null), hear = useRef({ onInput, onMarks, onPaste, onFiles, onKey }); hear.current = { onInput, onMarks, onPaste, onFiles, onKey };
  const bare = () => { const el = ref.current!; el.toggleAttribute('data-bare', !el.textContent && !el.querySelector('img, li, hr, h2, h3, blockquote') && el.children.length < 2); };
  /** (an empty page still needs a paragraph to write in, or a browser writes straight on to it) */
  const floor = () => { const el = ref.current!; if (!el.firstElementChild) { el.innerHTML = '<p><br></p>'; if (document.activeElement === el) goTo(el, { line: 0, at: 0 }); } };
  const told = (run: string) => { bare(); hear.current.onInput(ref.current!.innerHTML, run); };
  const state = (n: Writing) => { try { return document.queryCommandState(SAYS[n]![0]); } catch { return false; } };
  const marks = () => {
    const el = ref.current!, s = getSelection(); if (document.activeElement !== el || !s?.rangeCount || !el.contains(s.anchorNode) || !el.contains(s.focusNode)) return; range.current = s.getRangeAt(0).cloneRange(); if (!hear.current.onMarks) return;
    const from = s.focusNode instanceof Element ? s.focusNode : s.focusNode!.parentElement!, up = (q: string) => { const x = from.closest(q); return x && el.contains(x) && x !== el ? x : null; }, r = range.current, one = r.startContainer === r.endContainer && r.endOffset - r.startOffset === 1 ? r.startContainer.childNodes[r.startOffset] : null, list = up('ul, ol');
    const m: Marks = { bold: state('bold'), italic: state('italic'), block: list ? list.tagName === 'UL' ? 'bullets' : 'numbers' : up('h1, h2') ? 'heading' : up('h3, h4, h5, h6') ? 'small-heading' : up('blockquote') ? 'quote' : 'text', link: up('a')?.getAttribute('href') ?? null, picture: one instanceof HTMLImageElement ? [...el.querySelectorAll('img')].indexOf(one) : null, words: s.toString().slice(0, 200) };
    if (!same(had.current, m)) { had.current = m; hear.current.onMarks(m); }
  };
  useLayoutEffect(() => {
    const el = ref.current!; el.innerHTML = html; floor(); bare(); try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, 'false'); } catch { /* not every browser has a say in it */ }
    // (what was chosen when the cursor left; while it's here, only the browser knows where it is)
    const back = () => { const s = getSelection()!; if (document.activeElement === el && s.rangeCount && el.contains(s.anchorNode) && el.contains(s.focusNode)) return; if (range.current && el.contains(range.current.startContainer)) { el.focus({ preventScroll: true }); s.removeAllRanges(); s.addRange(range.current); } else { el.focus({ preventScroll: true }); if (!s.focusNode || !el.contains(s.focusNode)) goTo(el, { line: 1e9, at: 1e9 }); } };
    writer.current = {
      busy: () => composing.current, at: () => placeOf(el),
      set(next, at) { const on = document.activeElement === el; el.innerHTML = next; range.current = null; if (!el.firstElementChild) el.innerHTML = '<p><br></p>'; bare(); if (at && on) { goTo(el, at); marks(); } },
      focus(end) { el.focus(); goTo(el, end ? { line: 1e9, at: 1e9 } : { line: 0, at: 0 }); marks(); },
      go(what, value = '') {
        back(); const s = getSelection()!; if (what === 'insert') { if (value) document.execCommand('insertHTML', false, value); }
        else if (what === 'link') {
          const a = (s.focusNode instanceof Element ? s.focusNode : s.focusNode?.parentElement)?.closest('a'); if (a && el.contains(a)) { const r = document.createRange(); r.selectNodeContents(a); s.removeAllRanges(); s.addRange(r); }
          if (!s.toString().trim()) { s.collapseToStart(); const x = document.createElement('a'); x.href = value; x.textContent = value.replace(/^(https?:\/\/|mailto:|tel:)/i, '').replace(/\/$/, ''); document.execCommand('insertHTML', false, `${x.outerHTML}&nbsp;`); } else document.execCommand('createLink', false, value);
        } else {
          const [say, arg] = SAYS[what]!, was = had.current?.block; if (what === 'unlink' && s.isCollapsed) { const a = (s.focusNode instanceof Element ? s.focusNode : s.focusNode?.parentElement)?.closest('a'); if (a) { const r = document.createRange(); r.selectNodeContents(a); s.removeAllRanges(); s.addRange(r); } }
          // (a list has to be left before it can be a heading)
          if (say === 'formatBlock' && (was === 'bullets' || was === 'numbers')) document.execCommand(was === 'bullets' ? 'insertUnorderedList' : 'insertOrderedList'); if (!(what === 'text' && was !== 'heading' && was !== 'small-heading' && was !== 'quote')) document.execCommand(say, false, arg);
        }
        floor(); marks(); told('');
      },
      picture(n, alt) { const x = el.querySelectorAll('img')[n]; if (!x) return; if (alt === null) x.remove(); else x.alt = alt; floor(); had.current = null; told(''); },
    };
    document.addEventListener('selectionchange', marks); return () => { document.removeEventListener('selectionchange', marks); writer.current = null; };
  }, []);
  /** Keeps the line being written clear of the tools at the foot of the page. */
  const seen = () => { const s = getSelection(), el = ref.current!, bar = el.closest('.i-library-note')?.querySelector('.i-library-tools')?.getBoundingClientRect(); if (!s?.rangeCount || !bar) return; let r = s.getRangeAt(0).getBoundingClientRect(); if (!r.height) r = ((s.focusNode instanceof Element ? s.focusNode : s.focusNode?.parentElement) ?? el).getBoundingClientRect(); const over = r.bottom + 12 - bar.top; if (over > 0 && over < innerHeight) (el.closest('.i-pane') ?? el.closest('.i-list') ?? document.scrollingElement!).scrollBy(0, over); };
  const put = (d: DataTransfer | null, e: Event) => {
    if (!d) return; e.preventDefault(); const files = [...d.files]; if (files.length && hear.current.onFiles && !d.types.includes('text/html')) { hear.current.onFiles(files); return; }
    const clean = hear.current.onPaste({ html: d.getData('text/html'), text: d.getData('text/plain') }); if (!clean) return;
    // (one line goes into the line it's put in; more than one stands by itself)
    const one = /^<p>((?:(?!<\/?p>).)*)<\/p>$/s.exec(clean); document.execCommand('insertHTML', false, one ? one[1]! : clean);
  };
  return <div class="i-prose i-library-write" ref={ref} contentEditable role="textbox" aria-multiline="true" aria-label={label} data-hint={placeholder} spellcheck autocapitalize="sentences"
    onInput={(e) => { floor(); const t = (e as unknown as InputEvent).inputType ?? ''; told(/^insertText|^insertComposition/.test(t) ? 'type' : /^delete/.test(t) ? 'delete' : ''); requestAnimationFrame(() => { if (ref.current) seen(); }); }}
    onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; told('type'); }} onBlur={() => { left.current = range.current; }} onFocus={() => { floor(); const r = left.current; left.current = null; if (r && ref.current!.contains(r.startContainer)) { const s = getSelection()!; s.removeAllRanges(); s.addRange(r); } }}
    onPaste={(e) => put(e.clipboardData, e)} onDrop={(e) => { const d = e.dataTransfer; e.stopPropagation(); if (d?.types.includes('Files')) { put(d, e); return; } const r = document.caretRangeFromPoint?.(e.clientX, e.clientY); if (r && !range.current?.toString()) { const s = getSelection()!; s.removeAllRanges(); s.addRange(r); put(d, e); } else e.preventDefault(); }}
    onClick={(e) => { const t = e.target as Element, a = t.closest('a'); if (t instanceof HTMLImageElement) { const r = document.createRange(), s = getSelection()!; r.selectNode(t); s.removeAllRanges(); s.addRange(r); } else if (a && (e.metaKey || e.ctrlKey)) { e.preventDefault(); window.open(a.href, '_blank', 'noopener,noreferrer'); } else if (a) e.preventDefault(); }}
    onKeyDown={(e) => {
      if (mod(e) && e.key.toLowerCase() === 'k') { e.preventDefault(); marks(); hear.current.onKey?.('link', had.current); return; }
      // (what people type to begin a list or a heading)
      if (e.key !== ' ' || e.isComposing || composing.current) return; const el = ref.current!, p = placeOf(el), line = p && linesIn(el)[p.line], start = line && line.tagName === 'P' && line.textContent!.length === p.at ? line.textContent! : '', what = ({ '-': 'bullets', '*': 'bullets', '1.': 'numbers', '#': 'heading', '##': 'small-heading' } as Record<string, Writing>)[start]; if (!what) return;
      e.preventDefault(); const r = document.createRange(), s = getSelection()!; r.selectNodeContents(line!); s.removeAllRanges(); s.addRange(r); document.execCommand('delete'); writer.current!.go(what);
    }} />;
}

/* ---- a bar of tools ---- */
export interface Tool { label: string; glyph?: GlyphName; /** drawn as a letter in its own style, when there's no glyph */ letter?: 'bold' | 'italic' | 'style'; on?: boolean | undefined; disabled?: boolean; onPick?: () => void; items?: MenuItem[]; /** chooses pictures or files */ files?: { accept?: string; onPick: (files: File[]) => void } }
/** Tools for what's being written, at the foot of the page and over a phone's keyboard. One stop for Tab; the arrow keys go along it. */
export function Tools({ label, all, top, bar }: { label: string; all: Tool[]; /** over what's being written, not at the foot of the page */ top?: boolean; /** in a bar of its own */ bar?: boolean }) {
  const box = useRef<HTMLDivElement>(null), [at, set] = useState(0), [open, setOpen] = useState(-1), input = useRef<HTMLInputElement>(null), pick = useRef<((f: File[]) => void) | null>(null), id = useId();
  const buttons = () => [...box.current!.querySelectorAll<HTMLElement>(':scope > div > .i-library-tool')], shut = (back = true) => { if (back) buttons()[open]?.focus(); setOpen(-1); };
  useLayoutEffect(() => { if (open < 0) return; (box.current!.querySelector('.i-pop [aria-checked="true"], .i-pop button') as HTMLElement | null)?.focus(); const away = (e: Event) => { if (!box.current!.contains(e.target as Node)) setOpen(-1); }; document.addEventListener('pointerdown', away); return () => document.removeEventListener('pointerdown', away); }, [open]);
  const step = (e: TargetedKeyboardEvent<HTMLDivElement>) => {
    if (open >= 0) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return shut(); } const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const some = [...box.current!.querySelectorAll<HTMLElement>('.i-pop button')]; some[(some.indexOf(document.activeElement as HTMLElement) + d + some.length) % some.length]?.focus(); return; }
    const some = buttons(), to = ({ ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: some.length - 1 } as Record<string, number>)[e.key]; if (to === undefined) return; e.preventDefault(); const n = (to + some.length) % some.length; set(n); some[n]!.focus();
  };
  return <div class="i-library-tools" data-top={top || undefined} data-bar={bar || undefined} role="toolbar" aria-label={label} ref={box} onKeyDown={step}>{all.map((t, i) => <div class="i-anchor" key={t.label}>
    <button type="button" class="i-library-tool" aria-label={t.label} title={t.label} aria-pressed={t.items || t.files ? undefined : !!t.on} aria-haspopup={t.items && 'menu'} aria-expanded={t.items && open === i} aria-controls={t.items && open === i ? `${id}m` : undefined} disabled={t.disabled} tabIndex={i === Math.min(at, all.length - 1) ? 0 : -1} data-letter={t.letter}
      // (a press here mustn't take the cursor out of what's being written, or a phone's keyboard goes away)
      onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => { set(i); if (t.items) setOpen(open === i ? -1 : i); else if (t.files) { pick.current = t.files.onPick; input.current!.accept = t.files.accept ?? ''; input.current!.click(); } else t.onPick?.(); }}>{t.glyph ? <Glyph name={t.glyph} /> : <span aria-hidden="true">{t.letter === 'bold' ? 'B' : t.letter === 'italic' ? 'I' : 'Aa'}</span>}</button>
    {t.items && open === i && <div class="i-pop i-library-up" role="menu" id={`${id}m`} aria-label={t.label}>{t.items.map((m) => <button type="button" role={m.on === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={m.on} key={m.label} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => { shut(); m.onPick?.(); }}>{m.glyph && <Glyph name={m.glyph} />}{m.label}</button>)}</div>}</div>)}
    {all.some((t) => t.files) && <input type="file" hidden multiple ref={input} onChange={(e) => { const some = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''; if (some.length) pick.current?.(some); }} />}</div>;
}

/* ---- things to tick ---- */
export interface TickLine { id: string; text: string; done: boolean }
/** Which line should have the cursor next. `end`: after its last letter. Give a new object each time. */
export interface TickFocus { id: string | null; /** its handle, after moving it with the keys */ grip?: boolean }
export interface TicksProps { label: string; all: TickLine[]; focus?: TickFocus | null; onTick: (id: string, done: boolean) => void; onText: (id: string, text: string) => void; /** after this one, or at the end when it's null */ onAdd: (after: string | null, lines: string[]) => void; onRemove: (id: string) => void; /** it was left with nothing written in it */ onEmpty: (id: string) => void; onMove: (id: string, to: number) => void; onClear: () => void; /** what's being written to add */ adding: string; onAdding: (v: string) => void; split: (text: string) => string[] }
export function Ticks({ label, all, focus, onTick, onText, onAdd, onRemove, onEmpty, onMove, onClear, adding, onAdding, split }: TicksProps) {
  const box = useRef<HTMLDivElement>(null), left = all.filter((c) => !c.done), done = all.filter((c) => c.done), [said, say] = useState(''), drag = useRef<{ id: string; from: number; to: number; y: number; at: number; tops: { top: number; h: number }[]; pane: Element } | null>(null), [held, hold] = useState<string | null>(null);
  useLayoutEffect(() => { if (!focus) return; const row = focus.id === null ? null : box.current!.querySelector(`[data-tick="${CSS.escape(focus.id)}"]`), el = focus.id === null ? box.current!.querySelector<HTMLElement>('[data-add] textarea') : row?.querySelector<HTMLElement>(focus.grip ? '.i-library-grip' : 'textarea'); if (!el) return; el.focus(); if (el instanceof HTMLTextAreaElement) el.setSelectionRange(el.value.length, el.value.length); }, [focus]);
  const move = (id: string, to: number) => { const n = Math.max(0, Math.min(left.length - 1, to)), it = left.find((c) => c.id === id)!; if (left[n]?.id === id) return; onMove(id, n); say(`${it.text || 'Nothing written'}, now ${n + 1} of ${left.length}`); };
  const rows = () => [...box.current!.querySelectorAll<HTMLElement>('[data-tick][data-left]')];
  const down = (e: TargetedPointerEvent<HTMLButtonElement>, id: string, i: number) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const pane = e.currentTarget.closest('.i-pane, .i-list') ?? document.scrollingElement!; drag.current = { id, from: i, to: i, y: e.clientY, at: pane.scrollTop, pane, tops: rows().map((r) => { const b = r.getBoundingClientRect(); return { top: b.top, h: b.height }; }) }; };
  const over = (e: TargetedPointerEvent<HTMLButtonElement>) => {
    const d = drag.current; if (!d) return; const edge = 60; if (e.clientY < edge) d.pane.scrollBy(0, -12); else if (e.clientY > innerHeight - edge) d.pane.scrollBy(0, 12); const by = e.clientY - d.y + d.pane.scrollTop - d.at; if (!held && Math.abs(by) < 4) return; if (!held) hold(d.id);
    const me = d.tops[d.from]!, mid = me.top + me.h / 2 + by; let to = 0; d.tops.forEach((r, i) => { if (i !== d.from && mid > r.top + r.h / 2) to++; }); d.to = to; rows().forEach((r, i) => { r.style.translate = i === d.from ? `0 ${by}px` : i > d.from && i <= to ? `0 ${-me.h}px` : i < d.from && i >= to ? `0 ${me.h}px` : ''; });
  };
  const up = (keep: boolean) => { const d = drag.current; drag.current = null; for (const r of rows()) r.style.translate = ''; hold(null); if (d && keep && d.to !== d.from) move(d.id, d.to); };
  const keys = (e: TargetedKeyboardEvent<HTMLTextAreaElement>, c: TickLine, i: number) => {
    const el = e.currentTarget, start = el.selectionStart === 0 && el.selectionEnd === 0, end = el.selectionStart === el.value.length; if (e.isComposing) return;
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); move(c.id, i + (e.key === 'ArrowUp' ? -1 : 1)); requestAnimationFrame(() => el.focus()); return; }
    if (e.key === 'Enter') { e.preventDefault(); if (el.value.trim()) onAdd(c.id, ['']); else box.current!.querySelector<HTMLElement>('[data-add] textarea')?.focus(); } else if (e.key === 'Backspace' && !el.value) { e.preventDefault(); onRemove(c.id); }
    else if ((e.key === 'ArrowUp' && start) || (e.key === 'ArrowDown' && end)) { const some = [...box.current!.querySelectorAll<HTMLTextAreaElement>('textarea')], to = some[some.indexOf(el) + (e.key === 'ArrowUp' ? -1 : 1)]; if (to) { e.preventDefault(); to.focus(); } }
  };
  const paste = (e: ClipboardEvent, after: string | null) => { const text = e.clipboardData?.getData('text/plain') ?? '', lines = split(text); if (!/\n/.test(text.trim()) || lines.length < 2) return; e.preventDefault(); onAdd(after, lines); };
  // (several lines put in at once some other way than by pasting, as a phone's own keyboard may)
  const several = (el: HTMLTextAreaElement) => { const lines = /\n/.test(el.value.trim()) ? split(el.value) : []; return lines.length > 1 ? lines : null; };
  // (emptied here and now, so that leaving it straight after doesn't add it again)
  const add = (el: HTMLTextAreaElement) => { const t = el.value.trim(); if (!t) return; el.value = ''; onAdding(''); onAdd(null, [t]); };
  const line = (c: TickLine, i: number) => <li class="i-library-tick" key={c.id} data-tick={c.id} data-left={c.done ? undefined : true} data-held={held === c.id || undefined}>
    {!c.done && <button type="button" class="i-library-grip" aria-label={`Move ${c.text || 'this'}, ${i + 1} of ${left.length}`} onPointerDown={(e) => down(e, c.id, i)} onPointerMove={over} onPointerUp={() => up(true)} onPointerCancel={() => up(false)} onKeyDown={(e) => { const to = ({ ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: left.length - 1 } as Record<string, number>)[e.key]; if (to === undefined) return; e.preventDefault(); move(c.id, to); }}><Glyph name="grip" /></button>}
    <Check label={c.text || 'Nothing written yet'} on={c.done} onChange={(v) => onTick(c.id, v)} />
    <textarea rows={1} aria-label={c.done ? `Done: ${c.text}` : `Change ${c.text || 'this'}`} value={c.text} maxLength={500} onInput={(e) => { const lines = several(e.currentTarget); onText(c.id, lines ? lines[0]! : e.currentTarget.value); if (lines) onAdd(c.id, lines.slice(1)); }} onBlur={() => { if (!c.text.trim()) onEmpty(c.id); }} onKeyDown={(e) => keys(e, c, i)} onPaste={(e) => paste(e, c.id)} />
    <RoundButton glyph="close" kind="plain" label={`Take out ${c.text || 'this'}`} onClick={() => onRemove(c.id)} /></li>;
  return <div class="i-library-ticks" ref={box}><ul aria-label={label}>{left.map(line)}
    <li class="i-library-tick" data-add="true"><Glyph name="plus" /><textarea rows={1} aria-label="Add something" placeholder="Add something" enterkeyhint="done" value={adding} maxLength={500} onInput={(e) => { const lines = several(e.currentTarget); if (lines) { e.currentTarget.value = ''; onAdding(''); onAdd(null, lines); } else onAdding(e.currentTarget.value.replace(/\n/g, ' ')); }} onBlur={(e) => add(e.currentTarget)} onPaste={(e) => paste(e, null)} onKeyDown={(e) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); add(e.currentTarget); } else if (e.key === 'ArrowUp' && !e.currentTarget.selectionStart) { const some = [...box.current!.querySelectorAll<HTMLTextAreaElement>('textarea')], to = some[some.indexOf(e.currentTarget) - 1]; if (to) { e.preventDefault(); to.focus(); } } }} /></li></ul>
    {done.length > 0 && <div><Label end={<Button kind="plain" onClick={onClear}>Take out the done ones</Button>}>{`Done, ${done.length}`}</Label><ul aria-label={`${label}, done`} data-done="true">{done.map(line)}</ul></div>}<span class="i-sr" aria-live="polite">{said}</span></div>;
}
/** The same to look at. */
export const TicksRead = ({ label, all }: { label: string; all: TickLine[] }) => <ul class="i-library-read" aria-label={label}>{[...all].sort((a, b) => Number(a.done) - Number(b.done)).map((c) => <li key={c.id} data-done={c.done || undefined}><Glyph name={c.done ? 'check' : 'stop'} label={c.done ? 'Done' : 'To do'} /><span>{c.text}</span></li>)}</ul>;

/* ---- the Library ---- */
/** One thing that's kept: a tile with what it is, or its own small picture; and while several are being chosen, whether it is. */
export function Shelf({ name, detail, end, href, on, glyph, src, pick, sealed, wrap }: { name: string; sealed?: boolean; /** all of its detail, however many lines */ wrap?: boolean; detail?: ComponentChildren; end?: ComponentChildren; href?: string; on?: boolean; glyph: GlyphName; src?: string; pick?: { on: boolean; onChange: (on: boolean) => void; /** why it can't be chosen */ no?: string } }) {
  if (!pick) return <Thing wrap={wrap} glyph={glyph} src={src} title={name} detail={detail} end={end} href={href} on={on} sealed={sealed} />;
  return <Row wrap={wrap} lead={pick.no ? <span class="i-library-nopick" aria-hidden="true" /> : <span class="i-library-pick"><Check label={name} on={pick.on} onChange={pick.onChange} /></span>} title={name} detail={pick.no ?? detail} end={end} on={pick.on} sealed={sealed} />;
}
/** The main button of a file: it's opened, or kept where `save` names it, away from this page. */
export const FileLink = ({ href, save, glyph, children }: Kids & { href: string; save?: string; glyph?: GlyphName }) => <a class="i-btn" data-kind="go" href={href} {...(save === undefined ? { target: '_blank', rel: 'noopener noreferrer' } : { download: save })}>{glyph && <Glyph name={glyph} />}{children}</a>;
/** What to do with what's been chosen, at the foot of the page. */
export function Bar({ label, children, says }: Kids & { label: string; says: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // (however tall it is, and wherever a short list leaves it, a message is over it and not on it: `--bar` is how far up that is. With room for one underneath, it's where it always is)
  useLayoutEffect(() => {
    const at = document.body.style, look = () => { const r = ref.current!.getBoundingClientRect(); if (innerHeight - r.bottom < 240) at.setProperty('--bar', `${Math.round(innerHeight - r.top + 12)}px`); else at.removeProperty('--bar'); }, sizes = new ResizeObserver(look); look();
    for (const e of [ref.current!, document.body, ref.current!.parentElement!]) sizes.observe(e); addEventListener('scroll', look, { capture: true, passive: true }); addEventListener('resize', look); return () => { sizes.disconnect(); removeEventListener('scroll', look, { capture: true }); removeEventListener('resize', look); at.removeProperty('--bar'); };
  }, []);
  return <div class="i-library-bar" role="group" aria-label={label} ref={ref}><span aria-live="polite">{says}</span>{children}</div>;
}
/** Takes files dropped anywhere on what's inside, or pasted while nothing's being written. A folder is taken as what's in it. */
export function DropArea({ children, says, onFiles, off }: Kids & { says: string; onFiles: (files: File[]) => void; off?: boolean }) {
  const [over, set] = useState(false), depth = useRef(0), hear = useRef(onFiles); hear.current = onFiles;
  useEffect(() => { if (off) return; const paste = (e: ClipboardEvent) => { const all = [...e.clipboardData?.files ?? []]; if (!all.length || typing(e.target)) return; e.preventDefault(); hear.current(all); }; document.addEventListener('paste', paste); return () => document.removeEventListener('paste', paste); }, [off]);
  if (off) return <>{children}</>; const has = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
  return <div class="i-library-drop" onDragEnter={(e) => { if (has(e)) { e.preventDefault(); depth.current++; set(true); } }} onDragOver={(e) => { if (has(e)) { e.preventDefault(); e.dataTransfer!.dropEffect = 'copy'; } }} onDragLeave={() => { depth.current = Math.max(0, depth.current - 1); if (!depth.current) set(false); }}
    onDrop={(e) => { if (!has(e)) return; e.preventDefault(); depth.current = 0; set(false); void filesOf(e.dataTransfer!).then((all) => { if (all.length) hear.current(all); }); }}>{children}{over && <div class="i-library-over"><b>{says}</b></div>}</div>;
}
async function filesOf(d: DataTransfer): Promise<File[]> {
  const plain = [...d.files], all = [...d.items].map((i) => i.webkitGetAsEntry?.() ?? null); if (!all.some((x) => x?.isDirectory)) return plain; const out: File[] = [];
  const walk = async (x: FileSystemEntry | null): Promise<void> => {
    if (!x || out.length >= 1000) return; if (x.isFile) { const f = await new Promise<File | null>((ok) => (x as FileSystemFileEntry).file(ok, () => ok(null))); if (f && !f.name.startsWith('.')) out.push(f); return; }
    const r = (x as FileSystemDirectoryEntry).createReader(); for (;;) { const some = await new Promise<FileSystemEntry[]>((ok) => r.readEntries(ok, () => ok([]))); if (!some.length) return; for (const y of some) await walk(y); }
  }; for (const x of all) await walk(x); return out;
}
/** Moves through what's inside with the up and down arrows: from the box that was typed in, down the things it found and back. */
export function Arrows({ children, onEscape }: Kids & { onEscape?: () => void }) {
  return <div class="i-stack" onKeyDown={(e) => {
    if (e.key === 'Escape' && onEscape && !(e.target as Element).closest('dialog')) { e.preventDefault(); onEscape(); (e.currentTarget.querySelector('input') as HTMLElement | null)?.focus(); return; } const d = { ArrowDown: 1, ArrowUp: -1 }[e.key], from = e.target as HTMLElement; if (!d || e.altKey || mod(e) || !from.matches('input, .i-open')) return;
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('input[type="search"], .i-li .i-open')], to = all[all.indexOf(from) + d]; if (!to) return; e.preventDefault(); to.focus(); to.closest('.i-li')?.scrollIntoView({ block: 'nearest' });
  }}>{children}</div>;
}
