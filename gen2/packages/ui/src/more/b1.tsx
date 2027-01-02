// What joining, signing in and settings needed.
import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { qr } from './qr.ts'; import { tellOf } from './told.ts';

/** A code for another device's camera: dark on light in every theme, or a camera can't read it. `label` says what it's for. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const rows = useMemo(() => qr(value), [value]), box = useRef<SVGSVGElement>(null); useLayoutEffect(() => tellOf(box.current, { is: 'code', value, label })); if (!rows) return null; const n = rows.length + 8;
  return <svg class="i-b1-qr" ref={box} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shape-rendering="crispEdges"><rect width={n} height={n} /><path d={rows.map((r, y) => r.map((on, x) => on ? `M${x + 4} ${y + 4}h1v1h-1z` : '').join('')).join('')} /></svg>;
}
/** Something to be copied or written down exactly: a key, a token, an address. `large` when it's to be copied by hand. */
export function CopyBox({ label, value, hint, large, prose, secret, brief }: { label: string; value: string; hint?: string; large?: boolean; /** it's something to read, in lines of its own */ prose?: boolean; /** only ever shown here: the iPhone app never has it to draw itself */ secret?: boolean; /** it opens something: the iPhone app copies it for this iPhone and a few minutes, and no longer */ brief?: boolean }) {
  const id = useId(), code = useRef<HTMLElement>(null), [said, say] = useState('');
  const copy = async () => {
    // (a browser that won't copy by itself still leaves it chosen, ready for the keyboard or a long press)
    try { await navigator.clipboard.writeText(value); say('Copied'); } catch { const s = getSelection(), r = document.createRange(); r.selectNodeContents(code.current!); s?.removeAllRanges(); s?.addRange(r); say('It’s selected. Copy it from there.'); }
  };
  return <div class="i-b1-copy" role="group" data-secret={secret || undefined} data-brief={brief || undefined} aria-labelledby={id}><span id={id}>{label}</span><div data-large={large || undefined} data-prose={prose || undefined}><code ref={code} translate={false}>{value}</code><Button onClick={() => { void copy(); }} label={prose ? undefined : `Copy: ${label}`}>{said === 'Copied' ? 'Copied' : prose ? 'Copy this' : 'Copy'}</Button></div><p aria-live="polite">{said && said !== 'Copied' ? said : hint}<span class="i-sr">{said === 'Copied' ? ' Copied' : ''}</span></p></div>;
}
/** One of a few things to do next, each opening a step of its own. `done`: it's been done, and can be done again. */
export function Option({ title, detail, glyph, done, onOpen, href, expanded, disabled }: { title: ComponentChildren; detail?: ComponentChildren; glyph?: GlyphName; done?: boolean; onOpen?: () => void; href?: string; expanded?: boolean; disabled?: boolean }) {
  const inside = <>{glyph && <Glyph name={glyph} />}<span><span>{title}</span>{detail && <small>{detail}</small>}</span>{done && <Glyph name="check" label="Done" />}</>;
  return href ? <a class="i-b1-option" href={href}>{inside}</a> : <button type="button" class="i-b1-option" onClick={onOpen} aria-expanded={expanded} disabled={disabled}>{inside}</button>;
}
export const Options = ({ children }: { children?: ComponentChildren }) => <div class="i-b1-options">{children}</div>;
/** Keys on a keyboard, pressed together or one after the other. */
export const KeyNames = ({ keys }: { keys: string[] }) => <span class="i-b1-keys">{keys.map((k, i) => <kbd key={k}>{i > 0 && <span class="i-sr">and </span>}{k}</kbd>)}</span>;
/** Words to be read out, or a number to be matched: the only thing on the screen that matters. */
export const Loud = ({ label, children }: { label: string; children?: ComponentChildren }) => <div class="i-b1-loud"><span>{label}</span><b translate={false}>{children}</b></div>;
/** What to do somewhere else, in order. */
export const Steps = ({ children }: { children: string[] }) => <ol class="i-b1-steps">{children.map((c) => <li key={c}>{c}</li>)}</ol>;
/** A line that's ticked wherever it's pressed. */
export function WholeTick({ label, detail, on, onChange }: { label: string; detail?: string; on: boolean; onChange: (on: boolean) => void }) {
  const id = useId(); return <label class="i-li i-b1-tick"><input type="checkbox" class="i-check" aria-label={label} aria-describedby={detail ? id : undefined} checked={on} onChange={(e) => onChange(e.currentTarget.checked)} /><span class="i-li-b"><b>{label}</b>{detail && <small id={id}>{detail}</small>}</span></label>;
}
