import { test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { PARTS, stillThere } from '@inflite/contract/older.ts';
import { before, older, table, type Count } from '../across.mjs'; import { siteOf, type Run, type Site } from '../cloud.mjs'; import { routesOf, whose, type Laid } from '../doors.mjs'; import { asked, backWrong, give, giveBack, looked, plan, wayBack, type How } from '../switch.mjs'; import { laidOf, strange, zone, type Ask, type Route } from '../zone.mjs';

const TOKEN = 'a-token-nobody-may-see-0123456789', NOW = Date.parse('2027-05-04T10:00:00Z'), DAY = 864e5, live = siteOf('live'), next = siteOf('next'), bare = (r: Laid) => `${r.pattern} ${r.script}`, names = (l: Laid[]) => l.map(bare).sort();
const rowsOf = (site: Site, step: string, stay = true) => routesOf(site, step).filter((r) => stay || r.part !== 'stay');
/** A Cloudflare with one zone, and the two InFlites behind it as its routes have them. The clock is the test's: waiting moves it on. */
function world(site: Site, laid: Route[] = [], over: { /** what's asked outside, when it isn't as it should be */ web?: (u: URL, t: number) => Response | null; /** a call to Cloudflare that fails */ api?: (method: string, pattern: string, n: number) => Response | Error | null; rows?: Record<string, object[] | null>; version?: string } = {}) {
  let t = NOW, n = 0; const routes: Route[] = laid.map((r, i) => ({ ...r, id: `r${i}` })), did: string[] = [], lines: string[] = [], sql: string[] = [], calls: Request[] = [], settings = new Map<string, number>(), version = over.version ?? '2.5.1';
  const said = (v: unknown, status = 200) => Response.json(status < 400 ? { success: true, result: v } : { success: false, errors: [{ code: 10000, message: `Authentication error for ${TOKEN}` }] }, { status });
  const fetch_ = (async (at: string, init: RequestInit = {}) => {
    const r = new Request(at, init), u = new URL(at); calls.push(r); n++; if (r.headers.get('authorization') !== `Bearer ${TOKEN}`) return said(null, 403); if (u.pathname === '/client/v4/zones') return said([{ id: 'z1' }]);
    const b = r.method === 'POST' ? await r.json() as { pattern: string; script?: string } : null, id = u.pathname.split('/').at(-1), one = routes.find((x) => x.id === id), odd = over.api?.(r.method, b?.pattern ?? one?.pattern ?? '', n); if (odd instanceof Error) throw odd; if (odd) return odd;
    if (r.method === 'GET') return said(routes.map(({ script, ...x }) => script ? { ...x, script } : x));
    if (r.method === 'POST') { if (routes.some((x) => x.pattern === b!.pattern)) return said(null, 409); routes.push({ id: `n${n}`, pattern: b!.pattern, script: b!.script ?? null }); did.push(`+ ${b!.pattern}`); return said({ id: `n${n}` }); }
    if (!one) return said(null, 404); routes.splice(routes.indexOf(one), 1); did.push(`- ${one.pattern}`); return said({ id });
  }) as unknown as typeof fetch;
  const run: Run = async (_s, service, args) => {
    const line = args.join(' '); if (line === 'auth token --json') return { ok: true, out: `A word first\n${JSON.stringify({ type: 'oauth', token: TOKEN })}`, err: '' }; const q = args.at(-1)!, db = args[2]!; sql.push(`${db}: ${q}`); const rows = (r: object[]) => ({ ok: true, out: JSON.stringify([{ results: r }]), err: '' });
    if (/^INSERT INTO settings/.test(q)) { const at = Number(/'moved_at', '(\d+)', \1\)/.exec(q)![1]); if (!settings.has('moved_at')) settings.set('moved_at', at); did.push('noted'); return rows([]); } if (/^DELETE FROM settings/.test(q)) { if (settings.delete('moved_at')) did.push('unnoted'); return rows([]); }
    for (const [k, v] of Object.entries(over.rows ?? {})) if (`${db}: ${q}`.includes(k)) return v ? rows(v) : { ok: false, out: '', err: 'timed out' }; if (q.includes("k = 'moved_at'")) return rows([...settings.values()].map((at) => ({ at }))); return rows([]);
  };
  const page2 = '<script type="module" crossorigin src="/assets/app-AAAA.js"></script>', page = (b: string, type = 'text/html; charset=utf-8', status = 200, h = {}) => new Response(status === 204 ? null : b, { status, headers: { 'content-type': type, ...h } }), js = 'text/javascript; charset=utf-8', own = `https://${site.services.web!.vars.ORIGIN!.slice(8)}`;
  const ask: Ask = async (at, o) => {
    const u = new URL(at), odd = over.web?.(u, t); if (odd) return odd; const w = u.origin === own ? 'web' : whose(site, at, routes as Laid[]) ?? '1.0', p = u.pathname;
    if (/doors$/.test(w)) return p === '/sw.js' ? page("self.addEventListener('push', () => {});", js) : p.startsWith('/api/') ? page('{}', 'application/json', 404) : page('<script src="/~/look.js"></script>'); if (/status$/.test(w)) return p === '/now.json' ? Response.json({ parts: [] }) : page('Status');
    if (w === '1.0') return p === '/sw.js' ? page("self.addEventListener('fetch', () => {});", js) : p === '/version' ? Response.json({ build: '1.0.9' }) : p.startsWith('/api/') ? page('{}', 'application/json', 404) : /recovery\.js$/.test(p) ? page('let a', js) : /recovery\.css$/.test(p) ? page('a{}', 'text/css') : p.startsWith('/v2/') ? page('Not found', 'text/html', 404) : page('<title>The older InFlite</title>');
    if (p === '/v2/openapi.json') return Response.json({ info: { version } }); if (p === '/v2/signin/start') return Response.json({ ceremony: 'c', options: { rpId: site.name === 'live' ? 'inflite.ai' : '2-next.inflite.ai' } }, { status: o?.method === 'POST' ? 200 : 405 }); if (p.startsWith('/v2/')) return page('{}', 'application/json', 404);
    if (p === '/version') return Response.json({ app: version, build: version, min: null }); if (p === '/sw.js') return page('const VERSION = "abc123";', js); if (p.startsWith('/api/')) return page('{}', 'application/json', 503); if (p === '/weather/' && u.origin !== own) return page('', 'text/html', 302, { location: '/weather' }); if (p.startsWith('/.well-known/')) return Response.json({ webcredentials: {} }); return page(page2);
  };
  const notes: Record<string, unknown>[] = [], how: How = { run, fetch: fetch_, ask, env: {}, pause: 0, say: (l) => lines.push(l), now: () => t, wait: async (ms) => { t += ms; }, ready: async () => [], keep: (x) => { notes.push(x as Record<string, unknown>); }, times: { try: 120_000, watch: 120_000, bad: 20_000, every: 4_000 } };
  return { routes, did, lines, said: () => lines.join('\n'), sql, calls, notes, how, settings, passed: () => t - NOW, later: (ms: number) => { t += ms; } };
}

/* ---- giving and going back ---- */
test('says and does nothing without --go', async () => {
  const w = world(live), { now: _, ...how } = w.how, text = await plan(live, 'home', how); assert.match(text, /sent from this InFlite on another, can go again/); assert.doesNotMatch(await plan(live, 'weather', how), /go again/); assert.deepEqual(w.did, []); assert.deepEqual(w.notes, []); assert.ok(w.calls.every((r) => r.method === 'GET')); assert.ok(!w.sql.some((q) => /INSERT|DELETE|UPDATE/.test(q)));
  assert.ok(text.indexOf('inflite.ai/auth*') < text.indexOf('inflite.ai/*')); assert.match(text, /Nothing stands in the way/); assert.match(text, /Nothing was changed\. Add --go/); assert.match(text, /node tools\/switch\.mjs live home --back$/);
  assert.deepEqual(asked(['live', 'home']), { site: 'live', step: 'home' }); assert.match(await plan(live, 'home', { ...how, ready: async () => [{ kind: 'switch', what: 'There’s no backup.', how: 'Make one.' }] }), /It would stop, until:\n {2}- There’s no backup\.\n {4}Make one\./);
});
test('holes before the wide one, and off after it', async () => {
  const w = world(live); assert.ok(await give(live, 'home', w.how)); const holes = ['inflite.ai/auth*', 'inflite.ai/account*', 'inflite.ai/identity-recovery*'];
  assert.deepEqual(w.did, ['+ inflite.ai/v2/*', ...holes.map((h) => `+ ${h}`), '+ inflite.ai/*', 'noted']); assert.deepEqual(names(w.routes), names(rowsOf(live, 'home'))); assert.equal(w.settings.get('moved_at'), NOW); assert.ok(w.passed() >= 120_000, 'and watched for two minutes');
  assert.match(w.said(), /inflite\.ai is this InFlite’s now/); assert.match(w.said(), /node tools\/switch\.mjs live home --back$/); w.did.length = 0; assert.ok(await giveBack(live, 'home', w.how));
  assert.deepEqual(w.did, ['- inflite.ai/*', ...[...holes].reverse().map((h) => `- ${h}`), 'unnoted']); assert.deepEqual(names(w.routes), ['inflite.ai/v2/* inflite2-web'], '/v2 stays, for a page that’s still open'); assert.match(w.said(), /Devices go back the next time they’re opened with a connection\./);
  assert.ok(await giveBack(live, 'home', { ...w.how, all: true })); assert.deepEqual(w.routes, []);
});
test('tries /v2 first, and lays nothing more if it doesn’t answer', async () => {
  for (const [why, web] of [[/doesn’t answer yet/, (u: URL) => u.host === 'inflite.ai' && u.pathname.startsWith('/v2/') ? new Response('', { status: 404 }) : null], [/answers as 2\.4\.9/, (u: URL) => u.host === 'inflite.ai' && u.pathname === '/v2/openapi.json' ? Response.json({ info: { version: '2.4.9' } }) : null], [/for passkeys of 2\.inflite\.ai/, (u: URL) => u.host === 'inflite.ai' && u.pathname === '/v2/signin/start' ? Response.json({ options: { rpId: '2.inflite.ai' } }) : null]] as const) {
    const w = world(live, [], { web }); assert.equal(await give(live, 'home', w.how), false); assert.deepEqual(w.did, ['+ inflite.ai/v2/*', '- inflite.ai/v2/*']); assert.deepEqual(w.routes, []); assert.match(w.said(), why); assert.ok(w.passed() >= 120_000, 'it has two minutes to reach everywhere');
  }
  // (one that takes a while to reach everywhere isn't wrong)
  const w = world(live, [], { web: (u, t) => u.host === 'inflite.ai' && u.pathname.startsWith('/v2/') && t < NOW + 40_000 ? new Response('', { status: 404 }) : null }); assert.ok(await give(live, 'home', w.how)); assert.equal(laidOf(live, w.routes).all[0], 'home');
});
test('a bad check puts back exactly what was there', async () => {
  const other = { pattern: 'www.inflite.ai/*', script: 'someone-elses' }, bad: [RegExp, (u: URL) => Response | null][] = [
    [/inflite\.ai\/auth\/ is this InFlite’s page/, (u) => u.pathname === '/auth/' ? new Response('<script type="module" src="/assets/app-AAAA.js"></script>') : null], [/account\.inflite\.ai\/version answered 404/, (u) => u.host === 'account.inflite.ai' ? new Response('', { status: 404 }) : null],
    [/inflite\.ai\/api\/session answered 401/, (u) => u.pathname === '/api/session' ? new Response('', { status: 401 }) : null], [/inflite\.ai\/weather\/ answered 308/, (u) => u.pathname === '/weather/' ? new Response(null, { status: 308 }) : null], [/inflite\.ai\/sw\.js isn’t/, (u) => u.host === 'inflite.ai' && u.pathname === '/sw.js' ? new Response('old') : null],
    [/inflite\.ai\/ is an older page/, (u) => u.host === 'inflite.ai' && u.pathname === '/' ? new Response('<script type="module" src="/assets/app-OLD.js"></script>') : null], [/inflite\.ai\/version doesn’t say/, (u) => u.host === 'inflite.ai' && u.pathname === '/version' ? Response.json({ build: '1.0.9' }) : null], [/didn’t answer/, (u) => { if (u.pathname === '/identity-recovery.css') throw new Error('reset'); return null; }]];
  for (const [why, web] of bad) {
    // (only once it's laid: before that, it's as it always was)
    const w: ReturnType<typeof world> = world(live, [other], { web: (u) => w.routes.some((r) => r.pattern === 'inflite.ai/*') ? web(u) : null }); assert.equal(await give(live, 'home', w.how), false, String(why));
    assert.deepEqual(names(w.routes), names([other, rowsOf(live, 'home')[0]!]), 'and /v2, which it stays at'); assert.match(w.said(), why); assert.equal(w.settings.size, 0); assert.ok(w.passed() >= 20_000 && w.passed() < 60_000, 'after twenty seconds');
  }
  const blip = world(live, [], { web: (u, t) => t > NOW + 30_000 && t < NOW + 45_000 && u.pathname === '/api/session' ? new Response('', { status: 500 }) : null }); assert.ok(await give(live, 'home', blip.how), 'wrong for less than that is waited for'); assert.match(blip.said(), /Not right yet/);
});
test('stopped between two routes, run again, ends the same', async () => {
  const all = rowsOf(live, 'home'); for (let n = 1; n <= all.length; n++) { const w = world(live, all.slice(0, n).map((r) => ({ pattern: r.pattern, script: r.script }))); assert.ok(await give(live, 'home', w.how), String(n)); assert.deepEqual(names(w.routes), names(all)); assert.equal(w.did.filter((d) => d.startsWith('+')).length, all.length - n); assert.equal(w.settings.size, 1); }
  // and going back
  const order = [...rowsOf(live, 'home', false)].reverse(); for (let n = 0; n <= order.length; n++) { const w = world(live, all.filter((r) => !order.slice(0, n).includes(r)).map((r) => ({ pattern: r.pattern, script: r.script }))); assert.ok(await giveBack(live, 'home', w.how)); assert.deepEqual(names(w.routes), names(all.slice(0, 1))); }
  const w = world(live, all.map((r) => ({ pattern: r.pattern, script: r.script }))); w.settings.set('moved_at', 5); assert.ok(await give(live, 'home', w.how)); assert.equal(w.settings.get('moved_at'), 5, 'it’s still from when it first moved');
});
test('run again once it’s there, and /v2 has stopped answering, it goes back whole', async () => {
  const w = world(live, rowsOf(live, 'home').map((r) => ({ pattern: r.pattern, script: r.script })), { web: (u) => u.host === 'inflite.ai' && u.pathname.startsWith('/v2/') ? new Response('', { status: 502 }) : null }); w.settings.set('moved_at', 5);
  assert.equal(await give(live, 'home', w.how), false); assert.deepEqual(names(w.routes), ['inflite.ai/v2/* inflite2-web']); assert.equal(w.settings.size, 0);
});
test('Cloudflare that stumbles is asked again, and what it did without saying so isn’t done twice', async () => {
  let once = true; const w = world(live, [], { api: (m, p) => m === 'POST' && p === 'inflite.ai/account*' && once ? (once = false, new Error('reset')) : null }); assert.ok(await give(live, 'home', w.how)); assert.deepEqual(names(w.routes), names(rowsOf(live, 'home')));
  const lost = world(live, [], { rows: { "SELECT at FROM settings": [] } }); assert.equal(await give(live, 'home', lost.how), false); assert.equal(lost.routes.length, 1); assert.match(lost.said(), /When it moved couldn’t be written down/);
  const dead = world(live, [], { api: (m, p) => m === 'POST' && p === 'inflite.ai/*' ? new Response('no', { status: 500 }) : null }); assert.equal(await give(live, 'home', dead.how), false); assert.deepEqual(names(dead.routes), ['inflite.ai/v2/* inflite2-web']); assert.match(dead.said(), /Cloudflare answered 500/);
  const stuck = world(live, rowsOf(live, 'home').map((r) => ({ pattern: r.pattern, script: r.script })), { api: (m, p) => m === 'DELETE' && p === 'inflite.ai/*' ? new Response('no', { status: 500 }) : null }); assert.equal(await giveBack(live, 'home', stuck.how), false); assert.equal(stuck.routes.length, 5, 'the holes stay while the wide one does'); assert.match(stuck.said(), /by hand: Cloudflare, inflite\.ai, Workers Routes, and delete inflite\.ai\/\*, then/);
});
test('gone back by itself, it says so when that couldn’t be written down', async () => {
  const w: ReturnType<typeof world> = world(live, [], { web: (u) => u.pathname === '/weather/' && w.routes.some((r) => r.pattern === 'inflite.ai/*') ? new Response(null, { status: 308 }) : null }), cut: Run = async (s, v, a, o) => /^DELETE/.test(a.at(-1)!) ? { ok: false, out: '', err: 'timed out' } : w.how.run!(s, v, a, o);
  assert.equal(await give(live, 'home', { ...w.how, run: cut }), false); assert.equal(w.routes.length, 1); assert.equal(w.settings.size, 1); assert.match(w.said(), /That it went back couldn’t be written down[^]*live home --back$/);
});
test('a route it doesn’t know stops it', async () => {
  for (const pattern of ['inflite.ai/shop/*', '*inflite.ai/*', 'https://inflite.ai/x', 'inflite.ai/*']) { const w = world(live, [{ pattern, script: 'someone-elses' }]); assert.equal(await give(live, 'home', w.how), false, pattern); assert.deepEqual(w.did, []); assert.ok(w.said().includes(pattern)); }
  assert.deepEqual(strange(live, 'home', [{ pattern: 'chat.inflite.ai/*', script: 'someone-elses' }, { pattern: 'georgefarrowgreen.com/*', script: 'gfg' }]), []); const theirs = world(live, [{ pattern: 'inflite.ai/*', script: 'someone-elses' }]); await giveBack(live, 'home', theirs.how); assert.deepEqual(theirs.did, [], 'nor does going back take off what isn’t ours');
});
test('`--back` needs no readiness, no build, and nothing noted', async () => {
  const all = rowsOf(live, 'home').map((r) => ({ pattern: r.pattern, script: r.script })), w = world(live, all, { web: (u) => u.host === '2.inflite.ai' ? new Response('', { status: 502 }) : null });
  const ok = await giveBack(live, 'home', { ...w.how, ready: async () => { throw new Error('never asked'); }, keep: () => { throw new Error('nowhere to write'); } }); assert.deepEqual(names(w.routes), names(all.slice(0, 1))); assert.equal(ok, true); assert.match(w.said(), /is the older InFlite’s again/);
  // (a database that can't be reached doesn't keep the address)
  const cut: Run = async (s, v, a, o) => a[0] === 'd1' ? { ok: false, out: '', err: 'timed out' } : w.how.run!(s, v, a, o), x = world(live, all); assert.equal(await giveBack(live, 'home', { ...x.how, run: cut }), false); assert.equal(x.routes.length, 1); assert.match(x.said(), /has gone back all the same/);
  // with a token of its own it needs nothing of wrangler's
  const y = world(live, all), { run: _, ...how } = y.how; await giveBack(live, 'home', { ...how, run: async (_s, _v, a) => { assert.notEqual(a[0], 'auth'); return { ok: true, out: '[{"results":[]}]', err: '' }; }, env: { CLOUDFLARE_API_TOKEN: TOKEN } }); assert.equal(y.routes.length, 1);
});
test('never prints a token', async () => {
  for (const env of [{}, { CLOUDFLARE_API_TOKEN: TOKEN }, { CLOUDFLARE_API_TOKEN: `${TOKEN}-wrong` }]) for (const f of [give, giveBack]) { const w = world(live, [], { web: (u) => u.pathname === '/version' ? new Response('no') : null }); await f(live, 'home', { ...w.how, env }); assert.ok(w.lines.length && !w.said().includes('a-token')); assert.ok(!JSON.stringify(w.notes).includes('a-token')); if (env.CLOUDFLARE_API_TOKEN?.endsWith('wrong')) assert.match(w.said(), /needs Workers Routes: Edit/); }
  const out = world(live), text = await plan(live, 'home', { ...out.how, now: NOW, run: async () => ({ ok: false, out: '', err: TOKEN }) }); assert.match(text, /aren’t signed in to Cloudflare/); assert.ok(!text.includes(TOKEN)); await assert.rejects(zone(live, { env: { CLOUDFLARE_API_TOKEN: TOKEN }, pause: 0, fetch: (async () => { throw new Error(TOKEN); }) as unknown as typeof fetch }).routes(), (e: Error) => !e.message.includes(TOKEN));
});
test('a door is given and taken the same way, and only its own', async () => {
  for (const [site, step, host] of [[live, 'weather', 'weather.inflite.ai'], [next, 'chat', '1-chat.2-next.inflite.ai']] as const) { const w = world(site); assert.ok(await give(site, step, w.how), w.said()); assert.deepEqual(w.did, [`+ ${host}/api/*`, `+ ${host}/*`]); assert.equal(w.settings.size, 0); assert.ok(await giveBack(site, step, w.how)); assert.deepEqual(w.routes, []); }
  const w: ReturnType<typeof world> = world(live, [], { web: (u) => u.pathname === '/sw.js' && w.routes.length ? new Response("addEventListener('fetch', f)", { headers: { 'content-type': 'text/javascript' } }) : null }); assert.equal(await give(live, 'weather', w.how), false); assert.match(w.said(), /still the older app’s service worker/); assert.deepEqual(w.routes, []);
  const s = world(live); assert.ok(await give(live, 'status', s.how)); assert.deepEqual(s.did, ['+ status.inflite.ai/*']); assert.equal(await backWrong(live, 'weather', { ask: async () => new Response('', { status: 502 }) }), 'weather.inflite.ai answered 502.');
});
test('it isn’t begun when what has to stay isn’t there to begin with, or there’s nothing to compare with', async () => {
  const w = world(live, [], { web: (u) => u.pathname === '/auth/' ? new Response('', { status: 502 }) : null }); assert.equal(await give(live, 'home', w.how), false); assert.deepEqual(w.did, []); assert.match(w.said(), /inflite\.ai\/auth\/ answered 502/);
  const x = world(live, [], { web: (u) => u.host === '2.inflite.ai' ? new Response('', { status: 502 }) : null }); assert.equal(await give(live, 'home', x.how), false); assert.deepEqual(x.did, []); assert.match(x.said(), /nothing to compare with/);
});
test('once the first InFlite is closed, its last pages go too, and come back', async () => {
  const all = rowsOf(live, 'home').map((r) => ({ pattern: r.pattern, script: r.script })), w = world(live, all); assert.ok(await give(live, 'settle', w.how), w.said()); assert.deepEqual(names(w.routes), names(all.filter((r) => r.script))); assert.ok(await giveBack(live, 'settle', w.how)); assert.deepEqual(names(w.routes), names(all));
  assert.equal(await give(live, 'settle', world(live).how), false, 'and not before it’s here');
  const odd = world(live, all, { web: (u) => u.pathname === '/auth/' ? new Response('', { status: 404 }) : null }); assert.equal(await give(live, 'settle', odd.how), false); assert.deepEqual(names(odd.routes), names(all));
  // stopped halfway, it's gone on with; and once it's done it isn't something to finish
  for (const n of [0, 1, 2, 3]) { const left = all.filter((r) => r.script !== null || all.filter((x) => x.script === null).indexOf(r) < n), x = world(live, left); assert.ok(await give(live, 'settle', x.how), x.said()); assert.deepEqual(names(x.routes), names(all.filter((r) => r.script))); const said = await looked(live, { ...world(live, left).how, now: NOW }); assert.match(said, /This InFlite has: inflite\.ai\./); assert.doesNotMatch(said, /home is only partly laid/); if (n < 3) assert.match(said, n ? /settle is only partly done\. Finish it with settle --go, or put it back with settle --back/ : /last pages there have gone too/); }
  const stuck: ReturnType<typeof world> = world(live, all, { web: (u) => u.pathname === '/auth/' ? new Response('', { status: 404 }) : null, api: (m, p) => m === 'POST' && p === 'inflite.ai/auth*' ? new Response('no', { status: 500 }) : null }); assert.equal(await give(live, 'settle', stuck.how), false); assert.match(stuck.said(), /couldn’t be put back:\n {2}- inflite\.ai\/auth\*\n[^]*settle --back$/); assert.doesNotMatch(stuck.said(), /They’re the older InFlite’s again/);
});
test('what’s asked for is read before anything’s done', () => {
  assert.deepEqual(asked(['next', 'home', '--go']), { site: 'next', step: 'home', go: true }); assert.deepEqual(asked(['live', '--look']), { site: 'live', look: true }); assert.deepEqual(asked(['live', 'home', '--go', '--returns-done']), { site: 'live', step: 'home', go: true, returns: true });
  for (const [a, why] of [[[], /Say which/], [['live'], /which step/], [['next', 'money'], /weather, mail, home, chat, fitness or settle/], [['live', 'home', '--go', '--back'], /Only one/], [['live', 'home', '--force'], /isn’t something/], [['live', 'home', 'chat'], /which step/], [['live', 'home', '--all'], /for --back/]] as const) assert.throws(() => asked([...a]), why); assert.equal(wayBack(live, 'home'), 'node tools/switch.mjs live home --back');
});
test('--look says what’s laid and who has come across', async () => {
  const w = world(live, [...rowsOf(live, 'home'), rowsOf(live, 'mail')[0]!].map((r) => ({ pattern: r.pattern, script: r.script })), { rows: { left_devices: [{ n: 4, found: 9, sent: 7, kept: 2, waiting: 0, odd: 0, at: NOW }], 'FROM seen': [{ host: 'chat.inflite.ai', opened: 3, waiting: 1, older: 1 }] } }); w.settings.set('moved_at', NOW - 3 * DAY);
  const text = await looked(live, { ...w.how, now: NOW }); assert.match(text, /This InFlite has: inflite\.ai\./); assert.match(text, /mail is only partly laid/); assert.match(text, /since 1 May/); assert.match(text, /4 devices came across, nothing waiting \(9 found, 7 sent, 2 kept\)/); assert.match(text, /chat\.inflite\.ai: opened 3 times, 1 with something to send, and the older app once/);
  assert.match(await looked(live, { ...world(live, [], { rows: { left_devices: [{ n: 1, found: 3, sent: 1, kept: 0, waiting: 1, odd: 1, at: NOW }] } }).how, now: NOW }), /1 device came across, 1 thing still waiting[^]*doesn’t come to what was found/); assert.deepEqual(w.did, []);
});

/* ---- what has to be so first ---- */
const seen = (over: Record<string, number> = {}, at = NOW - 5 * 60_000, but: string[] = []) => stillThere(['a', 'b'], []).filter((p) => !but.includes(p.part)).map((p) => ({ part: p.part, n: over[p.part] ?? 0, say: `${p.say.split(':')[0]}: ${over[p.part] ?? 'nobody'}’s`, at }));
const good = (): Record<string, object[] | null> => ({ older_seen: seen(), 'FROM found f': [], pg_users: [{ id: 'g1' }, { id: 'g2' }], 'SELECT gen1': [{ gen1: 'g1' }, { gen1: 'g2' }, { gen1: 'g3' }], "'moving'": [{ n: 0 }], troubles: [{ n: 0 }], incidents: [{ n: 0 }], 'max(done)': [{ at: NOW - 9 * DAY }] });
const folder = (o: { backup?: object | null; practice?: object | null } = {}) => { const at = mkdtempSync(join(tmpdir(), 'switch-')); if (o.backup !== null) writeFileSync(join(at, 'backup.json'), JSON.stringify(o.backup ?? { at: NOW - DAY, hash: 'h', proved: true })); if (o.practice !== null) writeFileSync(join(at, 'practice.json'), JSON.stringify(o.practice ?? { home: NOW - 3 * DAY })); return at; };
const stops = async (site: Site, step: string, rows: Record<string, object[] | null> = {}, o: Parameters<typeof folder>[0] & { returns?: boolean; mac?: boolean; version?: string } = {}) => {
  const at = folder(o), w = world(site, [], { rows: { ...good(), ...rows }, version: o.version }); try { return (await before(site, step, { run: w.how.run!, fetch: w.how.ask as unknown as typeof fetch, now: NOW, state: at, returns: o.returns ?? true, mac: o.mac, status: 'inflite2-status' })).filter((f) => f.kind === 'switch').map((f) => f.what); } finally { rmSync(at, { recursive: true }); }
};
test('with everything as it should be, nothing stops home', async () => { assert.deepEqual(await stops(live, 'home'), []); assert.deepEqual(await stops(next, 'home', { "'found_at'": [{ at: NOW - 60_000 }] }, { backup: null, practice: null, returns: false }), []); });
test('refuses home without a backup or a practice', async () => {
  const none = await stops(live, 'home', {}, { backup: null, practice: null }); assert.equal(none.length, 2); assert.match(none[0]!, /no backup/); assert.match(none[1]!, /practised/); const old = await stops(live, 'home', {}, { backup: { at: NOW - 8 * DAY, hash: 'h', proved: true }, practice: { home: NOW - 15 * DAY } }); assert.match(old.join(), /8 days ago.*15 days ago/);
  assert.match((await stops(live, 'home', {}, { backup: { at: NOW, hash: 'h', proved: false } })).join(), /wasn’t finished/); assert.match((await stops(live, 'home', {}, { returns: false })).join(), /return addresses/); assert.match((await stops(live, 'home', {}, { version: '2.4.7' })).join(), /2\.4\.7 is out, and doesn’t know/);
  const w = world(live, [], { rows: good() }), at = folder({ backup: null }); try { assert.equal(await give(live, 'home', { ...w.how, ready: undefined, state: at, returns: true }), false); assert.deepEqual(w.did, []); assert.match(w.said(), /no backup[^]*Nothing was changed/); } finally { rmSync(at, { recursive: true }); }
});
test('refuses home while one person has never been brought', async () => {
  assert.deepEqual(await stops(live, 'home', { 'SELECT gen1': [{ gen1: 'g1' }] }), ['1 account in the older InFlite has nobody here, and was never looked for.']); assert.deepEqual(await stops(live, 'home', { 'FROM found f': [{ gen1: 'g9', waits: 1, went: 0 }] }), ['1 person in the older InFlite hasn’t been brought here.']);
  assert.match((await stops(live, 'home', { pg_users: null })).join(), /couldn’t be read, so somebody could be missed/); assert.match((await stops(live, 'home', { pg_users: [] })).join(), /couldn’t be read/, 'nobody at all there is a wrong answer'); assert.match((await stops(next, 'home', { "'found_at'": [] })).join(), /Nobody has looked today/);
});
test('and while one person’s files aren’t copied', async () => { assert.deepEqual(await stops(live, 'home', { older_seen: seen({ files: 1 }) }), ['Files: 1’s']); });
test('and when what it reads is an hour old, or lacks a part', async () => {
  assert.match((await stops(live, 'home', { older_seen: seen({}, NOW - 60 * 60_000) })).join(), /Whether anyone’s things are still only in the older InFlite isn’t known/); assert.deepEqual((await stops(live, 'home', { older_seen: seen({}, undefined, ['astra', 'mail']) })).map((x) => /anyone’s (.+) is still/.exec(x)?.[1]), ['Astra, Mail']); assert.equal((await stops(live, 'home', { older_seen: null })).length, 1);
});
test('and in the middle of a move, or with something wrong', async () => { assert.match((await stops(live, 'home', { "'moving'": [{ n: 2 }] })).join(), /2 things are being moved/); assert.match((await stops(live, 'home', { incidents: [{ n: 1 }] })).join(), /Something’s wrong/); assert.match((await stops(live, 'home', { troubles: null })).join(), /couldn’t be read/); });
test('a door asks only for its own part', async () => {
  const all = Object.fromEntries(Object.keys(PARTS).map((p) => [p, 1])); for (const [step, part] of [['money', 'markets'], ['weather', 'weather'], ['mail', 'mail']] as const) { assert.deepEqual(await stops(live, step, { older_seen: seen({ ...all, [part]: 0 }) }, { backup: null, practice: null, returns: false }), [], step); assert.equal((await stops(live, step, { older_seen: seen({ [part]: 1 }) })).length, 1); }
  assert.match((await stops(live, 'weather', { 'max(done)': [{ at: NOW - 2 * DAY }] })).join(), /moved 2 days ago/); assert.deepEqual(await stops(next, 'chat', { 'max(done)': [{ at: NOW }] }), []); assert.deepEqual(await stops(live, 'spare', { older_seen: null }), []);
  assert.match((await stops(live, 'chat')).join(), /isn’t this InFlite’s yet/); const there = { ...live, origin: 'https://inflite.ai' }, long = { "'moved_at'": [{ at: NOW - 15 * DAY }] }; assert.deepEqual(await stops(there, 'fitness', long), []); assert.deepEqual(await stops(there, 'chat', { ...long, 'max(done)': [{ at: NOW - 35 * DAY }] }), []);
  assert.match((await stops(there, 'chat', { ...long, 'max(done)': [{ at: NOW - 34 * DAY }] })).join(), /moved 34 days ago/, 'the older Chat is still being read from'); assert.match((await stops(live, 'fitness', { "'moved_at'": [{ at: NOW - 15 * DAY }] })).join(), /still calls itself 2\.inflite\.ai/); assert.match((await stops(there, 'chat', { "'moved_at'": [{ at: NOW - 8 * DAY }] })).join(), /has only been this InFlite’s for 8 days/);
  assert.match((await stops(live, 'astra')).join(), /Astra for Mac/); assert.deepEqual(await stops(live, 'astra', {}, { mac: true }), []); assert.match((await stops(live, 'status', { 'min(day)': [{ day: '2027-04-28' }] })).join(), /hasn’t run for a fortnight/); assert.deepEqual(await stops(live, 'status', { 'min(day)': [{ day: '2027-04-01' }] }), []);
});
test('nor does the first InFlite close while anyone uses it', async () => {
  const shut = { "'moved_at'": [{ at: NOW - 40 * DAY }], "k = 'first'": [{ v: 'shut' }], left_devices: [{ n: 0 }] }, cut = structuredClone(live) as Site & { services: Record<string, { services: { binding: string }[] }> }; cut.services.web!.services = cut.services.web!.services.filter((s) => s.binding !== 'GEN1'); assert.deepEqual(await stops(cut, 'settle', shut), []); assert.equal((await stops(live, 'settle', { ...shut, "k = 'first'": [{ v: 'on' }], left_devices: [{ n: 2 }] })).length, 3);
});

/* ---- counting ---- */
test('--older counts both sides, and says what doesn’t agree by number', async () => {
  const rows: Record<string, object[] | null> = { 'SELECT id FROM pg_users': [{ id: 'g1' }, { id: 'g2' }], 'pg_passkeys k': [{ keys: 5, odd: 1 }], 'SELECT gen1': [{ gen1: 'g1' }, { gen1: 'g2' }], 'FROM older o': [{ n: 2 }], 'carried = 1': [{ n: 3, removed: 1 }], 'SELECT a.id': [], "role = 'owner'": [{ n: 1 }], hive_routines: [{ routines: 2, watches: 0 }], atlas_project_briefs: [{ n: 0 }], "'$.hushed'": [{ telling: 0 }], push_subs: [{ n: 0 }], crossings: [{ n: 1, spare: 0, late: 0 }], pg_push: [{ n: 0 }] };
  // (as mail is once it's bound to the older one's)
  const bound = structuredClone(live); (bound.services.mail as unknown as { d1_databases: object[] }).d1_databases.push({ binding: 'OLD_DB', database_name: 'the-older-box' });
  const at = mkdtempSync(join(tmpdir(), 'built-')); writeFileSync(join(at, 'index.html'), ''); try {
    const count = (over = {}) => older(bound, { run: world(live, [], { rows: { ...rows, ...over } }).how.run!, built: at }), of = (all: Count[], w: string) => all.find((r) => r.what === w)!, all = await count(); assert.deepEqual(all.filter((r) => r.ok === false), []); assert.match(table(all), /Everything agrees\./); assert.equal(of(all, 'Passkeys').there, 3);
    const off = await count({ 'SELECT gen1': [{ gen1: 'g1' }], 'SELECT a.id': [{ id: 'acc_0001' }], pg_push: null }); assert.equal(of(off, 'Accounts').ok, false); assert.equal(of(off, 'Accounts with no way back in').say, 'acc_0001'); assert.match(table(off), /3 lines aren’t right yet\. A \? couldn’t be read\./); mkdirSync(join(at, 'gen1')); assert.equal(of(await count(), 'Pages of the older InFlite in this build').ok, false);
  } finally { rmSync(at, { recursive: true }); } await assert.rejects(older(next), /Only the live site/);
});
test('what was there is written down on this machine, and nothing of anyone’s', async () => {
  const at = mkdtempSync(join(tmpdir(), 'switch-')), w = world(live), { keep: _, ...how } = w.how; try { assert.ok(await give(live, 'weather', { ...how, state: at })); const [f] = readdirSync(join(at, 'doors')); assert.match(f!, /^live-weather-2027-05-04T10-00-00-000Z\.json$/); const n = JSON.parse(readFileSync(join(at, 'doors', f!), 'utf8')) as { had: unknown[]; done: number }; assert.deepEqual(n.had, []); assert.ok(n.done > NOW); } finally { rmSync(at, { recursive: true }); }
});
