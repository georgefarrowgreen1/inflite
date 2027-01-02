// A sheet that's drawn by a part of the app's own (parts-near.ts), though the rest of it is read off it as any other is (./reads.ts): it says which with `data-near` on something inside it, and the part and what's pressed in it
// are kept here while it's open. Only ever one of a kind is open at once.
import type { Does } from './made.ts';
import type { Paper, Part } from './paper.ts';

interface Own { /** the sheet with it in */ set: (sheet: Omit<Paper, 'at'>) => Omit<Paper, 'at'>; does: Does }
const owns = new Map<string, Own>(), nameIn = (over: Element): string => over.querySelector('[data-near]')?.getAttribute('data-near') ?? '';
/** Kept until `gone`, or until the same is said again with something else. */
export function keepOwn(name: string, own: Own): () => void { owns.set(name, own); return () => { if (owns.get(name) === own) owns.delete(name); }; }
/** The part goes first, over whatever's read. */
export const first = (part: Part) => (sheet: Omit<Paper, 'at'>): Omit<Paper, 'at'> => ({ ...sheet, parts: [part, ...sheet.parts] });
/** A sheet that says nothing of it, but is known by what's on it (./near-adds.ts), with anything more that's pressed in it. Asked only where there's a page. */
type Knows = (sheet: Omit<Paper, 'at'>, over: Element) => { sheet: Omit<Paper, 'at'>; does?: Does };
let knows: Knows | undefined, known: { over: Element; does: Does } | undefined;
export const knowing = (f: Knows): void => { knows = f; };
/** What's done to a sheet last, whatever drew it or read it, and what that adds to press: Money's amounts are hidden so (./money-bits.ts). */
interface Veil { sheet: (sheet: Omit<Paper, 'at'>, over: Element) => Omit<Paper, 'at'>; does: Does }
let veil: Veil | undefined;
export const veiling = (v: Veil): void => { veil = v; };
export const veiled = (sheet: Omit<Paper, 'at'>, over: Element): Omit<Paper, 'at'> => veil?.sheet(sheet, over) ?? sheet;
export function nearOver(sheet: Omit<Paper, 'at'>, over: Element): Omit<Paper, 'at'> {
  const own = owns.get(nameIn(over)); if (own) return own.set(sheet); const its = knows?.(sheet, over); known = its?.does && { over, does: its.does }; return its?.sheet ?? sheet;
}
/** What's pressed in it, once it's been put in. */
export const overDoes = (over: Element): Does => ({ ...veil?.does, ...(owns.get(nameIn(over))?.does ?? (known?.over === over ? known.does : {})) });
