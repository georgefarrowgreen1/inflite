// The addresses InFlite 2 takes over: who answers each one with what's laid, and that staging's are never the live ones.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { resolve } from 'node:path';
import { siteOf } from '../cloud.mjs'; import { DOORS, HOMES, ORDER, PRACTICE, ZONE, routesOf, stepsOf, whose } from '../doors.mjs'; import { jsonc } from '../source.mjs';

type Vars = { HOME: string; HOSTS: string }; const file = jsonc(readFileSync(resolve(import.meta.dirname, '../../services/doors/wrangler.jsonc'), 'utf8')) as { vars: Vars; env: { next: { vars: Vars } } };
const WEB = 'inflite2-web', DOOR = 'inflite2-doors', live = (path: string, laid: Parameters<typeof whose>[2]) => whose('live', `https://${path}`, laid), every = (site: 'live' | 'next') => stepsOf(site).flatMap((s) => routesOf(site, s)), hostOf = (p: string) => p.split('/')[0]!;

test('the most exact route wins, as Cloudflare has it', () => {
  const wide = { pattern: 'inflite.ai/*', script: 'a' }, some = { pattern: 'inflite.ai/v2/*', script: 'b' }, hole = { pattern: 'inflite.ai/v2/x*', script: null };
  for (const laid of [[wide, some, hole], [hole, some, wide]]) { assert.equal(live('inflite.ai/', laid), 'a'); assert.equal(live('inflite.ai/v2/me', laid), 'b'); assert.equal(live('inflite.ai/v2/x/y?z=1', laid), null); assert.equal(live('inflite.ai/v2', laid), 'a', 'the slash is part of it'); }
  assert.equal(live('elsewhere.inflite.ai/', [wide]), null); assert.equal(live('inflitexai/', [wide]), null, 'a dot is a dot'); assert.equal(live('inflite.ai/', []), null);
});
test('with home laid, /auth, /account and /identity-recovery.css and .js are 1.0’s', () => {
  for (const p of ['/auth', '/auth/', '/auth/x', '/auth?u=1', '/account', '/account/', '/account/x', '/identity-recovery.css', '/identity-recovery.js']) assert.equal(live(`inflite.ai${p}`, ['home']), null, p);
  for (const p of ['/', '/day', '/?x=/auth', '/weather/', '/v2/me', '/v2/auth', '/api/x', '/version', '/sw.js', '/apps/allow']) assert.equal(live(`inflite.ai${p}`, ['home']), WEB, p); for (const p of ['/', '/v2/me']) assert.equal(live(`2.inflite.ai${p}`, ORDER), null, 'its own address is its own');
});
test('with a door laid, /api is 1.0’s', () => {
  for (const [step, host] of [['money', 'finance'], ['mail', 'email'], ['chat', 'chat'], ['fitness', 'fitness'], ['astra', 'astra'], ['spare', 'os'], ['spare', 'next']] as const) {
    for (const p of ['/', '/sw.js', '/apix', '/~/seen', '/x?y=/api/']) assert.equal(live(`${host}.inflite.ai${p}`, [step]), DOOR, host + p); for (const p of ['/api/', '/api/fitness/ride-stream', '/api/x?y=1']) assert.equal(live(`${host}.inflite.ai${p}`, [step]), null, host + p);
  }
  // (Weather by itself is InFlite 2 all through, but for what the older one's own pages ask its older one for)
  for (const p of ['/', '/sw.js', '/apix', '/weather/map', '/v2/me', '/people']) assert.equal(live(`weather.inflite.ai${p}`, ['weather']), WEB, p); for (const p of ['/api/', '/api/version', '/api/weather/unsubscribe?k=1']) assert.equal(live(`weather.inflite.ai${p}`, ['weather']), null, p);
  assert.equal(live('chat.inflite.ai/', ['weather', 'home']), null, 'and one that isn’t laid is as it was');
});
test('holes are laid before the wide one, and what stays before either', () => {
  for (const site of ['live', 'next'] as const) for (const s of stepsOf(site)) { const parts = routesOf(site, s).map((r) => r.part), at = (p: string) => parts.indexOf(p as never); assert.deepEqual(parts, [...parts].sort((a, b) => ['stay', 'holes', 'wide'].indexOf(a) - ['stay', 'holes', 'wide'].indexOf(b)), s); assert.ok(at('wide') >= 0); }
  // (whatever's stopped between two routes, /auth is never InFlite 2's)
  const all = routesOf('live', 'home'); for (let n = 0; n <= all.length; n++) { assert.equal(live('inflite.ai/auth/', all.slice(0, n)), null); assert.equal(live('inflite.ai/account/', all.slice(0, n)), null); }
  const back = [...all].reverse().filter((r) => r.part !== 'stay'); for (let n = 0; n <= back.length; n++) assert.equal(live('inflite.ai/auth/', back.slice(n)), null, 'going back too');
  assert.equal(live('inflite.ai/v2/me', all.filter((r) => r.part === 'stay')), WEB, 'what an open page still has to send, after going back');
});
test('georgefarrowgreen.com, account. and auth. are in no table', () => { for (const r of [...every('live'), ...every('next')]) { assert.ok(hostOf(r.pattern) === ZONE || hostOf(r.pattern).endsWith(`.${ZONE}`), r.pattern); assert.doesNotMatch(r.pattern, /^(account|auth|2|2-next)\.|georgefarrowgreen/); } });
test('every host in the Worker’s settings is in the table, and the other way', () => {
  for (const [site, vars] of [['live', file.vars], ['next', file.env.next.vars]] as const) {
    const said = vars.HOSTS.split(',').map((x) => x.split('=') as [string, string]), laid = every(site).filter((r) => r.script?.endsWith('doors')).map((r) => hostOf(r.pattern)); assert.deepEqual(said.map(([h]) => h).sort(), laid.sort(), site);
    for (const [h, app] of said) { assert.ok(['today', 'chat', 'weather', 'money', 'fitness', 'mail', 'astra'].includes(app), h); const step = stepsOf(site).find((s) => routesOf(site, s).some((r) => hostOf(r.pattern) === h))!; assert.equal(app, step === 'spare' ? 'today' : step, h); }
    assert.equal(vars.HOME, `https://${HOMES[site]}`);
  }
});
test('staging’s never name live', () => {
  const theirs = every('live').map((r) => hostOf(r.pattern)), names = every('live').flatMap((r) => r.script ?? []); for (const r of every('next')) { assert.ok(!theirs.includes(hostOf(r.pattern)), r.pattern); assert.ok(r.script === null || r.script.startsWith('inflite2-next-') && !names.includes(r.script), r.pattern); assert.match(hostOf(r.pattern), /\.2-next\.inflite\.ai$/, 'under the address its passkeys belong to'); }
});
test('every step is in the order once, and one nobody’s heard of says so', () => {
  assert.deepEqual([...ORDER].sort(), Object.keys(DOORS).sort()); assert.ok(Object.keys(PRACTICE).every((s) => ORDER.includes(s))); assert.ok(ORDER.indexOf('home') > ORDER.indexOf('mail') && ORDER.indexOf('chat') > ORDER.indexOf('home')); assert.deepEqual(stepsOf(siteOf('next')), ['weather', 'mail', 'home', 'chat', 'fitness']);
  assert.throws(() => routesOf('next', 'astra'), /no step called astra/); assert.throws(() => routesOf('live', 'constructor'), /no step/); assert.throws(() => routesOf('somewhere' as never, 'home'), /live, or next/);
});
