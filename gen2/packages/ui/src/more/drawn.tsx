// A thing drawn in place of a sentence about it: what an approval would put in, a number that would change, a week as bars.
import type { ComponentChildren } from 'preact';
import type { Figure } from '../base.tsx';
import { Glyph } from '../glyphs.tsx';
import { Opens } from './status.tsx';

/** A calendar leaf: the weekday over the number over the month. `label` is the whole date in words. */
export const DateTile = ({ weekday, date, month, label }: { weekday: string; date: string; month: string; label: string }) =>
  <span class="i-drawn-date" role="img" aria-label={label}><small>{weekday}</small><b>{date}</b><small>{month}</small></span>;

/** One thing, drawn: what stands in front of it, its name, one short line, the picture, then its figures. `words` is the whole of it as a sentence, folded away under “Details”. */
export const Drawn = ({ lead, title, detail, picture, figures, words }: { lead?: ComponentChildren; title: string; detail?: string; picture?: ComponentChildren; figures?: Figure[]; words?: string }) =>
  <div class="i-drawn"><div class="i-drawn-h">{lead}<div><b>{title}</b>{detail && <p>{detail}</p>}</div></div>{picture && <div class="i-drawn-pic">{picture}</div>}
    {!!figures?.length && <dl class="i-drawn-fig">{figures.map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.value}{f.unit && <small> {f.unit}</small>}</dd></div>)}</dl>}{words && <Opens label="Details"><p>{words}</p></Opens>}</div>;

/** From one value to another, with an arrow: 250 W → 262 W. Without `was`, only what it would be. `label` says it in words. */
export const Changing = ({ was, to, label }: { was?: string; to: string; label: string }) =>
  <div class="i-drawn-to" data-words={!/\d/.test(to) || /[^\d\s]{4}/.test(to) || undefined} role="img" aria-label={label}>{was !== undefined && <><span>{was}</span><Glyph name="up" /></>}<b>{to}</b></div>;

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** Seven days as bars, with what they were behind what they'd be. Minutes, Monday first; `label` says it in words. */
export function WeekBars({ was, to, label }: { was?: number[]; to: number[]; label: string }) {
  const most = Math.max(60, ...to, ...(was ?? [])), high = (n = 0) => `${Math.round(Math.max(0, n) / most * 100)}%`;
  return <div class="i-drawn-week" role="img" aria-label={label}>{DAYS.map((d, i) => <span key={i}><i>{!!was?.[i] && <u style={{ height: high(was[i]) }} />}<b style={{ height: high(to[i]) }} /></i>{d}</span>)}</div>;
}

/** The room a picture will take in a row, a moment or a day, with nothing drawn in it, so that nothing moves when it's here. */
export const PictureRoom = ({ small }: { small?: boolean }) => <span class="i-drawn-room" data-small={small || undefined} aria-hidden="true" />;
