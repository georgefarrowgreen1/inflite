// Someone's investments and savings, read from a running first generation's own Markets, and what goes back there. It's only run when told where:
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/markets-gen1.test.ts
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { request } from 'node:http';
import type { ItemOf } from '@inflite/contract'; import type { Browser } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { device, type Device } from './people.ts'; import { gen1Of, signInThere, stack, type Stack } from './stack.ts';
import type {} from './hands.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null;
type Cash = ItemOf<'money'>; interface There { holdings: { symbol: string; name: string; qty: number; cost: number | null; buys: number }[]; cash: { id: string; amount: number; rate: number }[]; isa: { year: string } }

let s: Stack, b: Browser, d: Device;
before(async () => { if (g) [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: folder, vars: { identity: { OWNER_GEN1: g.admin.id }, /* (investments while they still live there, and go both ways) */ live: { MOVES: '' } } }), launch()]); }, { timeout: 120_000 });
/** Its Markets as it was found, for a second go and for whoever's next (all but the ISA, which can't be unsaid). */
const tidy = async () => { for (const x of ['holding?s=AAPL', 'holding?s=TSCO.L', `cash?id=${JAR}`]) await there(x, 'DELETE'); await there('holding', 'PUT', SHARES); await there('alert', 'PUT', { symbol: 'RR.L', on: false }); await there('holding', 'PUT', { symbol: 'RR.L', qty: 120, cost: 5.12 }); };
after(async () => { await b?.close(); await s?.stop(); if (g) await tidy(); });
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>): Promise<T> => { for (let i = 0; i < 120; i++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`never happened: ${what}`); };
/** Its Markets, asked as its own page asks. */
const there = (path: string, method = 'GET', body?: object) => new Promise<There>((done, fail) => {
  const host = new URL(g!.hub).host, q = request({ host: '127.0.0.1', port: g!.ports.front, path: `/api/markets/${path}`, method, agent: false, headers: { host, origin: `http://${host}`, 'content-type': 'application/json', cookie: g!.admin.cookie, 'cf-connecting-ip': g!.admin.ip, 'x-inflite': '1', 'x-inflite-owner': g!.admin.id } }, (r) => { let t = ''; r.setEncoding('utf8').on('data', (x: string) => { t += x; }).on('end', () => { if (r.statusCode === 200 || (method === 'DELETE' && r.statusCode === 404)) done(JSON.parse(t) as There); else fail(new Error(`${method} ${path}: ${r.statusCode} ${t.slice(0, 200)}`)); }); }); q.on('error', fail).end(body && JSON.stringify(body)); });
const noon = (ago: number) => { const t = new Date(Date.now() - ago * 864e5); return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), 12); }, dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
const JAR = '0a1b2c3d-0a1b-4c2d-8e3f-0a1b2c3d4e5f', SHARES = { symbol: 'AAPL', qty: 8, cost: 189.2, since: noon(200) };
const items = () => d.page.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'money' } })).items as unknown[]) as Promise<Cash[]>, by = async (symbol: string) => (await items()).find((i) => i.data.symbol === symbol)!;
const change = (i: Cash, body: object) => d.page.evaluate(async ([id, version, body]) => { await hands.data.call('items.change', { params: { id }, body: { version, ...body } as never }); }, [i.id, i.version, body] as const);
/** Read again from the source, and finished. */
const again = async () => { const at = () => d.page.evaluate(async () => (await hands.data.call('connections.list')).connections.find((c) => c.id === 'gen1-markets')?.lastSync), was = await at(); await new Promise((r) => setTimeout(r, 1100)); await d.page.evaluate(async () => { await hands.data.call('connections.set', { params: { id: 'gen1-markets' }, body: { sync: true } }); }); await until('it’s read again', async () => (await at()) !== was); };

test('what’s held, followed, bought, sold and saved in the older Markets comes across as it is there', { skip, timeout: 170_000 }, async () => {
  await tidy(); await there('buy', 'POST', { symbol: 'AAPL', qty: 2, price: 200, at: noon(10) });
  await there('holding', 'PUT', { symbol: 'TSCO.L', qty: 0 }); await there('buy', 'POST', { symbol: 'TSCO.L', qty: 5, price: 3, at: noon(30) }); await there('buy', 'POST', { symbol: 'TSCO.L', qty: 5, at: noon(20), sold: true });
  await there('alert', 'PUT', { symbol: 'RR.L', on: true, pct: 5 }); await there('isa', 'PUT', { paid: 4000.5 }); await there('cash', 'PUT', { id: JAR, name: 'Rainy day', amount: 1200.5, rate: 4.25, tier: { limit: 1000, rate: 1.1 }, payout: { date: '2027-01-31', repeat: 'monthly', monthEnd: true }, account: 'isa' });
  d = await device(b, s); await d.context.addCookies([{ name: 'account', value: await signInThere(g!), url: s.url }]); await d.page.evaluate(async () => { await hands.session.carryOn(); });
  await until('their money arrives', async () => (await items()).some((i) => i.data.kind === 'isa')); const me = await d.page.evaluate(async () => (await hands.data.call('me.get')).account), rr = await by('RR.L'), apple = await by('AAPL'), tesco = await by('TSCO.L'), nvidia = await by('NVDA');
  assert.deepEqual([rr.source, rr.data.kind, rr.data.units, rr.data.each, rr.data.cost, rr.data.quoted, rr.data.held, rr.data.trades, rr.data.alerts], ['gen1-markets', 'holding', 120, 5.12, 61440, 'GBP', 'isa', undefined, [{ id: me, pct: 5 }]]); assert.ok(rr.data.since && rr.data.amount > 0);
  assert.deepEqual([apple.data.units, apple.data.each, apple.data.quoted, apple.data.cost, apple.data.trades!.map((t) => [t.on, t.units, t.price])], [10, 191.36, 'USD', undefined, [[dayOf(noon(200)), 8, 189.2], [dayOf(noon(10)), 2, 200]]], 'what there was before the first buy is one of them');
  assert.deepEqual([tesco.data.kind, tesco.data.units, tesco.data.amount, tesco.data.trades!.map((t) => [t.units, t.price])], ['holding', 0, 0, [[5, 3], [-5, undefined]]]); assert.deepEqual([nvidia.data.kind, nvidia.data.amount, nvidia.data.quoted, nvidia.data.units], ['watch', 0, 'USD', undefined]);
  const all = await items(), jar = all.find((i) => i.title === 'Rainy day')!, isa = all.find((i) => i.data.kind === 'isa')!, { year } = (await there('me')).isa; assert.deepEqual([jar.data.amount, jar.data.held, jar.data.interest], [120050, 'isa', { rate: 4.25, above: { limit: 100000, rate: 1.1 }, paid: { on: '2027-01-31', every: 'month', end: true } }]); assert.deepEqual([isa.title, isa.allDay, isa.data.amount], [`Paid into your ISA, ${year} so far`, `${year.slice(0, 4)}-04-06`, 400050]);
  const seen = JSON.stringify(all.map((i) => [i.id, i.version]).sort()); await again(); assert.equal(JSON.stringify((await items()).map((i) => [i.id, i.version]).sort()), seen, 'read again, nothing’s new and nothing’s there twice');
});
test('none left of one held is none there too, and never takes it away; and it can be put back', { skip, timeout: 120_000 }, async () => {
  const held = async () => (await there('me')).holdings.find((h) => h.symbol === 'RR.L'), is = (qty: number, cost: number | null) => until(`${qty} there`, async () => { const h = await held(); return h && h.qty === qty && h.cost === cost; }), rr = await by('RR.L'), was = (await held())!;
  const to = async (data: object) => d.page.evaluate(async ([id, version, data]) => (await hands.data.call('items.change', { params: { id }, body: { version, data } as never })).journal, [rr.id, (await by('RR.L')).version, data] as const);
  const none = await to({ units: 0 }); await is(0, null); assert.equal((await by('RR.L')).source, 'gen1-markets'); await d.page.evaluate(async (id) => { await hands.data.call('journal.undo', { params: { id } }); }, none); await is(was.qty, was.cost);
  await to({ units: 0 }); await is(0, null); await again(); assert.equal((await by('RR.L')).id, rr.id, 'read again, it’s the same one'); await to({ kind: 'holding', units: was.qty, each: was.cost, quoted: 'GBP' }); await is(was.qty, was.cost); await again(); const { data, id } = await by('RR.L'); assert.deepEqual([id, data.kind, data.units, data.each], [rr.id, 'holding', was.qty, was.cost]);
});
test('what the older Markets can take goes there, and what it can’t is put back here', { skip, timeout: 120_000 }, async () => {
  const held = async (symbol: string) => (await there('me')).holdings.find((h) => h.symbol === symbol)!, rr = await by('RR.L'), { name } = await held('RR.L');
  await change(rr, { data: { units: 130, each: 5.5 } }); await until('it’s changed there', async () => { const h = await held('RR.L'); return h.qty === 130 && h.cost === 5.5; });
  await change(await by('RR.L'), { title: 'Mine' }); await until('its name is put back', async () => (await by('RR.L')).title === rr.title); assert.equal((await held('RR.L')).name, name);
  const apple = await by('AAPL'); await change(apple, { data: { trades: [...apple.data.trades!, { id: 'mine', on: dayOf(noon(1)), units: 5, price: 210 }] } }); await until('that buy is put back', async () => (await by('AAPL')).data.trades!.length === 2); assert.deepEqual([(await held('AAPL')).qty, (await held('AAPL')).buys, (await by('AAPL')).data.units], [10, 2, 10]);
  const jar = (await items()).find((i) => i.title === 'Rainy day')!; await change(jar, { data: { amount: 130000 } }); await until('the balance is changed there', async () => (await there('me')).cash.some((c) => c.amount === 1300 && c.rate === 4.25));
  assert.deepEqual(d.errors, []);
});
