// What Weather needed: a day's range, a warning's colour, the one figure at the top, and two columns on a wide screen. (Its charts are chart.tsx's.)
import type { ComponentChildren } from 'preact';
import { Glyph, type GlyphName } from '../glyphs.tsx';

type Kids = { children?: ComponentChildren };
/** From `low` to `high`, against all there is beside it (`from` to `to`): how cold to how warm a day is, say. `mark` is one value set against that, and
 *  `label` is what it is, "Today"; with one, it's as wide as there's room for, with the two ends over it and the mark's own under it. It may be outside them all. */
export function Range({ low, high, from, to, format, mark, label }: { low: number; high: number; from: number; to: number; format: (n: number) => string; mark?: number; label?: string }) {
  const marked = mark !== undefined && Number.isFinite(mark), lo = marked ? Math.min(from, mark) : from, all = (marked ? Math.max(to, mark) : to) - lo || 1, at = (n: number) => `${(n - lo) / all * 100}%`, says = marked && `${label ? `${label} ` : ''}${format(mark)}`;
  return <span class="i-weather-range" data-marked={marked || undefined}><span class="i-sr">{`${format(low)} to ${format(high)}${marked ? `. ${label ? `${label}: ` : ''}${format(mark)}` : ''}`}</span>{marked ? <small class="i-weather-ends" aria-hidden="true" style={{ gridTemplateColumns: `minmax(0, ${low - lo}fr) minmax(max-content, ${high - low}fr) minmax(0, ${lo + all - high}fr)` }}><span>{format(low)}</span>{high > low && <span>{format(high)}</span>}</small> : <span aria-hidden="true">{format(low)}</span>}<i aria-hidden="true"><i style={{ '--a': at(low), '--b': `${(lo + all - high) / all * 100}%` }} />{marked && <u style={{ '--m': at(mark) }} />}</i>{says ? <small aria-hidden="true"><span style={{ '--m': at(mark) }}>{says}</span></small> : <b aria-hidden="true">{format(high)}</b>}</span>;
}
/** An official warning's colour. The word is always in it: the colour only helps to find it. */
export const Level = ({ of, children }: Kids & { of: 'yellow' | 'amber' | 'red' }) => <span class="i-weather-level" data-of={of}><Glyph name="alert" />{children}</span>;
/** The one figure at the top of a screen, with what it looks like outside, what that means, and in small what's behind it. */
export const Outlook = ({ glyph, value, label, note, children }: Kids & { glyph: GlyphName; value: string; label: ComponentChildren; note?: ComponentChildren }) => <div class="i-weather-now"><div><Glyph name={glyph} /><b>{value}</b><span>{label}</span></div>{children && <p>{children}</p>}{note && <small>{note}</small>}</div>;
/** A main column with a narrower one beside it on a wide screen, and under it on any other. */
export const Beside = ({ children, side }: Kids & { side: ComponentChildren }) => <div class="i-weather-two"><div>{children}</div><div>{side}</div></div>;
