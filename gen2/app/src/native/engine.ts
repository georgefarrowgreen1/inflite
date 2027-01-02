// Astra's own screens, for reader.ts: setting up a ride, the garage, the sensors, a route to choose. They're the engine's (packages/astra/engine), with its own
// names for things, and everything on them is ordinary buttons and fields but two: the bike and rider, which the app draws itself from the same record the
// engine draws them from (`model`), and a few flat drawings, which go as pictures. The ride itself is never read: it's the engine's to draw.
import { rest8 } from './here.ts';
import type { Act, Part, Row } from './paper.ts';
import { base64 } from './small.ts';
import { paintsOf } from './studio-inks.ts';

/** What reader.ts has that these are made with. */
export interface Tools {
  part: (e: Element) => Part[]; inner: (e: Element) => Part[]; act: (e: Element) => Act; acts: (all: Act[]) => Part[]; list: (rows: Row[]) => Part[]; add: (out: Part[], p: Part) => void;
  can: (kind: string, name: string, f: (v?: string) => unknown) => string; id: (kind: string, name: string) => string; press: (e: Element) => () => void; field: (e: Element, label: string) => Part[];
  said: (e: Node | null | undefined) => string; called: (e: Element) => string; unseen: (e: Element) => boolean; say: (text: string, more?: { quiet?: true }) => Part; draws: (c: HTMLCanvasElement) => string | undefined; lose: (what: string) => void;
}
/** What the engine says its garage is a picture of (garageView, in alpine-scene.js). */
interface Seen { kit: number[]; style: Record<string, unknown>; angle: number; focus: string; record: () => Float32Array }
type Drawn = HTMLCanvasElement & { astraModel?: Seen };

/** The screens of it that are read. `STUDIO` is a page of its own, whatever address it's at; the others open over it. */
export const STUDIO = 'dialog.rr.as-studio', ENGINE = `${STUDIO}, dialog.as-route-browser, dialog.ax-board`;
/** What only the engine can draw: the world a ride's in, and the other windows on it, which are a road looked along before it's ridden, a ride that's watched, and a few people setting off together. The one thing of the web's the app ever lets be seen. */
export const WORLD = 'dialog.rr:not(.as-studio)[open], dialog.aj-scout[open], dialog.al-theatre[open], dialog.as-friend-countdown[open]';
const NONE = 'header.rr-bar, summary, .as-backdrop, .rr-eyebrow, .ag-rotate, .as-swatch, .as-trace, .as-brand';

const text64 = (a: Float32Array) => base64(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
const PRESS = 'button, a[href], input, select, label';
const FOCUS: Record<string, string> = { all: 'Full', bike: 'Bike', rider: 'Rider', fit: 'Top' };

/** What sets off, which is always at hand there: the button at the foot. */
export const setsOff = (root: Element): Element | null => root.querySelector(':scope > footer button.rr-main');

/** One thing on one of its screens, or null: it's nothing of the engine's own, and is read as anything else is. */
export function enginePart(e: Element, t: Tools): Part[] | null {
  const has = (c: string) => e.classList.contains(c), one = (s: string) => e.querySelector(s); if (e.matches(NONE) || e instanceof SVGElement && e.getBoundingClientRect().width < 40) return [];
  const bare = (x: Element) => [...x.querySelectorAll('small, .ac-slope, .ac-length')].reduce((s, y) => s.replace(t.said(y), ''), t.said(x)).trim();
  if (has('ag-display')) {
    const c = [...e.querySelectorAll<Drawn>('canvas')].find((x) => !x.hidden), m = c?.astraModel, turn = e.parentElement?.querySelector<HTMLInputElement>('.ag-rotate input[type="range"]'); if (!c) return [];
    if (!m) { const pic = t.draws(c); return pic ? [{ id: t.id('image', 'rider'), k: 'image', pic, says: 'Your rider and bike', shape: c.width / Math.max(1, c.height) }] : []; }
    return [{ id: t.can('turn', 'rider', (v) => { const n = Number(v); if (!turn || !Number.isFinite(n)) return; turn.value = String(((Math.round(n) % 360) + 360) % 360); turn.dispatchEvent(new Event('input', { bubbles: true })); }), k: 'model', says: c.getAttribute('aria-label') ?? 'Your rider and bike', record: text64(m.record()), angle: Math.round(m.angle), focus: m.focus in FOCUS ? m.focus : 'all' }];
  }
  if (e instanceof HTMLCanvasElement) { if (t.unseen(e)) return []; const pic = t.draws(e), says = e.getAttribute('aria-label') ?? ''; if (!pic) { t.lose('canvas'); return []; } return [{ id: t.id('image', says || 'drawing'), k: 'image', pic, says, shape: Math.round(e.width / Math.max(1, e.height) * 100) / 100 }]; }
  if (e.matches('dl.ag-data')) return [{ id: t.id('figures', e.getAttribute('aria-label') ?? ''), k: 'figures', items: [...e.querySelectorAll('dt')].map((d) => ({ value: t.said(d.nextElementSibling), label: t.said(d) })) }];
  if (has('aj-places')) return [t.say([...e.children].map(t.said).join(', '), { quiet: true })];
  // (a few numbers, each with what it is of; or a few things, each with more to say of it)
  if (e.children.length > 1 && e.children.length === e.childNodes.length && [...e.children].every((c) => !c.matches(PRESS) && !c.querySelector(PRESS) && c.querySelectorAll('b, strong').length === 1 && t.said(c) !== t.said(c.querySelector('b, strong')))) {
    const all = [...e.children].map((c) => { const value = t.said(c.querySelector('b, strong')); return { value, label: [...c.childNodes].map((n) => t.said(n)).filter((x) => x && x !== value).join(' · ') || t.said(c).replace(value, '').trim() }; });
    if (all.every((x) => /^\D{0,2}\d[^·]{0,10}$/.test(x.value))) return all.length > 6 ? [t.say(all.map((x) => `${x.label} ${x.value}`).join(', '), { quiet: true })] : [{ id: t.id('figures', all[0]!.label), k: 'figures', items: all }];
    return t.list(all.map((x) => ({ id: t.id('row', x.value), title: x.value, detail: x.label })));
  }
  // (a stage, with its number; or a name and what's to say of it)
  if (e.children.length === 2 && e.children.length === e.childNodes.length && !e.querySelector(`${PRESS}, canvas`)) {
    const [a, z] = [...e.children] as [Element, Element], b = z.querySelector(':scope > b, :scope > strong');
    if (b && /^\d+$/.test(t.said(a))) return t.list([{ id: t.id('row', t.said(b)), title: `${Number(t.said(a))}. ${t.said(b)}`, detail: bare(z).replace(t.said(b), '').trim() || t.said(z.querySelector('small')) }]);
  }
  // (which of a few it is: a switch, or rows where there's more to say of each)
  if (e.matches('[role="group"], .aj-tabs, .as-nav')) {
    const all = [...e.children].filter((x) => x.matches('button') && !t.unseen(x)), rest = [...e.childNodes].filter((n) => !(n instanceof HTMLButtonElement)); if (all.length < 2 || !all.every((b) => b.hasAttribute('aria-pressed'))) return null;
    const label = e.getAttribute('aria-label') ?? '', over = rest.map((n) => t.said(n)).filter(Boolean).join(' · ');
    if (!all.some((b) => b.querySelector('small, strong, .ac-slope'))) return [{ id: t.can('choose', label, (v) => (all[Number(v)] as HTMLElement | undefined)?.click()), k: 'choose', label, items: all.map((b, i) => ({ id: String(i), label: t.said(b) })), on: String(all.findIndex((b) => b.getAttribute('aria-pressed') === 'true')) }];
    const rows = t.list(all.map((b) => rowOf(b, t, bare(b)))), list = rows[0]; if (list?.k === 'list' && over) list.title = over; return rows;
  }
  // (what it opens is just under it)
  if (has('as-disclose')) { const open = e.getAttribute('aria-expanded') === 'true', under = document.getElementById(e.getAttribute('aria-controls') ?? '') ?? e.nextElementSibling, small = one('small'), head = bare(e); return [{ id: t.id('fold', head), k: 'fold', label: small ? `${head}: ${t.said(small)}` : head, open, press: t.can('fold', head, t.press(e)), parts: open && under ? t.inner(under).filter((p, i) => i || p.k !== 'list' || p.rows.length > 1 || !head.startsWith(p.rows[0]!.title)) : [] }]; }
  if (e.previousElementSibling?.matches('.as-disclose')) return [];
  if (e.matches('label') && one('select, input:not([type="checkbox"], [type="radio"], [type="file"])')) { const f = one('select, input')!, by = one(':scope > span:not([aria-hidden])'), its = t.field(f, t.said(by) || t.said({ childNodes: [...e.childNodes].filter((n) => n.nodeType === 3), nodeType: 1 } as unknown as Node) || t.called(f)), dot = one('.as-swatch'), was = its[0];
    // (a colour's chosen as itself, by an app that knows how)
    if (dot && was?.k === 'pick' && rest8()) { const as = paintsOf(was, Object.fromEntries([...(f as unknown as HTMLSelectElement).options].filter((o) => o.dataset['ink']).map((o) => [o.value, o.dataset['ink']])), getComputedStyle(dot).backgroundColor); if (as) return [{ id: was.id, k: 'paints', ...as }, ...its.slice(1)]; } return its; }
  if (/^h[2-4]$/.test(e.localName)) { const small = t.said(one('small')), text = bare(e); if (!text) return []; return [{ id: t.id('head', text), k: 'head', text, ...(small ? { says: small } : {}) }]; }
  // (setting off is in the page's corner, where it's always at hand: reader.ts)
  if (e.matches('footer')) return t.acts([...e.querySelectorAll('button:not(.rr-main)')].filter((x) => !t.unseen(x)).map(t.act)); if (e.matches('.as-route-row > span')) return [];
  if (has('al-key')) return [t.say([...e.children].map(t.said).filter(Boolean).join(', '), { quiet: true })];
  if (e.matches('button') && !one('canvas, img')) return one('small, strong') ? t.list([rowOf(e, t, bare(e))]) : t.acts([{ ...t.act(e), ...(e.classList.contains('rr-main') ? { kind: 'go' as const } : {}) }]);
  return null;
}
/** A button that says more than its name: a row, which says which is chosen. */
function rowOf(b: Element, t: Tools, bare: string): Row {
  const name = b.querySelector('strong, b'), title = b.querySelector('strong, b') ? t.said(name) : bare || t.called(b), said = [...b.querySelectorAll('small, .ac-slope, .ac-length')].map((x) => t.said(x).replace(/(\S)([↑↓])/g, '$1 $2')).filter((x) => x && x !== title).join(' · '), whole = b.getAttribute('aria-label') ?? title;
  return { id: t.id('row', title), title, ...(said ? { detail: said } : {}), press: t.can('open', whole, t.press(b)), ...(b.getAttribute('aria-pressed') === 'true' ? { chosen: true } : {}) };
}
