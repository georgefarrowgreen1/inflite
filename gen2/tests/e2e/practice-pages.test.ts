// The pages that stand in for the first InFlite where its addresses are practised with (tools/older/pages.mjs), in a real browser: they fill it with what
// people's have, open from the device, wait for nobody to be typing, and take a new version by its own updater.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { createServer, type Server } from 'node:https'; import type { AddressInfo } from 'node:net'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { HOMES } from '../../tools/doors.mjs'; import { areas } from '../../tools/older/gather.mjs'; import { older, type Older } from '../../tools/older/index.mjs';

const HOME = `https://${HOMES.next}`, WEATHER = 'https://1-weather.2-next.inflite.ai', dir = mkdtempSync(join(tmpdir(), 'pages-')); let g: Older, s: Server, b: Browser, code: string;
before(async () => {
  g = older(await areas()); code = /#(\w+)$/.exec((await g.order({ area: 'pages', do: 'fill' })).words!)![1]!; execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k'), '-out', join(dir, 'c'), '-days', '2', '-subj', '/CN=practice.example'], { stdio: 'ignore' });
  s = createServer({ key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) }, (q, r) => { const all: Buffer[] = []; q.on('data', (c: Buffer) => all.push(c)).on('end', () => { void (async () => {
    const a = await g.fetch(`https://${q.headers.host}${q.url}`, { method: q.method, headers: Object.entries(q.headers).filter(([k]) => !k.startsWith(':')).map(([k, v]) => [k, String(v)] as [string, string]), ...(all.length ? { body: Buffer.concat(all) } : {}) }); r.writeHead(a.status, { ...Object.fromEntries(a.headers), ...(a.headers.getSetCookie().length ? { 'set-cookie': a.headers.getSetCookie() } : {}) }); r.end(Buffer.from(await a.arrayBuffer()));
  })().catch((e: Error) => { r.writeHead(500); r.end(e.message); }); }); });
  await new Promise<void>((ok) => { s.listen(0, '127.0.0.1', ok); }); b = await launch({ proxy: undefined, args: [`--host-resolver-rules=MAP * 127.0.0.1:${(s.address() as AddressInfo).port}`, '--ignore-certificate-errors'] });
}, { timeout: 120_000 });
after(async () => { await b?.close(); s?.closeAllConnections(); s?.close(); rmSync(dir, { recursive: true }); });
const out = (p: Page) => p.locator('#out'), press = (p: Page, name: string) => p.getByRole('button', { name }).click();

test('someone comes in, fills the browser, and it opens without a connection', { timeout: 120_000 }, async () => {
  const c = await b.newContext({ ignoreHTTPSErrors: true }), p = await c.newPage(), errors: string[] = []; p.on('pageerror', (e) => errors.push(e.message)); await p.goto(HOME); await p.getByText('Nobody is signed in here.').waitFor(); await p.getByRole('link', { name: 'Sign in as someone else' }).click(); await p.getByText('ask for a way in').waitFor(); assert.ok(await p.getByRole('button', { name: 'Tom' }).isDisabled());
  await p.goto('about:blank'); await p.goto(`${HOME}/auth/#${code}`); await press(p, 'Tom'); await p.getByText('Signed in as Tom.').waitFor(); await press(p, 'Fill this browser'); await p.getByText('Filled, as Tom.').waitFor(); const said = await out(p).innerText();
  for (const x of ['8 kept to send', 'organise-notes: Kitchen', 'organise-calendar, deleted: Choir', 'action: Renew passport', 'organise-form-people: Lena Fox', 'capture: Ask about the worktop', 'upload: Drawings.bin', 'someone else’s: organise-notes', 'mail-outbox', 'inflight', 'fitness', 'ifl:hive:history:v1', 'wx:places', 'markets:plan', 'today-app-3']) assert.ok(said.includes(x), `${x} isn’t in:\n${said}`);
  await p.waitForFunction(() => !!navigator.serviceWorker.controller); await c.setOffline(true); await p.reload(); await p.getByRole('heading', { name: 'The older InFlite, for practice' }).waitFor(); await p.getByText('Signed in as Tom.').waitFor(); await press(p, 'Count what’s here'); await p.getByText('8 kept to send').waitFor(); await c.setOffline(false);
  // the doors' pages, with a store of their own
  await p.goto(WEATHER); await p.getByText('Signed in as Tom.').waitFor(); await press(p, 'Leave something here'); await p.getByText('Kept here: three Weather places.').waitFor(); await press(p, 'Send what’s waiting'); await p.getByText('3 sent').waitFor(); assert.deepEqual(errors, []); await c.close();
});
test('a new version goes in by itself, and never while something’s being typed', { timeout: 180_000 }, async () => {
  const c = await b.newContext({ ignoreHTTPSErrors: true }), p = await c.newPage(); await p.addInitScript(() => { (window as unknown as { __iflQuiet: number }).__iflQuiet = 1500; }); await p.goto(HOME); await p.waitForFunction(() => !!navigator.serviceWorker.controller); const version = () => p.locator('#version').innerText(), was = await version();
  await p.getByRole('textbox').fill('Half a thought'); await g.order({ area: 'pages', do: 'late' }); await p.waitForTimeout(3500); await p.evaluate(() => document.querySelector<HTMLButtonElement>('#look')!.click()); await p.getByText('There’s another version').waitFor(); await p.waitForTimeout(6000); assert.equal(await version(), was, 'it waits while there’s typing');
  await p.getByRole('textbox').blur(); await p.waitForFunction((v) => document.getElementById('version')?.textContent !== v, was, { timeout: 60_000 }); await p.getByText('It has just updated itself, and is where it was.').waitFor(); assert.equal(await p.getByRole('textbox').inputValue(), 'Half a thought'); await c.close();
});
