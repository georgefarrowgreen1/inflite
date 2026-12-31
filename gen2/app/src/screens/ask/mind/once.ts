// The page, with nothing on it twice. A model that's asked for a page says the same thing in the title, under it and again in a list below, and hands
// on whatever a look-up said when it found nothing. What's put forward is there already, drawn by InFlite: whatever only says it again goes. Pure.
import type { Block } from '../../../native/parts-mind.ts';
import { flat } from '../records.ts';

type Page = { title: string; says?: string; figure?: string; blocks: Block[] };
/** What each block says, a piece at a time, without what's said of each: "Rice: for the side" is rice. */
const headOf = (s: string) => flat(s.split(/: |, (?=\d)| \(/)[0]!), linesIn = (t: string) => t.split('\n').map((l) => l.trim()).filter(Boolean);
const piecesIn = (b: Block): string[] => b.b === 'list' ? b.items : b.b === 'words' || b.b === 'wrote' ? linesIn(b.text) : b.b === 'finds' ? b.items.map((x) => x.title) : b.b === 'table' ? b.rows.map((r) => r[0] ?? '') : b.b === 'rows' ? b.items.map((x) => x.title) : b.b === 'draft' ? linesIn(b.text) : [];
const titleOf = (b: Block): string => (b.b === 'list' || b.b === 'wrote' || b.b === 'table') && b.title ? b.title : '';
/** Written out for them: a list, something written, or a table. */
const made = (b: Block) => b.b === 'list' || b.b === 'wrote' || b.b === 'table';
const same = (a: string, b: string) => !!a && a === b;
/** A small letter at the start of a line, where it's only been left small: "iPhone charger" stays as it is. */
const begun = (s: string) => s.replace(/^\p{Ll}(?=\p{Ll}*(?:[\s,.:;]|$))/u, (c) => c.toUpperCase());

/** `ours`: the ids of what InFlite's put there itself, which are never touched but for a title that's the page's own. `misses`: what the look-ups said when they'd nothing. */
export function onceOnly<T extends Page>(page: T, o: { ours?: ReadonlySet<string>; misses?: readonly string[] } = {}): T {
  const ours = o.ours ?? new Set<string>(), gone = new Set((o.misses ?? []).map(flat)), title = flat(page.title), miss = (s: string) => gone.has(flat(s)), shown = page.blocks.filter((b) => ours.has(b.id)), has = new Set(shown.flatMap(piecesIn).map(headOf).filter(Boolean)), titles = new Set(shown.filter(made).map((b) => flat(titleOf(b))).filter(Boolean)), out: Block[] = [];
  const covered = (s: string) => { const h = headOf(s); return !!h && (has.has(h) || same(h, title) || same(flat(s), flat(page.says ?? ''))); };
  for (const b0 of page.blocks) {
    if (ours.has(b0.id)) { out.push(b0); continue; } let b = b0;
    if (gone.size && (b.b === 'words' || b.b === 'list')) { if (b.b === 'words') { const text = linesIn(b.text).filter((l) => !miss(l)).join('\n'); if (!text) continue; if (text.length < b.text.trim().length) b = { ...b, text }; } else { const items = b.items.filter((x) => !miss(x)); if (!items.length) continue; b = { ...b, items }; } }
    const its = piecesIn(b), again = its.filter(covered).length;
    // (the same list said over again, whole or in part, or one by the same name)
    if (its.length && again === its.length || made(b) && its.length > 1 && again * 2 > its.length || made(b) && titles.has(flat(titleOf(b)))) continue;
    if (b.b === 'list') b = { ...b, items: [...new Map(b.items.map((x) => [flat(x), begun(x)])).values()] }; if (made(b) && titleOf(b)) titles.add(flat(titleOf(b))); for (const p of its) if (headOf(p)) has.add(headOf(p)); out.push(b);
  }
  // (a heading over nothing, or that says what the thing under it is called)
  const blocks = out.filter((b, i) => { if (b.b !== 'words' || !b.large || ours.has(b.id) || /\?$/.test(b.text.trim())) return true; const n = out[i + 1]; return !!n && !(n.b === 'words' && n.large) && !same(flat(titleOf(n)), flat(b.text)); }).map((b) => { if (!made(b) || !same(flat(titleOf(b)), title)) return b; const { title: _, ...rest } = b as Block & { title?: string }; return rest as Block; });
  // (and under the title, only what's listed below)
  const under = new Set(blocks.filter(made).flatMap(piecesIn).map(headOf)), parts = (page.says ?? '').replace(/[.]$/, '').split(/,\s*(?:and\s+)?|;\s*|\s+and\s+/i).map(flat).filter(Boolean), only = parts.length > 1 && parts.every((p) => under.has(p)), { says, ...rest } = page; return { ...rest, ...(says && !only && !miss(says) ? { says } : {}), blocks } as unknown as T;
}
