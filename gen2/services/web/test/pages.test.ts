import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import { openapi, served } from '../src/openapi.ts'; import { addressOf } from '../src/guard.ts'; import { policyOf } from '../src/headers.ts'; import { OWN, names, specOf, stage } from './fake.ts';
const hash = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
test('every place in the app is the app; anywhere else is too, and says 404', async () => {
  const s = stage(); for (const p of ['/', '/day/2026-12-21', '/people', '/apps/allow?client_id=x', '/join/abc', '/settings/connections']) assert.equal((await s.go(p)).status, 200, p); const no = await s.go('/wp-admin'); assert.equal(no.status, 404); assert.match(await no.text(), /<title>InFlite/);
  assert.equal((await s.go('/nothing.js')).status, 404); assert.equal((await s.go('/nothing.js')).headers.get('content-type'), 'text/plain; charset=utf-8'); assert.equal((await s.go('/people/')).headers.get('location'), `${OWN}/people`); assert.equal((await s.go('//evil.example/')).headers.get('location'), `${OWN}/evil.example`); assert.equal((await s.go('/day', { method: 'POST' })).status, 404);
});
test('the page allows its own scripts and what’s written into it, by hash, and nothing loose', async () => {
  const r = await stage().go('/'), p = r.headers.get('content-security-policy')!, part = (n: string) => p.split('; ').find((x) => x.startsWith(`${n} `))!; assert.equal(part('script-src'), `script-src 'self' ${hash('document.documentElement.dataset.on=1')}`); assert.equal(part('style-src'), `style-src 'self' ${hash('a{}')}`); assert.doesNotMatch(p, /unsafe|\*/); assert.match(p, /frame-ancestors 'none'/); assert.match(p, /connect-src 'self' wss:\/\/2\.inflite\.ai /);
  assert.equal(r.headers.get('cross-origin-opener-policy'), 'same-origin'); assert.match(r.headers.get('strict-transport-security')!, /max-age=63072000/); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.match(r.headers.get('permissions-policy')!, /publickey-credentials-get=\(self\).*microphone=\(self\).*geolocation=\(self\)/); assert.equal(r.headers.get('cache-control'), 'no-cache');
});
test('files: named by their content are kept for good, others are asked about; only Hive’s engine may compile', async () => {
  const s = stage(), of = async (p: string) => (await s.go(p)).headers; assert.match((await of('/app-ABCDEFGH.js')).get('cache-control')!, /immutable/); assert.equal((await of('/sw.js')).get('cache-control'), 'no-cache');
  assert.match((await of('/hive/local/engine.js')).get('content-security-policy')!, /wasm-unsafe-eval/); for (const p of ['/sw.js', '/app-ABCDEFGH.js', '/hive/local/download.js', '/']) assert.doesNotMatch((await of(p)).get('content-security-policy')!, /wasm/); assert.match((await of('/hive/local/download.js')).get('content-security-policy')!, /huggingface/);
  assert.match(policyOf('/weather/vendor/maplibre-gl-worker.mjs')!, /connect-src 'self' https:\/\/tiles\.openfreemap\.org;/); assert.doesNotMatch(policyOf('/weather/radarwork.js')!, /https:/);
});
test('the mail frame has no origin, runs one script, and shows pictures only when asked', async () => {
  const s = stage(), r = await s.go('/frame/mail'), p = r.headers.get('content-security-policy')!, script = /<script>([\s\S]*)<\/script>/.exec(await r.text())![1]!; assert.match(p, /^sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox;/); assert.ok(p.includes(`script-src ${hash(script)}`)); assert.match(p, /img-src data:;/); assert.match(p, /frame-ancestors 'self'/); assert.equal(r.headers.get('x-frame-options'), 'SAMEORIGIN'); assert.match((await s.go('/frame/mail?images=1')).headers.get('content-security-policy')!, /img-src data: https:;/);
});
test('the first generation’s Fitness has a page only this app may frame, with nothing loose in it', async () => {
  const s = stage(), r = await s.go('/frame/fitness'), p = r.headers.get('content-security-policy')!, html = await r.text(); assert.equal(r.status, 200); assert.equal(r.headers.get('x-frame-options'), 'SAMEORIGIN'); assert.match(p, /frame-ancestors 'self'/); assert.match(p, /script-src 'self';/); assert.doesNotMatch(p, /unsafe|\*/); assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)|<style|\sstyle=/);
  assert.match(r.headers.get('permissions-policy')!, /bluetooth=\(self\)/, 'a trainer is found over Bluetooth'); assert.equal((await s.go('/fitness')).headers.get('x-frame-options'), 'DENY');
});
test('what other programs look for', async () => {
  const s = stage(), t = await (await s.go('/.well-known/security.txt')).text(); assert.match(t, /^Contact: https:/m); assert.ok(Date.parse(/^Expires: (.+)$/m.exec(t)![1]!) > Date.now()); assert.equal((await s.go('/.well-known/change-password')).headers.get('location'), `${OWN}/settings`); assert.equal((await s.go('/.well-known/nothing')).status, 404); assert.equal((await s.go('/.well-known/apple-app-site-association')).status, 404);
  const a = stage({ env: { APPLE_APP: 'TEAM.example' } }); assert.match(await (await a.go('/.well-known/apple-app-site-association')).text(), /TEAM\.example/);
});
test('while the app is being put out, it says so', async () => { const s = stage({ env: { ASSETS: { fetch: async () => new Response('', { status: 404 }) } } }); const r = await s.go('/'); assert.equal(r.status, 503); assert.ok(r.headers.get('retry-after')); });
test('the API describes everything it serves and nothing it doesn’t', async () => {
  const r = await stage().go('/v2/openapi.json'), d = await r.json() as ReturnType<typeof openapi> & { paths: Record<string, Record<string, { operationId: string }>>; components: { schemas: Record<string, unknown> } }; assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const said = Object.values(d.paths).flatMap((p) => Object.values(p).map((o) => o.operationId)); assert.deepEqual(said.sort(), served.map(([n]) => n as string).sort()); for (const n of names.filter((n) => specOf(n).access === 'internal' || !specOf(n).path.startsWith('/v2/'))) assert.ok(!said.includes(n), n);
  const text = JSON.stringify(d); for (const [, name] of text.matchAll(/"#\/components\/schemas\/([^"]+)"/g)) assert.ok(name! in d.components.schemas, name); assert.doesNotMatch(text, /\$defs|\/internal\//);
});
test('one IPv6 home counts as one', () => { const of = (ip: string) => addressOf(new Request(OWN, { headers: { 'cf-connecting-ip': ip } })); assert.equal(of('2001:db8:1:2:3::4'), of('2001:db8:1:2::9')); assert.notEqual(of('2001:db8:1:2::9'), of('2001:db8:1:3::9')); assert.equal(of('192.0.2.1'), '192.0.2.1'); });
test('nothing is left on an answer to HEAD', async () => { const r = await stage().go('/', { method: 'HEAD' }); assert.equal(r.status, 200); assert.equal(await r.text(), ''); });
