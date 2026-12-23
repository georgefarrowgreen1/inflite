// Whose rule moves rides, against the first generation's real one: what services/core/test/rules.test.ts pretends it answers.
// It needs a running first generation (see gen1.test.ts), and nothing else: core's own code asks it, from here.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../../services/core/src/handlers.ts'; import { envWith, maya } from '../../services/core/test/scene.ts'; import { gen1Of, signInThere } from './stack.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null;

/** Its account app where it's running, asked as at its real address. A connection each: one that's been left open is closed at the other end. */
const asked = (path: string, method: string | undefined, headers: HeadersInit | undefined, body: BodyInit | null | undefined) => { const h = new Headers(headers); h.set('connection', 'close'); h.set('origin', g!.hub); h.set('x-forwarded-for', g!.member.ip); h.set('cookie', h.get('cookie')!.replace('__Secure-account=', 'account=')); return fetch(`http://127.0.0.1:${g!.ports.account}${path}`, { method, headers: h, body }); };
/** What every rule there is set to, asked as its own page asks; and one of them set. */
async function there(set?: { rule: string; level: string }): Promise<Record<string, string>> {
  const p = g!.member, r = await asked('/api/account/today/rules', set ? 'PUT' : 'GET', { cookie: p.cookie, 'content-type': 'application/json', 'x-inflite': '1', 'x-inflite-owner': p.id }, set && JSON.stringify(set)), text = await r.text(); assert.equal(r.status, 200, text);
  return set ? there() : Object.fromEntries((JSON.parse(text) as { rules: { rule: string; level: string }[] }).rules.map((x) => [x.rule, x.level]));
}
test('its rule goes quiet at the level it had, and is given that back; none of its others is touched', { skip, timeout: 90_000 }, async () => {
  const before = await there(); assert.ok(before.moveRide && before.addRide); const actor: Actor = { ...maya, gen1: { id: g!.member.id, cookie: await signInThere(g!, g!.member) } }, core = tester('core', handlers, envWith({ GEN1: { fetch: (u: string, i?: RequestInit) => asked(new URL(u).pathname, i?.method, i?.headers, i?.body) } as never }));
  const move = async (back: boolean, quiet = true) => { await core.ok(background(actor, 'connector'), 'rules.move', { body: { back, quiet } }); }, mine = async () => (await core.ok(actor, 'rules.list')).rules.find((r) => r.id === 'ride-weather')!.mode;
  try {
    for (const level of ['suggest', 'do'] as const) {
      const was = await there({ rule: 'moveRide', level }); assert.equal(was.moveRide, level); await move(false, false); assert.deepEqual(await there(), was, 'only written down'); assert.equal(await mine(), 'quiet');
      await move(false); assert.deepEqual(await there(), { ...was, moveRide: 'quiet' }); assert.equal(await mine(), level); await move(true); assert.deepEqual(await there(), was); assert.equal(await mine(), 'quiet');
    }
  } finally { await there({ rule: 'moveRide', level: before.moveRide! }); }
});
