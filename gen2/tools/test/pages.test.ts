import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { areas, first } from '../older/gather.mjs'; import { older } from '../older/index.mjs'; import { HOMES } from '../doors.mjs';

const { pages } = await areas(), HOME = `https://${HOMES.next}`, WEATHER = 'https://1-weather.2-next.inflite.ai', stand = async (now = Date.now) => { const g = older({ pages: pages! }, { now }), f = await g.order({ area: 'pages', do: 'fill' }); return { g, code: /#(\w{40})$/.exec(f.words!)![1]!, ask: (at: string, init?: RequestInit) => g.fetch(at.startsWith('/') ? HOME + at : at, init) }; };
const enter = (code: string, who: string, origin = HOME): RequestInit => ({ method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ code, who }) });

test('it answers what the switch asks of the first InFlite, and what a page of its asks', async () => {
  const { ask } = await stand(), type = async (p: string) => { const r = await ask(p); return `${r.status} ${r.headers.get('content-type')!.split(';')[0]}`; }; for (const p of ['/', '/auth/', '/account/', '/weather/', `${WEATHER}/`]) assert.equal(await type(p), '200 text/html', p); for (const p of ['/sw.js', '/app.js', '/own.js', '/identity-recovery.js', `${WEATHER}/sw.js`]) assert.equal(await type(p), '200 text/javascript', p);
  assert.equal(await type('/identity-recovery.css'), '200 text/css'); assert.equal(await type('/nowhere'), '404 text/html'); assert.deepEqual(await (await ask('/version')).json(), { app: 'today', v: first().build, build: first().build }); assert.deepEqual(await (await ask('/api/session')).json(), { signedIn: false }); assert.equal(await type(`${WEATHER}/api/version`), '200 application/json', 'or none of the apps’ addresses could be practised'); assert.equal((await ask('/api/other')).status, 503, 'an address of its own that no part answers is down, never gone');
  assert.equal((await ask('https://weather.inflite.ai/')).status, 503, 'and what the services ask for is never a page'); assert.doesNotMatch(await (await ask('/')).text(), /\/assets\/app-/, 'nor ever InFlite 2’s');
});
test('nobody’s let in as anyone without the way in it was filled with, and that’s over in a day', async () => {
  let t = 1e12; const { g, code, ask } = await stand(() => t); for (const [o, why] of [[enter('', 'maya'), 403], [enter('0'.repeat(40), 'maya'), 403], [enter(code, 'maya', 'https://elsewhere.example'), 403], [enter(code, 'nobody'), 400], [enter(code, 'maya'), 200]] as const) assert.equal((await ask('/auth/as', o)).status, why);
  const r = await ask('/auth/as', enter(code, 'ada')), set = r.headers.get('set-cookie')!; assert.match(set, /^__Secure-account=[\w-]{43}; Domain=2-next\.inflite\.ai; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=\d+$/); const cookie = set.split(';')[0]!; for (const at of ['/api/session', `${WEATHER}/api/session`]) assert.equal((await (await ask(at, { headers: { cookie } })).json() as { handle: string }).handle, 'ada');
  const again = (await ask('/auth/as', enter(code, 'ada'))).headers.get('set-cookie')!; assert.equal(again.split(';')[0], cookie, 'and a second browser of hers doesn’t put the first out');
  assert.match((await ask('/auth/as', { method: 'DELETE', headers: { origin: HOME } })).headers.get('set-cookie')!, /Max-Age=0/); await g.order({ area: 'pages', do: 'fill' }); assert.equal((await ask('/auth/as', enter(code, 'ada'))).status, 403, 'filled afresh, the last way in is over'); const now = await stand(() => t); t += 25 * 36e5; assert.equal((await now.ask('/auth/as', enter(now.code, 'ada'))).status, 403);
});
test('a browser that’s signed in to the real one as well is told so, since InFlite takes neither of two', async () => {
  const { code, ask } = await stand(), mine = (await ask('/auth/as', enter(code, 'tom'))).headers.get('set-cookie')!.split(';')[0]!, real = `__Secure-account=${'r'.repeat(43)}`; for (const cookie of [`${mine}; ${real}`, `${real}; ${mine}`]) assert.deepEqual(await (await ask('/api/session', { headers: { cookie } })).json(), { signedIn: false, two: true });
  assert.deepEqual(await (await ask('/api/session', { headers: { cookie: real } })).json(), { signedIn: false }); for (const p of ['/app.js', `${WEATHER}/app.js`]) assert.match(await (await ask(p)).text(), /signed in to the real InFlite as well/);
});
test('it can be sent again, as the first InFlite is', async () => {
  const { g, ask } = await stand(), was = (await (await ask('/version')).json() as { build: string }).build; assert.match((await g.order({ area: 'pages', do: 'late' })).words!, /as if the older InFlite had been sent again/); const is = (await (await ask('/version')).json() as { build: string }).build; assert.notEqual(is, was); for (const p of ['/app.js', '/sw.js']) assert.ok((await (await ask(p)).text()).includes(`"${is}"`));
});
test('its updater and its store are the first InFlite’s own, as they are now', () => {
  const app = readFileSync(new URL('../../../today/public/app.js', import.meta.url), 'utf8'), f = first(); for (const part of ['async function check(now) {', 'async function apply(asked) {', 'async function prepareShell(build, busy) {', 'ifl: "activate-shell"']) { assert.ok(f.updates.includes(part), part); assert.ok(app.includes(part)); } for (const l of f.updates.split('\n')) assert.ok(app.includes(l)); assert.match(f.own, /ifl:offline:v1:/); assert.match(f.own, /ifl:hive:history:v1/);
  assert.throws(() => first(new URL('.', import.meta.url).pathname)); 
});
