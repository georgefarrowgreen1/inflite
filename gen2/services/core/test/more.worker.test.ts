// The day's allowance and thirty years of days on a real D1: that it takes every statement, counts each one once and holds as much as a place needs.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { addDays, dayAt } from '../src/views/when.ts'; import { MOST, take, turnedAway } from '../src/weather/budget.ts'; import { ada, envWith, home, meteo, online } from './scene.ts';
let mf: Miniflare, db: D1Database; const dir = fileURLToPath(new URL('../migrations/', import.meta.url));
before(async () => {
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [{ name: 'core', modules: true, script: 'export default {}', compatibilityDate: '2026-10-01', d1Databases: { DB: 'core' } }] })); db = await mf.getD1Database('DB', 'core') as unknown as D1Database;
  for (const f of readdirSync(dir).sort()) for (const s of readFileSync(dir + f, 'utf8').replace(/--.*$/gm, '').split(/;\s*(?:\n|$)/)) if (s.trim()) await db.prepare(s).run();
});
after(() => mf?.dispose());
test('many at once never have more than there is', async () => {
  const now = Date.parse('2026-12-17T10:00:00Z'), all = await Promise.all(Array.from({ length: 40 }, () => take(db, 'out', 100, { now }))); assert.equal(all.filter(Boolean).length, MOST.out / 100); assert.equal(await take(db, 'out', 1, { now }), false); assert.equal(await take(db, 'out', 1, { now: now + 864e5 }), true);
  assert.equal(await take(db, 'in', 235, { now, most: 200 }), false); assert.equal(await take(db, 'in', 6, { now }), true); await turnedAway(db, now); assert.equal(await take(db, 'in', 1, { now: now + 6e4 }), false); assert.equal(await take(db, 'rain', 1, { now: now + 6e4 }), true); assert.equal(await take(db, 'in', 1, { now: now + 37e5 }), true);
  assert.equal(Number((await db.prepare("SELECT value FROM cache WHERE key = 'asked:2026-12-17:in'").first<{ value: string }>())!.value), 8);
});
test('good times, and thirty years kept and read again', async () => {
  const core = tester('core', handlers as Handlers<'core', Env>, { ...envWith(), DB: db }), day = dayAt('Europe/London', Date.now()), get = () => core.ok(ada, 'weather.more', { query: { lat: home.lat, lon: home.lon } });
  const archive = (from: string, to: string) => { const time: string[] = []; for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) time.push(new Date(t).toISOString().slice(0, 10)); const all = (v: number) => time.map((_, i) => v + i % 7 / 10); return { daily: { time, temperature_2m_max: all(12), temperature_2m_min: all(-12), precipitation_sum: all(0) } }; };
  await online((u) => u.pathname === '/v1/archive' ? archive(u.searchParams.get('start_date')!, u.searchParams.get('end_date')!) : u.pathname === '/v1/forecast' ? meteo('Europe/London', addDays(day, -1), 5) : undefined, async (asked) => { const a = await get(), n = asked.length, b = await get(); assert.equal(asked.length, n); assert.deepEqual(a, b); assert.ok(a.normal && a.normal.record && a.best.length + a.none.length === 3); }); await core.settled();
});
