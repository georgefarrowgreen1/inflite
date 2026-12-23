// Looking: what each answer comes to, and never saying that something's broken, or fine, when it couldn't tell.
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import { setImmediate as soon } from 'node:timers/promises';
import type { StatusPart } from '@inflite/contract'; import { MIN } from '../src/env.ts'; import { partOf, shown } from '../src/list.ts'; import { look } from '../src/look.ts'; import type { Look } from '../src/save.ts'; import { world, type Answer } from './clock.ts';

const by = (all: Look[]) => new Map(all.map((l) => [l.part, l.state])), at = (path: string) => `https://2.inflite.ai${path}`;
async function seen(answers: (url: string) => Answer | undefined, set: (h: ReturnType<typeof world>['h']) => void = () => {}, which?: StatusPart[]) { const { h, w, env } = world(); h.answer = answers; set(h); const all = await look(env, which?.map(partOf), w), of = by(all); return { h, all, of, only: (state: string) => all.filter((l) => l.state === state).map((l) => l.part), why: (p: StatusPart) => all.find((l) => l.part === p)!.why }; }
const html = (status: number, more: Record<string, string> = {}) => new Response('<h1>Just a moment</h1>', { status, headers: { 'content-type': 'text/html', ...more } });

test('all’s well: everything’s looked at once, as anyone could, with nothing of anyone’s', async () => {
  const s = await seen(() => undefined); assert.deepEqual(s.all.map((l) => l.part), shown.map((p) => p.id)); assert.deepEqual(s.only('fine'), shown.map((p) => p.id)); assert.ok(s.all.every((l) => l.why === null)); assert.equal(new Set(s.h.asked.map((a) => a.url)).size, s.h.asked.length);
  for (const { url, init } of s.h.asked) { const heads = new Headers(init.headers); assert.equal(heads.get('user-agent'), 'InFlite-Status/2'); assert.equal(init.redirect, 'manual'); for (const k of ['authorization', 'cookie']) assert.equal(heads.get(k), null, url); }
  const enter = s.h.asked.find((a) => a.url === at('/v2/signin/start'))!; assert.equal(enter.init.method, 'POST'); assert.equal(new Headers(enter.init.headers).get('origin'), 'https://2.inflite.ai'); assert.equal(s.all.find((l) => l.part === 'chat')!.ms, null, 'one answer for all of them says nothing of how long each took');
});
test('a bot check is couldn’t tell', async () => {
  const s = await seen((url) => url === at('/') ? html(403) : url.includes('strava') ? html(503, { 'cf-mitigated': 'challenge' }) : url.includes('open-meteo') ? 429 : undefined); assert.deepEqual(s.only('unknown'), ['open', 'x-weather', 'x-strava']); assert.equal(s.only('down').length, 0); assert.equal(s.why('open'), 'bot check');
  const entering = await seen((url) => url === at('/v2/signin/start') ? html(403) : undefined, (h) => h.down.add('signin')); assert.equal(entering.of.get('signin'), 'down', 'and then what it says of itself stands');
});
test('everything failing at once is our own way out, and opens nothing', async () => {
  const all = await seen(() => 503); assert.equal(all.only('unknown').length, shown.length); assert.equal((await seen((url) => url.includes('strava') ? undefined : 503)).only('down').length, shown.length - 1, 'one answer’s enough to know that it isn’t');
  const { h, w } = world(); await h.tick(); h.answer = () => 503; await h.pass(12); assert.deepEqual([await h.count('incidents'), await h.count('tell'), h.mails.length], [0, 0, 0]); assert.equal(await h.db.prepare('SELECT sum(n) AS n FROM days').first('n'), shown.length, 'and nothing’s counted but the first look'); h.answer = () => undefined; await h.pass(1); assert.equal((await look(h.env, undefined, w)).every((l) => l.state === 'fine'), true); assert.equal(await h.db.prepare('SELECT count(*) AS n FROM parts WHERE state = 0').first('n'), shown.length, 'it goes on looking each minute until it can tell');
});
test('nor when only what was wrong is looked at again: a few that were fine are asked before it’s believed', async () => {
  assert.deepEqual((await seen(() => 503, undefined, ['x-strava'])).only('unknown'), ['x-strava']); const s = await seen((url) => url.includes('strava') ? 503 : undefined, undefined, ['x-strava']); assert.deepEqual(s.only('down'), ['x-strava']); assert.equal(s.all.length, 1); const outside = shown.filter((p) => p.how.by === 'asking').map((p) => p.id); assert.deepEqual((await seen((url) => url.startsWith(at('')) ? undefined : 503, undefined, outside)).only('down'), outside);
});
test('401 from Strava is up, 500 isn’t; and a real question wants a real answer', async () => {
  const strava = async (status: number) => (await seen((url) => url.includes('strava') ? status : undefined)).of.get('x-strava'); assert.deepEqual([await strava(401), await strava(404), await strava(429), await strava(500), await strava(503)], ['fine', 'fine', 'fine', 'down', 'down']);
  const weather = async (a: () => Response) => (await seen((url) => url.includes('geocoding') ? a() : undefined)).of.get('x-weather'); assert.deepEqual([await weather(() => new Response('', { status: 404 })), await weather(() => new Response('<html>')), await weather(() => Response.json({ error: true })), await weather(() => Response.json({ results: [] }))], ['down', 'down', 'down', 'fine'], 'one of the two failing is the worse, which stands');
});
test('one that never answers is given up on in ten seconds and holds up no other, however many there are', async (t) => {
  t.after(() => mock.timers.reset()); for (const silent of [['strava'], ['2.inflite.ai/', 'icloud', 'googleapis']]) {
    mock.timers.enable({ apis: ['setTimeout'] }); const { h, w, env } = world(); h.answer = (url) => silent.some((s) => url.includes(s)) ? 'silent' : undefined; let all: Look[] | null = null; void look(env, undefined, w).then((x) => { all = x; }); let waited = 0;
    while (!all) { for (let i = 0; i < 40; i++) await soon(); if (all) break; mock.timers.tick(1000); waited++; if (waited > 60) assert.fail('it’s still waiting'); }
    const of = by(all), out = shown.filter((p) => p.how.by === 'asking'), dark = out.filter((p) => p.how.by === 'asking' && p.how.all.some((a) => silent.some((s) => a.url.includes(s)))).map((p) => p.id); for (const p of out) assert.equal(of.get(p.id), dark.includes(p.id) ? 'down' : 'fine', `${silent[0]}: ${p.id}`); assert.equal(of.get('open'), silent.length > 1 ? 'down' : 'fine'); if (silent.length === 1) assert.equal(waited, 10); else assert.ok(waited <= 30, `${waited} seconds`); mock.timers.reset();
  }
});
test('a page with 200 and no script in it is down, and so is one whose service worker isn’t there', async () => { for (const [url, body] of [['/', '<h1>Hello</h1>'], ['/sw.js', '<h1>Hello</h1>']] as const) { const s = await seen((u) => u === at(url) ? new Response(body) : undefined); assert.deepEqual(s.only('down'), ['open'], url); } assert.equal((await seen((u) => u === at('/') ? new Response(null, { status: 302, headers: { location: '/x' } }) : undefined)).of.get('open'), 'down'); });
test('health missing while the page opens is couldn’t tell; when it doesn’t open either, it’s down; and signing in rests on its own look', async () => {
  const told: StatusPart[] = ['day', 'chat', 'mail', 'live', 'routes', 'jobs'], gone = await seen((url) => url === at('/v2/health') ? 404 : undefined); assert.deepEqual(gone.only('unknown'), told); assert.equal(gone.of.get('signin'), 'fine'); assert.equal(gone.only('down').length, 0);
  const shut = await seen((url) => url === at('/v2/health') || url === at('/') ? 500 : undefined); assert.deepEqual(shut.only('down'), ['open', ...told]); assert.equal(shut.of.get('signin'), 'fine'); assert.deepEqual((await seen((url) => url.startsWith(at('/')) ? 500 : undefined, undefined, ['chat'])).only('down'), ['chat'], 'and the page is asked for, though it’s only Chat that’s being looked at');
});
test('what health says is believed, and what it doesn’t say isn’t made up, by a copy of this page that’s older than it', async () => {
  const s = await seen((url) => url === at('/v2/health') ? Response.json({ version: '2.9.1', parts: [{ id: 'chat', state: 'down' }, { id: 'mail', state: 'slow' }, { id: 'day', state: 'splendid' }, { id: 'new', state: 'down' }, null, { id: 'signin', state: 'ok' }, { id: 'live', state: 'ok' }] }) : undefined);
  assert.deepEqual([s.only('down'), s.only('slow'), s.only('unknown')], [['chat'], ['mail'], ['day', 'routes', 'jobs']]); assert.equal((await seen(() => undefined, (h) => h.down.add('signin'))).of.get('signin'), 'down');
});
test('slow is over three seconds, and four for what isn’t InFlite’s', async () => {
  const slow = async (ms: number, url: string, p: StatusPart) => { const { h, w, env } = world(); h.answer = (u) => { if (u === url) h.took(ms); return undefined; }; return by(await look(env, [partOf(p)], w)).get(p); }; assert.deepEqual([await slow(3000, at('/v2/signin/start'), 'signin'), await slow(3001, at('/v2/signin/start'), 'signin'), await slow(4000, 'https://www.strava.com/api/v3/athlete', 'x-strava'), await slow(4001, 'https://www.strava.com/api/v3/athlete', 'x-strava')], ['fine', 'slow', 'fine', 'slow']);
});
test('every five minutes everything, and in between only what was wrong; and a five that was missed is made up for', async () => {
  const { h } = world(), asked = async (minutes: number) => { h.asked.length = 0; await h.pass(minutes); return h.asked.length; }; await h.tick(); const whole = h.asked.length; assert.equal(whole, 16); assert.equal(await asked(4), 0); assert.equal(await asked(1), whole); assert.equal(await asked(4), 0);
  h.down.add('x-strava'); assert.equal(await asked(1), whole); assert.equal(await asked(1), 6, 'Strava, and three that were fine'); assert.equal(await h.count('incidents'), 1); h.down.clear(); assert.equal(await asked(1), 1); assert.equal(await asked(1), 1); assert.equal(await asked(1), 0, 'it’s over');
  h.set(h.now() + 3 * MIN); assert.equal(await asked(1), whole, 'no run at :15, so it’s done at :18'); assert.equal(await asked(1), 0);
});
test('when nothing can be read or kept, a run ends there and says so in the log, and nowhere else', async (t) => { const { h, w, env } = world(), log = t.mock.method(console, 'error', () => {}); const no = () => Promise.reject(new Error('D1 is down: ada@home.example')), gone = { prepare: () => gone, bind: () => gone, all: no, first: no, run: no, batch: no }; env.DB = gone as unknown as D1Database; await h.tick(); assert.equal(log.mock.callCount(), 2); assert.ok(!log.mock.calls.some((c) => String(c.arguments[0]).includes('ada'))); assert.equal((await look(env, undefined, w)).length, shown.length, 'and the page can still look for itself'); });
