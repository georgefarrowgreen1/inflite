// What the numbers mean, in an iPhone app that has the rebuilt pages (can.native 14): Power, its records, the year, what you can hold, Explore, Heart, and each effort. Every address is told as one of the app's own from somebody's own rides, every sheet says its shape, and what's pressed does what it says.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Paper, Part, Row } from '../../app/src/native/paper.ts'; import { isPaper } from '../../app/test/native-good.ts'; import { isDeep } from '../../app/test/native-deep-good.ts';
import { addDays, dayAt } from '../../app/src/parts/words.ts'; import { asFit } from '../../services/core/test/fit-rides.ts';
import { planTimeTrial } from '@inflite/fit/pacing/model.js'; import { coordsOf, optionsOf, pacedOf, setupFor, toKeep } from '../../app/src/screens/fitness/race.ts'; import { encode } from '@inflite/fit/route/line.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

declare global { var looksTold: (Paper | string)[] }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.90.0', build: '40.1' }, ios: '27.0', can: { health: false, model: 'cannot', native: 14 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>; globalThis.looksTold = [];
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path?: string; paper?: Paper; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.paper') looksTold.push(m.paper!); if (m.do === 'native.none') looksTold.push(m.path!); if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene, p: Page, today = '', first = ''; const OVER = '/~over';
const heart = (day: string) => ({ day, beats: day === today ? [] : Array.from({ length: 96 }, (_, i) => [i, 4, 48 + i % 5, 56 + i % 9, 68 + i % 11]), hrv: [], night: null, why: [], usual: {}, first: addDays(today, -20), last: addDays(today, -1) });
before(async () => {
  s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); today = dayAt('Europe/London', Date.now()); p = await c.maya.device.context.newPage(); await p.addInitScript(standIn); await p.goto('/'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in');
  await p.evaluate(async (day) => { await hands.data.call('fitness.number.set', { params: { what: 'ftp', day }, body: { value: 220 } }); }, addDays(today, -60));
  for (const [n, o] of [[38, { secs: 3000, watts: 176 }], [24, { secs: 3000, watts: 184 }], [14, { secs: 3000, watts: 190 }], [7, { secs: 3000, watts: 196 }], [3, { secs: 1500, watts: 230 }], [2, { sport: 'run', secs: 1700, watts: 0, speed: 3.1, beats: 150 }]] as const) { const bytes = Buffer.from(asFit({ start: Date.parse(`${addDays(today, -n)}T09:00:00Z`), beats: 138, ...o })).toString('base64'); await p.evaluate(async ([b64, n]) => { await hands.data.call('fitness.add', { query: { name: `ride-${n}.fit`, title: `Out on day ${n}` }, body: Uint8Array.from(atob(b64 as string), (x) => x.charCodeAt(0)) }); }, [bytes, n] as const); }
  first = (await c.maya.ok('fitness.activities', '/v2/fitness/activities?limit=1')).activities[0]!.id; await p.route(/\/v2\/fitness\/heart\//, (r) => r.fulfill({ json: heart(new URL(r.request().url()).pathname.split('/').at(-1)!) })); await p.goto('/'); await p.waitForFunction(() => looksTold.some((x) => typeof x !== 'string' && x.at === '/'));
}, { timeout: 180_000 });
after(async () => { await b?.close(); await s?.stop(); });

const last = (at: string, has = '') => p.waitForFunction(([at, has]) => { const all = looksTold.filter((x): x is Paper => typeof x !== 'string' && x.at === at), x = all.at(-1); return x && !x.waiting && x.parts.length > 0 && JSON.stringify(x).includes(has!) ? x : null; }, [at, has], { timeout: 30_000 }).then((h) => h.jsonValue()) as Promise<Paper>;
/** What it's told of an address, once it's settled. */
async function told(url: string, has = '', at = url.split('?')[0]!): Promise<Paper> { await p.evaluate((url) => { looksTold.length = 0; dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'go', url } })); }, url); await last(at, has); await p.waitForTimeout(700); const x = await last(at, has); isPaper(x); isDeep(x); assert.deepEqual(await p.evaluate(() => looksTold.filter((x) => typeof x === 'string' && x !== '/~over')), [], `${url}: it was told there’s none`); return x; }
const press = (path: string, id: string, value?: string) => p.evaluate((d) => { dispatchEvent(new CustomEvent('inflite:native', { detail: d })); }, { t: 'press', at: path, id, ...(value === undefined ? {} : { value }) }), rows = (x: Paper): Row[] => x.parts.flatMap((y) => y.k === 'list' ? y.rows : []), one = (x: Paper, k: string) => x.parts.find((y) => (y.k as string) === k) as Part & Record<string, never>;
/** The sheet that comes, which says its shape, and then goes. */
async function sheet(path: string, id: string, shape: string): Promise<Paper> { await p.evaluate(() => { looksTold.length = 0; }); await press(path, id); const x = await last(OVER); assert.equal((x as { shape?: string }).shape, shape, `${id}: ${JSON.stringify(x).slice(0, 300)}`); await p.keyboard.press('Escape'); await p.locator('dialog[open]').waitFor({ state: 'detached' }); return x; }

test('Power and its records, from their own rides', { timeout: 90_000 }, async () => { const at = '/fitness/progress/power', x = await told(at, '"deep"'); assert.ok(one(x, 'deep'), JSON.stringify(x.parts.map((y) => y.k))); const r = await told(`${at}?show=records`, 'deepBests'); assert.ok(one(r, 'deepBests')); });
test('the year, with what was on You, and a picture of it to share', { timeout: 90_000 }, async () => { const x = await told('/fitness/you', '"deep"', `/fitness/progress/year/${today.slice(0, 4)}`); assert.equal(new URL(p.url()).pathname, `/fitness/progress/year/${today.slice(0, 4)}`); assert.ok(x.parts.some((y) => (y.k as string).startsWith('deep'))); const was = await told(`/fitness/progress/year/${addDays(today, -38).slice(0, 4)}`, '"share"'); assert.ok(one(was, 'deep')); await sheet(was.at, 'share', 'f'); });
test('what you can hold, and a goal set', { timeout: 90_000 }, async () => { const at = '/fitness/progress/engine', x = await told(at, 'Set a goal'); assert.equal((one(x, 'deep') as unknown as { lead: { value: string } }).lead.value, '220 W'); await sheet(at, 'goal:new', 'f'); });
test('Explore: another figure is picked, and then two together', { timeout: 90_000 }, async () => {
  const at = '/fitness/progress/explore', x = await told(at, '"deep"'); assert.equal((one(x, 'deep') as unknown as { mark: string }).mark, 'bars'); const s = await sheet(at, 'pick:with', 'c'); assert.ok(rows(s).some((r) => r.title === 'Distance')); /* (the sheet that's gone was told of too, and it's the new one that's pressed) */ await p.evaluate(() => { looksTold.length = 0; }); await press(at, 'pick:with'); const over = await last(OVER, 'Distance'), to = rows(over).find((r) => r.title === 'Distance')!; await press(OVER, to.press ?? to.id); const both = await last(at, '"dots"'); isDeep(both); assert.match(p.url(), /up=distance/);
});
test('Heart: nothing yet today, then yesterday, and the readings can be taken away', { timeout: 90_000 }, async () => {
  const at = '/fitness/heart', x = await told(at, 'Where it usually is'); assert.equal((one(x, 'deep') as unknown as { title: string }).title, 'Nothing yet today'); await press(at, 'day', addDays(today, -1)); const was = await last(at, '"lowest, at'); isDeep(was); await sheet(at, 'forget', 'q'); assert.equal((await told('/fitness/progress/heart', 'Nothing yet today')).title, 'Heart');
});
test('each effort of one that wasn’t planned says so, one that’s gone says so, and Ride is Fitness’s own', { timeout: 90_000 }, async () => {
  assert.match(JSON.stringify(await told(`/fitness/activities/${first}/review`, 'nothing to compare')), /It wasn’t one of your planned sessions/); const gone = await told('/fitness/activities/itm_notherenothere12345', 'isn’t here'); assert.equal(gone.title, 'That activity isn’t here');
  await told('/fitness/ride', '', '/fitness'); assert.equal(new URL(p.url()).pathname, '/fitness');
});
test('a race that’s been is held up beside its plan on a page of its own', { timeout: 90_000 }, async () => {
  const line = Array.from({ length: 81 }, (_, i): [number, number] => { const t = i / 80 * 2 * Math.PI; return [54.4 + .025 * Math.sin(t), -.9 + .05 * Math.cos(t)]; }), course = { line: encode(line), heights: line.map((_, i) => 80 + Math.round(40 * Math.sin(i / 12))), distance: 14_600 }, set = setupFor('sportive', null), o = optionsOf(set, { power: 240, weight: 72 }); assert.ok('options' in o); const plan = toKeep(pacedOf(planTimeTrial(coordsOf(course), o.options), { course, set, options: o.options, bike: null, now: Date.now() })), id = await p.evaluate(() => hands.data.newId('activity')), at = `/fitness/races/${id}`;
  await c.maya.ok('races.set', `/v2${at}`, { method: 'PUT', body: { revision: 0, name: 'Fell Hundred', kind: 'sportive', day: addDays(today, -3), plan: JSON.parse(JSON.stringify(plan)), result: { seconds: 1800, activity: first } } }); await p.evaluate(() => hands.data.refresh((n) => n.startsWith('races.')));
  await told(at, '"pacing"'); await press(at, 'pacing'); const x = await last(at, 'Against the plan'); isPaper(x); isDeep(x); assert.match(p.url(), /show=plan$/); assert.ok(rows(x).some((r) => r.id === 'cue:0')); await told(at, '"pacing"');
});
test('one written in by hand with no connection is its own page, and its notes are changed there', { timeout: 90_000 }, async () => {
  const ctx = c.maya.device.context; await ctx.setOffline(true); try {
    await p.waitForFunction(() => !hands.data.online.value); const id = await p.evaluate(async (day) => { const made = hands.data.items.make({ type: 'activity', title: 'Hill walk', starts: `${day}T09:00:00.000Z`, ends: `${day}T10:30:00.000Z`, data: { sport: 'walk', minutes: 90 } } as never); await made.kept; return made.id; }, addDays(today, -1)), at = `/fitness/activities/${id}`;
    const x = await told(at, 'On this phone only'); assert.equal(x.title, 'Hill walk'); await press(at, 'own-notes'); const s = await last(OVER, 'Your notes'); assert.equal((s as { shape?: string }).shape, 'f'); const box = p.getByRole('dialog'); await box.getByLabel('Notes', { exact: true }).fill('Windy on the top'); await box.getByRole('button', { name: 'Keep the notes' }).click(); await last(at, 'Windy on the top');
  } finally { await ctx.setOffline(false); }
});
