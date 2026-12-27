// The land under a line: OpenFreeMap's vector map of OpenStreetMap (the OpenMapTiles layers), drawn quietly in InFlite's own ground, by day and
// by night, so that what's put on it is always the loudest thing there. After the first generation's (fitness/mapstyle.js). Pure: no page, no network.
import type { Land, Layer, Style } from './engine.d.ts';

const DAY = {
  land: '#eae8e3', town: '#e3e0da', work: '#e0ddd8', park: '#d3dfcb', wood: '#c6d5bf', sand: '#eee5cf', water: '#b5cbe4', stream: '#a6c0de', building: '#dcd8d1', wall: '#cfcac2',
  edge: '#d3cfc7', road: '#ffffff', path: '#bdb7ab', big: '#fbf0d2', bigEdge: '#d9c693', rail: '#c2bdb4', border: '#8d8a84',
  name: '#2c322e', less: '#4a504c', least: '#5d6460', along: '#575d59', sea: '#3c6694', halo: '#f3f1eee6',
}, NIGHT: typeof DAY = {
  land: '#151930', town: '#1a1f39', work: '#1c213c', park: '#18302f', wood: '#16342e', sand: '#2a2a35', water: '#1b355b', stream: '#234470', building: '#20264a', wall: '#2a3057',
  edge: '#0f1226', road: '#383f66', path: '#454c76', big: '#5b5139', bigEdge: '#221f22', rail: '#3b4268', border: '#7d84a3',
  name: '#eef0f7', less: '#c9cee2', least: '#a9afc6', along: '#b9bfd6', sea: '#93b8e6', halo: '#0d1020d9',
};
const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']], zoom = (...stops: unknown[]) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops], shape = (...of: string[]) => ['match', ['geometry-type'], of, true, false];
const lines = shape('LineString', 'MultiLineString'), areas = shape('Polygon', 'MultiPolygon'), points = shape('Point', 'MultiPoint'), kind = (...of: string[]) => ['match', ['get', 'class'], of, true, false], open = ['!=', ['get', 'brunnel'], 'tunnel'], round = { 'line-cap': 'round', 'line-join': 'round' };
/** The first layer with words in it: what's drawn on the land goes under that, so that places can still be read. */
export const WORDS = 'water-names';
/** Drawn when a piece of the land isn't to be had: the same land from much farther off, stretched. (Off the edge of what's kept it would be bare) */
export const FAR = ['far-woods', 'far-parks', 'far-water', 'far-roads'];
/** `deep`: the closest zoom there are tiles for. A closer look stretches those. */
export function land(dark: boolean, from: Pick<Land, 'tiles' | 'letters'>, deep = 14): Style {
  const C = dark ? NIGHT : DAY, of = (id: string, type: Layer['type'], layer: string, filter: unknown, paint: Record<string, unknown>, more: Partial<Layer> = {}): Layer => ({ id, type, source: 'land', 'source-layer': layer, filter, paint, ...more });
  const fill = (id: string, layer: string, colour: string, classes?: string[], more: Record<string, unknown> = {}) => of(id, 'fill', layer, classes ? ['all', areas, kind(...classes)] : areas, { 'fill-color': colour, ...more }), hid = { visibility: 'none' }, far = (l: Layer, id: string): Layer => ({ ...l, id, source: 'far', minzoom: 10, layout: { ...l.layout, ...hid } });
  // (a road: its edge under it, each a little wider as you come in)
  const road = (id: string, classes: string[], colour: string, edge: string, wide: [number, number][], minzoom: number) => [['-edge', edge, 1.4] as const, ['', colour, 0] as const].map(([end, c, by]) => of(id + end, 'line', 'transportation', ['all', lines, kind(...classes), open], { 'line-color': c, 'line-width': zoom(...wide.flatMap(([z, w]) => [z, w + by])) }, { minzoom, layout: round }));
  const place = (id: string, classes: string[], size: unknown, colour: string, minzoom: number, font = 'Noto Sans Regular') => of(id, 'symbol', 'place', ['all', points, kind(...classes)], { 'text-color': colour, 'text-halo-color': C.halo, 'text-halo-width': 1.4, 'text-halo-blur': .5 }, { minzoom, layout: { 'text-field': NAME, 'text-font': [font], 'text-size': size, 'text-max-width': 8, 'text-padding': 6, 'symbol-sort-key': ['get', 'rank'] } });
  const woods = fill('woods', 'landcover', C.wood, ['wood', 'forest']), parks = fill('parks', 'park', C.park), water = of('water', 'fill', 'water', ['all', areas, open], { 'fill-color': C.water }), big = road('big', ['primary', 'trunk'], C.big, C.bigEdge, [[6, .5], [10, 1.6], [14, 4.5], [18, 22]], 6), motorway = road('motorway', ['motorway'], C.big, C.bigEdge, [[5, .6], [9, 1.8], [14, 5.5], [18, 26]], 5);
  return {
    version: 8, name: dark ? 'InFlite, night' : 'InFlite, day', /* (the page changes its light at once, and so does this) */ transition: { duration: 0, delay: 0 }, glyphs: from.letters, sources: { land: { type: 'vector', tiles: [from.tiles], minzoom: 0, maxzoom: deep }, far: { type: 'vector', tiles: [from.tiles], minzoom: 0, maxzoom: 10 } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': C.land } }, far(woods, 'far-woods'), far(parks, 'far-parks'), far(water, 'far-water'), far(motorway[1]!, 'far-roads'),
      fill('towns', 'landuse', C.town, ['residential', 'suburb', 'neighbourhood']), fill('works', 'landuse', C.work, ['commercial', 'industrial', 'retail', 'railway']),
      woods, fill('grass', 'landcover', C.park, ['grass', 'farmland', 'wetland'], { 'fill-opacity': .5 }), fill('sand', 'landcover', C.sand, ['sand']), parks, fill('pitches', 'landuse', C.park, ['pitch', 'playground', 'cemetery', 'stadium']),
      water, of('streams', 'line', 'waterway', ['all', lines, open], { 'line-color': C.stream, 'line-width': zoom(8, ['case', ['==', ['get', 'class'], 'river'], 1, .3], 16, ['case', ['==', ['get', 'class'], 'river'], 8, 2.5]) }, { layout: round }),
      { id: 'buildings', type: 'fill', source: 'land', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': C.building, 'fill-outline-color': C.wall, 'fill-opacity': zoom(14, 0, 15.5, 1) } },
      of('paths', 'line', 'transportation', ['all', lines, kind('path', 'track'), open], { 'line-color': C.path, 'line-width': zoom(13, .8, 18, 2.4), 'line-dasharray': [2, 1.5] }, { minzoom: 13, layout: round }),
      ...road('lanes', ['minor', 'service'], C.road, C.edge, [[11, .4], [14, 2.2], [18, 13]], 11), ...road('roads', ['tertiary', 'secondary'], C.road, C.edge, [[8, .5], [12, 1.8], [14, 3.4], [18, 18]], 8), ...big, ...motorway,
      of('rails', 'line', 'transportation', ['all', lines, kind('rail', 'transit'), open], { 'line-color': C.rail, 'line-width': zoom(10, .6, 16, 2), 'line-dasharray': [3, 2] }, { minzoom: 10 }),
      of('borders', 'line', 'boundary', ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], { 'line-color': C.border, 'line-opacity': .5, 'line-width': zoom(4, .6, 12, 1.4), 'line-dasharray': [3, 2] }),
      of(WORDS, 'symbol', 'water_name', points, { 'text-color': C.sea, 'text-halo-color': C.halo, 'text-halo-width': 1.2 }, { layout: { 'text-field': NAME, 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'text-max-width': 7, 'text-letter-spacing': .06 } }),
      of('road-names', 'symbol', 'transportation_name', ['all', lines, kind('primary', 'secondary', 'tertiary', 'minor', 'trunk')], { 'text-color': C.along, 'text-halo-color': C.halo, 'text-halo-width': 1.4 }, { minzoom: 13, layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': zoom(13, 10, 17, 13), 'text-max-angle': 30, 'text-padding': 8 } }),
      place('villages', ['village', 'hamlet', 'suburb', 'neighbourhood'], zoom(11, 11, 15, 14), C.least, 11), place('towns-names', ['town'], zoom(8, 11.5, 13, 15), C.less, 8), place('cities', ['city'], zoom(4, 12, 10, 17), C.name, 4, 'Noto Sans Bold'),
    ],
  };
}
