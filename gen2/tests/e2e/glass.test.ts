// “InFlite in glass”: how the web's own pages look inside the iPhone app (packages/ui/src/glass.css). It's on for an app that has the lake behind its pages, and
// says so; and a browser, an older app and one whose own pages are turned off have none of it.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { lookAt } from '../../tools/shots.mjs'; import { PHONE, device, join as join_ } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

interface App { heard: { do: string; path?: string; clear?: boolean }[]; says(d: object): void; hello: Record<string, unknown> }
/** A pretend app, of this generation of pages. */
const standIn = (native: number) => {
  const hello: Record<string, unknown> = { v: 1, app: { version: '4.0.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 };
  const app: App = { heard: [], hello, says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { app, webkit: { messageHandlers: { inflite: { postMessage: async (m: App['heard'][0] & { account?: string; id?: string; expires?: string }) => {
    app.heard.push(JSON.parse(JSON.stringify(m)) as App['heard'][0]); if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
const app = <T>(p: Page, f: (a: App) => T) => p.evaluate(`(${f.toString()})(globalThis.app)`) as Promise<T>;
const SKIN = /\/assets\/glass-[A-Z2-7]{8}\.css$/, OUT = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'glass-'));
let s: Stack, b: Browser, c: Scene, state: Awaited<ReturnType<ReturnType<Page['context']>['storageState']>>;
before(async () => { s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); state = await c.maya.device.context.storageState({ indexedDB: true }); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

/** Maya, on a phone with this app; or with no number, in its browser. What the app would have behind the page is a plain colour here, for what measures words to measure them against. */
async function phone(native?: number) {
  const x = await b.newContext({ ...PHONE, baseURL: s.url, storageState: state }), asked: string[] = []; if (native !== undefined) await x.addInitScript(standIn, native);
  await x.route(SKIN, async (r) => { asked.push(r.request().url()); const got = await r.fetch(); await r.fulfill({ response: got, body: `${await got.text()}\nhtml[data-in="glass"]{background:light-dark(#dce6f0,#1a1626) !important}` }); });
  const p = await x.newPage(), go = async (to: string) => { await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.getByRole('heading').filter({ visible: true }).first().waitFor(); };
  return { p, asked, go, skin: () => p.evaluate(() => document.documentElement.dataset.in ?? null), worn: () => p.waitForFunction(() => document.documentElement.dataset.in === 'glass'), shut: () => x.close() };
}
/** Everything there that's painted lime, or the tint of it that marks what's chosen, as the pages are in a browser (packages/ui/src/tokens.css). */
const limes = (p: Page) => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('body *')].flatMap((e) => [getComputedStyle(e), getComputedStyle(e, '::before'), getComputedStyle(e, '::after')].flatMap((y) => ['rgb(176, 229, 47)', 'rgb(238, 247, 214)', 'rgb(52, 67, 28)'].includes(y.backgroundColor) ? [`${e.className} ${y.backgroundColor}`] : [])));

test('a new app’s pages are in glass, and it’s told they’re see-through', { timeout: 60_000 }, async () => {
  const x = await phone(2); try {
    await x.go(`/item/${c.ids.dinner}`); await x.worn(); assert.equal(x.asked.length, 1); const at = `/item/${c.ids.dinner}`; await x.p.waitForFunction((at) => (globalThis as unknown as { app: App }).app.heard.some((m) => m.do === 'native.at' && m.path === at && m.clear === true), at);
    assert.deepEqual(await x.p.evaluate(() => [document.documentElement, document.body, document.getElementById('pane')!].map((e) => getComputedStyle(e).backgroundImage + (e === document.documentElement ? '' : getComputedStyle(e).backgroundColor))), ['none', 'nonergba(0, 0, 0, 0)', 'nonergba(0, 0, 0, 0)']);
    // (what goes on for ever rests while the app's page is over this one, and only then)
    assert.deepEqual(await x.p.evaluate(() => { const e = document.createElement('i'), root = document.documentElement, was = root.dataset.under; e.className = 'i-skel'; document.body.appendChild(e); const says = [true, false].map((on) => { if (on) root.dataset.under = ''; else delete root.dataset.under; return getComputedStyle(e).animationPlayState; }); e.remove(); if (was !== undefined) root.dataset.under = was; return says; }), ['paused', 'running']);
    // (its own pages turned off, all of it goes, and the app's told that too. It says so from then on, whatever it's asked)
    await app(x.p, (a) => { a.heard = []; a.hello.native = 'off'; a.says({ t: 'state', hello: { ...a.hello } }); }); await x.p.waitForFunction(() => !document.documentElement.dataset.in); assert.ok(!(await app(x.p, (a) => a.heard)).some((m) => m.clear));
    await x.go('/library'); await x.p.waitForTimeout(400); assert.equal(await x.skin(), 'glass', 'the page asks the app afresh, and it’s on there');
  } finally { await x.shut(); }
});
for (const [who, native] of [['a browser', undefined], ['an app from before', 1]] as const) test(`${who} has none of it`, { timeout: 60_000 }, async () => {
  const x = await phone(native); try { await x.go('/library'); await x.p.waitForLoadState('networkidle'); assert.equal(await x.skin(), null); assert.deepEqual(x.asked, []); assert.equal(await x.p.evaluate(() => document.querySelector('[data-of="warm"], [data-of="green"]')), null); if (native) assert.ok(!(await app(x.p, (a) => a.heard)).some((m) => 'clear' in m)); await x.go('/new/event'); await x.p.locator('dialog .i-btn[data-kind="go"]').waitFor(); assert.notDeepEqual(await limes(x.p), [], 'its main button’s lime, as ever'); } finally { await x.shut(); }
});
test('nothing in it is lime, too faint, too small to press or off the side', { timeout: 110_000 }, async () => {
  const x = await phone(2), wrong: string[] = []; try {
    for (const [name, to] of [['library', '/library'], ['trip', `/item/${c.ids.lisbon}`], ['likes', '/settings/likes'], ['money', '/money'], ['new', '/new/event']] as const) { await x.go(to); await x.worn(); for (let i = 0; i < 40 && (await limes(x.p)).length; i++) await x.p.waitForTimeout(100) /* (what's chosen fades from the one colour to the other) */; wrong.push(...(await limes(x.p)).map((w) => `${name}: lime: ${w}`), ...(await lookAt(x.p, 'phone', name, OUT)).wrong.map((w: string) => `${name}: ${w}`)); }
    assert.deepEqual(wrong, []);
  } finally { await x.shut(); }
});
test('somebody added is taken back from their own page, which says they’ve gone', { timeout: 60_000 }, async () => {
  const x = await phone(); try { await x.go(`/item/${c.ids.tomPerson}`); await x.p.getByRole('button', { name: /Undo/ }).first().click(); await x.p.getByRole('link', { name: 'Go to People' }).waitFor(); assert.equal(await x.p.getByText('This screen stopped working').count(), 0); } finally { await x.shut(); }
});
test('the way in is the app’s own page: what’s pressed there is done here, and it goes once they’re in', { timeout: 90_000 }, async () => {
  type Told = App['heard'][0] & { paper?: { at: string; waiting?: boolean; hello?: string[]; scene?: object; parts: { k: string; acts?: { id: string; label: string; off?: boolean }[] }[] } };
  const d = await device(b, s, { ...PHONE }), p = d.page; try {
    await join_(d, await s.invite(), 'Ines'); await d.context.addInitScript(standIn, 2); await p.evaluate(() => hands.session.signOut()); await p.goto('/library');
    const ins = async () => (await app(p, (a) => a.heard) as Told[]).filter((m) => (m.paper?.at ?? m.path) === '/signin' && m.do !== 'native.at'), last = async (what: (m: Told) => boolean) => { for (let i = 0; ; i++) { const m = (await ins()).at(-1); if (m && what(m)) return m; if (i > 100) throw new Error(JSON.stringify((await ins()).slice(-3))); await p.waitForTimeout(100); } };
    const acts = (m: Told) => m.paper?.parts.find((x) => x.k === 'acts')?.acts ?? [], first = await last((m) => acts(m).length > 0 && !m.paper!.waiting); assert.deepEqual(acts(first).map((a) => a.id), ['in', 'phone'] /* (nobody here comes from the older InFlite) */); assert.ok(first.paper!.hello!.length > 5 && first.paper!.scene);
    // (a step after it is this page's own, over the same lake, and going back there it's the app's again)
    await app(p, (a) => { a.says({ t: 'press', at: '/signin', id: 'phone' }); }); await last((m) => m.do === 'native.none'); await p.getByRole('heading', { name: 'Use another device' }).waitFor(); await p.waitForFunction(() => document.documentElement.dataset.in === 'glass'); assert.deepEqual((await lookAt(p, 'phone', 'way-in-step', OUT)).wrong, []); assert.deepEqual(await limes(p), []);
    await p.getByRole('button', { name: 'Back', exact: true }).click(); await last((m) => acts(m).length > 0 && !m.paper!.waiting);
    await app(p, (a) => { a.says({ t: 'press', at: '/signin', id: 'in' }); }); await last((m) => m.do === 'native.none'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); assert.equal(new URL(p.url()).pathname, '/library');
  } finally { await d.context.close(); }
});
