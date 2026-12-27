// An old address, as the Worker answers it: a page looks and goes on, everything else is the first generation's, and nothing in it lasts.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import { gzipSync } from 'node:zlib';
import { oldPlace, type OldApp } from '@inflite/contract/old.ts';
import doors from '../src/index.ts'; import { appAt, behind, type Env } from '../src/env.ts'; import { LOOK } from '../src/look.ts'; import { place } from '../src/where.ts';
import { jsonc } from '../../../tools/source.mjs';
// @ts-expect-error (the older Mail itself, which has no types)
import gen1Mail from '../../../../email/src/index.js';

const HOSTS = (jsonc(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')) as { vars: { HOSTS: string } }).vars.HOSTS + ',weather.inflite.ai=weather' /* (Weather's address is Weather itself now, and not a door: tools/doors.mjs. A door can still lead to it, as it does from the others) */, HOME = 'https://inflite.ai', KEY = 'k'.repeat(43), ID = '0b9f2c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e';
const migrations = new URL('../migrations/', import.meta.url), DAY = new Date().toISOString().slice(0, 10);
/** `down`: the first generation has gone. `full`: nothing can be counted. */
function world(o: { down?: boolean; full?: boolean } = {}) {
  const db = new DatabaseSync(':memory:'); for (const f of readdirSync(migrations).sort()) db.exec(readFileSync(new URL(f, migrations), 'utf8'));
  const asked: [string, Request][] = [], later: Promise<unknown>[] = [], door = (n: string) => ({ async fetch(r: Request) { asked.push([n, r]); if (o.down) throw new TypeError('gone'); return new Response(n, { status: 206, headers: { 'set-cookie': 'a=1' } }); } });
  const DB = { prepare: (sql: string) => ({ bind: (...v: string[]) => ({ async run() { if (o.full) throw new Error('full'); db.prepare(sql).run(...v); } }) }) };
  const env = { APPS: door('apps'), EMAIL: door('email'), TODAY: door('today'), NEXT: door('next'), HOME, HOSTS, DB } as unknown as Env;
  return { env, asked, ask: async (url: string, i?: RequestInit) => { const r = await doors.fetch(new Request(url, i), env, { waitUntil: (p) => { later.push(p); } }); await Promise.all(later); return r; }, counted: () => Object.fromEntries(db.prepare('SELECT day, host, what, n FROM seen').all().map((x) => { assert.equal(x.day, DAY); return [`${String(x.host).split('.')[0]} ${x.what}`, x.n]; })), rows: () => db.prepare('SELECT * FROM seen').all() };
}
const PAGE = { headers: { 'sec-fetch-dest': 'document', accept: 'text/html' } }, OLDER = { headers: { ...PAGE.headers, cookie: 'account=x; __Host-older=1' } }, leads = (html: string) => /data-to="([^"]*)"/.exec(html)?.[1]?.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));

test('a page gets the check, a script gets 1.0’s', async () => {
  const w = world(), r = await w.ask('https://weather.inflite.ai/', PAGE), html = await r.text(); assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.match(html, /Taking you to Weather/); assert.equal(leads(html), 'https://inflite.ai/weather/'); assert.equal(w.asked.length, 0); assert.deepEqual(w.counted(), { 'weather opened': 1 });
  // (an older browser doesn't say what it wants a thing for, but says it'll take a page)
  assert.match(await (await w.ask('https://chat.inflite.ai/', { headers: { accept: 'text/html,*/*' } })).text(), /Taking you to Chat/);
  for (const [at, i] of [['app.js', { headers: { 'sec-fetch-dest': 'script' } }], ['', { headers: { 'sec-fetch-dest': 'iframe', accept: 'text/html' } }], ['', { ...PAGE, method: 'POST' }], ['og.jpg', PAGE], ['version', {}]] as const) { const x = await w.ask(`https://weather.inflite.ai/${at}`, i); assert.equal(await x.text(), 'apps', at); assert.equal(x.status, 206); assert.equal(x.headers.get('set-cookie'), 'a=1', 'what it says comes back as it is'); }
  const sent = new Request('https://email.inflite.ai/body/x?y=1', { method: 'POST', body: 'hello' }); await doors.fetch(sent, w.env, { waitUntil() {} }); assert.equal(w.asked.at(-1)![1], sent, 'the same request, not a copy'); assert.equal(w.asked.at(-1)![0], 'email');
  assert.deepEqual(w.counted(), { 'weather opened': 1, 'chat opened': 1 });
});
test('/api is never answered here, even when a link in an email opens one', async () => {
  const w = world(); for (const i of [PAGE, OLDER, {}, { method: 'POST', body: '{}' }]) assert.equal(await (await w.ask('https://weather.inflite.ai/api/weather/unsubscribe?k=1', i)).text(), 'apps'); assert.deepEqual(w.counted(), { 'weather call': 4 }); assert.match(await (await w.ask('https://weather.inflite.ai/apix', PAGE)).text(), /Taking you/);
});
test('Mail and the front have Workers of their own, so has next.inflite.ai, and the rest share one', () => { const { env } = world(); assert.equal(behind(env, 'today', 'next.inflite.ai'), env.NEXT); assert.equal(behind(env, 'today', 'os.inflite.ai'), env.TODAY); assert.equal(behind(env, 'mail'), env.EMAIL); for (const a of ['chat', 'weather', 'money', 'fitness', 'astra'] as const) assert.equal(behind(env, a), env.APPS); });
test('an address that isn’t one of them is nobody’s', async () => { const w = world(); for (const h of ['inflite.ai', '2.inflite.ai', 'account.inflite.ai', 'chat.inflite.ai.example']) assert.equal((await w.ask(`https://${h}/`, PAGE)).status, 404, h); assert.equal(appAt(w.env, '=chat'), null); assert.equal(w.asked.length, 0); assert.deepEqual(w.rows(), []); });
test('the cookie lasts an hour and is this address’s only', async () => {
  const w = world(), r = await w.ask('https://email.inflite.ai/~/older', PAGE); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/'); assert.equal(r.headers.get('set-cookie'), '__Host-older=1; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=3600', 'no Domain, so no other address is given it');
  assert.equal(await (await w.ask('https://email.inflite.ai/', OLDER)).text(), 'email'); assert.deepEqual(w.counted(), { 'email older': 1 });
  assert.match((await w.ask('https://email.inflite.ai/~/stop')).headers.get('set-cookie')!, /^__Host-older=; .*Max-Age=0$/); for (const cookie of ['__Host-older=', '__Host-older=10', 'x__Host-older=1']) assert.match(await (await w.ask('https://email.inflite.ai/', { headers: { ...PAGE.headers, cookie } })).text(), /Taking you/, cookie);
});
test('the older Mail opens at its own address, though by itself it would send its page on to inflite.ai', async () => {
  const w = world(), ASSETS = { fetch: async () => new Response('the older Mail', { headers: { 'content-type': 'text/html' } }) }, asked: Request[] = [], mail = { fetch: (r: Request) => { asked.push(r); return (gen1Mail as { fetch(r: Request, env: object, ctx: object): Promise<Response> }).fetch(r, { ASSETS, HUB_ORIGIN: HOME }, {}); } }; w.env.EMAIL = mail;
  assert.equal((await mail.fetch(new Request('https://email.inflite.ai/', PAGE))).headers.get('location'), 'https://inflite.ai/mail/standalone/', 'where, after the switch, there’s no older Mail: what it kept at this address would never be sent');
  // (a browser that doesn't say what it wants a thing for is sent on too)
  for (const headers of [OLDER.headers, { accept: 'text/html', cookie: OLDER.headers.cookie }]) { const r = await w.ask('https://email.inflite.ai/?code=x', { headers }); assert.equal(r.status, 200); assert.equal(await r.text(), 'the older Mail'); const got = asked.at(-1)!; assert.equal(got.url, 'https://email.inflite.ai/?code=x'); assert.equal(got.headers.get('cookie'), OLDER.headers.cookie, 'and all else as it came'); }
  assert.deepEqual(w.counted(), { 'email older': 2 });
});
test('no permanent redirect anywhere, and nothing of ours is kept', async () => {
  const w = world({ down: true }), t: string[] = []; const was = console.error; console.error = (x: string) => { t.push(x); }; try {
    for (const host of HOSTS.split(',').map((x) => x.split('=')[0]!)) for (const p of ['/', '/x', '/~/older', '/~/stop', '/~/to?at=%2F', '/~/look.js', '/~/none', '/sw.js', '/weather/sw.js', '/api/x', '/a.js']) for (const i of [PAGE, OLDER, {}]) { const r = await w.ask(`https://${host}${p}`, i); assert.ok(![301, 308].includes(r.status), p); assert.match(r.headers.get('cache-control')!, /^no-(store|cache)$/, p); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); if (r.status === 302) assert.match(r.headers.get('location')!, /^(\/$|https:\/\/inflite\.ai\/)/); }
  } finally { console.error = was; }
  for (const x of t) assert.deepEqual(Object.keys(JSON.parse(x) as object), ['where', 'app', 'why'], 'what’s written down says which app, and nothing of what was asked');
});
test('counting from another site is refused, and so is anything but the two things', async () => {
  const w = world(), say = async (origin: string | null, body: string, method = 'POST') => (await w.ask('https://chat.inflite.ai/~/seen', { method, ...(method === 'POST' ? { body } : {}), headers: origin ? { origin } : {} })).status, ours = 'https://chat.inflite.ai';
  assert.equal(await say(ours, '{"what":"on"}'), 204); assert.equal(await say(ours, '{"what":"waiting"}'), 204); assert.equal(await say(ours, '{"what":"on"}'), 204);
  for (const o of [null, 'null', 'https://elsewhere.example', 'https://email.inflite.ai', 'http://chat.inflite.ai']) assert.equal(await say(o, '{"what":"on"}'), 403, String(o)); for (const b of ['', 'null', '[]', '{"what":"older"}', '{"what":"maya"}', '{"what":{"on":1}}']) assert.equal(await say(ours, b), 400, b); assert.equal(await say(ours, '', 'GET'), 405);
  assert.deepEqual(w.counted(), { 'chat on': 2, 'chat waiting': 1 });
});
test('nothing about who asked is kept', async () => {
  const w = world(), who = { 'cf-connecting-ip': '192.0.2.7', 'user-agent': 'maya’s phone'.replace('’', "'"), cookie: 'account=maya', referer: 'https://maya.example/' }; await w.ask('https://chat.inflite.ai/?who=maya', { headers: { ...PAGE.headers, ...who } }); await w.ask('https://chat.inflite.ai/sw.js', { headers: who }); await w.ask('https://chat.inflite.ai/api/x', { headers: who });
  assert.deepEqual(w.rows().map((x) => ({ ...x })), ['call', 'opened', 'worker'].map((what) => ({ day: DAY, host: 'chat.inflite.ai', what, n: 1 })));
});
test('the stand-in may fetch its notifications’ icon, and nothing else', async () => {
  const r = await world().ask('https://chat.inflite.ai/sw.js'), [icon] = /https:[^"]+\.png/.exec(await r.text())!; assert.equal(r.headers.get('content-security-policy'), `default-src 'none'; img-src ${new URL(icon!).origin}`);
});
test('when it can’t be counted, nobody notices', async (t) => { t.mock.method(console, 'error', () => {}); const w = world({ full: true }); assert.equal((await w.ask('https://chat.inflite.ai/', PAGE)).status, 200); assert.equal(await (await w.ask('https://chat.inflite.ai/', OLDER)).text(), 'apps'); assert.equal((await w.ask('https://chat.inflite.ai/~/seen', { method: 'POST', body: '{"what":"on"}', headers: { origin: 'https://chat.inflite.ai' } })).status, 204); });
test('1.0 gone: still a way to InFlite, and no answer that a page takes for signed out', async (t) => {
  t.mock.method(console, 'error', () => {}); const w = world({ down: true }), r = await w.ask('https://chat.inflite.ai/', OLDER), html = await r.text(); assert.equal(r.status, 503); assert.match(html, /The older Chat isn’t answering/); assert.match(html, /href="https:\/\/inflite\.ai\/chats\/"/); assert.doesNotMatch(html, /~\/older/, 'nothing to open'); assert.match(r.headers.get('set-cookie')!, /Max-Age=0/, 'and next time it looks again');
  assert.match(await (await w.ask('https://chat.inflite.ai/', PAGE)).text(), /Taking you to Chat/, 'who never asked for it notices nothing'); const api = await w.ask('https://chat.inflite.ai/api/pigeon/pulse', { method: 'POST' }); assert.equal(api.status, 503); assert.equal(api.headers.get('retry-after'), '3600');
});
test('a tapped notification goes where that is now, and nowhere else', async () => {
  const w = world(), to = async (host: string, at?: string) => (await w.ask(`https://${host}.inflite.ai/~/to${at === undefined ? '' : `?at=${encodeURIComponent(at)}`}`)).headers.get('location');
  assert.equal(await to('email', '/'), 'https://inflite.ai/mail/'); assert.equal(await to('chat', '/pigeon/'), 'https://inflite.ai/pigeon/'); assert.equal(await to('weather', '/?lat=50.87&lon=0.01&name=Lewes'), 'https://inflite.ai/weather/?lat=50.87&lon=0.01&name=Lewes'); assert.equal(await to('fitness'), 'https://inflite.ai/fitness/');
  for (const bad of ['//elsewhere.example/', '/\\elsewhere.example', 'https://elsewhere.example/', '\\\\elsewhere.example', '', '@elsewhere.example', '/\\', '\\', '/\t/', '/\t/elsewhere.example', '//[']) for (const h of ['os', 'chat']) assert.equal(new URL((await to(h, bad))!).origin, HOME, `${h} ${bad}`);
});
test('what a door leads to is what the app has for that address, whichever way it’s written', () => {
  const now = (u: string) => { const x = new URL(u, HOME); return oldPlace('today', x.pathname, x.hash, x.search); }, apps = HOSTS.split(',').map((x) => x.split('=')[1] as OldApp); assert.equal(new Set(apps).size, 7);
  // (`#open=` comes through whole, and so does every other)
  assert.deepEqual(now(place('chat', '/') + `#open=${ID}`), { to: `/people/chat/${ID}` }); assert.deepEqual(now(place('mail', '/') + '#thread=abc_1-2'), { to: '/mail/g1_abc_1-2' });
  for (const app of apps) if (app !== 'astra') for (const path of ['/', '/in/', '/in', '/pigeon/', '/tracker', '/markets/', '/calendar/', '/notes', '/weather/', '/anything', '/index.html']) for (const hash of ['', `#open=${ID}`, '#thread=abc', '#day=2026-12-26', '#radar', '#s=VOD.L', '#act=s_12', '#plan', `#reset=${KEY}`, `#verify=${KEY}`, '#later', '#flightlog', '#go=%2Fweather%2F%23radar', '#nothing']) for (const search of ['', '?lat=50.87&lon=0.01&name=Lewes']) {
    // (what was never an address of 1.0's is that app's own first page, not a dead end)
    const was = oldPlace(app, path, hash, search); if (was || app === 'today') assert.deepEqual(now(place(app, path, search) + hash), was, `${app} ${path}${search}${hash}`); else assert.equal(place(app, path), place(app, '/'), `${app} ${path}`);
  }
  // (Astra had no address at inflite.ai, so the table has none for it there: it goes to ours)
  assert.equal(place('astra', '/'), '/astra'); assert.equal(place('astra', '/anything'), '/astra');
  assert.equal(place('today', '//elsewhere.example/'), '/elsewhere.example/');
});
test('the page is whole by itself, small, and says it without a script', async () => {
  const w = world(), r = await w.ask('https://finance.inflite.ai/?a="><script>alert(1)</script>&b=1', PAGE), html = await r.text(), policy = r.headers.get('content-security-policy')!;
  assert.equal(leads(html), 'https://inflite.ai/markets/?a=%22%3E%3Cscript%3Ealert(1)%3C/script%3E&b=1'); assert.doesNotMatch(html, /alert\(1\)<\/script>/); assert.match(html, /<noscript><h1>Markets is Money now, in InFlite<\/h1><nav><a class="go" href="https:\/\/inflite\.ai\/markets\//);
  const style = /<style>([\s\S]*?)<\/style>/.exec(html)![1]!, hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(style))).toString('base64'); assert.ok(policy.includes(`style-src 'sha256-${hash}'`)); assert.doesNotMatch(policy, /unsafe|\*/); assert.equal(r.headers.get('referrer-policy'), 'same-origin', 'with none at all, some browsers say what it counts comes from nowhere, and it’s refused'); assert.doesNotMatch(html.replace(/<style>[\s\S]*?<\/style>/, ''), /\sstyle=|\son\w+=|<script>/); assert.ok(html.includes('role="status"'));
  assert.ok(gzipSync(html).length + gzipSync(LOOK).length < 7168, `${gzipSync(html).length} and ${gzipSync(LOOK).length} bytes`);
  // (its colours and sizes are InFlite's own, written in)
  const tokens = readFileSync(new URL('../../../packages/ui/src/tokens.css', import.meta.url), 'utf8').replace(/\s+/g, ''); for (const [, name, a, b] of style.matchAll(/--(ground|ink|mut|btn):light-dark\((#\w+),(#\w+)\)/g)) assert.ok(tokens.includes(`--${name}:light-dark(${a},${b})`), `${name} is ${a}, ${b}`); for (const c of ['#b0e52f', '#10150d', '#5a8bff']) assert.ok(style.includes(c) && tokens.includes(c));
});
test('only how often is counted, and only these things', () => {
  const db = new DatabaseSync(':memory:'); for (const f of readdirSync(migrations).sort()) db.exec(readFileSync(new URL(f, migrations), 'utf8')); assert.throws(() => db.prepare("INSERT INTO seen VALUES ('2026-12-26', 'chat.inflite.ai', 'who', 1)").run()); assert.deepEqual(db.prepare('PRAGMA table_info(seen)').all().map((c) => c.name), ['day', 'host', 'what', 'n']);
});
