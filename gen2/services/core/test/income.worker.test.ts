// Dividends and looking ahead on real workerd, with a real D1: that their queries are ones D1 takes, and that what's asked for is what's kept.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, Response as Said, convertV4MiniflareOptions } from 'miniflare';
import { routes, type AnswerOf, type Reply, type RouteName } from '@inflite/contract'; import { newId } from '@inflite/server';
import { market } from '../../../tools/older/prices.mjs'; import { ada, tom } from './scene.ts';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)), m = market({ open: true });
const ENTRY = `import { service } from '@inflite/server/service.ts'; import { incomeViews } from './views/income-view.ts'; import { planViews } from './views/plan.ts'; const Core = service('core', { ...incomeViews, ...planViews });
export default class extends Core { async fetch(r) { return Response.json(await this.call(await r.json())); } }`;
let mf: Miniflare, url: URL, db: D1Database;
before(async () => {
  const out = await build({ stdin: { contents: ENTRY, resolveDir: here('../src'), loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'] }), web = (r: Request) => { const a = m.answer(r.url); return a ? new Said(a.text, { status: a.status, headers: { 'content-type': a.type } }) : new Said('no', { status: 503 }); };
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, modules: true, script: out.outputFiles[0]!.text, compatibilityDate: '2026-10-01', d1Databases: { DB: 'core' }, outboundService: web as never }));
  url = await mf.ready; db = await mf.getD1Database('DB') as unknown as D1Database; for (const f of readdirSync(here('../migrations')).sort()) for (const s of readFileSync(here(`../migrations/${f}`), 'utf8').replace(/--.*$/gm, '').split(/;\s*(?:\n|$)/)) if (s.trim()) await db.prepare(s).run();
});
after(() => mf?.dispose());
async function ok<N extends RouteName>(actor: typeof ada, route: N, o: { query?: object; body?: object } = {}): Promise<AnswerOf<N>> { const r = await (await fetch(url, { method: 'POST', body: JSON.stringify({ route, actor, params: {}, query: {}, request: newId('req'), origin: '', ...o }) })).json() as Reply; assert.ok(r.ok, JSON.stringify(r)); return (routes[route].output as unknown as { parse(x: unknown): AnswerOf<N> }).parse(r.body); }

test('what’s chosen is kept, a part at a time, and one person’s is nobody else’s', async () => {
  assert.deepEqual(await ok(ada, 'money.plan', { body: { evening: true, goal: 10000 } }), { goal: 10000, adding: 0, reinvest: true, growth: null, evening: true }); assert.deepEqual(await ok(ada, 'money.plan', { body: { reinvest: false, goal: null, growth: 3.1 } }), { goal: null, adding: 0, reinvest: false, growth: 3.1, evening: true });
  assert.deepEqual(await ok(tom, 'money.plan', { body: {} }), { goal: null, adding: 0, reinvest: true, growth: null, evening: false });
});
test('dividends are worked out from what’s held, and nothing’s asked for twice', async () => {
  const data = { kind: 'holding', amount: 0, currency: 'GBP', units: 100, trades: [{ id: 'a', on: '2020-01-02', units: 100, price: 4 }] }; for (const symbol of ['HVL.L', 'MPLW']) await db.prepare("INSERT INTO items (id, type, title, space, owner, version, seq, created, updated, data, links) VALUES (?1, 'money', ?2, 'acc_ada', 'acc_ada', 1, 1, 1, 1, ?3, '[]')").bind(`itm_${symbol.replace('.', '')}`, symbol, JSON.stringify({ ...data, symbol })).run();
  const a = await ok(ada, 'money.income'); assert.deepEqual(a.payers.map((p) => p.title), ['MPLW', 'HVL.L']); assert.ok(a.got.length > 20 && a.coming.length === 6 && !a.stale, JSON.stringify([a.got.length, a.coming.length, a.stale])); const n = m.asked.length; assert.deepEqual(await ok(ada, 'money.income'), a); assert.equal(m.asked.length, n); assert.deepEqual((await ok(tom, 'money.income')).got, []);
});
