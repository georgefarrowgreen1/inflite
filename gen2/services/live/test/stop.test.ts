// Asking a sender's site to stop: only ever somewhere public, one POST that says nothing about who's asking, and what its answer means.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Refused, type BodyOf } from '@inflite/contract'; import { world } from './stand.ts';
const HOUR = 36e5, DAY = 24 * HOUR, URL = 'https://news.example/stop?u=1', quiet = async <T>(f: () => Promise<T>) => { const was = console.error; console.error = () => {}; try { return await f(); } finally { console.error = was; } };
/** One to ask, waiting in mail. */
async function asked(url = URL, answer: () => Response | Promise<Response> = () => new Response('')) {
  const said: BodyOf<'mail.stopped'>[] = [], w = await world({ mail: { 'mail.stopping': () => { if (said.length) throw new Refused('not_found'); return { url }; }, 'mail.stopped': (c) => { said.push(c.body as never); return { ok: true, body: { ok: true }, touched: [{ space: 'acc_ada', kind: 'mail' }] }; } } }); w.web.answer = answer;
  return { w, said, go: async (ms = 1000) => { await w.env.JOBS.send({ do: 'stop', account: 'acc_ada', id: 'stp_1' }); await w.pass(ms); } };
}
test('one POST with the words the standard gives, and nothing else about anyone', async () => {
  const a = await asked(), page = a.w.socket('acc_ada', 'ses_1'); await a.go(); assert.equal(a.w.out.length, 1); const { url, init } = a.w.out[0]!; assert.deepEqual([url, init.method, init.body, init.redirect, Object.fromEntries(new Headers(init.headers))], [URL, 'POST', 'List-Unsubscribe=One-Click', 'manual', { 'content-type': 'application/x-www-form-urlencoded' }]);
  assert.deepEqual([a.said, a.w.queue.length], [[{ ok: true }], 0]); assert.ok(page.said.some((n) => n.t === 'changed' && n.kind === 'mail'), 'a page that’s open hears'); await a.go(); assert.equal(a.w.out.length, 1, 'the same job twice asks once');
});
test('nowhere private is ever reached: by name, by where a name leads, or by being sent on to it', async () => {
  for (const u of ['http://news.example/', 'https://10.0.0.1/', 'https://127.1/', 'https://[::1]/', 'https://localhost/', 'https://router.local/', 'https://metadata.google.internal/', 'https://account.inflite.ai/api', 'https://news.example:8443/', 'https://a:b@news.example/']) { const a = await asked(u); await a.go(DAY); assert.deepEqual([a.w.out.length, a.said, a.w.queue.length], [0, [{ ok: false }], 0], u); }
  for (const names of [['10.0.0.7'], ['93.184.216.34', '169.254.169.254'], ['::1'], []]) { const a = await asked(); a.w.web.names['news.example'] = names; await a.go(DAY); assert.deepEqual([a.w.out.length, a.said], [0, [{ ok: false }]], names.join()); }
  const b = await asked(URL, () => new Response(null, { status: 307, headers: { location: 'https://10.0.0.1/' } })); await b.go(DAY); assert.deepEqual([b.w.out.map((o) => o.url), b.said], [[URL], [{ ok: false, page: true }]]);
});
test('being sent on, or told no, is for the person to do, and isn’t tried again', async () => { for (const status of [301, 302, 303, 307, 308, 400, 401, 403, 404, 405, 410, 422]) { const a = await asked(URL, () => new Response(null, { status, headers: status < 400 ? { location: 'https://news.example/sure' } : {} })); await a.go(DAY); assert.deepEqual([a.w.out.length, a.said, a.w.queue.length], [1, [{ ok: false, page: true }], 0], String(status)); } });
test('a site that’s down is tried again, eight times at most, and then it’s said', async () => {
  for (const down of [() => new Response('', { status: 503 }), () => new Response('', { status: 500 }), () => { throw new TypeError('no route'); }, () => { throw new DOMException('slow', 'TimeoutError'); }]) { const a = await asked(URL, down); await quiet(() => a.go(DAY)); assert.deepEqual([a.w.out.length, a.said, a.w.queue.length], [8, [{ ok: false }], 0]); }
  let n = 0; const b = await asked(URL, () => new Response(null, { status: n++ ? 204 : 503 })); await b.go(HOUR); assert.deepEqual([b.w.out.length, b.said], [2, [{ ok: true }]]); const c = await asked(); let looks = 0; c.w.deps.lookup = async () => { if (!looks++) throw new Error('down'); return ['93.184.216.34']; }; await c.go(HOUR); assert.deepEqual([c.w.out.length, c.said], [1, [{ ok: true }]], 'names not being looked up isn’t a no');
});
test('asked to wait, it waits as long as it’s told', async () => { let n = 0; const a = await asked(URL, () => n++ ? new Response('') : new Response('', { status: 429, headers: { 'retry-after': '7200' } })); await a.go(HOUR); assert.equal(a.w.out.length, 1); await a.w.pass(2 * HOUR); assert.deepEqual([a.w.out.length, a.said], [2, [{ ok: true }]]); });
test('however long the page that comes back is, it isn’t read, and a yes is a yes', async () => { let read = 0; const a = await asked(URL, () => new Response(new ReadableStream({ pull(c) { read++; c.enqueue(new Uint8Array(64 * 1024)); } }), { headers: { 'content-length': '999999999' } })); await a.go(); assert.deepEqual(a.said, [{ ok: true }]); assert.ok(read < 5, String(read)); });
test('one that’s settled, or whose account has gone, is let go of; mail being down only waits', async () => {
  const a = await asked(); a.w.mail['mail.stopping'] = () => { throw new Refused('not_found'); }; await a.go(DAY); assert.deepEqual([a.w.out.length, a.said, a.w.queue.length], [0, [], 0]); let n = 0; a.w.mail['mail.stopping'] = () => { if (!n++) throw new Refused('busy'); return { url: URL }; }; await a.go(HOUR); assert.deepEqual([a.w.out.length, a.said], [1, [{ ok: true }]]);
});
