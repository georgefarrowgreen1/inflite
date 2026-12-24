// The morning summary brought here from the first generation and given back, against its real routes: its answers are what
// services/live/test/older.ts and morning.test.ts pretend. It needs a running first generation (see gen1.test.ts).
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { device, type Device } from './people.ts'; import { gen1Of, signInThere, stack, type Stack } from './stack.ts'; import type {} from './hands.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null, b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as Uint8Array).toString('base64url');
let s: Stack, b: Browser, d: Device;
before(async () => { if (g) [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: folder, /* (where nothing has to come, so it's for them to press: how it is where it does is must-notices-gen1.test.ts's) */ vars: { live: { MOVES: '' } } }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

interface Notify { quiet: { on: boolean }; weather: { brief: { name: string } | null; briefAt: string; email: { brief: boolean; warn: boolean } }; fitness: { morning: boolean; at: number | null }; today: { on: boolean; at: number; devices: number } }
/** Asked there as its own page asks. */
async function there<T = Notify>(path: string, method = 'GET', body?: object): Promise<T> {
  const p = g!.member, r = await fetch(`http://127.0.0.1:${g!.ports.account}/api/account/today/${path}`, { method, headers: { cookie: p.cookie, origin: g!.hub, 'content-type': 'application/json', 'x-inflite': '1', 'x-inflite-owner': p.id, 'x-forwarded-for': p.ip }, body: body && JSON.stringify(body) }), text = await r.text(); assert.equal(r.status, 200, `${path}: ${text}`); return JSON.parse(text) as T;
}
const morning = async () => { const { weather: w, fitness: f, today: t } = await there('notify'); return { brief: w.brief?.name ?? null, briefAt: w.briefAt, email: w.email.brief, fitness: f.morning, on: t.on, at: t.at }; };
const phone = async (n: string) => { const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair; return { endpoint: `https://fcm.googleapis.com/fcm/send/${n}-${crypto.randomUUID()}`, keys: { p256dh: b64(await crypto.subtle.exportKey('raw', k.publicKey) as ArrayBuffer), auth: b64(crypto.getRandomValues(new Uint8Array(16))) } }; };
const older = () => d.page.evaluate(async () => (await hands.data.call('notices.older')).morning), mine = () => d.page.evaluate(async () => { const { morning, quiet, ride } = await hands.data.call('me.get'); return { morning, quiet, ride }; });
/** It answers one person only so many times in a minute, whoever asks for them. */
const minute = () => new Promise((f) => setTimeout(f, 61e3));

test('all three of its mornings go quiet for the one here, and come back just as they were', { skip, timeout: 120_000 }, async () => {
  await there('device', 'POST', { sub: await phone('there') });
  await there('notify', 'PATCH', { quiet: { on: true, from: 22, to: 7 }, weather: { brief: { lat: 51.5, lon: -0.12, name: 'London' }, briefAt: '06:45', email: { brief: true } }, fitness: { morning: true, at: 390 }, today: { on: true, at: 435 } }); const was = await morning();
  assert.deepEqual(was, { brief: 'London', briefAt: '06:45', email: true, fitness: true, on: true, at: 435 });
  d = await device(b, s); await d.context.addCookies([{ name: 'account', value: await signInThere(g!, g!.member), url: s.url }]); await d.page.evaluate(async () => { await hands.session.carryOn(); });
  // (what they'd chosen there about quiet hours and rides comes by itself, and stays there too)
  for (let i = 0; i < 80 && (await mine()).quiet === null; i++) await new Promise((f) => setTimeout(f, 250)); assert.deepEqual(await mine(), { morning: null, quiet: '22:00-07:00', ride: 'all' }); assert.equal((await there('notify')).quiet.on, true);
  assert.deepEqual(await older(), { at: '07:15', from: 'today', email: true, brought: false });
  const no = await d.page.evaluate(() => hands.data.call('morning.bring').then(() => 'brought', (e: Error) => e.message)); assert.equal(no, 'Turn on notifications on this device first.'); assert.deepEqual(await morning(), was);
  await d.page.evaluate(async (p) => { await hands.data.call('push.on', { body: { ...p, device: 'Laptop' } }); }, await phone('here'));
  assert.deepEqual(await d.page.evaluate(() => hands.data.call('morning.bring')), { at: '07:15' }); assert.equal((await mine()).morning, '07:15');
  const quiet = await morning(); assert.deepEqual({ brief: quiet.brief, email: quiet.email, fitness: quiet.fitness, on: quiet.on }, { brief: null, email: false, fitness: false, on: false }); assert.deepEqual(await older(), { at: '07:15', from: 'today', email: true, brought: true });
  await d.page.evaluate(async () => { await hands.data.call('morning.leave'); }); assert.deepEqual(await morning(), was); assert.equal((await mine()).morning, null); assert.deepEqual(await older(), { at: '07:15', from: 'today', email: true, brought: false }); assert.deepEqual(d.errors, []);
});
test('someone who asks to leave has it all told of there again, and not if they keep their account', { skip, timeout: 240_000 }, async () => {
  await minute(); const was = await morning(), until = async (on: boolean) => { for (let i = 0; i < 6 && (await there('notify')).today.on !== on; i++) await new Promise((f) => setTimeout(f, 2000)); };
  await d.page.evaluate(() => hands.data.call('morning.bring')); const quiet = await morning(); assert.equal(quiet.on, false);
  const { leaves } = await d.page.evaluate(() => hands.data.call('me.delete', { body: { sure: 'delete my account' } })); assert.ok(leaves); await until(true); assert.deepEqual(await morning(), was);
  await minute(); await d.page.evaluate(() => hands.data.call('me.keep')); await until(false); assert.deepEqual(await morning(), quiet); await d.page.evaluate(() => hands.data.call('morning.leave')); assert.deepEqual(await morning(), was);
});
test('someone who deletes their account here has it all told of there again', { skip, timeout: 180_000 }, async () => {
  await minute(); const was = await morning(); await d.page.evaluate(() => hands.data.call('morning.bring')); assert.equal((await morning()).on, false);
  await d.page.evaluate(() => hands.data.call('me.delete', { body: { sure: 'delete my account', now: true } })); assert.deepEqual(await morning(), was);
});
