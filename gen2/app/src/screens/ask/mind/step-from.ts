// What a change was written from. It waits for as long as somebody likes, and things move on meanwhile: the calendar syncs, somebody they
// share with changes it, they tick it off on their watch. So each step says which version of a thing it was put forward for, and the thing as
// it was is kept with it: what's kept is what they were shown, or it says that it's changed. Pure.
import type { Item } from '@inflite/contract';
import type { Word } from './change.ts';
import { flat, type Records, type Step } from '../records.ts';
import type { Change } from './types.ts';

/** Steps that say nothing by themselves of which version they're for: core would take whatever's there by the time they're kept. */
const BLIND = new Set<Step['do']>(['remove', 'move-session']);
const versionOf = (s: Step): number | undefined => s.do === 'change' ? s.patch?.version : typeof s.args?.version === 'number' ? s.args.version : undefined;
/** Each with the version it's for, counting the steps in front of it, which each make it a newer one. `again`: it's been looked at beside things as they are by now, so it's for those, whatever it was written for. */
export const versioned = (steps: readonly Step[], find: (id: string) => Item | undefined, again = false): Step[] => steps.map((s, i) => {
  const it = s.target && (again ? BLIND.has(s.do) || versionOf(s) !== undefined : BLIND.has(s.do) && versionOf(s) === undefined) ? find(s.target) : undefined; if (!it) return s; const version = it.version + steps.slice(0, i).filter((b) => b.target === s.target).length; return s.do === 'change' ? { ...s, patch: { ...s.patch, version } } : { ...s, args: { ...s.args, version } };
});
/** A change with its versions, and the things as they were when it was put forward. */
export async function noting(c: Change, r: Pick<Records, 'things'>): Promise<Change> {
  const own = new Set(c.steps.flatMap((s) => s.target ? [s.target] : [])), words = (c.parts ?? []).filter((p): p is Word => (p as Word | null)?.is === 'word'); if (!own.size && !words.length) return c;
  // (what a message speaks of is held too, though nothing's done to it: moved or gone by the time it's sent, it says what isn't so)
  const all = await r.things(), text = flat(words.map((w) => w.text).join('. ')), about = new Set([...own, ...words.flatMap((w) => w.of ? [w.of] : []), ...(text ? all.filter((i) => (i.starts || i.allDay) && i.type !== 'message' && flat(i.title).length > 3 && ` ${text} `.includes(` ${flat(i.title)} `)).slice(0, 6).map((i) => i.id) : [])]), now = new Map(all.filter((i) => about.has(i.id)).map((i) => [i.id, i])), steps = versioned(c.steps, (id) => now.get(id));
  // (what was put forward earlier, and is still for the same version, was written from the thing as it was then)
  const had = new Map((c.from ?? []).map((i) => [i.id, i])), from = [...about].flatMap((id) => { const first = steps.find((s) => s.target === id), v = first && versionOf(first), old = had.get(id), it = old && (v === undefined || v === old.version) ? old : now.get(id); return it ? [it] : []; });
  return { ...c, steps: steps.every((s, i) => s === c.steps[i]) ? c.steps : steps, ...(from.length ? { from } : {}) };
}
