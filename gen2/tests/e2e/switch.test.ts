// inflite.ai given to this InFlite and given back, by the real command and against every real Worker, with someone's things waiting on both sides: what they'd
// kept in the first InFlite and not sent, and what they've made here with no connection. The first InFlite is played by its stand-in (tools/older), at staging's
// names. (Its real self is in switch-gen1.test.ts, what the page at the first address says is stayed.test.ts's, and each check of the command its own test's.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Page } from 'playwright'; import type { NewItem } from '@inflite/contract'; import { siteOf } from '../../tools/cloud.mjs'; import { routesOf } from '../../tools/doors.mjs'; import { areas } from '../../tools/older/gather.mjs'; import { json, older, signedOut, type Area, type Older } from '../../tools/older/index.mjs'; import { give, giveBack, type How } from '../../tools/switch.mjs';
import { addresses, theirPage, until, type Addresses } from './addresses.ts'; import { device, join, mailed, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';

/** What of the first InFlite's diary takes what's sent to it: each save once, by the name it was given. (The whole of it is a part of the stand-in's from 2.1 on) */
const saves = new Map<string, { who: string; title: string; times: number }>();
const diary: Area = {
  async answers(r, state) {
    const path = new URL(r.url).pathname.replace(/^\/api\/account\/today\//, ''), make = path === 'system/actions' && r.method === 'POST'; if (!make && !(path === 'organise/record' && r.method === 'PUT')) return null; const p = state.who(r); if (!p) return signedOut();
    const b = await r.json() as { id?: string; operationId: string; version?: number; title?: string; value?: { title: string }; deleted?: boolean }, title = b.title ?? b.value!.title, had = saves.get(b.operationId); if (had) had.times++; else saves.set(b.operationId, { who: p.who, title: b.deleted ? `${title}, taken away` : title, times: 1 });
    const is = { id: b.id ?? b.operationId, title, version: (b.version ?? 0) + 1, updatedAt: state.now() }; return json(make ? { action: is } : { record: is });
  }, seed() {}, later() {},
};
const site = siteOf('next'), KEY = 'the-key-that-the-two-of-them-have-here'; let g: Older, s: Stack, a: Addresses, wayIn: string; const open: Device[] = [];
before(async () => {
  g = older({ ...await areas(), diary }, { key: KEY }); wayIn = /#(\w+)$/.exec((await g.order({ area: 'pages', do: 'fill' })).words!)![1]!;
  s = await stack({ as: 'next', entry: 'tests/e2e/hands.ts', gen1: { key: KEY, fetch: (r) => g.fetch(r) } }); a = await addresses(s, 'next', (r) => g.fetch(r));
}, { timeout: 180_000 });
after(async () => { await a?.stop(); await s?.stop(); });

const press = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }).click(), title = (p: Page, name: string | RegExp) => p.getByRole('heading', { level: 1, name }).waitFor(), at = (p: Page, url: string) => p.waitForURL((u) => u.href === url);
const note = (title: string, body: string): NewItem & { id: string } => ({ id: '', type: 'document', title, sealed: false, data: { kind: 'note', body } }) as never;
/** A note, made as a screen makes one: kept on this device and sent when it can be. Its id. */
const writes = (p: Page, title: string) => p.evaluate(async (n) => { const id = hands.data.newId('document'); await hands.data.items.make({ ...n, id }).kept; return id; }, note(title, `<p>${title}, in full</p>`)), titles = (p: Page) => p.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'document' } })).items.map((i) => i.title).sort());
const rows = async <T>(who: 'core' | 'live' | 'mail', q: string, ...v: unknown[]) => (await (await s.db(who)).prepare(q).bind(...v).all<T>()).results;
const reads = (p: Page, words: string) => p.getByText(words).filter({ visible: true }).first().waitFor();
/** (the front door's own policy doesn't let the status page be asked yet, which is another piece's to mend) */
const wrong = (d: Device) => d.errors.filter((e) => !/status\.2-next/.test(e) && !/^Fetch API cannot load https:\/\/status/.test(e));
const isIn = (p: Page) => p.waitForFunction(() => globalThis.hands?.data.state.value === 'in');
/** Someone new, at the address InFlite 2 had first. (Not by the name of anybody the stand-in has: they'd be them) */
async function person(name: string): Promise<Device> { const d = await device(a.browser, a.at(a.own)); d.context.setDefaultTimeout(15_000); open.push(d); await join(d, await s.invite(), name); await d.page.goto('/'); await isIn(d.page); return d; }
test.afterEach(async () => { a.sendsOn = false; a.odd = null; a.back('home'); a.asked = []; for (const d of open.splice(0)) await d.close(); });

test('both of InFlite 2’s addresses at once: one account, a sign-in for each, and what’s done at one is there at the other', { timeout: 120_000 }, async () => {
  a.lay('home'); const d = await person('Wren'), { page: p, context: c } = d, first = await c.newPage(); await first.goto(a.own); await isIn(first);
  // (the one passkey is good at both. It's this page's, so this is the page that goes)
  await p.goto(`${a.home}/signin`); await press(p, 'Sign in with a passkey'); await isIn(p); await writes(p, 'Kite plans'); await writes(first, 'Paint for the shed');
  for (const x of [p, first]) await until('each has both', async () => (await titles(x)).join() === 'Kite plans,Paint for the shed'); assert.equal(new URL(p.url()).origin, a.home);
  await p.evaluate(() => hands.session.signOut()); await p.waitForFunction(() => hands.data.state.value === 'out'); await first.reload(); await isIn(first); assert.deepEqual(await titles(first), ['Kite plans', 'Paint for the shed']); assert.deepEqual(wrong(d), []);
});
test('at 2., what was made with no connection goes first, and then they’re at the same page of inflite.ai with it there', { timeout: 120_000 }, async () => {
  a.lay('home'); const d = await person('Lena'), { page: p, context: c } = d; await until('its worker has it', () => p.evaluate(() => !!navigator.serviceWorker.controller)); await c.setOffline(true); const id = await writes(p, 'Written on the train'); a.sendsOn = true; await p.goto(`/note/${id}`); await reads(p, 'Written on the train, in full');
  // with no connection they stay, for as long as it takes, and it goes on working. (It hasn't been told yet that InFlite has moved)
  await p.goto('/settings'); await isIn(p); assert.equal(new URL(p.url()).origin, a.own); await p.goto(`/note/${id}`); await reads(p, 'Written on the train, in full'); assert.equal(await s.db('core').then((d) => d.prepare('SELECT count(*) AS n FROM items WHERE id = ?').bind(id).first<{ n: number }>()).then((x) => x!.n), 0);
  await c.setOffline(false); await at(p, `${a.home}/note/${id}`).catch(async () => assert.fail(`it stayed at ${p.url()}`)); const went = a.asked.findIndex((x) => x.host === new URL(a.home).host && x.path === `/note/${id}`), sent = a.asked.findIndex((x) => x.method !== 'GET' && x.path.startsWith('/v2/items') && x.status < 300); assert.ok(sent >= 0 && sent < went, 'and not before it was sent');
  await press(p, 'Sign in with a passkey'); await isIn(p); await reads(p, 'Written on the train, in full'); assert.equal(p.url(), `${a.home}/note/${id}`); assert.deepEqual(await titles(p), ['Written on the train']); assert.deepEqual(wrong(d), []);
});
test('told that InFlite has moved, and then with no connection: they stay, Settings says so, and they go when it’s back', { timeout: 120_000 }, async () => {
  a.lay('home'); const d = await person('Priya'), { page: p, context: c } = d; await until('its worker has it', () => p.evaluate(() => !!navigator.serviceWorker.controller)); await isIn(p); await until('it has asked, and been told no', async () => a.asked.some((x) => x.path === '/v2/health' && x.host === new URL(a.own).host));
  // (it asks as it's opened, and it's said while they're writing something, which nothing takes them from. By the next time it's opened they've finished)
  await p.addInitScript(() => addEventListener('DOMContentLoaded', () => { if (sessionStorage.getItem('wrote')) return; sessionStorage.setItem('wrote', '1'); const f = document.createElement('textarea'); f.value = 'Half a thought'; document.body.appendChild(f); f.focus(); })); a.sendsOn = true; await p.goto('/settings'); await isIn(p); const main = p.locator('#main'), says = main.getByText('InFlite lives at 1.2-next.inflite.ai now.', { exact: true }); await says.waitFor(); assert.ok(await main.getByRole('button', { name: 'Go there' }).isVisible());
  await c.setOffline(true); await writes(p, 'With no connection'); await p.reload(); await main.getByText('You’ll be taken there once it can be reached.', { exact: false }).waitFor(); assert.equal(p.url(), `${a.own}/settings`);
  await c.setOffline(false); await at(p, `${a.home}/settings`); await press(p, 'Sign in with a passkey'); await isIn(p); assert.deepEqual(await titles(p), ['With no connection']); assert.deepEqual(wrong(d), []);
});
test('a link to join that was sent with the first address arrives whole, and lets them in', { timeout: 120_000 }, async () => {
  a.lay('home'); const code = (await s.invite()).split('#')[1]!, d = await device(a.browser, a.at(a.own)), p = await d.context.newPage(); open.push(d); await d.page.close(); await d.passkeys(p); d.context.setDefaultTimeout(15_000); a.sendsOn = true; await p.goto(`${a.own}/join#${code}`).catch(() => { /* it may have gone already */ }); await at(p, `${a.home}/join#${code}`);
  await press(p, /^I’m new here/); await p.getByLabel('Your name').fill('Uma'); await press(p, 'Create account'); await title(p, /Choose a way back in|Write this down/); assert.deepEqual(await p.evaluate(() => [location.origin, hands.data.me.value?.name, hands.session.keyState.value]), [a.home, 'Uma', 'open']); assert.deepEqual(wrong(d), []);
});

/* ---- given, and given back, with things waiting ---- */
const said: string[] = [], how: How = { ready: async () => [], keep: () => {}, say: (l) => said.push(l), times: { try: 30_000, watch: 4_000, bad: 2_000, every: 500 } }, HOLES = ['/auth/', '/account/', '/identity-recovery.js', '/identity-recovery.css'];
const who = async (path: string) => { const t = await (await a.cloudflare.ask(a.home + path, { headers: { accept: 'text/html' } })).text(); return t.includes('<meta name="inflite" content="2">') ? 'ours' : 'theirs'; };
/** A browser the first InFlite has been open in, as Tom, with some of everything it hadn't sent. */
async function toms() {
  const c = await a.browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-GB', timezoneId: 'Europe/London', viewport: { width: 1280, height: 800 } }), p = await c.newPage(); c.setDefaultTimeout(20_000); await c.addInitScript(() => { (globalThis as unknown as { __iflQuiet: number }).__iflQuiet = 1500; });
  await p.goto(`${a.home}/auth/#${wayIn}`); await press(p, 'Tom'); await p.getByText('Signed in as Tom.').waitFor(); await press(p, 'Fill this browser'); await p.getByText('Filled, as Tom.').waitFor(); await p.waitForFunction(() => !!navigator.serviceWorker.controller); open.push({ context: c, page: p, errors: [], close: () => c.close() } as unknown as Device); return { c, p };
}
const ours = (p: Page) => p.locator('meta[name="inflite"][content="2"]').waitFor({ state: 'attached', timeout: 90_000 }), /** (it looks by itself every few minutes, or when it's asked) */ becomes = async (p: Page) => { await p.evaluate(() => document.getElementById('look')?.click()).catch(() => {}); await ours(p); }, sent = () => [...saves.values()].map((x) => `${x.who}: ${x.title} ×${x.times}`).sort();
/** (one that's on its way somewhere itself stops this one) */
const opens = (p: Page) => until('it opens', async () => { await p.goto(a.home); return true; });
/** What the last device to say so had found, and how that went. */
const stands = async () => (await rows<{ found: number; sent: number; kept: number; waiting: number }>('live', 'SELECT found, sent, kept, waiting FROM left_devices ORDER BY at DESC LIMIT 1'))[0];

test('a route at a time, there and back: nobody’s sign-in or account is ever at the wrong one, and one that’s stopped half way is gone on with', { timeout: 120_000 }, async () => {
  for (let n = 0; n <= routesOf('next', 'home').length; n++) { a.back('home'); a.lay('home', n); for (const h of HOLES) assert.equal(await who(h), 'theirs', `${h} with ${n} laid`); assert.equal(await who('/'), n === routesOf('next', 'home').length ? 'ours' : 'theirs'); }
  a.back('home'); a.lay('home', 2); assert.ok(await give(site, 'home', { ...a.cloudflare, ...how }), said.join('\n')); assert.equal(await who('/'), 'ours'); for (const h of HOLES) assert.equal(await who(h), 'theirs');
  assert.equal((await (await s.db('identity')).prepare("SELECT at FROM settings WHERE k = 'moved_at'").all()).results.length, 1); assert.ok(await giveBack(site, 'home', { ...a.cloudflare, ...how }), said.join('\n')); assert.equal(await who('/'), 'theirs'); assert.equal((await (await s.db('identity')).prepare("SELECT at FROM settings WHERE k = 'moved_at'").all()).results.length, 0);
});
test('something’s wrong once it’s given: it goes back by itself, and the page that was open has lost nothing', { timeout: 180_000 }, async () => {
  const { p } = await toms(); said.length = 0; a.odd = (u, w) => w === 'web' && u.origin === a.home && u.pathname === '/api/session' ? Response.json({ signedIn: false }) : null;
  assert.equal(await give(site, 'home', { ...a.cloudflare, ...how }), false); assert.match(said.join('\n'), /api\/session answered 200, and has to be 503\.\nSo it’s going back\./); assert.equal(await who('/'), 'theirs'); await opens(p); await theirPage(p).waitFor(); await p.getByText('Signed in as Tom.').waitFor(); await press(p, 'Count what’s here'); await p.getByText('8 kept to send').waitFor();
});
/** Everything there is here, by name: what arrived twice is there twice. */
const there = async () => [...(await rows<{ title: string }>('core', "SELECT title FROM items WHERE type = 'document'")).map((x) => x.title), ...(await rows<{ subject: string }>('mail', "SELECT subject FROM messages WHERE state = 'draft'")).map((x) => `Draft: ${x.subject}`)], since = async (was: string[]) => { const left = [...was]; return (await there()).filter((x) => { const i = left.indexOf(x); if (i >= 0) left.splice(i, 1); return i < 0; }).sort(); };
const DIARY = (n: number) => ['Books to read', 'Choir, taken away', 'Kitchen', 'Renew passport'].flatMap((x) => Array<string>(n).fill(`tom: ${x} ×1`)), OWN = (n: number) => ['Ask about the worktop', 'Draft: The drawings', 'Drawings.bin', 'Lena Fox'].flatMap((x) => Array<string>(n).fill(x)), all = (n: number) => async () => { const x = await stands(); return x?.waiting === 0 && saves.size === 4 * n; };
/** Until it's all there, which is a moment after the device has it (it's sent from there), and then what there is a moment later is looked at. */
const arrives = async (was: string[], own: string[], diary: string[]) => { let is: string[][] = []; await until('it’s all there', async () => { is = [await since(was), sent()]; return JSON.stringify(is) === JSON.stringify([own, diary]); }, 20_000).catch(() => {}); assert.deepEqual(is, [own, diary]); };
test('given with things waiting there, and given back with something waiting here: each arrives, once, whichever has the address', { timeout: 420_000 }, async () => {
  saves.clear(); said.length = 0; const was = await there(), { c, p } = await toms(); assert.ok(await give(site, 'home', { ...a.cloudflare, ...how }), said.join('\n')); await becomes(p);
  await p.getByRole('heading', { name: 'InFlite has been rebuilt' }).waitFor(); await press(p, 'Carry on from the older InFlite'); await isIn(p); await until('all of it has gone', all(1));
  // (but for his message, as nobody's given him Mail yet: it stays whole, says so, and goes once they have)
  await arrives(was, OWN(1).filter((x) => !x.startsWith('Draft: ')), DIARY(1)); await mailed(s, 'acc_owner', [await p.evaluate(() => hands.data.me.value!.account)], 'away', 'home-next.inflite.ai'); await p.goto(`${a.home}/settings/moved`);
  // (he's told once that his things are moving, wherever he comes in, and goes on to where he was going)
  await title(p, 'Your things are moving here'); await press(p, 'Go on'); await reads(p, 'One message couldn’t be saved: You don’t have Mail here.'); await press(p, 'Try again'); await arrives(was, OWN(1), DIARY(1));
  // (its own sign-in is still where it was, past this InFlite's worker)
  const other = await c.newPage(); await other.goto(`${a.home}/auth/`); await other.getByRole('heading', { name: 'The older sign-in, for practice' }).waitFor(); await other.close();
  // given back while something made here hasn't been sent: that address goes on taking it, and then the first InFlite opens there, with nothing gone and nobody signed out
  await p.goto(a.home); await isIn(p); await c.setOffline(true); const id = await writes(p, 'Made here, on the train'); assert.ok(await giveBack(site, 'home', { ...a.cloudflare, ...how }), said.join('\n')); await c.setOffline(false);
  await until('what was made here got here', async () => (await rows('core', 'SELECT 1 FROM items WHERE id = ?', id)).length === 1); await opens(p); await theirPage(p).waitFor({ timeout: 60_000 }); await p.getByText('Signed in as Tom.').waitFor(); await press(p, 'Count what’s here'); await p.getByText('8 kept to send').waitFor();
  // and given once more, with more waiting there by then: only that comes, and they're still signed in here as well. (In a window of its own, as the first one's page won't try one version twice in ten minutes in one)
  await press(p, 'Fill this browser'); await p.getByText('Filled, as Tom.').waitFor(); const again = await c.newPage(); await again.goto(a.home); await theirPage(again).waitFor(); await p.close(); a.lay('home'); await becomes(again); await isIn(again);
  await until('and what’s new has gone too', all(2)); await arrives(was, [...OWN(2), 'Made here, on the train'], DIARY(2)); assert.equal((await titles(again)).filter((x) => x === 'Drawings.bin').length, 2, 'and they’re his');
});
test('shut after every step of it, and opened again: the same as straight through', { timeout: 420_000 }, async () => {
  saves.clear(); const was = await there(), { c, p } = await toms(); a.lay('home'); await becomes(p); await p.getByRole('heading', { name: 'InFlite has been rebuilt' }).waitFor(); await (await s.db('live')).prepare('DELETE FROM left_devices').run(); let shut = 0;
  for (let n = 0, q = p; ; n++, q = await c.newPage()) {
    // (after a different one each time: the first few, then further on, so that it always gets somewhere)
    let left = 1 + n % 5; const over = new Promise<void>((ok) => { q.on('close', () => ok()); q.on('response', (r) => { if (r.request().method() !== 'GET' && /\/v2\/(?!signin|push|live)/.test(r.url()) && !--left) { shut++; void q.close(); } }); });
    if (n) await q.goto(a.home).catch(() => { /* shut already */ }); else await press(q, 'Carry on from the older InFlite'); await Promise.race([over, until('it’s done', all(1))]); if (await all(1)()) { if (!q.isClosed()) await q.close(); break; } assert.ok(n < 60, 'it never ended');
  }
  assert.ok(shut > 3, `it was only shut ${shut} times`);
  // (the first InFlite may be told twice when the answer never got here, and has it once: it knows a save by its own number)
  const q = await c.newPage(), once = () => { for (const x of saves.values()) x.times = 1; }; await q.goto(a.home); await isIn(q); once(); await arrives(was, OWN(1), DIARY(1)); assert.equal((await stands())!.found, (await stands())!.sent);
});

/* ---- Weather by itself ---- */
test('Weather’s address given: the older one’s page becomes the new Weather with the places it had, and is itself again when it’s given back', { timeout: 180_000 }, async () => {
  const at = 'https://1-weather.2-next.inflite.ai', c = await a.browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-GB', timezoneId: 'Europe/London' }), p = await c.newPage(), older = (q: Page) => q.getByRole('heading', { name: 'The older Weather, for practice' }).waitFor(), kept = (q: Page) => q.evaluate(() => (JSON.parse(localStorage.getItem('wx:places') ?? '[]') as unknown[]).length); c.setDefaultTimeout(30_000); open.push({ context: c, page: p, errors: [], close: () => c.close() } as unknown as Device);
  await p.goto(at); await older(p); await press(p, 'Leave something here'); await p.getByText('Kept here: three Weather places.').waitFor(); await p.waitForFunction(() => !!navigator.serviceWorker.controller); await p.reload(); await older(p); const had = await kept(p); assert.ok(had >= 3); await p.evaluate(() => { localStorage.setItem('wx:settings', JSON.stringify({ temp: 'f', wind: 'mph' })); });
  // (its own Worker has a route there already, as live's does: it's changed to this InFlite's, and back)
  const its = () => a.laid().filter((r) => r.pattern === '1-weather.2-next.inflite.ai/*').map((r) => r.script); assert.deepEqual(its(), ['inflite2-next-gen1']);
  said.length = 0; assert.ok(await give(site, 'weather', { ...a.cloudflare, ...how }), said.join('\n')); assert.deepEqual(its(), ['inflite2-next-web']); assert.equal(await who('/'), 'theirs', 'and InFlite’s own address is as it was');
  // (its page was open all along, and looks for a new version as it always did: the new worker has to take over there and then, or it'd never open)
  await press(p, 'Look for a new version');
  const alone = p.locator('meta[name="inflite-alone"][content="weather"]'); await alone.waitFor({ state: 'attached' }); assert.deepEqual((await p.evaluate(() => caches.keys())).filter((k) => k.startsWith('wx-')), []); await p.getByText('Saved on this device').waitFor(); assert.equal(new URL(p.url()).origin, at); assert.equal(await p.title(), 'Weather'); assert.equal(await p.evaluate(() => (JSON.parse(localStorage.getItem('weather-units') ?? '{}') as { temp?: string }).temp), 'f', 'in the units it had');
  const mine = p.locator('#main').getByRole('button', { name: /^Take .* off your places$/ }); await mine.first().waitFor(); assert.equal(await mine.count(), Math.min(had, 3)); await until('its own worker is here', () => p.evaluate(async () => (await caches.keys()).some((k) => k.startsWith('inflite2-app-')) && !!navigator.serviceWorker.controller));
  // with no connection it opens, as itself, from what's kept here
  await c.setOffline(true); await p.reload(); await p.getByText('Saved on this device').waitFor(); await c.setOffline(false);
  // given back: the older one opens there again, with nothing of its own gone
  assert.ok(await giveBack(site, 'weather', { ...a.cloudflare, ...how }), said.join('\n')); assert.match(said.at(-1)!, /older InFlite’s again/); assert.deepEqual(its(), ['inflite2-next-gen1']); await until('it’s the older one again', async () => { await p.goto(at).catch(() => {}); return await p.getByRole('heading', { name: 'The older Weather, for practice' }).isVisible(); });
  // and wrong from the first word of it: nobody's page changes
  a.odd = (u, w) => w === 'web' && u.origin === at && u.pathname === '/v2/signin/start' ? new Response('', { status: 403 }) : null; said.length = 0; assert.equal(await give(site, 'weather', { ...a.cloudflare, ...how }), false); assert.match(said.join('\n'), /Nobody could sign in at 1-weather/); await p.reload(); await older(p);
});
