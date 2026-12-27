// Putting back what's in the Bin, for its own page and for Ask: core's part and mail's, each asked for apart, as no one service has
// both. One that can't be never stops the rest.
import { CallFailed, call, failed, items, online } from '../data.ts';
import { inTurn, type Back, type Gone } from './bin.ts';

export interface Did<T> { g: Gone; got?: T; error?: CallFailed }
/** Each of them, four at a time, waiting its turn when there are more than may be asked for at once. */
export async function each<T>(all: Gone[], go: (g: Gone) => Promise<T>): Promise<Did<T>[]> {
  const out: Did<T>[] = []; let next = 0;
  const one = async () => { while (next < all.length) { const g = all[next++]!; for (let tries = 0; ; tries++) try { out.push({ g, got: await go(g) }); break; } catch (e) { const f = failed(e); if (f.code === 'slow_down' && tries < 3) { await new Promise((r) => setTimeout(r, (f.retry ?? 5) * 1000)); continue; } out.push({ g, error: f }); break; } } };
  await Promise.all(Array.from({ length: Math.min(4, all.length) }, one)); return out;
}
/** Put back, or already back: by another device, or by somebody else a moment ago. Then there's nothing in what it gives. */
async function restore(g: Gone): Promise<Back> {
  try {
    if (g.of === 'letter') { const { box } = await call('mail.change', { params: { id: g.row.id }, body: { box: 'back' } }); return { box }; }
    // (a removal made here that core hasn't had yet is taken back here, connection or not)
    return await items.unremove(g.row.id) ? { count: g.row.inside + 1, folder: true } : await call('bin.restore', { params: { id: g.row.id } });
  } catch (e) { const f = failed(e); if (f.code === 'already_done') return {}; throw f.code === 'offline' && !online.peek() ? new CallFailed('offline', 'Putting it back needs a connection.') : f; }
}
/** All of these: a folder before what was in it, so that it finds it there again. */
export async function putBack(all: Gone[]): Promise<Did<Back>[]> { const out: Did<Back>[] = []; for (const some of inTurn(all)) out.push(...await each(some, restore)); return out; }
