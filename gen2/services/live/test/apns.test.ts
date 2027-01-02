// Notifications in the iPhone app: which go to Apple, how they're signed, what Apple can see, and what each of its answers comes to.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { b64u, unb64u } from '@inflite/server';
import { appleReady, isApple } from '../src/apns.ts'; import { pushable } from '../src/push.ts'; import type { Env } from '../src/types.ts'; import { browser, world } from './stand.ts';

const MIN = 60e3, DEVICE = 'a1'.repeat(32), AT = `https://api.push.apple.com/3/device/${DEVICE}`, code = (r: { ok: boolean; error?: { code: string } } | { ok: true }) => 'error' in r && r.error ? r.error.code : 'ok';
/** A key as Apple gives one: a .p8 file's text. (Made here, for this run.) */
async function owner(kid = 'TESTKEY001') {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair, text = Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey) as ArrayBuffer).toString('base64');
  return { pub: pair.publicKey, set: { APPLE_APP: 'TESTTEAM01.example.inflite', APNS_KEY_ID: kid, APNS_KEY: `-----BEGIN PRIVATE KEY-----\n${text.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n` } };
}
type World = Awaited<ReturnType<typeof world>>;
const tell = (w: World, note: object) => w.t.ok({ ...w.ada, via: 'system' as const }, 'live.tell', { body: { touched: [], tell: [{ account: 'acc_ada', url: '/', title: 'Hi', ...note }] } }), devices = async (w: World) => (await w.env.DB.prepare('SELECT count(*) n FROM devices').first<{ n: number }>())!.n;
const quiet = async (f: () => Promise<unknown>) => { const old = console.error, said: string[] = []; console.error = (x) => { said.push(String(x)); }; try { await f(); } finally { console.error = old; } return said; };
async function ready() { const w = await world(), o = await owner(), p = await browser(AT); Object.assign(w.env, o.set); w.web.answer = () => new Response(''); return { w, o, p }; }
const claims = (h: string) => { const m = /^bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(h)!, of = (s: string) => JSON.parse(new TextDecoder().decode(unb64u(s))) as Record<string, unknown>; return { text: `${m[1]}.${m[2]}`, sig: unb64u(m[3]!), head: of(m[1]!), body: of(m[2]!) }; };

test('only an iPhone’s own address at Apple is Apple’s, and nothing else at those hosts can be named', () => {
  for (const x of [AT, AT.replace('api.', 'api.sandbox.')]) { assert.ok(isApple(x), x); assert.ok(pushable(x), x); } assert.equal(isApple('https://web.push.apple.com/abc'), false); assert.ok(pushable('https://web.push.apple.com/abc'), 'Safari’s still goes the usual way');
  for (const x of ['https://api.push.apple.com/', 'https://api.push.apple.com/3/device/', 'https://api.push.apple.com/3/device/xyz', `${AT}/more`, `${AT}?x=1`, `${AT}#x`, `https://api.push.apple.com/3/device/../../1/apps/${DEVICE}`, AT.replace('api.push', 'api.development.push'), AT.replace('https:', 'http:'), AT.replace('.com/', '.com:444/'), `https://api.push.apple.com/3/device/${'a'.repeat(500)}`]) { assert.equal(isApple(x), false, x); if (/api\.(sandbox\.)?push\.apple\.com[:/]/.test(x)) assert.equal(pushable(x), false, x); }
});
test('it’s only offered once the owner has set all three, and says so', async () => {
  const { set } = await owner(), of = (x: object) => appleReady(x as Env); assert.ok(of(set)); for (const k of ['APPLE_APP', 'APNS_KEY', 'APNS_KEY_ID'] as const) assert.equal(of({ ...set, [k]: '' }), false, k); assert.equal(of({ ...set, APPLE_APP: 'nodot' }), false);
  const w = await world(), p = await browser(AT); assert.equal((await w.t.ok(w.ada, 'push.key')).apple, undefined); assert.equal(code(await w.t.call(w.ada, 'push.on', { body: p.sub })), 'cannot'); assert.equal(await devices(w), 0); Object.assign(w.env, set); assert.equal((await w.t.ok(w.ada, 'push.key')).apple, true); assert.equal(code(await w.t.call(w.ada, 'push.on', { body: p.sub })), 'ok'); assert.equal(await devices(w), 1);
});
test('a note goes to Apple signed by the owner’s key, with nothing in it that Apple can read', async () => {
  const { w, o, p } = await ready(); await w.t.ok(w.ada, 'push.on', { body: p.sub }); const note = { title: 'Dinner at 7', body: 'With Tom', url: '/day', tag: 'itm_1' }; await tell(w, note); await w.pass(1000); assert.equal(w.out.length, 1); const [{ url, init }] = w.out as [typeof w.out[0]], h = new Headers(init.headers);
  assert.equal(url, AT); assert.equal(init.method, 'POST'); assert.equal(init.redirect, 'manual'); assert.equal(h.get('apns-topic'), 'example.inflite'); assert.equal(h.get('apns-push-type'), 'alert'); assert.equal(h.get('apns-priority'), '10'); assert.equal(Number(h.get('apns-expiration')), Math.round((Date.parse('2026-12-21T09:00:00Z') + 864e5) / 1000)); const id = h.get('apns-collapse-id')!; assert.ok(id.length > 0 && id.length <= 64); assert.ok(!id.includes('itm_1')); assert.equal(h.get('ttl'), null); assert.equal(h.get('content-encoding'), null);
  const c = claims(h.get('authorization')!); assert.deepEqual(c.head, { alg: 'ES256', kid: 'TESTKEY001' }); assert.deepEqual(c.body, { iss: 'TESTTEAM01', iat: Math.floor(Date.parse('2026-12-21T09:00:00Z') / 1000) }); assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, o.pub, c.sig, new TextEncoder().encode(c.text)));
  const text = init.body as string, b = JSON.parse(text) as { aps: object; box: string }; assert.deepEqual(b.aps, { alert: { title: 'InFlite', body: 'Something new for you' }, sound: 'default', 'mutable-content': 1 }); assert.deepEqual(Object.keys(b).sort(), ['aps', 'box']); assert.doesNotMatch(text, /Dinner|Tom|itm_1|\/day/); assert.deepEqual(await p.read(unb64u(b.box)), { ...note, k: 'account' }, 'the phone can, and what sort it is');
});
test('one that’s only so until a time isn’t kept by Apple after it, or for more than a day', async () => {
  const { w, p } = await ready(), from = w.now(), ends = () => Number(new Headers(w.out.at(-1)!.init.headers).get('apns-expiration')); await w.t.ok(w.ada, 'push.on', { body: p.sub }); await tell(w, { kind: 'weather', until: new Date(from + 20 * MIN).toISOString() }); await w.pass(1000); assert.equal(ends(), Math.round((from + 20 * MIN) / 1000));
  await tell(w, { kind: 'weather', until: new Date(from + 5000 * MIN).toISOString() }); const at = w.now(); await w.pass(1000); assert.ok(ends() <= (at + 1000) / 1000 + 86400); await tell(w, { kind: 'weather', until: new Date(w.now() - 1).toISOString() }); await w.pass(1000); assert.equal(w.out.length, 2, 'and it isn’t sent when it’s past');
});
test('one signature is used for a while and then made again, never so often that Apple minds', async () => {
  const { w, p } = await ready(); await w.t.ok(w.ada, 'push.on', { body: p.sub }); const seen: { at: number; sig: string }[] = [], old = w.web.answer; w.web.answer = (u, i) => { seen.push({ at: w.now(), sig: new Headers(i.headers).get('authorization')! }); return old(u, i); };
  for (let i = 0; i < 13; i++) { await tell(w, { tag: `t${i}` }); await w.pass(10 * MIN); } const made = [...new Map(seen.toReversed().map((x) => [x.sig, x.at])).values()].sort(); assert.equal(seen.length, 13); assert.ok(made.length > 1 && made.length < 7, `${made.length}`);
  for (let i = 1; i < made.length; i++) assert.ok(made[i]! - made[i - 1]! >= 20 * MIN); for (const x of seen) assert.ok(x.at / 1000 - (claims(x.sig).body.iat as number) <= 50 * 60);
});
test('the longest note still fits what Apple takes', async () => {
  const { w, p } = await ready(); await w.t.ok(w.ada, 'push.on', { body: p.sub }); await tell(w, { title: '本'.repeat(200), body: '🚲'.repeat(250), url: `/${'本'.repeat(480)}` }); await tell(w, { title: 'Long', body: '本'.repeat(500) }); await w.pass(1000);
  for (const o of w.out) assert.ok(new TextEncoder().encode(o.init.body as string).length <= 4096); assert.equal(w.out.length, 2); const read = (await p.read(unb64u((JSON.parse(w.out[1]!.init.body as string) as { box: string }).box))) as { title: string; body: string }; assert.equal(read.title, 'Long'); assert.ok(read.body.length > 300);
});
test('an iPhone that’s gone is forgotten, one Apple can’t take yet is tried again, and a refusal is neither', async () => {
  const says = async (status: number, reason?: string, headers = {}) => { const { w, p } = await ready(); await w.t.ok(w.ada, 'push.on', { body: p.sub }); w.web.answer = () => new Response(reason ? JSON.stringify({ reason }) : '', { status, headers }); await tell(w, {}); const said = await quiet(() => w.pass(5 * MIN)); return { left: await devices(w), tries: w.out.length, said }; };
  for (const [s, r] of [[410, 'Unregistered'], [410, undefined], [400, 'BadDeviceToken'], [400, 'DeviceTokenNotForTopic']] as const) { const x = await says(s, r); assert.deepEqual([x.left, x.tries], [0, 1], `${s} ${r}`); }
  for (const [s, r] of [[403, 'InvalidProviderToken'], [403, 'BadCertificate'], [400, 'BadTopic'], [413, 'PayloadTooLarge'], [404, 'BadPath']] as const) { const x = await says(s, r); assert.deepEqual([x.left, x.tries], [1, 1], `${s} ${r}`); assert.match(x.said.join(), new RegExp(r)); assert.doesNotMatch(x.said.join(), new RegExp(DEVICE)); }
  assert.doesNotMatch((await says(403, `<${DEVICE}>`)).said.join(), new RegExp(DEVICE), 'only a plain word of its is written down');
  for (const s of [429, 500, 503]) { const x = await says(s, undefined, { 'retry-after': '60' }); assert.equal(x.left, 1); assert.ok(x.tries > 1, `${s}`); }
});
test('a signature Apple no longer takes isn’t used again, and a key that won’t open sends nothing', async () => {
  const { w, p } = await ready(); await w.t.ok(w.ada, 'push.on', { body: p.sub }); w.web.answer = () => Response.json({ reason: 'ExpiredProviderToken' }, { status: 403 }); await tell(w, {}); await quiet(() => w.pass(MIN)); w.web.answer = () => new Response(''); await tell(w, {}); await w.pass(MIN); const [a, b] = w.out.map((o) => new Headers(o.init.headers).get('authorization')); assert.ok(a && b && a !== b);
  Object.assign(w.env, { APNS_KEY: 'not a key', APNS_KEY_ID: 'TESTKEY002' }); await tell(w, {}); const said = await quiet(() => w.pass(MIN)); assert.equal(w.out.length, 2); assert.equal(await devices(w), 1); assert.doesNotMatch(said.join(), /not a key/);
});
test('a key pasted on one line, or from Windows, still works; and signing out ends it', async () => {
  const { w, p } = await ready(); for (const f of [(s: string) => s.replaceAll('\n', '\\n'), (s: string) => s.replaceAll('\n', '\r\n'), (s: string) => s.replace(/-----[A-Z ]+-----|\n/g, '')]) { const o = await owner(`K${b64u(crypto.getRandomValues(new Uint8Array(6)))}`); Object.assign(w.env, { ...o.set, APNS_KEY: f(o.set.APNS_KEY) }); await w.t.ok(w.ada, 'push.on', { body: p.sub }); const n = w.out.length; await tell(w, {}); await w.pass(MIN); assert.equal(w.out.length, n + 1); }
  await w.t.ok({ ...w.ada, via: 'system' as const }, 'live.end', { body: { access: [w.ada.access] } }); assert.equal(await devices(w), 0);
});
test('where to goes with the time to set off, and only inside what’s locked', async () => {
  const { w, p } = await ready(), at = new Date(w.now()).toISOString(); w.core['day.alerts'] = () => ({ alerts: [{ id: 'itm_1:leave', at, title: 'Time to set off for Dinner', url: '/item/itm_1', place: '1 High Street, Whitby' }, { id: 'itm_2:10', at, title: 'Choir', url: '/item/itm_2' }], next: null });
  await w.t.ok(w.ada, 'push.on', { body: p.sub }); await w.pass(MIN); const all = await Promise.all(w.out.map(async (o) => { assert.doesNotMatch(o.init.body as string, /Whitby/); return p.read(unb64u((JSON.parse(o.init.body as string) as { box: string }).box)) as Promise<{ tag?: string; place?: string }>; }));
  assert.deepEqual(all.map((n) => [n.tag, n.place]).sort(), [['itm_1:leave', '1 High Street, Whitby'], ['itm_2:10', undefined]]);
});
