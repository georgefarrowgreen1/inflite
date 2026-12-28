// Mail's guard, on the real thing: whoever's new is quietly in the same list, a scam loses the name it borrowed, and a file opens only when it's what it says.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look, lookAt, still } from '../../tools/shots.mjs';
import { device, join as joins, mailed, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device, p: Page; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'guard-')), MAYA = 'maya@inflite.ai';
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', vars: { mail: { HOLD: '0' } } }), launch()]); maya = await device(b, s); const { account } = await joins(maya, await s.invite(), 'Maya Okafor'); await mailed(s, 'acc_owner', [account]); p = maya.page; p.context().setDefaultTimeout(8000);
  await p.evaluate(() => hands.data.call('mail.claim', { body: { name: 'maya' } })); await p.evaluate(() => hands.data.refresh((n) => n.startsWith('mail.')));
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const go = async (path: string) => { await p.evaluate((to) => hands.router.go(to), path); await still(p); };
async function until<T>(what: string, f: () => Promise<T>, good: (x: T) => unknown): Promise<T> { let x = await f(); for (let i = 0; i < 150 && !good(x); i++) { await new Promise((r) => setTimeout(r, 60)); x = await f(); } assert.ok(good(x), `${what}: it stayed as ${JSON.stringify(x)?.slice(0, 400)}`); return x; }
const shot = async (page: Page, name: string) => { const was = page.viewportSize()!, wrong = process.env.SHOTS ? await look(page, name, out) : (await lookAt(page, 'phone', name, out)).wrong; const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp.detach(); await page.setViewportSize(was); await still(page); assert.deepEqual(wrong, [], name); };
const pane = () => p.locator('#pane'), button = (name: string, on: { getByRole: Page['getByRole'] } = p) => on.getByRole('button', { name, exact: true }), fresh = () => p.evaluate(() => hands.data.refresh((n) => n.startsWith('mail.')));
let n = 0; const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkmPm/HgAFJAJVqvVnZQAAAABJRU5ErkJggg==', b64 = (x: string) => Buffer.from(x, 'latin1').toString('base64');
interface Part { name: string; mime: string; data: string }
const comes = async (from: string, subject: string, html: string, files: Part[] = []) => { const at = from.replace(/.*<|>/g, ''), head = `From: ${from}\nTo: ${MAYA}\nSubject: ${subject}\nDate: ${new Date().toUTCString()}\nMessage-ID: <g${++n}@x.example>\nMIME-Version: 1.0\n`, page = `Content-Type: text/html; charset=utf-8\n\n${html}\n`;
  await s.deliver(at, MAYA, files.length ? `${head}Content-Type: multipart/mixed; boundary=zz\n\n--zz\n${page}${files.map((f) => `--zz\nContent-Type: ${f.mime}; name="${f.name}"\nContent-Disposition: attachment; filename="${f.name}"\nContent-Transfer-Encoding: base64\n\n${f.data.replace(/.{76}/g, '$&\n')}\n`).join('')}--zz--\n` : `${head}${page}`); };
const letIn = (address: string) => p.evaluate((address) => hands.data.call('mail.sender', { body: { address, known: true } }), address), row = (words: string) => p.locator('.i-li', { hasText: words }).first(), rows = () => p.evaluate(async () => { const r = await hands.data.call('mail.list', { query: { apart: '1' } }); return [r.threads.map((t) => t.subject), (r.strangers ?? []).map((t) => t.subject), r.out ?? 0] as const; });

test('one list: who they know, then whoever’s new, and what was kept out as a quiet line', { timeout: 100_000 }, async () => {
  for (const a of ['tom@reed.example', 'zoe@lind.example']) await letIn(a);
  await comes('Zoe Lind <zoe@lind.example>', 'Saturday', '<p>Shall we say ten at the bridge?</p>'); await comes('Tom Reed <tom@reed.example>', 'Papers for the trip', '<p>Everything’s here. The tickets are locked, so ask me.</p>', [{ name: 'The bridge.png', mime: 'image/png', data: PNG }, { name: 'Route sheet.pdf', mime: 'application/pdf', data: b64('%PDF-1.4 a route') }, { name: 'Notes.docx', mime: 'application/octet-stream', data: b64('Hello') }, { name: 'Invoice.pdf', mime: 'application/pdf', data: b64(`MZ${'\0'.repeat(200)}`) }]);
  await comes('Priya Shah <priya@hillriders.example>', 'The spring ride', '<p>I run the Hill Riders on Sundays. Would you lead the longer group on 14 March?</p><p>Priya</p>'); await comes('Royal Mail <hello@quick-post.example>', 'Your parcel is being held', '<p>We couldn’t deliver your parcel. Pay the £1.45 fee today or it will be returned.</p><p><a href="https://quick-post.example/t">Track my parcel</a></p>');
  await comes('PayPal <security@paypa1.example>', 'Account closed', '<p>Verify your account within 24 hours</p><a href="https://203.0.113.9/in">paypal.com</a>');
  assert.deepEqual((await until('they’re all here', rows, ([a, b, out]) => a.length + b.length === 4 && out === 1)).map((x) => Array.isArray(x) ? [...x].sort() : x), [['Papers for the trip', 'Saturday'], ['The spring ride', 'Your parcel is being held'], 1]);
  await fresh(); await go('/mail'); await p.getByText('New to you', { exact: true }).waitFor(); await p.getByRole('link', { name: '1 kept out today' }).waitFor(); await shot(p, 'list');
});
test('someone new is let in by a press, and by being answered', { timeout: 60_000 }, async () => {
  await row('The spring ride').getByRole('link').click(); await pane().getByText('New to you', { exact: true }).waitFor(); for (const x of ['Reply', 'Let in', 'Block']) await button(x, pane()).waitFor(); await shot(p, 'new');
  await button('Let in', pane()).click(); await button('Let in', pane()).waitFor({ state: 'detached' }); assert.equal(await pane().getByText('New to you', { exact: true }).count(), 0); await until('it’s kept', rows, ([, b]) => !b.includes('The spring ride'));
  await button('Undo').last().click(); await button('Let in', pane()).waitFor(); await until('it’s taken back', rows, ([, b]) => b.includes('The spring ride')); await button('Let in', pane()).click(); await until('and done again', rows, ([, b]) => !b.includes('The spring ride'));
});
test('a scam has the place it came from for a name, and nowhere to press', { timeout: 60_000 }, async () => {
  await go('/mail'); await row('Your parcel is being held').getByText('quick-post.example').waitFor(); await row('Your parcel is being held').getByRole('link').click(); await pane().getByRole('heading', { name: 'quick-post.example' }).waitFor(); await pane().getByText('Not Royal Mail, though it says so').waitFor(); await pane().getByText('Really goes to quick-post.example').waitFor(); assert.equal(await pane().locator('iframe').count(), 0); assert.equal(await pane().locator('a[href*="quick-post"]').count(), 0); assert.equal(await button('Reply', pane()).count(), 0); await shot(p, 'scam');
  await button('It’s fine', pane()).click(); await button('Reply', pane()).waitFor(); await pane().getByRole('heading', { name: 'Royal Mail' }).waitFor();
});
test('files open here when they’re what they say, and don’t when they aren’t', { timeout: 60_000 }, async () => {
  await go('/mail'); await row('Papers for the trip').getByRole('link').click(); await pane().getByText('Not a real PDF, so it won’t open').waitFor(); await pane().getByText('Not a real DOCX, so it won’t open').waitFor(); assert.equal(await pane().getByRole('link', { name: 'Open Invoice.pdf' }).count(), 0); await shot(p, 'files');
  await button('Open The bridge.png', pane()).click(); await p.getByRole('dialog').getByRole('img').first().waitFor(); await p.keyboard.press('Escape');
});
