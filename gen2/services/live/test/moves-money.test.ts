// Investments moved here and taken back by live's clock, with the real core and the real connector, and the older Markets'
// stand-in. Stopped after any one ask, it goes on from there to the same end: nothing lost, nothing twice, and someone always
// told when a price is reached.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor, Call, ItemOf } from '@inflite/contract'; import { tester } from '@inflite/server/testing.ts';
import markets from '../../../connectors/gen1-markets.ts'; import { older } from '../../../tools/older/index.mjs'; import * as stand from '../../../tools/older/money.mjs'; import { handlers } from '../../core/src/handlers.ts'; import { envWith } from '../../core/test/scene.ts';
import { Stopped } from '../src/runtime.ts'; import { ME, browser, world } from './stand.ts'; import { differs, leaves } from '../src/moves/money.ts';

// (nothing here asks who really gives prices: to them there's nothing by any of these names)
globalThis.fetch = (async () => new Response(null, { status: 404 })) as typeof fetch;
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, M = 'gen1-markets', AAPL = 'Apple Inc.', RR = 'Rolls-Royce Holdings plc', NEST = 'Nestlé S.A.', OFF = 'The older InFlite goes on telling you about prices until notifications are on here.';
type Cash = ItemOf<'money'>; type Trade = NonNullable<Cash['data']['trades']>[number]; type Told = { on: number; off: boolean; wrap?: boolean };
const wait = () => new Promise<void>((f) => { setImmediate(f); }), day = (t: number) => new Date(t).toISOString().slice(0, 10);
async function moving(o: { moves?: string; who?: 'maya' | 'tom' | 'ada'; device?: boolean; role?: Actor['role'] } = {}) {
  mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-21T09:00:00Z') }); let n = 0, stopAt = Infinity, stopped = 0;
  const w = await world({ identity: { 'me.get': () => ({ ...ME }) } }), g = older({ money: stand }, { now: w.now }), env = envWith(), core = tester('core', handlers, env), s = g.state('money'), calls: string[] = [], journal: string[] = [], real = console.error;
  await g.order({ area: 'money', do: 'fill' }); const gen1 = await g.as(o.who ?? 'maya'), ada: Actor = { ...w.ada, role: o.role ?? 'member', gen1 }; w.actors.acc_ada = ada; w.env.MOVES = o.moves ?? 'money:all'; w.deps.connectors.push(markets);
  const clock = () => mock.timers.setTime(Math.max(Date.now(), w.now()));
  /** Everything that leaves the object goes through here. At the chosen one it's put away: what was asked was done, and nobody hears. */
  const tick = async <T>(v: () => T | Promise<T>): Promise<T> => { clock(); const out = await v(); await wait(); if (++n === stopAt) { stopped++; for (const r of (w.object('acc_ada').me as unknown as { runs: Set<{ stop: AbortController }> }).runs) r.stop.abort(); throw new Stopped(); } return out; };
  const x = {
    w, g, s, ada, calls, journal, /** a thing that happens as one of these is asked */ before: undefined as ((what: string) => void | Promise<void>) | undefined, count: () => n, stops: () => stopped, stopAt: (k: number) => { stopAt = n + k; },
    async pass(ms: number) { console.error = (l: string) => { journal.push(String(l)); }; try { await w.pass(ms); clock(); } finally { console.error = real; } }, visit: () => w.t.ok({ ...x.now(), via: 'system' }, 'live.sync').then(() => {}), now: () => w.actors.acc_ada!,
    async move() { return (await w.t.ok(x.now(), 'moves.list')).moves.find((m) => m.id === 'money')!; }, async part() { return (await x.move())?.parts[0]!; }, start: () => w.t.ok(x.now(), 'moves.start', { params: { id: 'money' }, body: {} }), back: () => w.t.ok(x.now(), 'moves.back', { params: { id: 'money' } }), say: (gone: 'keep' | 'remove', about?: string) => w.t.ok(x.now(), 'moves.answer', { params: { id: 'money', part: M }, body: { gone, ...about ? { about } : {} } }),
    async was() { return JSON.parse((await w.env.DB.prepare("SELECT was FROM moves WHERE area = 'money' AND account = 'acc_ada'").first<string>('was')) ?? '{}') as Record<string, any>; },
    async items() { return (await core.ok(ada, 'items.list', { query: { type: 'money', limit: 100 } })).items as Cash[]; }, async item(title: string) { const all = (await x.items()).filter((i) => i.title === title); assert.equal(all.length, 1, `one ${title}`); return all[0]!; },
    /** All of it, as someone would see it. */ async seen() { return (await x.items()).map((i) => { const { amount, ...d } = i.data; return JSON.stringify([i.title, i.source, i.ref, d.symbol ? null : amount, d.kind, d.units, d.each, d.held, d.since, d.interest, d.alerts, [...d.trades ?? []].sort((a, b) => a.id < b.id ? -1 : 1)]); }).sort(); },
    async edit(title: string, data: Partial<Cash['data']>) { clock(); const i = await x.item(title); return core.ok(ada, 'items.change', { params: { id: i.id }, body: { version: i.version, data } as never }); }, async buy(title: string, ...more: [string, number, number][]) { return x.edit(title, { trades: [...(await x.item(title)).data.trades ?? [], ...more.map(([id, units, price]): Trade => ({ id, on: day(w.now()), units, price }))] }); }, async drop(title: string) { const i = await x.item(title); return core.ok(ada, 'items.remove', { params: { id: i.id }, query: { version: i.version } }); },
    async lines() { return (await core.ok(ada, 'journal.list')).entries.map((e) => e.say); }, evening: async () => (await core.ok(ada, 'money.plan', { body: {} })).evening, core, db: env.DB,
    async there(method: string, path: string, body?: object) { clock(); const r = await g.fetch(`https://finance.inflite.example/api/markets/${path}`, { method, headers: { cookie: `account=${gen1.cookie}` }, body: body && JSON.stringify(body) }); assert.equal(r.status, 200, path); return await r.json() as any; }, /** what the older one tells them */ told: async (): Promise<Told> => { const r = await g.fetch('https://account.inflite.example/api/account/today/notify', { headers: { cookie: `account=${gen1.cookie}` } }), { on, off, wrap } = (await r.json() as { markets: Told }).markets; return { on, off, wrap }; },
    async on() { await w.t.ok(x.now(), 'push.on', { body: (await browser()).sub }); await w.t.settled(); },
  };
  w.env.CORE = { async call(c: Call) { return tick(async () => { calls.push(c.route); await x.before?.(c.route); const r = await core.call(c.actor, c.route as never, { params: c.params, query: c.query, body: c.body } as never); await core.settled(); return r; }); }, fetch: async () => { throw new Error('not asked here'); } } as never;
  w.env.GEN1 = { fetch: (r: Request | string, i?: RequestInit) => tick(async () => { const u = new URL(typeof r === 'string' ? r : r.url), what = `${i?.method ?? (typeof r === 'string' ? 'GET' : r.method)} ${u.pathname.split('/').at(-1)}`; calls.push(what); await x.before?.(what); return g.fetch(r as string, i); }) } as never;
  // (each write to live's own database counts too)
  const db = w.env.DB, run = <T extends object>(v: T): T => new Proxy(v, { get: (t, k) => { const f = (t as Record<string | symbol, unknown>)[k]; return k === 'bind' ? (...a: unknown[]) => run((f as (...a: unknown[]) => object).apply(t, a)) : k === 'run' ? (...a: unknown[]) => tick(() => (f as (...a: unknown[]) => unknown).apply(t, a)) : typeof f === 'function' ? f.bind(t) : f; } });
  w.env.DB = new Proxy(db, { get: (t, k) => k === 'prepare' ? (q: string) => run(t.prepare(q)) : k === 'batch' ? (all: D1PreparedStatement[]) => tick(() => t.batch(all)) : (t as unknown as Record<string | symbol, unknown>)[k] });
  if (o.device !== false) await x.on(); return x;
}
type Stage = Awaited<ReturnType<typeof moving>>;
const moved = async (o: Parameters<typeof moving>[0] = {}) => { const x = await moving(o); await x.visit(); await x.pass(MIN); const p = await x.part(); assert.deepEqual([p.state, p.needs], ['moved', undefined], JSON.stringify(p)); return x; }, gone = async (x: Stage) => { await x.back(); await x.pass(MIN); assert.equal((await x.move()).state, 'offered'); };
const again = async (x: Stage) => { await x.start(); await x.pass(MIN); return x.part(); };

test('it moves: both sides counted, the evening’s summary taken over, and the older one quiet for good', async () => {
  const x = await moved(), m = await x.move(), all = await x.items(); assert.deepEqual([m.canGoBack, m.parts[0]!.there, m.parts[0]!.here, m.parts[0]!.note, m.parts[0]!.name], [true, 8, 8, undefined, 'Investments']); assert.equal(all.length, 8); assert.ok(all.every((i) => i.source === 'inflite' && i.ref === undefined));
  assert.deepEqual((await x.lines()).filter((l) => /live in InFlite/.test(l)), ['Your investments live in InFlite now. 8 came across, with 5 buys and sales.']); assert.deepEqual(await x.told(), { on: 1, off: true, wrap: false }); assert.equal(await x.evening(), true); assert.equal((await x.core.ok(x.ada, 'money.plan', { body: {} })).amounts, undefined, 'being told there of how much it was isn’t a yes to amounts on a locked phone here'); assert.deepEqual((await x.was()).older, { alerts: true, wrap: true, on: 1 });
  assert.ok(x.calls.indexOf('money.plan') < x.calls.indexOf('PATCH notify'), 'ours is on before theirs is off'); assert.equal((await x.was()).evening, true); assert.deepEqual(x.journal, []);
  // (and nothing's done again, by the hour or by coming back)
  const before = await x.seen(), said = (await x.lines()).length; x.s.put('moved', 1.2); await x.pass(3 * HOUR); await x.visit(); await x.pass(MIN); assert.deepEqual(await x.seen(), before, 'a price that moves is no news'); assert.equal((await x.lines()).length, said); assert.equal(x.calls.filter((c) => c === 'PATCH notify').length, 1);
  await assert.rejects(x.w.t.ok(x.ada, 'connections.end', { params: { id: M } }), /Your investments live here now\. See Settings, From the older InFlite\./); await assert.rejects(x.w.t.ok(x.ada, 'connections.set', { params: { id: M }, body: { sync: true } }), /live here now/);
});
test('nothing is offered until it’s switched on, and then only to those it’s for', async () => {
  const x = await moving({ moves: '' }); await x.visit(); await x.pass(MIN); assert.equal(await x.move(), undefined); await assert.rejects(x.start(), /can’t be moved here yet/); x.w.env.MOVES = 'money:owner'; assert.equal(await x.move(), undefined);
  x.w.actors.acc_ada = { ...x.ada, role: 'owner' }; assert.equal((await x.move()).state, 'offered'); assert.equal((await again(x)).state, 'moved');
});
test('it carries on from wherever it was stopped, to the same end', { timeout: 500_000 }, async () => {
  const whole = await moved(), want = await whole.seen(), most = whole.count(); assert.ok(most > 40 && most < 200, String(most));
  for (let k = 1; k <= most; k++) {
    const x = await moving(); x.stopAt(k); await x.visit().catch(() => {}); await x.pass(1000); x.w.object('acc_ada').wake(); await x.visit(); await x.pass(30 * MIN); const p = await x.part();
    assert.deepEqual([p.state, p.needs, p.note], ['moved', undefined, undefined], `stopped at ${k}`); assert.deepEqual(await x.seen(), want, `stopped at ${k}`); assert.deepEqual(await x.told(), { on: 1, off: true, wrap: false }, `stopped at ${k}`); assert.equal(await x.evening(), true, `stopped at ${k}`);
    assert.equal((await x.lines()).filter((l) => /live in InFlite/.test(l)).length, 1, `stopped at ${k}: said once`); assert.deepEqual([(await x.was()).older, (await x.was()).evening], [{ alerts: true, wrap: true, on: 1 }, true], `stopped at ${k}: what was on there is known`);
  }
});
test('and so do the way back, and coming here again', { timeout: 500_000 }, async () => {
  const written = async () => { const x = await moved(); await x.buy(AAPL, ['mine-a', 2, 230], ['mine-b', 1, 231]); await x.edit(NEST, { held: 'gia' }); return x; };
  const whole = await written(), here = await whole.seen(), a = whole.count(); await gone(whole); const there = await whole.seen(), b = whole.count(); assert.equal((await again(whole)).state, 'moved'); assert.deepEqual(await whole.seen(), here); const c = whole.count(); assert.ok(b - a > 15 && c - b > 30, `${b - a} ${c - b}`);
  for (let k = 1; k <= b - a; k++) {
    const x = await written(); x.stopAt(k); await x.back().catch(() => {}); await x.pass(1000); x.w.object('acc_ada').wake(); await x.back(); await x.pass(30 * MIN); assert.equal((await x.move()).state, 'offered', `stopped at ${k}`); assert.deepEqual(await x.seen(), there, `stopped at ${k}`); assert.deepEqual([await x.told(), await x.evening()], [{ on: 1, off: false, wrap: true }, false], `stopped at ${k}`);
    assert.equal((await x.part()).note, '2 buys you wrote here are kept, and go back if you move again.', `stopped at ${k}`);
  }
  for (let k = 1; k <= c - b; k++) {
    const x = await written(); await gone(x); x.stopAt(k); await x.start().catch(() => {}); await x.pass(1000); x.w.object('acc_ada').wake(); if ((await x.part()).state === 'offered') await x.start(); await x.visit(); await x.pass(30 * MIN);
    assert.deepEqual([(await x.part()).state, (await x.part()).needs], ['moved', undefined], `stopped at ${k}`); assert.deepEqual(await x.seen(), here, `stopped at ${k}`); assert.equal((await x.lines()).filter((l) => l === 'Put back 2 buys you’d written here before').length, 1, `stopped at ${k}: said once`);
  }
});
test('until something here can tell them, the older one goes on doing it; and then it stops', async () => {
  const x = await moving({ device: false }); await x.visit(); await x.pass(HOUR); const p = await x.part(); assert.deepEqual([p.state, p.needs, p.note], ['moved', 'notify', OFF]); assert.ok((await x.items()).every((i) => i.source === 'inflite')); assert.deepEqual(await x.told(), { on: 1, off: false, wrap: true }); assert.equal(await x.evening(), false);
  await x.on(); await x.pass(MIN); assert.deepEqual([(await x.part()).needs, (await x.part()).note], [undefined, undefined]); assert.deepEqual(await x.told(), { on: 1, off: true, wrap: false }); assert.equal(await x.evening(), true);
});
test('somebody new with none there isn’t told that the older one goes on telling them; somebody who came from there is, as before', async () => {
  for (const made of [true, false]) { const x = await moving({ device: false }); x.s.put('maya', null); if (made) x.w.actors.acc_ada = { ...x.ada, gen1made: true }; await x.visit(); await x.pass(HOUR); assert.deepEqual([x.items.length, await x.was().then((w) => w.bare), (await x.part())?.needs], [0, true, made ? undefined : 'notify']); if (made) assert.deepEqual((await x.w.t.ok(x.now(), 'moves.list')).moves, []); }
});
test('an answer that’s only the usual one is never believed', async () => {
  const x = await moving(); await x.g.order({ area: 'money', do: 'stop', as: 'usual', after: 0, times: 3 }); await x.visit(); await x.pass(MIN); assert.equal((await x.part()).state, 'moved'); assert.deepEqual([(await x.was()).older, x.calls.includes('PATCH notify')], [undefined, false]); await x.pass(HOUR); assert.deepEqual(await x.told(), { on: 1, off: true, wrap: false }); assert.deepEqual((await x.was()).older, { alerts: true, wrap: true, on: 1 });
});
test('someone who’d turned it off there finds it off there, and what they’d chosen here stays theirs', async () => {
  const x = await moved({ who: 'ada' }); assert.deepEqual(await x.told(), { on: 0, off: true, wrap: false }); assert.equal(await x.evening(), false, 'no phone was told of an evening, so there’s none to take over'); await gone(x); assert.deepEqual(await x.told(), { on: 0, off: true, wrap: true });
  const y = await moving(); await y.core.ok(y.ada, 'money.plan', { body: { evening: true } }); await y.visit(); await y.pass(MIN); assert.equal((await y.was()).evening, undefined); await gone(y); assert.equal(await y.evening(), true); assert.deepEqual(await y.told(), { on: 1, off: false, wrap: true });
});
test('a buy made there while it’s being read is brought too', async () => {
  const x = await moving(); let n = 0; x.before = async (what) => { if (what === 'GET me' && ++n === 3) await x.there('POST', 'buy', { symbol: 'AAPL', qty: 3, price: 230, at: x.w.now() }); }; await x.visit(); await x.pass(MIN); assert.equal((await x.part()).state, 'moved'); assert.deepEqual([(await x.item(AAPL)).data.units, (await x.item(AAPL)).data.trades!.length], [15, 4]);
  // (one as it's counted is a difference, and looked at again)
  const y = await moving(); let once = true; y.before = async (what) => { if (once && y.calls.includes('money.tally') === false && y.calls.filter((c) => c === 'GET me').length === 4 && what === 'GET me') { once = false; await y.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 }); } }; await y.visit(); await y.pass(MIN); assert.equal(once, false); assert.equal((await y.part()).state, 'moved'); assert.equal((await y.item(RR)).data.units, 130);
});
test('something that keeps changing there is waited for, not chased for ever', async () => {
  const x = await moving(); let on = true, n = 100; x.before = async (what) => { if (on && what === 'GET me') { const me = x.s.get<any>('maya'); me.holdings[0].qty = ++n; x.s.put('maya', me); } }; await x.visit(); await x.pass(MIN); assert.deepEqual([(await x.part()).state, (await x.part()).note], ['waiting', 'Something keeps changing in the older InFlite. This tries again in an hour.']); on = false; await x.pass(2 * HOUR); assert.equal((await x.part()).state, 'moved');
});
test('one unit out and it stays, with both numbers', async () => {
  const x = await moving({ moves: 'money:ask' }); await x.visit(); await x.pass(MIN); assert.ok((await x.items()).every((i) => i.source === M)); const wrong = () => x.db.prepare("UPDATE items SET data = json_set(data, '$.units', 119) WHERE title = ?1").bind(RR).run(); await wrong(); x.before = async (what) => { if (what === 'money.tally') await wrong(); };
  const p = await again(x); assert.deepEqual([p.state, p.note], ['stuck', `${RR}: 120 there, 119 here. Your investments stay there for now.`]); assert.ok((await x.items()).every((i) => i.source === M)); assert.deepEqual(await x.told(), { on: 1, off: false, wrap: true }); x.before = undefined; await x.db.prepare("UPDATE items SET data = json_set(data, '$.units', 120) WHERE title = ?1").bind(RR).run(); assert.equal((await again(x)).state, 'moved');
});
test('what’s here twice is theirs to put right, and is said', async () => {
  const x = await moving({ moves: 'money:ask' }); await x.visit(); await x.pass(MIN); const i = await x.item(AAPL), t = x.w.now(), cols = 'type, space, owner, source, ref, mark, data, created, version, updated, deleted, seq';
  // (as an earlier InFlite left one that was shared: its own here, with an empty one in the place it had, which is asked for each day to go from there and can't)
  await x.db.batch([x.db.prepare("UPDATE items SET source = 'inflite', ref = NULL, mark = NULL WHERE id = ?1").bind(i.id), x.db.prepare(`INSERT INTO items (id, title, ${cols}) SELECT 'itm_empty', '', type, space, owner, ?2, ?3, NULL, data, created, version, updated, ?4, 0 FROM items WHERE id = ?1`).bind(i.id, M, i.ref, t), x.db.prepare("INSERT INTO outbox (id, account, connector, item, did, version, due, at) VALUES ('out_empty', 'acc_ada', ?1, 'itm_empty', 'removed', 1, ?2, ?3)").bind(M, t + DAY, t)]);
  const p = await again(x); assert.deepEqual([p.state, p.note], ['stuck', `You have ${AAPL} here twice. Which is right? To keep the one here, remove it from the older InFlite.`]);
  await x.there('DELETE', 'holding?s=AAPL'); await x.pass(DAY); const q = await again(x); assert.equal(q.state, 'moved', q.note); assert.deepEqual([(await x.item(AAPL)).id, (await x.item(AAPL)).data.units], [i.id, 12]);
});
test('something with no price just now is still known; and one that never had one is waited for', async () => {
  const x = await moving({ moves: 'money:ask' }); await x.visit(); await x.pass(MIN); await x.g.order({ area: 'money', do: 'stop', as: 'bare', after: 0 }); assert.equal((await again(x)).state, 'moved'); assert.equal((await x.items()).length, 8);
  const y = await moving(); await y.g.order({ area: 'money', do: 'stop', as: 'bare', after: 0 }); await y.visit(); await y.pass(MIN); const p = await y.part(); assert.equal(p.state, 'waiting'); assert.match(p.note!, /^The older InFlite has no price for .* just now, so it can’t be counted\. This tries again in an hour\.$/); await y.g.order({ area: 'money', do: 'back' }); await y.pass(HOUR + MIN); assert.equal((await y.part()).state, 'moved');
});
test('what they wrote here is said before they go back, kept while they’re away, and put back when they come again', async () => {
  const x = await moved(); await x.buy(AAPL, ['mine-a', 2, 230], ['mine-b', 1, 231]); await x.edit(AAPL, { trades: (await x.item(AAPL)).data.trades!.filter((t, i) => i !== 1) }); await x.drop('M&G plc'); const here = await x.seen(); assert.equal((await x.part()).note, undefined); assert.equal((await x.part()).leaves, '2 buys were added here. They won’t be in the older InFlite, and are kept for if you move again. 1 you removed will be back there. An investment you removed will be back there too, with what you’d bought and sold.');
  await gone(x); assert.deepEqual([await x.told(), await x.evening()], [{ on: 1, off: false, wrap: true }, false]); assert.equal((await x.part()).note, '2 buys you wrote here are kept, and go back if you move again.'); const h = (await x.there('GET', 'me')).holdings; assert.deepEqual([h.find((i: any) => i.symbol === 'AAPL').qty, h.some((i: any) => i.symbol === 'MNG.L')], [12, true]);
  assert.ok((await x.items()).every((i) => i.source === M)); await x.pass(2 * HOUR); const p = await again(x); assert.deepEqual([p.state, p.needs], ['moved', undefined]); assert.deepEqual((await x.seen()).filter((l) => !l.includes('M&G')), here); assert.deepEqual(await x.told(), { on: 1, off: true, wrap: false });
});
test('two numbers that can’t both be right are asked about, nothing waits for the answer, and either can be kept', async () => {
  for (const use of ['keep', 'remove'] as const) {
    const x = await moved(); await x.edit(RR, { trades: [{ id: 'start', on: '2025-11-16', units: 120, price: 5.12 }, { id: 'mine', on: '2026-12-20', units: 40, price: 7 }] }); await x.buy(AAPL, ['other', 1, 230]); await gone(x); await x.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 }); const p = await again(x);
    assert.deepEqual([p.state, p.needs, p.note], ['moved', 'answer', `${RR}: 130 in the older InFlite, and the buys you wrote here come to 160.`]); assert.deepEqual(await x.told(), { on: 1, off: true, wrap: false }); assert.equal((await x.item(AAPL)).data.units, 13); await x.pass(DAY); assert.equal((await x.part()).needs, 'answer', 'it’s still asked a day later');
    await x.say(use); await x.pass(MIN); assert.deepEqual([(await x.part()).needs, (await x.item(RR)).data.units, (await x.item(RR)).data.trades?.length], [undefined, use === 'keep' ? 160 : 130, use === 'keep' ? 2 : undefined]); await x.pass(3 * HOUR); assert.equal((await x.item(RR)).data.units, use === 'keep' ? 160 : 130);
  }
});
test('two questions are asked one after the other; and with no device here, the question is what’s said', async () => {
  const x = await moved(); for (const t of [RR, NEST]) { const n = (await x.item(t)).data.units!; await x.edit(t, { trades: [{ id: 'start', on: '2025-11-16', units: n, price: 5 }, { id: 'mine', on: '2026-12-20', units: 40, price: 7 }] }); } await gone(x); await x.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 }); await x.there('PUT', 'holding', { symbol: 'NESN.SW', qty: 15, cost: 80 });
  await x.w.env.DB.prepare('DELETE FROM devices').run(); const a = await again(x); assert.equal(a.needs, 'answer'); await x.say('keep'); await x.pass(MIN); const b = await x.part(); assert.equal(b.needs, 'answer'); assert.notEqual(a.note, b.note); await x.say('remove'); await x.pass(MIN); const c = await x.part(); assert.deepEqual([c.needs, c.note], ['notify', OFF]); await x.on(); await x.pass(MIN); assert.equal((await x.part()).needs, undefined); assert.deepEqual(await x.told(), { on: 1, off: true, wrap: false });
});
test('what changes there afterwards comes; and what has gone there goes here once it’s sure, or is asked about when it’s most of it', async () => {
  const x = await moved(); await x.there('POST', 'buy', { symbol: 'AAPL', qty: 5, price: 240, at: x.w.now() }); await x.there('PUT', 'holding', { symbol: 'TSCO.L', qty: 40, cost: 3.1 }); await x.pass(HOUR + MIN); assert.deepEqual([(await x.item(AAPL)).data.units, (await x.item('Tesco PLC')).data.units, (await x.item('Tesco PLC')).source], [17, 40, 'inflite']); const n = (await x.items()).length; await x.pass(5 * HOUR); assert.equal((await x.items()).length, n, 'and once');
  await x.there('DELETE', 'holding?s=VWRL.L'); await x.pass(HOUR + MIN); await x.pass(3 * HOUR); assert.equal((await x.items()).length, n - 1);
  const me = x.s.get<any>('maya'); x.s.put('maya', { ...me, holdings: [], buys: [] }); await x.pass(4 * HOUR); const p = await x.part(); assert.deepEqual([p.needs, p.held > 3, (await x.items()).length], ['answer', true, n - 1], JSON.stringify(p)); await x.say('keep'); await x.pass(3 * HOUR); assert.deepEqual([(await x.part()).needs, (await x.items()).length], [undefined, n - 1]);
});
test('a question about two numbers isn’t lost when another comes over it and goes by itself', async () => {
  const x = await moved(); await x.edit(RR, { trades: [{ id: 'start', on: '2025-11-16', units: 120, price: 5.12 }, { id: 'mine', on: '2026-12-20', units: 40, price: 7 }] }); await gone(x); await x.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 }); const asked = (await again(x)).note; assert.match(asked!, /come to 160\.$/);
  const me = x.s.get<any>('maya'); x.s.put('maya', { ...me, holdings: [], buys: [] }); await x.pass(4 * HOUR); assert.ok((await x.part()).held > 3); x.s.put('maya', me); await x.pass(3 * HOUR); const p = await x.part(); assert.deepEqual([p.held, p.needs, p.note], [0, 'answer', asked]);
  await x.say('keep'); await x.pass(MIN); assert.deepEqual([(await x.part()).needs, (await x.item(RR)).data.units], [undefined, 160]);
});
test('when most of it has gone before it moves, nothing’s taken away until they’ve said', async () => {
  for (const say of ['keep', 'remove'] as const) {
    const x = await moving({ moves: 'money:ask' }); await x.visit(); await x.pass(MIN); const me = x.s.get<any>('maya'); x.s.put('maya', { ...me, holdings: me.holdings.slice(0, 1), buys: [] }); const p = await again(x); assert.deepEqual([p.state, p.needs, p.held], ['stuck', 'answer', 4], JSON.stringify(p)); assert.equal((await x.items()).length, 8);
    await x.say(say); await x.pass(MIN); const q = await x.part(); assert.equal(q.state, 'moved', q.note); assert.equal((await x.items()).length, say === 'keep' ? 8 : 4); assert.ok((await x.items()).every((i) => i.source === 'inflite'));
  }
});
test('paused, disconnected, or with nothing there to move', async () => {
  const x = await moving({ moves: 'money:ask' }); await x.visit(); await x.pass(MIN); await x.w.t.ok(x.ada, 'connections.set', { params: { id: M }, body: { paused: true } }); assert.deepEqual([(await x.part()).needs, (await x.part()).note], ['resume', 'Paused. Carry on with Investments first.']); assert.deepEqual([(await again(x)).state, (await x.part()).needs], ['waiting', 'resume']); await x.w.t.ok(x.ada, 'connections.set', { params: { id: M }, body: { paused: false } }); await x.pass(MIN); assert.equal((await x.part()).state, 'moved');
  const y = await moving({ moves: 'money:ask' }); await y.visit(); await y.pass(MIN); await y.w.t.ok(y.ada, 'connections.end', { params: { id: M } }); await y.pass(MIN); assert.equal((await y.part()).note, 'Disconnected, so nothing will be brought.'); const p = await again(y); assert.deepEqual([p.state, p.note, p.needs], ['moved', 'You disconnected this, so nothing was brought.', undefined]); assert.deepEqual((await y.w.t.ok(y.ada, 'moves.list')).moves.find((m) => m.id === 'money')!.left, ['Your investments: you disconnected them here, so they stay in the older InFlite.']); assert.deepEqual(await y.told(), { on: 1, off: false, wrap: true }, 'nothing here can tell them of what isn’t here');
  const z = await moving(); z.s.put('maya', null); await z.visit(); await z.pass(MIN); const q = await z.part(); assert.deepEqual([q.state, q.there, q.here], ['moved', 0, 0], q.note);
});
test('moved for someone who hasn’t come, it leaves the older one telling them until they do', async () => {
  const x = await moving(); await x.w.t.ok({ ...x.ada, via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } }); await x.pass(MIN); assert.equal((await x.part()).state, 'moved'); assert.deepEqual(await x.told(), { on: 1, off: false, wrap: true }); await x.visit(); await x.pass(MIN); assert.deepEqual([(await x.part()).needs, await x.told()], [undefined, { on: 1, off: true, wrap: false }]);
});
test('a change made here that waits to go there goes first; and the older one not answering is waited for', async () => {
  const x = await moving({ moves: 'money:ask' }); await x.visit(); await x.pass(MIN); const i = await x.item(RR); await x.edit(RR, { units: 125, each: i.data.each }); assert.equal((await again(x)).state, 'moved'); assert.deepEqual([(await x.there('GET', 'me')).holdings.find((h: any) => h.symbol === 'RR.L').qty, (await x.item(RR)).data.units], [125, 125]);
  const y = await moving({ moves: 'money:ask' }); await y.visit(); await y.pass(MIN); let down = true; const f = y.w.env.GEN1!.fetch; y.w.env.GEN1!.fetch = (async (...a: Parameters<typeof f>) => down ? new Response('', { status: 503 }) : f(...a)) as typeof f; await y.start(); await y.pass(20 * MIN); assert.deepEqual([(await y.part()).state, (await y.part()).note], ['waiting', 'The older InFlite isn’t answering. This carries on when it does.']); down = false; await y.pass(7 * HOUR); assert.equal((await y.part()).state, 'moved');
});
test('going back, what has changed there since the last hour’s reading isn’t written over by what they changed here', async () => {
  const x = await moved(), saved = 'Ada & Maya’s savings', isa = (await x.items()).find((i) => i.data.kind === 'isa')!; await x.edit(RR, { alerts: [{ id: x.ada.account, pct: 9 }] }); for (const [i, title] of [[await x.item(saved), 'Rainy day'], [isa, 'My ISA']] as const) await x.core.ok(x.ada, 'items.change', { params: { id: i.id }, body: { version: i.version, title } as never });
  const me = await x.there('GET', 'me'), c = me.cash.find((a: { name: string }) => a.name === saved); await x.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 }); await x.there('PUT', 'cash', { ...c, amount: 7000 }); await x.there('PUT', 'isa', { paid: 9000 }); await x.there('DELETE', 'holding?s=VWRL.L');
  await gone(x); await x.pass(MIN); const now = await x.there('GET', 'me'); assert.deepEqual([now.holdings.find((h: any) => h.symbol === 'RR.L').qty, now.cash.find((a: any) => a.id === c.id).amount, now.isa.paid], [130, 7000, 9000]); assert.deepEqual([(await x.item(RR)).data.units, (await x.items()).find((i) => i.data.kind === 'isa')!.data.amount], [130, 900000]);
  // (and one that went there meanwhile goes here too, by the ordinary reading)
  await x.pass(3 * HOUR); assert.equal((await x.items()).some((i) => i.data.symbol === 'VWRL.L'), false); assert.equal((await again(x)).state, 'moved');
});
test('the older one not answering as they go back is waited for, with everything still here', async () => {
  const x = await moved(); await x.edit(RR, { alerts: [{ id: x.ada.account, pct: 9 }] }); await x.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 }); let down = true; const f = x.w.env.GEN1!.fetch; x.w.env.GEN1!.fetch = (async (...a: Parameters<typeof f>) => down ? new Response('', { status: 503 }) : f(...a)) as typeof f;
  await x.back(); await x.pass(10 * MIN); assert.equal((await x.move()).state, 'returning'); assert.ok((await x.items()).every((i) => i.source === 'inflite')); down = false; await x.pass(7 * HOUR); assert.equal((await x.move()).state, 'offered'); assert.equal((await x.there('GET', 'me')).holdings.find((h: any) => h.symbol === 'RR.L').qty, 130);
});
test('what the older one has that stood beside theirs here is here again once they’ve gone back', async () => {
  const x = await moved(); await x.core.ok(x.ada, 'items.make', { body: { type: 'money', title: 'Microsoft', data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'MSFT', units: 3 } } as never }); await x.there('PUT', 'holding', { symbol: 'MSFT', qty: 5, cost: 400 }); await x.pass(HOUR + MIN); const its = async () => (await x.items()).filter((i) => i.data.symbol === 'MSFT').map((i) => [i.source, i.data.units]).sort(); assert.deepEqual(await its(), [['inflite', 3]]);
  await gone(x); await x.pass(MIN); assert.deepEqual(await its(), [[M, 5], ['inflite', 3]]); const p = await again(x); assert.deepEqual([p.state, /You have Microsoft here twice/.test(p.note ?? '')], ['stuck', true]); const own = (await x.items()).find((i) => i.data.symbol === 'MSFT' && i.source === 'inflite')!; await x.core.ok(x.ada, 'items.remove', { params: { id: own.id }, query: { version: own.version } }); assert.equal((await again(x)).state, 'moved');
});
test('what was set aside is put back though the older account has gone, or they’ve disconnected it; and what it was of may have gone too', async () => {
  const away = async () => { const x = await moving({ moves: 'money:ask' }); await x.visit(); await x.pass(MIN); assert.equal((await again(x)).state, 'moved'); await x.buy(AAPL, ['mine-a', 2, 230]); await gone(x); await x.pass(MIN); assert.equal((await x.item(AAPL)).data.units, 12); return x; };
  const a = await away(); { const { gen1: _, ...rest } = a.now(); a.w.actors.acc_ada = { ...rest, gen1gone: true } as Actor; } await a.w.t.ok({ ...a.now(), via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } }); await a.pass(MIN); const p = await a.part(); assert.deepEqual([p.state, p.note], ['moved', 'The older InFlite account has gone. What had come from it is here.']); assert.deepEqual([(await a.item(AAPL)).data.units, (await a.item(AAPL)).data.trades!.length], [14, 4]);
  const b = await away(); await b.w.t.ok(b.ada, 'connections.end', { params: { id: M }, query: { keep: '1' as never } }); await b.pass(MIN); const q = await again(b); assert.deepEqual([q.state, q.note, (await b.item(AAPL)).data.units], ['moved', 'You disconnected this, so nothing was brought.', 14]);
  const c = await away(); await c.w.t.ok(c.ada, 'connections.end', { params: { id: M } }); await c.pass(MIN); assert.equal((await again(c)).state, 'moved'); assert.equal((await c.items()).length, 0); assert.ok((await c.lines()).includes('Didn’t put back 1 buy, because what they were of has gone'), (await c.lines()).slice(0, 4).join(' | '));
});
test('an answer sent twice answers one question', async () => {
  const x = await moved(); for (const t of [RR, NEST]) { const n = (await x.item(t)).data.units!; await x.edit(t, { trades: [{ id: 'start', on: '2025-11-16', units: n, price: 5 }, { id: 'mine', on: '2026-12-20', units: 40, price: 7 }] }); } await gone(x); await x.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 }); await x.there('PUT', 'holding', { symbol: 'NESN.SW', qty: 15, cost: 80 });
  const a = await again(x); assert.ok(a.about); await x.say('keep', a.about); await x.pass(MIN); const b = await x.part(); assert.deepEqual([b.needs, b.about !== a.about, b.note !== a.note], ['answer', true, true]); await x.say('keep', a.about); await x.pass(MIN); const c = await x.part(); assert.deepEqual([c.needs, c.about, c.note], ['answer', b.about, b.note]); await x.say('remove', b.about); await x.pass(MIN); assert.equal((await x.part()).needs, undefined);
  // (and what has gone is a question of its own)
  const me = x.s.get<any>('maya'); x.s.put('maya', { ...me, holdings: [], buys: [] }); await x.pass(4 * HOUR); assert.equal((await x.part()).about, 'gone'); await x.say('remove', b.about); assert.ok((await x.part()).held > 3); await x.say('keep', 'gone'); assert.equal((await x.part()).needs, undefined);
});
test('what going back would leave is said whatever else is', async () => {
  const x = await moving({ device: false }); await x.visit(); await x.pass(HOUR); await x.buy(AAPL, ['mine-a', 2, 230]); const p = await x.part(); assert.deepEqual([p.needs, p.note], ['notify', OFF]); assert.match(p.leaves!, /^1 buy was added here\./);
  const y = await moved(); await y.edit(RR, { trades: [{ id: 'start', on: '2025-11-16', units: 120, price: 5.12 }, { id: 'mine', on: '2026-12-20', units: 40, price: 7 }] }); await gone(y); await y.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 }); const q = await again(y); assert.equal(q.needs, 'answer'); assert.match(q.leaves!, /1 buy was added here\./);
});
test('a difference is named by what says most of it', () => {
  const t = { owned: 1, watching: 0, sold: 0, trades: 0, alerts: 0, worth: 100, units: { A: 1 }, each: { A: 2 }, cash: { n: 0, pence: 0 }, isa: null }, named = { ...t, names: { A: 'Rolls-Royce' } }, says = (o: Partial<typeof t> | { isa: { year: string; pence: number } }) => differs(named as never, { ...t, ...o } as never)[0];
  assert.deepEqual(differs(named, { ...t, each: { A: 2.0009 } }), []); assert.equal(says({ units: { A: 1.000001 } }), 'Rolls-Royce: 1 there, 1.000001 here.'); assert.equal(says({ units: {} as never, owned: 0 }), 'Rolls-Royce: 1 there, none here.'); assert.equal(says({ each: { A: 2.002 } }), 'What one of Rolls-Royce cost: 2 there, 2.002 here.'); assert.equal(says({ each: {} as never }), 'What one of Rolls-Royce cost: 2 there, not known here.');
  assert.equal(says({ cash: { n: 0, pence: 1 } }), 'Savings: £0.00 there, £0.01 here.'); assert.equal(says({ isa: { year: '2026/27', pence: 425000 } }), 'Paid into your ISA: nothing there, £4,250.00 here.'); assert.equal(says({ alerts: 1 }), 'Price alerts: 0 there, 1 here.'); assert.equal(says({ worth: 101 }), 'All of it together: £1.00 there, £1.01 here.');
  const w = { added: 0, sales: false, changed: 0, removed: 0, fields: 0, gone: 0 }; assert.equal(leaves(w), undefined); assert.equal(leaves({ ...w, added: 1 }), '1 buy was added here. It won’t be in the older InFlite, and is kept for if you move again.'); assert.match(leaves({ ...w, added: 4, sales: true, removed: 1 })!, /^4 buys and sales were added here\. They won’t .* 1 you removed will be back there\.$/); mock.timers.reset();
});
