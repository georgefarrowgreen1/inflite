// "Make it eight", said of a ride that had to be over in time for something: whether it still is, by the sum that's on the page already and the new start, with no model and nothing looked up again. What's put forward is what they've said, in time or not. Pure.
import type { Block } from '../../../native/parts-mind.ts';
import type { Clock } from '../when.ts';
import { notesBlock } from '../mind/reply.ts';
import { putBy } from '../mind/talk-puts.ts';
import type { Change, Reply } from '../mind/types.ts';
import { Facts, clockPut, longPut, type Fact } from './facts.ts';
import { made, type Maker } from './lines.ts';
import { held, replyOf, type FactPage } from './page.ts';
import { gap, plus } from './sums.ts';

interface In { out: Fact; home: Fact; fixed: Fact; late?: Fact; /** how long it is, where they've made it another length */ long?: Fact }
const LINES: Maker<In>[] = [
  { id: 'redoneAt', role: 'title', rank: .9, holds: (x) => !x.long, ways: [(x) => ['Out at ', { f: x.out.id }, ', then']] },
  { id: 'redoneLong', role: 'title', rank: .9, holds: (x) => !!x.long, ways: [(x) => [{ f: x.long!.id }, ', out at ', { f: x.out.id }]] },
  { id: 'redoneLate', role: 'under', rank: .9, holds: (x) => !!x.late, ways: [(x) => ['That’s ', { f: x.late!.id }, ' late for ', { f: x.fixed.id }]] },
  { id: 'redoneHome', role: 'under', rank: .8, holds: (x) => !x.late, ways: [(x) => ['Home by ', { f: x.home.id }, ', in time for ', { f: x.fixed.id }]] },
];
/** Null: it isn't that, or it's gone to another day or to after what it was to be in time for, and then it's as it would have been. `was`: what was on the page. */
export function redone(p: FactPage, was: Reply | undefined, now: { change: Change; reply: Reply }, c: Clock): { reply: Reply; built: FactPage } | null {
  const { fit } = p, id = p.ask.on?.[0], to = id ? putBy(now.change, c).get(id) : undefined; if (!fit || !to || to.day !== p.ask.from || to.at === undefined) return null; const starts = to.at;
  const facts = new Facts({ zone: c.zone }), ids = new Map<string, string>(); for (const { id: x, ...f } of p.facts) { const of = 'sum' in f.from ? f.from.of.flatMap((y) => ids.get(y) ?? []) : []; if ('sum' in f.from && of.length < f.from.of.length) continue; ids.set(x, facts.add('sum' in f.from ? { ...f, from: { ...f.from, of } } : f).id); } const get = (x: string | undefined): Fact | undefined => x ? facts.get(ids.get(x) ?? '') : undefined, fixed = get(fit.fixed), had = get(fit.long), way = get(fit.way), after = get(fit.after); if (!fixed || !had || starts >= (fixed.value as { at: number }).at) return null;
  // (as long as it is now: what they've said may be that it's longer, or shorter, and it's home then by that and not by what it was)
  const other = to.minutes !== undefined && to.minutes !== (had.value as { minutes: number }).minutes ? to.minutes : undefined, long = other === undefined ? had : facts.add({ kind: 'length', value: { minutes: other }, of: had.of ?? 'How long', put: longPut(other), says: `${longPut(other)}, as you’ve said`, from: { set: 'words' }, use: 4 });
  const out = facts.add({ kind: 'time', value: { at: starts, day: p.ask.from }, of: 'Out', put: clockPut(starts), says: `Out at ${clockPut(starts)}, as you’ve said`, from: { set: 'words' }, use: 9 }), home = plus(facts, out, long, { of: 'Home', says: (x) => `Home by ${x}` }), ready = home && (after ? plus(facts, home, after, { of: 'Leave', says: (x) => `Leave at ${x}` }) : home), there = ready && (way ? plus(facts, ready, way, { of: 'There', says: (x) => `There at ${x}` }) : ready); if (!home || !there) return null;
  const late = gap(facts, fixed, there, { of: 'Late', says: (x) => `${x} late` }), lines = made(LINES, { out, home, fixed, ...(late ? { late } : {}), ...(other === undefined ? {} : { long }) }, '', facts.all()), title = lines.find((l) => l.role === 'title'), under = lines.find((l) => l.role === 'under'); if (!title) return null; const why = p.why.map((l) => ({ ...l, of: l.of.flatMap((x) => ids.get(x) ?? []), text: l.text.map((t) => typeof t === 'string' ? t : { f: ids.get(t.f) ?? '' }) })).filter((l) => l.text.every((t) => typeof t === 'string' || t.f)), at = Object.fromEntries(Object.entries(fit).map(([k, x]) => [k, k === 'long' ? long.id : ids.get(x)!])) as FactPage['fit'] & object;
  const built: FactPage = { v: 1, day: p.day, ask: p.ask, facts: held([title, ...(under ? [under] : []), ...why], facts.all(), Object.values(at)), title, ...(under ? { under } : {}), why, looked: p.looked.map(({ name, args }) => ({ name, args, facts: [] })), fit: at }, notes = notesBlock(now.change), letters = (was?.blocks ?? []).filter((b): b is Extract<Block, { b: 'source' }> => b.b === 'source');
  return { built, reply: replyOf(built, [], letters, { first: [...now.change.blocks, ...(notes ? [notes] : [])], ...(now.reply.keep ? { keep: now.reply.keep } : {}), next: now.reply.next }) };
}
