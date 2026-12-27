// What someone else's assistant may do here: who's asking, the lines that say it, and what each is chosen with.
import type { ComponentChildren } from 'preact';
import { useId, useRef, useState } from 'preact/hooks';
import { Button, Tile } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { Open } from '../open.tsx';
import { LOGOS } from './logos.ts';

type Kids = { children?: ComponentChildren };
/** An app that isn't InFlite's, on a square, as a person's is on a circle: its own logo when it's one InFlite has checked (`known`). Any other has a letter and no colour, as its name is only what it calls itself, and it could call itself Claude. */
export function AppMark({ name, known, large }: { name: string; known?: boolean; large?: boolean }) {
  const logo = known && Object.hasOwn(LOGOS, name) ? LOGOS[name] : undefined;
  return <span class="i-reach-mark" data-size={large ? 'large' : undefined} data-logo={logo && name} aria-hidden="true">{logo ? <svg viewBox="0 0 24 24"><path d={logo} /></svg> : ([...name.trim()][0] ?? '?').toUpperCase()}</span>;
}
/** For Welcome's `hello`: the same title, beside the mark of whatever's asking. */
export const Asker = ({ name, known, title }: { name: string; known?: boolean; title: string }) => <><AppMark name={name} known={known} large /><span aria-hidden="true">{title}</span></>;
/** Something InFlite has looked at, under the title. */
export const Checked = ({ children }: Kids) => <p class="i-reach-checked"><Glyph name="check" /><span>{children}</span></p>;
/** What to know before going on. */
export const Heed = ({ children }: Kids) => <div class="i-reach-heed" role="note">{children}</div>;

/** One line of what it may do: what's being said, what it is now, and the sheet that changes it. */
export const ReachLine = ({ glyph, label, value, onOpen }: { glyph: GlyphName; label: string; value: string; onOpen?: () => void }) =>
  <div class="i-li i-reach-line"><Tile glyph={glyph} /><div class="i-li-b"><Open onOpen={onOpen}><small><span aria-hidden="true">{label}</span><span class="i-sr">{`${label}:`}</span></small><span>{value}</span></Open></div>{onOpen && <Glyph name="next" />}</div>;
/** What it can't see, said again each time that changes, and a line after it. */
export const CannotSee = ({ off, children }: Kids & { off: string }) => <p class="i-reach-off"><b aria-live="polite">{off}</b>{children}</p>;
/** How something stands, in a word or two at the end of its row. */
export const StandsAt = ({ children, tone }: Kids & { tone?: 'good' | 'bad' }) => <span class="i-reach-tag" data-tone={tone}>{children}</span>;
/** Why one's stopped, what that means, and what can be done about it, in place of what it may do. */
export const Halted = ({ glyph, title, children }: Kids & { glyph: GlyphName; title: string }) => <div class="i-card i-reach-halt"><div><Tile glyph={glyph} /><h2>{title}</h2></div>{children}</div>;
/** For the end of a row that opens a page of its own: what's said there, and the arrow. */
export const Onward = ({ children }: Kids) => <>{children}<Glyph name="next" /></>;

/** A line that's ticked wherever it's pressed, with what it's of before it. */
export function ReachTick({ glyph, tile, label, detail, on, disabled, onChange }: { glyph?: GlyphName; /** it's on a square, as a page's own rows have it */ tile?: boolean; label: string; detail?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const id = useId(); return <label class="i-li i-reach-pick">{glyph && (tile ? <Tile glyph={glyph} /> : <Glyph name={glyph} />)}<span class="i-li-b"><b>{label}</b>{detail && <small id={id}>{detail}</small>}</span><input type="checkbox" class="i-check" aria-label={label} aria-describedby={detail ? id : undefined} checked={on} disabled={disabled} onChange={(e) => { const el = e.currentTarget, to = el.checked; el.checked = on; onChange(to); }} /></label>;
}
/** One of a few, each with a line that says what it means. */
export function ReachPick({ label, value, options, onChange }: { label: string; value?: string; options: { id: string; label: string; detail?: string; disabled?: boolean }[]; onChange: (id: string) => void }) {
  const name = useId(); return <div class="i-ls" role="radiogroup" aria-label={label}>{options.map((o) => <label key={o.id} class="i-li i-reach-pick" data-off={o.disabled || undefined}><span class="i-li-b"><b>{o.label}</b>{o.detail && <small id={`${name}${o.id}`}>{o.detail}</small>}</span><input type="radio" class="i-reach-radio" name={name} aria-label={o.label} aria-describedby={o.detail ? `${name}${o.id}` : undefined} checked={value === o.id} disabled={o.disabled} onChange={() => onChange(o.id)} /></label>)}</div>;
}

/** Something that's come good, over everything else on its page. */
export const CameGood = ({ name, known, title, children }: Kids & { name: string; known?: boolean; title: string }) => <div class="i-reach-good" role="status"><AppMark name={name} known={known} /><div><b>{title}</b><p>{children}</p></div></div>;
/** Words to say to an assistant, with a button that copies them. */
export function SayTo({ words }: { words: string }) {
  const box = useRef<HTMLElement>(null), [said, say] = useState('');
  const copy = async () => { try { await navigator.clipboard.writeText(words); say('Copied'); } catch { const s = getSelection(), r = document.createRange(); r.selectNodeContents(box.current!); s?.removeAllRanges(); s?.addRange(r); say('Selected'); } };
  return <div class="i-li i-reach-say"><div class="i-li-b"><b>“<span ref={box}>{words}</span>”</b></div><div class="i-li-end"><Button label={`Copy: ${words}`} onClick={() => { void copy(); }}>{said || 'Copy'}</Button><span class="i-sr" aria-live="polite">{said}</span></div></div>;
}
/** One line to be given to an assistant just as it is, and the button that copies it. */
export function CopyLine({ words, label = 'Copy it' }: { words: string; label?: string }) {
  const box = useRef<HTMLParagraphElement>(null), [said, say] = useState('');
  const copy = async () => { try { await navigator.clipboard.writeText(words); say('Copied'); } catch { const s = getSelection(), r = document.createRange(); r.selectNodeContents(box.current!); s?.removeAllRanges(); s?.addRange(r); say('It’s selected. Copy it from there'); } };
  return <div class="i-reach-line-out"><p ref={box}>{words}</p><Button kind="go" wide onClick={() => { void copy(); }}>{said || label}</Button><span class="i-sr" aria-live="polite">{said}</span></div>;
}
