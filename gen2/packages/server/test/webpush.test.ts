// Notifications to a browser: the standards' own examples, one key for good, and what each service's answer comes to. (Who's told, and when, is for whoever calls.)
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { join } from 'node:path';
import { b64u, unb64u } from '../src/ids.ts'; import { testDb } from '../src/testing.ts'; import { after, authorization, fit, keysLoad, lock, push, pushable, vapid, type Pushing, type Sub } from '../src/webpush.ts';
import { browser } from '../../../services/live/test/stand.ts'; import * as live from '../../../services/live/src/push.ts'; import type { Env } from '../../../services/live/src/types.ts'; import { lintImports } from '../../../tools/lint-walls.mjs';

const NOW = Date.parse('2026-12-21T09:00:00Z'), HOUR = 36e5, env = (service = 'status', KEEP_KEY = 'k'.repeat(40)) => ({ DB: testDb(join(import.meta.dirname, `../../../services/${service}/migrations`)), KEEP_KEY });
const flat = (s: { endpoint: string; keys: { p256dh: string; auth: string } }): Sub => ({ endpoint: s.endpoint, ...s.keys });
/** One sent, to a service that answers like this; what it was sent, and what that came to. */
async function sent(answer: () => Response | Promise<Response>, over: Partial<Pushing> = {}, endpoint?: string) {
  const b = await browser(endpoint), out: { url: string; init: RequestInit }[] = [], refused: number[] = [];
  const went = await push(flat(b.sub), fit({ title: 'Chat isn’t working', body: 'Since 14:02' }), { key: await vapid(env(), 'status'), contact: 'https://status2.inflite.ai', now: NOW, until: NOW + HOUR, post: async (url, init) => { out.push({ url, init }); return answer(); }, refused: (s) => { refused.push(s); }, ...over });
  return { b, out, went, refused, headers: new Headers(out[0]?.init.headers) };
}

test('RFC 8291: the example in the standard comes out byte for byte', async () => {
  const pub = unb64u('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'), jwk = { kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, alg = { name: 'ECDH', namedCurve: 'P-256' };
  const pair = { publicKey: await crypto.subtle.importKey('raw', pub, alg, true, []), privateKey: await crypto.subtle.importKey('jwk', jwk, alg, true, ['deriveBits']) } as CryptoKeyPair;
  const out = await lock({ p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, new TextEncoder().encode('When I grow up, I want to be a watermelon'), pair, unb64u('DGv6ra1nlYgDCS1FRnbzlw'));
  assert.equal(b64u(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('RFC 8292: signed for that one service, for half a day, and checkable with the key the browser was given', async () => {
  const v = await vapid(env(), 'status'), h = await authorization(v, 'https://fcm.googleapis.com/fcm/send/abc', 'https://status2.inflite.ai', NOW), m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h)!; assert.equal(m[4], v.pub); assert.equal(unb64u(v.pub).length, 65);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(unb64u(m[2]!))), { aud: 'https://fcm.googleapis.com', exp: (NOW + 12 * HOUR) / 1000, sub: 'https://status2.inflite.ai' });
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('raw', unb64u(v.pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), unb64u(m[3]!), new TextEncoder().encode(`${m[1]}.${m[2]}`)));
});
test('the key is made once, however many ask at once, and is never made again over one that won’t open', async () => {
  const e = env(), [a, b] = await Promise.all([vapid({ ...e }, 'status'), vapid({ ...e }, 'status')]); assert.equal(a.pub, b.pub); const row = () => e.DB.prepare("SELECT v FROM meta WHERE k = 'vapid'").first<string>('v'), was = await row(); assert.ok(!was!.includes('"d"') && !was!.includes('jwk'), 'locked at rest');
  // (another isolate, with a database object of its own: the same key. Every subscription's tied to it, so one made in its place would lose them all)
  const again = (KEEP_KEY: string, whose = 'status') => vapid({ DB: new Proxy(e.DB, { get: (t, k) => { const v = Reflect.get(t, k) as unknown; return typeof v === 'function' ? v.bind(t) : v; } }), KEEP_KEY }, whose);
  assert.equal((await again(e.KEEP_KEY)).pub, a.pub); await assert.rejects(again('x'.repeat(40))); await assert.rejects(again(e.KEEP_KEY, 'live'), 'one service’s isn’t another’s'); assert.equal(await row(), was);
});
test('two that begin together, each seeing no key yet, end with the same one', async () => {
  const { DB, KEEP_KEY } = env(); let first = true, let2!: () => void; const wait = new Promise<void>((f) => { let2 = f; });
  // (each reads before either writes)
  const slow = () => new Proxy(DB, { get: (t, k) => k !== 'prepare' ? Reflect.get(t, k) : (sql: string) => { const s = t.prepare(sql); if (!sql.startsWith('INSERT')) return s; return { bind: (...v: unknown[]) => ({ run: async () => { if (first) { first = false; await wait; } else let2(); return s.bind(...v).run(); } }) }; } }) as D1Database;
  const [a, b] = await Promise.all([vapid({ DB: slow(), KEEP_KEY }, 'status'), vapid({ DB: slow(), KEEP_KEY }, 'status')]); assert.equal(a.pub, b.pub);
});
test('someone who goes while the key’s being read keeps nobody after them waiting', async () => {
  // (when a request's given up, what it had asked for never comes)
  const { DB, KEEP_KEY } = env(); let gone = false; const e = { KEEP_KEY, DB: new Proxy(DB, { get: (t, k) => k === 'prepare' && !gone ? () => { gone = true; return { first: () => new Promise(() => {}) }; } : (Reflect.get(t, k) as (...a: unknown[]) => unknown).bind(t) }) }; void vapid(e, 'status');
  const v = await Promise.race([vapid(e, 'status'), new Promise<null>((f) => { setTimeout(f, 2000, null); })]); assert.ok(gone && v, 'read again'); assert.equal((await vapid(e, 'status')).pub, v.pub);
});
test('live’s key is the one its devices already know: kept under the same name, whoever’s code reads it', async () => {
  const e = env('live'); assert.equal((await vapid(e, 'live')).pub, (await live.vapid(e as unknown as Env)).pub); const kept = JSON.parse((await e.DB.prepare("SELECT v FROM meta WHERE k = 'vapid'").first<string>('v'))!) as { key: string };
  const { reveal } = await import('../src/seal.ts'); assert.equal((JSON.parse(await reveal(e.KEEP_KEY, 'vapid', 'live', kept.key)) as { kty: string }).kty, 'EC');
});
test('only a browser’s own notification service is sent to, and never an app’s', () => {
  for (const at of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/b', 'https://web.push.apple.com/xyz', 'https://x.notify.windows.com/c']) assert.ok(pushable(at), at);
  for (const at of ['https://evil.example/push', 'https://fcm.googleapis.com.evil.example/', 'https://fcm.googleapis.com:444/', Object.assign(new URL('https://fcm.googleapis.com/'), { username: 'ada', password: 'x' }).href, 'http://fcm.googleapis.com/', 'https://push.apple.com.evil.example/', 'https://notify.windows.com/', 'https://10.0.0.1/', `https://fcm.googleapis.com/${'a'.repeat(1000)}`, 'fcm.googleapis.com', '']) assert.equal(pushable(at), false, at);
  // (an iPhone app's address is at Apple's other hosts, and only live has the key for those)
  for (const h of ['api', 'API', 'api.sandbox']) { const at = `https://${h}.push.apple.com/3/device/${'0a'.repeat(32)}`; assert.equal(pushable(at), false, at); } const app = `https://api.push.apple.com/3/device/${'0a'.repeat(32)}`; assert.ok(live.pushable(app)); assert.equal(live.pushable(`${app}/x`), false); assert.equal(live.pushable('https://web.push.apple.com/xyz'), true);
});
test('keys that don’t load, or are the wrong length, are known before anything’s kept', async () => {
  const { sub: { keys } } = await browser(); assert.ok(await keysLoad(keys)); for (const k of [{ ...keys, auth: 'AAAA' }, { ...keys, auth: '' }, { ...keys, auth: '%' }, { ...keys, p256dh: 'AAAA' }, { ...keys, p256dh: b64u(new Uint8Array(65).fill(4)) }, { ...keys, p256dh: b64u(new Uint8Array(65)) }]) assert.equal(await keysLoad(k), false, JSON.stringify(k));
});
test('sent: locked to that browser, once, for as long as it’s worth bringing', async () => {
  const { b, out, went, headers: h } = await sent(() => new Response('', { status: 201 }), { tag: 'i_1' }); assert.equal(went, 'sent'); assert.equal(out.length, 1); assert.equal(out[0]!.url, b.sub.endpoint); assert.deepEqual(await b.read(out[0]!.init.body as Uint8Array<ArrayBuffer>), { title: 'Chat isn’t working', body: 'Since 14:02' });
  assert.equal(out[0]!.init.method, 'POST'); assert.equal(out[0]!.init.redirect, 'manual', 'and never sent on to somewhere else'); assert.equal(h.get('ttl'), '3600'); assert.equal(h.get('urgency'), 'high'); assert.equal(h.get('content-encoding'), 'aes128gcm'); assert.match(h.get('authorization')!, /^vapid t=/);
  assert.match(h.get('topic')!, /^[\w-]{32}$/); const other = await sent(() => new Response(''), { tag: 'i_1' }); assert.notEqual(other.headers.get('topic'), h.get('topic'), 'the same thing said to two browsers doesn’t tie them together'); assert.equal((await sent(() => new Response(''))).headers.has('topic'), false); assert.equal((await sent(() => new Response(''), { until: NOW - 1 })).headers.get('ttl'), '0');
});
test('what a service answers comes to one of four things', async () => {
  for (const [status, want] of [[200, 'sent'], [201, 'sent'], [404, 'gone'], [410, 'gone'], [400, 'refused'], [403, 'refused'], [413, 'refused'], [302, 'refused'], [429, { again: 60 }], [500, { again: 60 }], [503, { again: 60 }]] as const) { const r = await sent(() => new Response(null, { status })); assert.deepEqual(r.went, want, String(status)); assert.deepEqual(r.refused, want === 'refused' ? [status] : [], String(status)); }
  assert.deepEqual((await sent(() => new Response('', { status: 503, headers: { 'retry-after': '120' } }))).went, { again: 120 }); assert.deepEqual((await sent(() => { throw new Error('no answer'); })).went, { again: 60 });
});
test('one it may not send to is never asked, and one whose keys are broken is said, not tried for ever', async () => {
  const r = await sent(() => new Response(''), {}, 'https://evil.example/push'); assert.equal(r.went, 'refused'); assert.equal(r.out.length, 0);
  let asked = 0; await assert.rejects(push({ endpoint: 'https://fcm.googleapis.com/a', p256dh: b64u(new Uint8Array(65).fill(4)), auth: b64u(new Uint8Array(16)) }, fit({}), { key: await vapid(env(), 'status'), contact: 'https://status2.inflite.ai', now: NOW, until: NOW, post: async () => { asked++; return new Response(''); } })); assert.equal(asked, 0);
});
test('Retry-After, in seconds or as a date, within reason', () => { const of = (v?: string, or?: number) => after(new Response('', v === undefined ? {} : { headers: { 'retry-after': v } }), NOW, or); assert.deepEqual([of('120'), of(new Date(NOW + 90e3).toUTCString()), of('1'), of('9999999'), of('soon', 60), of(undefined, 60), of()], [120, 90, 10, 86400, 60, 60, 300]); });
test('a long note is cut to what one message holds, never in half of a letter', () => {
  const read = (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)) as { title: string; body: string }; const n = fit({ title: 'Ada', body: '🚲'.repeat(2000) }); assert.ok(n.length <= 3900); assert.match(read(n).body, /^(🚲)+…$/u); assert.equal(read(fit({ title: 'Ada', body: 'Short' })).body, 'Short'); assert.equal(read(fit({ title: 'Ada' })).body, ''); assert.ok(fit({ body: 'a'.repeat(5000) }, 300).length <= 300);
  const at = performance.now(), long = read(fit({ title: 'Ada', body: `a${'🚲'.repeat(60000)}` })).body; assert.match(long, /^a(🚲)+…$/u); assert.ok(performance.now() - at < 3000, 'however long it was, it takes no time to cut');
});
test('live and the status page may send, and nobody else has the means', () => { const uses = (part: string) => lintImports({ [`services/${part}/src/a.ts`]: "import { push } from '@inflite/server/webpush.ts';" }).length; assert.deepEqual(['live', 'status', 'web', 'identity', 'core', 'mail', 'chat', 'routes'].map(uses), [0, 0, 1, 1, 1, 1, 1, 1]); });
