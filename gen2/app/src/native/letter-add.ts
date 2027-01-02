// The sheet something's added by (./say-it.tsx), as the app draws it from 8 on: the line it's said in, a card with what that came to, and the sorts of thing there are. What's typed and pressed is
// read off the sheet as any other is (./reads.ts), so all of it does there what it always did; this only sets it out, with what the sheet knows besides (./letter-told.ts). Pure.
import type { Act, Paper, Part, Row } from './paper.ts';
import type { AddedCard, AddedKind } from './parts-letter.ts';
import { nearOver, veiled } from './near-over.ts';
import { shaped } from './shape.ts';

type Of<K extends Part['k']> = Extract<Part, { k: K }>;
/** What the sheet says of itself besides what's on it: what the line came to, without what's read off it. */
export type Told = Omit<AddedCard, 'moves' | 'press' | 'foot'> & { then?: { glyph: string; sky?: string; free?: string; /** they aren't */ busy?: true } };

/** In the order they're set out: what the sheet calls each, and what the app does. The last few are quieter, under the rest. */
const KINDS: [string, string][] = [['Plan', 'Plan'], ['To-do', 'To-do'], ['Note', 'Note'], ['List', 'List'], ['Route', 'Route'], ['Trip', 'Trip'], ['File or scan', 'File'], ['Person', 'Person']], MORE: [string, string][] = [['Bill', 'Bill'], ['Place', 'Place'], ['Say more about it', 'All of it']];
const ALL = 'Say more about it';
/** What was read off the sheet, set out as the app draws it. Whatever isn't one of these stays as it was read, under it. As it was, when it isn't that sheet. */
export function addPaper(p: Omit<Paper, 'at'>, told: Told | null): Omit<Paper, 'at'> {
  const at = p.parts.findIndex((x) => x.k === 'input' && !!x.said), line = p.parts[at] as Of<'input'> | undefined, sorts = p.parts.find((x): x is Of<'choose'> => x.k === 'choose'), list = p.parts.findLast((x): x is Of<'list'> => x.k === 'list'), foot = p.parts.findLast((x): x is Of<'acts'> => x.k === 'acts' && x.acts.some((a) => a.kind === 'go')), main = foot?.acts.find((a) => a.kind === 'go');
  const rowOf = (title: string): Row | undefined => list?.rows.find((r) => r.title === title && r.press), all = rowOf(ALL)?.press; if (!line || !sorts || !list || !main || !all) return p;
  const kind = ([name, label]: [string, string]): AddedKind[] => { const i = sorts.items.find((x) => x.label === name), r = rowOf(name); return i ? [{ press: sorts.id, label, glyph: i.glyph ?? 'plus', value: i.id, ...(sorts.on === i.id ? { on: true as const } : {}) }] : r ? [{ press: r.press!, label, glyph: r.glyph ?? 'plus' }] : []; };
  // (what it runs into, and the times near it that are free, are between the line and the sorts of thing)
  const between = p.parts.slice(at + 1, p.parts.indexOf(sorts)), runs = told && between.find((x): x is Of<'say'> => x.k === 'say' && !!x.quiet), free = runs && between.find((x): x is Of<'acts'> => x.k === 'acts');
  const known = new Set([...KINDS, ...MORE].map(([name]) => name)), others = list.rows.filter((r) => !known.has(r.title)), left = [...(others.length ? [{ ...list, rows: others }] : []), ...(foot!.acts.length > 1 ? [{ ...foot!, acts: foot!.acts.filter((a) => a !== main) }] : [])], used = new Set<Part>([line, sorts, list, foot!, ...(runs ? [runs] : []), ...(free ? [free] : [])]);
  const { then, ...rest } = told ?? {}, about = runs?.text ?? then?.free, text = [then?.sky, about].filter(Boolean).join('. ');
  const card: AddedCard | null = told && { ...rest as Omit<Told, 'then'>, ...(text ? { foot: { glyph: then?.sky ? then.glyph : runs ? 'clock' : then?.glyph ?? 'calendar', text, ...(runs || then?.busy ? { bad: true as const } : {}) } } : {}), moves: free ? free.acts : [], press: all };
  const adding: Part = { id: 'adding', k: 'adding', say: { id: line.id, label: line.label, value: line.value, holds: line.holds ?? '', ...(line.most ? { most: line.most } : {}), marks: line.said!.marks }, ...(card ? { card } : {}), kinds: KINDS.flatMap(kind), more: MORE.flatMap(kind), main: main satisfies Act };
  return { ...p, parts: [adding, ...p.parts.filter((x) => !used.has(x)), ...left] };
}
/** The same, of a sheet that's open: one that says it's this one by what it knows. Any other says which of the eight shapes it has, where it's known, to an app that has them. */
export function added(p: Omit<Paper, 'at'>, over: Element): Omit<Paper, 'at'> { const t = over.querySelector('[data-adding]')?.getAttribute('data-adding'); if (!t) return veiled(shaped(nearOver(p, over), over), over); try { return addPaper(p, JSON.parse(t) as Told | null); } catch { return p; } }
