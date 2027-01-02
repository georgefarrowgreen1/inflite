// Training in an iPhone app that has the rebuilt pages (can.native 14): it's told a picture, with every week in it, and every sheet says its shape. One that hasn't is told the page it always was.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

declare global { var deepTold: (Paper | string)[] }
const AT = '/fitness/progress/training';
const standIn = (native: number) => {
  const hello = { v: 1, app: { version: '3.90.0', build: '40.1' }, ios: '27.0', can: { health: false, model: 'cannot', native }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>; globalThis.deepTold = [];
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path?: string; paper?: Paper; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.paper') deepTold.push(m.paper!); if (m.do === 'native.none') deepTold.push(m.path!); if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene;
before(async () => { s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

/** What an app at `native` is last told of Training. */
async function told(native: number): Promise<{ paper: Paper; page: Page }> {
  const page = await c.maya.device.context.newPage(); await page.addInitScript(standIn, native); await page.goto('/'); await page.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await page.waitForFunction(() => deepTold.some((x) => typeof x !== 'string' && x.at === '/'));
  await page.evaluate((url) => { deepTold.length = 0; dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'go', url } })); }, AT);
  await page.waitForFunction((at) => deepTold.some((x) => typeof x !== 'string' && x.at === at && !x.waiting && x.parts.length > 0), AT, { timeout: 30_000 }); await page.waitForTimeout(600);
  assert.deepEqual(await page.evaluate(() => deepTold.filter((x) => typeof x === 'string')), [], 'it was told there’s none'); return { paper: await page.evaluate((at) => deepTold.filter((x): x is Paper => typeof x !== 'string' && x.at === at).at(-1)!, AT), page };
}
test('an app with the rebuilt pages is told Training as one of them', { timeout: 90_000 }, async () => {
  const { paper, page } = await told(14); assert.equal(paper.title, 'Training'); const kinds = paper.parts.map((p) => p.k as string);
  assert.ok(kinds.every((k) => k.startsWith('deep') || ['say', 'note', 'acts', 'list'].includes(k)), kinds.join(' ')); assert.ok(kinds.some((k) => k.startsWith('deep')), kinds.join(' ')); await page.close();
});
test('and one without them is told the page it always was', { timeout: 90_000 }, async () => { const { paper, page } = await told(13); assert.ok(!paper.parts.some((p) => (p.k as string).startsWith('deep')), paper.parts.map((p) => p.k).join(' ')); await page.close(); });
