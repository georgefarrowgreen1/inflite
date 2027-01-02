// What stands in a sheet whose own words are locked just now, until they're opened again: they're all under it, as they were left.
import type { ComponentChildren } from 'preact';
import { Empty, RoundButton } from '../base.tsx';

/** `says`: what's locked, and never what it was of. It's put in the sheet beside what's there, which is hidden for as long as the sheet has `data-locked`. */
export const Covered = ({ title, says, actions, onClose }: { title: string; says: string; actions: ComponentChildren; onClose: () => void }) => <><RoundButton glyph="close" label="Close" onClick={onClose} /><Empty title={title} action={<div class="i-line">{actions}</div>}>{says}</Empty></>;
/** Where that's drawn, in a sheet that's covered from now on, and how it's taken off again. */
export function coverIn(sheet: HTMLElement): { on: HTMLElement; off: () => void } {
  const on = document.createElement('div'); on.className = 'i-locked'; sheet.dataset.locked = ''; sheet.appendChild(on); return { on, off: () => { on.remove(); delete sheet.dataset.locked; } };
}
