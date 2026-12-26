// Keeping files in someone's own Google Drive, in a real browser on the real Workers, with a Drive that isn't Google's: signing in there and coming
// back, every way that can go, moving what's here, opening it from there, and letting it go.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { Response as Said } from 'miniflare'; import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs';
import { pretendDrive } from '../../connectors/test/pretend-drive.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

let s: Stack, b: Browser, c: Scene, p: Page; const g = pretendDrive({ who: 'maya@example.com' }), out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'drive-'));
/** What they do on Google's page: agree, say no, press Back, or come back with something that isn't right. */
let there: 'yes' | 'no' | 'wrong' | 'stay' = 'yes', seen: URL[] = [];
before(async () => {
  const google = async (u: URL, r: { method: string; headers: unknown; arrayBuffer(): Promise<ArrayBuffer> }) => { const h = Object.fromEntries(r.headers as Iterable<[string, string]>), form = /urlencoded|json/.test(h['content-type'] ?? ''), raw = ['GET', 'HEAD'].includes(r.method) ? undefined : await r.arrayBuffer(), a = await g.answer(u.href, { method: r.method, headers: h, body: raw && (form ? new TextDecoder().decode(raw) : raw) }); return new Said(a.status === 308 || a.status === 204 ? null : await a.arrayBuffer(), { status: a.status, headers: Object.fromEntries(a.headers) }); };
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', vars: { live: { GOOGLE_ID: 'id', GOOGLE_SECRET: 'hush' } }, outside: (u, r) => /googleapis\.com$/.test(u.host) ? google(u, r) : outside(u) }), launch()]); c = await scene(s, b, { open: ['maya'] }); p = c.maya.device.page; c.maya.device.context.setDefaultTimeout(12_000);
  await c.maya.device.context.route('https://accounts.google.com/**', async (r) => {
    const u = new URL(r.request().url()), back = new URL(u.searchParams.get('redirect_uri')!); seen.push(u); if (there === 'stay') return r.fulfill({ contentType: 'text/html', body: '<h1>Not Google</h1>' });
    back.searchParams.set('state', u.searchParams.get('state')!); back.searchParams.set(there === 'no' ? 'error' : 'code', there === 'no' ? 'access_denied' : there === 'yes' ? 'c0de' : 'wrong'); await r.fulfill({ status: 302, headers: { location: back.href } });
  });
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const sheet = () => p.locator('dialog[open]'), press = (name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' }).last().click(), says = (t: string | RegExp) => p.getByText(t).first().waitFor(), shut = () => p.locator('.i-gone').waitFor({ state: 'detached' }), at = () => new URL(p.url()).pathname + new URL(p.url()).search;
const storage = async () => { await p.goto(`${s.url}/settings/storage`); await p.getByRole('group', { name: 'InFlite' }).waitFor(); };
const until = async (what: string, is: () => boolean | Promise<boolean>) => { for (let i = 0; i < 80; i++) { if (await is()) return; await new Promise((r) => setTimeout(r, 250)); } assert.fail(what); };

test('it says what it means first, and every way back that isn’t yes says why, where it’s tried again', { timeout: 100_000 }, async () => {
  await p.setViewportSize({ width: 390, height: 844 }); await storage(); await says('Not connected'); assert.deepEqual(await look(p, 'before', out), []);
  await press('Connect Google Drive'); await sheet().getByText('InFlite can’t see the rest').waitFor(); await still(p); assert.deepEqual(await look(p, 'ask', out), []);
  there = 'no'; await press('Continue to Google'); await says('Google Drive wasn’t connected'); assert.equal(at(), '/settings/storage'); assert.equal(await sheet().count(), 0, 'they said no, so nothing asks again'); assert.deepEqual([seen[0]!.searchParams.get('scope'), seen[0]!.searchParams.get('redirect_uri')], ['https://www.googleapis.com/auth/drive.file', `${s.url}/v2/connections/google-drive/back`]);
  there = 'wrong'; await press('Connect Google Drive'); await press('Continue to Google'); await sheet().getByText('Google couldn’t finish that').waitFor(); assert.equal(at(), '/settings/storage');
  there = 'yes'; g.scope = 'openid'; await press('Try again'); await sheet().getByText('leave it ticked').waitFor(); await still(p); assert.deepEqual(await look(p, 'ticked', out), []); g.scope = 'https://www.googleapis.com/auth/drive.file';
  // Back, from Google's page: the button's there to press again
  there = 'stay'; await press('Try again'); await p.getByText('Not Google').waitFor(); await p.goBack(); await p.getByRole('group', { name: 'InFlite' }).waitFor(); if (!await sheet().count()) await press('Connect Google Drive'); await sheet().getByRole('button', { name: /^(Try again|Continue to Google)$/ }).and(p.locator(':enabled')).waitFor(); there = 'yes';
});
test('connected: they’re told where new files go, all of them are moved, and each opens from there', { timeout: 100_000 }, async () => {
  await storage(); await press('Connect Google Drive'); await press('Continue to Google'); await sheet().getByText('Your Drive’s connected').waitFor(); await sheet().getByText('New files go to your Drive from now on.').waitFor(); await sheet().getByText('maya@example.com').waitFor(); await still(p); assert.deepEqual(await look(p, 'connected', out), []); assert.equal(at(), '/settings/storage');
  await p.reload(); await p.getByRole('group', { name: 'Google Drive' }).waitFor(); assert.equal(await sheet().count(), 0, 'it’s only said once'); await press(/^Move the/); await sheet().getByText('Each one is checked there before it leaves here.').waitFor(); await press(/^Move/); await shut();
  await until('they all went', async () => { const r = await p.evaluate(() => hands.data.call('files.room', {})); return !!r.drive?.count && !r.drive.moving && !r.drive.here.count; }); assert.ok(g.names().length > 0); await says('Your InFlite folder'); await says('always stay here'); await still(p); assert.deepEqual(await look(p, 'moved', out), []);
  await p.goto(`${s.url}/library?kind=file`); await says(/, in Drive$/); const row = p.getByText(/, in Drive$/).first(); await row.locator('xpath=ancestor::*[contains(@class,"i-li")][1]').getByRole('link').first().click(); await p.getByRole('link', { name: 'Google Drive' }).waitFor(); assert.match(await p.getByRole('link', { name: 'Google Drive' }).getAttribute('href') ?? '', /^https:\/\/drive\.google\.com\/file\/d\/file\d+\/view$/);
  const id = at().split('/').pop()!, got = await p.evaluate(async (id) => { const r = await fetch(`/v2/files/${id}`); return [r.status, (await r.arrayBuffer()).byteLength]; }, id); assert.equal(got[0], 200); assert.ok(got[1]! > 0);
});
test('Connections leads to Storage for it, and signed out at Google it says so and is put right', { timeout: 100_000 }, async () => {
  await p.goto(`${s.url}/settings/connections`); await says('Keeps your files, in maya@example.com’s Drive'); await p.getByRole('link', { name: 'Google Drive' }).click(); await p.getByRole('group', { name: 'Google Drive' }).waitFor(); assert.equal(at(), '/settings/storage'); await p.goto(`${s.url}/settings/connections/google-drive`); await p.getByRole('group', { name: 'Google Drive' }).waitFor(); assert.equal(at(), '/settings/storage');
  g.signOut(); await p.evaluate(() => hands.data.call('connections.set', { params: { id: 'google-drive' }, body: { sync: true } })); await says('Google has signed InFlite out'); await still(p); assert.deepEqual(await look(p, 'signed-out', out), []);
  g.who = 'other@example.com'; await press('Sign in again'); await sheet().getByText('Your files are in maya@example.com’s Drive').waitFor(); assert.equal(seen.at(-1)!.searchParams.get('login_hint'), 'maya@example.com'); g.who = 'maya@example.com'; await press('Try again'); await sheet().getByText('Your Drive’s connected').waitFor(); await press('Done'); await shut(); assert.equal(await p.getByText('Google has signed InFlite out').count(), 0);
});
test('disconnecting: left there it says where they are, and brought back first they’re all here', { timeout: 100_000 }, async () => {
  const names = g.names(); await press('Disconnect'); await sheet().getByText('Nothing in your Drive is deleted.').waitFor(); await still(p); assert.deepEqual(await look(p, 'disconnect', out), []); await press('Leave them in Drive'); await shut(); await says('here again once it’s connected.'); assert.deepEqual(g.names(), names);
  await press('Connect it again'); await press('Continue to Google'); await sheet().getByText('Your Drive’s connected').waitFor(); await press('Done'); await shut(); await press('Disconnect'); await press('Bring them back here first'); await shut();
  await until('they’re all back, and it’s let go of', async () => { const r = await p.evaluate(() => hands.data.call('files.room', {})); return !r.drive; }); await says('Not connected'); assert.deepEqual(g.names(), names, 'nothing there is deleted'); assert.ok(g.revoked > 0);
});
