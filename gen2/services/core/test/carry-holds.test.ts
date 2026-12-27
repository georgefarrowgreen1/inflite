// Whether the older InFlite holds anything of an area for somebody, which decides whether they're offered it: one thing of any
// kind is something, nothing is only what it says is nothing, and one that can't be asked, or answers with half of it, is a refusal.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor, AnswerOf } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import * as files from '../../../tools/older/files.mjs'; import * as training from '../../../tools/older/fitness.mjs'; import { older } from '../../../tools/older/index.mjs'; import * as weather from '../../../tools/older/weather.mjs';
import { handlers } from '../src/handlers.ts'; import { ada, envWith } from './scene.ts';

const AREAS = ['files', 'photo', 'weather', 'fitness'] as const; type Area = typeof AREAS[number]; const holdsOf = (b: unknown) => (b as AnswerOf<'carry.holds'>).holds;
/** Ada, with nothing there at all. */
async function stage() {
  const old = older({ files, weather, fitness: training } as never, { key: 'k'.repeat(40) }), env = envWith({ GEN1: old }), core = tester('core', handlers, env), me: Actor = { ...ada, gen1made: true, gen1: await old.as('ada') }, asks: string[] = [], fetch = old.fetch; let not: ((path: string) => Response | null) | null = null;
  old.fetch = async (r, i) => { const { pathname } = new URL(String(r)); asks.push(`${i?.method ?? 'GET'} ${pathname}`); return not?.(pathname) ?? fetch(r, i); };
  const ask = (area: Area, who = me) => core.call(background(who, 'connector'), 'carry.holds', { query: { area } });
  return { old, env, core, me, asks, ask, holds: async (area: Area) => { const r = await ask(area); if (!r.ok) throw new Error(`${area}: ${r.error.code}`); return holdsOf(r.body); }, no: async (area: Area, who?: Actor) => { const r = await ask(area, who); return r.ok ? holdsOf(r.body) : r.error.code; }, says: (f: typeof not) => { not = f; }, hands: files.hands(old.state('files'), 'ada'), weather: (data: object, ver = 1) => { old.state('weather').put('ada/kept', { ver, data: { places: [], settings: null, notify: { places: [], brief: null, briefAt: '07:00', email: { warn: false, brief: false } }, ...data } }); } };
}
test('nothing there: each says so, only by reading, and nothing’s written here', async () => {
  const x = await stage(); for (const a of AREAS) assert.equal(await x.holds(a), false, a); /* (its library and its clubs are read by asking for a list) */ assert.deepEqual(x.asks.filter((q) => !q.startsWith('GET ')).sort(), ['POST /api/fitness/social', 'POST /api/fitness/time-trial/library']); assert.deepEqual(x.old.noted(), {}); for (const t of ['crossings', 'carried', 'homes', 'items', 'cache']) assert.equal(await x.env.DB.prepare(`SELECT count(*) AS n FROM ${t} WHERE ${t === 'items' ? "type <> 'space'" : '1'}`).first('n'), 0, t);
});
test('one thing of any kind is something, and it’s only of its own area', async () => {
  const PLACE = { name: 'Whitby', region: '', lat: 54.48, lon: -.61 }, one: [Area, string, (x: Awaited<ReturnType<typeof stage>>) => unknown][] = [
    ['files', 'a file', (x) => x.hands.file('one', 'One.txt', 'text/plain', 'One.')], ['files', 'an empty folder', (x) => x.hands.folder('one', 'One')], ['photo', 'a photo', (x) => x.hands.photo('plum')], ['weather', 'a place', (x) => x.weather({ places: [PLACE] })], ['weather', 'what they like', (x) => x.weather({ settings: { temp: 'f' } })],
    ['weather', 'a briefing', (x) => x.weather({ settings: {}, notify: { places: [], brief: PLACE, briefAt: '07:00', email: { warn: false, brief: false } } })], ['weather', 'one that can’t be read', (x) => x.weather({}, 3)], ['fitness', 'a ride', (x) => training.add(x.old.state('fitness') as Parameters<typeof training.add>[0], 'ada', { id: 'r1', start: Date.now() - 2 * 864e5, sport: 'ride', secs: 600, watts: 180, beats: 140, name: 'Ride', every: 10 } as never)],
  ];
  for (const [area, what, put] of one) { const x = await stage(); await put(x); for (const a of AREAS) assert.equal(await x.holds(a), a === area, `${what}: ${a}`); }
});
test('one part of their training that can’t be read hides nothing that another says', async () => {
  const down = (path: string) => (p: string) => p.endsWith(path) ? new Response('', { status: 503 }) : null, ride = (x: Awaited<ReturnType<typeof stage>>) => training.add(x.old.state('fitness') as Parameters<typeof training.add>[0], 'ada', { id: 'r1', start: Date.now() - 2 * 864e5, sport: 'ride', secs: 600, watts: 180, beats: 140, name: 'Ride', every: 10 } as never);
  for (const path of ['/rhythm2', '/time-trial/library', '/fitness/social', '/fitness/garmin', '/fitness/health', '/fitness/strava']) { const x = await stage(); x.says(down(path)); assert.equal(await x.no('fitness'), 'source_down', path); await ride(x); assert.equal(await x.holds('fitness'), true, path); }
  const x = await stage(); x.old.state('fitness').put('rhythm/ada', [{ id: 'a1', day: '2026-12-20', workout: { id: 'w1' }, feedback: null }]); x.says(down('/fitness/me')); assert.equal(await x.holds('fitness'), true, 'what they were asked, though the rest of it can’t be read');
  // (it may not have been able to read what's been offered them, and then leaves that word out)
  const y = await stage(); await ride(y); const real = y.old.fetch; y.old.fetch = async (r, i) => { const a = await real(r, i); if (!new URL(String(r)).pathname.endsWith('/fitness/me')) return a; const { offersToday: _, ...me } = await a.json() as { offersToday: true }; return Response.json(me); }; assert.equal(await y.holds('fitness'), true); const z = await stage(); z.old.fetch = y.old.fetch; assert.equal(typeof await z.no('fitness'), 'string');
});
test('Garmin, Apple Health or Strava not read is said there as not connected, so each is asked by itself before it’s nothing', async () => {
  for (const at of ['garmin', 'health', 'strava']) { const x = await stage(); x.says((p) => p.endsWith(`/fitness/${at}`) ? Response.json({ on: true, well: [] }) : null); assert.equal(await x.holds('fitness'), true, at); }
});
test('it can’t be asked, or doesn’t say all of it: a refusal, and never nothing', async () => {
  for (const [answer, code] of [[() => new Response('<h1>Back soon</h1>', { status: 503 }), 'source_down'], [() => new Response('<h1>Hello</h1>'), 'source_down'], [() => Response.json({ error: 'Sign in' }, { status: 401 }), 'source_signed_out'], [() => Response.json({ error: 'That changed.' }, { status: 409 }), 'changed_elsewhere'], [() => Response.json({ error: 'Wait' }, { status: 429 }), 'slow_down']] as const) {
    const x = await stage(); x.says(answer); for (const a of AREAS) assert.equal(await x.no(a), code, a);
  }
  const x = await stage(); x.says(() => Response.json({})); for (const a of AREAS) assert.equal(typeof await x.no(a), 'string', `${a}: an answer with nothing in it`); x.says(null); const { gen1: _, ...out } = x.me; for (const a of AREAS) assert.equal(await x.no(a, out as Actor), 'source_signed_out', a);
});
