// What every page inside Money is made of, whichever of its makers says it: the way back, the one large figure at its top, nothing there yet, a face beside a line, and how it is with its amounts hidden. Pure, so that a test has the same pages
// the app's given (./money-bits.ts has what asks and listens).
import { hushed } from './shelf-hush.ts';
import type { Page } from './page-bits.ts';
import type { Act, Face, Part } from './paper.ts';
import type { PurseTop } from './parts-purse.ts';

export const UP = { href: '/money', label: 'Money' }, INVESTED = { href: '/money/held', label: 'Investments' };
/** What's said of anything with a price, and never more: nothing of InFlite's is advice. */
export const ADVICE = 'InFlite shows prices. It doesn’t give advice, and never buys or sells.';
export const go = (id: string, label: string): Act => ({ id, label, kind: 'go' });
/** Nothing of it yet: what there would be, and what to do about it. */
export const nothing = (title: string, text: string, acts: Act[] = []): Part => ({ id: 'none', k: 'deepSay', title, text, ...(acts.length ? { acts } : {}) });
/** The one large figure every page of Money's begins with. One that's only about right has that small, over it. */
export const topOf = ({ value, ...x }: PurseTop): Part => value.startsWith('About ') ? { id: 'top', k: 'purseTop', before: 'About', value: value.slice(6), ...x } : { id: 'top', k: 'purseTop', value, ...x };
/** The same thing has the same face on every page it's on. */
export const faced = (id: string, name: string): { face: Face } => ({ face: { id, name } });

const SHOW: Act = { id: 'amounts', label: 'Show the amounts' };
/** With Money hidden, every amount is dots: in what's written, and in what's read out. What somebody's typing is theirs to see. What 0 and 1 of a picture are goes as well, as the phone says those itself. */
const veil = (p: Part): Part => p.k === 'input' ? { ...hushed(p), ...('value' in p ? { value: p.value } : {}) } : p.k === 'deep' && p.scale.unit !== 'per cent' ? { ...hushed(p), scale: { low: 0, high: 100, unit: 'per cent of the most' } } : 'parts' in p && Array.isArray(p.parts) ? { ...hushed(p), parts: (p.parts as Part[]).map(veil) } as Part : hushed(p);
/** A page or a sheet with no amount on it, and the way to see them: before what's done with it all, which is at its foot. One that had none is as it was. */
export function hiding(page: Page): Page {
  const { parts, ...rest } = page, all = parts.map(veil), head = hushed(rest); if (JSON.stringify([head, all]) === JSON.stringify([rest, parts])) return page;
  // (only words may be under what's at the foot)
  const foot = all.findLastIndex((p) => p.k !== 'say'), at = all[foot]?.k === 'acts' ? foot : all.length; return { ...head, parts: [...all.slice(0, at), { id: SHOW.id, k: 'acts', acts: [SHOW] }, ...all.slice(at)] };
}
