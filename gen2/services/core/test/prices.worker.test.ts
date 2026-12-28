// Prices on real workerd, with a real D1: that its queries are ones D1 takes, and that separate requests share one question, even when
// the one that sent it is over first.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, Response as Said, convertV4MiniflareOptions } from 'miniflare';
import type { Actor } from '@inflite/contract'; import { market } from '../../../tools/older/prices.mjs'; import { ada, tom } from './scene.ts';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)), m = market({ open: true });
const ENTRY = `import { WorkerEntrypoint } from 'cloudflare:workers'; import { pricesFor } from './prices/index.ts';
export default class extends WorkerEntrypoint { async fetch(r) { const { actor, ask, args } = await r.json(), p = pricesFor({ env: this.env, actor, now: new Date(), later: (x) => this.ctx.waitUntil(x) }); try { const a = await p[ask](...args); return Response.json(a instanceof Map ? [...a] : a); } catch (e) { return Response.json({ code: e.code ?? String(e) }, { status: 500 }); } } }`;
let mf: Miniflare, url: URL, db: D1Database, slow = 0;
before(async () => {
  const out = await build({ stdin: { contents: ENTRY, resolveDir: here('../src'), loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'] });
  const web = async (r: Request) => { const a = m.answer(r.url); await new Promise((ok) => setTimeout(ok, slow)); return a ? new Said(a.text, { status: a.status, headers: { 'content-type': a.type } }) : new Said('no', { status: 503 }); };
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, modules: true, script: out.outputFiles[0]!.text, compatibilityDate: '2026-10-01', d1Databases: { DB: 'core' }, outboundService: web as never }));
  url = await mf.ready; db = await mf.getD1Database('DB') as unknown as D1Database; for (const f of readdirSync(here('../migrations')).sort()) for (const s of readFileSync(here(`../migrations/${f}`), 'utf8').replace(/--.*$/gm, '').split(/;\s*(?:\n|$)/)) if (s.trim()) await db.prepare(s).run();
});
after(() => mf?.dispose());
const ask = async <T>(actor: Actor, what: string, args: unknown[], signal?: AbortSignal): Promise<T> => (await fetch(url, { method: 'POST', body: JSON.stringify({ actor, ask: what, args }), signal })).json() as Promise<T>;
const hold = (who: Actor, symbol: string) => db.prepare("INSERT INTO items (id, type, title, space, owner, version, seq, created, updated, data, links) VALUES (?1, 'money', ?2, ?3, ?3, 1, 1, 1, 1, ?4, '[]')").bind(`itm_${who.account}_${symbol}`, symbol, who.account, JSON.stringify({ kind: 'holding', amount: 0, currency: 'GBP', symbol, units: 5 })).run();
type Got = { value: { price: number } | null; stale: boolean; at: number }; const times = (s: string) => m.asked.filter((u) => u.includes(encodeURIComponent(s))).length;

test('every way in answers on a real D1', async () => {
  for (const s of ['HVL.L', 'TIDE.L', '^FTSE']) await hold(ada, s); const q = new Map(await ask<[string, Got | null][]>(ada, 'quotes', [['HVL.L', '^FTSE', 'ZZ1.L']])); assert.deepEqual([q.get('HVL.L')!.value!.price, q.get('ZZ1.L')], [8.94, null]);
  assert.equal((await ask<Got>(ada, 'chart', ['HVL.L', 'day'])).value!.price, 8.94); assert.equal(times('HVL.L'), 1); assert.equal((await ask<[string, unknown][]>(ada, 'charts', [['HVL.L', 'TIDE.L'], 'year'])).length, 2); assert.equal((await ask<{ value: { splits: unknown[] } }>(ada, 'history', ['TIDE.L'])).value.splits.length, 1);
  assert.equal((await ask<{ value: unknown[] }>(ada, 'find', ['tidewater'])).value.length, 1); assert.ok((await ask<{ value: { per: Record<string, number> } }>(ada, 'rates', [['USD']])).value.per.USD); assert.equal(Number(await db.prepare("SELECT value FROM cache WHERE key LIKE 'asked:%'").first('value')), 2, 'the one she hasn’t got, and the finding');
  await db.prepare("UPDATE prices SET until = 0 WHERE key = 'chart:HVL.L:day'").run(); m.goes(429, 1); assert.equal((await ask<Got>(ada, 'chart', ['HVL.L', 'day'])).stale, true); const w = () => db.prepare("SELECT value, until - at AS wait FROM prices WHERE key LIKE 'wait:%'").first<{ value: string; wait: number }>(); assert.deepEqual([Number((await w())!.value), (await w())!.wait], [60000, 60000]);
  await db.prepare("UPDATE prices SET until = at - 1 WHERE key LIKE 'wait:%'").run(); m.goes(429, 1); await ask(ada, 'chart', ['HVL.L', 'day']); assert.equal((await w())!.wait, 120000); await db.prepare("UPDATE prices SET until = at - 1 WHERE key LIKE 'wait:%'").run(); assert.equal((await ask<Got>(ada, 'chart', ['HVL.L', 'day'])).stale, false); assert.equal(await w(), null);
});
test('separate requests at once share one question', async () => {
  slow = 400; await hold(ada, 'KSTL'); await hold(tom, 'KSTL'); const all = await Promise.all([ada, tom, ada, tom].map((a) => ask<Got>(a, 'chart', ['KSTL', 'day']))); assert.deepEqual(all.map((a) => a.value?.price), Array(4).fill(188.92)); assert.equal(times('KSTL'), 1); slow = 0;
});
test('one that’s given up on is still answered, and whoever joined it gets that', async () => {
  slow = 1500; await hold(ada, 'MPLW'); await hold(tom, 'MPLW'); const gone = new AbortController(), first = ask(ada, 'chart', ['MPLW', 'day'], gone.signal).catch(() => 'gone'); await new Promise((ok) => setTimeout(ok, 300)); const joined = ask<Got>(tom, 'chart', ['MPLW', 'day']); await new Promise((ok) => setTimeout(ok, 200)); gone.abort(); assert.equal(await first, 'gone');
  assert.equal((await joined).value?.price, 60.88); slow = 0;
});
test('what’s late is given in time as it was, and fetched all the same', async () => {
  await db.prepare("UPDATE prices SET until = 0 WHERE key = 'chart:HVL.L:day'").run(); m.sells('HVL.L', 900); slow = 3000; const t = Date.now(), q = await ask<[string, Got][]>(ada, 'quotes', [['HVL.L'], 'held', 200]); assert.ok(Date.now() - t < 2500); assert.deepEqual([q[0]![1].value!.price, q[0]![1].stale], [8.94, true]);
  slow = 0; for (let i = 0; i < 60 && !await db.prepare("SELECT 1 AS x FROM prices WHERE key = 'chart:HVL.L:day' AND until > 0").first(); i++) await new Promise((ok) => setTimeout(ok, 250)); const n = m.asked.length, next = await ask<[string, Got][]>(ada, 'quotes', [['HVL.L']]); assert.deepEqual([next[0]![1].value!.price, next[0]![1].stale, m.asked.length], [9, false, n]);
});
