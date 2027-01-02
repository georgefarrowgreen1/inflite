// Reads any page or sheet of InFlite's as a paper, for the iPhone app to draw: every page is made of @inflite/ui's parts, so what's on it can be read off it.
// It's for whatever has no maker of its own (pages.ts). What it finds: the words, the rows, what's typed in, what's pressed; and a picture that's drawn
// here is said as its shapes and words, so that it's drawn there too. What it can't read is one line in its place (unread.ts), and counted; for an app from before those, `lost` has the web page show.
import { pathOf, wayOf } from './path.ts';
import { chartOf, done, mapped } from './chart.ts';
import { ENGINE, enginePart, setsOff, type Tools } from './engine.ts';
import { rest8 } from './here.ts';
import { linesOf, wrote } from './lines.ts';
import type { Does } from './made.ts';
import type { Act, Drawn, Face, Part, Row, Run } from './paper.ts';
import { letterIn } from '@inflite/ui/more/letter-held.ts';
import { LINK, placeOf, wordsOf, type Shown } from './letter-words.ts';
import { openOut } from './out.ts';
import { NOTES, inside, noted } from './tidy.ts';
import { deep14 } from './here.ts';
import { framedIn, wholeIn } from './whole.ts';
import { SAYS, keptBack, plays, unkept } from './unread.ts';

/** `parts` and what each thing in them does. `lost`: what couldn't be read, by what it is. */
export interface Read { title: string; says?: string; parts: Part[]; acts: Act[]; does: Does; waiting: boolean; lost: string[] }
export interface Eyes { /** the name of a glyph, by its drawing */ glyph: (inner: string) => string | undefined; /** a picture's on its way to the app, by this key */ pic: (img: HTMLImageElement) => string | undefined; /** and a flat drawing, as a picture */ draws?: (c: HTMLCanvasElement) => string | undefined; /** a picture by its address, and not on the page */ drew?: (src: string) => string | undefined; /** how a film looks just now */ still?: (v: HTMLVideoElement) => string | undefined; /** for the app that was built from the ground up */ whole?: boolean; /** who's in a space, by its id, where that's known */ who?: (space: string) => { faces: Face[]; names: string } | undefined }

const WRITES = '.i-library-write[contenteditable]', STYLES = /^(Style|Text style|Bold|Italic|Link|Change the link|Bulleted list|Numbered list|Quote|Heading|Small heading)$/;
const LOST = 'canvas, iframe, video, [contenteditable]:not([contenteditable="false"]), .maplibregl-map', PRESS = 'a[href], button, [role="button"], summary', FIELD = 'input, textarea, select';
const BLOCK = `div, section, article, header, footer, nav, ul, ol, dl, table, form, fieldset, p, h1, h2, h3, h4, figure, details, blockquote, pre, svg, img, ${FIELD}, button, progress`;
const has = (e: Element, c: string) => e.classList.contains(c), tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Nothing of it can be seen. (What's only for a screen reader is said by whatever it belongs to.) */
const unseen = (e: Element) => has(e, 'i-sr') || (e as HTMLElement).offsetWidth === 1 && (e as HTMLElement).offsetHeight === 1 || (e as HTMLElement).hidden || !e.getClientRects().length && getComputedStyle(e).display !== 'contents' || getComputedStyle(e).visibility === 'hidden';
/** What's written in it, as it's seen. */
export function said(e: Node | null | undefined): string {
  if (!e) return ''; let out = '';
  const go = (n: Node) => { for (const c of n.childNodes) { if (c.nodeType === 3) out += c.textContent; else if (c instanceof Element && !(c instanceof SVGElement) && !c.matches('.i-sr, .i-reach-mark') && !(c as HTMLElement).hidden) { const block = c.matches(`${BLOCK}, br, small, dt, dd, li`); if (block) out += ' '; go(c); if (block) out += ' '; } } };
  if (e.nodeType === 3) out = e.textContent ?? ''; else go(e); return tidy(out);
}
/** What it's called: by its label, or its words, or what only a screen reader's told. */
const called = (e: Element): string => { const by = e.getAttribute('aria-labelledby'); return tidy(e.getAttribute('aria-label') ?? (by ? by.split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ') : '')) || said(e) || tidy(e.textContent ?? '') || e.getAttribute('title') || ''; };
const off = (e: Element) => (e as HTMLButtonElement).disabled === true || e.getAttribute('aria-disabled') === 'true';

type Typed = HTMLInputElement | HTMLTextAreaElement;
/** Types something into a field, as if it were typed. */
export function typeIn(e: Typed, value: string): void {
  const list = e.localName === 'select', of = list ? HTMLSelectElement : e instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(of.prototype, 'value')!.set!.call(e, value);
  if (!list) e.dispatchEvent(new InputEvent('input', { bubbles: true, data: null, inputType: 'insertReplacementText' })); if (list || !/^(text|email|url|search|password|tel|textarea)$/.test(e.type)) e.dispatchEvent(new Event('change', { bubbles: true }));
}
/** Return, in a field: whoever listens for it, or the form it's in. */
function enter(e: HTMLElement): void { if (e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }))) (e as HTMLInputElement).form?.requestSubmit(); }
const leave = (e: HTMLElement) => { e.dispatchEvent(new FocusEvent('blur')); e.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); };

/** `#rrggbbaa` of a colour as it's worked out, or nothing for one that isn't there. */
export function inked(c: string | null | undefined, much = 1): string | undefined {
  const color = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)/.exec(c ?? ''), rgb = /^rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[, /]+([\d.]+)(%)?)?\)/.exec(c ?? ''); if (!color && !rgb) return undefined;
  const [r, g, b] = (color ?? rgb!).slice(1, 4).map((x) => Math.round(Math.min(255, Number(x) * (color ? 255 : 1)))) as [number, number, number], raw = (color ?? rgb!)[4], a = Math.max(0, Math.min(1, (raw === undefined ? 1 : Number(raw) / (rgb?.[5] ? 100 : 1)) * much));
  return a < 0.01 ? undefined : `#${[r, g, b, Math.round(a * 255)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

/** What each field was first known by. A line of a list is called after what's written in it: a letter typed while the app still has its last name mustn't be lost, or go to another that's come to be called that. */
const firsts = new WeakMap<Element, { id: string; label: string; value: string }>(), owners = new Map<string, WeakRef<Element>>();
/** `next` gives another name each time. */
function lasting(e: Typed, root: Element, label: string, next: () => string): string {
  const was = firsts.get(e), holds = (name: string, v: string) => !!tidy(v) && name.includes(tidy(v)); if (was && (was.label === label || holds(label, e.value) || holds(was.label, was.value))) { firsts.set(e, { id: was.id, label, value: e.value }); return was.id; }
  if (owners.size > 400) for (const [k, o] of owners) if (!o.deref()?.isConnected) owners.delete(k);
  for (;;) { const id = next(), o = owners.get(id)?.deref(); if (o && o !== e && root.contains(o)) continue; owners.set(id, new WeakRef(e)); firsts.set(e, { id, label, value: e.value }); return id; }
}

/** Reads what's in `root`. */
export function read(root: Element, eyes: Eyes): Read {
  const own = root.matches('dialog') ? null : root.querySelector('.i-title'), does: Does = {}, used = new Map<string, number>(), lost: string[] = [], menus = new Set<Element>(), corner: Act[] = []; let waiting = false, keys = false;
  const id = (kind: string, name: string) => { const k = `${kind}:${tidy(name).slice(0, 60)}`, n = (used.get(k) ?? 0) + 1; used.set(k, n); return n > 1 ? `${k}:${n}` : k; };
  const can = (kind: string, name: string, f: (v?: string) => unknown) => { const it = id(kind, name); does[it] = f; return it; };
  const named: Parameters<typeof wholeIn>[1] = (kind, called_, f, again) => { const k = can(kind, called_, f); if (again) does[`${k}:again`] = again; return k; };
  const glyphOf = (e: Element | null | undefined) => { const g = e?.matches('svg.i-glyph') ? e : e?.querySelector('svg.i-glyph'); return g ? eyes.glyph(g.innerHTML) : undefined; };
  const press = (e: Element) => () => { (e as HTMLElement).click?.(); };
  /** What can't be read: one line where it is, and the rest is there. (Something that's only there to be looked at is nothing to miss.) */
  const miss = (what: string, text: string = SAYS.other, e?: Element): Part[] => { if (eyes.whole && e?.closest('[aria-hidden="true"]')) return []; lost.push(what); return eyes.whole ? [say(text, { quiet: true })] : []; };

  function act(e: Element): Act {
    const label = called(e), kind = e.getAttribute('data-kind'), glyph = glyphOf(e), href = inside(e), pops = e.getAttribute('aria-haspopup') === 'menu';
    return { id: can('press', label, press(e)), label, ...(kind === 'go' || kind === 'sun' ? { kind: 'go' as const } : kind === 'bad' ? { kind: 'danger' as const } : {}), ...(glyph ? { glyph } : {}), ...(href && !pops ? { href } : {}), ...(off(e) ? { off: true } : {}), ...(e.getAttribute('aria-pressed') === 'true' || kind === 'on' ? { on: true } : {}) };
  }
  const flag = (e: HTMLInputElement, kind: string) => ({ id: can(kind, called(e), () => { e.click(); }), on: e.checked, ...(off(e) ? { off: true } : {}) });
  const face = (e: Element, name: string): Pick<Row, 'face' | 'glyph' | 'pic'> => {
    const img = e.querySelector('img'), pic = img ? eyes.pic(img) : undefined, glyph = glyphOf(e); if (has(e, 'i-tile')) return pic ? { pic } : glyph ? { glyph } : {};
    if (glyph && !pic) return { glyph }; const ink = inked(getComputedStyle(e).backgroundColor); const f: Face = { id: name, name: said(e).length > 0 && said(e).length <= 2 ? said(e) : name, ...(pic ? { pic } : {}), ...(ink ? { ink } : {}) }; return { face: f };
  };
  /** One line of a list, whatever it's made of: what it's called, what's under that, what's at its end, and what can be pressed on it. */
  function row(e: Element): Row {
    const lead = e.querySelector(':scope > .i-av, :scope > .i-tile, :scope > .i-orb, :scope > svg.i-glyph, :scope > span > .i-av'), open = e.matches(PRESS) ? e : e.querySelector('.i-open'), tick = e.querySelector<HTMLInputElement>('input.i-check'), turn = e.querySelector<HTMLInputElement>('input.i-sw');
    const main = open && said(open) && !e.matches(PRESS) ? open : e.querySelector('b, strong, .i-li-b > :first-child, dt') ?? undefined, whole = [...texts(e)], title = main && said(main) || (tick || turn ? called(tick ?? turn!) : whole[0]) || called(e);
    const under = e.querySelector('.i-li-b > p, .i-li-b > small, small, .i-checks-b > small'), endAt = e.querySelector(':scope > .i-li-end, :scope > .i-option-value, :scope > .i-checks-end, :scope > label > .i-checks-is, :scope > div > .i-checks-is, dd');
    const presses = [...e.querySelectorAll(PRESS)].filter((x) => x !== open && x !== e && !unseen(x) && !x.closest('.i-later') && !x.parentElement?.closest(`${PRESS}`)), unread = e.querySelector('.i-unread'), sealed = e.querySelector('[aria-label="Sealed"]');
    const at = (x: Element | null) => x ? tidy([...texts(x)].join(' ')) : '', end = [at(endAt), ...[...e.querySelectorAll(':scope > .i-option-mark')].map(at)].filter(Boolean).join(' '), had = new Set([title, at(under), end].filter(Boolean));
    // (and anything else that's written on it goes under its name, so that nothing's lost)
    const rest = whole.filter((t) => !title.includes(t) && ![...had].some((h) => h.includes(t))), detail = [at(under), ...rest].filter((x) => x && x !== title).join(' · '), href = open ? inside(open) : undefined, state = e.querySelector('[data-state]')?.getAttribute('data-state');
    const kind = `row:${tidy(href ?? '') || title}`; return {
      id: id('row', href ?? title), title, ...(detail ? { detail } : {}), ...(end ? { end } : {}), ...(lead ? face(lead, title) : {}), ...(sealed && !end ? { end: 'Sealed' } : {}),
      ...(unread ? { tone: 'unread' as const } : e.querySelector('[data-tone="bad"], [data-bad]') || state === 'stuck' ? { tone: 'late' as const } : e.getAttribute('data-done') !== null && !tick ? { tone: 'past' as const } : {}),
      ...(href ? { href } : open && !off(open) ? { press: can('open', kind, press(open)) } : {}), ...(tick ? { tick: { ...flag(tick, 'tick'), ...(e.closest('.i-checks, .i-today-row') ? { todo: true as const } : {}) } } : {}), ...(turn ? { turn: flag(turn, 'turn') } : {}), ...(e.getAttribute('data-on') !== null || e.getAttribute('aria-current') || e.getAttribute('aria-checked') === 'true' ? { chosen: true } : {}),
      ...(presses.length ? { acts: presses.map(act) } : {}),
    };
  }
  /** Every piece of writing in it that's seen, apart from what's on a button in it. */
  function* texts(e: Element): Generator<string> {
    for (const c of e.childNodes) {
      if (c.nodeType === 3) { const t = tidy(c.textContent ?? ''); if (t) yield t; continue; } if (!(c instanceof Element) || c instanceof SVGElement || unseen(c)) continue;
      if (c.matches('.i-av, .i-tile, .i-later, .i-pop, .i-reach-mark') || !e.matches(PRESS) && c.matches(PRESS) && !has(c, 'i-open') || c.matches(FIELD)) continue;
      if (![...c.children].some((x) => !(x instanceof SVGElement) && x.matches(`${BLOCK}, small, span, b, dt, dd, li, time, i`))) { const t = said(c); if (t) yield t; } else yield* texts(c);
    }
  }
  /** A bit of text as it shows: its spaces are one, and its lines are kept where the page keeps them (an email in plain words). */
  const flat = (n: Node) => { const t = n.textContent ?? '', keeps = t.includes('\n') && n.parentElement && /^(pre|break)/.test(getComputedStyle(n.parentElement).whiteSpace); return keeps ? t.replace(/[^\S\n]+/g, ' ') : t.replace(/\s+/g, ' '); };
  /** Words as they're written: which are bold, which lead somewhere. */
  function runs(e: Element): Run[] {
    const out: Run[] = []; const go = (n: Node, of: Omit<Run, 't'>) => {
      /* (set apart by how they're laid out, where there's no space written between them) */ const apart = n instanceof Element && /flex|grid/.test(getComputedStyle(n).display); for (const c of n.childNodes) {
        const before = out.at(-1); if (apart && before && !/\s$/.test(before.t) && c.nodeType === 1) before.t += ' ';
        if (c.nodeType === 3) { const t = flat(c); if (!t) continue; const last = out.at(-1); if (last && last.b === of.b && last.i === of.i && last.press === of.press && last.href === of.href) last.t += t; else out.push({ t, ...of }); continue; }
        if (!(c instanceof Element) || c instanceof SVGElement || has(c, 'i-sr') || (c as HTMLElement).hidden) continue; if (c.localName === 'br') { out.push({ t: '\n', ...of }); continue; }
        const more = { ...of }; if (c.matches('b, strong')) more.b = true; if (c.matches('i, em')) more.i = true; if (c.matches('code, kbd')) more.code = true; if (c.matches('s, del')) more.gone = true; if (c.matches(PRESS)) { const to = inside(c); if (to) more.href = to; else more.press = can('press', called(c), press(c)); } go(c, more);
      }
    }; go(e, {}); if (out[0]) out[0].t = out[0].t.trimStart(); const last = out.at(-1); if (last) last.t = last.t.trimEnd(); return out.filter((r) => r.t);
  }

  function field(box: Element, name?: string): Part[] {
    const e = (box.matches(FIELD) ? box : box.querySelector(FIELD)) as Typed | null, seg = box.querySelector('.i-seg'), label = name || said(box.querySelector('label:not(.i-in), .i-lab, legend')) || (e ? tidy(box.querySelector('label')?.textContent ?? '') || called(e) || e.getAttribute('placeholder') || '' : '');
    const error = said(box.querySelector('.i-err')), hint = tidy([...box.querySelectorAll('.i-hint')].map(said).join(' ')); if (seg) return [{ ...choose(seg), title: label } as Part, ...(error || hint ? [say(error || hint, { quiet: true, ...(error ? { tone: 'bad' as const } : {}) })] : [])]; if (!e) return inner(box);
    const its = { label, ...(error ? { error } : {}), ...(hint ? { hint } : {}), ...(off(e) ? { off: true } : {}) };
    // (who can see it is a row for each of them, and under those who that comes to)
    if (e.localName === 'select' && deep14() && box.closest('[data-shape="p"]')) return [{ id: id('who', label), k: 'list', rows: [...(e as unknown as HTMLSelectElement).options].map((o) => { const it = can('see', o.value, () => typeIn(e, o.value)), who = o.value === 'me' ? undefined : eyes.who?.(o.value); return { id: it, title: tidy(o.label), ...(who?.names ? { detail: who.names } : {}), ...(who?.faces.length ? { faces: who.faces } : { glyph: o.value === 'me' ? 'lock' : 'people' }), press: it, chosen: o.value === e.value, ...(off(e) ? { off: true } : {}) }; }) }, ...(error || hint ? [say(error || hint, { quiet: true, ...(error ? { tone: 'bad' as const } : {}) })] : [])];
    if (e.localName === 'select') { const every = [...(e as unknown as HTMLSelectElement).options], it = can('pick', label, (v) => { if (v !== undefined) typeIn(e, v); }); return [{ id: it, k: 'pick', ...its, on: e.value, items: every.filter((o) => o.selected || !o.hidden && !o.disabled).map((o) => ({ id: o.value, label: tidy(o.label) })) }]; }
    if (e.type === 'range') { const it = can('slide', label, (v) => { if (v !== undefined) typeIn(e, v); }), n = (k: string, or: number) => { const v = Number.parseFloat(e.getAttribute(k) ?? ''); return Number.isFinite(v) ? v : or; }; return [{ id: it, k: 'slide', ...its, value: Number(e.value), from: n('min', 0), to: n('max', 100), step: n('step', 1), ...(e.getAttribute('aria-valuetext') ? { says: e.getAttribute('aria-valuetext')! } : {}) }]; }
    const it = lasting(e, root, label, () => id('type', label)); does[it] = (v) => { if (v !== undefined) typeIn(e, v); }; does[`${it}:enter`] = () => enter(e); does[`${it}:out`] = () => leave(e); const max = e.maxLength > 0 ? { most: e.maxLength } : {}, after = said(box.querySelector('.i-before > b'));
    return [{ id: it, k: 'input', ...its, kind: e instanceof HTMLTextAreaElement ? 'long' : (e.type as 'text'), value: e.value, ...max, ...(e.placeholder ? { holds: e.placeholder } : {}), ...(e.getAttribute('autocomplete') ? { fill: e.getAttribute('autocomplete')! } : {}), ...(e.inputMode ? { keys: e.inputMode } : {}), ...(e.getAttribute('autocapitalize') === 'characters' ? { plain: true } : {}), ...(e instanceof HTMLInputElement && e.min ? { min: e.min } : {}), ...(e instanceof HTMLInputElement && e.max ? { max: e.max } : {}), ...(after ? { after } : {}) }];
  }
  /** Who a letter's to. */
  function to(box: Element): Part {
    const e = box.querySelector('input')!, label = said(box.querySelector('label')), error = said(box.querySelector('.i-err')), it = can('type', label, (v) => { if (v !== undefined) typeIn(e, v); }), acts = [...box.querySelectorAll('.i-in > button')].filter((x) => !unseen(x)).map(act); does[`${it}:enter`] = () => enter(e); does[`${it}:out`] = () => leave(e);
    const items = [...box.querySelectorAll('.i-mail-token')].map((t) => { const name = said(t.querySelector('span')), b = t.querySelector('button')!; return { id: can('out', name, press(b)), label: name, ...(t.getAttribute('data-bad') !== null ? { bad: true } : {}) }; });
    const options = [...box.querySelectorAll('[role="option"]')].filter((x) => !unseen(x)).slice(0, 8).map((x) => { const name = said(x.querySelector('b')), detail = said(x.querySelector('span')); return { id: can('who', `${name} ${detail}`, press(x)), label: name, ...(detail && detail !== name ? { detail } : {}) }; });
    return { id: it, k: 'people', label, items, value: e.value, options, ...(error ? { error } : {}), ...(acts.length ? { acts } : {}) };
  }
  /** A heading, and where it leads if it does. */
  const heading = (e: Element, all: Act[] = [], more = ''): Part => { const text = said(e), on = e.matches(PRESS) ? e : e.querySelector(PRESS), to = on ? inside(on) : undefined; return { id: id('head', text), k: 'head', text, ...(more ? { says: more } : {}), ...(to ? { href: to } : on ? { press: can('open', text, press(on)) } : {}), ...(all.length ? { acts: all } : {}) }; };
  const say = (text: string, more: Partial<Extract<Part, { k: 'say' }>> = {}): Part => ({ ...more, id: id('say', text), k: 'say', text });
  const choose = (e: Element): Part => { const all = [...e.querySelectorAll('[role="radio"], [role="tab"], a, button')].filter((x) => !unseen(x)), on = all.findIndex((x) => x.getAttribute('aria-checked') === 'true' || x.getAttribute('aria-selected') === 'true' || !!x.getAttribute('aria-current')), label = called(e), it = can('choose', e.getAttribute('aria-label') ?? '', (v) => (all[Number(v)] as HTMLElement | undefined)?.click()); return { id: it, k: 'choose', label: e.getAttribute('aria-label') ?? label, items: all.map((x, i) => ({ id: String(i), label: called(x) })), on: String(on) }; };

  /** A picture that's drawn here, as its shapes and its words, and whatever on it can be pressed. */
  function drawn(e: Element): Part | null {
    const box = e.getBoundingClientRect(); if (box.width < 4 || box.height < 4) return null; const one = (v: number) => Math.round(v * 10) / 10 || 0, shapes: Drawn['shapes'] = [], words: Drawn['words'] = [], spots: NonNullable<Drawn['spots']> = [];
    const label = tidy(e.getAttribute('aria-label') ?? '') || tidy(e.querySelector('title, figcaption, .i-sr')?.textContent ?? '');
    const paint = (v: string, much: number): string | undefined => { const by = /url\(["']?#([^"')]+)/.exec(v); if (!by) return inked(v, much); const g = document.getElementById(by[1]!), stops = [...g?.querySelectorAll('stop') ?? []].map((s) => { const c = getComputedStyle(s); return inked(c.stopColor, Number(c.stopOpacity) * much) ?? '#00000000'; }); return stops.length ? `${stops[0]!}>${stops.at(-1)!}` : undefined; };
    const write = (text: string, r: { x: number; y: number }, c: CSSStyleDeclaration, much: number, ink: string | undefined, from: 'start' | 'middle' | 'end') => { if (text && ink) words.push({ text, x: one(r.x - box.x), y: one(r.y - box.y), size: one(Number.parseFloat(c.fontSize)), ink, ...(Number(c.fontWeight) >= 600 ? { bold: true } : {}), ...(from !== 'start' ? { from } : {}) }); void much; };
    const go = (n: Element, much: number) => {
      if (n.matches('.i-sr, defs, title, desc, clipPath, mask, symbol') || (n as HTMLElement).hidden) return; const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden') return; much *= Number(c.opacity); if (much < 0.02) return; const r = n.getBoundingClientRect();
      if (n !== e && n.matches(PRESS) || n.matches('[role="slider"], input[type="range"]')) { if (n.matches(PRESS)) { const to = inside(n), its = called(n); spots.push({ x: one(r.x - box.x), y: one(r.y - box.y), w: one(r.width), h: one(r.height), label: its, id: can('press', its, press(n)), ...(to ? { href: to } : {}) }); } }
      if (n instanceof SVGGraphicsElement && !(n instanceof SVGSVGElement)) {
        const m = n.getScreenCTM(); if (!m) return; const by = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e - box.x, f: m.f - box.y }, scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
        if (n.localName === 'text') { const b = n.getBoundingClientRect(), a = c.textAnchor as 'start' | 'middle' | 'end'; write(tidy(n.textContent ?? ''), { x: a === 'middle' ? b.x + b.width / 2 : a === 'end' ? b.right : b.x, y: b.y + b.height / 2 }, { fontSize: `${Number.parseFloat(c.fontSize) * scale}px`, fontWeight: c.fontWeight } as CSSStyleDeclaration, much, inked(c.fill, much * Number(c.fillOpacity)), a); return; }
        if (n.localName === 'image' || n.localName === 'foreignObject') { if (!eyes.whole) lost.push(n.localName); return; } const d = pathOf(n.localName, (k) => n.getAttribute(k) ?? (['cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height'].includes(k) ? c.getPropertyValue(k) : null));
        if (d) { const fill = c.fill === 'none' ? undefined : paint(c.fill, much * Number(c.fillOpacity)), line = c.stroke === 'none' ? undefined : paint(c.stroke, much * Number(c.strokeOpacity)), way = fill || line ? wayOf(d, by) : ''; if (way) shapes.push({ d: way, ...(fill ? { fill } : {}), ...(line ? { line, wide: one(Number.parseFloat(c.strokeWidth) * (c.vectorEffect === 'non-scaling-stroke' ? 1 : scale)) } : {}), ...(line && c.strokeDasharray !== 'none' ? { dash: c.strokeDasharray.split(/[ ,]+/).map((x) => one(Number.parseFloat(x) * scale)) } : {}), ...(line && c.strokeLinecap === 'round' ? { round: true } : {}) }); }
        for (const k of n.children) go(k, much); return;
      }
      if (!(n instanceof SVGElement) && r.width > 0 && r.height > 0) {
        const fill = inked(c.backgroundColor, much), line = Number.parseFloat(c.borderTopWidth) > 0 && c.borderTopStyle !== 'none' ? inked(c.borderTopColor, much) : undefined, x = r.x - box.x, y = r.y - box.y, w = r.width, h = r.height, round = Math.min(Number.parseFloat(c.borderTopLeftRadius) * (c.borderTopLeftRadius.endsWith('%') ? w / 100 : 1) || 0, w / 2, h / 2);
        const grad = /gradient\((.*)\)/.exec(c.backgroundImage)?.[1]?.match(/rgba?\([^)]+\)|color\([^)]+\)/g), fade = grad ? `${inked(grad[0], much) ?? '#00000000'}>${inked(grad.at(-1), much) ?? '#00000000'}` : undefined;
        if (fill || line || fade) shapes.push({ d: wayOf(pathOf('rect', (k) => String({ x, y, width: w, height: h, rx: round, ry: round }[k] ?? ''))), ...(fill || fade ? { fill: fade ?? fill! } : {}), ...(line ? { line, wide: one(Number.parseFloat(c.borderTopWidth)) } : {}) });
        if (n instanceof HTMLImageElement) { if (!eyes.whole) lost.push('a picture in a drawing'); return; }
        for (const t of n.childNodes) if (t.nodeType === 3 && tidy(t.textContent ?? '')) { const at = document.createRange(); at.selectNodeContents(t); const b = at.getBoundingClientRect(), a = c.textAlign === 'center' ? 'middle' : c.textAlign === 'right' || c.textAlign === 'end' ? 'end' : 'start'; write(tidy(t.textContent!), { x: a === 'middle' ? b.x + b.width / 2 : a === 'end' ? b.right : b.x, y: b.y + b.height / 2 }, c, much, inked(c.color, much), a); }
      }
      for (const k of n.children) go(k, much);
    };
    go(e, 1); return shapes.length || words.length ? { id: id('drawn', label || said(e)), k: 'drawn', w: one(box.width), h: one(box.height), says: label || said(e), shapes, words, ...(spots.length ? { spots } : {}) } : null;
  }
  const DRAWN = 'table.i-day-month, [role="img"]:not(.i-glyph):not(img), svg:not(.i-glyph), .i-wx, .i-train-bars, .i-train-heat, .i-train-strip, .i-train-month, .i-train-load, .i-train-cols';

  /** Everything in it, in order. */
  const inner = (e: Element): Part[] => { const out: Part[] = []; let loose: Node[] = []; const flush = () => { if (!loose.length) return; const rs = loose.flatMap((n) => n.nodeType === 3 ? [{ t: flat(n) }] : runs(wrapped(n as Element))); loose = []; add(out, words(rs)); };
    for (const c of e.childNodes) { if (c.nodeType === 3) { if (tidy(c.textContent ?? '')) loose.push(c); continue; } if (!(c instanceof Element) || unseen(c)) continue; if (loose.length && !c.matches(BLOCK) && !c.querySelector(BLOCK)) { loose.push(c); continue; } flush(); for (const p of part(c)) add(out, p); } flush(); return out; };
  const wrapped = (e: Element): Element => { const s = { childNodes: [e] }; return s as unknown as Element; };
  const words = (rs: Run[], more: Partial<Extract<Part, { k: 'say' }>> = {}): Part | null => { const text = rs.map((r) => r.t).join('').trim(); if (!text) return null; const plain = rs.every((r) => Object.keys(r).length === 1); return say(text, { ...(plain ? {} : { runs: rs }), ...more }); };
  /** Rows by rows become one list, buttons by buttons one row of them, and figures by figures one strip. */
  function add(out: Part[], p: Part | null): void {
    if (!p) return; const last = out.at(-1); if (last?.k === 'list' && p.k === 'list' && !p.title && !last.fold && !p.fold) { last.rows.push(...p.rows); return; } if (last?.k === 'acts' && p.k === 'acts') { last.acts.push(...p.acts); return; } if (last?.k === 'figures' && p.k === 'figures') { last.items.push(...p.items); return; } out.push(p);
  }
  const list = (rows: Row[]): Part[] => rows.length ? [{ id: id('list', rows[0]!.title), k: 'list', rows }] : [];
  const acts = (all: Act[]): Part[] => all.length ? [{ id: id('acts', all[0]!.label), k: 'acts', acts: all }] : [];

  const tools: Tools | null = root.closest(ENGINE) ? { part, inner, act, acts, list, add, can, id, press, field, called, unseen: (e) => !!unseen(e), say, said, draws: (c) => eyes.draws?.(c), lose: (w) => miss(w) } : null;

  /** A letter in its frame: its words, its links and the pictures it brought, and those from outside once they've been asked for. Nothing of it is ever put on this page to be read. */
  function letter(e: Element): Part[] | null {
    const its = eyes.whole && e.matches('.i-mail-frame') ? letterIn.get(e) : undefined; if (!its) return null; const t = document.createElement('template'); t.innerHTML = its.html; const all: Shown[] = [], out: Record<string, string> = {};
    for (const img of t.content.querySelectorAll('img')) { const n = (k: string) => Number.parseFloat(img.getAttribute(k) ?? '') || 0, src = img.getAttribute('src') ?? ''; if (src.startsWith('data:image/') || its.images) img.replaceWith(placeOf(all.push({ src, says: tidy(img.alt), wide: n('width'), tall: n('height') }) - 1)); else if (img.closest('a[href]')) img.replaceWith(tidy(img.alt) || LINK); }
    return wordsOf(t.content, all, { pic: (src) => eyes.drew?.(src), out: (to, name) => { const it = can('link', name, () => openOut(to)); out[it] = to; return it; } }).map((p) => ({ ...p, id: id('letter', p.id) }));
  }
  /** A film or a recording: how it looks, where that's known yet, and a row that plays it. */
  function film(e: HTMLMediaElement): Part[] {
    const sound = e.localName === 'audio', name = tidy(e.getAttribute('aria-label') ?? '') || (sound ? 'A recording' : 'A film'), r = e.getBoundingClientRect(), pic = sound ? undefined : eyes.still?.(e as HTMLVideoElement);
    return [...(pic ? [{ id: id('image', name), k: 'image' as const, pic, says: name, shape: Math.round(r.width / Math.max(1, r.height) * 100) / 100 }] : []), ...list([{ id: id('row', name), title: name, detail: sound ? e.paused ? 'Play this recording' : 'Playing. Press to stop' : 'Play this film', glyph: sound && !e.paused ? 'pause' : 'play', press: can('play', name, () => plays(e, name)) }])];
  }
  /** A picture or a film over everything: which it is, itself, and what can be done with it. (Making it bigger is the app's own to do.) */
  function view(e: Element): Part[] {
    const about = said(e.querySelector('.i-view-h p')), on = e.querySelector('.i-view-one[data-on]'), ways = [...e.querySelectorAll('.i-view-do > .i-round')].filter((x) => !off(x)).map(act), its = [...e.querySelectorAll('.i-view-h > .i-round, .i-view-h > .i-anchor > button')].filter((x) => called(x) !== 'Close' && !unseen(x)).map(act), foot = e.querySelector('.i-view-say'), out: Part[] = [];
    if (on?.querySelector('.i-view-block')) waiting = true; for (const p of [...(about ? [say(about, { quiet: true })] : []), ...(on ? inner(on) : []), ...acts([...ways, ...its]), ...(foot ? inner(foot) : [])]) add(out, p); return out;
  }

  /** A menu that's been opened in a sheet: it's in the sheet, by what opened it, as the app shows one thing over a page at a time. (Over a page, it's that one thing: reads.ts) */
  function menuOf(e: Element): Part[] { const m = eyes.whole && root.matches('dialog') && !tools ? e.querySelector('.i-pop[role="menu"]') : null; if (!m || unseen(m) || menus.has(m)) return []; menus.add(m); return inner(m); }

  function part(e: Element): Part[] {
    if (e !== own && has(e, 'i-title') && !unseen(e)) { const t = said(e.querySelector('h1')), its = [...e.querySelectorAll(PRESS)].filter((x) => !unseen(x)).map(act); return t ? [{ id: id('head', t), k: 'head', text: t, ...(its.length ? { acts: its } : {}) }] : acts(its); }
    if (unseen(e) || e === own || e.matches('.i-slim, .i-back, .i-reach-mark, .i-live, .i-pop, .i-dock, .i-side, script, style, template, input[type="file"], hr')) return [];
    // (the app has its own bold, lists and links over its keyboard)
    if (e.matches('.i-library-tool') && STYLES.test(called(e))) return [];
    if (e.matches(WRITES)) { const lines = linesOf(e, (i) => eyes.pic(i)), label = called(e), holds = e.getAttribute('data-hint'); if (!lines || JSON.stringify(lines).length > 120_000) { /* (more than the app's own keyboard has room for, or something in it that it can't change: it's there to be read) */ const its = deep14() ? framedIn(e.innerHTML, label, false, named) : null; if (its) return [{ id: id('unwritten', label), k: 'note', text: lines ? 'This is too long to change on your iPhone, so it’s here to read. You can change it at inflite.ai.' : 'There’s something in this that can’t be changed on your iPhone, so it’s here to read. You can change it at inflite.ai.' }, its]; /* (only to read: what the app gave back would be less than what's there) */ return [...miss('writing', SAYS.long), ...(eyes.whole ? inner(e) : [])]; } return [{ id: can('write', label, (v) => { if (v !== undefined) wrote(e as HTMLElement, v); }), k: 'write', label, ...(holds ? { holds } : {}), lines }]; }
    if (tools) { const its = enginePart(e, tools); if (its) return its; }
    if (e.matches('.i-mail-to')) return [to(e)];
    // (something new, said in a line: what each of its words came to is beside it, and not a list by itself)
    if (e.hasAttribute('data-said')) { const its = inner(e), as = its.find((p) => p.k === 'input'), rows = its.flatMap((p) => p.k === 'list' ? p.rows : []); if (as?.k !== 'input') return its; let got: { marks?: [number, number][]; of?: number[] } = {}; try { got = JSON.parse(e.getAttribute('data-said') ?? '{}') as typeof got; } catch { /* only what it's typed in, then */ } return [{ ...as, said: { marks: got.marks ?? [], bits: rows.map((r, i) => ({ id: r.press ?? r.id, label: r.title, glyph: r.glyph ?? 'note', ...(r.detail ? { says: r.detail } : {}), ...((got.of?.[i] ?? -1) >= 0 ? { of: got.of![i]! } : {}) })) } }]; }
    if (e.hasAttribute('data-glyphs')) { const all = (e.getAttribute('data-glyphs') ?? '').split(' '); return inner(e).map((p) => p.k === 'choose' ? { ...p, items: p.items.map((x, i) => ({ ...x, ...(all[i] ? { glyph: all[i] } : {}) })) } : p); }
    // (over what's said about it, however the page has them)
    if (has(e, 'i-map-beside')) { const map = e.querySelector('.i-map'), about = e.querySelector('.i-map-panel-in'); return [...(map ? part(map) : []), ...(about ? inner(about) : [])]; }
    if (has(e, 'i-map')) {
      const p = mapped(e); if (!p) return []; const label = p.label, foot = e.querySelector('.i-map-card'), its = [...e.querySelectorAll('.i-map-tools > *')].flatMap((x) => x.matches(PRESS) ? [x] : [...x.querySelectorAll(PRESS)]).filter((x) => !unseen(x) && !/^(Closer|Farther away|Show it all)$/.test(called(x)) && !(p.me && called(x) === 'Where I am')).map(act);
      return [{ id: can('chart', label, (v) => done(e, v)), ...chartOf(e, p, { ink: inked, foot: foot ? inner(foot) : [], acts: its }) }];
    }
    /* (what can't be read off it, but says what it's of) */ if (deep14() && e.matches('.i-mail-frame, .i-crop-all, .i-b1-qr, [data-secret]')) { const its = wholeIn(e, named); if (its) { /* (a key that's shown there can be kept from there) */ if (its.k === 'secret') keys = true; return [its]; } }
    const words_ = letter(e); if (words_) return words_; if (eyes.whole && has(e, 'i-view-all')) return view(e); if (eyes.whole && e.matches('video, audio')) return e.closest('[aria-hidden="true"]') ? [] : film(e as HTMLMediaElement);
    if (eyes.whole && e instanceof HTMLCanvasElement) { const pic = eyes.draws?.(e), label = e.getAttribute('aria-label') ?? '', r = e.getBoundingClientRect(); if (pic && !e.closest('[aria-hidden="true"]')) return [{ id: id('image', label || 'drawing'), k: 'image', pic, says: label, shape: Math.round(r.width / Math.max(1, r.height) * 100) / 100 }]; }
    if (e.matches(LOST)) return miss(e.matches('.maplibregl-map') ? 'map' : e.localName === 'canvas' ? 'canvas' : e.localName === 'iframe' ? 'iframe' : e.localName === 'video' ? 'video' : 'writing', SAYS.other, e);
    if (has(e, 'i-skel') || e.getAttribute('role') === 'status' && e.querySelector('.i-skel')) { waiting = true; return []; }
    if (has(e, 'i-orb')) return [];
    // (who a letter's from is a row, as it is in the app's own page for one; and what's done with it all is in the corner)
    if (eyes.whole && has(e, 'i-mail-head')) { const who = e.querySelector<HTMLElement>('.i-mail-who'), av = e.querySelector('.i-av'), time = e.querySelector(':scope > time'), name = said(e.querySelector('h3')), its = [...e.querySelectorAll(PRESS)].filter((x) => x !== who && !unseen(x)).map(act), under = [...e.querySelectorAll('div > p')].map(said).filter(Boolean).join('\n'); return list([{ id: id('row', name), title: name, ...(under ? { detail: under } : {}), ...(time ? { end: said(time) } : {}), ...(av ? face(av, name) : {}), ...(who ? { press: can('open', name, press(who)) } : {}), ...(e.querySelector('[data-bad]') ? { tone: 'late' as const } : {}), ...(its.length ? { acts: its.map((a) => ({ ...a, small: true })) } : {}) }]); }
    if (eyes.whole && has(e, 'i-mail-bar') && !corner.length) { const its = [...e.querySelectorAll(PRESS)].filter((x) => !unseen(x)).map(act), more = its.pop(); if (more) corner.push(...its.filter((a) => a.glyph === 'archive' || a.glyph === 'bin'), { id: 'more', label: 'More', glyph: 'more', acts: [...its.filter((a) => a.glyph !== 'archive' && a.glyph !== 'bin'), { ...more, label: 'More for it all' }] }); return []; }
    if (has(e, 'i-lb')) { const h = e.querySelector('h1, h2, h3, h4') ?? [...e.children].find((x) => !x.matches(PRESS) && said(x)), end = [...e.querySelectorAll(PRESS)].filter((x) => !unseen(x) && !h?.contains(x)).map(act), t = h ? said(h) : '', more = [...texts(e)].filter((x) => !t.includes(x)).join(' '); return h && t ? [heading(h, end, more)] : more ? [say(more, { quiet: true }), ...acts(end)] : acts(end); }
    if (e.matches('[role="radiogroup"]') && e.querySelector('.i-li, input[type="radio"]')) return list([...e.querySelectorAll('.i-li')].filter((x) => !unseen(x)).map((x) => { const b = x.querySelector<HTMLElement>('[role="radio"], input[type="radio"]'), it = row(x); if (!b) return it; const { acts: _, tick: __, ...of } = it, title = said(x.querySelector('.i-li-b > b, .i-li-b > :first-child')) || called(b); return { ...of, title, press: can('open', title, press(b)), ...(b.getAttribute('aria-checked') === 'true' || (b as HTMLInputElement).checked ? { chosen: true } : { chosen: false }), ...(off(b) ? { off: true } : {}) }; }));
    if (e.matches('.i-seg, [role="radiogroup"], [role="tablist"], nav.i-parts')) return [choose(e)];
    if (e.matches('.i-field') || e.matches(FIELD) && !e.matches('[type="checkbox"], [type="radio"]')) return field(e);
    if (e.matches('input.i-sw')) return list([{ id: id('row', called(e)), title: called(e), turn: flag(e as HTMLInputElement, 'turn') }]);
    if (e.matches('input[type="checkbox"], input[type="radio"]')) return list([{ id: id('row', called(e)), title: called(e), tick: flag(e as HTMLInputElement, 'tick') }]);
    if (e.matches('.i-li, li:has(> .i-checks-in)') || e.matches('label') && e.querySelector('input[type="checkbox"]')) return e.querySelector(`.i-field, .i-in, .i-seg, ${DRAWN}`) && !e.querySelector(':scope > .i-li-b') ? inner(e) : list([row(e)]);
    if (e.matches('dl')) return list([...e.querySelectorAll('dt')].filter((d) => !unseen(d)).map((d) => { const v = d.nextElementSibling, name = said(d), to = v?.querySelector(PRESS), text = v ? tidy([...texts(v)].join(' ')) || said(v) : '', href = to ? inside(to) : undefined; return { id: id('fact', name), title: name, ...(text.length > 28 ? { detail: text } : text ? { end: text } : {}), ...(href ? { href } : to ? { press: can('open', name, press(to)) } : {}) }; }));
    if (e.matches('.i-figs, .i-fig')) return [{ id: id('figures', said(e)), k: 'figures', items: (has(e, 'i-fig') ? [e] : [...e.querySelectorAll('.i-fig')]).map((f) => ({ value: said(f.querySelector('b')), label: said(f.querySelector('span')) })) }];
    if (has(e, 'i-empty')) { const its = [...e.querySelectorAll(PRESS)].map(act), t = said(e.querySelector('b')); return [{ id: id('none', t), k: 'none', title: t, ...(e.querySelector('p') ? { text: said(e.querySelector('p')) } : {}), ...(its.length ? { acts: its } : {}) }]; }
    if (e.matches(NOTES)) { const t = has(e, 'i-banner') && said(e.querySelector('span')) || said(e), its = [...e.querySelectorAll(PRESS)].filter((x) => !unseen(x)).map(act); return [{ id: id('note', t), ...noted(e, t, its) }]; }
    if (e.matches('.i-progress, progress')) { const p = (e.matches('progress') ? e : e.querySelector('progress')) as HTMLProgressElement | null, t = p?.getAttribute('aria-label') ?? said(e), more = p?.getAttribute('aria-valuetext'); return [{ id: id('going', t), k: 'going', label: t, ...(p && p.position >= 0 ? { part: p.position } : {}), ...(more ? { said: more } : {}) }]; }
    // (a recovery key isn't for the app to draw: it's copied from where it is, and until it has been there's nothing that says it's been kept, `unkept`)
    if (e.hasAttribute('data-secret')) { const name = said(e.querySelector('span')); return [...miss('secret', `${name}. ${keptBack(e)}`), ...(eyes.whole ? acts([...e.querySelectorAll('button')].map(act)) : [])]; }
    if (has(e, 'i-b1-copy')) { const code = said(e.querySelector('code')), its = [...e.querySelectorAll('button')].map(act), hint = said(e.querySelector('p')); return [{ id: id('code', code), k: 'code', label: said(e.querySelector('span')), text: code, ...(e.hasAttribute('data-brief') ? { brief: true } : {}), ...(hint ? { hint } : {}), ...(its.length ? { acts: its } : {}) }]; }
    if (has(e, 'i-fold') || e.matches('details')) { const b = e.querySelector('.i-fold-b, summary'), open = b?.getAttribute('aria-expanded') === 'true' || (e as HTMLDetailsElement).open === true, t = b ? said(b) : ''; return [{ id: id('fold', t), k: 'fold', label: t, open, press: can('fold', t, () => (b as HTMLElement | null)?.click()), parts: open ? inner(e).filter((p) => !(p.k === 'acts' && p.acts.every((a) => a.label === t))) : [] }]; }
    if (has(e, 'i-anchor')) { const b = e.querySelector('[aria-haspopup]'); return b ? b.matches('.i-library-tool') && STYLES.test(called(b)) ? [] : [...acts([act(b)]), ...menuOf(e)] : inner(e); }
    // (a chart, with what's written up its side and along it, and then the way along it)
    if (has(e, 'i-chart-body') && !e.matches(DRAWN)) { const p = drawn(e), along = e.querySelector('input[type="range"]'); return [...(p ? [p] : []), ...(along ? field(along) : [])]; }
    // (somebody's letters by themselves, beside what says who it is)
    if (has(e, 'i-av')) return [];
    if (e.matches(DRAWN)) { const p = drawn(e); return p ? [p] : []; }
    if (e instanceof HTMLImageElement) { const key = eyes.pic(e); if (!key) { return e.complete && e.naturalWidth ? miss('picture', SAYS.picture, e) : []; } const r = e.getBoundingClientRect(); return [{ id: id('image', key), k: 'image', pic: key, says: e.alt, shape: Math.round(r.width / Math.max(1, r.height) * 100) / 100 }]; }
    if (e.matches(PRESS)) {
      const pic = e.querySelector(`${DRAWN}, img`); if (pic && !has(e, 'i-btn') && !has(e, 'i-round')) { const to = inside(e); return [{ id: id('card', called(e)), k: 'card', parts: inner(e), says: called(e), ...(to ? { href: to } : { press: can('open', called(e), press(e)) }) }]; }
      return e.matches('.i-btn, .i-round, .i-about') || [...texts(e)].length < 2 ? acts([act(e)]) : list([row(e)]);
    }
    if (e.matches('.i-card, .i-moment')) { const card = has(e, 'i-moment') ? e.querySelector('.i-card') ?? e : e, whole = card.getAttribute('data-whole') !== null ? card.querySelector(':scope > .i-open') : null, parts = inner(e), href = whole ? inside(whole) : undefined; if (!parts.length) return []; return [{ id: id('card', said(e).slice(0, 40)), k: 'card', parts, ...(href ? { href } : whole ? { press: can('open', said(whole), press(whole)) } : {}), ...(card.getAttribute('data-on') !== null ? { chosen: true } : {}) }]; }
    if (e.matches('table')) { const names = [...e.querySelectorAll('thead th, tr:first-child > th')].map(said); return list([...e.querySelectorAll('tr')].filter((r) => r.querySelector('td')).map((r) => {
      const [a, ...b] = [...r.children].map(said); /* (each figure in the middle says what its column's called) */ if (eyes.whole && b.length > 1) return { id: id('row', a ?? ''), title: a ?? '', detail: b.slice(0, -1).map((x, i) => [names[i + 1], x].filter(Boolean).join(' ')).join(', '), end: b.at(-1)! };
      return { id: id('row', a ?? ''), title: a ?? '', ...(b.length ? { end: b.join('  ') } : {}) }; })); }
    // (words, however they're marked up, are one thing to read)
    if (!e.querySelector(BLOCK) && !e.querySelector('input') && said(e)) {
      const h = /^h[1-4]$/.test(e.localName), size = /--t(\d)/.exec(e.getAttribute('style') ?? '')?.[1], c = getComputedStyle(e), tone = e.getAttribute('data-tone'); if (h && !has(e, 'i-text')) return [heading(e)];
      const p = words(runs(e), { ...(tone === 'mut' || e.matches('.i-note, small') ? { quiet: true } : {}), ...(tone === 'bad' || has(e, 'i-err') ? { tone: 'bad' as const } : tone === 'good' ? { tone: 'good' as const } : {}), ...(size && size !== '3' ? { size: Number(size) } : {}), ...(Number(c.fontWeight) >= 600 ? { strong: true } : {}), ...(e.localName === 'li' ? { dot: e.parentElement?.localName === 'ol' ? `${[...e.parentElement.children].indexOf(e) + 1}.` : '•' } : {}), ...(e.localName === 'blockquote' ? { quote: true } : {}), ...(e.localName === 'pre' ? { code: true } : {}) }); return p ? [p] : [];
    }
    return inner(e);
  }

  const head = root.querySelector(':scope .i-title'), dialog = root.matches('dialog'), detail = root.querySelector('.i-detail > .i-detail-h'), its = head?.querySelector('.i-title-is'), title = dialog ? said(root.querySelector(':scope > header h2') ?? root.querySelector('h2')) : said(its?.querySelector('h1')) || said(detail?.querySelector('h2')) || tidy(root.querySelector<HTMLTextAreaElement>('.i-library-name')?.value ?? '') || said(root.querySelector('h1')) || (root.matches('#main, #pane') ? tidy(document.title.replace(/ [·|–-] InFlite$/, '')) : said(root.querySelector('h2')));
  const says = dialog ? '' : said(its?.querySelector(':scope > p')); if (head && !unseen(head)) for (const b of head.querySelectorAll(PRESS)) { if (unseen(b) || b.matches('.i-back *, [aria-label="Settings"]') || b.closest('.i-pop')) continue; const back = b === head.firstElementChild; if (!back) corner.push(has(b, 'i-menu-title') ? { ...act(b), label: tidy(b.querySelector('.i-sr')?.textContent ?? 'Sections'), glyph: 'more' } : act(b)); }
  if (dialog) { const parts: Part[] = []; for (const c of root.children) if (!c.matches('header, .i-live')) for (const p of tools || has(c, 'i-view-all') ? part(c) : inner(c)) add(parts, p); /* (and one that's in its heading, before the rest) */ const first = menuOf(root); if (first.length) parts.unshift(...first); if (eyes.whole && !keys) parts.splice(0, parts.length, ...unkept(root, parts)); const off = tools && setsOff(root), sets = off && !unseen(off) ? [{ ...act(off), kind: 'go' as const }] : [];
    // (the garage has it at its foot, in an app that draws that as a page of its own)
    if (sets.length && rest8() && parts.some((p) => p.k === 'model')) return { title, parts: [...parts, { id: 'foot', k: 'acts', acts: sets }], acts: [], does, waiting, lost }; return { title, parts, acts: sets, does, waiting, lost }; }
  const all = inner(root); return { title, ...(says ? { says } : {}), parts: eyes.whole && !keys ? unkept(root, all) : all, acts: corner, does, waiting, lost };
}
