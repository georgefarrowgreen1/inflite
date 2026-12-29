// Every page the iPhone app has none of its own made for is read off the web's (app/src/native/reader.ts): what's on it, what's typed in it, and whatever
// opens over it. With a pretend app, and a real household.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Act, Paper, Part, Row } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

interface Says { do: string; path?: string; paper?: Paper }
interface Pretend { papers: Record<string, Paper | null>; path: string; says(d: object): void }
declare global { var pretend: Pretend }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.66.1', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 3 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  const it: Pretend = globalThis.pretend = { papers: {}, path: '', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: Says & { id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.at') it.path = m.path!; if (m.do === 'native.paper') it.papers[m.paper!.at] = m.paper!; if (m.do === 'native.none') it.papers[m.path!] = null; if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'native.use' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
const OVER = '/~over'; let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => { s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page; await c.maya.device.context.addInitScript(standIn); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
const go = async (to: string) => { await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); };
const all = (ps: Part[]): Part[] => ps.flatMap((x) => [x, ...('parts' in x ? all(x.parts) : [])]), rows = (x: Paper): Row[] => all(x.parts).flatMap((q) => q.k === 'list' ? q.rows : []), acts = (x: Paper): Act[] => [...x.acts ?? [], ...all(x.parts).flatMap((q) => 'acts' in q ? q.acts ?? [] : [])];
/** What's said there, once it's what's wanted and has stopped changing. */
async function paper(path: string, is: (x: Paper) => boolean = () => true): Promise<Paper> { let was = ''; for (let i = 0; i < 80; i++) { const now = await p.evaluate((at) => JSON.stringify(pretend.papers[at] ?? null), path), x = JSON.parse(now) as Paper | null; if (x && !x.waiting && now === was && is(x)) return x; was = now; await p.waitForTimeout(150); } throw new Error(`Nothing like that at ${path}: ${was.slice(0, 1500)}`); }
const press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => pretend.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const);
const named = (x: Paper, label: string): Act => { const a = acts(x).find((y) => y.label === label); assert.ok(a, `no button called ${label}: ${acts(x).map((y) => y.label).join(', ')}`); return a; };

for (const at of ['/bin', '/new', '/search', '/month', '/people/{nanPerson}', '/item/{dental}', '/list/{shopping}', '/file/{warranty}', '/trip/{lisbon}', '/space/{home}', '/mail/box/sent', '/money/payments', '/fitness/progress', '/fitness/plan', '/fitness/workouts', '/settings/you', '/settings/notifications', '/settings/connections', '/about']) test(`${at} is read as it is`, { timeout: 40_000 }, async () => {
  const to = at.replace(/\{(\w+)\}/, (_, n: string) => n === 'nanPerson' ? c.ids.tomPerson : (c.ids as unknown as Record<string, string>)[n]!); await go(to); const x = await paper(to), json = JSON.stringify(x); assert.ok(x.title.trim() && x.parts.length, json.slice(0, 600)); assert.doesNotMatch(json, /undefined|\[object|NaN|Invalid Date/);
  const ids = all(x.parts).map((y) => y.id); assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'the same id twice'); const r = rows(x).map((y) => y.id); assert.deepEqual(r.filter((id, i) => r.indexOf(id) !== i), [], 'the same row twice'); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('a switch is pressed, and stays', { timeout: 40_000 }, async () => {
  const at = '/settings/notifications'; await go(at); const x = await paper(at, (y) => rows(y).some((r) => r.turn && !r.turn.off)), r = rows(x).find((y) => y.turn && !y.turn.off)!; await press(at, r.turn!.id, 'on'); await paper(at, (y) => rows(y).find((z) => z.turn?.id === r.turn!.id)?.turn?.on === !r.turn!.on); await press(at, r.turn!.id, 'on'); await paper(at, (y) => rows(y).find((z) => z.turn?.id === r.turn!.id)?.turn?.on === r.turn!.on);
});
test('what’s typed is typed on the page, and Return adds it', { timeout: 40_000 }, async () => {
  const at = `/list/${c.ids.shopping}`; await go(at); const isNew = (q: Part) => q.k === 'input' && q.id !== 'type:Name of the list' && !q.value, x = await paper(at, (y) => all(y.parts).some(isNew)), f = all(x.parts).find(isNew)!; assert.match(x.title, /hop/); await press(at, f.id, 'Blue pears'); await paper(at, (y) => all(y.parts).some((q) => q.k === 'input' && q.value === 'Blue pears')); await press(at, `${f.id}:enter`); const now = await paper(at, (y) => rows(y).some((r) => r.title === 'Blue pears')); assert.equal(all(now.parts).find((q) => q.k === 'input' && q.id === f.id && q.value), undefined);
});
test('a sheet’s the app’s own, over the page: it’s filled in, and shut', { timeout: 40_000 }, async () => {
  await go('/library'); await paper('/library'); await p.getByRole('button', { name: /^Add/ }).first().evaluate((e) => (e as HTMLElement).click()); await press(OVER, named(await paper(OVER, (y) => !!y.menu), 'A list').id); const x = await paper(OVER, (y) => !y.menu), f = all(x.parts).find((q) => q.k === 'input'); assert.ok(f, JSON.stringify(x)); await press(OVER, f.id, 'Garden'); await paper(OVER, (y) => all(y.parts).some((q) => q.k === 'input' && q.value === 'Garden')); assert.ok(x.title && x.parts.length, JSON.stringify(x).slice(0, 500)); assert.ok(await p.evaluate(() => pretend.papers['/library']), 'the page under it went'); await press(OVER, 'close'); const asks = await paper(OVER, (y) => acts(y).some((q) => q.label === 'Throw it away')); await press(OVER, named(asks, 'Throw it away').id); await p.waitForFunction(() => pretend.papers['/~over'] === null && !document.querySelector('dialog[open]'));
});
test('a menu’s the app’s own as well', { timeout: 40_000 }, async () => {
  const at = `/item/${c.ids.dental}`; await go(at); await press(at, acts(await paper(at)).find((a) => a.label.startsWith('More for'))!.id); const y = await paper(OVER, (z) => z.parts.length > 0); assert.ok(y.menu, JSON.stringify(y)); assert.ok(acts(y).length + rows(y).length > 1, JSON.stringify(y));
  await press(OVER, 'close'); await p.waitForFunction(() => pretend.papers['/~over'] === null && !document.querySelector('.i-pop[role="menu"]')); assert.ok(await p.evaluate((path) => pretend.papers[path], at));
});
type ChartPart = Extract<Part, { k: 'chart' }>; const chart = (x: Paper) => all(x.parts).find((q): q is ChartPart => q.k === 'chart');
test('a route’s planned on the app’s own map: places put there, picked and taken out', { timeout: 60_000 }, async () => {
  const at = '/fitness/routes/new'; await go(at); const x = await paper(at, (y) => !!chart(y)), map = chart(x)!; assert.equal(map.size, 'fill'); assert.equal(map.taps, true); assert.equal(x.parts[0]!.id, map.id, 'the map’s first, and the plan under it'); assert.ok(!acts(x).some((a) => /Closer|Farther|Show more of/.test(a.label)), 'moving the map is the app’s own');
  // (there may be a start there already: where they set off from)
  const tap = (lat: number, lon: number) => press(at, map.id, JSON.stringify({ t: 'tap', at: [lat, lon], near: 40 })), here = (y: Paper) => chart(y)?.points.find((q) => q.at[0] === 54.50123); await tap(54.50123, -1.2); const one = await paper(at, (y) => !!here(y)), its = here(one)!; assert.deepEqual(its.at, [54.50123, -1.2]); assert.equal(its.moves, true);
  await press(at, map.id, JSON.stringify({ t: 'move', id: its.id, at: [54.52, -1.21] })); await paper(at, (y) => chart(y)!.points.some((q) => q.id === its.id && q.at[0] === 54.52));
  await press(at, map.id, JSON.stringify({ t: 'point', id: its.id })); const picked = await paper(at, (y) => !!chart(y)!.points.find((q) => q.id === its.id)?.picked && !!chart(y)!.foot?.length); const out = acts({ ...picked, parts: chart(picked)!.foot! }).find((a) => a.label === 'Take it out')!; await press(at, out.id); await paper(at, (y) => !chart(y)!.points.some((q) => q.id === its.id));
  await press(at, map.id, 'nonsense'); await press(at, map.id, JSON.stringify({ t: 'tap', at: ['x', 1] })); await press(at, map.id, JSON.stringify({ t: 'move', id: 'no', at: [1, 1] })); await p.waitForTimeout(200); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
type Write = Extract<Part, { k: 'write' }>; type People = Extract<Part, { k: 'people' }>; const writes = (x: Paper) => all(x.parts).find((q): q is Write & Part => q.k === 'write'), people = (x: Paper) => all(x.parts).find((q): q is People & Part => q.k === 'people');
test('a note’s written in the app, and kept', { timeout: 60_000 }, async () => {
  const at = `/note/${c.ids.note}`; await go(at); const x = await paper(at, (y) => !!writes(y)), was = writes(x)!; assert.equal(was.lines[0]!.k, 'heading'); assert.ok(was.lines.some((l) => l.runs?.some((r) => r.b)), JSON.stringify(was.lines).slice(0, 600)); assert.ok(!acts(x).some((a) => /^(Style|Bold|Italic|Link)$/.test(a.label)), 'its bold is the app’s own');
  const lines = [{ k: 'heading', runs: [{ t: 'Said again' }] }, { k: 'text', runs: [{ t: 'It’s the ' }, { t: 'valve', b: true }, { t: ' & <b>not</b> the pump\nas we thought' }] }, { k: 'bullet', runs: [{ t: 'Ring them' }] }, { k: 'bullet', deep: 1, runs: [{ t: 'before nine', i: true }] }, { k: 'bullet', runs: [{ t: 'Pay' }] }, { k: 'number', runs: [{ t: 'One' }] }, { k: 'quote', runs: [{ t: 'Never again' }] }, { k: 'text', runs: [{ t: 'their page', href: 'https://alder.example/a?b=1' }, { t: ' and ' }, { t: 'a trick' }] }];
  const sent = structuredClone(lines) as { runs: { t: string; href?: string }[] }[]; sent.at(-1)!.runs.at(-1)!.href = 'javascript:alert(1)'; await press(at, was.id, JSON.stringify(sent));
  const now = await paper(at, (y) => writes(y)?.lines[0]?.runs?.[0]?.t === 'Said again'); assert.deepEqual(writes(now)!.lines.map((l) => ({ ...l, runs: l.runs!.map((r) => ({ ...r })) })), [...lines.slice(0, -1), { k: 'text', runs: [{ t: 'their page', href: 'https://alder.example/a?b=1' }, { t: ' and a trick' }] }]);
  await p.getByText('Saved', { exact: true }).first().waitFor({ state: 'attached' }); await go(at); assert.equal(writes(await paper(at, (y) => !!writes(y)))!.lines[1]!.runs!.map((r) => r.t).join(''), 'It’s the valve & <b>not</b> the pump\nas we thought'); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('an email’s written in the app: who to, what about and what it says', { timeout: 60_000 }, async () => {
  const at = '/mail/new'; await go(at); const x = await paper(at, (y) => !!writes(y) && !!people(y)), to = people(x)!; assert.equal(to.label, 'To'); await press(at, to.id, 'to'); const some = await paper(at, (y) => !!people(y)?.options.length), one = people(some)!.options[0]!; await press(at, one.id); await paper(at, (y) => people(y)!.items.length === 1);
  await press(at, to.id, 'someone@reyes.example'); await press(at, `${to.id}:enter`); const two = await paper(at, (y) => people(y)!.items.length === 2); await press(at, people(two)!.items[0]!.id); assert.equal(people(await paper(at, (y) => people(y)!.items.length === 1))!.items[0]!.label, 'someone@reyes.example');
  const about = all(x.parts).find((q) => q.k === 'input')!; await press(at, about.id, 'Saturday'); await press(at, writes(x)!.id, JSON.stringify([{ k: 'text', runs: [{ t: 'Shall we ' }, { t: 'ride', b: true }, { t: '?' }] }])); const full = await paper(at, (y) => all(y.parts).some((q) => q.k === 'input' && q.value === 'Saturday') && writes(y)?.lines[0]?.runs?.length === 3); assert.ok(acts(full).some((a) => a.label === 'Send' && !a.off), JSON.stringify(acts(full))); assert.ok(!acts(full).some((a) => a.label === 'Text style'));
  await press(at, named(full, 'More').id); assert.ok((await paper(OVER, (y) => !!y.menu)).parts.length); await press(OVER, 'close');
});
