// How InFlite's own pages look inside the iPhone app: “InFlite in glass” (ios/Native/NATIVE.md, section 0), so that one of these and one the app draws are
// the same hand's. All of it is one stylesheet, packages/ui/src/glass.css, that nothing but the app ever asks for, and that changes nothing until the page
// says `data-in="glass"`. A browser, an older app, and an app whose own pages are turned off in Settings never see any of it.
import { signal } from '@preact/signals';
import { options } from 'preact';
import { Glyph, type GlyphName } from '@inflite/ui';

/** Where it is: tools/build.mjs puts its address here. */
declare const GLASS_FILE: string | undefined;
const KEPT = 'inflite:glass', root = () => document.documentElement;
/** Whether it's on, so that this page is see-through. */
export const worn = signal(false);
/** Whether it was on when InFlite was last open here, for the moment before the app's said which it is. */
export const wasGlass = (): boolean => { try { return localStorage.getItem(KEPT) === '1'; } catch { return false; } };
const keep = (on: boolean) => { try { if (on) localStorage.setItem(KEPT, '1'); else localStorage.removeItem(KEPT); } catch { /* storage is off */ } };

/** What colour a glyph's tile is, as in the app (Glow.pairs): any other is grey. glass.css has the colours. */
const OF = {
  amber: ['day', 'note', 'edit', 'key', 'home', 'sunrise', 'alert'], red: ['calendar', 'clock', 'repeat', 'flag', 'bell'], teal: ['list', 'check', 'waves', 'locate', 'pin'], blue: ['drop', 'folder', 'mail', 'attach', 'link'],
  green: ['people', 'chat', 'money', 'route', 'share'], violet: ['trip', 'image', 'video', 'astra', 'bird', 'emoji'], warm: ['fitness', 'bike', 'shoes', 'lap', 'record', 'play'], pink: ['heart', 'doctor', 'ill', 'plaster'],
} satisfies Record<string, GlyphName[]>;
let telling = false;
/** Has every glyph say what colour its tile would be (`data-of`), and those that are here already. Nothing says so in a browser, as nothing there would use it. */
function tell() {
  if (telling) return; telling = true; const of = new Map<string, string>(), drawn = document.createElement('i'), had = new Map<string, string>(), was = options.vnode;
  for (const [colour, names] of Object.entries(OF)) for (const name of names) { const html = (Glyph({ name }).props as unknown as { dangerouslySetInnerHTML: { __html: string } }).dangerouslySetInnerHTML.__html; of.set(html, colour); drawn.innerHTML = `<svg>${html}</svg>`; had.set(drawn.firstElementChild!.innerHTML, colour); }
  options.vnode = (v) => { const p = v.type === 'svg' ? v.props as { class?: string; dangerouslySetInnerHTML?: { __html: string }; 'data-of'?: string } : null; if (p?.class === 'i-glyph') { const c = of.get(p.dangerouslySetInnerHTML?.__html ?? ''); if (c) p['data-of'] = c; } was?.(v); };
  for (const g of document.querySelectorAll<SVGElement>('svg.i-glyph')) { const c = had.get(g.innerHTML); if (c) g.dataset.of = c; }
}

let sheet: HTMLLinkElement | null = null, wanted = false;
const show = () => { const on = wanted && !!sheet?.sheet; if (on) root().dataset.in = 'glass'; else delete root().dataset.in; worn.value = on; };
/** Puts it on, once it's all here, or takes it off. `online`: one that didn't come is asked for again when that changes. */
export function wear(on: boolean, online = true): void {
  wanted = on; keep(on); if (on) tell(); if (on && !sheet && online && typeof GLASS_FILE === 'string') {
    const link = sheet = document.createElement('link'); link.rel = 'stylesheet'; link.href = GLASS_FILE; link.onload = show; link.onerror = () => { link.remove(); if (sheet === link) sheet = null; }; document.head.append(link);
  }
  show();
}
