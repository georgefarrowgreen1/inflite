// The garage and the career: kept once each, replaced only by a device that has seen what's there, and the garage in step with the older InFlite's.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { Actor } from '@inflite/contract'; import { validSetup } from '@inflite/astra/rules/identity.js';
import { ada as someone, said, stage, tom } from './astra-scene.ts';

const ada: Actor = { ...someone, gen1: { id: 'g1', cookie: 'c' } }, garage = (bike = 8) => ({ kit: [0, 0, 0, 0, 0, 0, 0, 0], style: {}, psi: 0, bike, position: 'hoods', slots: [null, null, null] }), career = (rides = 1) => ({ v: 1, by: { d1: { rides, metres: 1000 } }, roads: ['lake'] });
const kept = { params: { what: 'garage' as const } }, G = (version: number, body: unknown) => ({ ...kept, body: { version, body } }), C = (version: number, body: unknown) => ({ params: { what: 'career' as const }, body: { version, body } });

test('there’s none until one’s kept, and then it’s as it was sent, for whoever sent it', async () => {
  const s = await stage(); assert.ok(validSetup(garage())); assert.deepEqual(await s.core.ok(ada, 'astra.kept', kept), { version: 0, body: null }); assert.deepEqual(await s.core.ok(ada, 'astra.keep', G(0, garage())), { version: 1 }); assert.deepEqual(await s.core.ok(ada, 'astra.keep', C(0, career())), { version: 1 });
  assert.deepEqual(await s.core.ok(ada, 'astra.kept', kept), { version: 1, body: garage() }); assert.equal((await s.core.ok(tom, 'astra.kept', kept)).version, 0); assert.deepEqual((await s.core.ok(ada, 'astra.home')).kept, [{ what: 'career', version: 1 }, { what: 'garage', version: 1 }]);
});
test('a device that hasn’t seen what’s there is refused, and told which it is', async () => {
  const s = await stage(); await s.core.ok(ada, 'astra.keep', G(0, garage(8))); await s.core.ok(ada, 'astra.keep', G(1, garage(9)));
  for (const v of [0, 1, 3]) { const r = await s.core.call(ada, 'astra.keep', G(v, garage(10))); assert.ok(!r.ok); assert.deepEqual([r.error.code, r.error.current], ['changed_elsewhere', 2]); } const none = await s.core.call(tom, 'astra.keep', G(4, garage())); assert.ok(!none.ok); assert.equal(none.error.current, 0); assert.deepEqual((await s.core.ok(ada, 'astra.kept', kept)).body, garage(9));
});
test('two at once: one’s kept, and the other’s told', async () => {
  const s = await stage(); assert.deepEqual((await Promise.all([8, 9].map((b) => s.say(ada, 'astra.keep', G(0, garage(b)))))).sort(), ['changed_elsewhere', 'ok']);
});
test('one that’s emptied stays empty: an old device can’t bring it back', async () => {
  const s = await stage(); await s.core.ok(ada, 'astra.keep', G(0, garage())); await s.core.ok(ada, 'astra.keep', G(1, null)); assert.deepEqual(await s.core.ok(ada, 'astra.kept', kept), { version: 2, body: null }); for (const v of [0, 1]) assert.equal(await s.say(ada, 'astra.keep', G(v, garage())), 'changed_elsewhere');
});
test('what’s too big, or isn’t right, is refused and changes nothing', async () => {
  const s = await stage(); await s.core.ok(ada, 'astra.keep', G(0, garage())); await s.core.ok(ada, 'astra.keep', C(0, career()));
  for (const b of [{ ...garage(), bike: 90 }, { ...garage(), kit: [99] }, { ...garage(), home: 'Lewes' }, 'x', [], 4]) assert.equal(await s.say(ada, 'astra.keep', G(1, b)), 'bad_request', JSON.stringify(b)); assert.equal(await s.say(ada, 'astra.keep', G(1, { ...garage(), notes: 'x'.repeat(8200) })), 'too_big');
  for (const b of [null, {}, [], { v: 2, by: {} }, { v: 1 }, { v: 1, by: { d: { rides: -1 } } }, { v: 1, by: { d: 3 } }, { v: 1, by: { d: { metres: '9' } } }, { v: 1, by: Object.fromEntries(Array.from({ length: 301 }, (_, i) => [`d${i}`, { rides: 1 }])) }]) assert.equal(await s.say(ada, 'astra.keep', C(1, b)), 'bad_request', JSON.stringify(b).slice(0, 60));
  assert.equal(await s.say(ada, 'astra.keep', C(1, { ...career(), roads: ['x'.repeat(262200)] })), 'too_big'); assert.equal(await s.say(ada, 'astra.keep', C(1, { ...career(2), roads: ['x'.repeat(250000)] })), 'ok'); assert.equal((await s.core.ok(ada, 'astra.kept', kept)).version, 1);
});
test('until Astra’s here it says so, and nothing’s kept', async () => {
  const s = await stage(); await s.here(ada, 'checked'); const r = await s.core.call(ada, 'astra.keep', G(0, garage())); assert.ok(!r.ok); assert.equal(`${r.error.code}: ${r.error.message}`, 'cannot: Astra hasn’t moved here yet.'); assert.deepEqual(await s.rows('SELECT * FROM astra_kept'), []); const h = await s.core.ok(ada, 'astra.home'); assert.deepEqual([h.home, h.kept, h.events], ['moving', [], []]);
});

/* ---- in step with the older InFlite's ---- */
/** The older one's garage, as its own code keeps it. `lost`: it does what it's asked, and the answer never comes. `down`: it does nothing. */
function older(revision = 0, setup: unknown = null) {
  const it = { revision, setup, asked: [] as string[], lost: false, down: false, fetch: async (_u: Request | string, init: RequestInit = {}) => {
    const h = new Headers(init.headers); it.asked.push(`${init.method ?? 'GET'} ${init.body ? JSON.parse(String(init.body)).revision : ''}`.trim()); if (it.down) return Response.json({ error: 'No' }, { status: 503 }); if (h.get('x-inflite-route-owner') !== 'g1' || !h.get('cookie')) return Response.json({ error: 'No' }, { status: 401 });
    let status = 200; if (init.method === 'POST') { const b = JSON.parse(String(init.body)); if (b.revision === it.revision) { it.revision++; it.setup = b.setup; } else status = 409; } if (it.lost) throw new Error('lost'); return Response.json({ ...(status === 409 ? { error: 'Changed' } : {}), revision: it.revision, setup: it.setup }, { status });
  } }; return it;
}
const both = async (o: ReturnType<typeof older>) => { const s = await stage({ GEN1: o as never }); return { ...s, keep: async (v: number, b: unknown) => { const r = await s.core.call(ada, 'astra.keep', G(v, b)); await s.core.settled(); return said(r); }, home: async () => { const h = await s.core.ok(ada, 'astra.home'); await s.core.settled(); return h.kept.find((k) => k.what === 'garage')?.version ?? 0; }, mine: async () => (await s.core.ok(ada, 'astra.kept', kept)).body as { bike: number } | null, later: () => s.run("UPDATE crossings SET kept = json_set(kept, '$.garage.looked', 0)") }; };
const bike = (x: unknown) => (x as { bike: number } | null)?.bike;
test('one kept here goes to the older InFlite, and one changed there comes, at most every ten minutes', async () => {
  const o = older(3, garage(7)), s = await both(o); assert.equal(await s.home(), 1, 'what was there already comes'); assert.equal(bike(await s.mine()), 7); assert.equal(await s.keep(1, garage(8)), 'ok'); assert.deepEqual([o.revision, bike(o.setup)], [4, 8]);
  Object.assign(o, { revision: 5, setup: garage(9) }); const n = o.asked.length; assert.equal(await s.home(), 2); assert.equal(o.asked.length, n, 'it was only just asked'); await s.later(); assert.equal(await s.home(), 3); assert.equal(bike(await s.mine()), 9); assert.equal(o.revision, 5, 'and nothing goes back'); await s.home(); assert.equal(o.revision, 5);
  Object.assign(o, { revision: 6, setup: null }); await s.later(); await s.home(); assert.equal(await s.mine(), null, 'emptied there, it’s emptied here'); assert.equal(await s.keep(4, null), 'ok'); assert.equal(o.setup, null);
});
test('an answer lost each way does no harm, and what couldn’t be sent is owed till it is', async () => {
  const o = older(2, garage(7)), s = await both(o); await s.home(); o.lost = true; await s.keep(1, garage(8)); assert.deepEqual([o.revision, bike(o.setup)], [3, 8]); o.lost = false; assert.equal(await s.home(), 2); assert.deepEqual([o.revision, bike(await s.mine())], [3, 8], 'it had it, and it’s kept once'); const n = o.asked.length; await s.home(); assert.equal(o.asked.length, n, 'nothing’s owed');
  o.down = true; await s.keep(2, garage(9)); await s.home(); assert.equal(bike(o.setup), 8); o.down = false; await s.home(); assert.equal(bike(o.setup), 9);
  o.lost = true; Object.assign(o, { revision: o.revision + 1, setup: garage(10) }); await s.later(); assert.equal(await s.home(), 3); o.lost = false; await s.later(); assert.equal(await s.home(), 4); assert.equal(bike(await s.mine()), 10);
});
test('changed in both, the one here stands', async () => { const o = older(1, garage(7)), s = await both(o); await s.home(); Object.assign(o, { revision: 2, setup: garage(20) }); await s.keep(1, garage(8)); assert.deepEqual([o.revision, bike(o.setup), bike(await s.mine())], [3, 8, 8]); });
test('a garage there that can’t be right is left alone, and with no way there nothing’s asked', async () => {
  const o = older(4, { bike: 'x' }), s = await both(o); assert.equal(await s.home(), 0); assert.equal(await s.mine(), null); const t = await stage(); assert.equal((await t.core.ok(ada, 'astra.home')).home, 'here'); assert.equal(await t.say(ada, 'astra.keep', G(0, garage())), 'ok'); await t.core.settled();
  const p = older(1, garage(7)), u = await stage({ GEN1: p as never }); await u.core.ok(tom, 'astra.home'); await u.core.settled(); assert.deepEqual(p.asked, [], 'he has none there');
});
test('a career no device could join with its own isn’t kept', async () => {
  const s = await stage(); for (const wrong of [{ climbs: [] }, { roads: 'x' }, { years: [] }, { by: { d1: { rides: -1 } } }, { by: [] }]) assert.equal(await s.say(ada, 'astra.keep', C(0, { ...career(), ...wrong })), 'bad_request', JSON.stringify(wrong)); assert.equal(await s.say(ada, 'astra.keep', C(0, career())), 'ok');
});
