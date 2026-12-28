// Weather's notices on a real D1: that it takes every statement, and keeps two devices' choices, what's offered and what's been taken as the tests' own does.
import { after, before, mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { background, type Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { alert, box, feeds } from './feeds.ts'; import { ada, envWith, online } from './scene.ts';
let mf: Miniflare, db: D1Database; const dir = fileURLToPath(new URL('../migrations/', import.meta.url));
before(async () => {
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [{ name: 'core', modules: true, script: 'export default {}', compatibilityDate: '2026-10-01', d1Databases: { DB: 'core' } }] })); db = await mf.getD1Database('DB', 'core') as unknown as D1Database;
  for (const f of readdirSync(dir).sort()) for (const s of readFileSync(dir + f, 'utf8').replace(/--.*$/gm, '').split(/;\s*(?:\n|$)/)) if (s.trim()) await db.prepare(s).run();
});
after(() => mf?.dispose());
test('chosen on two devices at once, told of once, taken, and called off', async () => {
  const core = tester('core', handlers as Handlers<'core', Env>, { ...envWith(), DB: db }), at = Date.now(), one = (id: string, o: object) => alert(id, at, { polygon: box(50.7, -.3, 51, .3), ...o }); let uk: unknown[] = [], told: string[] = [];
  const look = async () => { await db.prepare("DELETE FROM cache WHERE key LIKE 'feed:%'").run(); return core.ok(background(ada, 'system'), 'weather.notices', { body: { told, rain: false } }); }, m = mock.method(console, 'error', () => {});
  try { await online((u) => feeds(at, { uk: { warnings: uk }, floods: { items: [] } })(u), async () => {
    await Promise.all([{ rain: ['home'] }, { warn: ['home'] }, { also: ['stars'] }].map((body) => core.ok(ada, 'weather.choose', { body }))); assert.deepEqual((await core.ok(ada, 'weather.choices')).choices, { rain: ['home'], warn: ['home'], outings: ['run', 'walk', 'ride'], also: ['stars'], roofs: [], sun: false, commute: null, page: null });
    assert.deepEqual((await look()).notices, []); uk = [one('a', {}), one('b', { type: '10; Rain', event: 'Yellow rain warning' })]; const first = await look(); assert.deepEqual(first.notices.map((n) => n.title), ['Yellow wind warning (and 1 more)']); assert.deepEqual((await look()).notices.map((n) => n.id), first.notices.map((n) => n.id));
    told = first.notices.map((n) => n.id); assert.deepEqual((await look()).notices, []); assert.deepEqual((await db.prepare("SELECT id, told > 0 t FROM weather_told WHERE kind = 'warn' ORDER BY id").all()).results, [{ id: 'warn:home:a:2', t: 1 }, { id: 'warn:home:b:2', t: 0 }]);
    uk = []; const last = await look(); assert.deepEqual([last.notices, last.over], [[], ['warn:home:wind']]); await core.ok(ada, 'weather.choose', { body: { warn: [] } }); assert.equal((await db.prepare("SELECT count(*) n FROM weather_told WHERE kind = 'base'").first('n')), 0);
  }); } finally { m.mock.restore(); }
});
