// Settings' pages in an iPhone app that has the rebuilt pages (can.native 14): each is told as one of its own, every one of them, and what's pressed on it opens the sheet it should. An app from before is told the page it always was.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts'; import { SINCE14 } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

declare global { var setTold: (Paper | string)[] }
const OVER = '/~over', standIn = (native: number) => {
  const hello = { v: 1, app: { version: '3.90.0', build: '40.1' }, ios: '27.0', can: { health: false, model: 'cannot', native }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>; globalThis.setTold = [];
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path?: string; paper?: Paper; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.paper') setTold.push(m.paper!); if (m.do === 'native.none') setTold.push(m.path!); if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => { s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = await opens(14); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

async function opens(native: number): Promise<Page> { const page = await c.maya.device.context.newPage(); await page.addInitScript(standIn, native); await page.goto('/'); await page.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await page.waitForFunction(() => setTold.some((x) => typeof x !== 'string' && x.at === '/')); return page; }
const says = (page: Page, detail: object) => page.evaluate((d) => { dispatchEvent(new CustomEvent('inflite:native', { detail: d })); }, detail);
/** What it's last told of `url`, once it's there. A page is told once for as long as it's the same (native/cover.ts), so one it's had already, and hasn't been told has gone, is as it was. */
async function told(page: Page, url: string): Promise<Paper> {
  const at = url.split('?')[0]!; await page.evaluate(() => { const had = (globalThis as unknown as { setHad?: Record<string, Paper> }).setHad ??= {}; for (const x of setTold) if (typeof x === 'string') delete had[x]; else if (!x.waiting && x.parts.length) had[x.at] = x; setTold.length = 0; });
  await says(page, { t: 'go', url }); await page.waitForFunction((to) => setTold.some((x) => x === to || typeof x !== 'string' && x.at === to && !x.waiting && x.parts.length > 0) || location.pathname === to && !!(globalThis as unknown as { setHad: Record<string, Paper> }).setHad[to], at, { timeout: 20_000 }); await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(() => setTold.filter((x) => typeof x === 'string')), [], `${url}: it was told there’s none`); return page.evaluate((to) => setTold.filter((x): x is Paper => typeof x !== 'string' && x.at === to).at(-1) ?? (globalThis as unknown as { setHad: Record<string, Paper> }).setHad[to]!, at);
}
const sheet = async (at: string, id: string): Promise<Paper> => { await p.evaluate(() => { setTold.length = 0; }); await says(p, { t: 'press', at, id }); await p.waitForFunction((to) => setTold.some((x) => typeof x !== 'string' && x.at === to && x.parts.length > 0), OVER, { timeout: 15_000 }); await p.waitForTimeout(400); return p.evaluate((to) => setTold.filter((x): x is Paper => typeof x !== 'string' && x.at === to).at(-1)!, OVER); };
/** What any of its own may hold: never a part that's read off a page. */
const KINDS = ['set', 'list', 'say', 'note', 'none', 'acts', 'input', 'going'];

for (const at of SINCE14.filter((x) => x.startsWith('/settings/') && !x.includes(':'))) test(`${at} is the app’s own`, { timeout: 40_000 }, async () => {
  const x = await told(p, at); assert.equal(x.look, 'plain'); assert.ok(x.up?.href, 'there’s a way back'); assert.ok(x.parts.every((q) => KINDS.includes(q.k)), x.parts.map((q) => q.k).join(' ')); assert.doesNotMatch(JSON.stringify(x), /"tile":|undefined|\[object|\bNaN\b/); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('one that isn’t there says so, and so does one of somebody else’s', { timeout: 60_000 }, async () => { for (const at of ['/settings/nothing', '/settings/access/app_none', '/settings/connections/none']) { const x = await told(p, at); assert.equal(x.look, 'plain'); assert.match(JSON.stringify(x), /isn’t (here|one|there)|aren’t here|has gone|been ended/, at); } });
test('what’s asked first is still asked, and a token is made on a sheet and never on the page', { timeout: 90_000 }, async () => {
  await told(p, '/settings/access'); const not = await sheet('/settings/access', 'notme'); assert.ok(not.title); await says(p, { t: 'press', at: OVER, id: 'shut' });
  await told(p, '/settings/tools'); const make = await sheet('/settings/tools', 'token'); assert.ok(JSON.stringify(make).includes('"k":"input"')); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('a switch is kept, and one of a few is', { timeout: 90_000 }, async () => {
  const turnOf = (x: Paper, id: string) => x.parts.flatMap((q) => q.k === 'set' ? q.rows : []).find((r) => r.turn?.id === id)?.turn, was = turnOf(await told(p, '/settings/fitness'), 'ask')!; assert.ok(was);
  const now = (at: string, text: string) => p.waitForFunction(([to, its]) => { const x = setTold.filter((q): q is Paper => typeof q !== 'string' && q.at === to).at(-1) ?? (globalThis as unknown as { setHad: Record<string, Paper> }).setHad[to!]; return !!x && JSON.stringify(x).includes(its!); }, [at, text] as const, { timeout: 15_000 });
  await says(p, { t: 'press', at: '/settings/fitness', id: 'ask', value: was.on ? 'off' : 'on' }); await now('/settings/fitness', `"id":"ask","on":${!was.on}`); /* (and it's still so when it's come back to) */ const rules = await told(p, '/settings/rules'); await told(p, '/settings/fitness'); await now('/settings/fitness', `"id":"ask","on":${!was.on}`);
  await says(p, { t: 'go', url: '/settings/rules' }); await p.waitForTimeout(600); const rule = rules.parts.flatMap((q) => q.k === 'set' ? q.rows : []).find((r) => r.pick)!.pick!, to = rule.items.find((i) => i.id !== rule.on)!.id; await says(p, { t: 'press', at: '/settings/rules', id: rule.id, value: to }); await now('/settings/rules', `"id":"${rule.id}","on":"${to}"`); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('an app from before is told the page it always was', { timeout: 60_000 }, async () => { const page = await opens(13); for (const at of ['/settings/spaces', '/settings/access']) { const x = await told(page, at); assert.ok(!x.parts.some((q) => q.k === 'set'), x.parts.map((q) => q.k).join(' ')); } await page.close(); });
