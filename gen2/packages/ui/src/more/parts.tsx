// What the app's shared parts (app/src/parts) needed.
import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { Button } from '../base.tsx';
import type { GlyphName } from '../glyphs.tsx';

/** Chooses files from this device. The same one can be chosen twice running. */
export function FileButton({ children, onPick, accept, multiple, kind, glyph = 'attach', disabled, wide }: { children: ComponentChildren; onPick: (files: File[]) => void; accept?: string; multiple?: boolean; kind?: 'go' | 'plain'; glyph?: GlyphName; disabled?: boolean; wide?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return <><Button kind={kind} glyph={glyph} disabled={disabled} wide={wide} onClick={() => input.current!.click()}>{children}</Button>
    <input type="file" hidden ref={input} accept={accept} multiple={multiple} onChange={(e) => { const all = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''; if (all.length) onPick(all); }} /></>;
}
/** How much of something is done, 0 to 1. Without `value`, it's going and no one knows how far. */
export const Progress = ({ label, value, said }: { label: string; value?: number; /** how much that is, at the other end of its line */ said?: string }) => <div class="i-progress">{said ? <p><b>{label}</b><span>{said}</span></p> : <span>{label}</span>}<progress aria-label={label} aria-valuetext={said} max={1} value={value} /></div>;
/** Something that opens and shuts under its own button, with what's inside kept as it was. */
export const Fold = ({ label, open, onToggle, children }: { label: string; open: boolean; onToggle: (open: boolean) => void; children?: ComponentChildren }) =>
  <div class="i-fold"><Button kind="plain" glyph={open ? 'close' : 'plus'} expanded={open} onClick={() => onToggle(!open)}>{label}</Button>{open && <div class="i-fold-in">{children}</div>}</div>;
