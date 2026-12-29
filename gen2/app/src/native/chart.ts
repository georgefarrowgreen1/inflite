// A map on a page, as the iPhone app's own: what's on it and where it's looked at from. What a finger does to it there comes back as a few words, and
// is understood here as it would have been on the page's.
import type { At, MapLine, MapProps } from '@inflite/ui/map/map.tsx';
import { inks, stretches } from '@inflite/ui/map/layers.ts';
import { seen } from '@inflite/ui/map/seen.ts';
import { isDark } from '@inflite/ui/map/theme.ts';
import { encode, flat, simpler } from '@inflite/fit/route/line.ts';
import type { Act, Chart, Part } from './paper.ts';

const MOST = 60, known = new Map<string, string>(), said = new WeakMap<At[], string>(), five = (a: At): At => [Math.round(a[0] * 1e5) / 1e5, Math.round(a[1] * 1e5) / 1e5], good = (a: At | undefined): a is At => !!a && Number.isFinite(a[0]) && Number.isFinite(a[1]) && Math.abs(a[0]) <= 90;
/** (a map says the same line again whenever anything on it changes. One that's very long is thinned by a few metres, which nobody sees) */
const wordsOf = (line: At[]): string => { let s = said.get(line); if (s === undefined) said.set(line, s = encode(line.length > 4000 ? simpler(line, 8) : line)); return s; };
/** The colour a kind of line has here, once in each light: finding out puts something on the page for a moment. */
function inkOf(el: Element, token: string, to: (c: string) => string | undefined): string | undefined { const k = `${token} ${isDark()}`; let c = known.get(k); if (c === undefined) known.set(k, c = to(inks(el)(token)) ?? ''); return c || undefined; }

export const mapped = (el: Element): MapProps | undefined => seen.get(el);
const cuts = new WeakMap<MapLine[], ReturnType<typeof stretches>>();
export function chartOf(el: Element, p: MapProps, o: { ink: (c: string) => string | undefined; foot: Part[]; acts: Act[] }): Omit<Extract<Part, { k: 'chart' }>, 'id'> {
  const holds = new Set((p.lines ?? []).filter((l) => l.hold).map((l) => l.id)); let all = p.lines ? cuts.get(p.lines) : []; if (!all) cuts.set(p.lines!, all = stretches(p.lines));
  const lines: Chart['lines'] = all.map((s) => { const own = s.look.ink === '--ink' || s.look.ink === '--mut' ? undefined : inkOf(el, s.look.ink, o.ink); return { id: s.id, line: wordsOf(s.line), wide: s.look.wide, ...(own ? { ink: own } : {}), ...(s.look.dash !== 'solid' ? { dash: s.look.dash } : {}), ...(s.look.edge ? {} : { behind: true as const }), ...(s.look.busy ? { busy: true as const } : {}), ...(holds.has(s.id) ? { hold: true as const } : {}) }; });
  const points = (p.points ?? []).filter((x) => good(x.at)), dots = [...(p.dots ?? []).filter((d) => good(d.at)).map((d) => ({ id: d.id, at: five(d.at) })), ...points.slice(MOST).map((x) => ({ id: x.id, at: five(x.at) }))].slice(0, 600), me = p.me && good(p.me.at) ? p.me : undefined;
  return { k: 'chart', label: p.label, size: p.size, lines, points: points.slice(0, MOST).map((x) => ({ id: x.id, at: five(x.at), kind: x.kind, label: x.label, ...(x.n !== undefined ? { n: x.n } : {}), ...(x.glyph ? { glyph: x.glyph } : {}), ...(x.picked ? { picked: true } : {}), ...(x.wrong ? { wrong: true } : {}), ...(x.moves && p.onMove ? { moves: true } : {}) })), ...(dots.length ? { dots } : {}),
    view: p.view.is === 'fit' ? { is: 'fit', key: p.view.key ?? '' } : p.view.is === 'at' ? { is: 'at', at: five(p.view.at), zoom: p.view.zoom } : { is: 'follow', ...(p.view.zoom ? { zoom: p.view.zoom } : {}), ...(p.view.turn ? { turn: true } : {}) },
    ...(me ? { me: { at: five(me.at), near: Math.round(me.near), ...(me.course !== undefined ? { course: Math.round(me.course) } : {}) } } : {}), ...(good(p.cursor) ? { cursor: five(p.cursor) } : {}), ...(p.chip ? { chip: p.chip } : {}), ...(p.onTap || p.onAway || p.onLine ? { taps: true } : {}), ...(p.onPoint ? { picks: true } : {}), ...(o.acts.length ? { acts: o.acts } : {}), ...(o.foot.length ? { foot: o.foot } : {}) };
}

/** The point of a line nearest to somewhere, and how many metres off the line that is. */
function nearest(line: At[], to: At): { index: number; off: number } {
  let index = 0, off = Infinity, least = Infinity; for (let i = 0; i < line.length; i++) {
    const [x, y] = flat(to, line[i]!), d = Math.hypot(x, y); if (d < least) { least = d; index = i; } off = Math.min(off, d); if (!i) continue;
    const [px, py] = flat(to, line[i - 1]!), dx = x - px, dy = y - py, all = dx * dx + dy * dy; if (all) { const f = Math.max(0, Math.min(1, -(px * dx + py * dy) / all)); off = Math.min(off, Math.hypot(px + dx * f, py + dy * f)); }
  } return { index, off };
}
const where = (x: unknown): At | undefined => { if (!Array.isArray(x) || x.length !== 2) return undefined; const a: At = [Number(x[0]), Number(x[1])]; return good(a) ? [Math.round(a[0] * 1e6) / 1e6, Math.round(a[1] * 1e6) / 1e6] : undefined; };
/** `point` and `line` are things pressed; `tap` the land, with how many metres a finger's as wide as; `move` a point that's been dragged, and `hold` a line, from where it was taken hold of. */
export function done(el: Element, words: string | undefined): void {
  const p = seen.get(el); if (!p || !words) return; let v: { t?: unknown; id?: unknown; at?: unknown; from?: unknown; near?: unknown }; try { v = JSON.parse(words) ?? {}; } catch { return; } const id = typeof v.id === 'string' ? v.id : '', at = where(v.at), from = where(v.from);
  if (v.t === 'point') { if (p.points?.some((x) => x.id === id) || p.dots?.some((x) => x.id === id)) p.onPoint?.(id); }
  else if (v.t === 'move') { if (at && p.points?.some((x) => x.id === id && x.moves)) p.onMove?.(id, at); }
  else if (v.t === 'hold') { const l = p.lines?.find((x) => x.id === id && x.hold); if (l && at && from) p.onHold?.(id, nearest(l.line, from).index, at, true); }
  else if (v.t === 'tap' && at) { const near = typeof v.near === 'number' ? v.near : 0, on = (p.lines ?? []).filter((l) => l.line.length > 1).map((l) => ({ l, ...nearest(l.line, at) })).filter((x) => x.off <= near).sort((a, b) => a.off - b.off)[0]; if (on?.l.hold && p.onLine) p.onLine(on.l.id); else if (p.onTap) p.onTap(at); else p.onAway?.(); }
}
