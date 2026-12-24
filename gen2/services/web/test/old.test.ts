// inflite.ai once this answers there: what the first generation's own pages and workers, still open on people's devices, ask of it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs'; import { createContext, runInContext } from 'node:vm';
import { OWN, stage } from './fake.ts'; import { atHome } from '../src/old.ts';

const HOME = 'https://inflite.ai', NEXT = 'https://1.2-next.inflite.ai', APPS = ['weather', 'fitness', 'markets', 'chats', 'mail', 'status'];
const two = (also = HOME, own = OWN) => stage({ own, env: { ALSO: also } }), at = (s: ReturnType<typeof stage>, url: string, init: RequestInit = {}) => s.go(new Request(url, { redirect: 'manual', ...init }));

test('`/version` as 1.0’s updater reads it', async () => {
  const { version } = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };
  for (const [also, own] of [[HOME, OWN], [NEXT, 'https://2-next.inflite.ai']] as const) {
    const s = two(also, own), r = await at(s, `${also}/version`); assert.equal(r.status, 200); assert.match(r.headers.get('content-type')!, /^application\/json/); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.deepEqual(await r.json(), { app: `InFlite ${version}`, build: `InFlite ${version}`, min: null });
    const h = await at(s, `${also}/version`, { method: 'HEAD' }); assert.equal(h.status, 200); assert.equal(await h.text(), ''); assert.equal((await at(s, `${also}/version`, { method: 'POST' })).status, 404); assert.deepEqual(s.gen1, []);
  }
});
test('every `/api` answer is 503 with Retry-After, whatever’s asked, and never says signed out', async () => {
  const s = two(); s.env.RATE = { limit: async () => ({ success: false }) }; assert.equal((await at(s, `${HOME}/v2/spaces`)).status, 429);
  const asked: [string, RequestInit][] = [['/api/session', {}], ['/api', {}], ['/api/', {}], ['/api/pigeon/sync', { headers: { ...s.as('good'), origin: HOME, 'sec-fetch-site': 'same-origin' } }], ['/api/fitness/me', { headers: { cookie: '__Secure-account=anyone' } }], ['/api/account/today/organise', { method: 'PUT', body: '{"title":"Lunch"}', headers: { 'content-type': 'application/json', origin: HOME } }],
    ['/api/status', {}], ['/api/files/upload', { method: 'POST', body: 'x'.repeat(200_000), headers: { origin: 'https://elsewhere.example' } }], ['/api/weather/me', { method: 'DELETE' }], ['/api/x', { method: 'PATCH', body: 'not json' }], ['/api/session', { method: 'OPTIONS' }], ['/api/session.json', {}]];
  for (const [p, init] of asked) {
    const r = await at(s, HOME + p, init), said = `${init.method ?? 'GET'} ${p}`; assert.equal(r.status, 503, said); assert.equal(r.headers.get('retry-after'), '3600', said); assert.equal(r.headers.get('cache-control'), 'no-store', said); assert.equal(r.headers.get('set-cookie'), null, said); assert.equal(r.headers.get('clear-site-data'), null, said);
    assert.deepEqual(await r.json(), { error: 'InFlite has changed. Close it and open it again.' }, said);
  }
  assert.equal((await at(s, `${HOME}/api/session`, { method: 'HEAD' })).status, 503); assert.deepEqual(s.gen1, [], 'none of it goes on to the first generation'); assert.deepEqual(s.asked, [], 'and nobody’s looked up');
});
test('the older Chat goes through for this InFlite alone: by its own name for it, or from the client it runs', async () => {
  const s = stage({ actor: { gen1: { id: 'g1', cookie: 'c'.repeat(20), bearer: 'b'.repeat(20) } }, env: { ALSO: HOME } }), me = { ...s.as('good'), 'sec-fetch-site': 'same-origin' }, ask = (p: string, more: Record<string, string> = {}, init: RequestInit = {}) => at(s, HOME + p, { ...init, headers: { ...me, ...more } });
  for (const p of ['pins', 'sync?quiet=1', 'messages', 'avatar/u1?v=2']) { s.gen1.length = 0; assert.equal((await ask(`/gen1/api/pigeon/${p}`)).status, 200, p); assert.equal(s.gen1.length, 1); assert.equal(new URL(s.gen1[0]!.url).pathname, `/api/pigeon/${p.split('?')[0]}`); s.gen1.length = 0; assert.equal((await ask(`/api/pigeon/${p}`)).status, 503, p); assert.equal(s.gen1.length, 0); }
  // (what the client's given as a sign-in, which is nobody's: InFlite's own is what's looked at, and the first one is asked with the one kept for them)
  const its = { authorization: 'Bearer the-front-door-has-it' }; assert.equal((await ask('/api/pigeon/messages', { ...its, origin: HOME, 'content-type': 'application/json' }, { method: 'POST', body: '{}' })).status, 200); assert.equal(s.gen1[0]!.headers.get('authorization'), `Bearer ${'b'.repeat(20)}`); s.gen1.length = 0;
  for (const authorization of ['Bearer theirs', 'the-front-door-has-it']) assert.equal((await ask('/api/pigeon/messages', { authorization })).status, 503, authorization);
  assert.equal((await ask('/api/fitness/me', its)).status, 503, 'only Chat has a client of its own here'); assert.equal((await at(s, `${HOME}/api/pigeon/messages`, { headers: its })).status, 401, 'and it lets nobody in'); assert.equal((await ask('/api/pigeon/messages', { ...its, origin: 'https://elsewhere.example' }, { method: 'POST', body: '{}' })).status, 403); assert.equal(s.gen1.length, 0);
});
test('the older Fitness goes through for the page this InFlite shows it in, for whoever’s training is still there, and for nothing else', async () => {
  const s = stage({ actor: { gen1: { id: 'g1', cookie: 'c'.repeat(20), bearer: 'b'.repeat(20) } }, env: { ALSO: HOME } }), ask = async (path: string, referer: string | null, more: Record<string, string> = {}, init: RequestInit = {}) => { s.gen1.length = 0; const r = await at(s, HOME + path, { ...init, headers: { ...s.as('good'), 'sec-fetch-site': 'same-origin', ...referer === null ? {} : { referer }, ...more } }); return [r.status, s.gen1.length]; }, FRAME = `${HOME}/frame/fitness`;
  for (const from of [FRAME, `${FRAME}?astra`]) { assert.deepEqual(await ask('/api/fitness/me?today=1&since=1', from), [200, 1], from); assert.deepEqual(await ask('/api/fitness/acts', from, { origin: HOME, 'content-type': 'application/json' }, { method: 'POST', body: '{}' }), [200, 1]); }
  // (what its sums are worked out in is asked for by the page, and asks for the rest of itself by its own name)
  assert.deepEqual(await ask('/api/fitness/time-trial/simulation.js', `${HOME}/api/fitness/time-trial/model`), [200, 1]);
  // its own pages, still open from before, are told to wait, and so keep what they couldn't send
  for (const from of [null, `${HOME}/`, `${HOME}/fitness/`, `${HOME}/today/`, `${HOME}/frame/fitness/x`, `${HOME}/frame/mail`, 'https://elsewhere.example/frame/fitness', 'not an address']) assert.deepEqual(await ask('/api/fitness/me', from), [503, 0], String(from));
  for (const path of ['/api/pigeon/sync', '/api/account/today/organise', '/api/fitness', '/api/fitnessx/me']) assert.deepEqual(await ask(path, FRAME), [503, 0], path);
  assert.equal((await ask('/api/fitness/acts', FRAME, { origin: 'https://elsewhere.example' }, { method: 'POST', body: '{}' }))[0], 403); assert.equal((await at(s, `${HOME}/api/fitness/me`, { headers: { referer: FRAME } })).status, 401, 'and it lets nobody in');
});
test('no screen asks the first generation by a name that’s only its own pages’', () => {
  const root = new URL('../../../app/src/', import.meta.url), files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)); assert.ok(files.length > 100);
  const its = (f: string) => readFileSync(new URL(f, root), 'utf8'), ITS = 'left/weather.ts'; assert.deepEqual(files.filter((f) => f !== ITS && /['"`(]\/api\//.test(its(f))), []);
  // (but for the one thing asked at Weather's own address and nowhere else, where that name stays the older one's and /gen1 isn't there: tools/switch.mjs, ../src/router.ts)
  assert.deepEqual(its(ITS).match(/['"`(]\/api\/[^'"`)]*/g), ["'/api/weather/me"]); assert.match(its(ITS), /if \(!ALONE\) return null;\n  const r = await fetch\('\/api\/weather\/me'/);
});
test('none of it at 2.inflite.ai', async () => {
  const s = two(); assert.equal((await s.go('/version')).status, 404); assert.equal((await s.go('/weather/sw.js')).status, 404); assert.notEqual((await s.go('/api/session')).status, 503);
  // (what some of its screens still reach by the same names goes through there as it did)
  assert.equal((await s.go('/api/weather/me')).status, 200); assert.equal(s.gen1.length, 1);
  assert.deepEqual([OWN, 'https://2-next.inflite.ai', 'http://localhost:4321', 'https://weather.inflite.ai', 'https://inflite.ai.example', 'https://a.inflite.ai'].map(atHome), Array(6).fill(false)); assert.deepEqual([HOME, NEXT, 'http://home.localhost:4321'].map(atHome), [true, true, true]);
});
test('nor at inflite.ai until that’s one of ours, or once it isn’t', async () => { const s = stage(); for (const p of ['/version', '/api/session', '/weather/sw.js', '/weather/', '/']) assert.equal((await at(s, HOME + p)).status, 404, p); });
test('`/weather/` is 302 there and 308 elsewhere', async () => {
  const s = two();
  for (const [p, to] of [['/weather/', '/weather'], ['/mail/', '/mail'], ['/chats/?a=1', '/chats?a=1'], ['/people//', '/people'], ['/index.html', '/'], ['/calendar/', '/calendar']] as const) {
    const home = await at(s, HOME + p); assert.equal(home.status, 302, p); assert.equal(home.headers.get('location'), HOME + to); assert.equal(home.headers.get('cache-control'), 'no-store', 'a browser that kept it would go round and round once the address was given back');
    const own = await s.go(p, { redirect: 'manual' }); assert.equal(own.status, 308, p); assert.equal(own.headers.get('location'), OWN + to);
  }
});
test('nothing’s said there that a browser would hold to once the address was given back', async () => {
  const s = two(); for (const p of ['/', '/weather', '/version', '/api/session', '/weather/', '/index.html', '/sw.js', '/fitness/sw.js', '/nowhere/', '/chats/in/', '/mail/standalone/', '/roof/', '/os/', '/hive/']) { const r = await at(s, HOME + p); assert.ok(![301, 308].includes(r.status), `${p} is ${r.status}`); assert.match(r.headers.get('cache-control') ?? (r.status === 404 ? 'no-store' : ''), /^no-(store|cache)/, p); }
});
test('its old places open the app, which reads what’s after the #', async () => {
  const s = two(); for (const p of ['/', '/weather', '/markets', '/fitness', '/mail', '/chats', '/calendar', '/notes', '/people', '/hive', '/atlas', '/tracker', '/storage', '/os', '/today', '/pigeon', '/roof', '/chats/in', '/mail/standalone', '/settings/account']) { const r = await at(s, HOME + p); assert.equal(r.status, 200, p); assert.match(await r.text(), /<title>InFlite<\/title>/); }
});
test('everything else is as it is at its own address', async () => {
  const s = two(), me = { ...s.as('good'), 'sec-fetch-site': 'same-origin' }; for (const p of ['/v2/spaces', '/v2/health']) assert.equal((await at(s, HOME + p, { headers: me })).status, (await s.go(p, { headers: me })).status, p);
  assert.equal(await (await at(s, `${HOME}/sw.js`)).text(), await (await s.go('/sw.js')).text(), 'one worker, whichever address it’s from');
});

/* ---- the workers its apps had ---- */
/** One of them, as a browser would run it: with what it finds kept, and the pages it has open. */
async function retire(app: string, kept: string[], pages: { url: string; answers?: boolean; nested?: boolean; gone?: boolean }[]) {
  const s = two(), r = await at(s, `${HOME}/${app}/sw.js`); assert.equal(r.status, 200); assert.match(r.headers.get('content-type')!, /^text\/javascript/); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.deepEqual(s.gen1, []);
  const hear: Record<string, (e: object) => void> = {}, done: string[] = [], left = new Set(kept), ran: Promise<unknown>[] = [];
  const clients = pages.map((p) => ({ url: HOME + p.url, frameType: p.nested ? 'nested' : 'top-level', postMessage: (d: { ifl: string; url: string }, [port]: [MessagePort]) => { done.push(`asked ${d.ifl} ${d.url}`); if (p.answers) port.postMessage({ ifl: 'routed' }); port.close(); }, navigate: async (u: string) => { if (p.gone) throw new Error('closed'); done.push(`opened ${u.slice(HOME.length)}`); } }));
  const self = { addEventListener: (t: string, f: (e: object) => void) => { hear[t] = f; }, skipWaiting: async () => { done.push('takes over'); }, registration: { unregister: async () => { done.push('goes'); return true; } }, clients: { matchAll: async () => clients } };
  runInContext(await r.text(), createContext({ self, URL, MessageChannel, setTimeout: (f: () => void) => setTimeout(f, 300), clearTimeout, caches: { keys: async () => [...left], delete: async (k: string) => left.delete(k) } }));
  assert.equal(hear.fetch, undefined, 'it answers for nothing'); for (const t of ['install', 'activate']) hear[t]!({ waitUntil: (p: Promise<unknown>) => { ran.push(p); } }); await Promise.all(ran); return { done, left: [...left] };
}
const CACHES = ['wx-3', 'wx-libs-1', 'fitness-app-2', 'markets-app-2', 'inflight-shell', 'mail-app-2', 'inflite2-app-1', 'inflite-maps', 'today-app-4'];
test('a worker one of its apps left behind goes, with what that kept and nothing else', async () => {
  for (const [app, gone] of [['weather', ['wx-3', 'wx-libs-1']], ['fitness', ['fitness-app-2']], ['markets', ['markets-app-2']], ['chats', ['inflight-shell']], ['mail', ['mail-app-2']], ['status', []]] as const) assert.deepEqual(await retire(app, CACHES, []), { done: ['takes over', 'goes'], left: CACHES.filter((c) => !(gone as readonly string[]).includes(c)) }, app);
  assert.deepEqual(APPS.length, 6);
});
test('a page it had open is opened again, unless it can find its own way', async () => {
  const { done } = await retire('chats', [], [{ url: '/chats/#open=u1' }, { url: '/chats/', answers: true }, { url: '/chats/in/' }, { url: '/chats/?engine=1', nested: true }, { url: '/chats/index.html', gone: true }]);
  assert.deepEqual(done, ['takes over', 'goes', 'asked route /chats/#open=u1', 'asked route /chats/', 'asked route /chats/index.html', 'opened /chats/#open=u1'], 'someone may be writing in the one that answered');
});
test('and no other folder has one', async () => { const s = two(); for (const p of ['/today/sw.js', '/hive/sw.js', '/constructor/sw.js', '/weather/x/sw.js', '/x/sw.js']) assert.equal((await at(s, HOME + p)).status, 404, p); });
