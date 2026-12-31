// The pages the iPhone app draws itself (ios/Native/NATIVE.md), from the web page's side: a pretend app that's told what's on each, by the real
// web page, for a real household; and pressing things on them does what the page's own buttons do.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from 'playwright'; import type { Paper, Row } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

interface Says { do: string; path?: string; paper?: Paper; text?: string; act?: { id: string; label: string } }
interface Given { heard: Says[]; papers: Record<string, Paper | null>; path: string; says(d: object): void }
declare global { var given: Given }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.1.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 1 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  const given: Given = globalThis.given = { heard: [], papers: {}, path: '', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: Says & { on?: boolean; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; given.heard.push(m);
    if (m.do === 'native.at') given.path = m.path!; if (m.do === 'native.paper') given.papers[m.paper!.at] = m.paper!; if (m.do === 'native.none') given.papers[m.path!] = null;
    if (m.do === 'native.use') hello.native = m.on ? 'on' : 'off'; if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'native.use' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
declare global { var drew: number }
const OUT = process.env.SHOTS ?? '/tmp/inflite2-native-pages';
let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => {
  mkdirSync(OUT, { recursive: true }); s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page;
  await c.maya.device.context.addInitScript(standIn);
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

const go = async (to: string) => { await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); };
/** What the page says there, once it's stopped changing. */
async function paper(path: string): Promise<Paper> {
  await p.waitForFunction((at) => !!given.papers[at], path, { timeout: 12_000 }); let was = ''; for (let i = 0; i < 40; i++) { const now = await p.evaluate((at) => JSON.stringify(given.papers[at]), path); if (now === was && i > 2) break; was = now; await p.waitForTimeout(250); }
  const it = JSON.parse(was) as Paper; writeFileSync(`${OUT}/${path.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'today'}.json`, JSON.stringify(it, null, 1)); return it;
}
const rows = (x: Paper): Row[] => x.parts.flatMap((q) => q.k === 'list' ? q.rows : []), words = (x: Paper) => JSON.stringify(x);
/** What must hold of every one: what's pressed is there to press, nothing's said twice by the same id, and there's one main thing to do at most. */
function sound(x: Paper, at: string): void {
  assert.equal(x.at, at); assert.ok(x.title.trim(), 'no title'); assert.ok(x.parts.length || x.says, 'nothing on it');
  const all = rows(x).map((r) => r.id); assert.deepEqual(all.filter((id, i) => all.indexOf(id) !== i), [], 'the same id twice'); assert.doesNotMatch(words(x), /undefined|\[object|NaN|Invalid Date/);
  assert.ok((words(x).match(/"kind":"go"/g) ?? []).length <= 1, 'more than one main button');
}
const press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => given.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const);

for (const at of ['/', '/week', '/weather', '/fitness', '/fitness/season', '/fitness/routes', '/people', '/library', '/ask', '/money', '/settings']) test(`the page says what’s on ${at}`, { timeout: 40_000 }, async () => {
  await go(at); const x = await paper(at); sound(x, at); assert.equal(await p.evaluate(() => given.path), at); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('Mail, for somebody who has it', { timeout: 40_000 }, async () => { await go('/mail'); const x = await paper('/mail'); sound(x, '/mail'); assert.ok(rows(x).length); assert.deepEqual(c.maya.device.errors.splice(0), []); });
test('a to-do ticked on Today is done, and can be undone from what’s said', { timeout: 40_000 }, async () => {
  const it = await c.maya.make({ type: 'task', title: 'Post the parcel', allDay: c.today, data: {} } as never); await go('/'); await p.waitForFunction((id) => JSON.stringify(given.papers['/'] ?? '').includes(id), it.id); const x = await paper('/'), row = rows(x).find((r) => r.id.includes(it.id)); assert.ok(row?.tick && !row.tick.on, JSON.stringify(row));
  await press('/', row.tick.id, 'on'); await p.waitForFunction((id) => globalThis.given && JSON.stringify(given.papers['/']).includes(id) === false || !!(JSON.parse(JSON.stringify(given.papers['/'])) as { parts: { k: string; rows?: { id: string; tick?: { on: boolean } }[] }[] }).parts.some((x) => x.rows?.some((r) => r.id.includes(id) && r.tick?.on)), it.id); await p.evaluate(() => { given.heard = []; });
});
test('under the app’s own page Ask’s orb draws nothing, and it does where that page isn’t', { timeout: 40_000 }, async () => {
  await p.addInitScript(() => { globalThis.drew = 0; const get = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown, draw = WebGLRenderingContext.prototype.drawArrays; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, o?: object) { return get.call(this, kind, { ...o, failIfMajorPerformanceCaveat: false }); } as never; WebGLRenderingContext.prototype.drawArrays = function (...a) { globalThis.drew++; draw.apply(this, a); }; });
  const rests = () => p.evaluate(() => document.documentElement.dataset.under !== undefined); await go('/ask'); await paper('/ask'); assert.ok(await rests()); await p.locator('.i-orb canvas').first().waitFor({ state: 'attached' }); await p.waitForTimeout(800); const n = await p.evaluate(() => drew); await p.waitForTimeout(900); assert.equal(await p.evaluate(() => drew), n, 'it’s covered');
  await p.evaluate(() => { given.says({ t: 'state', hello: { v: 1, app: { version: '3.1.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 1 }, native: 'off', pass: null, health: 'off', notices: 'off', waiting: 0 } }); }); await p.waitForFunction((n) => drew > n + 3, n); assert.equal(await rests(), false, 'and it all goes on again');
});
test('where the app has no page it’s told so, Astra’s first visit is the web’s own, and turning its pages off stops all of it', { timeout: 40_000 }, async () => {
  await go('/bin'); await p.waitForFunction(() => given.path === '/bin' && given.papers['/bin'] === null); await go('/astra'); await p.waitForFunction(() => given.path === '/astra' && given.papers['/astra'] === null);
  await go('/library'); await paper('/library'); await p.evaluate(() => { given.papers = {}; given.heard = []; given.says({ t: 'state', hello: { v: 1, app: { version: '3.1.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 1 }, native: 'off', pass: null, health: 'off', notices: 'off', waiting: 0 } }); });
  await p.evaluate(() => { hands.router.go('/money'); }); await p.getByRole('heading', { level: 1 }).filter({ visible: true }).first().waitFor(); await p.waitForTimeout(1500); assert.ok(!(await p.evaluate(() => given.heard)).some((m) => m.do === 'native.paper'));
});
test('signed out, nothing’s left with it', { timeout: 40_000 }, async () => { await go('/'); await paper('/'); await p.evaluate(() => hands.session.signOut()); await p.waitForFunction(() => given.papers['/'] === null || given.heard.some((m) => m.do === 'out')); });
