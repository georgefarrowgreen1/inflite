// Both generations on the same data. It needs a running first generation, so it's only run when it's told where:
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 npm run test:e2e
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { device, type Device } from './people.ts'; import { gen1Of, signInThere, stack, type Stack } from './stack.ts';
import type {} from './hands.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null;

let s: Stack, b: Browser, d: Device;
before(async () => { if (g) [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: folder, vars: { identity: { OWNER_GEN1: g.admin.id } } }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>): Promise<T> => { for (let i = 0; i < 80; i++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`never happened: ${what}`); };
/** The day that first generation was filled, which is when its lunch is. */
const day = () => d.page.evaluate(async (at) => (await hands.data.call('day.get', { query: { from: new Date(at).toLocaleDateString('sv') } as never })) as unknown, g!.at);

test('someone signed in to the first generation carries on here, as its owner, with their day', { skip, timeout: 120_000 }, async () => {
  d = await device(b, s); await d.context.addCookies([{ name: 'account', value: await signInThere(g!), url: s.url }]);
  const r = await d.page.evaluate(async () => { const r = await hands.session.carryOn(); return { name: r.me.name, role: r.me.role, first: r.first, key: r.key }; }); assert.deepEqual(r, { name: 'Ada Admin', role: 'owner', first: true, key: 'none' });
  await until('their events arrive', async () => JSON.stringify(await day()).includes('Lunch at Koya'));
});
test('what’s made here is there too', { skip, timeout: 120_000 }, async () => {
  const id = await d.page.evaluate(async () => { const c = hands.data.items.make({ type: 'task', title: 'Descale the kettle', data: { due: new Date().toLocaleDateString('sv') } }); await c.saved; return c.id; }); assert.ok(id);
  const there = async () => (await fetch(`http://127.0.0.1:${g!.ports.ifl}/api/system/actions`, { headers: { cookie: g!.admin.cookie, 'x-inflite': '1', 'x-inflite-owner': g!.admin.id, 'x-forwarded-for': g!.admin.ip } })).text(); await until('it’s in the first generation', async () => (await there()).includes('Descale the kettle'));
});
test('a passkey and an account key are made here, and old conversations come with the old password', { skip, timeout: 60_000 }, async () => {
  const r = await d.page.evaluate(async (password) => { const { opens } = await hands.session.addPasskey(); await hands.session.confirm(); const wrong = await hands.session.setUpKey('not-the-password-at-all').then(() => 'let in', (e: Error) => e.message), { chat } = await hands.session.setUpKey(password); return { opens, wrong, chat, key: await hands.session.lookForKey() }; }, g!.admin.password);
  assert.match(r.wrong, /isn’t the password/); assert.deepEqual([r.chat, r.key], ['brought', 'open']);
});
test('its own screens’ data comes through, as them', { skip, timeout: 60_000 }, async () => {
  const [fitness, chat] = await d.page.evaluate(async () => Promise.all(['/api/fitness/me', '/api/pigeon/sync'].map(async (u) => { const r = await fetch(u); return { status: r.status, text: await r.text() }; }))); assert.equal(fitness!.status, 200, fitness!.text); assert.match(fitness!.text, /ftp/); assert.equal(chat!.status, 200, chat!.text); assert.match(chat!.text, /Max Member/);
  assert.deepEqual(d.errors, []);
});
