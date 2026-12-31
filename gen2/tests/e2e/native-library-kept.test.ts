// Library's front page as the iPhone app keeps it to open on (app/src/native/rooms.tsx, keep.ts): by the real web page, for a real household with mail, bills, a trip and a sealed note in it, to a
// pretend app that keeps what it's given. The names of their notes, lists and files are on it, and there with no connection; nothing else of what the page itself says is.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE, device, join } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

interface Shelf { /** what it opened on, before the web page had said a thing */ on: Record<string, string>; /** what the page itself says now */ said: Record<string, string>; kept(): Record<string, string> }
declare global { var shelfOf: Shelf }
const keeper = () => {
  if (top !== self || !/^http/.test(location.protocol)) return; const kept = () => JSON.parse(localStorage.getItem('pretend.shelf') ?? '{}') as Record<string, string>, g: Shelf = globalThis.shelfOf = { on: kept(), said: {}, kept };
  const hello = { v: 1, app: { version: '3.79.1', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 11, keeps: true }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; paper?: Paper; till?: string; id?: string; account?: string | null; expires?: string }) => {
    if (m.do === 'native.paper') g.said[m.paper!.at] = JSON.stringify(m.paper); if (m.do === 'native.keep' && Date.parse(m.till!) > Date.now()) localStorage.setItem('pretend.shelf', JSON.stringify({ ...kept(), [m.paper!.at]: JSON.stringify(m.paper) }));
    if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires }; return ['hello', 'native.use', 'token.set'].includes(m.do) ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene;
before(async () => { s = await stack({ entry: 'tests/e2e/hands.ts', outside, vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); await c.maya.device.context.addInitScript(keeper); }, { timeout: 118_000 });
after(async () => { await b?.close(); await s?.stop(); });

/** By something that has to be on the page itself. None of it's to be kept. */
const NOT = { letter: 'Alder Dental', bill: 'Water bill', sum: '£42.10', list: 'Rain jackets', left: '6 left', trip: 'Lisbon trip', words: 'What he said', sealed: 'Sealed note', runs: 'Expire', picture: '"pic"', route: 'loop', secret: 'Present ideas' };
const NAMES = ['Packing list', 'Shopping', 'Boiler engineer', 'Boiler warranty', 'View from Box Hill.jpg'];
test('the names of what they’ve kept are there with no connection, and nothing of their mail, money, trips or what’s in anything', { timeout: 90_000 }, async () => {
  const { context, errors } = c.maya.device; let p = c.maya.device.page; await p.goto('/library'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await p.waitForFunction((all) => all.every((x) => shelfOf.said['/library']?.includes(x)), [NOT.letter, NOT.bill, NOT.list, NOT.trip, NOT.picture], { timeout: 30_000 }); await p.waitForFunction((all) => all.every((x) => shelfOf.kept()['/library']?.includes(x)), [...NAMES, '"detail":"Today"'], { timeout: 30_000 }); await p.waitForTimeout(3500);
  const said = await p.evaluate(() => shelfOf.said['/library']!), text = await p.evaluate(() => shelfOf.kept()['/library']!), kept = JSON.parse(text) as Paper; for (const [k, x] of Object.entries(NOT)) assert.ok(!text.includes(x), `${k}: ${text}`); assert.deepEqual(Object.entries(NOT).filter(([k, x]) => !['sealed', 'secret', 'route'].includes(k) && !said.includes(x)), [], 'the page itself says them'); assert.match(said, /Sealed note|Present ideas/); assert.doesNotMatch(text, /£|fresh|ealed|th_|tick|@/);
  assert.equal(kept.title, 'Library'); assert.deepEqual(kept.parts.map((x) => x.id).filter((x) => x !== 'top').toSorted(), ['files', 'jump', 'lists', 'notes', 'rest']); assert.ok(kept.parts[0]!.k === 'jump'); assert.deepEqual(kept.parts[0]!.items.map((j) => j.id).slice(3), ['mail', 'money', 'trips']);
  // opened again with no connection: it's there before the page has said a thing, and what the page then says is as whole as ever
  await p.close(); await context.setOffline(true); p = await context.newPage(); await p.goto('/library'); const on = await p.evaluate(() => shelfOf.on['/library'] ?? ''); for (const x of NAMES) assert.ok(on.includes(x), x); for (const [k, x] of Object.entries(NOT)) assert.ok(!on.includes(x), k); await p.waitForFunction((x) => shelfOf.said['/library']?.includes(x), NOT.trip, { timeout: 20_000 }); assert.deepEqual(errors.splice(0), []); await context.setOffline(false);
});
test('the last thing somebody has is removed, and its name goes from what’s kept', { timeout: 90_000 }, async () => {
  const d = await device(b, s, { ...PHONE }), q = d.page; await d.context.addInitScript(keeper); await join(d, await s.invite(), 'Ada Lind'); const id = await q.evaluate(async () => { const id = hands.data.newId('document'); await hands.data.items.make({ id, type: 'document', title: 'Tide tables', data: { kind: 'note', body: '<p>High at noon</p>' } } as never).saved; return id; });
  await q.goto('/library'); await q.waitForFunction(() => shelfOf.kept()['/library']?.includes('Tide tables'), undefined, { timeout: 30_000 }); assert.doesNotMatch(await q.evaluate(() => shelfOf.kept()['/library']!), /High at noon/); await q.evaluate((id) => hands.data.items.remove(id).saved, id);
  await q.waitForFunction(() => !shelfOf.kept()['/library']!.includes('Tide tables'), undefined, { timeout: 30_000 }); const kept = JSON.parse(await q.evaluate(() => shelfOf.kept()['/library']!)) as Paper; assert.deepEqual([kept.title, kept.parts.map((x) => x.id)], ['Library', ['jump', 'files', 'rest']]); assert.deepEqual(d.errors, []); await d.close();
});
