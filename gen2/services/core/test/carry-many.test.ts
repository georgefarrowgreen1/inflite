// Years of rides, as somebody has them: in lots, in turns no longer than they may be, and each here once. (MANY=1972 for all of six years.)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { years } from '../../../tools/older/rides.mjs'; import { MIN, pretend, stage } from './carry-fit.ts';

const N = Number(process.env.MANY ?? 450);
test(`${N} rides across, looked at again, and back`, { timeout: 500_000 }, async (t) => {
  pretend(); const s = await stage(), all = years(7, N, 6, s.now()); for (const o of all) await s.add(s.state, 'maya', o as never); s.settle(); const acts = s.state.list<{ id: string }>(`act/maya/`).length; assert.equal(acts, N);
  // each thing that's asked there takes a fifth of a second, and each time the store's asked a hundredth, as they do when they're far away
  let turn = { asked: 0, stored: 0, from: 0 }; const most = { asked: 0, stored: 0, ms: 0 }, gen1 = s.env.GEN1 as unknown as { fetch: (...a: unknown[]) => Promise<Response> }, ask = gen1.fetch.bind(gen1); gen1.fetch = (...a) => { turn.asked++; s.wait(200); return ask(...a); };
  // (`stored`: every statement, since the store counts each of a batch)
  const db = s.db as unknown as { batch: (x: unknown[]) => Promise<unknown>; prepare: (q: string) => unknown }, batch = db.batch.bind(db), prepare = db.prepare.bind(db); db.batch = (x) => { s.wait(10); return batch(x); }; db.prepare = (q) => { turn.stored++; return prepare(q); };
  const to = async (where: 'copy' | 'here' | 'back', want: string) => { for (let i = 1; i < 400; i++) { turn = { asked: 0, stored: 0, from: s.now() }; const a = await s.carry(where); most.asked = Math.max(most.asked, turn.asked); most.stored = Math.max(most.stored, turn.stored); most.ms = Math.max(most.ms, s.now() - turn.from); if (a.state === want) return { a, turns: i }; assert.ok(a.next !== null, a.left.join(' ')); s.wait(Math.max(1, a.next) * 1000); } throw new Error(`never ${want}`); };
  const began = process.hrtime.bigint(), said = (x: string, n: number) => { t.diagnostic(`${x}: ${n} turns, ${Math.round(Number(process.hrtime.bigint() - began) / 1e6)} ms so far; at most, in one turn: ${JSON.stringify(most)}`); assert.ok(most.ms < 60_000 && most.asked < 900 && most.stored < 900, `${x}: ${JSON.stringify(most)}`); Object.assign(most, { asked: 0, stored: 0, ms: 0 }); };
  const c = await to('copy', 'checked'); said('copied', c.turns); assert.deepEqual(c.a.parts.slice(0, 2).map((p) => [p.there, p.here]), [[N, N], [N, N]], c.a.left.join(' ')); assert.equal(await s.one('SELECT count(*) FROM homes'), 0);
  const h = await to('here', 'on'); said('switched', h.turns); assert.equal(await s.one('SELECT count(*) FROM fit_activities a JOIN items i ON i.id = a.item WHERE i.deleted IS NULL'), N); assert.equal((await s.rows('SELECT source, ref FROM fit_sources GROUP BY source, ref')).length, N);
  s.wait(10 * MIN); await to('here', 'on'); said('looked at again', 1); assert.equal(await s.one('SELECT count(*) FROM fit_activities a JOIN items i ON i.id = a.item WHERE i.deleted IS NULL'), N);
  const b = await to('back', 'back'); said('gone back', b.turns); assert.equal(await s.one("SELECT count(*) FROM items WHERE type = 'activity' AND deleted IS NULL AND source = 'inflite'"), 0); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
});
