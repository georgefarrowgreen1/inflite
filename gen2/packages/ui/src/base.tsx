import type { ComponentChildren, Ref, TargetedKeyboardEvent, TargetedMouseEvent } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { Glyph, type GlyphName } from './glyphs.tsx';

type Kids = { children?: ComponentChildren };
type Tap = (e: TargetedMouseEvent<HTMLElement>) => unknown;

/** `kind="go"` is the lime one: at most one on a screen, for its main action. `sun` is its warm twin, on a screen with none. With `pressed`, true or false, it's one of several small ones that can each
 *  be on: any number of them, wrapping in a Line under a Label. (For one of a few, use Choice.) */
export interface ButtonProps extends Kids { onClick?: Tap; kind?: 'go' | 'sun' | 'bad' | 'plain' | 'on'; glyph?: GlyphName; wide?: boolean; disabled?: boolean; href?: string; type?: 'button' | 'submit'; form?: string; label?: string; pressed?: boolean; expanded?: boolean; popup?: 'menu' | 'dialog'; id?: string; inputRef?: Ref<HTMLButtonElement> }
export function Button({ children, kind, glyph, wide, disabled, href, type = 'button', label, pressed, expanded, popup, inputRef, ...rest }: ButtonProps) {
  const inside = <>{glyph && <Glyph name={glyph} />}{children}</>;
  if (href) return <a class="i-btn" href={href} data-kind={kind} data-wide={wide || undefined} aria-label={label} onClick={rest.onClick} id={rest.id}>{inside}</a>;
  return <button class="i-btn" type={type} data-kind={pressed ? 'on' : kind} data-wide={wide || undefined} disabled={disabled} aria-label={label} aria-pressed={pressed} aria-expanded={expanded} aria-haspopup={popup} ref={inputRef} {...rest}>{inside}</button>;
}
/** A button that is only a glyph. `label` is what it does, in words. */
export function RoundButton({ glyph, label, onClick, kind, expanded, popup, disabled, type = 'button', href }: { glyph: GlyphName; label: string; onClick?: Tap; kind?: 'go' | 'plain'; expanded?: boolean; popup?: 'menu' | 'dialog'; disabled?: boolean; type?: 'button' | 'submit'; href?: string }) {
  if (href) return <a class="i-round" data-kind={kind} href={href} aria-label={label} onClick={onClick}><Glyph name={glyph} /></a>;
  return <button class="i-round" type={type} data-kind={kind} aria-label={label} title={label} onClick={onClick} aria-expanded={expanded} aria-haspopup={popup} disabled={disabled}><Glyph name={glyph} /></button>;
}

/** The orb always means Ask. Nothing else may use it. It's alive where it has a size or is `awake`, and still in a list or on a page that isn't Ask's. */
export function Orb({ size, busy, awake = !!size }: { size?: 'medium' | 'large'; busy?: boolean; awake?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null); useEffect(() => { if (awake) import('./orb-live.ts').then((m) => m.live(ref.current), () => {}); }, [awake]);
  return <span class="i-orb" data-size={size} data-busy={busy || undefined} data-awake={awake || undefined} aria-hidden="true" ref={ref} />;
}

/** Says where something came from. */
export const Source = ({ children, sealed, shared }: Kids & { sealed?: boolean; shared?: boolean }) =>
  <span class="i-src">{sealed && <Glyph name="lock" label="Sealed" />}{shared && <Glyph name="people" label="Shared" />}{children}</span>;

const hues = ['red', 'blue', 'teal', 'violet', 'amber', 'slate', 'green', 'navy'] as const;
/** A person always has the same colour, everywhere, worked out from their id. */
export function hueOf(id: string) { let h = 0; for (const c of id) h = (h * 31 + c.codePointAt(0)!) >>> 0; return hues[h % hues.length]!; }
/** One letter for a person or a thing, two for a group or a business. */
export const initials = (name: string, group = false) => { const w = name.trim().split(/\s+/).filter(Boolean).map((x) => [...x][0]!); return (w.length ? w[0]! + (group && w.length > 1 ? w[w.length - 1]! : '') : '?').toUpperCase(); };
/** A picture's address, until it won't load: then nothing, so that what's drawn without one is. */
function useShown(src?: string) { const [lost, lose] = useState<string>(); return [src === lost ? undefined : src, () => lose(src)] as const; }
/** `size` says how sure it is, too: a filled circle is someone they know. `new` is only its outline, and `not` is for one that isn't who it says, with `close` for its glyph. */
export function Avatar({ id, name, src, size, glyph, group, hue }: { id: string; name: string; src?: string; size?: 'small' | 'large' | 'new' | 'not'; glyph?: GlyphName; group?: boolean; hue?: (typeof hues)[number] }) {
  const [shown, lost] = useShown(src);
  return <span class="i-av" data-size={size} style={{ '--hue': `var(--hue-${hue ?? hueOf(id)})` }} aria-hidden="true">{shown ? <img src={shown} alt="" loading="lazy" onError={lost} /> : glyph ? <Glyph name={glyph} /> : initials(name, group)}</span>;
}
/** Anything that isn't a person or a business: what it is, or a picture of its own. The words beside it say it, so this says nothing. */
export function Tile({ glyph, src, size }: { glyph: GlyphName; src?: string; size?: 'large' }) {
  const [shown, lost] = useShown(src);
  return <span class="i-tile" data-size={size} aria-hidden="true">{shown ? <img src={shown} alt="" loading="lazy" onError={lost} /> : <Glyph name={glyph} />}</span>;
}

/* layout */
type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
const gap = (g?: Gap) => g === undefined ? undefined : { '--gap': g === 0 ? '0px' : `var(--s${g})` };
export const Stack = ({ children, gap: g }: Kids & { gap?: Gap }) => <div class="i-stack" style={gap(g)}>{children}</div>;
export const Line = ({ children, gap: g, spread }: Kids & { gap?: Gap; spread?: boolean }) => <div class="i-line" style={gap(g)} data-spread={spread || undefined}>{children}</div>;
export const Grow = ({ children }: Kids) => <div data-grow>{children}</div>;
export const Grid = ({ children, min }: Kids & { min?: 'small' | 'medium' | 'large' }) => <div class="i-grid" style={{ '--min': min === 'small' ? '150px' : min === 'large' ? '320px' : '220px' }}>{children}</div>;
export function Text({ children, size = 3, tone, strong, num, as: As = 'p', live }: Kids & { size?: 1 | 2 | 3 | 4 | 5 | 6 | 7; tone?: 'mut' | 'bad' | 'good'; strong?: boolean; num?: boolean; as?: 'p' | 'span' | 'h2' | 'h3' | 'time'; live?: boolean }) {
  return <As class="i-text" style={{ '--size': `var(--t${size})` }} data-tone={tone} data-strong={strong || undefined} data-num={num || undefined} aria-live={live ? 'polite' : undefined}>{children}</As>;
}
export const Hidden = ({ children, live }: Kids & { live?: boolean }) => <span class="i-sr" aria-live={live ? 'polite' : undefined}>{children}</span>;
/** A small i, for where something comes from: what it opens is there for whoever wants it, and nobody else has to read past it. */
export const AboutButton = ({ label, onClick }: { label: string; onClick: () => void }) => <button type="button" class="i-about" aria-label={label} title={label} aria-haspopup="dialog" onClick={onClick}><span aria-hidden="true">i</span></button>;
/** The small heading over a group. Put a plain Button in `end` for "See all" and the like. */
export const Label = ({ children, end }: Kids & { end?: ComponentChildren }) => <div class="i-lb">{children ? <h2 style={{ font: 'inherit' }}>{children}</h2> : <span />}{end}</div>;
/** Long-form reading or a rendered note. Pass already-safe HTML, or children. */
export const Prose = ({ html, children }: Kids & { html?: string }) => html === undefined ? <div class="i-prose">{children}</div> : <div class="i-prose" dangerouslySetInnerHTML={{ __html: html }} />;

/* fields */
/** Fields someone has typed in. (What was in one already isn't theirs to lose.) */
const typed = new WeakSet<Element>();
export const typedIn = (e: { currentTarget: Element }): void => { typed.add(e.currentTarget); };
/** Whether what someone's typed here would go with the page. A field that's written down as it's typed has `data-kept`. */
export const typedHere = (at: Document | HTMLElement = document): boolean => [...at.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type="search"], [data-kept]), textarea:not([data-kept])')].some((x) => typed.has(x) && !!x.value.trim());
interface FieldBase { label: string; hint?: string; error?: string; hideLabel?: boolean }
export interface FieldProps extends FieldBase { value: string; onInput: (v: string) => void; type?: 'text' | 'email' | 'url' | 'search' | 'date' | 'time' | 'datetime-local' | 'number' | 'password' | 'tel'; placeholder?: string; rows?: number; autoComplete?: string; required?: boolean; maxLength?: number; inputMode?: 'text' | 'numeric' | 'decimal' | 'email' | 'url' | 'search'; min?: string; max?: string; step?: string; autoFocus?: boolean; onEnter?: () => void; /** they've gone on from it, so what isn't right can be said */ onBlur?: () => void; disabled?: boolean; name?: string; /** as they're typed, with nothing put right or learned: a key */ autoCorrect?: 'off'; autoCapitalize?: 'off' | 'characters'; spellcheck?: false }
export function Field({ label, hint, error, hideLabel, value, onInput, rows, onEnter, type = 'text', ...rest }: FieldProps) {
  const id = useId(), more = [error && `${id}e`, hint && `${id}h`].filter(Boolean).join(' ') || undefined;
  const common = { id, class: 'i-in', value, 'aria-invalid': error ? true as const : undefined, 'aria-describedby': more };
  return <div class="i-field"><label for={id} class={hideLabel ? 'i-sr' : undefined}>{label}</label>
    {rows ? <textarea {...common} {...(rest as object)} rows={rows} onInput={(e) => { typedIn(e); onInput(e.currentTarget.value); }} />
      : <input {...common} {...(rest as object)} type={type as 'text'} onInput={(e) => { typedIn(e); onInput(e.currentTarget.value); }} onKeyDown={onEnter ? (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); onEnter(); } } : undefined} />}
    {error && <p class="i-err" id={`${id}e`} role="alert">{error}</p>}{hint && <p class="i-hint" id={`${id}h`}>{hint}</p>}</div>;
}
export function Select<T extends string>({ label, hint, error, value, onChange, options, hideLabel }: FieldBase & { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const id = useId(), more = [error && `${id}e`, hint && `${id}h`].filter(Boolean).join(' ') || undefined;
  return <div class="i-field"><label for={id} class={hideLabel ? 'i-sr' : undefined}>{label}</label><span class="i-sel"><select id={id} class="i-in" value={value} onChange={(e) => onChange(e.currentTarget.value as T)} aria-invalid={error ? true : undefined} aria-describedby={more}>{options.map((o) => <option value={o.value} key={o.value} selected={o.value === value}>{o.label}</option>)}</select><Glyph name="down" /></span>{error && <p class="i-err" id={`${id}e`} role="alert">{error}</p>}{hint && <p class="i-hint" id={`${id}h`}>{hint}</p>}</div>;
}
/** A few choices side by side (four at most; use Select for more). */
/** One of a few. `value` may be '' while nothing's been chosen: then the first is where Tab comes to, and an arrow begins from the end it points away from. */
export function Choice<T extends string>({ label, value, onChange, options }: { label: string; value: T | ''; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const on = options.findIndex((o) => o.value === value), move = (e: TargetedKeyboardEvent<HTMLDivElement>) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const i = ((on < 0 && d < 0 ? 0 : on) + d + options.length) % options.length;
    onChange(options[i]!.value); (e.currentTarget.children[i] as HTMLElement).focus();
  };
  return <div class="i-seg" role="radiogroup" aria-label={label} onKeyDown={move}>{options.map((o, i) => <button type="button" role="radio" key={o.value} aria-checked={i === on} tabIndex={i === Math.max(on, 0) ? 0 : -1} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>;
}
export const Switch = ({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) =>
  <input type="checkbox" role="switch" class="i-sw" aria-label={label} checked={on} disabled={disabled} onChange={(e) => onChange(e.currentTarget.checked)} />;
export const Check = ({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) =>
  <input type="checkbox" class="i-check" aria-label={label} checked={on} onChange={(e) => onChange(e.currentTarget.checked)} />;

/* states */
export const Empty = ({ title, children, action }: Kids & { title: string; action?: ComponentChildren }) => <div class="i-empty"><b>{title}</b>{children && <p>{children}</p>}{action}</div>;
export const Banner = ({ children, tone, action }: Kids & { tone?: 'bad'; action?: ComponentChildren }) => <div class="i-banner" data-tone={tone} role={tone === 'bad' ? 'alert' : 'status'}><span>{children}</span>{action}</div>;
export const Waiting = ({ lines = 3, label = 'Loading' }: { lines?: number; label?: string }) => <div class="i-stack" style={{ '--gap': 'var(--s3)' }} role="status" aria-label={label}>{Array.from({ length: lines }, (_, i) => <div class="i-skel" key={i} />)}</div>;

/* figures */
/** One figure of something that's drawn (Drawn, in more/drawn.tsx): 22, km, Distance. (It has a part's name, as the part shows the same thing among others.) */
export interface Figure { value: string; unit?: string; name: string }
/** `main`: the one figure that's the answer. It has a line of `Figures` to itself, larger than the rest. */
export const Figure = ({ value, main, children }: Kids & { value: ComponentChildren; main?: boolean }) => <div class="i-fig" data-main={main || undefined}><b>{value}</b><span>{children}</span></div>;
export const Figures = ({ children }: Kids) => <div class="i-figs">{children}</div>;
