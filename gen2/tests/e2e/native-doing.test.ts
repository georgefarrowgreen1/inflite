// Everything of a session and a plan as the app's own rebuilt pages (can.native 14), against the real servers: a plan's made one question at a time, a session, the month, what you can hold, what if and a workout are told as pages and never as “none”, and each of Fitness's sheets says its shape from the first it's told of.
// (what each says is app/test/native-deep-*.test.ts, and what a finger does on them is ios/Touches)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Act, Paper, Part } from '../../app/src/native/paper.ts';
import { mondayOf } from '../../app/src/parts/days.ts'; import { addDays } from '../../app/src/parts/words.ts'; import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

interface Doing { papers: Record<string, Paper>; none: string[]; shapes: string[]; says(d: object): void }
declare global { var doing: Doing }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.90.0', build: '40.1' }, ios: '27.0', can: { health: false, model: 'cannot', native: 14 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  const d: Doing = globalThis.doing = { papers: {}, none: [], shapes: [], says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path?: string; paper?: Paper; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.paper') { d.papers[m.paper!.at] = m.paper!; if (m.paper!.at.startsWith('/~over')) d.shapes.push(m.paper!.shape ?? 'none'); } if (m.do === 'native.none') d.none.push(m.path!); if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : m.do === 'ride.sensors' ? { bluetooth: 'on', looking: false, sensors: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => { s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page; await c.maya.device.context.addInitScript(standIn); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

const go = async (to: string) => { await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); };
/** What the page says there, once it's stopped changing and isn't waiting. */
async function paper(at: string, has = ''): Promise<Paper> {
  await p.waitForFunction(([at, has]) => { const x = doing.papers[at!]; return !!x && !x.waiting && JSON.stringify(x).includes(has!); }, [at, has], { timeout: 20_000 }); let was = ''; for (let i = 0; i < 30; i++) { const now = await p.evaluate((at) => JSON.stringify(doing.papers[at]), at); if (now === was && i > 1) break; was = now; await p.waitForTimeout(200); }
  assert.ok(!(await p.evaluate(() => doing.none)).includes(at), `${at}: it was told there’s none`); return JSON.parse(was) as Paper;
}
const press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => doing.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const), kinds = (x: Paper) => x.parts.map((q) => q.k as string), well = () => assert.deepEqual(c.maya.device.errors.splice(0), []);
type Ask = Extract<Part, { k: 'ask1' }>; const asked = (x: Paper) => { assert.deepEqual(kinds(x), ['ask1']); return x.parts[0] as Ask; }, every = (x: unknown): Act[] => !x || typeof x !== 'object' ? [] : [...('id' in x && 'label' in x ? [x as Act] : []), ...Object.values(x).flatMap(every)];
/** Presses something that opens a sheet, and gives back what shape it said, every time it was told. */
async function shapes(at: string, id: string): Promise<string[]> { await p.evaluate(() => { doing.shapes.length = 0; }); await press(at, id); await p.locator('dialog[open]').first().waitFor().catch(() => assert.fail(`${id} opened no sheet`)); await p.waitForFunction(() => doing.shapes.length > 0); await p.waitForTimeout(900); const all = await p.evaluate(() => doing.shapes); await p.keyboard.press('Escape'); await p.locator('dialog[open]').waitFor({ state: 'detached' }); return [...new Set(all)]; }

/** With a plan, whichever of these is run alone. */
async function planned() { const { version, settings } = await c.maya.ok('fitness.get', '/v2/fitness'); if (settings.plan.is === 'none') await c.maya.ok('fitness.set', '/v2/fitness', { method: 'PATCH', body: { version, settings: { days: [0, 75, 60, 60, 0, 180, 90], level: 'regular', plan: { is: 'rhythm', since: c.today } } } }); }

test('a plan’s made one question at a time, and then it’s theirs', { timeout: 120_000 }, async () => {
  const at = '/fitness/plan/new'; await go(at); const seen: string[] = []; let x = await paper(at);
  for (let i = 0; i < 14; i++) {
    if (x.parts[0]?.k !== 'ask1') break; const q = asked(x), acts = every(x); if (seen.includes(q.title)) assert.fail(`asked twice: ${q.title}`); seen.push(q.title);
    const a = q.answer as { is: string; id?: string; items?: { id: string }[] } | undefined; if (acts.find((n) => n.id === 'next')?.off && a?.items) await press(at, q.id, a.items.at(-1)!.id); await p.waitForFunction((at) => JSON.stringify(doing.papers[at]).includes('"next"'), at);
    await p.waitForTimeout(300); await press(at, 'next'); await p.waitForFunction(([at, was]) => (doing.papers[at!]!.parts[0] as { title?: string } | undefined)?.title !== was, [at, q.title], { timeout: 15_000 }); x = await paper(at);
  }
  assert.ok(seen.length >= 5, seen.join(' | ')); await p.waitForFunction((at) => { const t = JSON.stringify(doing.papers[at]); return t.includes('"save"') && !/"id":"save"[^}]*"off":true/.test(t); }, at, { timeout: 20_000 }); await press(at, 'save'); await p.waitForURL(/\/fitness\/plan$/); assert.notEqual((await c.maya.ok('fitness.get', '/v2/fitness')).settings.plan.is, 'none'); well();
});
test('a session, and every sheet it opens', { timeout: 120_000 }, async () => {
  await planned(); // (next week's: there's always some of that to come, whatever day it is)
  const { days } = await c.maya.ok('fitness.week', `/v2/fitness/week?from=${addDays(mondayOf(c.today), 7)}`), one = days.flatMap((d) => d.sessions).find((x) => x.state === 'planned')!; assert.ok(one, 'nothing’s planned next week'); const at = `/fitness/session/${one.id}`; await go(at); const x = await paper(at); assert.ok(kinds(x).some((k) => k.startsWith('deep')), kinds(x).join(' '));
  for (const [label, shape] of [['Move', 'w'], ['Another workout', 'i'], ['I did this without recording it', 'f']] as const) { const a = every(x).find((y) => y.label === label); if (a) assert.deepEqual(await shapes(at, a.id), [shape], label); } assert.ok(every(x).some((y) => y.label === 'Move')); well();
});
test('the month, and what’s said of time off from it', { timeout: 120_000 }, async () => {
  await planned(); const at = '/fitness/plan'; await go(at); assert.ok(every(await paper(at, 'See the month')).some((y) => y.href === `${at}?as=month`)); await go(`${at}?as=month`); const x = await paper(at, '"deepMonth"'); for (const [id, shape] of [['hurt', 'f'], ['ill', 'f'], ['away', 'f'], ['end', 'q']] as const) assert.deepEqual(await shapes(at, id), [shape], id); assert.ok(every(x).some((a) => a.id === 'before')); well();
});
for (const at of ['/fitness/progress/engine', '/fitness/season/what-if', '/fitness/workouts/new']) test(`${at} is the app’s own`, { timeout: 60_000 }, async () => { await go(at); const x = await paper(at); assert.ok(x.title); assert.ok(kinds(x).some((k) => k.startsWith('deep')), kinds(x).join(' ')); well(); });
test('while it’s in the older InFlite still, each of its pages is the one that says so', { timeout: 90_000 }, async () => {
  // (the answers it has are real but for where it lives, as a person who hasn't moved is told)
  const q = await c.maya.device.context.newPage(); try {
    await q.route(/\/v2\/fitness(?:\?.*)?$/, async (r) => { if (r.request().method() !== 'GET') return r.continue(); const a = await r.fetch(); await r.fulfill({ response: a, json: { ...await a.json() as object, home: 'older' } }); });
    await q.goto('/fitness/workouts'); await q.waitForFunction(() => doing.papers['/fitness/workouts']?.parts.some((x) => x.id === 'is'), null, { timeout: 20_000 }); const x = await q.evaluate(() => doing.papers['/fitness/workouts']!); assert.match(JSON.stringify(x), /still in the older InFlite/); assert.ok(!(await q.evaluate(() => doing.none)).includes('/fitness/workouts'), 'it was told there’s none');
  } finally { await q.close(); }
});
