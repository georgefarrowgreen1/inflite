// Somebody who joined InFlite 2 by a link, and so has an account in the older one that was only made for them: whether Fitness is
// here for them or they stay with the older one's pages, which is as the older one says it is.
import assert from 'node:assert/strict'; import { beforeEach, describe, test } from 'node:test'; import type { Actor } from '@inflite/contract';
import { newHere } from '../src/carry/fit-new.ts'; import { ctx } from './scene.ts'; import { DAY, HOUR, MIN, NOW, at, day, pretend, stage, type Stage } from './carry-fit.ts'; import { whole } from './carry-whole.ts';

beforeEach(() => pretend());
const START = { ftp: 200, weight: 75, lthr: 160, maxHr: 182, restHr: 55, runPace: 330, css: 120 };
/** Ada, who joined by a link. `asked`: every address the older one's asked for. */
async function joined() {
  const s = await stage('ada'), me: Actor = { ...s.me, gen1made: true }, asked: string[] = [], fetch = s.gen1.fetch.bind(s.gen1); s.gen1.fetch = ((r: Request | string | URL, i?: RequestInit) => { asked.push(new URL(r instanceof Request ? r.url : String(r)).pathname); return fetch(r as string, i); }) as never;
  const as = (o: Partial<Actor>) => ({ ...me, ...o }) as Actor; return { s, me, as, asked, home: async (who = me) => (await s.core.ok(who, 'fitness.get', {})).home, homes: () => s.one<number>("SELECT count(*) FROM homes WHERE part = 'gen1-fitness'"), open: (who = me) => newHere(ctx(s.env, who, Date.now())) };
}
/** Their record there, as its own page sends it: all of it, whatever was changed. */
const record = (s: Stage, o: object = {}, profile: object = {}, prefs: object = {}) => { s.state.put('me/ada', { ver: 1, data: { profile: { ...START, set: [], ftpLog: [], ...profile }, plan: null, rhythm: null, swaps: {}, feel: {}, workouts: [], prefs: { examples: false, maps: 'always', ...prefs }, ...o } }); };

describe('an account there that was only made for them', () => {
  test('and holds nothing: Fitness is here the first time they open it, and the older one’s never asked again', async () => {
    const x = await joined(); assert.equal(await x.home(), 'here'); assert.equal(await x.homes(), 1); assert.ok(x.asked.includes('/api/fitness/me')); const n = x.asked.length; assert.equal(await x.home(), 'here'); assert.deepEqual((await x.s.core.ok(x.me, 'gear.list', {})).gear, []); assert.equal(x.asked.length, n);
  });
  test('whatever they ask for first opens it, an app of theirs too, and what’s InFlite’s own doing opens nothing', async () => {
    const x = await joined(); assert.equal((await x.s.core.call(x.as({ via: 'system' }), 'gear.list', {})).ok, false); assert.equal(await x.homes(), 0); assert.deepEqual((await x.s.core.ok(x.as({ via: 'token', scopes: ['rides:read'] }), 'gear.list', {})).gear, []); assert.equal(await x.homes(), 1);
  });
  test('a page that’s only looking opens nothing: Settings, a map, or a space with what’s shared there', async () => {
    for (const gone of [{}, { gen1: undefined, gen1made: undefined, gen1gone: true as const }]) {
      const x = await joined(), who = x.as(gone), look = async () => (await x.s.core.ok(who, 'fitness.get', { query: { look: '1' } })).home; assert.equal(await look(), 'older'); assert.equal((await x.s.core.call(who, 'share.list', { query: { space: 'me' } })).ok, false);
      assert.deepEqual([await x.homes(), await x.s.one('SELECT count(*) FROM crossings'), x.asked], [0, 0, []]); assert.equal(await x.home(who), 'here'); assert.equal(await look(), 'here'); assert.deepEqual((await x.s.core.ok(who, 'share.list', { query: { space: 'me' } })).outings, []);
    }
  });
  test('and has one ride in it: they stay with the older one, where it is, and it isn’t asked again that day', async () => {
    const x = await joined(); await x.s.ride('i-1', at(-20, 8)); assert.equal(await x.home(), 'older'); await assert.rejects(x.s.core.ok(x.me, 'gear.list', {}), /still in the older/); const n = x.asked.length; x.s.wait(HOUR); assert.equal(await x.home(), 'older'); assert.equal(x.asked.length, n); assert.equal(await x.homes(), 0); assert.equal(await x.s.one('SELECT count(*) FROM crossings'), 0);
    // (they've taken it away there, so there's nothing to stay for)
    x.s.remove('i-1'); x.s.wait(DAY); assert.equal(await x.home(), 'here');
  });
  test('and was opened there and put back as it was, or only its welcome was read: that’s nothing', async () => { for (const prefs of [{}, { onboarded: true }]) { const x = await joined(); record(x.s, {}, {}, prefs); assert.equal(await x.home(), 'here'); } });
  const rhythm = { days: [60, 45, 60, 0, 60, 120, 90], run: false, swim: false, lean: 'balanced', mode: 'build', start: at(-20, 0), at: at(-20, 9) }, key = String(at(1, 0));
  const kept: Record<string, (s: Stage) => unknown> = {
    'a week to train in': (s) => record(s, { rhythm }), 'a programme': (s) => record(s, { plan: { id: 'ftp', start: at(-7, 0) } }), 'a day off': (s) => record(s, { swaps: { [key]: null } }), 'how they felt': (s) => record(s, { feel: { [key]: { legs: 1 } } }), 'a workout of their own': (s) => record(s, { workouts: [{ id: 'own', steps: [] }] }),
    'a goal': (s) => record(s, {}, {}, { goal: { kind: 'ftp', value: 250 } }), 'a number they set': (s) => record(s, {}, { set: ['weight'] }), 'a number that’s been worked out': (s) => record(s, {}, { maxHr: 191 }), 'their power as it was': (s) => record(s, {}, { ftpLog: [[at(-9, 0), 200, 0]] }), 'miles': (s) => record(s, {}, {}, { units: 'imperial' }), 'no asking each morning': (s) => record(s, {}, {}, { ask: false }),
    'a record that can’t be read': (s) => { s.state.put('me/ada', { ver: 3, data: null }); }, 'nights': (s) => { s.state.put('well/ada', { health: [{ day: day(-1), sleep: 26000 }] }); }, 'a plan from a friend': (s) => { s.state.put('offers/ada', [{ id: 'of1', start: at(4, 8), stop: at(4, 10), state: 'new' }]); }, 'a time to ride': (s) => { s.state.put('times/ada', [{ day: day(3), start: at(3, 6), stop: at(3, 7) }]); },
    'a session that was asked of them': (s) => { s.state.put('rhythm/ada', [{ id: '1'.padStart(24, '0'), day: day(-9), workout: { id: 'x' }, feedback: null }]); }, 'a race': (s) => { s.state.put('library/ada', [{ key: ['result', at(-30, 7)], revision: 1, value: { actual: 1384 } }]); }, 'a club': (s) => { s.state.put('social/ada', { clubs: [], saved: 0 }); }, 'a planned route': () => { pretend({ route: { readRoute: () => Promise.resolve({ ref: 'r-1', version: '', raw: '{}' }) } }); },
  };
  for (const [what, put] of Object.entries(kept)) test(`and has ${what} in it: they stay with it`, async () => { const x = await joined(); await put(x.s); assert.equal(await x.home(), 'older'); assert.equal(await x.homes(), 0); });

  test('and doesn’t answer: nothing’s decided, it isn’t asked again at once, and Fitness is here once it says there’s nothing', async () => {
    for (const as of ['503', '429', '401', 'someone']) { const x = await joined(); await x.s.wrong(as, { times: null }); assert.equal(await x.home(), 'older', as); const n = x.asked.length; assert.equal(await x.home(), 'older'); assert.equal(x.asked.length, n, as); assert.equal(await x.homes(), 0); assert.equal(await x.s.one('SELECT count(*) FROM crossings'), 0); await x.s.well(); x.s.wait(2 * MIN); assert.equal(await x.home(), 'here', as); }
  });
  test('and any one part of it doesn’t answer: the rest isn’t taken for all of it', async () => {
    for (const part of ['me', 'rhythm2', 'time-trial/library', 'social']) { const x = await joined(), fetch = x.s.gen1.fetch; let off = true; x.s.gen1.fetch = ((r: string, i?: RequestInit) => off && new URL(r).pathname === `/api/fitness/${part}` ? Promise.resolve(new Response('<h1>Away</h1>', { status: 502 })) : fetch(r, i)) as never; assert.equal(await x.home(), 'older', part); off = false; x.s.wait(2 * MIN); assert.equal(await x.home(), 'here', part); }
    pretend({ route: { readRoute: () => Promise.reject(new Error('It broke')) } }); const x = await joined(); assert.equal(await x.home(), 'older'); pretend(); x.s.wait(2 * MIN); assert.equal(await x.home(), 'here');
    // (what's been offered them couldn't be read there, which it says by leaving a word out)
    const y = await joined(), fetch = y.s.gen1.fetch; y.s.gen1.fetch = (async (r: string, i?: RequestInit) => { const a = await fetch(r, i); return new URL(r).pathname === '/api/fitness/me' ? Response.json({ ...await a.json() as object, offersToday: undefined }) : a; }) as never; assert.equal(await y.home(), 'older');
  });
  test('and is slow: opening Fitness doesn’t wait long for it', async () => {
    const x = await joined(), fetch = x.s.gen1.fetch; let slow = true; x.s.gen1.fetch = ((r: string, i?: RequestInit) => slow ? new Promise((_, no) => { const held = setTimeout(() => {}, 30e3); i!.signal!.addEventListener('abort', () => { clearTimeout(held); no(i!.signal!.reason as Error); }); }) : fetch(r, i)) as never;
    const from = performance.now(); assert.equal(await x.home(), 'older'); assert.ok(performance.now() - from < 6000); slow = false; x.s.wait(2 * MIN); assert.equal(await x.home(), 'here');
  });
  test('and they aren’t signed in to it just now: it can’t be asked, so nothing’s decided', async () => { const x = await joined(); assert.equal(await x.home(x.as({ gen1: undefined })), 'older'); assert.equal(await x.home(), 'here'); });
  test('and has gone: what they do here is all there is', async () => { const x = await joined(); for (const o of [{ gen1gone: true as const, gen1: undefined }, { gen1gone: true as const, gen1: undefined, gen1made: undefined }]) assert.equal(await x.home(x.as(o)), 'here'); assert.deepEqual(x.asked, []); });
  test('two devices opening it at once both find it here, and it’s made once', async () => {
    const x = await joined(); await x.s.apply('garmin', [x.s.says('2', at(-1, 8)), x.s.says('3', at(-3, 8))]); await x.s.apply('strava', [x.s.says('1', at(-1, 8) + 20e3)]); const all = await Promise.all(['fitness.get', 'fitness.get', 'gear.list', 'fitness.activities'].map((n) => x.s.core.call(x.me, n as 'fitness.get', {}))); assert.deepEqual(all.map((r) => r.ok), [true, true, true, true], JSON.stringify(all).slice(0, 300));
    assert.equal(await x.homes(), 1); assert.equal((await x.s.core.ok(x.me, 'fitness.activities', { query: { limit: 10 } })).activities.length, 2);
  });
  test('one device is told nothing while another’s told it’s empty: both find it here', async () => {
    const x = await joined(), fetch = x.s.gen1.fetch; let first = true; x.s.gen1.fetch = (async (r: string, i?: RequestInit) => { if (first) { first = false; assert.equal(await x.open(), true); return new Response('', { status: 503 }); } return fetch(r, i); }) as never; assert.equal(await x.open(), true); assert.equal(await x.homes(), 1);
  });
  test('stopped part of the way, it goes on the next time, and what’s been kept there meanwhile is seen first', async () => {
    const half = async () => { const x = await joined(); await x.s.run("INSERT INTO crossings (account, area, state, kept, started) VALUES (?1, 'fitness', 'copying', '{\"step\":\"others\"}', ?2)", x.me.account, NOW); return x; }; assert.equal(await (await half()).home(), 'here'); const y = await half(); await y.s.ride('i-1', at(-1, 8)); assert.notEqual(await y.home(), 'here');
  });
  test('what else of theirs is kept there, or has moved here, is no sign of Fitness', async () => {
    const x = await joined(); await x.s.core.ok(x.me, 'items.make', { body: { type: 'document', title: 'Shopping', data: { kind: 'note', body: 'Milk' } } as never }); assert.equal(await x.s.one("SELECT count(*) FROM items WHERE source = 'gen1-notes'"), 1, 'it lives there, too');
    for (const area of ['diary', 'files', 'photo', 'weather']) { await x.s.run("INSERT INTO crossings (account, area, state, kept, started) VALUES (?1, ?2, 'on', '{\"id\":\"x\"}', ?3)", x.me.account, area, NOW); await x.s.run("INSERT INTO carried (account, area, ref, kind, state, at) VALUES (?1, ?2, 'r', 'file', 'here', ?3)", x.me.account, area, NOW); }
    await x.s.run("INSERT INTO came (account, source, ref, item, version, at) VALUES (?1, 'gen1-calendar', 'e1', 'itm_x', 1, ?2)", x.me.account, NOW); assert.equal(await x.home(), 'here');
  });
  test('what came here from its Fitness is a sign of it, and then it needn’t be asked', async () => {
    const signs: ((x: Awaited<ReturnType<typeof joined>>) => Promise<unknown>)[] = [(x) => x.s.apply('gen1-fitness', [x.s.plan(day(1), 'Threshold')]), (x) => x.s.run("INSERT INTO came (account, source, ref, item, version, at) VALUES (?1, 'gen1-fitness', 'i-1', 'itm_x', 1, ?2)", x.me.account, NOW),
      (x) => x.s.run("INSERT INTO crossings (account, area, state, kept, started) VALUES (?1, 'fitness', 'back', '{\"id\":\"x\"}', ?2)", x.me.account, NOW), (x) => x.s.run("INSERT INTO carried (account, area, ref, kind, state, at) VALUES (?1, 'fitness', 'r', 'activity', 'copied', ?2)", x.me.account, NOW)];
    for (const [i, put] of signs.entries()) { const x = await joined(); await put(x); assert.equal(await x.home(), 'older', `${i}`); assert.deepEqual(x.asked, []); }
  });
  test('Fitness begun here takes in what’s kept there later, when they ask for it', async () => { const x = await joined(); assert.equal(await x.home(), 'here'); await x.s.ride('i-late', at(-1, 8)); await x.s.until('here', 'on'); assert.equal((await x.s.list()).activities.length, 1); });
});

describe('everybody else is as they were', () => {
  test('an account there from before, empty or not, or one nobody has said was made for them: it isn’t asked, and they stay with it', async () => { const x = await joined(); assert.equal(await x.home(x.as({ gen1made: undefined })), 'older'); assert.equal(await x.homes(), 0); assert.deepEqual(x.asked, []); const s = await whole(); assert.equal((await s.core.ok(s.me, 'fitness.get', {})).home, 'older'); });
  test('one they aren’t signed in to: any area that came across is a sign of it still', async () => { for (const area of ['diary', 'files', 'photo', 'weather', 'astra']) { const x = await joined(), who = x.as({ gen1: undefined, gen1made: undefined }); await x.s.run("INSERT INTO crossings (account, area, state, started) VALUES (?1, ?2, 'on', ?3)", x.me.account, area, NOW); assert.equal(await x.home(who), 'older', area); } });
});
