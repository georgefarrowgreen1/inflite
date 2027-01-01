// Planning a route on the iPhone app's own page for it, from the web page's side: a pretend app that's told what's on it by the real planner, over a made-up router, and what's pressed there
// goes to that same planner. (Its words and its states are app/test/native-planner.test.ts; the planner's own are route-plan.test.ts.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import { alongs, encode, type Line, type Point } from '@inflite/fit/route/line.ts';
import type { Paper, Part, Row } from '../../app/src/native/paper.ts'; import type { Planner } from '../../app/src/native/parts-planner.ts';
import { launch } from '../../tools/browser.mjs'; import { VILLAGES } from './land.ts'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

const AT = '/fitness/routes/new', HOME = { label: 'Harlow Green', lat: VILLAGES['Harlow Green']![0], lon: VILLAGES['Harlow Green']![1] }; interface Body { points: { lat: number; lon: number }[]; loop?: number; by: string; again: number }
const standIn = () => {
  const hello = { v: 1, app: { version: '4.2.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 7 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>, given = { papers: {} as Record<string, unknown>, says: (detail: object) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } }; Object.assign(globalThis, { given });
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path?: string; paper?: { at: string }; account?: string; id?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.paper') given.papers[m.paper!.at] = m.paper; if (m.do === 'native.none') given.papers[m.path!] = null; if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : m.do === 'files.take' ? { files: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene, p: Page; const asks: Body[] = [], tiles: string[] = []; let slow = 0;
const round = (a: Point, metres: number, side: number): Line => { const r = metres / 2 / Math.PI / 111_195 * .93, mid: Point = [a[0] + r * Math.sin(side), a[1] + r / .58 * Math.cos(side)]; return Array.from({ length: 121 }, (_, i) => { if (i === 120) return a; const t = side + Math.PI + i / 60 * Math.PI; return [mid[0] + r * Math.sin(t), mid[1] + r / .58 * Math.cos(t)] as Point; }); };
const wayOf = (line: Line, climb: number, name?: string) => { const far = Math.round(alongs(line).at(-1)!); return { ...(name ? { name } : {}), distance: far, climb, line: encode(line), heights: Array.from({ length: 200 }, (_, i) => Math.round((90 + climb / 5 * Math.sin(i / 11)) * 10) / 10), through: [0], off: [4], ground: [[0, 'paved'], [Math.round(far * .5), 'gravel']], busy: [], turns: [[0, 'left']] }; };
function answer(body: Body) { const pts = body.points.map((q): Point => [q.lat, q.lon]); if (body.loop) return { ways: [['Recommended', 400], ['Quieter roads', 310], ['More hills', 900]].map(([name, up], i) => wayOf(round(pts[0]!, body.loop!, .35 + i * 2.1), up as number, name as string)), credit: '© OpenStreetMap contributors.' };
  const line = pts.slice(1).flatMap((q, i) => Array.from({ length: 21 }, (_, k): Point => [pts[i]![0] + (q[0] - pts[i]![0]) * k / 20, pts[i]![1] + (q[1] - pts[i]![1]) * k / 20 + .02 * Math.sin(k / 20 * Math.PI)]).slice(i ? 1 : 0)), all = alongs(line); return { ways: [{ ...wayOf(line, 220), through: pts.map((_, i) => Math.round(all[i * 20]!)), off: pts.map(() => 3) }], credit: '' }; }
before(async () => {
  s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u) }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); const d = c.maya.device; p = d.page; await c.maya.ok('me.change', '/v2/me', { method: 'PATCH', body: { home: HOME } });
  await d.context.route('**/v2/routes/find', async (r) => { const body = r.request().postDataJSON() as Body; asks.push(body); if (slow) await new Promise((ok) => setTimeout(ok, slow)); await r.fulfill({ json: answer(body) }).catch(() => {}); }); d.context.on('request', (r) => { if (/openfreemap|\/vendor\/maplibre/.test(r.url())) tiles.push(r.url()); });
  await d.context.addInitScript(standIn);
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

type Given = { papers: Record<string, Paper | null>; says(d: object): void }; const given = () => (globalThis as unknown as { given: Given }).given;
const papers = (at: string): Promise<Paper | null> => p.evaluate((at) => (globalThis as unknown as { given: Given }).given.papers[at] ?? null, at), press = (id: string, value?: string, at = AT) => p.evaluate(([at, id, value]) => (globalThis as unknown as { given: Given }).given.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const); void given;
const plan = (x: Paper | null) => x?.parts.find((q): q is Extract<Part, { k: 'planner' }> => q.k === 'planner') as Planner | undefined, rows = (x: Paper | null, id: string): Row[] => { const q = x?.parts.find((y) => y.id === id); return q?.k === 'list' ? q.rows : []; };
async function until(good: (q: Planner, x: Paper) => boolean, at = AT): Promise<Planner> { let x: Paper | null = null; for (const end = Date.now() + 9000; Date.now() < end;) { x = await papers(at); const q = plan(x); if (q && good(q, x!)) return q; await new Promise((ok) => setTimeout(ok, 60)); } throw new Error(`it stayed as ${JSON.stringify({ ...plan(x), map: 0, hills: 0 }).slice(0, 900)} ${JSON.stringify(c.maya.device.errors)}`); }
const fresh = async (query = '') => { asks.length = 0; await p.goto('/day'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.evaluate(() => hands.data.kept.set('route.draft', undefined)); await p.goto(`${AT}${query}`); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); };
const labels = (q: Planner) => q.acts.map((a) => a.label);

test('a loop: asked for by sliding, chosen between, gone back on, and kept', { timeout: 90_000 }, async () => {
  await fresh(); let q = await until((q) => q.acts.length === 1); assert.equal(q.lead!.title, 'A loop from Harlow Green'); assert.deepEqual(labels(q), ['Find a loop']); assert.equal(q.far!.value, 30); assert.equal(asks.length, 0, 'nothing’s asked for by itself');
  slow = 700; await press('far', '50'); q = await until((q) => !!q.busy); assert.equal(q.busy!.text, 'Trying loops'); q = await until((q) => q.figs.length > 0 && !q.busy); slow = 0; assert.deepEqual(asks.map((a) => a.loop), [50_000]); assert.deepEqual(labels(q), ['Hillier', 'Save this one']); assert.equal(q.map.lines.filter((l) => l.behind).length > 1, true); assert.ok(q.hills!.spots.length > 20);
  await press('hillier'); await until((q) => q.acts[0]!.label === 'Flatter'); assert.equal(rows(await papers(AT), 'ways').find((r) => r.chosen)!.title, 'More hills'); await press('way:0'); await until((q) => q.acts[0]!.label === 'Hillier');
  // (another sort of road is another loop, looked for by itself while what was there stays)
  slow = 500; await press('roads', 'gravel'); q = await until((q) => !!q.busy); assert.equal(q.stale, true); assert.equal(q.figs.length, 3); await until((q) => !q.busy && !q.stale); slow = 0; assert.equal(asks.at(-1)!.by, 'gravel'); await press('undo'); await until((q, x) => !q.stale && !!q.tools && JSON.stringify(x).includes('"on":"quiet"')); assert.equal(asks.length, 2, 'what was there is still known');
  assert.equal(await p.locator('section.i-map canvas').count(), 0, 'the web’s own map isn’t drawn under it'); assert.deepEqual(tiles, []);
  await press('name', 'Round the wood'); await p.waitForTimeout(150); await press('save'); await p.waitForFunction(() => /^\/fitness\/routes\/(?!new)/.test(location.pathname)); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('to a place: pressed on the map, pulled about, put in order, and turned round', { timeout: 90_000 }, async () => {
  await fresh(); await until((q) => q.acts.length === 1); const at = [HOME.lat + .06, HOME.lon + .05]; await press('plan', JSON.stringify({ t: 'tap', at, near: 30 })); let q = await until((q) => !!q.card); assert.deepEqual(q.card!.acts.map((a) => a.label), ['Start here', 'Go here']); assert.ok(q.map.points.some((x) => x.id === 'here'));
  await press('here:to'); q = await until((q) => !!q.through && q.figs.length > 0 && !q.busy); assert.equal(asks.length, 1); assert.equal(asks[0]!.points.length, 3, 'there and back'); assert.equal(q.card, undefined); assert.deepEqual(labels(q), ['Other way', 'Save this one']);
  const mid = [HOME.lat + .03, HOME.lon + .045]; await press('plan', JSON.stringify({ t: 'hold', id: 'way', from: mid, at: [mid[0]! + .01, mid[1]! + .03] })); await until((q) => q.map.points.length === 3 && !q.busy && !q.stale); assert.equal(asks.at(-1)!.points.length, 4);
  const id = q.map.points[1]!.id; await press('plan', JSON.stringify({ t: 'move', id, at: [at[0]! + .02, at[1]!] })); await until((q) => !q.busy && !q.stale && Math.abs(q.map.points.find((x) => x.id === id)!.at[0] - at[0]! - .02) < 1e-4);
  await press('plan', JSON.stringify({ t: 'point', id })); q = await until((q) => !!q.card); assert.ok(q.card!.acts.some((a) => a.id === `out:${id}`)); const n = q.map.points.length; await press(`out:${id}`); await until((q) => q.map.points.length === n - 1 && !q.card && !q.stale); await press('turn'); await until((q) => !q.busy && !q.stale); await press('back', 'off'); await until((q) => !q.busy && !q.stale && q.through!.title.startsWith('To ')); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('what’s found by name is gone to; the rest opens over it; and one that’s kept is changed the same way', { timeout: 90_000 }, async () => {
  await fresh('?km=20&find=1'); await until((q) => q.figs.length > 0 && !q.busy); assert.equal(asks.length, 1); await press('find', '54.44, -0.91'); let q = await until((q) => q.find.items.some((r) => r.detail === 'This spot on the map')); await press(q.find.items[0]!.press!); q = await until((q) => q.find.value === '' && !!q.through && !q.busy); assert.equal(asks.length, 2);
  await press('stops'); await p.locator('dialog[open]').getByText('Places to stop').first().waitFor(); await p.keyboard.press('Escape'); await press('save'); await p.waitForFunction(() => /^\/fitness\/routes\/(?!new)/.test(location.pathname)); const id = await p.evaluate(() => location.pathname.split('/').pop()!);
  await p.evaluate((id) => hands.router.go(`/fitness/routes/new?change=${id}`), id); q = await until((q) => q.acts.some((a) => a.label === 'Keep the change')); assert.equal(q.figs.length, 3); assert.deepEqual(c.maya.device.errors.splice(0), []);
  // (left half done, it's asked about first, on the web's own page as it's read)
  await press('back', 'off'); await until((q) => !q.stale && !q.busy); await p.waitForTimeout(500); await p.evaluate(() => hands.router.go('/day')); await p.waitForTimeout(300); await p.evaluate(() => hands.router.go('/fitness/routes/new')); for (const end = Date.now() + 9000; ;) { const x = await papers(AT); if (JSON.stringify(x).includes('Carry on')) break; assert.ok(Date.now() < end, JSON.stringify(x).slice(0, 400)); await p.waitForTimeout(100); }
});
test('two places at one spot are each themselves, and Return before the page has got to it doesn’t go somewhere else', { timeout: 90_000 }, async () => {
  const at = { lat: 54.436, lon: -.905, saved: true }; for (const title of ['Ada’s barn', 'Zelda’s yard']) await c.maya.make({ type: 'place', title, data: at } as never);
  await fresh('?sort=to'); let q = await until((q) => q.find.items.filter((r) => /barn|yard/.test(r.title)).length === 2); const two = q.find.items.filter((r) => /barn|yard/.test(r.title)).map((r) => r.press); assert.notEqual(two[0], two[1]);
  await press(q.find.items.find((r) => /barn/.test(r.title))!.press!); q = await until((q) => !!q.through); assert.match(JSON.stringify(q.through), /barn/); assert.doesNotMatch(JSON.stringify(q.through), /yard/); await until((q) => !q.busy);
  // (Return with nothing typed is nothing, and a long name cut across a face is still pressed)
  await fresh('?sort=to'); await until((q) => q.find.items.length > 1); await press('find:enter'); await p.waitForTimeout(600); assert.equal(asks.length, 0);
  await press('find', `https://www.google.com/maps/place/${'A'.repeat(99)}😀+cafe/@54.44,-0.91,17z`); q = await until((q) => q.find.items[0]?.detail === 'From that link'); await press(q.find.items[0]!.press!); await until((q) => q.find.value === '' && !!q.through && !q.busy);
  await fresh('?sort=to'); await until((q) => q.find.items.length > 1); await p.evaluate(() => hands.router.go('/fitness/routes')); await p.waitForTimeout(500); asks.length = 0;
  await p.evaluate((at) => { const { says } = (globalThis as unknown as { given: Given }).given; addEventListener('popstate', () => queueMicrotask(() => { says({ t: 'press', at, id: 'find', value: 'barn' }); says({ t: 'press', at, id: 'find:enter' }); }), { once: true }); history.back(); }, AT);
  q = await until((q) => q.find.value === 'barn' && q.find.items.some((r) => /barn/.test(r.title))); assert.equal(asks.length, 0); await press('find:enter'); await until((q) => /barn/.test(JSON.stringify(q.through ?? '')) && !q.busy); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
