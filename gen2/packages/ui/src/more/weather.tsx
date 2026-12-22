// What Weather needed: a chart that can be read exactly, a day's range, a warning's colour, and two columns on a wide screen.
import type { ComponentChildren, TargetedPointerEvent } from 'preact';
import { useId, useState } from 'preact/hooks';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { scaleOf } from './weather-scale.ts';

type Kids = { children?: ComponentChildren };
/** `at` and `said` are its reading in words. `tick` is written under it; `start` marks where a new day begins. */
export interface ReadPoint { at: string; value: number; second?: number; said: string; tick?: string; start?: string }
/** A chart someone can read a value from: drag along it, point at it, or use the arrow keys. What's under the line is written above
 *  it, and said by a screen reader. `summary` is the whole of it in a sentence. `names` are its two lines, or the two bars at each place, when there are two. */
export function ReadChart({ kind = 'line', label, points, summary, format, zero, least, short, names, first = 0 }: { /** the one it opens on */ first?: number; kind?: 'line' | 'bar'; label: string; points: ReadPoint[]; summary: string; format: (n: number) => string; zero?: boolean; /** the least it covers, so that a little doesn't look like a lot */ least?: number; short?: boolean; names?: [string, string] }) {
  const [on, set] = useState(first), id = useId(), n = points.length; if (!n) return null;
  const i = Math.min(on, n - 1), p = points[i]!, both = points.some((x) => x.second !== undefined), marks = scaleOf(points.flatMap((x) => x.second === undefined ? [x.value] : [x.value, x.second]), { zero: zero ?? kind === 'bar', least }), lo = marks[0]!, hi = marks[marks.length - 1]!;
  const days = points.flatMap((q, k) => q.start && k ? [k] : []), x = (k: number) => (k + .5) / n * 100, y = (v: number) => 100 - (v - lo) / (hi - lo) * 100, line = (of: (q: ReadPoint) => number | undefined) => points.map((q, k) => `${k ? 'L' : 'M'}${x(k).toFixed(2)} ${y(of(q) ?? q.value).toFixed(2)}`).join('');
  const move = (e: TargetedPointerEvent<HTMLDivElement>) => { if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId); else if (e.pointerType !== 'mouse' && !e.currentTarget.hasPointerCapture(e.pointerId)) return; const box = e.currentTarget.getBoundingClientRect(); set(Math.min(n - 1, Math.max(0, Math.floor((e.clientX - box.left) / box.width * n)))); };
  return <div class="i-weather-chart" data-short={short || undefined}><p class="i-weather-read" aria-hidden="true"><b>{p.at}</b><span>{p.said}</span></p>
    <div class="i-weather-body"><div class="i-weather-y" aria-hidden="true">{marks.map((v) => <span key={v} style={{ '--y': `${y(v)}%` }}>{format(v)}</span>)}</div>
      <div class="i-weather-plot" onPointerDown={move} onPointerMove={move}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{marks.map((v) => <path key={v} data-part="grid" d={`M0 ${y(v)}H100`} />)}{days.map((k) => <path key={k} data-part="day" d={`M${k / n * 100} 0V100`} />)}
          {kind === 'bar' ? points.flatMap((q, k) => [q.value, ...(q.second === undefined ? [] : [q.second])].map((v, j, pair) => v > lo && <rect key={`${k} ${j}`} data-part={j ? 'other' : 'bar'} x={(k + .12 + j * .38) / n * 100} width={(pair.length > 1 ? .35 : .76) / n * 100} y={y(v)} height={100 - y(v)} />)) : <><path data-part="area" d={`${line((q) => q.value)}L${x(n - 1)} 100L${x(0)} 100Z`} />{both && <path data-part="second" d={line((q) => q.second)} />}<path data-part="line" d={line((q) => q.value)} /></>}</svg>
        {days.map((k, d) => { const room = (days[d + 1] ?? n) - k; return room / n > .15 && <span class="i-weather-day" key={k} aria-hidden="true" style={{ '--x': `${k / n * 100}%`, '--room': `${room / n * 100}%` }}>{points[k]!.start}</span>; })}
        <i class="i-weather-at" style={{ '--x': `${x(i)}%`, '--y': `${y(p.value)}%`, '--n': n }} data-bar={kind === 'bar' || undefined} />
        <input type="range" min={0} max={n - 1} step={1} value={i} aria-label={label} aria-valuetext={`${p.at}: ${p.said}`} aria-describedby={id} onInput={(e) => set(Number(e.currentTarget.value))} /></div>
      <div class="i-weather-x" aria-hidden="true">{points.map((q, k) => q.tick ? <span key={k} style={{ '--x': `${x(k)}%` }}>{q.tick}</span> : null)}</div></div>
    {names && <p class="i-weather-key" data-bar={kind === 'bar' || undefined} aria-hidden="true"><i />{names[0]}<i data-second />{names[1]}</p>}<p class="i-sr" id={id}>{summary}</p></div>;
}
/** The same figures as rows and columns. */
export const ReadTable = ({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) => <div class="i-weather-table" role="region" aria-label={caption} tabIndex={0}><table><caption class="i-sr">{caption}</caption><thead><tr>{head.map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => k ? <td key={k}>{c}</td> : <th scope="row" key={k}>{c}</th>)}</tr>)}</tbody></table></div>;
/** How cold to how warm a day is, against all of those beside it (`from` to `to`). */
export const Range = ({ low, high, from, to, format }: { low: number; high: number; from: number; to: number; format: (n: number) => string }) => { const all = to - from || 1; return <span class="i-weather-range"><span class="i-sr">{`${format(low)} to ${format(high)}`}</span><span aria-hidden="true">{format(low)}</span><i aria-hidden="true"><i style={{ '--a': `${(low - from) / all * 100}%`, '--b': `${(to - high) / all * 100}%` }} /></i><b aria-hidden="true">{format(high)}</b></span>; };
/** An official warning's colour. The word is always in it: the colour only helps to find it. */
export const Level = ({ of, children }: Kids & { of: 'yellow' | 'amber' | 'red' }) => <span class="i-weather-level" data-of={of}><Glyph name="alert" />{children}</span>;
/** The one figure at the top of a screen, with what it looks like outside, what that means, and in small what's behind it. */
export const Outlook = ({ glyph, value, label, note, children }: Kids & { glyph: GlyphName; value: string; label: ComponentChildren; note?: ComponentChildren }) => <div class="i-weather-now"><div><Glyph name={glyph} /><b>{value}</b><span>{label}</span></div>{children && <p>{children}</p>}{note && <small>{note}</small>}</div>;
/** A main column with a narrower one beside it on a wide screen, and under it on any other. */
export const Beside = ({ children, side }: Kids & { side: ComponentChildren }) => <div class="i-weather-two"><div>{children}</div><div>{side}</div></div>;
