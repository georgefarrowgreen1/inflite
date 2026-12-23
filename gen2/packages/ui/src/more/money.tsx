// Amounts: typed as people write them, or a step at a time. What's read, and how it's said, is in amount.ts.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Field, Hidden, type FieldProps } from '../base.tsx';
import { Glyph } from '../glyphs.tsx';
import { numberFrom, numberSaid, read, stepped, typedOf, unitSaid, within, type Amount, type Kind, type Unit } from './amount.ts';

export type { Amount } from './amount.ts';
type Kept = Pick<FieldProps, 'label' | 'hint' | 'error' | 'hideLabel' | 'placeholder' | 'autoFocus' | 'required' | 'disabled' | 'name' | 'onEnter'>;

/** An amount of money, as whoever's typing would write it: "£1,200", "52p", "3.4k". Under it is what was understood, which is what `onChange` is given:
 *  whole small units, or with `price` what one costs in the main unit, both as the contract has them. Keep whatever it gives and hand it back. 'unclear'
 *  is something written that isn't an amount: the field says why, once they've left it or pressed Enter, which isn't passed on, and the
 *  screen only has to keep Save off. */
export function AmountField({ value, onChange, currency, price, error, hint, onEnter, ...rest }: Kept & Kind & { value: Amount; onChange: (v: Amount) => void }) {
  const of = { currency, price }, [, draw] = useState(0), text = useRef(typedOf(value, of)), had = useRef(value), [left, leave] = useState(false), [heard, hear] = useState(''), pause = useRef(0);
  // (what's typed stays as it was typed. It's only written again when the screen has put another amount there, and a screen that keeps what's unclear as nothing hasn't)
  const own = read(text.current, of).value; if (value !== had.current && value !== own && !(own === 'unclear' && value === null && had.current !== 'unclear')) text.current = typedOf(value, of); had.current = value;
  const now = read(text.current, of), wrong = left && now.why, under = [now.said && (hint ? `${now.said}.` : now.said), hint].filter(Boolean).join(' ');
  // (the same words can be another amount in another currency: 1200 is twelve hundred yen, and not a hundred and twenty thousand pence.
  //  And 'unclear' was said of words that went with the field they were in: one that comes back empty has nothing in it that can't be read.
  //  It's told before anything else can be typed, or what's typed next would be written over)
  const was = useRef(currency); useLayoutEffect(() => { const other = was.current !== currency; was.current = currency; if ((other || value === 'unclear') && now.value !== value) onChange(now.value); if (other && now.why) leave(true); }, [currency, value]);
  useEffect(() => () => clearTimeout(pause.current), []);
  const type = (t: string) => {
    text.current = t; const n = read(t, of); if (!n.why || !now.why) leave(false); if (n.value !== value) onChange(n.value); draw((x) => x + 1);
    // (said aloud when they stop to think, and not at every figure)
    clearTimeout(pause.current); hear(''); pause.current = Number(setTimeout(() => hear(n.said), 900));
  };
  return <div class="i-amount" onFocusOut={() => leave(!!read(text.current, of).why)}>
    <Field {...rest} value={text.current} onInput={type} inputMode="decimal" autoComplete="off" error={wrong || error} hint={under || undefined} onEnter={onEnter && (() => { const { why } = read(text.current, of); leave(!!why); if (!why) onEnter(); })} /><Hidden live>{heard}</Hidden></div>;
}

/** A number that's mostly a step or two from where it is: minus, the number, plus. It can be typed as well, finer than a step if need be, and the arrow keys
 *  move it. `label` is only read out, as a Switch's is: the words beside it are the screen's. `unit` is "%" or, said two ways, ["part", "parts"]. */
export function Stepper({ label, value, onChange, step, min, max, unit }: { label: string; value: number; onChange: (n: number) => void; step: number; min?: number; max?: number; unit?: Unit }) {
  const id = useId(), s = { step, min, max }, at = useRef(value), came = useRef(value), hold = useRef(0), held = useRef(false), fresh = useRef(false), [typed, type] = useState<string | null>(null), [note, tell] = useState(''), [heard, hear] = useState(''); at.current = value;
  const stop = () => { clearTimeout(hold.current); hold.current = 0; }; useEffect(() => stop, []);
  const put = (n: number) => { if (n === at.current) return; at.current = n; onChange(n); };
  const over = (n: number) => within(n, s) === n ? '' : `${numberSaid(within(n, s), unit)} at ${n > within(n, s) ? 'most' : 'least'}`;
  // (what's written there, as near as it can be. Rubbed out or left half written, it's what it was when they came to it: it's passed through other numbers on the way)
  const from = () => { if (typed === null) return at.current; const n = numberFrom(typed, unit); return n === null ? came.current : within(n, s); };
  const by = (n: number) => { put(stepped(from(), n, s)); came.current = at.current; type(null); tell(''); }, latest = useRef(by); latest.current = by;
  // (past the end is said at once, but not of a number more figures could put right: the 1 of 12, where 5 is the least)
  const write = (t: string) => { type(t); const n = numberFrom(t, unit); tell(n === null || (n >= 0 && n < within(n, s)) ? '' : over(n)); if (n !== null && within(n, s) === n) put(n); };
  const done = () => { if (typed === null) return; const n = numberFrom(typed, unit); put(from()); if (n !== null) tell(over(n)); came.current = at.current; type(null); };
  const press = (way: 1 | -1) => ({
    // (held down, it goes on. By the third second it's going ten at a time. With Control held it's a Mac's right button, and the menu that opens has the letting go)
    onPointerDown: (e: PointerEvent) => { if (e.button || e.ctrlKey) return; held.current = false; let n = 0; const go = () => { held.current = true; const was = at.current; latest.current(way * (++n > 25 ? 10 : 1)); hold.current = was === at.current ? 0 : Number(setTimeout(go, 90)); }; hold.current = Number(setTimeout(go, 450)); },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onContextMenu: (e: Event) => { if (held.current) e.preventDefault(); },
    onClick: (e: MouseEvent) => { stop(); if (!held.current || !e.detail) by(way); held.current = false; hear(numberSaid(at.current, unit)); },
  });
  const least = min !== undefined && value <= min, most = max !== undefined && value >= max, widest = [...[min, max].filter((n) => n !== undefined).map((n) => within(n, { step, min: -99, max: 99 })), value].map((n) => numberSaid(n, unit)).sort((a, b) => b.length - a.length)[0], shown = typed ?? numberSaid(value), of = unitSaid(value, unit);
  return <div class="i-step"><div class="i-step-in">
    {/* (the glyph called minus is 2.1's) */}
    <button type="button" class="i-round" data-kind="plain" tabIndex={-1} aria-label={`${label}, down`} aria-disabled={least || undefined} {...press(-1)}><svg class="i-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
    <label class="i-step-n" for={id}><span class="i-step-most" aria-hidden="true">{widest}</span><span class="i-step-now"><span class="i-step-as"><span aria-hidden="true">{shown || '0'}</span><input id={id} type="text" role="spinbutton" aria-label={label} aria-valuenow={value} aria-valuemin={min} aria-valuemax={max} aria-valuetext={numberSaid(value, unit)} aria-invalid={note && typed !== null ? true : undefined} aria-describedby={note ? `${id}n` : undefined}
      inputMode={min !== undefined && min >= 0 ? 'decimal' : 'text'} autoComplete="off" maxLength={14} value={shown} onInput={(e) => write(e.currentTarget.value)} onFocus={(e) => { came.current = at.current; fresh.current = true; e.currentTarget.select(); }} onMouseUp={(e) => { if (fresh.current) e.preventDefault(); fresh.current = false; }} onBlur={done}
      onKeyDown={(e) => { const d = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (d) { e.preventDefault(); by(d); } else if (e.key === 'Enter' && !e.isComposing) done(); }} /></span>{of && <span aria-hidden="true" data-close={/^[%°]/.test(of) || undefined}>{of}</span>}</span></label>
    <button type="button" class="i-round" data-kind="plain" tabIndex={-1} aria-label={`${label}, up`} aria-disabled={most || undefined} {...press(1)}><Glyph name="plus" /></button></div>
    <p class="i-step-note" id={`${id}n`} role="status">{note}</p><Hidden live>{heard}</Hidden></div>;
}
