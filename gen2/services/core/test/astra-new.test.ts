// Somebody who's never used the older Astra: whether it's here for them or they stay with the older one's pages, which is as the older
// one says it is. Against its real stand-in (tools/older/astra.mjs, and fitness.mjs for Groups). Who may have it so is live's: live/test/astra-open.test.ts.
import assert from 'node:assert/strict'; import { describe, test } from 'node:test'; import type { Actor } from '@inflite/contract'; import { background } from '@inflite/server';
import * as area from '../../../tools/older/astra.mjs'; import * as training from '../../../tools/older/fitness.mjs'; import { memory, older } from '../../../tools/older/index.mjs';
import { standsOf } from '../src/older-left.ts'; import type { Env } from '../src/env.ts'; import { shaOf } from '../src/fitness/bytes.ts'; import { ada, maya, ran, stage, tom } from './astra-scene.ts';

const people = { maya, tom, ada }, MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, THREE = ['GET astra-road', 'GET astra-setup', 'POST social read'];
/** Someone whose account there was only made for them, by joining here. `fill`: it's as the stand-in fills it, with Maya's, Tom's and Ada's (and Groups, which are Fitness's there). `off`: what one address of its answers instead. */
async function joined(who: keyof typeof people = 'ada', o: { fill?: boolean; training?: boolean } = {}) {
  const kept = memory(), clock = { on: 0 }, there = older({ astra: area, fitness: training }, { now: () => Date.now() + clock.on, key: 'k'.repeat(40), store: kept }), asked: string[] = [], off: { path: string | null; as: (init?: RequestInit) => Promise<Response> } = { path: null, as: async () => new Response('<h1>Away</h1>', { status: 502 }) };
  const GEN1 = { fetch: async (r: Request | string, init?: RequestInit) => { const path = new URL(typeof r === 'string' ? r : r.url).pathname.replace('/api/fitness/', ''), b = typeof init?.body === 'string' ? JSON.parse(init.body) as { op?: string } : {}; asked.push(`${init?.method ?? 'GET'} ${path}${b.op ? ` ${b.op}` : ''}`); return off.path === path ? off.as(init) : there.fetch(r, init); } } as Env['GEN1'];
  const s = await stage({ GEN1 }); await s.run('DELETE FROM crossings'); for (const [name, fill] of [['astra', o.fill], ['fitness', o.fill || o.training]] as const) if (fill) await there.order({ area: name, do: 'fill' }); else kept.put(`first/${name}`, { holds: {} }); const f = there.state('fitness');
  const p = await there.as(who), me: Actor = { ...people[who], gen1: { id: p.id, cookie: p.cookie }, gen1made: true }, as = (x: Partial<Actor>) => ({ ...me, ...x }) as Actor, state = there.state('astra');
  const ask = async (open: boolean, a: Actor = me) => s.core.ok(background(a, 'system'), 'astra.new', { body: { open } }), rows = () => s.rows<{ area: string; state: string; kept: string; switched: number }>('SELECT * FROM crossings WHERE account = ?1 ORDER BY area', me.account);
  return { ...s, clock, there, state, fit: f, asked, off, me, as, ask, open: (a?: Actor) => ask(true, a).then((x) => x.astra), row: async () => (await rows()).find((r) => r.area === 'astra'), crossings: rows, home: async (a = me) => (await s.core.ok(a, 'astra.home')).home, homes: async () => (await s.rows("SELECT 1 FROM homes WHERE part = 'gen1-fitness' AND back IS NULL")).length,
    /** the minute or the day it's gone by for is over */ later: () => s.run("UPDATE cache SET until = 0 WHERE key LIKE 'astra-there:%' OR key LIKE 'fit-there:%'") };
}
/** What's asked of the older Astra: once each, all three. */
const astras = (asked: string[]) => asked.filter((x) => THREE.includes(x)).sort();

describe('an account there that was only made for them', () => {
  test('and holds nothing: Astra’s here the first time they open it, Fitness with it, and everything in it answers', async () => {
    const x = await joined(); assert.deepEqual(await x.ask(true), { astra: 'here', fitness: 'here' }); assert.deepEqual([await x.home(), await x.homes()], ['here', 1]); assert.deepEqual([...new Set(astras(x.asked))], THREE);
    const h = await x.core.ok(x.me, 'astra.home'); assert.ok(h.since); assert.deepEqual([h.kept, h.road, h.times], [[], null, []]); assert.equal((await x.core.ok(x.me, 'astra.time', { params: { course: 'lake' }, body: ran('lake', 2000) })).best, true); await x.core.ok(x.me, 'astra.keep', { params: { what: 'garage' }, body: { version: 0, body: area.garage() as never } }); assert.equal((await x.core.ok(x.me, 'fitness.get')).home, 'here');
    const n = astras(x.asked).filter((y) => y !== 'GET astra-setup').length; assert.equal(await x.open(), 'here'); assert.equal(astras(x.asked).filter((y) => y !== 'GET astra-setup').length, n, 'and it’s never asked again');
  });
  test('only Astra’s door opens it: not its home being asked for, nor Fitness being opened, nor being asked where it is', async () => {
    const x = await joined(); assert.equal(await x.home(), 'older'); assert.deepEqual(await x.ask(false), { astra: 'older', fitness: 'older' }); assert.deepEqual(x.asked, []); assert.equal((await x.core.ok(x.me, 'fitness.get')).home, 'here'); assert.equal(await x.home(), 'older'); assert.equal(await x.row(), undefined); assert.deepEqual(await x.ask(false), { astra: 'older', fitness: 'here' }); assert.equal(await x.open(), 'here');
    assert.equal((await x.core.call(x.me, 'astra.new', { body: { open: true } })).ok, false, 'and nobody but InFlite itself can ask');
  });
  test('as the stand-in has them: Maya with a garage, a road and times, Tom with one time, and Ada with a garage nobody can read all stay with it', async () => {
    for (const who of ['maya', 'tom', 'ada'] as const) { const x = await joined(who, { fill: true }); assert.equal(await x.open(), 'older', who); assert.deepEqual(astras(x.asked), THREE, who); assert.deepEqual([await x.home(), await x.homes(), await x.crossings()], ['older', 0, []], `nothing’s begun for ${who}`); }
  });
  const kept: Record<string, (x: Awaited<ReturnType<typeof joined>>) => unknown> = { 'a garage': (x) => area.setGarage(x.state, 'ada', area.garage()), 'a road': (x) => area.setRoad(x.state, 'ada', area.road()), 'a place in Groups, and so perhaps times': (x) => { x.fit.put('social/ada', { clubs: [], saved: 0 }); } };
  for (const [what, put] of Object.entries(kept)) test(`and has only ${what} in it: they stay, it isn’t asked again that day, and what they’ve there is still theirs to bring`, async () => {
    const x = await joined(); await put(x); assert.equal(await x.open(), 'older'); const n = x.asked.length; assert.equal(await x.open(), 'older'); assert.equal(x.asked.length, n); assert.deepEqual([await x.homes(), await x.crossings()], [0, []]);
    const { until } = (await x.rows<{ until: number }>("SELECT until FROM cache WHERE key LIKE 'astra-there:%'"))[0]!; assert.ok(until > Date.now() + DAY - HOUR && until <= Date.now() + DAY);
  });
  test('and had a garage and a road, since taken away: that’s nothing', async () => { const x = await joined(); area.setGarage(x.state, 'ada', area.garage()); area.setGarage(x.state, 'ada', null); area.setRoad(x.state, 'ada', area.road()); area.setRoad(x.state, 'ada', null); assert.equal(await x.open(), 'here'); });
  test('and any part of it doesn’t answer, or answers without saying: nothing’s decided, it isn’t asked again at once, and it’s here once all of it says there’s nothing', async () => {
    for (const path of ['astra-setup', 'astra-road', 'social']) for (const as of [async () => new Response('<h1>Away</h1>', { status: 502 }), async () => Response.json({ error: 'Unavailable.' }, { status: 503 }), async () => Response.json({ error: 'Wait.' }, { status: 429 }), async () => Response.json({ error: 'Sign in' }, { status: 401 }), async () => Response.json({ revision: 0 }), async () => { throw new Error('away'); }]) {
      const x = await joined(); x.off.path = path; x.off.as = as; assert.equal(await x.open(), 'older', path); const n = x.asked.length; assert.equal(await x.open(), 'older'); assert.equal(x.asked.length, n, path); assert.deepEqual([await x.homes(), await x.crossings()], [0, []]);
      const { until } = (await x.rows<{ until: number }>("SELECT until FROM cache WHERE key LIKE 'astra-there:%'"))[0]!; assert.ok(until <= Date.now() + MIN); x.off.path = null; await x.later(); assert.equal(await x.open(), 'here', path);
    }
  });
  test('and the stand-in’s own ways of going wrong are none of them taken for nothing', async () => { for (const as of ['503', '429', '401', 'half', 'lost', 'someone', 'roadless']) { const x = await joined(); await x.there.order({ area: 'astra', do: 'stop', as, after: 0, times: null }); assert.equal(await x.open(), 'older', as); assert.deepEqual(await x.crossings(), [], as); await x.there.order({ area: 'astra', do: 'back' }); await x.later(); assert.equal(await x.open(), 'here', as); } });
  test('and is slow: opening Astra doesn’t wait long for it, and all of it’s asked at once', async () => {
    const x = await joined(); x.off.path = 'astra-road'; x.off.as = (init) => new Promise((_, no) => { const held = setTimeout(() => {}, 30e3); init!.signal!.addEventListener('abort', () => { clearTimeout(held); no(init!.signal!.reason as Error); }); });
    const from = performance.now(); assert.equal(await x.open(), 'older'); assert.ok(performance.now() - from < 5000); assert.deepEqual(astras(x.asked), THREE); x.off.path = null; await x.later(); assert.equal(await x.open(), 'here');
  });
  test('and has training there, though nothing of Astra’s: a ride is saved in Fitness, so they stay until that’s here', async () => {
    const x = await joined('maya', { training: true }); x.fit.delete('social/maya'); assert.equal(await x.open(), 'older'); assert.deepEqual([await x.homes(), await x.row()], [0, undefined]);
    await x.run("INSERT INTO homes (account, part, at, was) VALUES (?1, 'gen1-fitness', 1, '{}')", x.me.account); await x.later(); assert.equal(await x.open(), 'here', 'and then Astra needs no moving');
  });
  test('and they aren’t signed in to it just now: it can’t be asked, so nothing’s decided', async () => { const x = await joined(); assert.equal(await x.open(x.as({ gen1: undefined })), 'older'); assert.deepEqual(x.asked, []); assert.equal(await x.open(), 'here'); });
  test('a guest is as anybody else is', async () => { const x = await joined(); assert.equal(await x.open(x.as({ role: 'guest' })), 'here'); const y = await joined('tom', { fill: true }); assert.equal(await y.open(y.as({ role: 'guest' })), 'older'); });
  test('two devices opening it at once both find it here, and it’s made once', async () => { const x = await joined(); assert.deepEqual(await Promise.all([x.open(), x.open(), x.open()]), ['here', 'here', 'here']); assert.equal((await x.crossings()).filter((r) => r.area === 'astra').length, 1); assert.equal(await x.homes(), 1); });
  test('it’s been brought before, or is on its way: it’s left where it is, and isn’t asked', async () => { for (const [state, home] of [['back', 'older'], ['copying', 'moving'], ['checked', 'moving']] as const) { const x = await joined(); await x.run("INSERT INTO crossings (account, area, state, kept, started) VALUES (?1, 'astra', ?2, '{\"id\":\"p3\"}', 1)", x.me.account, state); assert.equal(await x.open(), home); assert.equal((await x.row())!.state, state); assert.deepEqual(x.asked, []); } });
  test('what’s made there later comes when it’s asked for, and until it has been looked at, it isn’t said that nothing’s left', async () => {
    const x = await joined(), says = async () => (await standsOf(x.db, [x.me.account])).map((r) => r.part); await x.open(); assert.deepEqual(await says(), []);
    x.state.put('joined/ada', true); area.setTime(x.state, 'ada', 'lake', 2300); area.setRoad(x.state, 'ada', area.road()); for (let i = 0; i < 6; i++) { await x.core.ok(background(x.me, 'connector'), 'carry.run', { body: { area: 'astra', to: 'here', without: false } }); await x.run("UPDATE crossings SET kept = json_remove(kept, '$.pace') WHERE area = 'astra'"); x.clock.on += 61e3; }
    const h = await x.core.ok(x.me, 'astra.home'); assert.deepEqual(h.times.map((t) => [t.course, t.seconds]), [['lake', 2300]]); assert.equal(h.road!.hash, await shaOf(new TextEncoder().encode(JSON.stringify(area.road())))); assert.ok((await says()).includes('astra'));
  });
});

describe('everybody else', () => {
  test('an account there from before, empty or not, or one nobody has said was made for them: it isn’t asked, and they stay with it', async () => { const x = await joined(); assert.equal(await x.open(x.as({ gen1made: undefined })), 'older'); assert.deepEqual(x.asked, []); assert.equal(await x.homes(), 0); });
  test('one who never had an account there: it’s here, and stays so with all they do here', async () => {
    const x = await joined(), who = x.as({ gen1: undefined, gen1made: undefined }); assert.equal((await x.core.ok(who, 'fitness.get')).home, 'here'); await x.core.ok(who, 'items.make', { body: { type: 'document', title: 'Shopping', data: { kind: 'note', body: 'Milk' } } as never }); assert.equal(await x.open(who), 'here'); assert.equal((await x.core.ok(who, 'fitness.get')).home, 'here'); assert.deepEqual(x.asked, []);
  });
  test('one they aren’t signed in to: anything that came from it is a sign of it still, with their Fitness here or not', async () => {
    for (const fitness of [false, true]) for (const at of ['diary', 'files', 'fitness', 'astra']) { const x = await joined(), who = x.as({ gen1: undefined, gen1made: undefined }); if (fitness) await x.run("INSERT INTO homes (account, part, at, was) VALUES (?1, 'gen1-fitness', 1, '{}')", x.me.account); await x.run("INSERT INTO crossings (account, area, state, kept, started) VALUES (?1, ?2, ?3, '{\"id\":\"p3\"}', 1)", x.me.account, at, at === 'astra' ? 'back' : 'on'); assert.equal(await x.open(who), 'older', at); }
  });
  test('one that has gone: what they do here is all there is, whatever was there, and nobody’s asked', async () => {
    for (const o of [{}, { gen1made: undefined }]) { const x = await joined('maya', { fill: true }); assert.equal(await x.open(x.as({ gen1: undefined, gen1gone: true, ...o })), 'here'); assert.deepEqual(x.asked, []); }
    const y = await joined(); await y.run("INSERT INTO crossings (account, area, state, kept, started) VALUES (?1, 'astra', 'back', '{\"id\":\"p3\"}', 1)", y.me.account); assert.equal(await y.open(y.as({ gen1: undefined, gen1gone: true })), 'here');
  });
  test('one that went while Astra was coming across: what had come is theirs', async () => {
    const x = await joined('maya', { fill: true }), all = x.as({ gen1made: undefined }); await x.run("INSERT INTO homes (account, part, at, was) VALUES (?1, 'gen1-fitness', 1, '{}')", x.me.account); assert.notEqual((await x.core.ok(background(all, 'connector'), 'carry.run', { body: { area: 'astra', to: 'here', without: false } })).state, 'on'); assert.equal(await x.home(), 'moving');
    const gone = x.as({ gen1: undefined, gen1made: undefined, gen1gone: true }); assert.equal(await x.open(gone), 'here'); assert.equal((await x.core.ok(gone, 'astra.home')).times.some((t) => t.course === 'lake'), (await x.rows("SELECT 1 FROM carried WHERE area = 'astra' AND ref = 'time:lake'")).length > 0); assert.equal((await x.core.ok(gone, 'astra.home')).times.length, (await x.rows("SELECT 1 FROM carried WHERE area = 'astra' AND kind = 'time' AND state = 'here'")).length); assert.ok((await x.core.ok(gone, 'astra.home')).times.length);
  });
});
