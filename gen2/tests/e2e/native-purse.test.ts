// Money's inner pages and its sheets in an iPhone app that draws them (can.native 14): each is told a paper, and never that there's none, what's pressed on them is done, and what's opened from them is a sheet of the app's own shapes.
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
  p = await c.maya.device.context.newPage(); await p.addInitScript(standIn); await opens(); }, { timeout: 170_000 });
/** Afresh, with no sheet left open by what was tried before. */
const opens = async () => { await p.goto('/'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.waitForFunction(() => nearTold.some((x) => typeof x !== 'string' && x.at === '/')); };
after(async () => { await b?.close(); await s?.stop(); });

const goes = (url: string) => p.evaluate((url) => { nearTold.length = 0; dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'go', url } })); }, url), press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => { dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'press', at, id, ...(value === undefined ? {} : { value }) } })); }, [at, id, value] as const);
/** What it's last told of that address, once there's a part of this kind on it. */
async function told(at: string, k: string): Promise<Paper> {
  const has = ([at, k]: readonly [string, string]) => nearTold.some((x) => typeof x !== 'string' && x.at === at && !x.waiting && x.parts.some((q) => q.k === k)); try { await p.waitForFunction(has, [at, k] as const, { timeout: 40_000 }); } catch { assert.fail(`${at} never had a ${k}: ${JSON.stringify(await p.evaluate((at) => ({ told: nearTold.map((x) => typeof x === 'string' ? x : `${x.at} ${x.title}`), sheets: [...document.querySelectorAll('[role="dialog"], dialog')].map((d) => d.textContent?.slice(0, 200)), last: nearTold.filter((x) => typeof x !== 'string' && x.at === at).at(-1) ?? null }), at)).slice(0, 2500)}`); }
  return p.evaluate(([at, k]) => nearTold.filter((x): x is Paper => typeof x !== 'string' && x.at === at && x.parts.some((q) => q.k === k)).at(-1)!, [at, k] as const);
}
const none = async (at: string) => assert.ok(!(await p.evaluate(() => nearTold)).includes(at), `it was told there’s no page at ${at}`), day = (n: number) => addDays(dayAt('Europe/London', Date.now()), n);
const last = (at: string) => p.evaluate((at) => nearTold.filter((x): x is Paper => typeof x !== 'string' && x.at === at).at(-1)!, at), words = async (at: string, re: RegExp) => { for (let i = 0; i < 100; i++) { const x = await last(at); if (x && re.test(JSON.stringify(x))) return x; await p.waitForTimeout(150); } assert.fail(`${at} never said ${re}: ${JSON.stringify(await last(at)).slice(0, 1500)}`); };
const shut = async () => { await press('/~over', 'close'); await p.waitForFunction(() => !document.querySelector('dialog[open]'), undefined, { timeout: 10_000 }); await p.evaluate(() => { nearTold.length = 0; }); };
let net = '', film = '', bank = '';
test('bills, what’s taken by itself and accounts are pages of the app’s own', { timeout: 150_000 }, async () => {
  const money = (title: string, data: object, space = 'me') => c.maya.make({ type: 'money', title, space, data: { currency: 'GBP', ...data } } as never); net = (await money('Northside Broadband', { kind: 'bill', amount: -1800, due: day(1), payee: 'Northside Broadband', split: [c.maya.account, c.tom.account] }, c.ids.home)).id; film = (await money('Film club', { kind: 'subscription', amount: -799, due: day(3), payee: 'Film club', repeat: { every: 'month', interval: 1 } })).id; bank = (await money('Holiday pot', { kind: 'account', amount: 120000 })).id; await opens();
  await goes('/money/bills'); const bills = await words('/money/bills', /Northside Broadband/); assert.equal(bills.title, 'Bills'); assert.equal(bills.up?.href, '/money'); assert.doesNotMatch(JSON.stringify(bills), /whole=1/); await none('/money/bills');
  await goes('/money/subscriptions'); const subs = await words('/money/subscriptions', /Film club/); assert.ok(subs.parts.some((x) => x.k === 'purseTop')); await none('/money/subscriptions'); await goes('/money/accounts'); await words('/money/accounts', /Holiday pot/); await none('/money/accounts');
});
test('in and out has its months, and where it goes is a page', { timeout: 120_000 }, async () => {
  for (const [title, amount, on] of [['Harbour Studio', 148000, day(0)], ['Hollin Lettings', -42000, day(0)], ['Fell Hundred', -3500, day(-40)]] as const) await c.maya.make({ type: 'money', title, space: 'me', allDay: on, data: { kind: 'payment', amount, currency: 'GBP', payee: title, account: 'Current account' } } as never);
  await opens(); await goes('/money/payments'); const x = await told('/money/payments', 'purseMonths'), months = x.parts.find((q) => q.k === 'purseMonths')!; assert.ok(months.k === 'purseMonths' && months.stops.length >= 4 && months.rest === day(0).slice(0, 7)); await none('/money/payments'); await words('/money/payments', /Hollin Lettings/);
  await goes('/money/spent'); await p.waitForFunction(() => nearTold.some((x) => typeof x !== 'string' && x.at === '/money/spent' && !x.waiting && x.parts.length > 0), undefined, { timeout: 25_000 }); await none('/money/spent'); await goes('/money/spent/food'); await p.waitForFunction(() => nearTold.some((x) => typeof x !== 'string' && x.at === '/money/spent/food' && !x.waiting && x.parts.length > 0), undefined, { timeout: 25_000 }); await none('/money/spent/food');
});
test('a bill’s own sheet: the line between two is kept where it’s let go, and even is even', { timeout: 150_000 }, async () => {
  await opens(); await goes('/money/bills'); await words('/money/bills', /Northside Broadband/); await press('/money/bills', `open:${net}`); const sheet = await told('/~over', 'purseBill'), bill = sheet.parts.find((x) => x.k === 'purseBill')!; assert.ok(bill.k === 'purseBill'); assert.equal(sheet.shape, 'f'); assert.equal(sheet.title, 'Northside Broadband'); assert.equal(bill.value, '£18'); const hand = bill.split!.hand!; assert.equal(hand.rest, '900'); assert.equal(bill.split!.people[0]!.name, 'You');
  await press('/~over', hand.press, '1200'); await words('/~over', /"rest":"1200"/); const split = async () => (await c.maya.ok('items.get', `/v2/items/${net}`) as unknown as { item: { data: { shares?: { id: string; amount?: number }[] } } }).item.data.shares; for (let i = 0; i < 40 && !await split(); i++) await p.waitForTimeout(250); assert.deepEqual((await split())!.map((x) => x.amount).sort(), [1200, 600].sort());
  await press('/~over', hand.press, '900'); await words('/~over', /"rest":"900"/); for (let i = 0; i < 40 && await split(); i++) await p.waitForTimeout(250); assert.ok(!await split()); await press('/~over', hand.press, 'nonsense'); await press('/~over', 'who'); const who = await words('/~over', /"title":"Who shares it\?"/); assert.equal(who.shape, 'p'); await shut();
});
test('changing it, adding one and reading a statement are sheets of the app’s shapes', { timeout: 150_000 }, async () => {
  await opens(); await goes('/money/accounts'); await words('/money/accounts', /Holiday pot/); await press('/money/accounts', `open:${bank}`); await told('/~over', 'purseBill'); await press('/~over', 'change'); const form = await told('/~over', 'input'); assert.equal(form.shape, 'f'); assert.equal(form.title, 'Change this account'); await shut();
  for (const [id, title] of [['add:payment', /Add a payment/], ['add:account', /Add an account/], ['add:bill', /"k":"input"/]] as const) { await press('/money/accounts', id); await words('/~over', title); await shut(); }
  await press('/money/accounts', 'statement'); const read = await words('/~over', /Read a statement/); assert.equal(read.shape, 'd'); assert.match(JSON.stringify(read), /Choose a file/); await shut();
});
test('paid from its sheet it goes under Paid, and then there’s what they owe each other', { timeout: 150_000 }, async () => {
  await opens(); await goes('/money/bills'); await words('/money/bills', /Northside Broadband/); await press('/money/bills', `open:${net}`); await told('/~over', 'purseBill'); await press('/~over', 'pay'); await p.waitForFunction(() => !document.querySelector('dialog[open]'), undefined, { timeout: 10_000 });
  const after = await words('/money/bills', /"title":"Paid"/), paid = after.parts.find((x) => x.id === 'paid'); assert.ok(paid?.k === 'list' && paid.rows.some((r) => r.id === `paid:${net}`)); const two = await words('/money/bills', /"title":"Between you"/), us = two.parts.find((x) => x.id === 'between')!; assert.ok(us.k === 'list' && /owes you/.test(us.rows[0]!.title)); await press('/money/bills', us.rows[0]!.press!); const sheet = await words('/~over', /Settled up/); assert.equal(sheet.shape, 'c'); await shut();
});
test('a line of Money’s front opens its sheet, and never the web’s page', { timeout: 120_000 }, async () => { await opens(); await goes('/money'); const front = await words('/money', /Film club/); assert.doesNotMatch(JSON.stringify(front), /whole=1/); await press('/money', `open:${film}`); const s = await told('/~over', 'purseBill'); assert.equal(s.title, 'Film club'); await shut(); });
