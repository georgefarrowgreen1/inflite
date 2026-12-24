// Charts, read point by point by finger, mouse and key: a line, bars, the lie of the land, several on one clock, a session's shape, shares and meters.
// Four inks, and no more: the thing itself in ink, what it's compared with in a dashed grey, an amount in blue, and how hard in one warm ramp, always
// with its name beside it. What hasn't happened is dashed or hollow. Nothing here is ever drawn to two scales: `Traces` is for that.
import type { TargetedKeyboardEvent, TargetedPointerEvent, TargetedTouchEvent } from 'preact';
import { useId, useMemo, useRef, useState } from 'preact/hooks';
import { Button } from '../base.tsx';
import { Glyph } from '../glyphs.tsx';
import { Fold } from './parts.tsx';
import { scaleOf } from './weather-scale.ts';

/** How hard, from the ramp in tokens.css. Five grades take 1, 2, 3, 5 and 7. */
export type EffortLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** What each is called: "Easy", "Zone 2". One that's not given a name is "Level 2". */
export type LevelNames = Partial<Record<EffortLevel, string>>;
type Value = number | null | undefined;
const levelName = (names: LevelNames | undefined, n: EffortLevel) => names?.[n] ?? `Level ${n}`, isNumber = (v: Value): v is number => typeof v === 'number' && Number.isFinite(v);
const within = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n)), pc = (n: number) => `${Number(n.toFixed(2))}%`;
/** Things to say one after another, each its own sentence. */
const sentences = (all: (string | false | undefined)[]) => { const said = all.filter((x): x is string => !!x); return said.map((x, i) => i < said.length - 1 ? x.replace(/\.$/, '') : x).join('. '); };

/** What's been moved to here, or steered to from outside (by a map's dot, say): whichever was last. `key` changes when what's outside does. */
function useSteered<T>(given: T | undefined, first: T, key: unknown): [T, (x: T) => void] {
  const own = useRef(first), seen = useRef<unknown>(useSteered), [, draw] = useState({}); if (seen.current !== key) { seen.current = key; if (given !== undefined) own.current = given; }
  return [own.current, (x) => { own.current = x; draw({}); }];
}
/** Where along it a press or a pointer is, in pixels; or null for a finger that isn't pressing, or that has gone on to scroll the page. */
function alongOf(e: TargetedPointerEvent<HTMLElement>): { px: number; wide: number } | null {
  const el = e.currentTarget; if (!e.isPrimary) return null; if (e.type === 'pointerdown') el.setPointerCapture(e.pointerId); else if (e.pointerType !== 'mouse' && !el.hasPointerCapture(e.pointerId)) return null;
  const box = el.getBoundingClientRect(); return { px: e.clientX - box.left, wide: box.width || 1 };
}
/** Let go of a mouse on a chart and the arrow keys go on from there. (A finger's press moves nothing but what's read.) */
const thenKeys = (e: TargetedPointerEvent<HTMLElement>, slider?: HTMLElement | null) => { if (e.pointerType === 'mouse') (slider ?? e.currentTarget.querySelector('input'))?.focus({ preventScroll: true }); };
/** A finger that sets off sideways is the chart's, and the browser's told so: else it can take the lift for a flick, and spend the next press on stopping that.
 *  One that sets off up or down is left to scroll the page. */
let going: { x: number; y: number; along?: boolean } | null = null;
const sideways = {
  onTouchStart: (e: TargetedTouchEvent<HTMLDivElement>) => { const t = e.touches[0]!; going = e.touches.length > 1 ? null : { x: t.clientX, y: t.clientY }; },
  onTouchMove: (e: TargetedTouchEvent<HTMLDivElement>) => { const t = e.touches[0]!; if (!going) return; const x = Math.abs(t.clientX - going.x), y = Math.abs(t.clientY - going.y); if (going.along === undefined && x !== y) going.along = x > y; if (going.along && e.cancelable) e.preventDefault(); },
};
/** A line through what there is, `x` across and `y` down. Where there's no reading there's no line, and one by itself between two gaps is left to `lonelyOf`, to be a dot. */
function lineOf(values: Value[], x: (k: number) => number, y: (v: number) => number, from = 0, to = values.length - 1): string {
  let d = ''; for (let k = from, pen = false; k <= to; k++) { const v = values[k]; if (!isNumber(v)) { pen = false; continue; } if (!pen && (k === to || !isNumber(values[k + 1]))) continue; d += `${pen ? 'L' : 'M'}${x(k).toFixed(2)} ${y(v).toFixed(2)}`; pen = true; } return d;
}
const lonelyOf = (values: Value[], x: (k: number) => number, y: (v: number) => number, from = 0) => values.map((v, k) => k >= from && isNumber(v) && !isNumber(values[k - 1]) && !isNumber(values[k + 1]) ? `M${x(k).toFixed(2)} ${y(v).toFixed(2)}h0` : '').join('');
/** The same as corners of what's under it, down to `foot`: each stretch with readings by itself. */
function underOf(values: Value[], x: (k: number) => number, y: (v: number) => number, foot: number, from = 0, to = values.length - 1): [number, number][] {
  const out: [number, number][] = []; for (let k = from; k <= to; k++) { const v = values[k]; if (!isNumber(v)) continue; if (k === from || !isNumber(values[k - 1])) out.push([x(k), foot]); out.push([x(k), y(v)]); if (k === to || !isNumber(values[k + 1])) out.push([x(k), foot]); } return out;
}
const shapeOf = (corners: [number, number][]) => corners.length ? `M${corners.map(([a, b]) => `${a.toFixed(2)} ${b.toFixed(2)}`).join('L')}Z` : '';

/** The same figures as rows and columns. */
export const ReadTable = ({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) => <div class="i-chart-table" role="region" aria-label={caption} tabIndex={0}><table><caption class="i-sr">{caption}</caption><thead><tr>{head.map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => k ? <td key={k}>{c}</td> : <th scope="row" key={k}>{c}</th>)}</tr>)}</tbody></table></div>;
/** …one press away. */
function AsTable(of: { caption: string; head: string[]; rows: () => string[][] }) { const [open, set] = useState(false); return <Fold label="Show as a table" open={open} onToggle={set}>{open && <ReadTable caption={of.caption} head={of.head} rows={of.rows()} />}</Fold>; }

/** `at` and `said` are its reading in words, and `said` has to be enough by itself: that it's only expected, or how hard it was. A null `value` is a gap:
 *  no reading, never nought. `tick` is written under it; `start` marks where a new day begins. */
export interface ReadPoint { at: string; value: number | null; second?: number | null; said: string; tick?: string; start?: string; level?: EffortLevel }
export interface ReadPiece { from: number; to: number; as: 'paved' | 'gravel' | 'rough' | 'unknown'; label: string }
const GROUND = { paved: 'Paved', gravel: 'Gravel', rough: 'Rough', unknown: 'Not known' };
export interface ReadChartProps {
  /** `ground` is the lie of the land: a height at each place along the way */ kind?: 'line' | 'bar' | 'ground'; label: string; points: ReadPoint[]; /** the whole of it in a sentence */ summary: string; /** for its side */ format: (n: number) => string;
  zero?: boolean; /** the least it covers, so that a little doesn't look like a lot */ least?: number; short?: boolean; /** its two lines, or the two bars at each place, when there are two */ names?: [string, string]; /** the one it opens on */ first?: number;
  /** from this one on it hasn't happened */ ahead?: number; /** each a diamond, and what it says is said on reaching it */ marks?: { at: number; label: string }[];
  /** what the ground is made of, from one point to another */ pieces?: ReadPiece[]; levels?: LevelNames;
  /** steered from outside, and what's told of each move */ at?: number; onAt?: (i: number) => void; /** adds "Show as a table": when, and what's said of it. `rows` says more */ table?: { head: string[]; rows?: string[][] };
}
/** A chart someone can read a value from: drag along it, point at it, or use the arrow keys. What's under the line is written above it, and said by a
 *  screen reader. With nothing to show it's nothing: the screen says why. */
export function ReadChart({ kind = 'line', label, points, summary, format, zero, least, short, names, first = 0, ahead, marks, pieces, levels, at, onAt, table }: ReadChartProps) {
  const n = points.length, id = useId(), [on, set] = useSteered(at, first, at), bars = kind === 'bar', from = within(ahead ?? n, 0, n), x = (k: number) => (k + .5) / n * 100;
  const drawn = useMemo(() => {
    const one = points.map((p) => p.value), two = points.map((p) => p.second), both = two.some(isNumber), all = [...one, ...two].filter(isNumber); if (!all.length) return null;
    // (all the same, it runs through the middle: along the foot it would read as nought. And no two lines at the side ever say the same)
    const flat = !zero && !bars && all.every((v) => v === all[0]), scale = (over?: number) => scaleOf(flat ? [all[0]! < 0 ? all[0]! - (over ?? 1) / 2 : Math.max(0, all[0]! - (over ?? 1) / 2), ...all, all[0]! + (all[0] ? (over ?? 1) / 2 : 0)] : all, { zero: zero || bars, least: over });
    let side = scale(least); for (let k = 0; k < 6 && new Set(side.map(format)).size < side.length; k++) side = scale((side[side.length - 1]! - side[0]!) * 1.5);
    const lo = side[0]!, hi = side[side.length - 1]!, y = (v: number) => 100 - (v - lo) / (hi - lo) * 100, foot = zero || bars ? y(0) : 100, days = points.flatMap((q, k) => q.start && k ? [k] : []), last = Math.max(0, from - 1);
    const lines = <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{side.map((v) => <path key={v} data-part={v === 0 && lo < 0 ? 'zero' : 'grid'} d={`M0 ${y(v)}H100`} />)}{days.map((k) => <path key={k} data-part="day" d={`M${k / n * 100} 0V100`} />)}
      {!bars && <>{kind === 'line' && <path data-part="area" d={shapeOf(underOf(one, x, y, foot, 0, from - 1))} />}{both && <path data-part="second" d={lineOf(two, x, y)} />}<path data-part="line" d={lineOf(one, x, y, 0, from - 1)} /><path data-part="dot" d={lonelyOf(one.slice(0, from), x, y)} />{both && <path data-part="dot" data-second d={lonelyOf(two, x, y)} />}{from < n && <><path data-part="ahead" d={lineOf(one, x, y, last)} /><path data-part="dot" data-ahead d={lonelyOf(one, x, y, from)} /></>}</>}</svg>;
    const land = kind === 'ground' && <div class="i-chart-ground" aria-hidden="true" style={{ '--land': `polygon(${underOf(one, x, y, 100).map(([a, b]) => `${pc(a)} ${pc(b)}`).join(',')})` }}>{pieces?.map((p) => <i key={`${p.from} ${p.as}`} data-as={p.as} style={{ '--a': pc(x(p.from)), '--w': pc(x(within(p.to, 0, n - 1)) - x(p.from)) }} />)}</div>;
    const block = (v: Value, k: number, j: number) => isNumber(v) && v !== 0 && <i key={`${k} ${j}`} data-part={j ? 'other' : 'bar'} data-level={j ? undefined : points[k]!.level} data-ahead={k >= from || undefined} data-down={v < 0 || undefined} style={{ '--x': pc(x(k)), '--t': pc(Math.min(y(v), foot)), '--v': pc(Math.abs(y(v) - foot)) }} />;
    return { side, y, days, both, body: <>{land}{lines}{bars && <div class="i-chart-bars" aria-hidden="true" data-two={both || undefined} style={{ '--n': n }}>{points.flatMap((p, k) => [block(p.value, k, 0), both && block(p.second, k, 1)])}</div>}</> };
  }, [points, kind, zero, least, from, pieces]);
  if (!drawn) return null;
  const { side, y, days, both, body } = drawn, i = within(on, 0, n - 1), p = points[i]!, high = (k: number) => { const v = points[k]!.value; return isNumber(v) ? y(v) : 100; }, flags = (marks ?? []).filter((m, k, all) => points[m.at] && all.findIndex((o) => o.at === m.at && o.label === m.label) === k), groundAt = (k: number) => (pieces?.find((q) => k >= q.from && k < q.to) ?? pieces?.find((q) => k === q.to))?.label;
  const here = flags.filter((m) => m.at === i).map((m) => m.label), under = groundAt(i), said = p.said || 'No reading', go = (k: number) => { if (k === i) return; set(k); onAt?.(k); };
  // (a mark is easy to land on, however many points there are: near enough is there)
  const move = (e: TargetedPointerEvent<HTMLDivElement>) => { const a = alongOf(e); if (!a) return; const off = (k: number) => Math.abs(x(k) / 100 * a.wide - a.px), near = flags.map((m) => m.at).filter((k) => off(k) <= 8).sort((j, k) => off(j) - off(k))[0]; go(near ?? within(Math.floor(a.px / a.wide * n), 0, n - 1)); };
  const same = flags.length > 0 && flags.every((m) => m.label === flags[0]!.label), kinds = (Object.keys(GROUND) as ReadPiece['as'][]).filter((k) => pieces?.some((q) => q.as === k)), hard = ([1, 2, 3, 4, 5, 6, 7] as const).filter((l) => points.some((q) => q.level === l)), sort = bars ? 'bar' : 'line';
  const key = [...(names ? [<span key="one"><i data-of={sort} />{names[0]}</span>, <span key="two"><i data-of={sort} data-second />{names[1]}</span>] : []), ...hard.map((l) => <span key={l}><i data-of="bar" data-level={l} />{levelName(levels, l)}</span>), ...(from < n ? [<span key="ahead"><i data-of={sort} data-ahead />Still to come</span>] : []), ...kinds.map((k) => <span key={k}><i data-of="ground" data-as={k} />{GROUND[k]}</span>), ...(same ? [<span key="mark"><i data-of="mark" />{flags[0]!.label}</span>] : [])];
  const ticks = points.flatMap((q, k) => q.tick ? [k] : []), wide = Math.max(...side.map((v) => format(v).length));
  return <div class="i-chart-whole" data-short={short || undefined} style={{ '--wide': wide }}><p class="i-chart-read" aria-hidden="true" data-more={!!(marks || pieces) || undefined}><b>{p.at}</b><span>{said}</span>{here.map((l) => <span key={l} data-mark>{l}</span>)}{under && <span>{under}</span>}</p>
    <div class="i-chart-body"><div class="i-chart-y" aria-hidden="true">{side.map((v) => <span key={v} style={{ '--y': pc(y(v)) }}>{format(v)}</span>)}</div>
      <div class="i-chart-plot" {...sideways} onPointerDown={move} onPointerMove={move} onPointerUp={thenKeys}>{body}
        {days.map((k, d) => { const room = (days[d + 1] ?? n) - k; return room / n > .15 && <span class="i-chart-day" key={k} aria-hidden="true" style={{ '--x': pc(k / n * 100), '--room': pc(room / n * 100) }}>{points[k]!.start}</span>; })}
        {flags.map((m) => <i key={`${m.at} ${m.label}`} class="i-chart-mark" style={{ '--x': pc(x(m.at)), '--y': pc(high(m.at)) }} />)}
        <i class="i-chart-at" style={{ '--x': pc(x(i)), '--y': pc(high(i)), '--n': n }} data-bar={bars || undefined} data-none={!isNumber(p.value) || undefined} />{!bars && both && isNumber(p.second) && <i class="i-chart-too" style={{ '--x': pc(x(i)), '--y': pc(y(p.second)) }} />}
        <input type="range" min={0} max={n - 1} step={1} value={i} aria-label={label} aria-valuetext={`${p.at}: ${sentences([said, ...here, under])}`} aria-describedby={id} onInput={(e) => go(Number(e.currentTarget.value))} /></div>
      <div class="i-chart-x" aria-hidden="true" data-many={ticks.length > 7 ? 'all' : ticks.length > 4 ? 'some' : undefined}>{ticks.map((k) => <span key={k} data-end={x(k) > 95 || undefined} data-late={x(k) > 80 || undefined} style={{ '--x': pc(x(k)) }}>{points[k]!.tick}</span>)}</div></div>
    {key.length > 0 && <p class="i-chart-key" aria-hidden="true">{key}</p>}<p class="i-sr" id={id}>{summary}</p>
    {table && <AsTable caption={label} head={table.head} rows={() => table.rows ?? points.map((q, k) => [q.at, sentences([q.said || 'No reading', ...flags.filter((m) => m.at === k).map((m) => m.label), groundAt(k)])])} />}</div>;
}

/* ---- how two figures go together ---- */
/** One thing with both, in the chart's own numbers. `at` and `said` are its reading in words. */
export interface Dot { x: number; y: number; at: string; said: string }
/** Something in one figure against another: a dot each, with a dashed line through the middle of them when they go together. Point at one to read it, press it to
 *  stay on it (`onAt`), or go along them with the arrow keys, in the order `dots` come. Both names are written on it, so it's read without what chose them. */
export function Dots({ label, dots, summary, across, up, line, at, onAt, table }: { label: string; dots: Dot[]; summary: string; across: { name: string; format: (n: number) => string; least?: number }; up: { name: string; format: (n: number) => string; least?: number }; /** from, and to */ line?: [number, number, number, number]; at?: number; onAt?: (i: number) => void; table?: { head: [string, string] } }) {
  const id = useId(), [on, set] = useSteered(at, dots.length - 1, at), [over, point] = useState<number | null>(null), drawn = useMemo(() => {
    if (!dots.length) return null; const side = (all: number[], f: (n: number) => string, least?: number) => { let s = scaleOf(all, { least }); for (let k = 0; k < 6 && new Set(s.map(f)).size < s.length; k++) s = scaleOf(all, { least: (s.at(-1)! - s[0]!) * 1.5 }); return s; }, of = (s: number[]) => (v: number) => (v - s[0]!) / (s.at(-1)! - s[0]!) * 100;
    const h = side(dots.map((d) => d.x), across.format, across.least), v = side(dots.map((d) => d.y), up.format, up.least), x = of(h), y = (n: number) => 100 - of(v)(n);
    // (the line stops at the edge, where it would go over or under)
    const ends = line && (() => { const [a, b, c, d] = [x(line[0]), y(line[1]), x(line[2]), y(line[3])], put = (px: number) => within(b + (c === a ? 0 : (d - b) * (px - a) / (c - a)), 0, 100), cut = (px: number, py: number) => d === b || py >= 0 && py <= 100 ? px : a + (within(py, 0, 100) - b) * (c - a) / (d - b), p = cut(a, b), q = cut(c, d); return `M${p.toFixed(2)} ${put(p).toFixed(2)}L${q.toFixed(2)} ${put(q).toFixed(2)}`; })();
    return { h, v, x, y, body: <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{v.map((n) => <path key={n} data-part="grid" d={`M0 ${y(n)}H100`} />)}<path data-part="dot" data-many d={dots.map((d) => `M${x(d.x).toFixed(2)} ${y(d.y).toFixed(2)}h0`).join('')} />{ends && <path data-part="second" d={ends} />}</svg> };
  }, [dots, line?.join(), across.format, up.format]);
  if (!drawn) return null; const { h, v, x, y, body } = drawn, i = within(over ?? on, 0, dots.length - 1), d = dots[i]!, go = (k: number) => { point(null); if (k === on) return; set(k); onAt?.(k); };
  const move = (e: TargetedPointerEvent<HTMLDivElement>) => { const a = alongOf(e); if (!a) return; const box = e.currentTarget.getBoundingClientRect(), py = e.clientY - box.top; let best = i, by = Infinity; dots.forEach((q, k) => { const off = Math.hypot(x(q.x) / 100 * box.width - a.px, y(q.y) / 100 * box.height - py); if (off < by) { by = off; best = k; } }); /* (a mouse going by only reads them, or what's been chosen would change on the way to whatever's under the chart) */ if (e.type === 'pointerdown' || e.buttons) go(best); else point(best); };
  return <div class="i-chart-whole" data-dots style={{ '--wide': Math.max(...v.map((n) => up.format(n).length)) }}><p class="i-chart-read" aria-hidden="true"><b>{d.at}</b><span>{d.said}</span></p><p class="i-chart-name" aria-hidden="true">{up.name}</p>
    <div class="i-chart-body"><div class="i-chart-y" aria-hidden="true">{v.map((n) => <span key={n} style={{ '--y': pc(y(n)) }}>{up.format(n)}</span>)}</div>
      <div class="i-chart-plot" {...sideways} onPointerDown={move} onPointerMove={move} onPointerLeave={() => point(null)} onPointerUp={thenKeys}>{body}<i class="i-chart-at" data-dot style={{ '--x': pc(x(d.x)), '--y': pc(y(d.y)) }} />
        <input type="range" min={0} max={dots.length - 1} step={1} value={i} aria-label={label} aria-valuetext={`${d.at}: ${d.said}`} aria-describedby={id} onInput={(e) => go(Number(e.currentTarget.value))} /></div>
      <div class="i-chart-x" aria-hidden="true">{h.map((n, k) => <span key={n} data-start={!k || undefined} data-end={k === h.length - 1 || undefined} style={{ '--x': pc(x(n)) }}>{across.format(n)}</span>)}</div></div>
    <p class="i-chart-name" data-of="across" aria-hidden="true">{across.name}</p><p class="i-sr" id={id}>{summary}</p>{table && <AsTable caption={label} head={table.head} rows={() => dots.map((q) => [q.at, q.said])} />}</div>;
}

/* ---- several on one clock ---- */
/** One reading, all the way along, with its own scale written beside it. `ground` fills under it: for height. */
export interface Lane { name: string; unit: string; values: (number | null)[]; format: (n: number) => string; ground?: boolean }
/** From one place on the clock to another. */
export type Stretch = [from: number, to: number];
const FINE = 600, drawnLanes = new WeakMap<object, { n: number; lo: number; hi: number; line: string; dots: string; under: string } | null>();
/** One lane drawn: kept with its values, since they stay as they are while someone moves along them. More readings than there's room for are drawn as
 *  the mean of each few. What's read is always the reading itself. */
function laneOf(values: (number | null)[], n: number) {
  const had = drawnLanes.get(values); if (had !== undefined && (had === null || had.n === n)) return had; const each = Math.max(1, Math.ceil(n / FINE)), mean: Value[] = [];
  for (let k = 0; k < n; k += each) { let sum = 0, c = 0; for (let j = k; j < Math.min(n, k + each); j++) { const v = values[j]; if (isNumber(v)) { sum += v; c++; } } mean.push(c ? sum / c : null); }
  const all = mean.filter(isNumber); if (!all.length) { drawnLanes.set(values, null); return null; }
  let lo = Infinity, hi = -Infinity; for (const v of all) { lo = Math.min(lo, v); hi = Math.max(hi, v); } if (hi === lo) { hi += 1; if (lo) lo = lo > 0 ? Math.max(0, lo - 1) : lo - 1; }
  const x = (k: number) => Math.min(n, k * each + Math.min(each, n - k * each) / 2) / n * 100, y = (v: number) => 100 - (v - lo) / (hi - lo) * 100, made = { n, lo, hi, line: lineOf(mean, x, y), dots: lonelyOf(mean, x, y), under: shapeOf(underOf(mean, x, y, 100)) }; drawnLanes.set(values, made); return made;
}
/** Several readings of one ride, one under another on one clock, with one line down them all: never two scales on one chart. Drag with a mouse, hold Shift
 *  with the arrows, or use the button under it, to mark a stretch: null when it's cleared. */
export function Traces({ label, clock, lanes, at, onAt, stretch, onStretch, table }: { label: string; /** each place along it, in words */ clock: string[]; lanes: Lane[]; at?: number; onAt?: (i: number) => void; stretch?: Stretch | null; onStretch?: (s: Stretch | null) => void; /** adds "Show as a table", of two dozen places along it: what the clock is called */ table?: { head: string } }) {
  const n = clock.length, id = useId(), [on, set] = useSteered(at, 0, at), [part, mark] = useSteered<Stretch | null>(stretch ?? null, null, stretch?.join()), [start, begin] = useState<number | null>(null), press = useRef<{ k: number; px: number } | null>(null), slider = useRef<HTMLInputElement>(null);
  const all = lanes.flatMap((l) => { const d = n ? laneOf(l.values, n) : null; return d ? [{ ...l, ...d }] : []; }); if (!all.length) return null;
  const i = within(on, 0, n - 1), s = part && [within(part[0], 0, n - 1), within(part[1], 0, n - 1)] as Stretch, x = (k: number) => (k + .5) / n * 100, read = (l: Lane, k: number) => { const v = l.values[k]; return isNumber(v) ? `${l.format(v)} ${l.unit}`.trim() : 'no reading'; };
  const go = (k: number) => { if (k === i) return; set(k); onAt?.(k); }, span = (a: number, b: number) => { const next: Stretch | null = a === b ? null : [Math.min(a, b), Math.max(a, b)]; if (next?.join() === part?.join()) return; mark(next); onStretch?.(next); }, clear = () => { begin(null); if (part) { mark(null); onStretch?.(null); } };
  const move = (e: TargetedPointerEvent<HTMLDivElement>) => {
    const a = alongOf(e); if (!a) return; const k = within(Math.floor(a.px / a.wide * n), 0, n - 1), mouse = e.pointerType === 'mouse', down = e.type === 'pointerdown'; if (down) press.current = { k, px: a.px }; go(k); if (!onStretch) return;
    if (start !== null) { if (!mouse || e.buttons & 1) span(start, k); } else if (mouse && !down && e.buttons & 1 && press.current && Math.abs(a.px - press.current.px) > 4) span(press.current.k, k);
  };
  const keys = (e: TargetedKeyboardEvent<HTMLDivElement>) => {
    if (!onStretch) return; if (e.key === 'Escape' && (part || start !== null)) { e.preventDefault(); e.stopPropagation(); return clear(); } if (!e.shiftKey || e.target !== slider.current) return; const far = Math.max(1, Math.round(n / 10));
    const to = { ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, PageUp: i + far, PageDown: i - far, Home: 0, End: n - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); const k = within(to, 0, n - 1), held = start ?? (s ? i === s[1] ? s[0] : i === s[0] ? s[1] : i : i); go(k); span(held, k);
  };
  const said = s && `${clock[s[0]]} to ${clock[s[1]]}`, each = Math.max(1, Math.ceil((n - 1) / 24));
  return <div class="i-chart-whole" onKeyDown={keys}><p class="i-chart-read" aria-hidden="true"><b>{clock[i]}</b>{said ? <span data-stretch>{said}</span> : start !== null && <span>Move along to where it ends</span>}</p>
    <div class="i-chart-traces">{all.map((l) => { const v = l.values[i], y = isNumber(v) ? within(100 - (v - l.lo) / (l.hi - l.lo) * 100, 0, 100) : 100; return <div class="i-chart-trace" key={l.name}><p aria-hidden="true"><b>{isNumber(v) ? l.format(v) : '–'}{isNumber(v) && l.unit && <small>{l.unit}</small>}</b><span>{l.name}</span></p><div class="i-chart-ends" aria-hidden="true"><span>{l.format(l.hi)}</span><span>{l.format(l.lo)}</span></div>
      <div class="i-chart-plot" {...sideways} onPointerDown={move} onPointerMove={move} onPointerUp={(e) => { press.current = null; thenKeys(e, slider.current); }}><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path data-part="grid" d="M0 0H100M0 100H100" />{l.ground && <path data-part="ground" d={l.under} />}<path data-part="line" d={l.line} /><path data-part="dot" d={l.dots} /></svg>
        {s && <i class="i-chart-band" style={{ '--a': pc(x(s[0])), '--w': pc(x(s[1]) - x(s[0])) }} />}<i class="i-chart-at" style={{ '--x': pc(x(i)), '--y': pc(y) }} data-none={!isNumber(v) || undefined} /></div></div>; })}
      <input ref={slider} type="range" min={0} max={n - 1} step={1} value={i} aria-label={label} aria-valuetext={sentences([`${clock[i]}: ${all.map((l) => `${l.name} ${read(l, i)}`).join(', ')}`, said ? `Marked from ${said}` : undefined])} aria-describedby={onStretch ? id : undefined} onInput={(e) => { const k = Number(e.currentTarget.value); go(k); if (start !== null) span(start, k); }} /></div>
    {onStretch && <><p class="i-sr" id={id}>Hold Shift with the arrow keys to mark a stretch.</p><div class="i-chart-do">{start !== null ? <Button kind="plain" onClick={() => { begin(null); if (!part) slider.current?.focus(); }}>End it here</Button> : s ? <Button kind="plain" onClick={clear}>Clear the stretch</Button> : <Button kind="plain" onClick={() => { begin(i); slider.current?.focus(); }}>Mark a stretch from here</Button>}</div></>}
    {table && <AsTable caption={label} head={[table.head, ...all.map((l) => l.name)]} rows={() => { const some = Array.from({ length: Math.floor((n - 1) / each) + 1 }, (_, k) => k * each); if (some[some.length - 1] !== n - 1) some.push(n - 1); return some.map((k) => [clock[k]!, ...all.map((l) => read(l, k))]); }} />}</div>;
}

/* ---- a session's shape ---- */
/** `from` and `to` are how hard, where 1 is what they can hold for an hour; they differ when it builds up or eases off. `open` is as they like. */
export interface ShapeStep { minutes: number; from: number; to: number; level: EffortLevel; open?: boolean }
/** 90 is "1 h 30 min", and half of one is "30 sec". */
const lasts = (minutes: number) => { const all = Math.round(minutes * 60), h = Math.floor(all / 3600), m = Math.floor(all / 60) % 60, s = all % 60; return [h && `${h} h`, m && `${m} min`, s && `${s} sec`].filter(Boolean).join(' ') || '0 min'; };
/** A workout: as wide as it's long and as tall as it's hard. `small` is for a row, whose words say it. Otherwise it has its clock under it, what each colour is,
 *  every step for a screen reader and, with `format`, how hard at its side. `now` is how many minutes in they are. */
export function Shape({ steps, now, small, label, levels, format }: { steps: ShapeStep[]; now?: number; small?: boolean; label: string; levels?: LevelNames; /** 1 as "250 W", say */ format?: (n: number) => string }) {
  const all = steps.reduce((n, s) => n + s.minutes, 0); if (!(all > 0)) return null; const tall = (s: ShapeStep) => s.open ? [Math.max(s.from, s.to) || .6, Math.max(s.from, s.to) || .6] as const : [s.from, s.to] as const, top = Math.max(1.2, ...steps.flatMap((s) => tall(s).map((v) => v * 1.08))), y = (v: number) => 100 - Math.max(.03, v / top) * 100; let far = 0;
  const blocks = steps.map((s, k) => { const x = far / all * 100, w = s.minutes / all * 100, [a, b] = tall(s); far += s.minutes; return <i key={k} data-level={s.open ? undefined : s.level} data-open={s.open || undefined} style={{ '--x': pc(x), '--w': pc(w), '--a': pc(y(a)), '--b': pc(y(b)) }} />; }), at = now === undefined ? null : <i class="i-chart-at" data-none style={{ '--x': pc(within(now / all, 0, 1) * 100) }} />;
  if (small) return <span class="i-chart-shape" data-small role="img" aria-label={label}><span class="i-chart-steps">{blocks}{at}</span></span>;
  const every = [5, 10, 15, 30, 60, 120].find((m) => all / m <= 4.5) ?? 240, ticks = Array.from({ length: Math.floor(all / every) + 1 }, (_, k) => k * every), side = format ? [.5, 1, 1.5, 2].filter((v) => v <= top) : [], used = ([1, 2, 3, 4, 5, 6, 7] as const).filter((l) => steps.some((s) => s.level === l && !s.open)), open = steps.some((s) => s.open);
  const said = (s: ShapeStep) => [lasts(s.minutes), s.open ? 'as you like' : levelName(levels, s.level), !s.open && format && (s.from === s.to ? format(s.from) : `${format(s.from)} to ${format(s.to)}`), !s.open && s.from !== s.to && (s.from < s.to ? 'building up' : 'easing off')].filter(Boolean).join(', ');
  return <div class="i-chart-whole i-chart-shape" data-side={!!side.length || undefined} style={{ '--wide': Math.max(0, ...side.map((v) => format!(v).length)) }}><div class="i-chart-body" role="img" aria-label={label}><div class="i-chart-y">{side.map((v) => <span key={v} style={{ '--y': pc(100 - v / top * 100) }}>{format!(v)}</span>)}</div>
    <div class="i-chart-steps">{side.map((v) => <u key={v} data-one={v === 1 || undefined} style={{ '--y': pc(100 - v / top * 100) }} />)}{blocks}{at}</div><div class="i-chart-x" data-many={ticks.length > 4 ? 'some' : undefined}>{ticks.map((m) => <span key={m} data-start={!m || undefined} data-end={m / all > .95 || undefined} data-late={m / all > .8 || undefined} data-odd={(m > 60 && m % 60 > 0) || undefined} style={{ '--x': pc(m / all * 100) }}>{m ? lasts(m) : '0'}</span>)}</div></div>
    <p class="i-chart-key" aria-hidden="true">{used.map((l) => <span key={l}><i data-of="bar" data-level={l} />{levelName(levels, l)}</span>)}{open && <span><i data-of="bar" data-open />As you like</span>}</p><ol class="i-sr">{steps.map((s, k) => <li key={k}>{said(s)}</li>)}</ol></div>;
}

/* ---- in a row, and shares of a whole ---- */
/** A line small enough for a row, whose words say what it shows. */
export function Spark({ values }: { values: (number | null)[] }) {
  const all = values.filter(isNumber); if (all.length < 2) return null; const lo = Math.min(...all), hi = Math.max(...all), x = (k: number) => k / (values.length - 1) * 100, y = (v: number) => hi === lo ? 50 : 100 - (v - lo) / (hi - lo) * 100;
  return <svg class="i-chart-spark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={lineOf(values, x, y)} /><path data-part="dot" d={lonelyOf(values, x, y)} /></svg>;
}
/** `share` is of the whole, 0 to 1, and `said` is what's written at its end. */
export interface MixRow { name: string; share: number; said: string; level?: EffortLevel }
/** What a whole is made of, in the order given. `rest` is everything too small for a line of its own: "4 others", which has what's left, or a line like the rest. */
export function Mix({ rows, rest, label }: { rows: MixRow[]; rest?: string | Omit<MixRow, 'level'>; label?: string }) {
  if (!rows.length) return null; const left = Math.max(0, 1 - rows.reduce((n, r) => n + r.share, 0)), more = typeof rest === 'string' ? { name: rest, share: left, said: `${Math.round(left * 100)}%` } : rest, line = (r: MixRow, last?: boolean) => <li key={r.name} data-rest={last || undefined}><span>{r.name}</span><b>{r.said}</b><i aria-hidden="true">{r.share > 0 && <i data-level={r.level} style={{ '--v': pc(within(r.share, 0, 1) * 100) }} />}</i></li>;
  return <ul class="i-chart-mix" role="list" aria-label={label}>{rows.map((r) => line(r))}{more && line(more, true)}</ul>;
}
/** How much of something is used, of all there is: a share, not something under way (that's `Progress`). Each part's `share` is of the whole, 0 to 1; with more than one, up
 *  to four, their names are under it. */
export function Meter({ label, said, parts }: { label: string; said: string; parts: { share: number; name: string }[] }) {
  const sum = parts.reduce((n, p) => n + Math.max(0, p.share), 0), over = Math.max(1, sum);
  return <div class="i-chart-meter"><p><b>{label}</b><span>{said}</span></p><div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(within(sum, 0, 1) * 100)} aria-valuetext={said}>{parts.map((p, k) => p.share > 0 && <i key={p.name} data-n={Math.min(4, k + 1)} style={{ '--v': pc(p.share / over * 100) }} />)}</div>
    {parts.length > 1 && <ul role="list">{parts.map((p, k) => <li key={p.name}><i aria-hidden="true" data-n={Math.min(4, k + 1)} />{p.name}</li>)}</ul>}</div>;
}
/** How something has changed: an arrow, then `said`. The colour only agrees with them. Nought is "No change" and null is "No price" if nothing better's said. */
export function Move({ by, said }: { by: number | null; said?: string }) {
  if (!isNumber(by) || !by) return <span class="i-chart-move">{said ?? (isNumber(by) ? 'No change' : 'No price')}</span>; const way = by > 0 ? 'Up' : 'Down', words = said ?? '';
  return <span class="i-chart-move" data-of={way.toLowerCase()}><Glyph name={by > 0 ? 'up' : 'fell'} />{!new RegExp(`\\b${way}\\b`, 'i').test(words) && <span class="i-sr">{`${way} `}</span>}{words}</span>;
}
