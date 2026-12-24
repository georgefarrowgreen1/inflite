import { afterEach, beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import type { RouteName } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts'; import { check, type Look } from '../src/checkup.ts'; import { RELEASE } from '../src/openapi.ts'; import { world } from '../src/router.ts';
import { INDEX, OWN, codeOf, requestFor, stage, type Stage } from './fake.ts';
const at = '2026-12-22T03:17:00Z', no = (code: string) => () => ({ ok: false, error: { code, message: 'No.' } }), SERVICES = ['web', 'identity', 'core', 'mail', 'chat', 'live', 'routes'];
/** The site at its own address, as it answers itself. */
const real = globalThis.fetch, was = console.error; let site: Record<string, () => Response | Promise<Response>>, asked: string[];
beforeEach(() => { site = { '/': () => new Response(INDEX), '/sw.js': () => new Response('2'), '/v2/signin/start': () => Response.json({}) }; asked = []; console.error = () => {}; globalThis.fetch = (async (u: string, o?: RequestInit) => { const { origin, pathname } = new URL(u); assert.equal(origin, OWN); asked.push(`${o?.method ?? 'GET'} ${pathname}`); return site[pathname]!(); }) as typeof fetch; });
afterEach(() => { globalThis.fetch = real; console.error = was; });
/** A stage whose services are all well, and say so. */
function well(o: Parameters<typeof stage>[0] = { actor: { role: 'owner' } }): Stage {
  const s = stage(o); s.answers['identity.health'] = () => ({ ok: true, unsure: 0, jobs: [{ name: 'Daily tidy', at, ok: true }], numbers: [{ label: 'Accounts', n: 3 }] }); s.answers['core.health'] = () => ({ ok: true, jobs: [], numbers: [{ label: 'Files', n: 12 }] });
  s.answers['mail.health'] = () => ({ ok: true, jobs: [{ name: 'Sending mail', at, ok: true }], numbers: [] }); s.answers['live.health'] = () => ({ ok: true, numbers: [], troubles: [], gave: [], checks: [{ at, by: 'release', ok: true, version: '2.1.1' }], telling: 0 }); s.answers['chat.health'] = s.answers['routes.health'] = () => ({ ok: true, numbers: [], jobs: [] }); return s;
}
const look = async (s: Stage) => { const r = await s.go(requestFor('owner.look', { headers: s.as('good') })); assert.equal(r.status, 200, await r.clone().text()); return await r.json() as Look; }, rowOf = (l: Look, service: string) => l.parts.find((p) => p.service === service)!;

test('only the owner sees how it’s running', async () => {
  const s = well(), ask = (headers: Record<string, string>) => s.go(requestFor('owner.look', { headers })); s.people.member = testActor(); s.people.guest = testActor({ role: 'guest' }); s.people.going = testActor({ role: 'owner', leaving: true });
  for (const [k, via] of [['if2_token123', 'token'], ['if2_app12345', 'app']] as const) s.people[k] = testActor({ role: 'owner', via, scopes: '*', fresh: false });
  for (const who of ['member', 'guest', 'going']) assert.equal(await codeOf(await ask(s.as(who))), 'not_allowed', who); assert.equal(await codeOf(await ask({})), 'signed_out'); assert.equal(await codeOf(await ask({ authorization: 'Bearer if2_token123' })), 'not_allowed', 'a key of the owner’s isn’t the owner'); assert.notEqual((await ask({ authorization: 'Bearer if2_app12345' })).status, 200); assert.deepEqual([s.names(), asked], [[], []]); assert.equal((await ask(s.as('good'))).status, 200);
});
test('every part is asked at once, and what each says is on one page', async () => {
  const s = well(), l = await look(s); assert.equal(l.state, 'fine'); assert.deepEqual(l.parts.map((p) => [p.service, p.ok, p.say]), SERVICES.map((x) => [x, true, undefined])); assert.deepEqual(l.jobs.map((j) => j.name), ['Daily tidy', 'Sending mail']); assert.deepEqual(l.numbers, [{ label: 'Accounts', n: 3 }, { label: 'Files', n: 12 }]); assert.deepEqual(l.checks, [{ at, by: 'release', ok: true, version: '2.1.1' }]);
  assert.deepEqual(asked.sort(), ['GET /', 'GET /sw.js', 'POST /v2/signin/start']); assert.ok(s.asked.filter((a) => a.name.endsWith('.health')).every((a) => a.call.actor!.via === 'system'));
  s.answers['identity.health'] = s.answers['core.health'] = s.answers['mail.health'] = s.answers['chat.health'] = s.answers['live.health'] = s.answers['routes.health'] = () => new Promise((y) => setTimeout(() => y({ ok: true, numbers: [] }), 120)); const from = Date.now(); await look(s); assert.ok(Date.now() - from < 400, 'not one after another');
});
test('what two parts count in the same words says whose it is', async () => {
  const s = well(), size = { label: 'Size of its database, in MB', n: 5 }; s.answers['core.health'] = () => ({ ok: true, numbers: [{ label: 'Files', n: 12 }, size] }); assert.deepEqual((await look(s)).numbers.at(-1), size, 'by itself it’s as it was given');
  s.answers['mail.health'] = () => ({ ok: true, numbers: [{ ...size, n: 7 }] }); assert.deepEqual((await look(s)).numbers.slice(1), [{ label: 'Files', n: 12 }, { label: 'The part that keeps people’s things: size of its database, in MB', n: 5 }, { label: 'Mail: size of its database, in MB', n: 7 }]);
  s.answers['chat.health'] = () => ({ ok: true, numbers: [{ label: 'People', n: 2 }] }); assert.deepEqual((await look(s)).numbers.at(-1), { label: 'Chat: people', n: 2 }, 'and Chat’s always do');
});
test('one part not answering is said, and the page still comes', async () => {
  const each: [string, RouteName][] = [['identity', 'identity.health'], ['core', 'core.health'], ['mail', 'mail.health'], ['chat', 'chat.health'], ['live', 'live.health'], ['routes', 'routes.health']];
  for (const [service, n] of each) { const s = well(); s.answers[n] = () => { throw new Error('SELECT secret'); }; const l = await look(s); assert.equal(l.state, 'trouble', service); assert.deepEqual(l.parts.filter((p) => !p.ok).map((p) => [p.service, p.say]), [[service, 'It isn’t answering.']]); assert.doesNotMatch(JSON.stringify(l), /secret/); await s.settle(); assert.ok(!s.names().includes('trouble.note'), 'finding it isn’t another trouble'); }
  const s = well(); for (const [, n] of each) s.answers[n] = () => { throw new Error('down'); }; site['/'] = () => { throw new Error('down'); }; const l = await look(s); assert.deepEqual(l.parts.map((p) => p.ok), SERVICES.map(() => false)); assert.deepEqual([l.troubles, l.gave, l.jobs, l.numbers, l.unsure], [[], [], [], [], 0]);
});
test('one that never answers is given ten seconds, and no more', { timeout: 20e3 }, async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const s = well(); s.answers['mail.health'] = () => new Promise(() => {}); const l = look(s); for (let i = 0; i < 40 && !s.names().includes('mail.health'); i++) await new Promise((r) => setImmediate(r)); for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); t.mock.timers.tick(10e3); assert.equal(rowOf(await l, 'mail').say, 'It isn’t answering.');
});
test('a part that isn’t well says why in its own words, or that it can’t', async () => {
  const s = well(); s.answers['mail.health'] = () => ({ ok: false, numbers: [], jobs: [{ name: 'Reading in new mail', at, ok: true }, { name: 'Sending mail', at, ok: false, say: 'A message should have gone by now, and hasn’t.' }] }); s.answers['core.health'] = () => ({ ok: false, numbers: [] }); s.answers['identity.health'] = no('broken'); s.answers['live.health'] = () => ({ ok: true, troubles: 'nonsense' });
  const l = await look(s); assert.deepEqual(['mail', 'core', 'identity', 'live'].map((x) => rowOf(l, x).say), ['A message should have gone by now, and hasn’t.', 'Something in it needs looking at.', 'It can’t say how it is.', 'It can’t say how it is.']);
});
test('what needs the owner is trouble, and what’s over isn’t', async () => {
  const trouble = (state: string) => ({ code: 'live.untold', what: 'Notifications aren’t being sent.', service: 'live', first: at, last: at, times: 14, state }), live = async (o: object) => { const s = well(); s.answers['live.health'] = () => ({ ok: true, numbers: [], ...o }); return look(s); };
  assert.equal((await live({ troubles: [trouble('over'), trouble('watching')] })).state, 'fine'); assert.equal((await live({ troubles: [trouble('open')] })).state, 'trouble'); const gave = [{ id: 'm1', what: 'Telling a webhook what changed', why: 'It failed every time it was tried.', at }], l = await live({ gave }); assert.equal(l.state, 'trouble'); assert.deepEqual(l.gave, gave); assert.equal((await live({ checks: [{ at, by: 'itself', ok: false, say: 'Mail: It isn’t answering.' }] })).state, 'fine', 'a check that failed before, when all’s well now');
  assert.deepEqual((await live({ telling: 2 })).numbers.at(-1), { label: 'Parts that have moved, and that the older InFlite still tells people of', n: 2 });
  const s = well(); s.answers['identity.health'] = () => ({ ok: true, numbers: [], unsure: 2 }); const u = await look(s); assert.deepEqual([u.state, u.unsure, rowOf(u, 'identity').ok], ['trouble', 2, true]); await s.settle(); assert.ok(!s.names().includes('live.tell') && !s.names().includes('trouble.note'), 'identity tells them of that itself');
});
test('the site is looked at as a browser finds it', async () => {
  const web = async (path: string, r: () => Response) => { const s = well(), had = site[path]!; site[path] = r; const p = rowOf(await look(s), 'web'); site[path] = had; return p.say ?? null; };
  assert.equal(await web('/', () => new Response('InFlite is being updated.', { status: 503 })), 'The app doesn’t open at its own address: it answered 503.'); assert.match((await web('/', () => new Response('<title>Someone else’s page</title>')))!, /doesn’t open/); assert.match((await web('/sw.js', () => new Response('', { status: 404 })))!, /service worker/); assert.equal(await web('/v2/signin/start', () => new Response('', { status: 503 })), 'Nobody can sign in: it answered 503.');
  assert.equal(await web('/v2/signin/start', () => new Response('', { status: 429 })), null, 'asked too often is still an answer'); assert.match((await web('/', () => { throw new Error('no such address'); }))!, /nothing answered/);
  asked = []; const local = well({ actor: { role: 'owner' }, own: 'http://localhost:4321' }); const r = await local.go('/v2/owner', { headers: local.as('good') }); assert.equal(rowOf(await r.json() as Look, 'web').ok, true); assert.deepEqual(asked, [], 'on somebody’s own computer nothing’s fetched');
});
test('and at inflite.ai as well, once that’s this InFlite’s', async (t) => {
  let here = true; const at: string[] = [], real = globalThis.fetch; t.mock.method(globalThis, 'fetch', async (u: string, o?: RequestInit) => { const x = new URL(u); if (x.origin === OWN) return real(u, o); at.push(x.pathname); return x.pathname === '/version' ? Response.json(here ? { app: '3', build: '3' } : { build: 'f00d' }) : new Response('nobody', { status: 502 }); });
  const say = async () => { const s = well(); s.env.HOME = 'https://inflite.ai'; return rowOf(await look(s), 'web').say ?? null; }; assert.equal(await say(), 'The app doesn’t open at its own address: it answered 502.'); here = false; at.length = 0; assert.equal(await say(), null); assert.deepEqual(at, ['/version'], 'the older one’s page is nothing of ours to look at');
});

const checked = async (s: Stage) => { const waits: Promise<unknown>[] = []; await check(world(s.env, { waitUntil(p: Promise<unknown>) { waits.push(p); } }, OWN, s.oauth), 5); await Promise.all(waits); return s.asked.filter((a) => a.name === 'check.note').map((a) => a.call.body as unknown as { ok: boolean; say?: string; version?: string }); };
test('every ten minutes what it found is kept, with the release it is', async () => { assert.deepEqual(await checked(well()), [{ ok: true, version: RELEASE }]); });
test('what’s wrong is looked at twice before it’s believed', async () => {
  const s = well(); let n = 0; s.answers['core.health'] = () => { if (!n++) throw new Error('being replaced'); return { ok: true, numbers: [] }; }; assert.deepEqual(await checked(s), [{ ok: true, version: RELEASE }]); assert.equal(n, 2);
  const t = well(); t.answers['core.health'] = () => { throw new Error('down'); }; t.answers['mail.health'] = () => ({ ok: false, numbers: [], jobs: [{ name: 'Sending mail', at, ok: false, say: 'x'.repeat(400) }] }); const [c, ...more] = await checked(t); assert.equal(more.length, 0); assert.equal(c!.ok, false); assert.match(c!.say!, /^The part that keeps people’s things: It isn’t answering\. Mail: x+/); assert.equal(c!.say!.length, 300);
});
test('older accounts too many to believe don’t fail a check, and with live down there’s nobody to tell', async () => {
  const s = well(); s.answers['identity.health'] = () => ({ ok: true, numbers: [], unsure: 2 }); assert.equal((await checked(s))[0]!.ok, true); s.answers['check.note'] = s.answers['live.health'] = () => { throw new Error('down'); }; s.asked.length = 0; assert.equal((await checked(s)).length, 1);
});
