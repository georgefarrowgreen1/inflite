// Investments, Dividends, Looking ahead and the ISA in an iPhone app that has the rebuilt pages (can.native 14), with the invented market in tools/older/prices.mjs where the internet is: each is told as one of its own, each sheet is the app's, nothing leads to the
// web's own page, and with Money hidden no amount is told at all. An app from before is told there's none, as it was.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { Response as Said } from 'miniflare';
import type { Browser, Page } from 'playwright'; import type { NewItem } from '@inflite/contract'; import { MOST, type Paper, type Part, type Row } from '../../app/src/native/paper.ts';
import { addDays } from '../../app/src/parts/words.ts'; import { launch } from '../../tools/browser.mjs'; import { market } from '../../tools/older/prices.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

declare global { var heldTold: (Paper | string)[]; var heldHad: Record<string, Paper> }
const OVER = '/~over', standIn = (native: number) => {
  const hello = { v: 1, app: { version: '3.90.0', build: '40.1' }, ios: '27.0', can: { health: false, model: 'cannot', native }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>; globalThis.heldTold = []; globalThis.heldHad = {};
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path?: string; paper?: Paper; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.paper') heldTold.push(m.paper!); if (m.do === 'native.none') heldTold.push(m.path!); if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene, p: Page, hvl = ''; const m = market({ open: true });
before(async () => {
  s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => { const x = m.answer(u.href); return x ? new Said(x.text, { status: x.status, headers: { 'content-type': x.type } }) : outside(u); } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); const ago = (n: number) => addDays(c.today, -n);
  const make = (title: string, data: object) => c.maya.make({ type: 'money', title, data: { kind: 'holding', amount: 0, currency: 'GBP', quoted: 'GBP', ...data } } as NewItem);
  hvl = (await make('Harbour & Vale', { symbol: 'HVL.L', units: 120, trades: [{ id: 'one', on: ago(590), units: 80, price: 4.97 }, { id: 'two', on: ago(19), units: 40, price: 8.62 }], held: 'isa' })).id; await make('Oakmere Global Shares', { symbol: 'OAK.L', units: 60, each: 71.2 }); await make('Northern Lights', { symbol: 'NLT.L', units: 30, each: 9.1, since: ago(400), held: 'gia' });
  await c.maya.make({ type: 'money', title: 'Maplewood Foods', data: { kind: 'watch', amount: 0, currency: 'GBP', symbol: 'MPLW', quoted: 'USD' } } as NewItem); p = await opens(14);
}, { timeout: 200_000 });
after(async () => { await b?.close(); await s?.stop(); });

async function opens(native: number): Promise<Page> { const page = await c.maya.device.context.newPage(); await page.addInitScript(standIn, native); await page.goto('/'); await page.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await page.waitForFunction(() => heldTold.some((x) => typeof x !== 'string' && x.at === '/')); return page; }
const says = (detail: object, page = p) => page.evaluate((d) => { dispatchEvent(new CustomEvent('inflite:native', { detail: d })); }, detail), /** What's been told till now is put by: a page is told once for as long as it's the same (native/cover.ts). */
  afresh = () => p.evaluate(() => { for (const x of heldTold) if (typeof x === 'string') delete heldHad[x]; else if (!x.waiting && x.parts.length) heldHad[x.at] = x; heldTold.length = 0; });
/** What it's last told of `at`, once what's said of it has all of `has` in it. */
async function told(at: string, ...has: string[]): Promise<Paper> {
  await p.waitForFunction(([to, all]) => { const x = heldTold.filter((q): q is Paper => typeof q !== 'string' && q.at === to).at(-1) ?? (location.pathname === to ? heldHad[to as string] : undefined), t = JSON.stringify(x ?? ''); return !!x && !x.waiting && x.parts.length > 0 && (all as string[]).every((w) => t.includes(w)); }, [at, has] as const, { timeout: 20_000 }).catch(async (e: unknown) => { throw new Error(`${at}: ${JSON.stringify(await p.evaluate(() => heldTold)).slice(-1500)}`, { cause: e }); });
  const x = await p.evaluate((to) => heldTold.filter((q): q is Paper => typeof q !== 'string' && q.at === to).at(-1) ?? heldHad[to]!, at); assert.ok(JSON.stringify(x).length < MOST); assert.doesNotMatch(JSON.stringify(x), /whole=1|"tile":|undefined|\[object|\bNaN\b/); return x;
}
const goes = async (at: string, ...has: string[]) => { await afresh(); await says({ t: 'go', url: at }); const x = await told(at, ...has); assert.deepEqual(await p.evaluate(() => heldTold.filter((q) => typeof q === 'string')), [], at); assert.ok(x.up?.href, 'there’s a way back'); assert.deepEqual(c.maya.device.errors.splice(0), []); return x; };
const press = (at: string, id: string, value?: string) => says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) });
/** The sheet a press opens, as the app's told it, and shut again. */
async function sheet(at: string, id: string, shape: string | undefined, title: RegExp, ...has: string[]): Promise<Paper> { await afresh(); await press(at, id); const x = await told(OVER, ...has); assert.match(x.title, title); assert.equal(x.shape, shape, `${x.title}: ${JSON.stringify(x.parts.map((q) => q.k))}`); await afresh(); await press(OVER, 'close'); await p.waitForFunction((to) => heldTold.some((q) => q === to), OVER, { timeout: 15_000 }); return x; }
const part = <T = Part,>(x: Paper, id: string) => x.parts.find((q) => q.id === id) as T | undefined, rows = (x: Paper, id: string): Row[] => part<Extract<Part, { k: 'list' }>>(x, id)?.rows ?? [], lead = (x: Paper, id: string) => part<{ k: string; mark: string; lead: { value: string; text: string } }>(x, id)!;

test('each page is the app’s own, with what the web’s says', { timeout: 200_000 }, async () => {
  const held = await goes('/money/held', '"mark":"curve"', 'Harbour & Vale'), d = lead(held, 'worth'), its = rows(held, 'held'); assert.match(d.lead.value, /^£[\d,.]+$/); assert.match(d.lead.text, /Priced at \d\d:\d\d$/); assert.equal(its.length >= 3, true); assert.ok(its.every((r) => /^\/money\/(held\/|company\?)/.test(r.href!))); assert.ok(rows(held, 'watching').some((r) => r.title === 'Maplewood Foods')); assert.deepEqual(rows(held, 'doors').map((r) => r.href), ['/money/income', '/money/ahead', '/money/isa']); assert.ok(rows(held, 'undated').length);
  await press('/money/held', 'beside', 'ISF.L'); await told('/money/held', '"unit":"per cent"'); await press('/money/held', 'beside', 'none'); await press('/money/held', 'by:own'); await told('/money/held', '"id":"reorder"'); await press('/money/held', 'reorder'); const order = part<{ items: { id: string }[] }>(await told('/money/held', '"nearOrder"'), 'move')!.items; await press('/money/held', 'move', `${order.at(-1)!.id}:0`); await p.waitForFunction((id) => { const x = heldTold.filter((q): q is Paper => typeof q !== 'string' && q.at === '/money/held').at(-1); return (x?.parts.find((q) => q.id === 'move') as { items: { id: string }[] } | undefined)?.items[0]?.id === id; }, order.at(-1)!.id, { timeout: 15_000 });
  const income = await goes('/money/income', '"id":"payers"', '"mark":"bars"'); assert.match(lead(income, 'coming').lead.value, /^About £\d/); await press('/money/income', 'side', 'paid'); const paid = await told('/money/income/paid', 'worked out from what you held'); assert.equal(lead(paid, 'paid').k, 'deep'); assert.ok(rows(paid, 'got').length); await press('/money/income/paid', 'side', 'tax'); const tax = await told('/money/income/tax', 'This is worked out'); assert.match(lead(tax, 'tax').lead.text, /dividend allowance/);
  const last = tax.acts![0]!.acts!.at(-1)!; await press('/money/income/tax', last.id); await told(`/money/income/tax/${last.id.slice(5)}`, 'This is worked out');
  const ahead = await goes('/money/ahead', '"mark":"dots"'); assert.match(lead(ahead, 'ahead').lead.value, /^About /); await press('/money/ahead', 'growth', '6.5'); await told('/money/ahead', '6.5%'); await press('/money/ahead', 'reinvest', 'out'); await told('/money/ahead', 'Taken out, they come to');
  await goes('/money/isa', '"id":"add"');
});
test('each sheet is the app’s, in the shape that suits it', { timeout: 200_000 }, async () => {
  await goes('/money/held', '"mark":"curve"', 'undated'); await sheet('/money/held', 'follow', 'i', /^Follow something$/); await sheet('/money/held', 'here:0', 'i', /^Add an investment$/);
  await sheet('/money/held', 'undated', 'c', /^When you bought them$/);
  const at = `/money/held/${hvl}`; await goes(at, 'Harbour & Vale', 'trade:one'); for (const [id, shape] of [['buy', 'f'], ['sell', 'f'], ['trade:one', 'f'], ['alert', 'f'], ['change', 'f']] as const) await sheet(at, id, shape, /./); await sheet(at, 'history', undefined, /^Its history$/);
  await goes('/money/ahead', '"mark":"dots"'); await sheet('/money/ahead', 'goal', 'f', /goal/i); await sheet('/money/ahead', 'adding', 'f', /^Added each month$/);
  await goes('/money/isa', '"id":"add"'); await sheet('/money/isa', 'add', 'f', /^Add a payment in$/);
});
test('with Money hidden no amount is told of any of them, and an app from before is told there’s none', { timeout: 200_000 }, async () => {
  const me = await c.maya.ok('me.get', '/v2/me'); await c.maya.ok('me.change', '/v2/me', { method: 'PATCH', body: { day: { ...me.day, off: [...(me.day?.off ?? []), 'money'] } } }); await p.reload(); await p.waitForFunction(() => globalThis.hands?.data.me.value?.day?.off?.includes('money')); await p.waitForFunction(() => heldTold.some((x) => typeof x !== 'string'));
  for (const at of ['/money/held', '/money/income', '/money/income/paid', '/money/income/tax', '/money/ahead', `/money/held/${hvl}`]) { const x = await goes(at, '•••'); await p.waitForTimeout(600); const all = JSON.stringify(await p.evaluate((to) => [heldHad[to], ...heldTold.filter((q) => typeof q !== 'string' && q.at === to)], at)); assert.doesNotMatch(all, /[£$€]\s?\d/, `${at}: ${all.match(/.{60}[£$€]\s?\d.{20}/)?.[0]}`); assert.ok(x.title); }
  const old = await opens(13); await old.evaluate(() => { heldTold.length = 0; }); await says({ t: 'go', url: '/money/income' }, old); await old.waitForFunction(() => heldTold.some((x) => x === '/money/income' || typeof x !== 'string' && x.at === '/money/income'), undefined, { timeout: 20_000 }); assert.ok(!JSON.stringify(await old.evaluate(() => heldTold)).includes('"deep"'));
});
