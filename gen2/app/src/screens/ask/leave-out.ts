// Leaving parts out of a plan. A part says how a thing is once it's done, counting what the parts before it do, so one that
// follows a part that's left out is written again without that one's change. Pure.
import type { Item } from '@inflite/contract';
import { dataOf, drafted, nothing, patched, same, sameWhen, type Patch } from '@inflite/client/apply.ts';
import { merge } from '@inflite/client/clash.ts';
import { MIN, addDays, instantOn } from '../../parts/words.ts';
import type { Step } from './records.ts';
import type { Clock } from './when.ts';

/** What a part does to the thing it's about, for the parts after it. */
export const patchOf = (s: Step): Patch | null => { if (s.do === 'move-session') return { starts: String(s.args?.starts) }; if (s.do !== 'change' || !s.patch) return null; const { version: _, ...p } = s.patch; return p; };
/** Those left out that a part still in follows on from. */
export const followed = (all: Step[], off: string[]): Step[] => all.filter((s, i) => off.includes(s.id) && !!onto(s) && all.slice(i + 1).some((x) => !off.includes(x.id) && onto(x) === onto(s)));
export const onto = (s: Step) => s.do === 'create' ? s.item?.id : s.target;

export interface Without { steps: Step[]; /** what had to go too: it says nothing without what was left out */ gone: Step[] }
/** The plan without `off`. `item` gives a thing as it is now. Null: one of them has changed since the plan was made. `keep` has
 *  any part that's been put right by hand, by its id. */
export async function leaveOut(all: Step[], off: string[], item: (id: string) => Promise<Item | undefined>, keep: Step[] = all): Promise<Without | null> {
  const ids = new Set(followed(all, off).map((s) => onto(s)!)), hand = new Map(keep.map((s) => [s.id, s])), steps: Step[] = [], gone: Step[] = [], unmade = new Set<string>();
  /** The thing as the whole plan would have it by now, as the parts still in would, and how many of those there have been. */
  const was = new Map<string, { whole: Item; left: Item; n: number }>();
  for (const s of all) {
    const id = onto(s), out = off.includes(s.id), now = hand.get(s.id) ?? s; if (!id || !ids.has(id)) { if (!out) steps.push(now); continue; }
    // (one that's added here is what the parts after it start from; if it isn't to be added, there's nothing for them to change)
    if (s.do === 'create' && out) { unmade.add(id); continue; } if (unmade.has(id)) { if (!out) gone.push(s); continue; }
    if (s.do === 'create') { const as = (x: Step) => drafted({ ...x.item!, id } as Parameters<typeof drafted>[0], '', ''); was.set(id, { whole: as(s), left: as(now), n: 0 }); steps.push(now); continue; }
    let w = was.get(id); if (!w) { const i = await item(id), written = s.patch?.version ?? s.args?.version; if (!i || (typeof written === 'number' && written !== i.version)) return null; was.set(id, w = { whole: i, left: i, n: 0 }); }
    const p = patchOf(s), version = w.left.version + w.n;
    if (out) { if (p) w.whole = patched(w.whole, p); continue; }
    if (s.do !== 'change' || !p) { steps.push(now.args && 'version' in now.args ? { ...now, args: { ...now.args, version } } : now); if (p) { w.whole = patched(w.whole, p); w.left = patched(w.left, p); } w.n++; continue; }
    const m = merge(w.whole, p, w.left); w.whole = patched(w.whole, p);
    if (m.clashes.length || m.over.length || nothing(m.patch)) { gone.push(s); continue; }
    steps.push({ ...now, patch: { ...m.patch, version } }); w.left = patched(w.left, m.patch); w.n++;
  }
  return { steps, gone };
}

/* ---- approved some time after it was made ---- */
/** The time for a step has gone while it waited, as core has it (services/core/src/gone.ts). What repeats comes round again, what's
 *  owed is still owed, and what was asked for on a day already gone by is as it was asked for. */
export function gone(s: Step, made: number, c: Clock): boolean {
  const end = (d: string) => d.length > 10 ? Date.parse(d) : Date.parse(instantOn(c.zone, addDays(d, 1), '00:00')), on = s.do === 'create' ? s.item : s.do === 'change' ? s.patch : undefined, data = (on?.data ?? {}) as { due?: string | null; repeat?: unknown; minutes?: number };
  const votes = s.do === 'create' && s.item!.type === 'event' && !s.item!.starts && !s.item!.allDay ? s.item!.data.poll?.options : undefined, settles = s.do === 'settle' ? s.args?.starts : undefined;
  if (typeof settles === 'string' || votes?.length) { const at = votes ? Math.max(...votes.map((o) => end(o.ends ?? o.starts))) : end(settles as string); return at <= c.now && at > made; }
  if (s.do === 'training') { const t = s.training; if (t?.what !== 'session' && t?.what !== 'race') return false; const at = t.what === 'session' && t.starts ? end(t.starts) + Number(s.args?.minutes ?? 0) * MIN : end(t.day); return at <= c.now && at > made; }
  if (s.do !== 'move-session' && (!on || data.repeat || (s.do === 'create' && s.item!.type === 'money'))) return false; const w = (s.do === 'move-session' ? { starts: s.args?.starts } : on) as { starts?: string; ends?: string; allDay?: string; allDayUntil?: string };
  const over = w.ends ? end(w.ends) : w.starts ? end(w.starts) + (data.minutes ?? 0) * MIN : w.allDay ? end(w.allDayUntil ?? w.allDay) : data.due && (s.do === 'create' || Object.keys(data).length === 1) ? end(data.due) : null; return over !== null && over <= c.now && over > made;
}
/** What paying a bill rests on: with any of it changed, what the others owe has to be worked out again. */
const PAYING = ['due', 'paid', 'owed', 'amount', 'split', 'repeat'];
/** What a day of a repeat rests on, besides when it began: with any of it changed, that day may not be one it falls on. */
const FALLS = ['repeat', 'zone'];
/** The parts of a plan made with no connection, each put together with its thing as it is by now, so that whatever was added, ticked
 *  or changed since stays. `from` are the things as the plan was written from them. A part that's come about already is left
 *  out. Null: a thing has gone, or the very part of it the plan would change has been changed, so it has to be asked for again. */
export function caughtUp(steps: Step[], from: Item[], now: (id: string) => Item | undefined): Step[] | null {
  const by = new Map<string, { whole: Item; left: Item }>(), start = new Map(from.map((i) => [i.id, i])), out: Step[] = [];
  for (const s of steps) {
    const id = s.target, first = id ? start.get(id) : undefined; if (!id || !first) { out.push(s); continue; }
    let w = by.get(id); if (!w) { const i = now(id); if (!i || i.space !== first.space) return null; by.set(id, w = { whole: first, left: i }); }
    if (s.do === 'remove') { if (w.whole.title !== w.left.title || !sameWhen(w.whole, w.left) || !same(dataOf(w.whole), dataOf(w.left))) return null; out.push(s); continue; }
    const p = patchOf(s); if (!p) { out.push(s); continue; } const a = dataOf(w.whole), b = dataOf(w.left);
    if (p.data && ('paid' in p.data || 'owed' in p.data) && PAYING.some((k) => !same(a[k], b[k]))) return null;
    const moving = !!p.data && 'except' in p.data && steps.some((x) => x.do === 'create' && (x.item?.data as { series?: string } | undefined)?.series === id); if (moving && (!sameWhen(w.whole, w.left) || FALLS.some((k) => !same(a[k], b[k])))) return null;
    const m = merge(w.whole, p, w.left); if (m.clashes.length || m.over.length || m.moved !== undefined) return null;
    // (a day of a repeat that's moved is put in as one of its own, and only while the day it's moved from is still there to take off)
    w.whole = patched(w.whole, p); if (nothing(m.patch)) { if (moving) return null; continue; } w.left = patched(w.left, m.patch); out.push(s.do === 'change' ? { ...s, patch: { ...m.patch, version: s.patch!.version } } : s);
  }
  return out;
}
