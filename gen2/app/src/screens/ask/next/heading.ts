// A title that only names what was asked about ("Training update", "Your week", "Here's a summary") says nothing, so the first thing the answer says stands
// there in its place. That's the answer's own, and it's been held to all that an answer's held to: nothing that was only found is ever put over it, as that's
// another thing from what was asked ("Leave it" isn't "Hill reps on Monday"). A short title is an answer as often as not, so this is only for one that's plainly
// a name: it's called a report of something, or it's "your" and then their own words back. A list, a note, a recipe or a letter is rightly called by what it is.
import type { Block } from '../../../native/parts-mind.ts';
import { flat } from '../records.ts';
import { sentences } from '../mind/check.ts';
import { keys, says_ } from '../mind/once.ts';

/** What's on a page that's called by its name. */
const MADE = new Set<Block['b']>(['list', 'wrote', 'draft', 'table', 'rows']), MOST = 64;
export const isMade = (blocks: readonly Block[]): boolean => blocks.some((b) => MADE.has(b.b));
/** (a word that says no, or how much, is an answer however short) */
const ANSWERS = /\d|[?]|^\W*(?:yes|no|not|none|nothing|nobody|never|all|both|only)\b/iu, HERE = /^\W*here(?:[’']s| is| are)\s+/i, POSSESS = /(?<!\b(?:it|that|there|he|she|who|what|you|they|we|i))[’']s\b/gi;
/** What a report's called, whatever it's of. */
const REPORT = new Set('summary overview update report recap review info information detail'.split(' '));
/** Whether it only names a subject. */
export function onlyNames(title: string, asked: string): boolean {
  const t = title.trim(), bare = t.replace(HERE, '').replace(POSSESS, ''); if (!t || ANSWERS.test(t) || says_(`${bare} `) || /* (one of the two they named is the answer) */ /\bor\b/i.test(asked)) return false;
  const its = [...keys(bare)], of = keys(asked); return REPORT.has(its.at(-1) ?? '') || its.length > 0 && /^\W*your\b/i.test(bare) && its.every((w) => of.has(w) || REPORT.has(w));
}
/** The first thing that was said in its place, where that's short enough to be a title, and what's left to say under it. */
export function headed<T extends { title: string; says?: string }>(d: T): T {
  const all = sentences(d.says ?? ''), title = all[0]?.replace(/(?<!…)\.$/, ''); if (!title || title.length > MOST || !says_(`${title} `)) return d;
  const left = all.slice(1).filter((s) => flat(s) !== flat(title)).join(' '), { says: _, ...rest } = d; return { ...rest, title, ...(left ? { says: left } : {}) } as T;
}
