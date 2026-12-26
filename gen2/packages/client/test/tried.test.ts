// A change made here because the same, asked for outright, may have been done with only its answer lost: a ride moved as the connection goes.
import test from 'node:test'; import assert from 'node:assert/strict'; import { ada, world } from './both.ts'; import { rest } from './core.ts'; import { handlers } from '../../../services/core/src/handlers.ts'; import { tester } from '@inflite/server/testing.ts';
const H = 3600e3, base = Math.ceil(Date.now() / H) * H + 48 * H, iso = (t: number) => new Date(t).toISOString();
for (const landed of [true, false]) for (const heard of landed ? [false, true] : [false]) for (const undone of ['never', 'before it goes', 'after']) test(`a move that ${landed ? 'was done' : 'never got there'}${heard ? ', and has been heard of' : ''}, undone ${undone}`, async () => {
  const w = world(), a = await w.device(ada), had = (await a.items.make({ type: 'activity', title: 'Ride', starts: iso(base), ends: iso(base + H), data: { sport: 'ride', planned: true, minutes: 60 } }).saved).item!, id = had.id; await rest();
  const starts = iso(base + 2 * H), ends = iso(base + 3 * H), was = a.item(id).item.value!; if (landed) assert.ok((await tester('core', handlers, w.env as never).call(ada, 'fitness.move', { params: { id }, body: { starts } })).ok); if (heard) { await a.pull(); await rest(); }
  a.net.up = false; const c = a.items.change(id, { starts, ends }, was, true); await c.kept; await rest(); assert.equal(a.item(id).item.value!.starts, starts);
  if (undone === 'before it goes') { await c.undo(); await rest(); assert.equal(a.item(id).item.value!.starts, iso(base)); }
  a.net.up = true; await a.flush(); await rest(60); if (undone === 'after') { await c.undo(); await a.flush(); await rest(60); } await a.pull(); await rest();
  const i = await w.get(ada, id), end = undone === 'never' ? starts : iso(base); assert.deepEqual([i.starts, i.ends, a.item(id).item.value!.starts, a.waiting.value, a.problems.value.length], [end, undone === 'never' ? ends : iso(base + H), end, 0, 0]);
});
