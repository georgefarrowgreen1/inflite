// Reads a step of signing in, or a page that's open to anybody, off this page as a paper: each is made of the same few things (@inflite/ui's Welcome and AskedPage), so only those are looked for.
// It's stricter than reader.ts: what's been typed is never said back, a field is one of its own each time, and nothing's a link. So the steps, their words and their order stay as they are in
// screens/welcome.tsx and parts/come-back.tsx, for the website and the app alike, and nothing can be told here that isn't told there.
import type { Does } from './made.ts';
import type { Act, Paper, Part, Row } from './paper.ts';
import { closeOver } from './locks-over.tsx';
import { said, typeIn } from './reader.ts';
import type { WayParts } from './parts-wayin.ts';
import { inputOf, rowsOf } from './way-sums.ts';

type Field = HTMLInputElement | HTMLTextAreaElement;
export interface WayRead { paper: Omit<Paper, 'at'>; does: Does }
export interface WayEyes { /** the name of a glyph, by its drawing */ glyph: (inner: string) => string | undefined; /** a page of words to read, and not a step */ words?: boolean; /** how it's left, when nothing on it does that */ back?: () => void; /** it's one of their own pages, at its own address */ own?: boolean }

const PRESS = 'a[href], button', TYPED = 'input:not([type="checkbox"], [type="radio"], [type="file"]), textarea', HOLDS = `.i-field, .i-b1-options, .i-b1-loud, .i-b1-qr, .i-b1-copy, .i-answers, .i-verdict, .i-banner, .i-reach-heed, .i-ls, .i-li, .i-checks, .i-empty, .i-skel, .i-card, .i-day-links, ol, ul, h1, h2, h3, p, ${PRESS}, ${TYPED}`;
/** (out of its page, or not to be seen on it) */
/** (what the app has marked only so that it isn’t read out from under its own page, `data-unread`, is still to be read here: ios/Native/Sums/QuietPage.swift) */
const unseen = (e: Element): boolean => e.matches('.i-sr') || e.hasAttribute('hidden') || e.matches('[aria-hidden="true"]:not(svg, [data-unread])') || !e.getClientRects().length && getComputedStyle(e).display !== 'contents' || getComputedStyle(e).visibility === 'hidden';
const tidy = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim(), called = (e: Element): string => tidy(e.getAttribute('aria-label')) || said(e) || tidy(e.textContent);

/** What each button said when it could last be pressed: one that can't be, and says something else, is doing it. */
const first = new WeakMap<Element, string>();
/** What was in a field before anything was typed there. */
const before = new WeakMap<Element, string>(), names = new WeakMap<Element, string>(); let named = 0; const mark = Math.random().toString(36).slice(2, 8);
/** (a field's known by itself and by this page: never by what it's called, which the next step's may be as well, nor after this page has gone) */
const nameOf = (e: Element): string => { let n = names.get(e); if (!n) names.set(e, n = `type:${mark}-${++named}`); return n; };
const enter = (e: Field): void => { if (e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }))) e.form?.requestSubmit(); };
const leave = (e: Field): void => { e.dispatchEvent(new FocusEvent('blur')); e.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); };

export function readWay(root: Element, eyes: WayEyes): WayRead {
  const does: Does = {}, used = new Map<string, number>(), parts: Part[] = [], sheet = root.matches('dialog') && !root.matches('.i-asked-over'), h1 = root.querySelector('h1'); let waiting = false, back: Act | undefined;
  const id = (kind: string, name: string): string => { const k = `${kind}:${tidy(name).slice(0, 60)}`, n = (used.get(k) ?? 0) + 1; used.set(k, n); return n > 1 ? `${k}:${n}` : k; };
  const can = (kind: string, name: string, f: (v?: string) => unknown): string => { const it = id(kind, name); does[it] = f; return it; }, press = (e: Element) => () => { if (e.isConnected) (e as HTMLElement).click(); };
  const glyph = (e: Element | null | undefined): string | undefined => { const g = e?.matches('svg.i-glyph') ? e : e?.querySelector('svg.i-glyph'); return g ? eyes.glyph(g.innerHTML) : undefined; };
  const act = (e: Element): Act => {
    const label = called(e), kind = e.getAttribute('data-kind'), off = (e as HTMLButtonElement).disabled === true; if (!off) first.set(e, label); else if (first.has(e) && first.get(e) !== label) waiting = true;
    return { id: can('act', label, press(e)), label, ...(kind === 'go' ? { kind: 'go' as const } : kind === 'plain' ? { kind: 'plain' as const } : kind === 'bad' ? { kind: 'danger' as const } : {}), ...(off ? { off: true } : {}) };
  };
  const pressed = (e: Element): Element[] => (e.matches(PRESS) ? [e] : [...e.querySelectorAll(PRESS)]).filter((x) => !unseen(x)), say = (text: string, more: object = {}): Part | null => text ? { id: id('say', text), k: 'say', text, ...more } as Part : null;
  const add = (p: Part | null | undefined): void => {
    if (!p) return; const last = parts.at(-1); if (p.k === 'acts' && last?.k === 'acts') { last.acts.push(...p.acts); return; } if (p.k === 'told' && last?.k === 'told') { last.items.push(...p.items); return; } parts.push(p);
  };
  const row = (e: Element): Row => {
    const b = e.querySelector('.i-li-b, .i-checks-b') ?? e, opens = e.matches(PRESS) ? e : b.querySelector(PRESS), box = e.querySelector<HTMLInputElement>('input[type="checkbox"]'), radio = e.querySelector<HTMLInputElement>('input[type="radio"]'), small = b.querySelector('p, small'), line = e.matches('.i-reach-line');
    // (what it may do is said small, and what it is now under that: the app has them the other way up, as every row is)
    const title = line ? said(b.querySelector('small > span')) : said(opens && !e.matches(PRESS) ? opens : b.querySelector('b')) || said(b.querySelector('span > span')) || said(b), detail = line ? said(b.querySelector('.i-open > span, button > span:last-child, a > span:last-child')) : small && said(small) !== title ? said(small) : '';
    const end = said(e.querySelector('.i-li-end, .i-state')), off = (opens as HTMLButtonElement | null)?.disabled || box?.disabled || radio?.disabled, mark = e.querySelector(':scope > svg.i-glyph, .i-tile, :scope > span > svg.i-glyph'), done = !box && !radio && !!e.querySelector('[data-done], svg[aria-label="Done"]'), its = glyph(mark);
    const at = id('row', title), set = (x: HTMLInputElement) => () => { if (x.isConnected) x.click(); };
    return { id: at, title, ...(detail ? { detail } : {}), ...(end || done ? { end: end || 'Done' } : {}), ...(its && its !== 'next' ? { glyph: its } : {}), ...(off ? { off: true } : {}), ...(box ? { tick: { id: can('tick', title, set(box)), on: box.checked, ...(box.disabled ? { off: true } : {}) } } : radio ? { press: can('open', title, set(radio)), chosen: radio.checked } : opens ? { press: can('open', title, press(opens)) } : {}) };
  };
  const rows = (all: Element[], title?: string): void => { const its = all.filter((x) => !unseen(x)).map(row); if (its.length) add({ id: id('list', title || its[0]!.title), k: 'list', ...(title ? { title } : {}), rows: its }); };
  const field = (e: Field): void => {
    if (!before.has(e)) before.set(e, e.value); const box = e.closest('.i-field'), label = said(box?.querySelector('label')) || tidy(box?.querySelector('label')?.textContent) || tidy(e.getAttribute('aria-label')), it = nameOf(e);
    does[it] = (v) => { if (v !== undefined && e.isConnected && !e.disabled) typeIn(e, v); }; does[`${it}:enter`] = () => { if (e.isConnected) enter(e); }; does[`${it}:out`] = () => { if (e.isConnected) leave(e); };
    add({ id: it, ...inputOf({ label, type: e.localName === 'textarea' ? 'long' : e.type, value: e.value, before: before.get(e)!, keys: e.inputMode, fill: e.autocomplete, capitals: e.getAttribute('autocapitalize') ?? '', rows: (e as HTMLTextAreaElement).rows, most: e.maxLength, off: e.disabled, holds: e.placeholder, hint: said(box?.querySelector('.i-hint')), error: said(box?.querySelector('.i-err')) }, eyes.own) });
  };
  const go = (e: Element): void => {
    if (unseen(e)) return; if (e.matches('.i-skel')) { waiting = true; return; }
    if (e.matches(TYPED)) return field(e as Field);
    if (e.matches('.i-field')) { const f = e.querySelector<Field>(TYPED); if (f) field(f); return; }
    if (e.matches('.i-b1-options')) return rows([...e.querySelectorAll('.i-b1-option')]);
    if (e.matches('.i-ls')) return rows([...e.querySelectorAll('.i-li')]);
    if (e.matches('.i-checks')) { rows([...e.querySelectorAll('li')], said(e.querySelector('h2'))); const a = e.querySelector(':scope > .i-acts'); if (a) go(a); return; }
    if (e.matches('.i-li, .i-b1-option')) return rows([e]);
    if (e.matches('.i-b1-loud')) { const text = said(e.querySelector('b')); if (text) add({ id: id('loud', text), k: 'loud', label: said(e.querySelector('span')), text }); return; }
    if (e.matches('.i-b1-qr')) { const rows = rowsOf(e.querySelector('path')?.getAttribute('d') ?? '', (e as SVGSVGElement).viewBox.baseVal.width); if (rows) add({ id: 'qr', k: 'scan', rows, says: tidy(e.getAttribute('aria-label')) }); return; }
    if (e.matches('.i-b1-copy')) {
      // (what it's called is never what it is)
      const text = (e.querySelector('code')?.textContent ?? '').trim(), label = said(e.querySelector(':scope > span')), hint = said(e.querySelector(':scope > p')); if (!text) return;
      if (e.hasAttribute('data-secret')) return add({ id: id('secret', label), k: 'keep', label, text, ...(hint ? { hint } : {}) } as Part); return add({ id: id('code', label), k: 'code', label, text, ...(e.hasAttribute('data-brief') ? { brief: true } : {}), ...(hint ? { hint } : {}) } as Part);
    }
    if (e.matches('.i-answers')) {
      const all = [...e.querySelectorAll('input')], label = tidy(e.querySelector('legend')?.textContent), it = id('choose', label), on = all.find((x) => x.checked); does[it] = (v) => { const x = all.find((y) => y.value === v); if (x?.isConnected) x.click(); };
      if (all.length) add({ id: it, k: 'choose', label, items: all.map((x) => ({ id: x.value, label: said(x.closest('label')) })), on: on?.value ?? '' }); return;
    }
    if (e.matches('.i-verdict')) { const text = said(e.querySelector('p')); return add({ id: 'verdict', k: 'verdict', state: (e.getAttribute('data-state') ?? 'unknown') as Extract<WayParts, { k: 'verdict' }>['state'], title: said(e.querySelector('h2')), ...(text ? { text } : {}) }); }
    if (e.matches('.i-banner, .i-reach-heed')) { const text = said(e.querySelector(':scope > span') ?? e), acts = pressed(e).map(act); if (text) add({ id: id('note', text), k: 'note', text, ...(e.matches('[data-tone="bad"], .i-reach-heed') ? { bad: true } : {}), ...(acts.length ? { acts } : {}) }); return; }
    if (e.matches('.i-day-links')) { const acts = pressed(e).map((x) => ({ ...act(x), kind: 'plain' as const })); if (acts.length) add({ id: id('acts', acts[0]!.label), k: 'acts', acts }); return; }
    if (e.matches('.i-empty')) { add(say(said(e.querySelector('b')), { strong: true })); for (const c of e.querySelectorAll(':scope > p')) go(c); const acts = pressed(e).map(act); if (acts.length) add({ id: id('acts', acts[0]!.label), k: 'acts', acts }); return; }
    if (e.matches('.i-card') && !e.querySelector(`.i-field, .i-ls, .i-card ${PRESS}`)) { const title = said(e.firstElementChild), text = said(e.querySelector('.i-card-p')); if (title && text && !pressed(e).length) return add({ id: id('told', title), k: 'told', items: [{ id: id('it', title), title, text }] }); }
    if (e.matches(PRESS)) { if (e.matches('.i-b1-copy *')) return; const a = act(e); return add({ id: id('acts', a.label), k: 'acts', acts: [a] }); }
    /* (what an app can't see is a line of its own there, and so a sentence of its own here) */ if (e.matches('.i-reach-off')) { const off = e.querySelector('b'); add(say(said(off))); add(say(tidy([...e.childNodes].filter((c) => c !== off).map((c) => c.textContent).join('')), { quiet: true })); return; }
    if (e.matches('ol')) { [...e.children].forEach((c, i) => add(say(said(c), { dot: `${i + 1}.` }))); return; } if (e.matches('ul') && !e.querySelector(HOLDS.replaceAll('ul, ', ''))) { for (const c of e.children) add(say(said(c), { dot: '•' })); return; }
    if (e.matches('h2, h3')) { const text = said(e); if (text) add({ id: id('head', text), k: 'head', text }); return; }
    if (e.matches('p, .i-text') && !e.querySelector('.i-day-links') || !e.querySelector(HOLDS)) {
      // (words, and whatever's pressed among them after them: nothing of the app's goes anywhere with nobody signed in)
      const acts = pressed(e), text = said(e), tone = e.getAttribute('data-tone'); if (!(acts.length === 1 && called(acts[0]!) === text)) add(say(text, { ...(tone === 'mut' ? { quiet: true } : tone === 'bad' || tone === 'good' ? { tone } : {}), ...(e.hasAttribute('data-strong') ? { strong: true } : {}), ...(e.matches('.i-reach-checked') ? { tone: 'good' } : {}) }));
      if (acts.length) add({ id: id('acts', called(acts[0]!)), k: 'acts', acts: acts.map((x) => { const a = act(x); return { ...a, label: a.label.charAt(0).toUpperCase() + a.label.slice(1), kind: 'plain' as const }; }) }); return;
    }
    for (const c of e.childNodes) if (c instanceof Element) go(c); else if (c.nodeType === 3) add(say(tidy(c.textContent)));
  };
  const body = sheet ? root : root.querySelector(':scope > div') ?? root, foot = root.querySelector(':scope > footer, .i-end, .i-asked-end'), under = foot?.querySelector('.i-welcome-links'), heading = h1 ?? root.querySelector('h2'), title = tidy(h1?.querySelector('.i-sr')?.textContent) || said(heading) || tidy(heading?.textContent), lead = sheet ? null : body.querySelector(':scope > h1 + p');
  for (const c of body.children) if (c !== foot && c !== lead && c !== heading && !c.matches('header, .i-slim, .i-orb, .i-live') && !(c.contains(heading) && !c.querySelector(HOLDS.replace('h1, h2, ', '')))) go(c);
  const acts = foot ? pressed(foot).filter((x) => !under?.contains(x)).map(act) : [], links = under ? pressed(under).map((x) => ({ ...act(x), kind: 'plain' as const })) : []; if (foot) for (const c of [...foot.children, ...under?.children ?? []]) if (!c.matches(PRESS) && !c.querySelector(PRESS)) { const p = c === under ? null : say(said(c), { quiet: true }); if (!unseen(c)) add(p); }
  // (Back is the app's own, at the top, and isn't there twice)
  const taken = (all: Act[]): Act[] => all.filter((a) => { if (!/^Back$/.test(a.label)) return true; back ??= a; return false; }), body2 = parts.filter((p) => p.k !== 'acts' || (p.acts = taken(p.acts)).length > 0), at = taken(acts), low = taken(links);
  if (sheet) back = { id: can('act', 'Close', () => { closeOver(root as HTMLElement); }), label: 'Close' }; else if (!back && eyes.back) back = { id: can('act', 'Back', eyes.back), label: 'Back' };
  const go1 = at.findIndex((a) => a.kind === 'go'); if (go1 > 0) at.unshift(...at.splice(go1, 1)); let gold = go1 >= 0; /* (one stands out, wherever it is) */ for (const p of body2) if ('acts' in p && p.acts) for (const a of p.acts as Act[]) if (a.kind === 'go') { if (gold) delete a.kind; gold = true; }
  const its: Part = { id: 'way', k: 'way', is: eyes.words ? 'words' : 'step', step: title, ...(back ? { back } : {}), ...(at.length ? { foot: at } : {}), ...(low.length ? { links: low } : {}) };
  return { paper: { title, ...(lead && said(lead) ? { says: said(lead) } : {}), look: eyes.own ? 'plain' : 'full', parts: [its, ...body2], ...(waiting ? { waiting: true } : {}) }, does };
}
