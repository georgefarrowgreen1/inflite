// Temperature, wind, gusts, air quality and UV over the map, for the app to draw as it draws the rain (./rain-paper.ts): an hour at a time, and what's said is for the middle of the map. Pure.
import { airWord, near, speed, uvWord, warmth, wayOf, type Fcast, type Units } from '../parts/sky.ts'; import { cap, timeAt } from '../parts/words.ts';
import { AGAIN, type Page } from './page-bits.ts'; import type { Part } from './paper.ts'; import type { RainStep } from './parts-late.ts';

export type Layer = 'temp' | 'wind' | 'gust' | 'aq' | 'uv'; export const HOURS = 13;
export const LAYERS: readonly { id: Layer | 'rain'; label: string }[] = [{ id: 'rain', label: 'Rain' }, { id: 'temp', label: 'Temperature' }, { id: 'wind', label: 'Wind' }, { id: 'gust', label: 'Gusts' }, { id: 'aq', label: 'Air' }, { id: 'uv', label: 'UV' }];
/** As the web's map has one: so many points each way, from the north west. */
export interface LayerGrid { n: number; north: number; south: number; west: number; east: number }
export interface LayerDrawn { from: number; g: LayerGrid; pics: string[]; values: (number | null)[][]; dirs?: (number | null)[][]; stops: [number, [number, number, number]][] }
export interface LayerAsked { f: Fcast; u: Units; kind: Layer; at: { lat: number; lon: number }; /** the map's been moved from the place it opened at */ away: boolean; drawn: LayerDrawn | null; lost: boolean; up: { href: string; label: string }; /** the weather in the middle of the map, once it's been moved */ there?: string; notes: Part[]; others: { id?: string; label: string; lat: number; lon: number; href: string }[] }

/** What a grid says of somewhere in it, between the four points about it. Null: it's outside, or they don't say. */
export function valueAt(g: LayerGrid, vals: (number | null)[], { lat, lon }: { lat: number; lon: number }): number | null {
  const n = g.n, y = (g.north - lat) / (g.north - g.south) * (n - 1), x = (lon - g.west) / (g.east - g.west) * (n - 1); if (!(x >= 0 && y >= 0 && x <= n - 1 && y <= n - 1)) return null;
  const r = Math.min(n - 2, Math.floor(y)), c = Math.min(n - 2, Math.floor(x)), v = [vals[r * n + c], vals[r * n + c + 1], vals[(r + 1) * n + c], vals[(r + 1) * n + c + 1]]; if (v.some((q) => q === null || q === undefined)) return null; const [a, b, d, e] = v as number[], i = x - c, j = y - r; return (a! * (1 - i) + b! * i) * (1 - j) + (d! * (1 - i) + e! * i) * j;
}
/** The nearest point's: a way it blows can't be halved. */
const nearest = (g: LayerGrid, vals: (number | null)[], p: { lat: number; lon: number }): number | null => vals[Math.round(Math.min(1, Math.max(0, (g.north - p.lat) / (g.north - g.south))) * (g.n - 1)) * g.n + Math.round(Math.min(1, Math.max(0, (p.lon - g.west) / (g.east - g.west))) * (g.n - 1))] ?? null;
const hex = (v: number, stops: LayerDrawn['stops']): string => { const k = Math.max(1, stops.findIndex(([s]) => s >= v) < 0 ? stops.length - 1 : stops.findIndex(([s]) => s >= v)), [a, x] = stops[k - 1]!, [b, y] = stops[k]!, t = Math.min(1, Math.max(0, (v - a) / (b - a))); return x.map((c, i) => Math.round(c + (y[i]! - c) * t).toString(16).padStart(2, '0')).join(''); };
function said(kind: Layer, v: number, u: Units, dir: number | null): { big: string; words: string } {
  if (kind === 'temp') return { big: warmth(v, u), words: 'Temperature' }; if (kind === 'aq') return { big: cap(airWord(Math.round(v))), words: `Air quality, ${Math.round(v)}` }; if (kind === 'uv') return { big: `UV ${Math.round(v)}`, words: cap(uvWord(v)) };
  return { big: speed(v, u), words: [kind === 'gust' ? 'Gusts' : 'Wind', dir === null ? '' : `from ${wayOf(dir)}`].filter(Boolean).join(' ') };
}
/** From what to what its bars are drawn: a few degrees aren't a mountain, and none of the rest goes under nought. */
function high(kind: Layer, all: number[]): (v: number) => number { const top = Math.max(...all), low = kind === 'temp' ? Math.min(...all) : 0, room = Math.max({ temp: 8, wind: 40, gust: 60, aq: 60, uv: 6 }[kind], top - low); return (v) => Math.round(Math.min(1, .12 + Math.max(0, v - low) / room * .88) * 100) / 100; }
export const THERE = 'Weather in the middle of the map';
export function layerPaper(a: LayerAsked): Page {
  const { f, kind, drawn: d, u } = a, zone = f.zone, name = LAYERS.find((l) => l.id === kind)!.label, all = d ? d.values.map((v) => valueAt(d.g, v, a.at)) : [], known = all.filter((v): v is number => v !== null), tall = known.length ? high(kind, known) : () => 0, where = a.away ? 'In the middle of the map' : f.place;
  const steps = d ? d.pics.map((pic, i): RainStep => { const v = all[i] ?? null, t = d.from + i * 36e5, time = i ? timeAt(zone, t) : 'Now', s = v === null ? null : said(kind, v, u, d.dirs && (kind === 'wind' || kind === 'gust') ? nearest(d.g, d.dirs[i]!, a.at) : null); return { time, says: s ? `${s.big}, ${s.words.charAt(0).toLowerCase()}${s.words.slice(1)}`.replace(', uV', ', UV') : 'Not known here', high: v === null ? 0 : tall(v), how: v === null ? 0 : 1, pic, ...(v === null ? {} : { ink: hex(v, d.stops) }), ...(i % 4 === 0 ? { mark: time } : {}) }; }) : [];
  const first = all[0] ?? null, now = first === null || !d ? null : said(kind, first, u, d.dirs && (kind === 'wind' || kind === 'gust') ? nearest(d.g, d.dirs[0]!, a.at) : null), box = d && { north: d.g.north, south: d.g.south, west: d.g.west, east: d.g.east };
  return { title: now?.big ?? name, says: now ? `${now.words}. ${where}.` : a.lost ? 'It didn’t come.' : d ? 'It isn’t known here.' : 'On its way', look: 'plain', up: a.up, acts: [...(a.there ? [{ id: 'there', label: THERE, glyph: 'sun', href: a.there }] : []), { id: AGAIN, label: 'Look again', glyph: 'repeat' }, { id: 'made', label: 'Where the map comes from', glyph: 'note' }], parts: [...a.notes, { id: 'layer', k: 'choose', label: 'What the map shows', on: kind, items: [...LAYERS] },
    { id: 'rain', k: 'rain', place: f.place, lat: f.lat, lon: f.lon, ...(box ? { box } : {}), steps, ...(!d && !a.lost ? { wait: true as const } : {}), others: a.others.filter((p) => !near(p, f)).slice(0, 40).map((p, i) => ({ id: p.id ?? `at${i}`, name: p.label, lat: p.lat, lon: p.lon, href: p.href })), ...(a.lost ? { note: `${name} didn’t come.`, again: { id: AGAIN, label: 'Try again' } } : {}) }] };
}
