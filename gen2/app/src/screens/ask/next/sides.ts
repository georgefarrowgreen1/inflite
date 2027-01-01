// On which side of something it's asked for, and when it has to be over by: “after the dentist”, “before choir”, “between the two”, “and be home by five”. A day's own side is read where the day is (./way-find.ts). Here it's a thing's, which is the same idea with hours in it. Pure.
import { evened, figuresIn } from '../mind/figures.ts';
import type { Named } from './way-find.ts';

export interface Sides { after?: Named; before?: Named; /** in minutes from midnight: all it could be, as “five” is either half of the day */ by?: number[] }
/** `bare`: what's said with the names of things out of it, each put as “it”. `things`: what they were, in the order they're said. */
export function sidesIn(bare: string, things: readonly Named[]): Sides {
  const s = bare.replace(/\bit(?:[\s,]+(?:(?:with|for|to|in|at|from|of)\s+)?it(?:[’']s)?)+\b/gi, 'it'), all = [...s.matchAll(/(?<![\p{L}’'])(?:it|that|then)(?![\p{L}’'])/giu)], its = all.filter((m) => /^it$/i.test(m[0])), /* (a name in two parts with something between them can't be counted off, and with one thing there's no need) */ at = (m: RegExpMatchArray): Named | undefined => things.length === 1 ? things[0] : its.length === things.length ? things[its.indexOf(m as RegExpExecArray)] : undefined, out: Sides = {};
  for (const m of its) {
    const lead = s.slice(0, m.index).replace(/\s+(?:(?:the|my|our|this|that|her|his|their)\s+)?$/i, ' '), t = at(m); if (!t) continue;
    if (/\b(?:after|since|following|past)\s+$/i.test(lead)) out.after ??= t; else if (/\b(?:before|until|till?|by|ahead of)\s+$/i.test(lead) || /\b(?:back|home|ready|there|in time|done|finished)\s+(?:in time\s+)?for\s+$/i.test(lead)) out.before ??= t; else if (/\bbetween\s+$/i.test(lead)) { out.after ??= t; const two = its[its.indexOf(m) + 1], next = two && at(two); if (next && next !== t) out.before ??= next; }
  }
  const by = figuresIn(s).figs.filter((f) => f.is === 'time' && /(?:^|\s)(?:(?:by|before|until|till?)|(?:back|home|ready|done|finished)(?:\s+(?:at|for))?)\s*$/i.test(s.slice(0, s.indexOf(f.put, Math.max(0, f.i - 3)) < 0 ? 0 : s.indexOf(f.put, Math.max(0, f.i - 3))))).at(-1); if (by) out.by = by.at ?? [by.n]; /* (“back for 6”) */ else { const n = Number(/\b(?:back|home|ready|done|finished)\s+for\s+(\d{1,2})(?![\d:.])(?=\s*(?:$|[,;?!]|(?:and|so|then|if|on|that|to)\b))/i.exec(evened(s))?.[1] ?? 0) % 12 * 60; if (n) out.by = [n, n + 720]; } return out;
}
