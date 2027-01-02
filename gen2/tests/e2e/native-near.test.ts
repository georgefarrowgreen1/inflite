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
  p = await c.maya.device.context.newPage(); await p.addInitScript(standIn); await opens(); }, { timeout: 120_000 });
/** Afresh, with no sheet left open by what was tried before. */
const opens = async () => { await p.goto('/'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.waitForFunction(() => nearTold.some((x) => typeof x !== 'string' && x.at === '/')); };
after(async () => { await b?.close(); await s?.stop(); });

const goes = (url: string) => p.evaluate((url) => { nearTold.length = 0; dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'go', url } })); }, url), press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => { dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'press', at, id, ...(value === undefined ? {} : { value }) } })); }, [at, id, value] as const);
/** What it's last told of that address, once there's a part of this kind on it. */
async function told(at: string, k: string): Promise<Paper> {
  const has = ([at, k]: readonly [string, string]) => nearTold.some((x) => typeof x !== 'string' && x.at === at && !x.waiting && x.parts.some((q) => q.k === k)); try { await p.waitForFunction(has, [at, k] as const, { timeout: 20_000 }); } catch { assert.fail(`${at} never had a ${k}: ${JSON.stringify(await p.evaluate((at) => ({ told: nearTold.map((x) => typeof x === 'string' ? x : `${x.at} ${x.title}`), sheets: [...document.querySelectorAll('[role="dialog"], dialog')].map((d) => d.textContent?.slice(0, 200)), last: nearTold.filter((x) => typeof x !== 'string' && x.at === at).at(-1) ?? null }), at)).slice(0, 2500)}`); }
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
test('the map’s other layers are pictures over the app’s own map, and each can be picked', { timeout: 60_000 }, async () => {
  await p.route(/open-meteo\.com/, (r) => { const n = (new URL(r.request().url()).searchParams.get('latitude') ?? '').split(',').length, hour = Math.floor(Date.now() / 36e5) * 36e5, all = (v: number) => Array(24).fill(v) as number[]; return r.fulfill({ headers: { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' }, json: Array.from({ length: n }, () => ({ hourly: { time: all(0).map((_, k) => new Date(hour + (k - 3) * 36e5).toISOString().slice(0, 16)), temperature_2m: all(8), wind_speed_10m: all(20), wind_direction_10m: all(247), wind_gusts_10m: all(35), uv_index: all(1), precipitation: all(0), snowfall: all(0), european_aqi: all(18) } })) }); });
  const steps = (kind: string) => p.waitForFunction((kind) => nearTold.some((x) => typeof x !== 'string' && x.at === '/weather/map' && x.parts.some((q) => q.k === 'choose' && q.on === kind) && x.parts.some((q) => q.k === 'rain' && q.steps.length > 8 && q.steps.every((s) => s.pic && s.ink))), kind, { timeout: 25_000 }).catch(async () => assert.fail(`no ${kind}: ${JSON.stringify(await p.evaluate(() => nearTold.at(-1))).slice(0, 900)}`));
  await goes('/weather/map?whole=1'); await steps('temp'); await press('/weather/map', 'layer', 'wind'); await steps('wind'); await none('/weather/map'); const now = await told('/weather/map', 'rain'); assert.match(now.says ?? '', /^Wind from the/);
});
test('a day is picked from a month that’s drawn as one', { timeout: 60_000 }, async () => {
  const at = `/space/${c.ids.home}`; await opens(); await goes(`${at}?show=calendar`); await p.waitForFunction((at) => nearTold.some((x) => typeof x !== 'string' && x.at === at && JSON.stringify(x).includes('"label":"Look at a month"')), at, { timeout: 20_000 });
  const id = await p.evaluate((at) => { const all = (x: unknown): { id?: string; label?: string }[] => x && typeof x === 'object' ? [x as { id?: string }, ...Object.values(x).flatMap(all)] : []; return all(nearTold.filter((x) => typeof x !== 'string' && x.at === at).at(-1)).find((x) => x.label === 'Look at a month')!.id!; }, at); await press(at, id);
  const s = await told('/~over', 'nearMonth'), part = s.parts.find((x) => x.k === 'nearMonth')!; assert.ok(part.k === 'nearMonth' && !s.parts.some((x) => x.k === 'drawn')); const to = part.weeks[2]![3]!; await press('/~over', part.id, to.id); await p.waitForFunction((n) => Number(new URL(location.href).searchParams.get('day')?.slice(8)) === n, Number(to.n), { timeout: 10_000 });
});
test('a bill and a place are pages of the app’s own', { timeout: 60_000 }, async () => { for (const id of [c.ids.council, c.ids.table]) { const at = `/item/${id}`; await goes(at); await p.waitForFunction((at) => nearTold.some((x) => typeof x !== 'string' && x.at === at && !x.waiting && x.parts.length > 0), at, { timeout: 20_000 }); await none(at); } });
test('a plan that’s waiting is done once, however it’s pressed, and put back once', { timeout: 90_000 }, async () => {
  const { plan } = await c.maya.ok('plans.make', '/v2/plans', { method: 'POST', body: { title: 'Ring Hollin Plumbing', steps: [{ id: 's1', do: 'create', say: 'Remind you to ring Hollin Plumbing.', item: { type: 'task', title: 'Ring Hollin Plumbing once', data: {} } }] } }), at = `/ask/plan/${plan.id}`, sent: string[] = []; p.on('request', (r) => { if (r.method() === 'POST' && r.url().includes(plan.id)) sent.push(new URL(r.url()).pathname.split('/').at(-1)!); });
  await opens(); await goes(at); await told(at, 'nearYes'); await none(at); await p.evaluate((at) => { const go = () => dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'press', at, id: 'yes:go' } })); go(); go(); go(); }, at);
  const undo = `undo:${plan.id}`, has = (id: string, yes: boolean) => p.waitForFunction(([at, id, yes]) => { const x = nearTold.filter((x) => typeof x !== 'string' && x.at === at).at(-1); return !!x && !JSON.stringify(x).includes('"waiting":true') && JSON.stringify(x).includes(`"id":"${id}"`) === yes; }, [at, id, yes] as const, { timeout: 20_000 }); await has(undo, true); assert.deepEqual(sent, ['approve']);
  await p.evaluate(([at, id]) => { const go = () => dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'press', at, id } })); go(); go(); }, [at, undo] as const); await has(undo, false); assert.deepEqual(sent, ['approve', 'undo']);
});
test('two switched off at once are both off', { timeout: 60_000 }, async () => {
  const task = (id: string) => ({ id, do: 'create', say: `Add “${id}”.`, item: { type: 'task', title: `Hollin ${id}`, data: {} } }), { plan } = await c.maya.ok('plans.make', '/v2/plans', { method: 'POST', body: { title: 'Three for Hollin Plumbing', steps: ['a1', 'a2', 'a3'].map(task) } }), at = `/ask/plan/${plan.id}`; await opens(); await goes(at); const one = await told(at, 'nearYes'), part = one.parts.find((x) => x.k === 'nearYes')!; assert.ok(part.k === 'nearYes');
  await p.evaluate(([at, a, b]) => { for (const id of [a, b]) dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'press', at, id, value: 'off' } })); }, [at, part.items[0]!.id, part.items[1]!.id] as const);
  await p.waitForFunction((at) => { const x = nearTold.filter((x): x is Paper => typeof x !== 'string' && x.at === at).at(-1)?.parts.find((q) => q.k === 'nearYes'); return x?.k === 'nearYes' && x.items.map((i) => i.on).join() === 'false,false,true'; }, at, { timeout: 15_000 });
});
test('somewhere that’s looked at can be kept as one of their places, and taken off again', { timeout: 90_000 }, async () => {
  const at = '/weather', has = (id: string, yes: boolean) => p.waitForFunction(([id, yes]) => { const x = nearTold.filter((x): x is Paper => typeof x !== 'string' && x.at === '/weather').at(-1), all = x?.acts?.find((a) => a.id === 'choose')?.acts; return !!all && all.some((a) => a.id === id) === yes; }, [id, yes] as const, { timeout: 20_000 });
  await opens(); await goes(`/weather?lat=54.49&lon=-0.61&label=${encodeURIComponent('Where you are')}`); await has('save', true); await press(at, 'save'); const sheet = await told('/~over', 'input'), name = sheet.parts.find((x) => x.k === 'input')!, go = sheet.parts.flatMap((x) => x.k === 'acts' ? x.acts : []).find((a) => a.label === 'Save')!; assert.equal(sheet.title, 'Save this place'); assert.equal(sheet.shape, 'f');
  await press('/~over', name.id, 'Whitby'); await p.waitForFunction(() => { const x = nearTold.filter((x): x is Paper => typeof x !== 'string' && x.at === '/~over').at(-1); return x?.parts.some((q) => q.k === 'acts' && q.acts.some((a) => a.label === 'Save' && !a.off)); }, undefined, { timeout: 10_000 }); await press('/~over', go.id); await has('off', true); await has('save', false); await press(at, 'off'); await has('save', true);
  // (somewhere with a name of its own is kept at the press, and two presses keep one)
  const places = async () => (await c.maya.ok('items.list', '/v2/items?type=place')).items.filter((x) => x.title === 'Keswick').length; await goes('/weather?lat=54.6&lon=-3.13&label=Keswick'); await has('off', false); await has('save', true); await p.evaluate(() => { const go = () => dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'press', at: '/weather', id: 'save' } })); go(); go(); }); await has('off', true); for (let i = 0; i < 40 && !await places(); i++) await p.waitForTimeout(250); await p.waitForTimeout(500); assert.equal(await places(), 1);
});
test('a day that can’t be read is today, and never the web’s page', { timeout: 60_000 }, async () => { await opens(); await goes('/day/soon'); await p.waitForFunction(() => location.pathname === '/', undefined, { timeout: 15_000 }); await none('/day/soon'); const at = `/day/${day(2)}`; await goes(`${at}?from=mail`); await p.waitForFunction((at) => nearTold.some((x) => typeof x !== 'string' && x.at === at && !x.waiting), at, { timeout: 20_000 }); await none(at); });
test('what an assistant asks is a page of the app’s own, with nothing said as a step of signing in, and what it opens is a sheet over it', { timeout: 120_000 }, async () => {
  const settled = (at: string) => p.waitForFunction((at) => nearTold.some((x) => typeof x !== 'string' && x.at === at && !x.waiting && x.parts.length > 0), at, { timeout: 20_000 }), steps = () => p.evaluate(() => nearTold.filter((x) => typeof x !== 'string' && x.at === '/signin').map((x) => JSON.stringify(x).slice(0, 300)));
  for (const at of ['/ask/left/nope', '/ask/like/nope', '/ask/more/nope', '/ask/job/new']) { await opens(); await goes(`${at}${at.endsWith('new') ? '?start=morning' : ''}`); await settled(at); await p.waitForTimeout(1_500); assert.deepEqual(await steps(), [], at); await none(at); }
  const at = '/ask/job/new', all = JSON.stringify(await p.evaluate((at) => nearTold.filter((x) => typeof x !== 'string' && x.at === at).at(-1), at)); assert.match(all, /"press":"when"/); await p.evaluate(() => { nearTold.length = 0; }); await press(at, 'when'); await p.waitForFunction(() => nearTold.some((x) => typeof x !== 'string' && x.at === '/~over' && x.parts.length > 0), undefined, { timeout: 15_000 }); assert.deepEqual(await steps(), []);
  // (one that’s gone has all its words, and the way on from it)
  await opens(); await goes('/ask/more/nope'); await settled('/ask/more/nope'); const gone = await told('/ask/more/nope', 'deepSay'); assert.ok(gone.parts.every((x) => !x.id.startsWith('stand'))); assert.match(JSON.stringify(gone), /Open Today/);
});
test('an official warning that a notice opens is there once, as a page, and never in a sheet over it as well', { timeout: 90_000 }, async () => {
  const from = new Date(Date.now() - 36e5).toISOString(), until = new Date(Date.now() + 36e6).toISOString(), its = (u: URL) => u.pathname === '/v2/weather';
  await p.route(its, async (r) => { const a = await r.fetch(), x = await a.json() as object; await r.fulfill({ response: a, json: { ...x, covered: true, checked: true, warnings: [{ id: 'wrn_rain', title: 'Amber rain warning', level: 'amber', from, until, text: 'Roads may flood.', advice: 'Leave more time.' }] } }); });
  await opens(); await goes('/weather?warning=wrn_rain'); const x = await told('/weather', 'nearWarn'); assert.match(JSON.stringify(x), /Roads may flood/); await p.waitForTimeout(2_000); assert.deepEqual(await p.evaluate(() => nearTold.filter((x) => typeof x !== 'string' && x.at === '/~over').map((x) => JSON.stringify(x).slice(0, 300))), []); assert.equal(await p.locator('dialog[open]').count(), 0); await none('/weather');
  // (and one that’s over says so there, with a way to the weather)
  await goes('/weather?warning=wrn_gone'); await p.waitForFunction(() => nearTold.some((x) => typeof x !== 'string' && x.at === '/weather' && JSON.stringify(x).includes('"deepSay"')), undefined, { timeout: 20_000 }); assert.deepEqual(await p.evaluate(() => nearTold.filter((x) => typeof x !== 'string' && x.at === '/~over').length), 0); await p.unroute(its);
});
