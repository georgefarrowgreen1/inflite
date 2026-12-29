// Every glyph says what colour its tile is, where InFlite is in glass (skin.ts). It comes with what tells the app of its pages
// (run.tsx), which is there whenever that is: a file to itself would cost the first load one more, as what it's made of is in that.
import { options } from 'preact';
import { Glyph, type GlyphName } from '@inflite/ui';

/** What colour a glyph's tile is, as in the app (Glow.pairs): any other is grey. glass.css has the colours. */
const OF = {
  amber: ['day', 'note', 'edit', 'key', 'home', 'sunrise', 'alert'], red: ['calendar', 'clock', 'repeat', 'flag', 'bell'], teal: ['list', 'check', 'waves', 'locate', 'pin'], blue: ['drop', 'folder', 'mail', 'attach', 'link'],
  green: ['people', 'chat', 'money', 'route', 'share'], violet: ['trip', 'image', 'video', 'astra', 'bird', 'emoji'], warm: ['fitness', 'bike', 'shoes', 'lap', 'record', 'play'], pink: ['heart', 'doctor', 'ill', 'plaster'],
} satisfies Record<string, GlyphName[]>;
let telling = false;
/** Has every glyph say what colour its tile would be (`data-of`), and those that are here already. Nothing says so in a browser, as nothing there would use it. */
export function tell(): void {
  if (telling) return; telling = true; const of = new Map<string, string>(), drawn = document.createElement('i'), had = new Map<string, string>(), was = options.vnode;
  for (const [colour, names] of Object.entries(OF)) for (const name of names) { const html = (Glyph({ name }).props as unknown as { dangerouslySetInnerHTML: { __html: string } }).dangerouslySetInnerHTML.__html; of.set(html, colour); drawn.innerHTML = `<svg>${html}</svg>`; had.set(drawn.firstElementChild!.innerHTML, colour); }
  options.vnode = (v) => { const p = v.type === 'svg' ? v.props as { class?: string; dangerouslySetInnerHTML?: { __html: string }; 'data-of'?: string } : null; if (p?.class === 'i-glyph') { const c = of.get(p.dangerouslySetInnerHTML?.__html ?? ''); if (c) p['data-of'] = c; } was?.(v); };
  for (const g of document.querySelectorAll<SVGElement>('svg.i-glyph')) { const c = had.get(g.innerHTML); if (c) g.dataset.of = c; }
}
