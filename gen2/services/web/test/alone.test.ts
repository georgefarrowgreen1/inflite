// weather.inflite.ai: one app by itself, from the same build, at an address of its own.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { staysAlone } from '@inflite/contract/alone.ts';
import { INDEX, OWN, stage } from './fake.ts'; import { aloneAt } from '../src/old.ts';

const WX = 'https://weather.inflite.ai', HOME = 'https://inflite.ai', PAGE = INDEX.replace('<title>InFlite', '<meta name="inflite-alone" content="weather" data-home="__HOME__"><title>Weather');
const two = (env = {}) => {
  const s = stage({ env: { ALSO: `${HOME},${WX}`, ALONE: `${WX}=weather`, ...env } }), was = s.env.ASSETS, own: Record<string, [string, string]> = { 'index.html': [PAGE, 'text/html; charset=utf-8'], 'manifest.webmanifest': ['{"name":"Weather"}', 'application/manifest+json'], 'icon-192.png': ['its own', 'image/png'], 'sw.js': ['its worker', 'text/javascript'] };
  s.env.ASSETS = { fetch: async (r: Request) => { const f = /^\/alone\/weather\/(.+)$/.exec(new URL(r.url).pathname)?.[1], x = f && own[f]; return x ? new Response(x[0], { headers: { 'content-type': x[1] } }) : was.fetch(r); } }; return s;
};
const at = (s: ReturnType<typeof stage>, url: string, init: RequestInit = {}) => s.go(new Request(url, { redirect: 'manual', ...init }));

test('its page is Weather’s, and knows where InFlite is', async () => {
  const s = two(); for (const p of ['/', '/weather', '/weather/day/2026-12-26', '/weather/map', '/signin']) {
    const r = await at(s, WX + p), html = await r.text(); assert.equal(r.status, 200, p); assert.match(html, /<title>Weather</); assert.ok(html.includes(`data-home="${OWN}"`), 'where the rest of InFlite is'); assert.match(r.headers.get('cache-control')!, /^no-cache/); assert.match(r.headers.get('content-security-policy')!, /script-src 'self' 'sha256-/);
  }
  assert.match(await (await at(s, `${HOME}/weather`)).text(), /<title>InFlite</, 'and at InFlite’s it’s InFlite’s, with one page kept for each'); assert.match(await (await at(s, `${WX}/`)).text(), /<title>Weather</);
});
test('where the rest of InFlite is, is inflite.ai once that’s this InFlite’s', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ app: '3.0.1', build: '3.0.1', min: null })); const s = two({ HOME }); assert.ok((await (await at(s, `${WX}/`)).text()).includes(`data-home="${HOME}"`)); assert.equal((await at(s, `${WX}/people?a=1`)).headers.get('location'), `${HOME}/people?a=1`);
});
test('its icon, name and worker are its own, under the names every page uses', async () => {
  const s = two(), text = async (u: string) => (await at(s, u)).text(); assert.equal(await text(`${WX}/manifest.webmanifest`), '{"name":"Weather"}'); assert.equal(await text(`${WX}/icon-192.png`), 'its own'); assert.equal(await text(`${WX}/sw.js`), 'its worker'); assert.equal((await at(s, `${WX}/sw.js`)).headers.get('cache-control'), 'no-cache');
  assert.equal(await text(`${WX}/app-ABCDEFGH.js`), '1', 'and the rest are InFlite’s'); assert.equal(await text(`${HOME}/sw.js`), '2'); for (const o of [WX, HOME, OWN]) assert.equal((await at(s, `${o}/alone/weather/index.html`)).status, 404, 'nobody’s given them by any other name');
});
test('what isn’t weather opens InFlite, and never for good', async () => {
  const s = two(); for (const p of ['/people', '/item/itm_1', '/settings/look', '/day/2026-12-26?a=1', '/join', '/qr/abc', '/mail', '/apps/allow?x=1']) {
    const r = await at(s, WX + p); assert.equal(r.status, 302, p); assert.equal(r.headers.get('location'), OWN + p); assert.equal(r.headers.get('cache-control'), 'no-store');
  }
  // (something nobody has heard of is said to be nothing, there)
  assert.equal((await at(s, `${WX}/nowhere`)).status, 404);
  for (const [p, to] of [['/weather/', '/weather'], ['/index.html', '/'], ['/weather/map//', '/weather/map']] as const) { const r = await at(s, WX + p); assert.equal(r.status, 302, p); assert.equal(r.headers.get('location'), WX + to); assert.equal(r.headers.get('cache-control'), 'no-store'); }
});
test('nothing goes through to the first generation, or carries on from it', async () => {
  const s = two(), me = { cookie: `__Host-inflite=good; __Secure-account=${'a'.repeat(30)}`, origin: WX, 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' };
  for (const p of ['/api/session', '/api/weather/me', '/api/pigeon/messages']) { const r = await at(s, WX + p, { headers: { ...me, authorization: 'Bearer the-front-door-has-it' } }); assert.equal(r.status, 503, p); assert.equal(r.headers.get('retry-after'), '3600'); }
  for (const p of ['/gen1/api/pigeon/sync', '/weather/app.js', '/fitness/app.js']) assert.equal((await at(s, WX + p, { headers: me })).status, 404, p);
  const { app, build } = await (await at(s, `${WX}/version`)).json() as { app: string; build: string }; assert.equal(app, build, 'the older Weather’s open pages see that there’s something newer');
  const look = await at(s, `${WX}/v2/signin/current/look`, { method: 'POST', headers: me }); assert.deepEqual(await look.json(), { name: null, known: false, same: false, at: null, shut: true });
  const go = await at(s, `${WX}/v2/signin/current`, { method: 'POST', headers: me, body: '{"device":"Phone","zone":"Europe/London"}' }); assert.equal(go.status, 401); assert.deepEqual(s.gen1, []); assert.ok(!s.names().some((n) => n.startsWith('signin.gen1')), 'identity isn’t even asked');
});
test('what people ask of InFlite itself is answered there', async () => { const s = two(), r = await at(s, `${WX}/v2/spaces`, { headers: { ...s.as('good'), 'sec-fetch-site': 'same-origin' } }); assert.equal(r.status, 200); });
test('until it’s said, it’s nobody’s address', async () => {
  const s = stage({ env: { ALONE: `${WX}=weather` } }); assert.equal((await at(s, `${WX}/people`)).headers.get('location'), null, 'not one of ours yet'); assert.equal(aloneAt({}, WX), null); assert.equal(aloneAt({ ALONE: `${WX}=weather` }, WX), 'weather'); assert.equal(aloneAt({ ALONE: `${WX}=elsewhere` }, WX), null); assert.equal(aloneAt({ ALONE: `${WX}=weather` }, HOME), null);
});
test('which places are its own', () => {
  for (const p of ['/', '', '/weather', '/weather/anything', '/signin', '/welcome/back', '/undo', '/recover']) assert.ok(staysAlone('weather', p), p);
  for (const p of ['/weatherly', '/join', '/settings', '/settings/weather', '/day', '/stayed/hive', '/privacy', '/contact', '/people/weather']) assert.ok(!staysAlone('weather', p), p);
});
test('both sites say which address it is, everywhere it has to be said', () => {
  const read = (n: string) => JSON.parse(readFileSync(new URL(`../../${n}/wrangler.jsonc`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1').replace(/\s\/\/ .*$/gm, '')) as { vars: Record<string, string>; env: { next: { vars: Record<string, string> } } };
  for (const [name, own] of [['live', WX], ['next', 'https://1-weather.2-next.inflite.ai']] as const) { const of = (n: string) => name === 'live' ? read(n).vars : read(n).env.next.vars; assert.equal(of('web').ALONE, `${own}=weather`); assert.ok(of('web').ALSO!.split(',').includes(own)); for (const n of ['identity', 'live']) assert.ok(of(n).ORIGINS!.split(',').includes(own), n); }
});
