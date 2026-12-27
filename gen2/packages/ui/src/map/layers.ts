// What's drawn on the land: lines, pieces of them, dots. One table says how each looks, for the engine and for the drawing that stands in its
// place until it's here. The colours are the design's own tokens, read off the page as they are now.
import type { GlMap, Layer } from './engine.d.ts';
import type { At, MapLine, MapProps, Tone } from './map.tsx';
import { good } from './camera.ts';
import { WORDS } from './style.ts';

type Dash = 'solid' | 'long' | 'dots' | 'short';
interface Look { ink: string; wide: number; dash: Dash; /** a pale edge, so that it stands off the land */ edge?: true; /** a wide dark edge: a main road */ busy?: true }
const line = (ink: string, wide = 1, dash: Dash = 'solid'): Look => ({ ink, wide, dash, edge: true }), behind = (dash: Dash): Look => ({ ink: '--mut', wide: .75, dash });
/** Kinds of ground differ by their dashes and never by colour alone; how hard is a colour, and is always named beside the map as well. */
export const LOOKS: Record<Tone, Look> = {
  way: line('--ink'), ridden: line('--ink'), paved: line('--ink'), gravel: line('--ink', 1, 'long'), rough: line('--ink', 1, 'dots'), unknown: line('--ink', .45), busy: { ...line('--ink'), busy: true }, other: behind('short'), done: behind('short'),
  effort1: line('--effort-1'), effort2: line('--effort-2'), effort3: line('--effort-3'), effort4: line('--effort-4'), effort5: line('--effort-5'), effort6: line('--effort-6'), effort7: line('--effort-7'),
};
/** In widths of the line. Its ends are round, which adds a width to each. */
export const DASHES: Record<Dash, number[] | null> = { solid: null, long: [2.6, 2.2], dots: [.01, 1.9], short: [.9, 2.1] };
const WIDE: [number, number][] = [[8, 3], [13, 4.6], [17, 8]], EDGE = 4.5, BUSY = 9;
/** How wide a line is there, for the drawing. */
export function wideAt(zoom: number): number { const i = WIDE.findIndex(([z]) => z >= zoom); if (i === 0) return WIDE[0]![1]; if (i < 0) return WIDE.at(-1)![1]; const [z0, a] = WIDE[i - 1]!, [z1, b] = WIDE[i]!; return a + (b - a) * (zoom - z0) / (z1 - z0); }

export interface Stretch { id: string; line: At[]; look: Look }
/** Every line as what it's drawn from, the least of them first: what's behind or beside, then the ones that matter. */
export function stretches(lines: readonly MapLine[] = []): Stretch[] {
  const out: Stretch[] = [];
  for (const l of lines) {
    const all = l.line.filter(good); if (all.length < 2) continue; const look = (t: Tone): Look => ({ ...LOOKS[t], ...(l.dotted ? { dash: 'dots' as const } : {}) }), base = l.tone ?? 'way', cut = (from: number, to: number, t: Tone) => { const part = l.line.slice(from, to + 1).filter(good); if (part.length > 1) out.push({ id: l.id, line: part, look: look(t) }); };
    if (!l.pieces?.length) { out.push({ id: l.id, line: all, look: look(base) }); continue; }
    // (busy lies along others: it's an edge under whatever the ground is, not ground of its own. What no piece covers is as the line is)
    const last = l.line.length - 1, ground = l.pieces.filter((p) => p.tone !== 'busy').map((p) => ({ ...p, from: Math.max(0, p.from), to: Math.min(last, p.to) })).filter((p) => p.to > p.from).sort((a, b) => a.from - b.from); let at = 0;
    for (const p of l.pieces) if (p.tone === 'busy') cut(Math.max(0, p.from), Math.min(last, p.to), 'busy');
    for (const p of ground) { if (p.from > at) cut(at, p.from, base); if (p.to > at) cut(Math.max(at, p.from), p.to, p.tone); at = Math.max(at, p.to); } if (at < last) cut(at, last, base);
  }
  const rank = (s: Stretch) => s.look.edge ? s.look.busy ? 1 : 2 : 0; return out.map((s, i) => [s, i] as const).sort(([a, i], [b, j]) => rank(a) - rank(b) || i - j).map(([s]) => s);
}

/** What a colour's token comes to on this page now, which is what the engine has to be told. */
export function inks(el: Element): (token: string) => string {
  const probe = document.createElement('span'), known = new Map<string, string>();
  return (t) => { let c = known.get(t); if (!c) { probe.style.color = `var(${t})`; el.appendChild(probe); c = getComputedStyle(probe).color; probe.remove(); known.set(t, c); } return c; };
}
const features = (all: object[]) => ({ type: 'FeatureCollection', features: all }), back = ([lat, lon]: At) => [lon, lat];
const lineData = (lines: MapProps['lines'], ink: (t: string) => string) => features(stretches(lines).map((s) => ({ type: 'Feature', properties: { ink: ink(s.look.ink), wide: s.look.wide, dash: s.look.dash, edge: !!s.look.edge, busy: !!s.look.busy }, geometry: { type: 'LineString', coordinates: s.line.map(back) } })));
const dotData = (dots: MapProps['dots'], ink: (t: string) => string) => features((dots ?? []).filter((d) => good(d.at)).map((d) => ({ type: 'Feature', properties: { id: d.id, ink: ink(LOOKS[d.tone].ink) }, geometry: { type: 'Point', coordinates: back(d.at) } })));
/** Puts them on, or puts them right: what's drawn, and in which of the two lights. */
export function draw(map: GlMap, { lines, dots }: Pick<MapProps, 'lines' | 'dots'>, el: Element): void {
  const ink = inks(el), has = map.getSource('lines'); if (has) { has.setData(lineData(lines, ink)); map.getSource('dots')!.setData(dotData(dots, ink)); map.setPaintProperty('line-edge', 'line-color', ink('--surface')); map.setPaintProperty('line-busy', 'line-color', ink('--mut')); map.setPaintProperty('dots', 'circle-stroke-color', ink('--surface')); return; }
  map.addSource('lines', { type: 'geojson', data: lineData(lines, ink), tolerance: .3 }); map.addSource('dots', { type: 'geojson', data: dotData(dots, ink) });
  const wide = (plus: number, k: unknown = 1) => ['interpolate', ['linear'], ['zoom'], ...WIDE.flatMap(([z, w]) => [z, ['+', ['*', w, k], plus]])], round = { 'line-cap': 'round', 'line-join': 'round' }, put = (id: string, filter: unknown, paint: Record<string, unknown>) => map.addLayer({ id, type: 'line', source: 'lines', filter, layout: round, paint } satisfies Layer, WORDS);
  const own = (dash: Dash, edge: boolean) => put(`line-${edge ? '' : 'behind-'}${dash}`, ['all', ['==', ['get', 'dash'], dash], ['==', ['get', 'edge'], edge], ['!', ['get', 'busy']]], { 'line-color': ['get', 'ink'], 'line-width': wide(0, ['get', 'wide']), ...(DASHES[dash] ? { 'line-dasharray': DASHES[dash] } : {}) });
  for (const d of Object.keys(DASHES) as Dash[]) own(d, false); put('line-busy', ['get', 'busy'], { 'line-color': ink('--mut'), 'line-width': wide(BUSY) }); put('line-edge', ['get', 'edge'], { 'line-color': ink('--surface'), 'line-width': wide(EDGE) }); for (const d of Object.keys(DASHES) as Dash[]) own(d, true);
  map.addLayer({ id: 'dots', type: 'circle', source: 'dots', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 3, 15, 6], 'circle-color': ['get', 'ink'], 'circle-stroke-color': ink('--surface'), 'circle-stroke-width': 1.5 } });
}
export { EDGE, BUSY };
