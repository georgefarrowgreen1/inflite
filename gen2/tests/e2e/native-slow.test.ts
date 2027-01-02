// A slow connection, from the web page's side of the iPhone app: wherever somebody goes, the app's told that it's on its way, and is never told that there's no page for it, which would show them the web's own.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page, Route } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

interface Told { at: string; is: 'none' | 'waits' | 'said'; ms: number; words: string }
declare global { var slowTold: Told[]; var slowFrom: number }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.85.0', build: '34.1' }, ios: '27.0', can: { health: false, model: 'cannot', native: 13 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>; globalThis.slowTold = []; globalThis.slowFrom = 0;
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path?: string; paper?: Paper; on?: boolean; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; const say = (at: string, is: Told['is'], words = '') => { slowTold.push({ at, is, ms: Math.round(performance.now() - slowFrom), words }); };
    if (m.do === 'native.paper') say(m.paper!.at, m.paper!.waiting && !m.paper!.parts.some((x) => x.k !== 'say') ? 'waits' : 'said', JSON.stringify(m.paper)); if (m.do === 'native.none') say(m.path!, 'none'); if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => { s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page; await c.maya.device.context.addInitScript(standIn); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

/** Goes there from Today with nothing asked for answered until `free`, and what the app's told meanwhile. */
async function slowly(to: string, ms: number): Promise<{ held: Told[]; free: () => Promise<void> }> {
  await p.goto('/'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.waitForFunction(() => slowTold.some((x) => x.at === '/' && x.is === 'said')); let go = () => {}; const until = new Promise<void>((r) => { go = r; }), hold = async (r: Route) => { await until; await r.continue().catch(() => {}); };
  await p.route(/\/v2\/(?!health)|\/assets\/|\.js(\?|$)/, hold); await p.evaluate((url) => { slowTold.length = 0; slowFrom = performance.now(); dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'go', url } })); }, to); await p.waitForTimeout(ms);
  return { held: await p.evaluate((at) => slowTold.filter((x) => x.at === at), to), free: async () => { go(); await p.unroute(/\/v2\/(?!health)|\/assets\/|\.js(\?|$)/, hold); } };
}
for (const at of ['/fitness/routes', '/fitness/plan', '/fitness/progress/training', '/fitness/heart']) test(`${at} on a slow connection is on its way, and never the web’s own`, { timeout: 60_000 }, async () => {
  const x = await slowly(at, 8000); assert.ok(x.held.length, 'the app was told nothing'); assert.deepEqual(x.held.filter((y) => y.is === 'none'), [], 'it was told there’s none'); assert.ok(x.held[0]!.ms < 4000, `it was told first after ${x.held[0]!.ms} ms, and shows the web’s own after six seconds`);
  await x.free(); await p.waitForFunction((at) => slowTold.filter((x) => x.at === at).at(-1)?.is === 'said', at, { timeout: 20_000 }); assert.deepEqual(await p.evaluate((at) => slowTold.filter((x) => x.at === at && x.is === 'none'), at), []);
});
