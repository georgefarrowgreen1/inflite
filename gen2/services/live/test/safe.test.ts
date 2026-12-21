import { test } from 'node:test'; import assert from 'node:assert/strict';
import { checkHost, isPublic, listed, lookup, publicUrl, reach } from '../src/safe.ts'; import { nextAt } from '../src/clock.ts';
const refused = (f: () => unknown) => assert.throws(f, { name: 'Refused' });
test('an address someone typed has to be a public web address', () => {
  assert.equal(publicUrl(' webcal://cal.example/a.ics?k=1 ').href, 'https://cal.example/a.ics?k=1'); assert.equal(publicUrl('https://cal.example:443/a').href, 'https://cal.example/a');
  for (const u of ['http://cal.example/', 'ftp://cal.example/', 'file:///etc/passwd', 'https://127.0.0.1/', 'https://2130706433/', 'https://0x7f.1/', 'https://0177.0.0.1/', 'https://127.1/', 'https://[::1]/', 'https://[::ffff:10.0.0.1]/', 'https://localhost/', 'https://localhost./', 'https://a.localhost/', 'https://router.local/', 'https://metadata.google.internal/', 'https://nas/', 'https://cal.example:8443/', 'https://me:pw@cal.example/', 'https://1.0.0.127.in-addr.arpa/', 'https://account.inflite.ai/api', 'https://inflite.ai/', 'nonsense', 'javascript:alert(1)', '']) refused(() => publicUrl(u));
});
test('private, local, shared and reserved addresses aren’t public; everyday ones are', () => {
  for (const a of ['0.0.0.0', '10.1.2.3', '100.64.0.1', '100.127.255.255', '127.0.0.1', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.168.1.1', '192.0.0.8', '198.18.0.1', '224.0.0.1', '240.0.0.1', '255.255.255.255', '::', '::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'ff02::1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001::1', '2001:0:1::', '2001:db8::1', '3fff::1', 'nonsense', '1.2.3', '1.2.3.999', '']) assert.equal(isPublic(a), false, a);
  for (const a of ['93.184.216.34', '8.8.8.8', '100.63.255.255', '100.128.0.1', '172.15.0.1', '172.32.0.1', '192.167.1.1', '198.20.0.1', '223.255.255.255', '2606:4700::1111', '2001:4860:4860::8888', '2a00:1450:4009::1']) assert.equal(isPublic(a), true, a);
});
test('a name with any private address is refused, and one that can’t be looked up waits', async () => {
  const d = (a: string[]) => ({ lookup: async () => a });
  await checkHost(d(['8.8.8.8']), 'ok.example'); await assert.rejects(checkHost(d(['8.8.8.8', '10.0.0.1']), 'both.example'), { code: 'cannot' }); await assert.rejects(checkHost(d(['8.8.8.8', '::1']), 'six.example'), { code: 'cannot' }); await assert.rejects(checkHost(d([]), 'gone.example'), { code: 'cannot' });
  await assert.rejects(checkHost({ lookup: async () => { throw new Error('down'); } }, 'x.example'), { name: 'TryLater' });
  const both = lookup(async (u) => Response.json(new URL(u).searchParams.get('type') === 'A' ? { Status: 0, Answer: [{ type: 5, data: 'x.example.' }, { type: 1, data: '8.8.8.8' }] } : { Status: 0, Answer: [{ type: 28, data: '::1' }] }));
  assert.deepEqual(await both('a.example'), ['8.8.8.8', '::1']); await assert.rejects(lookup(async () => Response.json({ Status: 2 }))('a.example'));
});
test('every redirect is checked, and a sign-in never goes along to somewhere else', async () => {
  const seen: { url: string; h: Headers; method?: string; body?: unknown }[] = [], go = (map: Record<string, Response>) => ({ fetch: async (url: string, init: RequestInit) => { seen.push({ url, h: new Headers(init.headers), method: init.method, body: init.body }); assert.equal(init.redirect, 'manual'); return map[url]!; } }), to = (l: string, status = 302) => new Response(null, { status, headers: { location: l } });
  const check = (u: URL) => { if (u.hostname === 'bad.example') throw new Error('refused'); }, auth = { headers: { authorization: 'Basic x', 'x-key': 'y', accept: 'text/calendar' } };
  await assert.rejects(reach(go({ 'https://a.example/': to('https://bad.example/') }), 'https://a.example/', {}, { check }), /refused/);
  for (const l of ['http://a.example/', 'https://a.example:8080/', 'https://u:p@a.example/', 'file:///x']) await assert.rejects(reach(go({ 'https://a.example/': to(l) }), 'https://a.example/', {}, { check }));
  seen.length = 0; const r = await reach(go({ 'https://a.example/': to('/two'), 'https://a.example/two': to('https://b.example/'), 'https://b.example/': new Response('hi') }), 'https://a.example/', auth, { check });
  assert.equal(await r.text(), 'hi'); assert.equal(r.url, 'https://b.example/'); assert.equal(seen[1]!.h.get('authorization'), 'Basic x'); assert.equal(seen[2]!.h.get('authorization'), null); assert.equal(seen[2]!.h.get('x-key'), null); assert.equal(seen[2]!.h.get('accept'), 'text/calendar');
  seen.length = 0; await reach(go({ 'https://a.example/': to('https://b.example/'), 'https://b.example/': new Response('hi') }), 'https://a.example/', { method: 'POST', body: 'x' }, { check }); assert.equal(seen[1]!.method, 'GET'); assert.equal(seen[1]!.body, undefined);
  seen.length = 0; await reach(go({ 'https://a.example/': to('https://b.example/', 307), 'https://b.example/': new Response('hi') }), 'https://a.example/', { method: 'PROPFIND', body: 'x' }, { check }); assert.equal(seen[1]!.method, 'PROPFIND'); assert.equal(seen[1]!.body, 'x');
  await assert.rejects(reach({ fetch: async () => to('https://a.example/') }, 'https://a.example/', {}, { check }), { code: 'cannot' });
});
test('an answer that goes on too long is stopped, whatever it says its size is', async () => {
  const big = () => new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1000)); } })), o = { check() {}, most: 5000 };
  await assert.rejects((await reach({ fetch: async () => big() }, 'https://a.example/', {}, o)).arrayBuffer(), { name: 'TooBig' });
  await assert.rejects(reach({ fetch: async () => new Response('x', { headers: { 'content-length': '6000' } }) }, 'https://a.example/', {}, o), { name: 'TooBig' });
});
test('listed hosts match whole names', () => { const h = ['api.cloud.example', '*.data.example', '*']; assert.ok(listed('api.cloud.example', h) && listed('eu.data.example', h)); for (const x of ['data.example', 'evildata.example', 'api.cloud.example.evil.example', 'x.api.cloud.example']) assert.equal(listed(x, h), false, x); });
test('the morning comes at the time on the wall, whatever the clocks do', () => {
  const at = (hm: string, zone: string, after: string) => new Date(nextAt(hm, zone, Date.parse(after))!).toISOString();
  assert.equal(at('07:00', 'Europe/London', '2026-03-28T07:00:00Z'), '2026-03-29T06:00:00.000Z', 'the clocks went forward overnight'); assert.equal(at('07:00', 'Europe/London', '2026-10-24T06:00:00Z'), '2026-10-25T07:00:00.000Z', 'and back');
  assert.equal(at('01:30', 'Europe/London', '2026-03-28T12:00:00Z'), '2026-03-29T01:30:00.000Z', 'the hour that isn’t there'); assert.equal(at('01:30', 'Europe/London', '2026-10-24T12:00:00Z'), '2026-10-25T00:30:00.000Z', 'the hour that’s there twice: the first');
  assert.equal(at('01:30', 'Europe/London', '2026-10-25T00:30:00Z'), '2026-10-26T01:30:00.000Z', 'and not the second as well'); assert.equal(at('06:45', 'Pacific/Auckland', '2026-12-21T09:00:00Z'), '2026-12-21T17:45:00.000Z'); assert.equal(at('23:59', 'America/Los_Angeles', '2026-12-21T07:58:00Z'), '2026-12-21T07:59:00.000Z');
  assert.equal(nextAt('25:00', 'Europe/London', 0), null); assert.ok(nextAt('07:00', 'Not/AZone', 0));
});
