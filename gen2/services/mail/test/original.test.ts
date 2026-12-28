// A message exactly as it came, to keep: only ever as a file, and only its own reader's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eml, world } from './fakes.ts';

test('the original is what came, byte for byte, saved under what it’s about, and never shown as a page', async () => {
  const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.t.ok(w.tom, 'mail.claim', { body: { name: 'tom.reed' } }); const get = (id: string, a = w.ada) => w.t.raw(a, 'mail.original', { params: { id } });
  const raw = eml({ Subject: 'Re: Zoë’s "plan" / 2', 'Content-Type': 'text/html; charset=utf-8', 'Content-Transfer-Encoding': '8bit', body: '<script>x()</script><p>Café</p>' }).replace(/\r?\n/g, '\r\n'); await w.deliver(raw, 'ada@inflite.ai'); const one = async () => (await w.env.DB.prepare("SELECT id FROM messages WHERE state = 'received'").first<string>('id'))!, id = await one(), r = await get(id);
  assert.equal(r.status, 200); assert.equal(await r.text(), raw); const h = (k: string) => r.headers.get(k) ?? ''; assert.equal(h('content-type'), 'message/rfc822'); assert.equal(h('content-length'), String(new TextEncoder().encode(raw).length)); assert.match(h('content-disposition'), /^attachment; filename="Re_ Zo__s _plan_ _ 2\.eml"; filename\*=UTF-8''Re_%20Zo%C3%AB%E2%80%99s%20_plan_%20_%202\.eml$/); assert.equal(h('x-content-type-options'), 'nosniff'); assert.match(h('content-security-policy'), /default-src 'none'.*sandbox/); assert.equal(h('cache-control'), 'private, no-store');
  assert.equal((await get(id, w.tom)).status, 404); assert.equal((await get('msg_nothere1')).status, 404); const { id: mine } = await w.t.ok(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Hi', text: 'Hi' } }); assert.equal((await get(mine)).status, 404, 'one written here never came');
  w.bucket.all.delete(`a/acc_ada/raw/${id}`); assert.equal((await get(id)).status, 404);
});
test('one with nothing to call it by still has a name, and one in the older InFlite says where it is', async () => {
  const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.deliver(eml({ Subject: null }), 'ada@inflite.ai'); const id = (await w.env.DB.prepare('SELECT id FROM messages').first<string>('id'))!; assert.match((await w.t.raw(w.ada, 'mail.original', { params: { id } })).headers.get('content-disposition')!, /filename="Message\.eml"/);
  const older = world({ GEN1MAIL: { fetch: async () => Response.json({}) } }), a = { ...older.ada, role: 'owner' as const, gen1: { id: 'g', cookie: 'c' } }, r = await older.t.raw(a, 'mail.original', { params: { id: 'g1_m1' } }); { const { error: e } = await r.json() as { error: { code: string; message: string } }; assert.deepEqual([e.code, e.message], ['cannot', 'That one’s still in the older InFlite. Save it from there.']); } assert.equal((await older.t.raw(older.ada, 'mail.original', { params: { id: 'g1_m1' } })).status, 404);
});
test('an app or a key that reads mail never sees InFlite’s own letters about getting in', async () => {
  const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.deliver(eml({ Subject: 'Your InFlite code is 123456', body: 'Type it in. Nobody from InFlite will ever ask you for it.' }), 'ada@inflite.ai'); await w.deliver(eml({ Subject: 'Lunch', 'Message-ID': '<lunch@x.example>', body: 'Friday?' }), 'ada@inflite.ai');
  const all = (await w.t.ok(w.ada, 'mail.list', { query: {} })).threads, code = all.find((x) => /code/.test(x.subject))!, m = (await w.t.ok(w.ada, 'mail.thread', { params: { id: code.id } })).messages[0]!; assert.equal(all.length, 2);
  for (const via of ['app', 'token'] as const) { const a = { ...w.ada, via, scopes: ['mail:read' as const] }; for (const q of [{}, { q: '123456' }]) assert.ok(!(await w.t.ok(a, 'mail.list', { query: q })).threads.some((x) => x.id === code.id)); assert.equal((await w.t.ok(a, 'mail.list', { query: {} })).threads.length, 1); assert.equal((await w.t.call(a, 'mail.thread', { params: { id: code.id } })).ok, false); assert.equal((await w.t.raw(a, 'mail.original', { params: { id: m.id } })).status, 404); }
});
