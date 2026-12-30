// What's being written in a note or a letter, as lines the iPhone app can show and change, and the other way about. What it hasn't a way to show (a rule, a table,
// a picture) is one line of its own that it can move or take out and never look into: the very same piece of the page is put back.
export interface WroteRun { t: string; b?: true; i?: true; u?: true; s?: true; code?: true; href?: string }
export interface WroteLine { k: 'text' | 'heading' | 'small' | 'quote' | 'bullet' | 'number' | 'thing'; /** how far in, in a list in a list */ deep?: number; runs?: WroteRun[]; thing?: number; /** the key of its picture, as `native.pic` sends it */ pic?: string; says?: string }

// (each time InFlite's opened they're numbered from somewhere else, so that a number the app still has from before is never another's)
const things = new Map<number, Element>(), ids = new WeakMap<Element, number>(); let next = Math.floor(Math.random() * 1e6) * 1e3;
const keep = (e: Element) => { let n = ids.get(e); if (n === undefined) { n = ++next; ids.set(e, n); } things.set(n, e); if (things.size > 500) things.delete(things.keys().next().value!); return n; };
const FORMS: Record<string, keyof Omit<WroteRun, 't' | 'href'>> = { b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', s: 's', strike: 's', del: 's', code: 'code' }, KINDS: Record<string, WroteLine['k']> = { p: 'text', div: 'text', h1: 'heading', h2: 'heading', h3: 'small', h4: 'small', h5: 'small', h6: 'small' };
const alike = (a: WroteRun, b: WroteRun) => a.b === b.b && a.i === b.i && a.u === b.u && a.s === b.s && a.code === b.code && a.href === b.href;

/** Its lines, or null where there's something in the middle of its words that the app would lose. */
export function linesOf(root: Element, pic: (img: HTMLImageElement) => string | undefined): WroteLine[] | null {
  const out: WroteLine[] = []; let whole = true;
  const thing = (e: Element) => { const img = e instanceof HTMLImageElement ? e : e.querySelector('img'), key = img ? pic(img) : undefined, says = (img?.alt || e.textContent || '').trim().slice(0, 200); out.push({ k: 'thing', thing: keep(e), ...(key ? { pic: key } : {}), ...(says ? { says } : {}) }); };
  function words(e: Element, line: Pick<WroteLine, 'k' | 'deep'>): void {
    let runs: WroteRun[] = [], some = false; const put = (r: WroteRun) => { const last = runs.at(-1); if (last && alike(last, r)) last.t += r.t; else runs.push(r); }, end = () => { const last = runs.at(-1); /* (a browser keeps an empty line open with a break) */ if (last?.t.endsWith('\n')) { last.t = last.t.slice(0, -1); if (!last.t) runs.pop(); } if (runs.length || !some) out.push({ ...line, runs }); some = true; runs = []; };
    const go = (n: Node, of: Omit<WroteRun, 't'>) => { for (const c of n.childNodes) {
      if (c.nodeType === 3) { const t = (c.textContent ?? '').replace(/[\t\r\n ]+/g, ' ').replace(/\u00a0/g, ' '); if (t) put({ t, ...of }); continue; } if (!(c instanceof Element) || c.matches('ul, ol')) continue; const form = FORMS[c.localName];
      if (c.localName === 'br') put({ t: '\n', ...of }); else if (c.localName === 'img') { if (runs.length) end(); some = true; thing(c); } else if (form) go(c, { ...of, [form]: true }); else if (c.localName === 'a') go(c, { ...of, href: c.getAttribute('href') ?? '' }); else if (c.matches('span, font, p, div') && !c.querySelector('p, div')) go(c, of); else whole = false;
    } }; go(e, {}); end();
  }
  function list(e: Element, deep: number): void {
    const k = e.localName === 'ul' ? 'bullet' : 'number'; for (const li of e.children) { if (li.matches('ul, ol')) { list(li, deep + 1); continue; } if (li.localName !== 'li') { whole = false; continue; } words(li, { k, ...(deep ? { deep } : {}) }); for (const x of li.children) if (x.matches('ul, ol')) list(x, deep + 1); }
  }
  for (const c of root.childNodes) {
    if (c.nodeType === 3) { if (c.textContent!.trim()) out.push({ k: 'text', runs: [{ t: c.textContent! }] }); continue; } if (!(c instanceof Element)) continue;
    if (c.matches('ul, ol')) list(c, 0); else if (c.localName === 'blockquote') { const its = [...c.children].filter((x) => x.localName in KINDS); if (its.length) for (const x of its) words(x, { k: 'quote' }); else words(c, { k: 'quote' }); } else if (KINDS[c.localName]) { if (c.localName === 'div' && c.querySelector('p, div, ul, ol, table')) whole = false; else words(c, { k: KINDS[c.localName]! }); } else if (c.localName === 'br') out.push({ k: 'text', runs: [] }); else thing(c);
  }
  return whole ? out : null;
}

const leads = (to: string) => /^(https?:|mailto:|tel:|\/(?!\/))/i.test(to);
/** The lines, as a piece of the page. Everything's made here, one thing at a time, so whatever they say it's only ever words. */
export function pageOf(lines: WroteLine[]): DocumentFragment {
  const all = document.createDocumentFragment(), lists: HTMLElement[] = []; const tag = <K extends keyof HTMLElementTagNameMap>(name: K) => document.createElement(name);
  const fill = (at: HTMLElement, runs: WroteRun[] = []) => { for (const r of runs) { let into: HTMLElement = at; const wrap = (name: 'a' | 'b' | 'i' | 'u' | 's' | 'code') => { const x = tag(name); into.appendChild(x); into = x; return x; }; if (r.href && leads(r.href)) wrap('a').setAttribute('href', r.href); if (r.b) wrap('b'); if (r.i) wrap('i'); if (r.u) wrap('u'); if (r.s) wrap('s'); if (r.code) wrap('code'); r.t.split('\n').forEach((t, n) => { if (n) into.appendChild(tag('br')); if (t) into.appendChild(document.createTextNode(t.replace(/ (?= )|^ | $/g, '\u00a0'))); }); } if (!at.textContent || at.lastChild?.nodeName === 'BR') at.appendChild(tag('br')); };
  let quote: HTMLElement | null = null;
  for (const l of lines) {
    if (l.k !== 'quote') quote = null;
    if (l.k === 'bullet' || l.k === 'number') {
      const deep = Math.max(0, Math.min(l.deep ?? 0, lists.length, 5)), name = l.k === 'bullet' ? 'ul' : 'ol'; lists.length = Math.min(lists.length, deep + 1); if (lists[deep] && lists[deep].localName !== name) lists.length = deep;
      if (!lists[deep]) { const x = tag(name); (deep ? lists[deep - 1]!.lastElementChild ?? lists[deep - 1]! : all).appendChild(x); lists.push(x); } const li = tag('li'); fill(li, l.runs); lists[deep]!.appendChild(li); continue;
    }
    lists.length = 0; if (l.k === 'thing') { const e = things.get(l.thing ?? 0); if (e) { const x = e.cloneNode(true) as Element; ids.set(x, l.thing!); things.set(l.thing!, x); if (x.localName === 'img') { const p = tag('p'); p.appendChild(x); all.appendChild(p); } else all.appendChild(x); } continue; }
    const at = tag(l.k === 'heading' ? 'h2' : l.k === 'small' ? 'h3' : 'p'); fill(at, l.runs); if (l.k === 'quote') { if (!quote) { quote = tag('blockquote'); all.appendChild(quote); } quote.appendChild(at); } else all.appendChild(at);
  }
  return all;
}
/** What the app says is there and isn't known by that number is from before this was opened: it's whichever there is that the app says nothing of, in the same order, so that no picture's lost. */
function found(at: HTMLElement, lines: WroteLine[]): WroteLine[] {
  const lost = (l: WroteLine) => l.k === 'thing' && !things.has(l.thing ?? 0); if (!lines.some(lost)) return lines; const said = new Set(lines.map((l) => l.thing)), left = (linesOf(at, () => undefined) ?? []).flatMap((l) => l.k === 'thing' && !said.has(l.thing) ? [l.thing!] : []);
  return lines.map((l) => { const n = lost(l) ? left.shift() : undefined; return n === undefined ? l : { ...l, thing: n }; });
}
/** Puts them in place of what's there, as if they'd been typed. */
export function wrote(at: HTMLElement, said: string): void {
  let lines: unknown; try { lines = JSON.parse(said); } catch { return; } if (!Array.isArray(lines) || lines.length > 5000) return; at.replaceChildren(pageOf(found(at, lines as WroteLine[]))); at.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: null }));
}
