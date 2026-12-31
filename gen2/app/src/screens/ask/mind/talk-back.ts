// What a page put forward that isn't waiting any more: something said since took its place, or it was kept and then put back. It waits for nothing and does nothing. But they can go back to that page and see what was on
// it, and say that they'll have that one after all, which puts it forward again on a page of its own at the end, to be kept with gold like any other. Pure.
import type { Block } from '../../../native/parts-mind.ts';
import { renewed } from './change.ts';
import type { Change, Minded, Once, Reply } from './types.ts';

/** What's noted of it as it's let go. Nothing where some of it had been told to somebody already: put forward again, they'd be told twice. */
export const onceOf = (m: Minded): Partial<Minded> => m.change && !m.part?.went.length && !m.part?.told.length ? { once: { change: m.change, ...(m.reply ? { reply: m.reply } : {}), ...(m.picture ? { picture: m.picture } : {}), ...(m.day ? { day: m.day } : {}) } satisfies Once } : {};
/** The page that puts it forward again. Anything it makes has a new name, as what was made before is in the Bin. Undefined: there's nothing to. */
export function putAgain(m: Minded): (Minded & { change: Change }) | undefined {
  const o = m.state === 'made' ? m.change ? m : m.once : undefined; if (!o?.change) return undefined; const { change, more } = renewed(o.change, o.reply), { pressed: _, after: __, unsent: ___, once: ____, plan: _____, wrong: ______, undo: _______, told: ________, ...its } = m;
  return { ...its, id: crypto.randomUUID(), at: Date.now(), of: m.id, sort: 'change', change, ...(more ? { reply: more as Reply } : {}), ...(o.picture ? { picture: o.picture } : {}), ...(o.day ? { day: o.day } : {}) };
}
/** Whether both change something that's there already: only one of them can be what they want of it. */
export const sameThing = (a: Change, b: Change): boolean => { const had = new Set(a.steps.flatMap((s) => s.target ?? [])); return b.steps.some((s) => !!s.target && had.has(s.target)); };
const of = (c: Change): string[] => c.steps.flatMap((s) => s.target ? [s.target] : s.item ? [`${s.item.type} ${s.item.title.toLowerCase()}`] : []);
/** Whether they can still have it: nothing that's been kept since is of the same thing, or has gone to anybody, and it isn't what's waiting already. */
export function isStill(m: Minded, all: readonly Minded[], waits: Minded | undefined, today: string): boolean {
  const c = m.once?.change; if (!c || m.change || m.state !== 'made' || waits?.change === c || c.day && c.day < today) return false; const its = new Set(of(c));
  return !all.slice(all.findIndex((x) => x.id === m.id) + 1).some((x) => x.state === 'done' && x.change && (of(x.change).some((y) => its.has(y)) || !!c.acts?.length && !!x.change.acts?.length));
}
/** The page as it was, for looking back at. `can`: it's still theirs to have, so it says what it would do. */
export function asItWas(m: Minded, can: boolean): Minded {
  const o = m.once; if (!o || m.change || !m.reply) return m; const blocks: Block[] = o.reply?.blocks.length ? o.reply.blocks : o.change.blocks; return { ...m, reply: { ...m.reply, blocks }, ...(o.picture ? { picture: o.picture } : {}), ...(can ? { change: o.change } : {}) };
}
