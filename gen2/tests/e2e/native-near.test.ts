// A day's weather, the map's other layers, and what Ask puts forward and keeps, in an iPhone app that has pages of its own for them (can.native 14): each is told a paper, and never that there's none. And adding something has its day.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts'; import { addDays, dayAt } from '../../app/src/parts/words.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

declare global { var nearTold: (Paper | string)[] }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.90.0', build: '40.1' }, ios: '27.0', can: { health: false, model: 'cannot', native: 14 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>; globalThis.nearTold = [];
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path?: string; paper?: Paper; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.paper') nearTold.push(m.paper!); if (m.do === 'native.none') nearTold.push(m.path!); if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => { s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } });
  p = await c.maya.device.context.newPage(); await p.addInitScript(standIn); await p.goto('/'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.waitForFunction(() => nearTold.some((x) => typeof x !== 'string' && x.at === '/')); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

const goes = (url: string) => p.evaluate((url) => { nearTold.length = 0; dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'go', url } })); }, url), press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => { dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'press', at, id, ...(value === undefined ? {} : { value }) } })); }, [at, id, value] as const);
/** What it's last told of that address, once there's a part of this kind on it. */
async function told(at: string, k: string): Promise<Paper> {
  const has = ([at, k]: readonly [string, string]) => nearTold.some((x) => typeof x !== 'string' && x.at === at && !x.waiting && x.parts.some((q) => q.k === k)); try { await p.waitForFunction(has, [at, k] as const, { timeout: 20_000 }); } catch { assert.fail(`${at} never had a ${k}: ${JSON.stringify(await p.evaluate(() => nearTold.slice(-2))).slice(0, 900)}`); }
  return p.evaluate(([at, k]) => nearTold.filter((x): x is Paper => typeof x !== 'string' && x.at === at && x.parts.some((q) => q.k === k)).at(-1)!, [at, k] as const);
}
const none = async (at: string) => assert.ok(!(await p.evaluate(() => nearTold)).includes(at), `it was told there’s no page at ${at}`), day = (n: number) => addDays(dayAt('Europe/London', Date.now()), n);
test('a day of weather has its hours, and the day before and after', { timeout: 60_000 }, async () => {
  const at = `/weather/day/${day(1)}`; await goes(at); const one = await told(at, 'nearDay'), part = one.parts.find((x) => x.k === 'nearDay')!; assert.ok(part.k === 'nearDay' && part.turn.before && part.turn.after); await none(at);
});
test('what Ask keeps is pages of the app’s own, and so is what isn’t there', { timeout: 90_000 }, async () => {
  for (const at of ['/ask/earlier', '/ask/memory', '/ask/device', '/ask/plan/pln_nothing']) { await goes(at); await p.waitForFunction((at) => nearTold.some((x) => typeof x !== 'string' && x.at === at && !x.waiting && x.parts.length > 0), at, { timeout: 20_000 }); await none(at); }
});
test('what Ask puts forward waits for a yes in the conversation, and what it did is there after', { timeout: 90_000 }, async () => {
  await goes('/ask'); await told('/ask', 'field'); await press('/ask', 'ask', 'Remind me to ring Hollin Plumbing tomorrow at 10:00'); const waits = await told('/ask', 'nearYes'); await none('/ask');
  const yes = waits.parts.flatMap((x) => x.k === 'acts' ? x.acts : []).find((a) => a.id === 'yes:go')!; assert.ok(!yes.off, JSON.stringify(yes)); await p.evaluate(() => { nearTold.length = 0; }); await press('/ask', 'yes:go');
  await p.waitForFunction(() => nearTold.some((x) => typeof x !== 'string' && x.at === '/ask' && x.parts.some((q) => q.id === 'did')), undefined, { timeout: 20_000 }); await none('/ask');
});
test('something being added is drawn in its day, and moving it there moves its times', { timeout: 60_000 }, async () => {
  await goes('/new/event'); await told('/~over', 'input'); const field = async (k: string) => (await p.evaluate(() => nearTold.filter((x): x is Paper => typeof x !== 'string' && x.at === '/~over').at(-1)!)).parts.find((x) => x.k === 'input' && x.label === k);
  await press('/~over', 'type:Starts', '13:00'); await press('/~over', 'type:Ends', '14:00'); const sheet = await told('/~over', 'nearAdd'), part = sheet.parts.find((x) => x.k === 'nearAdd')!; assert.ok(part.k === 'nearAdd'); await press('/~over', part.press.from, '15:15');
  await p.waitForFunction(() => nearTold.some((x) => typeof x !== 'string' && x.at === '/~over' && x.parts.some((q) => q.k === 'nearAdd' && q.from === 15.25)), undefined, { timeout: 15_000 }); const now = await field('Starts'); assert.ok(now?.k === 'input' && now.value === '15:15', JSON.stringify(now));
});
