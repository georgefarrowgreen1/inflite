// The status page before it's ever looked: it never says all's well, its list is of what InFlite really uses, and nothing meant for the services can be asked at its address.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, mkdtempSync, readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { routes, StatusNow, StatusPart, statusRoutes } from '@inflite/contract'; import { testDb } from '@inflite/server/testing.ts';
import { list, partOf, shown } from '../src/list.ts'; import { drawn } from './drawn.ts'; import type { Env } from '../src/env.ts'; import { files, jsonc, uncommented } from '../../../tools/source.mjs'; import { build } from '../../../tools/build-status.mjs';

const { answer } = await drawn(), env = { DB: testDb(join(import.meta.dirname, '../migrations')), WATCHES: 'https://2.inflite.ai', OWN: 'https://status2.inflite.ai', ORIGINS: 'https://status2.inflite.ai', RP_ID: 'inflite.ai' } as Env, ctx = { waitUntil() {} }, ask = (at: string, method = 'GET') => answer(new Request(`https://status2.inflite.ai${at}`, { method }), env, ctx);
test('before it’s ever looked it says it can’t tell, and any site may read that', async () => {
  const r = await ask('/now.json'), now = StatusNow.parse(await r.json()); assert.equal(now.state, 'unknown'); assert.equal(now.at, null); assert.equal(now.say, 'We can’t tell just now'); assert.ok(now.parts.length > 10 && now.parts.every((p) => p.state === 'unknown'));
  assert.equal(r.headers.get('access-control-allow-origin'), '*'); assert.equal(r.headers.get('cache-control'), 'no-store'); const p = await ask('/'); assert.equal(p.status, 200); assert.match(await p.text(), /can’t tell/); assert.equal(await (await ask('/', 'HEAD')).text(), '');
});
test('it takes the one address it has for its own, as it’s released', async () => {
  const { vars } = jsonc(readFileSync(join(import.meta.dirname, '../wrangler.jsonc'), 'utf8')) as { vars: Record<string, string> }, live = { ...env, ...vars, KEEP_KEY: 'k'.repeat(40) } as Env, at = async (own: string, method: string, path: string) => (await answer(new Request(own + path, { method, headers: { origin: own, 'content-type': 'application/json' }, body: '{}' }), live, ctx)).status;
  const own = 'https://status.inflite.ai'; assert.equal(await at(own, 'PUT', '/sub'), 400); assert.notEqual(await at(own, 'POST', '/owner/start'), 403); for (const no of ['https://status2.inflite.ai', 'https://other.example']) assert.equal(await at(no, 'PUT', '/sub'), 403, no);
});
test('nothing that’s for the services, or that isn’t there, is answered at its address', async () => {
  for (const [at, method] of [['/internal/status/owners', 'PUT'], [routes['status.owners'].path, routes['status.owners'].method], ['/v2/me', 'GET'], ['/now.json', 'POST'], ['/owner/nothing', 'POST'], ['/nothing', 'GET']] as const) { const r = await ask(at, method); assert.equal(r.status, 404, at); assert.equal(r.headers.get('access-control-allow-origin'), null); }
  assert.equal((await ask('/owner/incidents', 'POST')).status, 403, 'the owner’s own is there, and not for a page that isn’t this one');
  for (const [n, r] of Object.entries(statusRoutes)) assert.doesNotMatch(r.path, /^\/(internal|v2)\//, n);
});
test('there’s one list, of every part, once, and what the front door’s health says of each is there to be asked', () => {
  assert.deepEqual(list.map((p) => p.id).sort(), [...StatusPart.options].sort()); assert.equal(new Set(list.map((p) => p.name)).size, list.length); const health = routes.health.output.shape.parts.element.shape.id.options as readonly string[];
  for (const p of list) { assert.equal(p.group, p.id.startsWith('x-') ? 'relies' : 'own', p.id); if ('id' in p.how) assert.ok(health.includes(p.how.id), p.id); } assert.equal(partOf('open').how.by, 'page'); assert.ok(shown.some((p) => p.id === 'x-prices'), 'Money asks for prices, so it’s looked at'); assert.ok(shown.every((p) => p.how.by !== 'asking' || p.how.all.length > 0), 'and nothing’s shown that there’s nothing to ask of');
});
test('what it asks of others are hosts that InFlite’s own code uses, with nobody’s key or place', () => {
  const used = Object.values(files(['connectors', 'services/core/src', 'services/live/src', 'packages/server/src'], /\.ts$/)).map(uncommented).join('\n'), push = ['web.push.apple.com', 'fcm.googleapis.com'];
  for (const p of list) if (p.how.by === 'asking') for (const { url } of p.how.all) { const u = new URL(url); assert.equal(u.protocol, 'https:'); assert.ok(push.includes(u.hostname) ? used.includes(u.hostname.replace(/^web\./, '*.')) : used.includes(u.hostname), `${p.name}: ${u.hostname}`); assert.doesNotMatch(url, /key|token|account/i); }
});
test('its tables load, and what it serves is made without anything of InFlite’s', async () => {
  const db = testDb(join(import.meta.dirname, '../migrations')), { results } = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>(); for (const t of ['parts', 'checks', 'days', 'incidents', 'updates', 'subs', 'owners', 'seats', 'works']) assert.ok(results.some((r) => r.name === t), t);
  assert.ok(existsSync(join(build(mkdtempSync(join(tmpdir(), 'status-'))), 'robots.txt')));
});
