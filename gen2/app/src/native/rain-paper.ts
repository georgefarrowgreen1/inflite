// The rain map, for the app to draw: the next few hours a quarter at a time, from the forecast this page has already (../screens/weather/map.tsx), and what else goes on the map. Pure.
import { drawn, hereSays, type Warning } from '../parts/rain-map.ts'; import { near, radarSays, spotFrom, spotHref, type Fcast, type Seen, type Units } from '../parts/sky.ts'; import { lengthName, timeAt } from '../parts/words.ts';
import { AGAIN, type Page } from './page-bits.ts'; import type { Act, Part } from './paper.ts'; import type { RainArea, RainBox, RainStep } from './parts-late.ts';

export const STEPS = 24, EVERY = 15 * 60e3, WHOLE = 'whole=1';
/** What the pictures of the rain are of, and which way it's going (rain-frames.ts). `pics` has one for each quarter of an hour since `from`, in order. */
export interface Drawn { from: number; box: RainBox; pics: string[]; /** in degrees from north, where the radar has seen it move */ blows?: number }
export interface Asked { f: Fcast; now: number; u: Units; seen: Seen | null; drawn: Drawn | null; /** they couldn't be made */ lost: boolean; warnings: Warning[]; here: Warning[]; /** that warnings aren't read here, or weren't just now */ note: string; others: { id?: string; label: string; lat: number; lon: number; home?: boolean; href: string }[]; query: string; off: boolean; notes: Part[] }
const LIGHT = .6, HEAVY = 4, FALLS = .05, HOUR = 36e5, WORDS = ['Dry', 'Light', 'Steady', 'Heavy'] as const;
interface Quarter { at: number; rate: number; snow: boolean }
const wet = (q: Quarter) => q.rate >= FALLS * 4, strong = (q: Quarter): RainStep['how'] => !wet(q) ? 0 : q.rate >= HEAVY ? 3 : q.rate >= LIGHT ? 2 : 1;
/** How much falls an hour, each quarter from this one: from the forecast's own quarters while they last, and then its hours. */
export function quartersOf(f: Fcast, now: number): Quarter[] {
  const first = Math.floor(now / EVERY) * EVERY, out: Quarter[] = [];
  for (let i = 0; i < STEPS; i++) {
    const at = first + i * EVERY, q = f.soon.find((s) => { const t = Date.parse(s.at); return t <= at && at < t + EVERY; }), h = f.hours.find((x) => { const t = Date.parse(x.at); return t <= at && at < t + HOUR; }); if (!q && !h) break;
    out.push({ at, rate: q ? q.mm * 4 : h!.rain || h!.sky === 'snow' ? h!.mm : 0, snow: q ? !!q.snow : h!.sky === 'snow' });
  }
  return out;
}
/** Which way it's going, in degrees from north, once it's going anywhere: 5 km an hour. */
export function blowsOf(d: { vx: number; vy: number } | null, lat: number): number | undefined { const km = 40075 / 2 ** 15 * Math.cos(lat * Math.PI / 180); return d && Math.hypot(d.vx, d.vy) * km * 60 >= 5 ? (Math.atan2(d.vx, -d.vy) * 180 / Math.PI + 360) % 360 : undefined; }
const clock = (zone: string, t: number) => { const s = timeAt(zone, t); return s === '12:00' ? 'noon' : s; };
/** When it's here and for how long, in a few words large and a few under them. */
export function rainWords(all: Quarter[], zone: string, now: number): { title: string; says: string } {
  const last = all[all.length - 1]; if (!last) return { title: 'The rain', says: 'The forecast doesn’t say yet.' }; const over = last.at + EVERY, a = all.findIndex(wet); if (a < 0) return { title: 'Dry for now', says: `Nothing’s forecast here before ${clock(zone, over)}` };
  let z = a; for (let i = a; i < all.length && (wet(all[i]!) || all[i + 1] && wet(all[i + 1]!)); i++) if (wet(all[i]!)) z = i;
  const its = all.slice(a, z + 1), snow = its.filter((q) => q.snow).length > its.length / 2, top = Math.max(...its.map(strong)) as 1 | 2 | 3, peak = its.filter((q) => strong(q) === top).length, from = Math.max(now, all[a]!.at), to = all[z]!.at + EVERY, whole = Math.max(5, Math.round((to - from) / 6e4 / 5) * 5), mins = peak === its.length ? whole : peak * 15, ends = z < all.length - 1;
  const it = snow ? { title: 'Snow', falling: 'Snowing now' } : { title: 'Here', falling: 'Raining now' }, much = `${WORDS[top]} for ${mins === 60 ? 'an hour' : lengthName(mins)}`;
  return { title: a === 0 ? it.falling : `${it.title} ${snow ? 'from' : 'by'} ${clock(zone, all[a]!.at)}`, says: ends ? `${much}, then ${peak === its.length ? 'dry' : 'gone'} by ${clock(zone, to)}` : `${much}, and still here at ${clock(zone, over)}` };
}
/** Each quarter as a bar, with a time under every second hour. */
export function stepsOf(all: Quarter[], zone: string, pics?: string[]): RainStep[] {
  let since = -9; return all.map((q, i) => {
    const time = timeAt(zone, q.at), how = strong(q), hour = time.endsWith(':00'), marks = i === 0 || hour && i >= 4 && i - since >= 8 && i < all.length - 1; if (marks && i) since = i;
    return { time: i ? time : 'Now', says: how ? `${WORDS[how]} ${q.snow ? 'snow' : 'rain'}` : 'Dry', high: how ? Math.round(Math.min(1, .16 + Math.sqrt(q.rate / 10) * .84) * 100) / 100 : 0, how, ...(q.snow && how ? { snow: true as const } : {}), ...(marks ? { mark: i ? time : 'Now' } : {}), ...(pics?.[i] ? { pic: pics[i] } : {}) };
  });
}
/** An area's edge, with no more of its points than are seen at this size. */
export const edgeOf = (r: number[], most = 160): number[] => { const n = r.length / 2, by = Math.max(1, Math.ceil(n / most)); return r.flatMap((x, i) => { const p = i >> 1; return p % by === 0 || p === n - 1 ? [Math.round(x * 1e4) / 1e4] : []; }); };
const AREAS = 24;
export const areasOf = (all: Warning[]): RainArea[] => all.flatMap((w) => { const d = drawn(w); return d.rings.map((r, i) => ({ id: `${w.id || w.title}:${i}:${w.from}`, level: w.level, ring: edgeOf(r) })); }).filter((a, i, them) => a.ring.length >= 8 && them.findIndex((x) => x.id === a.id) === i).slice(0, AREAS);

export function rainPaper(a: Asked): Page {
  const { f, now } = a, all = quartersOf(f, now), w = rainWords(all, f.zone, now), radar = radarSays(f, a.seen, now), falls = all.some(wet), areas = areasOf(a.warnings), first = a.here[0], lost = a.lost && !a.drawn;
  const more: Act[] = [{ id: 'places', label: 'Another place', glyph: 'pin' }, { id: 'layers', label: 'Temperature, wind and more', glyph: 'more', href: `/weather/map?${[a.query, WHOLE].filter(Boolean).join('&')}` }, ...(first ? [{ id: 'warnings', label: 'Warnings here', glyph: 'alert' }] : []), { id: AGAIN, label: 'Look again', glyph: 'repeat', ...(a.off ? { off: true as const } : {}) }, { id: 'made', label: 'Where the map comes from', glyph: 'note' }];
  return { title: radar?.label ?? w.title, says: radar?.say ?? w.says, look: 'plain', up: { href: spotHref(spotOf(a.query)), label: 'Weather' }, acts: more, parts: [...a.notes,
    { id: 'rain', k: 'rain', place: f.place, lat: f.lat, lon: f.lon, ...(a.drawn ? { box: a.drawn.box } : {}), steps: stepsOf(all, f.zone, a.drawn && all[0] ? a.drawn.pics.slice(Math.max(0, Math.round((all[0].at - a.drawn.from) / EVERY))) : undefined), ...(a.drawn?.blows !== undefined && falls ? { blows: Math.round(a.drawn.blows) } : {}), ...(!a.drawn && !a.lost ? { wait: true as const } : {}),
      others: a.others.filter((p) => !near(p, f)).slice(0, 40).map((p, i) => ({ id: p.id ?? `at${i}`, name: p.label, lat: p.lat, lon: p.lon, href: p.href })), ...(areas.length ? { areas } : {}), ...(first ? { warn: { id: 'warnings', level: first.level, label: hereSays(a.here, f.zone, now) } } : {}),
      ...(lost ? { note: 'The rain on the map didn’t come. The bars are the forecast’s.', again: { id: AGAIN, label: 'Try again' } } : a.note ? { note: a.note } : {}) }] };
}
const spotOf = (query: string) => spotFrom(Object.fromEntries(new URLSearchParams(query))) ?? {};
