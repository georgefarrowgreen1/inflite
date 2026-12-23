// Which payment was for which day of a bill: `pays`, on the payment. Written and taken off many at a time, and told of once.
import type { ItemData } from '@inflite/contract';
import type { Ctx } from './env.ts';
import { Stale, canEdit, commit, dataOf, findAll, settled, type Row, type Write } from './store.ts';

/** One payment, and the day of the bill it was for. */
export interface Pay { id: string; bill: string; on: string }
type Pays = ItemData['money']['pays'];
/** Whether a payment counts for the bill it names: only from whoever's bill it is, or someone who may change things where it's kept. Anyone else's says nothing of it. */
export const COUNTS = "EXISTS (SELECT 1 FROM items b WHERE b.id = json_extract(items.data, '$.pays.bill') AND (b.owner = items.owner OR EXISTS (SELECT 1 FROM members m WHERE m.space = b.space AND m.account = items.owner AND m.role IN ('owner', 'edit'))))";
/** The payment as it'll be. (No source is told: which of someone's bills it was for is only InFlite's.) */
export const paying = (c: Ctx, was: Row, pays: Pays): Write => { const { pays: _, ...d } = dataOf<'money'>(was); return { was, now: settled({ ...was, data: JSON.stringify(pays ? { ...d, pays } : d), version: was.version + 1, updated: +c.now }) }; };
/** A statement can have settled thousands, so they go in lots. */
const LOT = 300;
export async function putDown(c: Ctx, writes: Write[], also: D1PreparedStatement[] = []): Promise<void> {
  for (let i = 0; i === 0 || i < writes.length; i += LOT) { const lot = writes.slice(i, i + LOT); await commit(c.env.DB, lot, i ? [] : also); for (const [space, seq] of new Map(lot.map((w) => [w.now.space, w.now.seq]))) c.touch(space, 'items', seq); }
}
/** Takes these off again, where they're still as they were put. `left`: the names of any that have been put down for something else since. */
export async function letGo(c: Ctx, all: Pay[]): Promise<{ count: number; left: string[] }> {
  for (let turn = 0; ; turn++) {
    const rows = await findAll(c.env.DB, all.map((t) => t.id)), may = new Map<string, boolean>(), left = new Set<string>(), writes: Write[] = []; for (const { space } of rows.values()) if (!may.has(space)) may.set(space, await canEdit(c.env.DB, c.actor, space));
    for (const t of all) {
      const r = rows.get(t.id); if (!r || r.deleted !== null || r.type !== 'money') continue; const p = dataOf<'money'>(r).pays; if (!p) continue;
      if (p.bill === t.bill && p.on === t.on && may.get(r.space)) writes.push(paying(c, r, undefined)); else if (may.get(r.space)) left.add(r.title);
    }
    // (one that's being changed at this moment is read again)
    try { await putDown(c, writes); return { count: writes.length, left: [...left] }; } catch (e) { if (!(e instanceof Stale) || turn > 3) throw e; }
  }
}
