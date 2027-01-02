// Signing in and the pages that are open to anybody, as the iPhone app's own pages (app/src/native/way-page.ts): each step is said to the app, pressed there and done here, with this page under it all the
// while. What's typed is only ever in what was typed; and what whoever at Apple looks at it does (a recovery key, more than once) goes by the same three names as ever.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import type { Act, Paper } from '../../app/src/native/paper.ts'; import { WAY_ONLY } from '../../app/src/native/parts-wayin.ts';
import { PHONE, device, join } from './people.ts'; import { outside } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

interface Told { do: string; path?: string; paper?: Paper; in: boolean }
interface App { heard: Told[]; says(d: object): void }
const standIn = () => {
  const hello: Record<string, unknown> = { v: 1, app: { version: '4.0.0', build: '9' }, ios: '27.1', can: { health: false, model: 'cannot', native: 14 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 }, app: App = { heard: [], says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { app, webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; account?: string; id?: string; expires?: string }) => {
    app.heard.push({ ...JSON.parse(JSON.stringify(m)) as Told, in: globalThis.hands?.data.state.value === 'in' }); if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
const app = <T, A>(p: Page, f: (a: App, x: A) => T, x?: A) => p.evaluate(`(${f.toString()})(globalThis.app, ${JSON.stringify(x ?? null)})`) as Promise<T>;
const heard = async (p: Page) => await app(p, (a) => a.heard) as Told[], papers = async (p: Page, at = '/signin') => (await heard(p)).filter((m) => (m.paper?.at ?? m.path) === at && /^native\.(paper|none)$/.test(m.do));
const now = async (p: Page, title: string, at = '/signin', more: (x: Paper) => boolean = () => true): Promise<Paper> => { for (let i = 0; ; i++) { const m = (await papers(p, at)).at(-1); if (m?.paper?.title === title && more(m.paper)) return m.paper; if (i > 150) throw new Error(`${title}: ${JSON.stringify((await papers(p, at)).slice(-2)).slice(0, 900)} at ${p.url()}`); await p.waitForTimeout(100); } };
const way = (x: Paper) => { const w = x.parts[0]; assert.ok(w?.k === 'way', JSON.stringify(x).slice(0, 300)); return w; }, press = (p: Page, id: string, value?: string, at = '/signin') => app(p, (a, m) => { a.says({ t: 'press', ...m! }); }, { at, id, ...(value === undefined ? {} : { value }) });
const acts = (x: Paper): Act[] => { const w = way(x); return [...w.back ? [w.back] : [], ...w.foot ?? [], ...w.links ?? [], ...x.parts.flatMap((y) => y.k === 'acts' ? y.acts : [])]; }, named = (x: Paper, label: string): string => { const a = acts(x).find((y) => y.label === label)?.id ?? x.parts.flatMap((y) => y.k === 'list' ? y.rows : []).find((r) => r.title === label)?.press; assert.ok(a, `${label}: ${JSON.stringify(x).slice(0, 700)}`); return a; };
const field = (x: Paper, label: string) => { const f = x.parts.find((y) => y.k === 'input' && y.label === label); assert.ok(f?.k === 'input', label); return f; };
/** With nobody in, only what the app takes then, and only where it takes it. */
async function only(p: Page): Promise<void> { for (const m of await heard(p)) if (!m.in && m.paper) { assert.equal(m.paper.at, '/signin'); for (const x of m.paper.parts) assert.ok(WAY_ONLY.includes(x.k), x.k); assert.doesNotMatch(JSON.stringify(m.paper), /"(?:href|pic|face)":/); } }
let s: Stack, b: Browser; before(async () => { s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); }, { timeout: 120_000 }); after(async () => { await b?.close(); await s?.stop(); });
const isIn = (p: Page) => p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'), UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) InFliteApp/4.0.0';

test('back in with a recovery key, by the three steps it’s always been, twice with the same one, and it’s said nowhere', { timeout: 110_000 }, async () => {
  const d = await device(b, s, { ...PHONE, userAgent: UA }), p = d.page; try {
    await join(d, await s.invite(), 'Ines'); const key = await p.evaluate(async () => { const r = await hands.session.newRecovery(); await r.save(); return r.code; }); await d.context.addInitScript(standIn);
    for (const time of ['once', 'and again']) {
      await p.evaluate(() => hands.session.signOut()); await p.goto('/signin'); const front = await now(p, 'Sign in to InFlite', '/signin', (x) => !!x.acts?.length), out = front.acts!.find((a) => a.label === 'I can’t get in'); assert.ok(out && front.hello, time); await app(p, (a) => { a.heard = []; });
      await press(p, out.id); if (out.href) await p.evaluate((to) => hands.router.go(to), out.href); const back = await now(p, 'Get back in'); assert.equal(way(back).back?.label, 'Back'); assert.deepEqual(back.parts.flatMap((x) => x.k === 'list' ? x.rows.map((r) => r.title) : []), ['A recovery key', 'Someone you trust', 'Another device', 'An email to the address I used']);
      await press(p, named(back, 'A recovery key')); const step = await now(p, 'Your recovery key'), f = field(step, 'Recovery key'); assert.ok(f.plain && f.value === '' && !f.typed); assert.equal(way(step).foot![0]!.label, 'Get back in'); assert.ok(way(step).foot![0]!.off);
      await press(p, f.id, 'ABCD-ABCD'); await press(p, named(await now(p, 'Your recovery key', '/signin', (x) => !way(x).foot![0]!.off), 'Get back in')); const wrong = await now(p, 'Your recovery key', '/signin', (x) => !!field(x, 'Recovery key').error); assert.deepEqual([field(wrong, 'Recovery key').value, field(wrong, 'Recovery key').typed, field(wrong, 'Recovery key').id], ['', true, f.id]);
      /* (asked slowly: a quick answer has nothing to say meanwhile, and that's right) */ await p.route('**/v2/**', async (r) => { if (r.request().method() === 'POST') await new Promise((ok) => setTimeout(ok, 700)); await r.continue().catch(() => {}); });
      await press(p, f.id, key); await press(p, named(wrong, 'Get back in')); await isIn(p); await p.unroute('**/v2/**'); await p.waitForTimeout(2500);
      const said = JSON.stringify(await heard(p)); for (const x of [key, key.slice(0, 9), 'ABCD-ABCD']) assert.ok(!said.includes(x), `${time}: the key's been said`); await only(p); assert.ok((await papers(p)).some((m) => m.paper?.waiting), 'it says it’s on its way');
    }
    assert.deepEqual(d.errors, []);
  } finally { await d.context.close(); }
});
test('another device, an address and a page that’s open to anybody: each is said, and going back goes back', { timeout: 110_000 }, async () => {
  const d = await device(b, s, { ...PHONE, userAgent: UA }), p = d.page; try {
    await d.context.addInitScript(standIn); await p.goto('/library'); await now(p, 'Sign in to InFlite', '/signin', (x) => x.parts.some((y) => y.k === 'acts' && y.acts.some((a) => a.id === 'phone')) && !x.waiting); await press(p, 'phone');
    const qr = await now(p, 'Use another device', '/signin', (x) => x.parts.some((y) => y.k === 'scan')), rows = qr.parts.find((y) => y.k === 'scan'); assert.ok(rows?.k === 'scan' && rows.rows.length >= 21 && rows.rows.every((r) => r.length === rows.rows.length) && rows.rows[0]!.startsWith('1111111')); await press(p, way(qr).back!.id); await now(p, 'Sign in to InFlite');
    await p.evaluate(() => hands.router.go('/recover')); await press(p, named(await now(p, 'Get back in'), 'An email to the address I used')); const email = await now(p, 'What address did you use?'), f = email.parts.find((x) => x.k === 'input')!; await press(p, f.id, 'nobody.here@example.com'); const typed = await now(p, 'What address did you use?', '/signin', (x) => x.parts.some((y) => y.k === 'input' && !!y.typed)); assert.ok(way(typed).foot!.some((a) => a.kind === 'go' && !a.off));
    assert.ok(!JSON.stringify(await heard(p)).includes('nobody.here')); await p.evaluate(() => hands.router.go('/contact')); const write = await now(p, 'Get in touch'); await press(p, field(write, 'Your message').id, 'The gate at Fell Hundred'); await p.waitForTimeout(500); assert.ok(!JSON.stringify(await heard(p)).includes('Fell Hundred')); assert.ok(way(write).back);
    for (const [path, title] of [['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/about', 'About InFlite'], ['/status', 'Status']] as const) { await p.evaluate((to) => hands.router.go(to), path); const x = await now(p, title); assert.equal(way(x).is, 'words', path); assert.ok(way(x).foot!.some((a) => a.label === 'Open InFlite')); }
    await p.evaluate(() => hands.router.go('/privacy')); const words = await now(p, 'Privacy'); assert.ok(words.parts.some((x) => x.k === 'told' && x.items.length === 3) && words.parts.filter((x) => x.k === 'head').length > 5); await p.evaluate(() => hands.router.go('/stayed/hive')); await now(p, 'Hive'); await p.goto('/undo'); named(await now(p, 'This link can’t be used'), 'Sign in'); await p.goto('/weather'); await now(p, 'Weather'); await only(p); assert.ok(!(await heard(p)).some((m) => m.path === '/~touch')); assert.deepEqual(d.errors, []);
  } finally { await d.context.close(); }
});
test('once they’re in, what’s asked before they go on is over their pages, and what’s open to anybody is one of theirs', { timeout: 110_000 }, async () => {
  const d = await device(b, s, { ...PHONE, userAgent: UA }), p = d.page; try {
    await join(d, await s.invite(), 'Ines'); await d.context.addInitScript(standIn); await p.goto('/privacy'); await isIn(p); const x = await now(p, 'Privacy', '/privacy'); assert.equal(way(x).is, 'words'); assert.ok(way(x).foot!.some((a) => a.label === 'Go to your day')); assert.ok(!(await papers(p)).some((m) => m.paper));
    await p.evaluate(() => hands.router.go('/contact')); const write = await now(p, 'Get in touch', '/contact'); assert.equal(field(write, 'Your name').value, 'Ines');
    await p.goto('/apps/allow'); const none = await now(p, 'Nothing’s asking'); await press(p, named(none, 'See how to connect one')); await p.waitForURL('**/settings/assistants'); for (let i = 0; (await papers(p)).at(-1)?.do !== 'native.none'; i++) { assert.ok(i < 60, 'it’s still over their page'); await p.waitForTimeout(100); }
    assert.deepEqual(d.errors, []);
  } finally { await d.context.close(); }
});
test('a phone that won’t take what’s pressed in the app has this page to press, and the app’s own again after', { timeout: 110_000 }, async () => {
  const d = await device(b, s, { ...PHONE, userAgent: UA }), p = d.page; try {
    await join(d, await s.invite(), 'Ines'); await d.context.addInitScript(standIn); await d.context.addInitScript(() => { const real = navigator.credentials.get.bind(navigator.credentials); Object.assign(globalThis, { refuses: true }); navigator.credentials.get = (o) => (globalThis as { refuses?: boolean }).refuses ? Promise.reject(new DOMException('', 'NotAllowedError')) : real(o); });
    await p.evaluate(() => hands.session.signOut()); await p.goto('/'); await now(p, 'Sign in to InFlite', '/signin', (x) => x.parts.some((y) => y.k === 'acts' && y.acts.some((a) => a.id === 'in')) && !x.waiting); await press(p, 'in');
    for (let i = 0; !(await heard(p)).some((m) => m.path === '/~touch'); i++) { const last = (await papers(p)).at(-1)?.paper; if (i > 80) throw new Error(JSON.stringify(last).slice(0, 600)); if (i % 10 === 9 && last && !last.waiting) { const one = last.parts[0]?.k === 'way' ? acts(last).find((a) => /passkey/.test(a.label)) : undefined; await press(p, one?.id ?? 'in'); } await p.waitForTimeout(100); }
    await p.evaluate(() => { (globalThis as { refuses?: boolean }).refuses = false; }); await app(p, (a) => { a.heard = []; }); const last = p.getByRole('button', { name: /passkey/ }).first(); await last.tap(); await isIn(p); assert.deepEqual(d.errors, []);
  } finally { await d.context.close(); }
});
test('a name that’s made to mislead is only ever words, what an app can’t see is a sentence of its own, and a second press in a hurry isn’t the next step’s', { timeout: 110_000 }, async () => {
  const d = await device(b, s, { ...PHONE, userAgent: UA }), p = d.page; try {
    await join(d, await s.invite(), 'Ines'); await d.context.addInitScript(standIn); const back = 'https://assistant.example/back', ask = async (client_name: string) => { const { client_id } = await (await fetch(`${s.url}/oauth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name, redirect_uris: [back], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }) })).json() as { client_id: string }; return `/apps/allow?${new URLSearchParams({ response_type: 'code', client_id, redirect_uri: back, state: 'st', code_challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', code_challenge_method: 'S256', resource: `${s.url}/mcp`, scope: 'day:read items:read' })}`; };
    await p.goto(await ask('Back')); const x = await now(p, 'Let Back in?'), words = x.parts.flatMap((y) => y.k === 'say' || y.k === 'note' ? [y.text] : []); assert.deepEqual([way(x).back, way(x).foot!.map((a) => a.label)], [undefined, ['Let it in', 'Don’t']]); assert.ok(words.some((w) => /can’t check who made this/.test(w)) && words.some((w) => /go back to assistant\.example/.test(w)));
    assert.ok(words.some((w) => /^It can’t see .*\.$/.test(w)) && words.includes('You can change any of this later.'), JSON.stringify(words)); await press(p, named(x, 'It can see')); const sees = await now(p, 'What it can see'); assert.equal(way(sees).back?.label, 'Close'); const tick = sees.parts.flatMap((y) => y.k === 'list' ? y.rows : [])[0]!.tick!; await press(p, tick.id); await now(p, 'What it can see', '/signin', (y) => y.parts.some((z) => z.k === 'list' && z.rows[0]!.tick?.on === false)); await press(p, named(sees, 'Done')); await now(p, 'Let Back in?', '/signin', (y) => !!way(y).foot![0]!.off);
    // (an address that’s where the app’s told to show this page isn’t how it’s told)
    await p.goto('/~touch'); await p.waitForTimeout(2500); assert.ok(!(await heard(p)).some((m) => m.do === 'native.none' && m.path === '/~touch'), 'a link put the web page there to be seen');
    await p.evaluate(() => hands.session.signOut()); await p.goto('/recover'); await press(p, named(await now(p, 'Get back in'), 'A recovery key')); const key = await now(p, 'Your recovery key'), to = way(key).back!.id;
    await p.evaluate((id) => { const was = document.querySelector('main h1')!.textContent, again = new MutationObserver(() => { const is = document.querySelector('main h1')?.textContent; if (!is || is === was) return; again.disconnect(); (globalThis as unknown as { app: App }).app.says({ t: 'press', at: '/signin', id }); }); again.observe(document.body, { subtree: true, childList: true, characterData: true }); (globalThis as unknown as { app: App }).app.says({ t: 'press', at: '/signin', id }); }, to);
    await now(p, 'Get back in'); await p.waitForTimeout(1200); await now(p, 'Get back in'); assert.equal(await p.locator('main h1').textContent(), 'Get back in'); assert.deepEqual(d.errors, []);
  } finally { await d.context.close(); }
});
