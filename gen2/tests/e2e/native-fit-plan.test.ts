// Their plan, the workouts and one of those, as the iPhone app’s own pages: a pretend app that’s told what’s on each by the real web page, and presses on them.
// (what each says is app/test/native-fit-plan.test.ts and native-workouts.test.ts)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from 'playwright'; import type { Act, Paper, Part, Row } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

interface Says { do: string; path?: string; paper?: Paper; text?: string; act?: { id: string; label: string } }
interface Given { heard: Says[]; papers: Record<string, Paper | null>; path: string; says(d: object): void }
declare global { var given: Given }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.1.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 7 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  const given: Given = globalThis.given = { heard: [], papers: {}, path: '', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: Says & { on?: boolean; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; given.heard.push(m);
    if (m.do === 'native.at') given.path = m.path!; if (m.do === 'native.paper') given.papers[m.paper!.at] = m.paper!; if (m.do === 'native.none') given.papers[m.path!] = null;
    if (m.do === 'native.use') hello.native = m.on ? 'on' : 'off'; if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'native.use' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : m.do === 'ride.sensors' ? { bluetooth: 'on', looking: false, sensors: [] } : null;
  } } } } });
};
const OUT = process.env.SHOTS ?? '/tmp/inflite2-native-fit-plan';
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

const kind = <K extends Part['k']>(x: Paper, k: K): Extract<Part, { k: K }> => { const it = x.parts.find((q) => q.k === k); assert.ok(it, `${x.at}: no ${k} in ${x.parts.map((q) => q.k).join()}`); return it as Extract<Part, { k: K }>; }, actsOf = (x: Paper): Act[] => { const it = x.parts.find((q) => q.id === 'go'); assert.ok(it?.k === 'acts'); return it.acts; };
const until = async (path: string, has: string, not = false) => { await p.waitForFunction(([path, has, not]) => { const x = given.papers[path as string]; return !!x && JSON.stringify(x).includes(has as string) !== not; }, [path, has, not] as const, { timeout: 15_000 }); return paper(path); };
/** (what the web's own page says, read off it: the maker has nothing to say of this) */
const isRead = (x: Paper) => !x.parts.some((q) => q.k === 'skyline');
const PLAN = '/fitness/plan', SHELF = '/fitness/workouts';

test('with no plan it’s the web’s own page, and with one it’s their week and the weeks after', { timeout: 90_000 }, async () => {
  const f = await c.maya.ok('fitness.get', '/v2/fitness'); if (f.settings.plan.is === 'none') { await go(PLAN); assert.ok(isRead(await paper(PLAN))); await c.maya.ok('fitness.set', '/v2/fitness', { method: 'PATCH', body: { version: f.version, settings: { days: [60, 0, 60, 0, 60, 120, 0], plan: { is: 'rhythm', since: c.today } } } } as never); }
  await go(PLAN); const x = await paper(PLAN), sky = kind(x, 'skyline'); sound(x, PLAN); assert.equal(sky.days.length, 7); assert.equal(sky.on, c.today); assert.ok(sky.days.some((d) => d.cards.length), JSON.stringify(sky.days)); assert.ok(kind(x, 'weeks').items.length >= 2); assert.deepEqual(c.maya.device.errors.splice(0), []);
  // (the week after, at the same path, and back to this one)
  await press(PLAN, 'after'); const next = await until(PLAN, sky.from, true).catch(() => paper(PLAN)), then = kind(next, 'skyline'); assert.ok(then.from > sky.from, `${sky.from} ${then.from}`); assert.equal(await p.evaluate(() => given.path), PLAN); await press(PLAN, 'here'); const home = await until(PLAN, `"on":"${c.today}"`); assert.equal(kind(home, 'skyline').from, sky.from);
  await go(`${PLAN}?as=month`); assert.ok(isRead(await paper(PLAN)));
});
test('one that’s carried is on the other day, and the way to move it by the menu is there too', { timeout: 60_000 }, async () => {
  await go(PLAN); await press(PLAN, 'after'); let x = await until(PLAN, '"carry":true'); await p.waitForTimeout(600); x = await paper(PLAN); const days = kind(x, 'skyline').days, from = days.find((d) => d.cards.some((q) => q.carry)), to = days.find((d) => !d.cards.length && !d.past); assert.ok(from && to, JSON.stringify(days)); const card = from.cards.find((q) => q.carry)!; assert.ok(card.acts!.some((a) => a.id === `move:${card.id}`));
  await press(PLAN, 'carry', `${card.id} ${to.day}`); await p.waitForFunction(([at, id, day]) => { const s = given.papers[at!]?.parts.find((q) => q.k === 'skyline'); return s?.k === 'skyline' && !!s.days.find((d) => d.day === day)?.cards.some((q) => q.id === id); }, [PLAN, card.id, to.day], { timeout: 15_000 });
  await press(PLAN, `move:${card.id}`); await p.locator('dialog[open]').first().waitFor(); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('the workouts are all given at once, the field comes for looking, and a file’s asked for in the web’s own sheet', { timeout: 60_000 }, async () => {
  await go(SHELF); const x = await paper(SHELF), all = kind(x, 'shelf'); sound(x, SHELF); assert.equal(all.items.length, (await c.maya.ok('workouts.list', '/v2/fitness/workouts')).workouts.length); await press(SHELF, 'find'); await until(SHELF, '"finding":true'); await press(SHELF, 'find'); await until(SHELF, '"finding":true', true); await press(SHELF, 'bring'); await p.locator('dialog[open]').getByText('Bring one in').first().waitFor(); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('a workout’s Start puts it in for today and goes to begin it, and then it just begins', { timeout: 60_000 }, async () => {
  const at = `${SHELF}/ss-3x12`; await go(at); const x = await paper(at); sound(x, at); assert.ok(kind(x, 'steps').groups.length); assert.ok(kind(x, 'blocks').items.length > 4); assert.deepEqual(actsOf(x)[0]!.href, undefined); await press(at, 'day'); await p.locator('dialog[open]').getByText('Which day?').first().waitFor();
  await go(at); await paper(at); await press(at, 'start'); await p.waitForURL(/fitness\/record\?session=/); const id = new URL(p.url()).searchParams.get('session')!, { session: s } = await c.maya.ok('session.get', `/v2/fitness/sessions/${id}`); assert.deepEqual([s.day, s.workout.id, s.state], [c.today, 'ss-3x12', 'planned']);
  await go(at); assert.equal(actsOf(await until(at, `session=${id}`))[0]!.href, `/fitness/record?session=${id}`); await press(at, 'send'); await p.locator('dialog[open]').getByText('Send “Sweet spot 3 × 12”').first().waitFor(); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
