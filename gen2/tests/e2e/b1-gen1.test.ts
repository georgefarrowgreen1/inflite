// Coming from the first generation, on the screens themselves: carrying on, a passkey in the place of the old address's, and
// old chats with the old password. It needs a running first generation (see gen1.test.ts), and is only run when told where.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look } from '../../tools/shots.mjs'; import { PHONE, device } from './people.ts'; import { gen1Of, signInThere, stack, type Stack } from './stack.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null, out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'b1-'));

let s: Stack, b: Browser;
before(async () => { if (g) [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: folder, vars: { identity: { OWNER_GEN1: g.admin.id } } }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

// (their account there has a passkey, made at the old address, as everyone's does)
test('someone from the first generation carries on, swaps their old passkey, and brings their old chats', { skip, timeout: 110_000 }, async () => {
  const cookie = [{ name: 'account', value: await signInThere(g!), url: s.url }];
  const d = await device(b, s, { ...PHONE, path: '/signin' }), p = d.page; d.context.setDefaultTimeout(15_000); await d.context.addCookies(cookie); const title = (name: string | RegExp) => p.getByRole('heading', { level: 1, name }).waitFor(), press = (name: string) => p.getByRole('button', { name, exact: true }).click(), fine = async (name: string) => assert.deepEqual(await look(p, name, out), []);
  await press('Carry on from the older InFlite'); await title(/^Welcome, Ada Admin/); await p.getByText('made for InFlite’s old address').waitFor(); await fine('gen1-passkey');
  // (a sign-in there that's older than ten minutes has to be shown again, and this browser can't use the old address's passkey here)
  await p.route('**/v2/passkeys/start', (r) => r.fulfill({ status: 403, json: { error: { code: 'confirm', message: 'Confirm it’s you first.' } } }), { times: 1 }); await press('Replace my passkey'); await p.getByText('Your passkey is from InFlite’s old address, and this browser can’t use it here.', { exact: false }).waitFor(); await fine('gen1-passkey-old');
  await press('Replace my passkey');
  await title('Bring your old messages'); await fine('gen1-chats'); await p.getByLabel('Your old password').fill('not-the-password-at-all'); await press('Bring them'); await p.locator('[aria-invalid=true]').waitFor(); await p.getByLabel('Your old password').fill(g!.admin.password); await press('Bring them'); await title('Choose a way back in');
  const { keys, key } = await p.evaluate(async () => ({ keys: (await hands.data.call('access.list')).access.filter((x) => x.detail?.startsWith('Passkey')).map((x) => x.detail), key: hands.session.keyState.value })); assert.deepEqual(keys, ['Passkey'], 'the old one’s gone'); assert.equal(key, 'open'); assert.ok(await p.evaluate(async () => (await hands.data.call('keys.get')).sealed.some((x) => x.name === 'chat')), 'and the chats came with it');
  await p.goto('/settings/rules'); await p.getByText(/If you turn this one on, that one’s turned off/).waitFor(); await fine('gen1-rules'); await p.getByRole('radiogroup', { name: 'Keep rides out of the rain' }).getByRole('radio', { name: 'Suggest' }).click(); await p.getByText(/The same rule in the InFlite you had before has been turned off/).waitFor(); assert.deepEqual(d.errors, []);
});
