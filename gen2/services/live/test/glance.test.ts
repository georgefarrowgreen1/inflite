// The widgets on an iPhone hear that the day has changed: who may ask to, what Apple's told, how often, and what ends it.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor } from '@inflite/contract';
import { GAP, WAIT } from '../src/glance.ts'; import { signedIn, world } from './stand.ts';

const SEC = 1e3, MIN = 60 * SEC, HOUR = 60 * MIN, DAY = 24 * HOUR, TOKEN = 'b2'.repeat(32), code = (r: { ok: boolean; error?: { code: string } } | { ok: true }) => 'error' in r && r.error ? r.error.code : 'ok';
type World = Awaited<ReturnType<typeof world>>;
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
const SET = { APPLE_APP: 'TESTTEAM01.example.inflite', APNS_KEY_ID: 'TESTKEY009', APNS_KEY: Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey) as ArrayBuffer).toString('base64') };
const pass = (a: Actor, id = 'tok_1'): Actor => ({ ...a, via: 'token', access: id, scopes: ['day:read', 'weather:read', 'items:write'] });
const line = (id: string, title: string, more: object = {}) => ({ id, item: id, type: 'event', slot: 'timed', at: '2026-12-21T14:00:00Z', title, source: 'inflite', space: 'me', past: false, actions: [], ...more });
const says = (w: World) => (w.env.DB.prepare('SELECT hash, account, access, sub, print, wait, n FROM glances ORDER BY made, hash').all<{ hash: string; account: string; access: string; sub: string; print: string | null; wait: number | null; n: number }>()).then((r) => r.results);
const changed = (w: World, space = 'acc_ada', kind = 'items') => w.t.ok({ ...w.ada, via: 'system' as const }, 'live.tell', { body: { touched: [{ space, kind }] } });
/** Their days: `days` is what's on each, by its date, and `asked` what was asked for. */
async function ready(days: Record<string, object[]> = { '2026-12-21': [line('itm_1', 'Call')] }) {
  const w = await world({ identity: { 'access.list': () => signedIn('ses_1', 'ses_2', 'tok_1', 'tok_2') } }), asked: { from: string; to: string }[] = []; Object.assign(w.env, SET); w.web.answer = () => new Response('');
  w.core['day.get'] = (c) => { const q = c.query as unknown as { from: string; to: string }; asked.push(q); const all: object[] = []; for (let t = Date.parse(q.from); t < Date.parse(q.to); t += DAY) { const date = new Date(t).toISOString().slice(0, 10); all.push({ date, zone: 'Europe/London', weather: null, moments: days[date] ?? [] }); } return { days: all, now: new Date(w.now()).toISOString(), missing: [] }; };
  return { w, days, asked, on: (token = TOKEN, id = 'tok_1', who = w.ada, more = {}) => w.t.call(pass(who, id), 'push.glance', { body: { token, ...more } }) };
}

test('only the phone’s own pass may ask: not the page, and not an app that may see the day', async () => {
  const { w, on } = await ready(); assert.equal(code(await on()), 'ok'); assert.equal((await says(w)).length, 1);
  for (const a of [w.ada, { ...pass(w.ada), via: 'app' as const }]) for (const r of ['push.glance', 'push.glance.off'] as const) assert.equal(code(await w.t.call(a, r, { body: { token: 'c3'.repeat(32) } })), 'not_allowed');
  for (const scopes of [['day:read'], ['items:write'], ['weather:read']] as const) assert.equal(code(await w.t.call({ ...pass(w.ada), scopes: [...scopes] }, 'push.glance', { body: { token: 'c3'.repeat(32) } })), 'not_allowed', scopes[0]); assert.equal((await says(w)).length, 1);
  Object.assign(w.env, { APNS_KEY: '' }); assert.equal(code(await on('d4'.repeat(32))), 'cannot', 'and not before Apple can be asked'); assert.equal((await says(w)).length, 1);
});
test('given again it’s the same one, and nobody has more than five', async () => {
  const { w, on } = await ready(); await on(); await on(TOKEN, 'tok_2'); let all = await says(w); assert.deepEqual(all.map((r) => r.access), ['tok_2'], 'a new pass takes it over'); assert.doesNotMatch(JSON.stringify(all), new RegExp(TOKEN), 'and it’s kept locked');
  for (let i = 0; i < 7; i++) { await w.pass(SEC); await on(`${i}0`.repeat(32)); } all = await says(w); assert.equal(all.length, 5); await on(TOKEN, 'tok_9', w.tom); assert.deepEqual((await says(w)).filter((r) => r.account === 'acc_tom').map((r) => r.access), ['tok_9']);
});
test('a while after something changes Apple’s told that much, and no more', async () => {
  const { w, on, asked } = await ready(); await on(); await w.pass(HOUR); assert.equal(asked.length, 0, 'nothing has changed'); await changed(w); await w.pass(WAIT - SEC); assert.equal(w.out.length, 0); await w.pass(2 * SEC); assert.equal(w.out.length, 1);
  const { url, init } = w.out[0]!, h = new Headers(init.headers); assert.equal(url, `https://api.push.apple.com/3/device/${TOKEN}`); assert.equal(h.get('apns-push-type'), 'widgets'); assert.equal(h.get('apns-topic'), 'example.inflite.push-type.widgets'); assert.match(h.get('authorization')!, /^bearer /);
  assert.equal(h.get('apns-expiration'), '0', 'Apple keeps one for a phone that’s off, and that’s to be a real notification'); assert.deepEqual(JSON.parse(init.body as string), { aps: { 'content-changed': true } }); assert.deepEqual(asked, [{ from: '2026-12-21', to: '2026-12-28' }]);
});
test('a phone that Apple’s other service knows is told there', async () => {
  const { w, on } = await ready(); await on(TOKEN, 'tok_1', w.ada, { sandbox: true }); await changed(w); await w.pass(WAIT); assert.equal(w.out[0]!.url, `https://api.sandbox.push.apple.com/3/device/${TOKEN}`); await w.t.ok(pass(w.ada), 'push.glance.off', { body: { token: TOKEN, sandbox: true } }); assert.deepEqual(await says(w), []);
});
test('a burst is one, from a minute after the last of it, and never put off for ever', async () => {
  const { w, on, asked } = await ready(); await on(); for (let i = 0; i < 4; i++) { await changed(w); await w.pass(30 * SEC); } assert.equal(asked.length, 0); await w.pass(WAIT); assert.deepEqual([asked.length, w.out.length], [1, 1]);
  await w.pass(HOUR); for (let i = 0; i < 20; i++) { await changed(w); await w.pass(30 * SEC); } assert.ok(asked.length > 1, 'it goes on changing, and is looked at all the same');
});
test('they’re told only when what a widget shows is different', async () => {
  const { w, days, on, asked } = await ready(), next = async () => { const n = w.out.length; await changed(w); await w.pass(GAP + WAIT); return w.out.length - n; }; await on(); assert.equal(await next(), 1); assert.equal(await next(), 0); assert.equal(asked.length, 2);
  const [one] = days['2026-12-21'] as [ReturnType<typeof line>];
  for (const [what, more] of Object.entries({ title: { title: 'Call Tom' }, time: { at: '2026-12-21T15:00:00Z' }, end: { until: '2026-12-21T16:00:00Z' }, leave: { leave: '2026-12-21T14:30:00Z' }, where: { where: 'Whitby' } })) { Object.assign(one, more); assert.equal(await next(), 1, what); assert.equal(await next(), 0, what); }
  // (what the clock or the forecast changes, a widget sees to by itself)
  Object.assign(one, { past: true, detail: 'Dry, 8°' }); assert.equal(await next(), 0); days['2026-12-21']!.push(line('itm_m', 'Rent', { type: 'money', slot: 'all-day' }), line('pln_1', 'An idea')); assert.equal(await next(), 0, 'nor what no widget shows');
  days['2026-12-22'] = [line('itm_2', 'Dentist')]; assert.equal(await next(), 1, 'tomorrow'); days['2026-12-24'] = [line('itm_3', 'Swim')]; assert.equal(await next(), 0, 'and not after that'); days['2026-12-24'].push(line('itm_4', 'Buy bread', { type: 'task', slot: 'to-do' })); assert.equal(await next(), 1, 'but for what’s to be done'); Object.assign(days['2026-12-24'][1]!, { past: true }); assert.equal(await next(), 1, 'or has been');
});
test('one in five minutes, and the last change always goes', async () => {
  const { w, days, on } = await ready(), set = (title: string) => { days['2026-12-21'] = [line('itm_1', title)]; return changed(w); }; await on(); await set('a'); await w.pass(WAIT); assert.equal(w.out.length, 1); const at = w.now();
  await set('b'); await w.pass(2 * MIN); await set('c'); await w.pass(at + GAP - w.now() - SEC); assert.equal(w.out.length, 1); await w.pass(2 * SEC); assert.equal(w.out.length, 2); const [r] = await says(w); await changed(w); await w.pass(DAY / 2); assert.equal(w.out.length, 2, 'it was the last of them that went'); assert.equal((await says(w))[0]!.print, r!.print);
});
test('forty in a day, and then the last of it once the day’s over', async () => {
  const { w, days, on } = await ready(); await on(); const from = w.now(); for (let i = 0; i < 60; i++) { days['2026-12-21'] = [line('itm_1', `Call ${i}`)]; await changed(w); await w.pass(GAP + 5 * SEC); } assert.equal(w.out.length, 40);
  await w.pass(from + DAY - w.now() - MIN); assert.equal(w.out.length, 40); await w.pass(5 * MIN); assert.equal(w.out.length, 41); assert.equal((await says(w))[0]!.n, 1);
});
test('a share of somebody else’s counts, and nothing but what’s in the day does', async () => {
  const { w, on, asked } = await ready(); await on(); await on('e5'.repeat(32), 'tok_t', w.tom); await changed(w, 'acc_ada', 'chat'); await changed(w, 'acc_ada', 'photos'); await w.pass(HOUR); assert.equal(asked.length, 0); await changed(w, 'spc_home'); await w.pass(WAIT); assert.equal(asked.length, 2); assert.equal(w.out.length, 2);
});
test('it ends with the pass, with the phone’s sign-in, and with the account', async () => {
  const { w, on } = await ready(), sys = { ...w.ada, via: 'system' as const }, more = async () => { await changed(w); await w.pass(HOUR); return w.out.length; };
  await on(); await w.t.ok(sys, 'live.end', { body: { access: ['tok_1'] } }); assert.deepEqual(await says(w), []); assert.equal(await more(), 0);
  // (one that was on its way as its pass ended)
  assert.equal(code(await on()), 'ok'); assert.deepEqual(await says(w), []); assert.equal(await more(), 0);
  // ("sign out my other devices", from this phone: its widgets' pass belongs to the sign-in that stays, and goes on)
  const others = () => w.t.ok(sys, 'live.end', { body: { keep: 'ses_1' } }); await on(TOKEN, 'tok_2'); await on('f6'.repeat(32), 'tok_3'); w.identity['access.list'] = () => signedIn('ses_1', 'tok_2'); await others(); assert.deepEqual((await says(w)).map((r) => r.access), ['tok_2']); await changed(w); await w.pass(WAIT); assert.equal(w.out.length, 1);
  // (where nobody can say whose it is, it's not left)
  const old = console.error; console.error = () => {}; w.identity['access.list'] = () => { throw new Error('down'); }; try { await others(); } finally { console.error = old; } assert.deepEqual(await says(w), []);
  w.identity['access.list'] = () => signedIn('ses_1', 'tok_2'); await on(TOKEN, 'tok_2'); await w.t.ok(sys, 'live.end', { body: {} }); assert.deepEqual(await says(w), [], 'signed out everywhere');
  // (nobody says which: the pass ended with its sign-in, or ran out)
  const two = await ready(); await two.on(TOKEN, 'tok_2'); two.w.identity['access.list'] = () => signedIn('ses_1', 'tok_2'); await changed(two.w, 'acc_ada', 'account'); await two.w.pass(MIN); assert.equal((await says(two.w)).length, 1); two.w.identity['access.list'] = () => signedIn('ses_1'); await changed(two.w, 'acc_ada', 'account'); await two.w.pass(MIN); assert.deepEqual(await says(two.w), []);
  const three = await ready(); await three.on(); await three.on('e5'.repeat(32), 'tok_t', three.w.tom); await three.w.t.ok({ ...three.w.ada, via: 'system' }, 'live.remove'); assert.deepEqual((await says(three.w)).map((r) => r.account), ['acc_tom']);
});
test('widgets that were all taken away stop hearing, and somebody else’s can’t be stopped', async () => {
  const { w, on } = await ready(); await on(); await w.t.ok(pass(w.tom), 'push.glance.off', { body: { token: TOKEN } }); assert.equal((await says(w)).length, 1); await w.t.ok(pass(w.ada), 'push.glance.off', { body: { token: TOKEN } }); assert.deepEqual(await says(w), []); await changed(w); await w.pass(HOUR); assert.equal(w.out.length, 0);
});
test('an address Apple no longer knows is forgotten, and one it can’t take yet is tried again', async () => {
  const quiet = async (f: () => Promise<unknown>) => { const old = console.error; console.error = () => {}; try { await f(); } finally { console.error = old; } };
  for (const [status, reason, left] of [[410, 'Unregistered', 0], [400, 'BadDeviceToken', 0], [403, 'InvalidProviderToken', 1]] as const) { const { w, on } = await ready(); await on(); w.web.answer = () => Response.json({ reason }, { status }); await changed(w); await quiet(() => w.pass(HOUR)); assert.equal((await says(w)).length, left, reason); assert.equal(w.out.length, 1, reason); }
  const { w, on } = await ready(); await on(); w.web.answer = () => new Response('', { status: 503 }); await changed(w); await w.pass(WAIT); assert.equal(w.out.length, 1); w.web.answer = () => new Response(''); await w.pass(GAP); assert.equal(w.out.length, 2); await w.pass(HOUR); assert.equal(w.out.length, 2); assert.equal((await says(w))[0]!.n, 2, 'each ask counts');
});
test('whatever Apple says, it’s asked no more often: one in five minutes, forty in a day, and not before it says', async () => {
  const old = console.error; console.error = () => {}; try {
    const said = (status: number, reason: string, headers = {}) => () => Response.json({ reason }, { status, headers });
    for (const [answer, asks, most] of [[said(503, 'ServiceUnavailable'), 1, 12], [said(429, 'TooManyRequests', { 'retry-after': '3600' }), 1, 2], [said(403, 'InvalidProviderToken'), 1, 12], [said(400, 'TopicDisallowed'), 2, 24]] as const) {
      const { w, days, on } = await ready(), step = async (n: number) => { for (let i = 0; i < n; i++) { days['2026-12-21'] = [line('itm_1', `Call ${i}`)]; await changed(w); await w.pass(61 * SEC); } };
      await on(); w.web.answer = answer; await step(59); assert.ok(w.out.length >= asks && w.out.length <= most, `${w.out.length} of ${most}`); if (most === 2) assert.equal(w.out.length, 1, 'it said an hour');
      // (and it hears once Apple will have it)
      w.web.answer = () => new Response(''); const n = w.out.length; await step(1); await w.pass(HOUR); assert.equal(w.out.length, n + 1); const [r] = await says(w); assert.ok(r!.print);
      if (most === 12) { w.web.answer = answer; await step(20 * 59); assert.ok(w.out.length <= 40, `${w.out.length} in a day`); }
    }
  } finally { console.error = old; }
});
test('a day that couldn’t all be read isn’t a change, and is looked at again', async () => {
  const { w, on } = await ready(), whole = w.core['day.get']!; let gone = 'events'; await on(); await changed(w); await w.pass(WAIT); assert.equal(w.out.length, 1);
  w.core['day.get'] = async (c) => ({ ...await whole(c) as object, days: [], missing: [{ source: gone, label: 'Events', message: 'Events couldn’t be read just now.' }] }); await changed(w); await w.pass(HOUR); assert.equal(w.out.length, 1);
  w.core['day.get'] = whole; await w.pass(GAP); assert.equal(w.out.length, 1, 'it’s all there still'); gone = 'weather'; w.core['day.get'] = async (c) => ({ ...await whole(c) as object, days: [], missing: [{ source: gone, label: 'Weather', message: 'The forecast isn’t answering.' }] }); await changed(w); await w.pass(WAIT); assert.equal(w.out.length, 2, 'only what a widget shows is waited for');
});
test('the widgets may be known by their own name and not the app’s, and it’s remembered which', async () => {
  const { w, days, on } = await ready(), topics = () => w.out.map((o) => new Headers(o.init.headers).get('apns-topic')); await on(); w.web.answer = (_u, i) => new Headers(i.headers).get('apns-topic') === 'example.inflite.widgets.push-type.widgets' ? new Response('') : Response.json({ reason: 'DeviceTokenNotForTopic' }, { status: 400 });
  await changed(w); await w.pass(WAIT); assert.deepEqual(topics(), ['example.inflite.push-type.widgets', 'example.inflite.widgets.push-type.widgets']); assert.equal((await says(w)).length, 1); days['2026-12-21'] = []; await changed(w); await w.pass(GAP + WAIT); assert.equal(topics().length, 3);
  w.web.answer = () => Response.json({ reason: 'DeviceTokenNotForTopic' }, { status: 400 }); days['2026-12-21'] = [line('itm_1', 'Back')]; await changed(w); await w.pass(GAP + WAIT); assert.equal(topics().length, 5); assert.deepEqual(await says(w), [], 'it’s neither’s');
  // (put back as it was, for whatever's next)
  await on(); w.web.answer = () => new Response(''); await changed(w); await w.pass(GAP + WAIT);
});
test('their copy of everything says that their widgets are told', async () => {
  const { w, on } = await ready(); await on(); const all = await w.t.ok({ ...w.ada, via: 'system' as const }, 'live.export') as { notifications: { device: string; service: string }[] }; assert.deepEqual(all.notifications.map((n) => [n.device, n.service]), [['Widgets', 'api.push.apple.com']]);
});
