// Fitness across, when it's stopped half way and not wanted after all, begun again, or told less than it should be.
import assert from 'node:assert/strict'; import { beforeEach, describe, test } from 'node:test';
import type { NewItem } from '@inflite/contract'; import type { hands } from '../src/carry/hands.ts'; import type { Carried } from '../src/carry/run.ts'; import { newHere } from '../src/carry/fit-new.ts'; import { blank, freed, held } from '../src/carry/fit-rows.ts'; import { findAll, laid, type Row } from '../src/store.ts';
import { HOUR, MIN, at, day, pretend, shown, stage, trip, type Stage } from './carry-fit.ts'; import { five, whole } from './carry-whole.ts'; import { ctx } from './scene.ts';

beforeEach(() => pretend());
const titles = async (s: Stage) => (await s.list()).activities.map((x) => x.title).sort(), events = async (s: Stage) => (await s.alive('event')).map((e) => e.title), RIDES = ['Commute home', 'Ride 1', 'Ride 2', 'Ride 3', 'Ride 4', 'Ride 5'];
/** What the older one says of itself, changed on its way: `ids` is every one it has. */
function saying(s: Stage, change: (me: { ids?: string[] }) => void) { const gen1 = s.env.GEN1 as unknown as { fetch: (...a: unknown[]) => Promise<Response> }, ask = gen1.fetch.bind(gen1); let on = true; gen1.fetch = async (...a) => { const r = await ask(...a), [x] = a; if (!on || !/fitness\/me\?/.test(x instanceof Request ? x.url : String(x))) return r; const me = await r.json() as { ids?: string[] }; change(me); return Response.json(me); }; return () => { on = false; }; }
/** As far as the last step of the switch, which is held up. */
async function almost(s: Stage) { await s.until('copy', 'checked'); const prepare = s.db.prepare.bind(s.db); let held = true; s.db.prepare = ((sql: string) => { if (held && /INSERT INTO homes/.test(sql)) throw new Error('D1 went quiet'); return prepare(sql); }) as typeof s.db.prepare; await assert.rejects(s.carry('here')); held = false; s.wait(4 * MIN); assert.equal(await s.one("SELECT json_extract(kept, '$.step') FROM crossings"), 'last'); }
/** A planned route there, as its own file (route.ts) brings it and takes it back: what's been put in the Bin here is only made again if it was going back that did it. */
const route = (say?: string): Partial<typeof hands.route> => ({
  readRoute: () => Promise.resolve({ ref: 'r1', version: 'v1', raw: '{"plan":1}' }), checkRoute: () => say ? { say } : { item: {} as NewItem, day: day(2), time: '08:00', tz: 'Europe/London' },
  async bringRoute(c, row) { if (row.state === 'here') return { writes: [], row }; const id = 'itm_rt1-one', was = (await findAll(c.env.DB, [id])).get(id), gone = !!was && was.deleted !== null && was.version !== row.out; if (gone || was && was.deleted === null) return { writes: [], row: { ...row, item: id, state: 'here', here: gone ? 0 : was!.version, out: null } }; const now = laid(c, { type: 'document', title: 'Round the hills', data: { kind: 'note', body: '' } } as never, id, c.actor.account); if (was) now.version = was.version + 1; return { writes: [{ was: was ?? null, now }], row: { ...row, item: id, state: 'here', here: now.version, out: null } }; },
  async backRoute(c: Parameters<typeof hands.route.readRoute>[0], row: Carried) { const was = (await findAll(c.env.DB, [row.item!])).get(row.item!); if (!was || was.deleted !== null) return { writes: [], row: { ...row, state: 'copied' as const, out: null } }; const now: Row = { ...was, version: was.version + 1, deleted: +c.now, gone: null }; return { writes: [{ was, now }], row: { ...row, state: 'copied' as const, out: now.version } }; },
} as Partial<typeof hands.route>);

describe('stopped at the last moment, and not wanted after all', () => {
  test('the outings and the route are there the next time', async () => {
    pretend({ route: route() }); const s = await whole(); await almost(s); assert.equal((await events(s)).length, 2); await s.until('back', 'back'); assert.deepEqual(await events(s), []); assert.deepEqual((await s.alive('document')).map((r) => r.title), []);
    await s.until('here', 'on'); assert.deepEqual(await events(s), ['Beacon and back', 'Sunday’s long one']); assert.deepEqual((await s.alive('document')).map((r) => r.title).sort(), ['Round the hills', 'Sunday’s long one']);
  });
  test('an outing called off there since isn’t made, and one they’d taken out themselves isn’t either', async () => {
    const s = await whole(); await almost(s); await s.until('back', 'back'); s.state.put('outings', s.state.get<{ id: string }[]>('outings')!.filter((e) => e.id !== 'ev1')); await s.until('here', 'on'); assert.deepEqual(await events(s), ['Sunday’s long one']);
    const [e] = await s.alive('event'); await s.core.ok(s.me, 'items.remove', { params: { id: e!.id }, query: { version: e!.version } }); await s.until('back', 'back'); await s.until('here', 'on'); assert.deepEqual(await events(s), []);
  });
  test('the second time, what was theirs from the first stays', async () => {
    pretend({ route: route() }); const s = await whole(); await s.until('here', 'on'); await s.until('back', 'back'); const was = await s.alive('event'); assert.equal(was.length, 2); await almost(s); await s.until('back', 'back');
    assert.deepEqual((await s.alive('event')).map((r) => r.id), was.map((r) => r.id)); assert.ok((await s.alive('document')).some((r) => r.title === 'Sunday’s long one')); await s.until('here', 'on'); assert.deepEqual(await titles(s), RIDES); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
  });
  test('asked only to copy, it doesn’t go on with a switch that had begun', async () => { const s = await whole(); await almost(s); for (let i = 0; i < 3; i++) { assert.equal((await s.carry('copy')).state, 'checked'); s.wait(MIN); } assert.equal(await s.one('SELECT count(*) FROM homes'), 0); await s.until('here', 'on'); assert.deepEqual(await titles(s), RIDES); });
  for (const again of [false, true]) test(`at every write of the switch, ${again ? 'the second time' : 'the first time'}: here again, it’s all as if it hadn’t been`, { timeout: 300_000 }, async () => {
    // (a session's item has been through two more versions, and says so)
    const words = async (s: Stage) => (await shown(s)).map((x) => x.startsWith('session') ? x.replace(/ \d+ (?=planned|done|skipped|missed|reduced)/, ' ') : x);
    const go = async (n: number) => { const s = await whole(); if (again) { await s.until('here', 'on'); await s.until('back', 'back'); } else await s.until('copy', 'checked'); const t = trip(s, n, again); let on = false; for (let i = 0; i < 20 && !on; i++) { try { on = (await s.carry('here')).state === 'on'; } catch { break; } s.wait(1000); } t.well(); s.wait(4 * MIN); if (t.did() && !on) await s.until('back', 'back'); await s.until('here', 'on'); s.wait(4 * MIN); return { did: t.did(), shown: await words(s), loose: await s.loose() }; };
    const well = await go(1e9); let n = 0; for (; ; n++) { const r = await go(n); if (!r.did) break; assert.deepEqual(r.shown, well.shown, `stopped at ${n}`); assert.deepEqual(r.loose, { unnamed: [], missing: [], rows: 0 }, `at ${n}`); } assert.ok(n > 15, `${n} writes`);
  });
});

describe('gone', () => {
  test('it says it has none, or hardly any: that isn’t believed, however often, and nothing’s let go of', async () => {
    for (const some of [0, 1]) { const s = await whole(); await s.until('copy', 'checked'); const files = s.box.all.size, well = saying(s, (m) => { if (m.ids) m.ids = m.ids.slice(0, some); });
      let a = await s.carry('here'); for (let i = 0; i < 6; i++) { assert.notEqual(a.state, 'on'); s.wait(HOUR); a = await s.carry('here'); } assert.equal(a.stuck, 5 - some); assert.match(a.left[0]!, some ? /^4 activities aren’t in the older InFlite’s list any more: / : /^5 activities aren’t/); assert.equal(s.box.all.size, files); assert.equal(await s.one('SELECT count(*) FROM fit_activities'), 5);
      well(); await s.until('here', 'on'); assert.deepEqual(await titles(s), RIDES); }
  });
  test('or it’s so, and they go on without them', async () => { const s = await whole(); await s.until('copy', 'checked'); for (const a of s.acts.slice(0, 4)) s.remove(a.id); for (let i = 0; i < 3; i++) { await s.carry('copy'); s.wait(HOUR); } assert.equal((await s.carry('here')).stuck, 4); await s.until('here', 'on', { without: true }); assert.ok((await titles(s)).includes('Ride 5')); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }); });
  test('gone on without them, as what has to come does by itself: what’s been copied is kept here all the same, and said', async () => {
    for (const some of [0, 1]) {
      const s = await whole(); await s.until('copy', 'checked'); const reviews = await s.rows("SELECT ref, json_extract(more, '$.review') AS r FROM carried WHERE kind = 'activity' ORDER BY ref"); saying(s, (m) => { if (m.ids) m.ids = m.ids.slice(0, some); }); for (let i = 0; i < 3; i++) { await s.carry('copy'); s.wait(HOUR); }
      const a = await s.until('here', 'on', { without: true }), said = (x: { left: string[] }) => x.left.filter((l) => /kept here/.test(l)); assert.deepEqual(await titles(s), RIDES); assert.deepEqual(await s.rows("SELECT ref, json_extract(more, '$.review') AS r FROM carried WHERE kind = 'activity' ORDER BY ref"), reviews);
      assert.match(said(a).join(), some ? /^4 activities the older InFlite no longer has have been kept here: / : /^5 activities the older/); s.wait(HOUR); const b = await s.carry('here'); assert.deepEqual(said(b), said(a)); assert.equal(b.stuck, 0); assert.deepEqual(await titles(s), RIDES); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
    }
  });
  test('what couldn’t be brought is still said, by name, once the rest is here', async () => {
    const s = await stage(); await five(s); await s.wrong('second', { times: null, after: 0 }); await s.until('copy', 'checked', { turns: 300 }); const said = (x: { left: string[] }) => x.left.filter((l) => /couldn’t be brought/.test(l));
    const a = await s.until('here', 'on', { without: true, turns: 300 }); assert.deepEqual(said(a), ['5 activities couldn’t be brought, and stayed behind in the older InFlite: Ride 1, Ride 2, Ride 3, Ride 4 and Ride 5.']); s.wait(HOUR); assert.deepEqual(said(await s.carry('here')), said(a));
  });
  test('and it’s tried again by itself, once a day, and comes once, with its recording, whatever they’ve of it here by then', async () => {
    for (const has of ['nothing', 'a copy of it that came out differently', 'the same ride, put in by hand']) {
      // (the copy is of one that had no item here before, so nobody can see it)
      const s = has.startsWith('a copy') ? await stage().then(async (x) => ({ ...x, acts: await five(x) })) : await whole(), bad = s.acts[has.startsWith('the same') ? 3 : 0], left = (x: { left: string[] }) => x.left.filter((l) => /couldn’t be brought/.test(l)), gen1 = s.env.GEN1 as unknown as { fetch: (...a: unknown[]) => Promise<Response> }, ask = gen1.fetch.bind(gen1); let ill = true, n = 0, bytes = new Uint8Array();
      gen1.fetch = async (...a) => { const r = await ask(...a); if (!String(a[0]).endsWith(`/api/fitness/acts/${bad!.id}`)) return r; n++; const b = new Uint8Array(await r.arrayBuffer()); bytes = b.slice(); if (ill) b[b.length >> 1]! ^= n; return new Response(b); };
      if (has.startsWith('a copy')) { ill = false; await s.until('copy', 'checked'); ill = true; await s.run("UPDATE carried SET state = 'stuck', error = 'came out differently here', sha = NULL, tries = 6, at = ?1 WHERE ref = ?2", s.now(), bad!.id); }
      const a = await s.until('here', 'on', { without: true, turns: 300 }); assert.deepEqual(left(a), [`1 activity couldn’t be brought, and stayed behind in the older InFlite: ${bad!.name}.`], has);
      if (has.startsWith('the same')) { s.state.put(`review/maya/${bad!.id}`, { ver: 1, review: { workoutId: null, effort: 7, notes: 'Windy.' } }); const r = await s.core.raw(s.me, 'fitness.add', { query: { name: 'ride.fit' }, raw: bytes }); assert.equal(r.status, 200, await r.clone().text()); const [f] = await s.rows<{ item: string }>('SELECT item FROM fit_activities WHERE sha IS NOT NULL ORDER BY updated DESC LIMIT 1'); await s.run('UPDATE fit_activities SET effort = 3 WHERE item = ?1', f!.item); }
      const files = () => s.rows<{ item: string; effort: number | null }>("SELECT a.item, a.effort FROM fit_activities a JOIN items i ON i.id = a.item WHERE i.deleted IS NULL AND a.file IS NOT NULL AND abs(a.start - ?1) < 60000", bad!.start), near = async () => (await s.alive()).filter((r) => r.starts !== null && Math.abs(r.starts - bad!.start) < 5 * MIN).length, rides = await near(), had = await files();
      for (let d = 0; d < 2; d++) { s.wait(25 * HOUR); const was = n; for (let h = 0; h < 3; h++) { const b = await s.carry('here'); assert.deepEqual([left(b), b.stuck], [left(a), 0], has); s.wait(HOUR); } assert.ok(n > was && n <= was + 2, `${n - was} asks`); } 
      ill = false; s.wait(25 * HOUR); assert.deepEqual(left(await s.carry('here')), [], has); s.wait(25 * HOUR); await s.carry('here'); const now = await files(); assert.equal(now.length, 1, has); assert.equal(await near(), Math.max(rides, 1), has); if (had.length) assert.deepEqual([now[0]!.item, now[0]!.effort], [had[0]!.item, 3]); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }, has);
    }
  });
  test('one that fails there holds up nothing else that’s new, and one they’ve removed there since isn’t said to be there', async () => {
    const s = await stage(); await five(s); const gen1 = s.env.GEN1 as unknown as { fetch: (...a: unknown[]) => Promise<Response> }, ask = gen1.fetch.bind(gen1); let how: 'spoilt' | 'down' | 'well' = 'spoilt', n = 0; gen1.fetch = async (...a) => { const r = await ask(...a); if (how === 'well' || !/\/acts\/(g101|s102)$/.test(String(a[0]))) return r; if (how === 'down') return new Response('no', { status: 503 }); const b = new Uint8Array(await r.arrayBuffer()); b[b.length >> 1]! ^= ++n; return new Response(b); };
    await s.until('here', 'on', { without: true, turns: 300 }); how = 'down'; s.wait(25 * HOUR); await s.ride('i-late', at(0, 7), { name: 'Late' }); const a = await s.carry('here'); assert.equal(a.state, 'on'); assert.ok((await titles(s)).includes('Late')); assert.ok(a.left.some((l) => /^2 activities couldn’t be brought/.test(l)));
    how = 'well'; s.remove('g101'); for (let i = 0; i < 2; i++) { s.wait(25 * HOUR); await s.carry('here'); } s.wait(HOUR); const b = await s.carry('here'); assert.ok(!b.left.some((l) => /couldn’t be brought/.test(l)), b.left.join(' ')); assert.ok((await titles(s)).includes('Ride 2'));
  });
  test('one that isn’t in the list is waited for, for an hour', async () => {
    const s = await whole(); await s.until('copy', 'checked'); const well = saying(s, (m) => { if (m.ids) m.ids = m.ids.filter((x) => x !== 'g104'); }); const a = await s.carry('here'); assert.equal(a.state, 'copying'); assert.ok(a.next! > 3000, `${a.next}`); assert.match(a.left[0]!, /^1 activity isn’t in the older InFlite’s list any more/); well(); await s.until('here', 'on'); assert.deepEqual(await titles(s), RIDES);
    const t = await whole(); await t.until('copy', 'checked'); t.remove('g104'); await t.apply('gen1-fitness', [], { gone: ['g104'] }); await t.until('here', 'on'); assert.deepEqual(await titles(t), RIDES.filter((x) => x !== 'Ride 4'));
  });
  test('one it has that was in no page of the list is looked for', async () => { const s = await whole(); await s.until('copy', 'checked'); s.wait(HOUR); await s.carry('copy'); await s.run("DELETE FROM carried WHERE ref = 'g104'"); await s.until('here', 'on'); assert.deepEqual(await titles(s), RIDES); assert.equal(await s.one("SELECT state FROM carried WHERE ref = 'g104'"), 'here'); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }); });
});

describe('here, back, and here again', () => {
  test('one removed here in between stays removed, and doesn’t hold the rest up', async () => {
    const s = await whole(); await s.until('here', 'on'); const r = (await s.list()).activities.find((x) => x.title === 'Ride 5')!; await s.core.ok(s.me, 'items.remove', { params: { id: r.id }, query: { version: (await s.item(r.id))!.version } }); await s.until('back', 'back'); await s.until('here', 'on'); assert.deepEqual(await titles(s), RIDES.slice(0, -1));
  });
  test('one removed there in between, which is theirs, keeps its recording', async () => {
    const s = await whole(); await s.until('here', 'on'); s.remove('i-103'); await s.until('back', 'back'); await s.until('here', 'on'); assert.deepEqual(await titles(s), RIDES); const f = await s.rows<{ file: string | null }>("SELECT a.file FROM fit_activities a JOIN items i ON i.id = a.item WHERE i.title = 'Ride 3'"); assert.ok(f[0]?.file); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
  });
  test('one thrown away between the copy and the switch stays thrown away, and one put back again comes whole', async () => {
    const s = await whole(); await s.until('copy', 'checked'); const id = (await s.by('gen1-fitness', 'g105')).id; await s.run('UPDATE items SET deleted = ?2, version = version + 1 WHERE id = ?1', id, s.now()); await s.until('copy', 'checked'); const a = await s.carry('copy'); assert.ok(a.left.includes('1 you removed here stays removed.'), a.left.join('\n')); assert.equal(a.parts[0]!.there, 4);
    await s.run('UPDATE items SET deleted = NULL, version = version + 1 WHERE id = ?1', id); await s.until('here', 'on'); assert.deepEqual(await titles(s), RIDES); assert.equal(await s.one("SELECT file IS NOT NULL FROM fit_activities WHERE item = ?1", id), 1);
  });
  test('one taken out part of the way through the switch doesn’t stop it', async () => { const s = await whole(); await almost(s); const r = (await s.alive()).find((x) => x.title === 'Ride 3')!; await s.run('UPDATE items SET deleted = ?2, gone = NULL, version = version + 1 WHERE id = ?1', r.id, s.now()); await s.until('here', 'on'); assert.deepEqual(await titles(s), RIDES.filter((x) => x !== 'Ride 3')); });
  test('one put back again part of the way through doesn’t stop it either', async () => { const s = await whole(), id = (await s.by('gen1-fitness', 'g105')).id; await s.run('UPDATE items SET deleted = ?2, version = version + 1 WHERE id = ?1', id, s.now()); await almost(s); await s.run('UPDATE items SET deleted = NULL, version = version + 1 WHERE id = ?1', id); await s.until('here', 'on'); assert.deepEqual(await titles(s), RIDES); });
  test('one that couldn’t come is tried again when they ask later', async () => { const s = await stage(); await five(s); await s.wrong('second', { times: null }); const a = await s.until('copy', 'checked', { turns: 300 }); assert.equal(a.stuck, 5); await s.well(); s.wait(2 * HOUR); await s.until('here', 'on'); assert.equal((await titles(s)).length, 5); });
});

test('one call that has run over doesn’t let go of the next one’s turn', async () => { const s = await stage(); await five(s); await s.carry('copy'); const first = await held(s.db, s.me.account); s.wait(4 * MIN); const second = await held(s.db, s.me.account); assert.ok(first && second); await freed(s.db, s.me.account, first); assert.equal(await held(s.db, s.me.account), 0); await freed(s.db, s.me.account, second); assert.ok(await held(s.db, s.me.account)); });
test('after the switch, their units are said again, and a later route is written though something else changed as it was', async () => {
  const s = await whole(); assert.equal((await s.until('here', 'on')).account?.units?.distance, 'km'); let asked = 0; pretend({ route: { laterRoute: async (c) => { const id = 'itm_rt1-later', was = (await findAll(c.env.DB, [id])).get(id) ?? null; if (!asked++) await s.core.ok(s.me, 'items.make', { body: { id, type: 'document', title: 'Mine', data: { kind: 'note', body: '' } } as never }); const now = laid(c, { type: 'document', title: 'Another way', data: { kind: 'note', body: '' } } as never, id, c.actor.account); return { writes: was ? [] : [{ was, now }], row: blank(c, 'route', 'r2', '{}', { state: 'here', item: id }) }; } } });
  s.wait(HOUR); const a = await s.carry('here'); assert.equal(a.state, 'on'); assert.equal(a.account?.units?.distance, 'km'); assert.equal(asked, 2);
});
test('a planned route that can’t come holds up the switch, and stays behind when they say so', async () => {
  pretend({ route: route('Its length came out differently here, so it wasn’t brought.') }); const s = await whole(), a = await s.until('copy', 'checked'); assert.equal(a.stuck, 1); assert.equal(a.left[0], 'Its length came out differently here, so it wasn’t brought.'); assert.deepEqual(a.parts.find((p) => p.id === 'route'), { id: 'route', name: 'Planned route', there: 1, here: 0 }); assert.equal((await s.carry('here')).state, 'checked');
  const b = await s.until('here', 'on', { without: true }); assert.equal(b.parts.some((p) => p.id === 'route'), false); assert.equal((await s.alive('document')).some((r) => /hills/.test(r.title)), false);
});

describe('someone with nothing there', () => {
  const own = async (s: Stage, n: number) => { for (let i = 0; i < n; i += 100) await s.apply('strava', Array.from({ length: Math.min(100, n - i) }, (_, k) => s.says(String(5000 + i + k), at(-2 - i - k, 8), { title: `Ride ${i + k}` }))); }, nobody = (s: Stage) => ctx(s.env, { ...s.me, gen1: undefined } as typeof s.me, s.now());
  test('years of rides are joined up over several goes', async () => { const s = await stage('ada'); await own(s, 900); let ok = false, turns = 0; for (; turns < 9 && !ok; turns++) try { ok = await newHere(nobody(s)); assert.equal(ok, true, `turn ${turns}`); } catch (e) { assert.match(String(e), /busy/); s.wait(2000); } assert.equal(ok, true); assert.ok(turns > 1); assert.equal(await s.one("SELECT count(*) FROM items WHERE source <> 'inflite'"), 0); });
  test('stopped at every write, it opens the next time', async () => {
    for (let n = 0; ; n++) { const s = await stage('ada'); await own(s, 3); await s.apply('garmin', [s.says('2', at(-2, 8) + 20e3)]); await s.apply('apple-health', [s.night(day(-1), 'Slept 7 h', 'Resting heart rate 48')]); const t = trip(s, n, false); await newHere(nobody(s)).catch(() => {}); t.well(); s.wait(4 * MIN); assert.equal(await newHere(nobody(s)), true, `stopped at ${n}`); assert.equal((await s.core.ok({ ...s.me, gen1: undefined } as typeof s.me, 'fitness.activities', { query: { limit: 10 } })).activities.length, 3); if (!t.did()) { assert.ok(n > 3); break; } }
  });
  test('signed in to an older one since, and the switch not wanted half way: theirs are theirs still', async () => {
    const s = await stage(); await s.apply('garmin', [s.says('601', at(-1, 8), { title: 'Garmin’s own' })]); assert.equal(await newHere(nobody(s)), true); await five(s); s.settle(); const mine = (await s.core.ok(s.me, 'items.make', { body: { type: 'activity', title: 'My session', allDay: day(2), data: { sport: 'ride', planned: true } } as never })).item.id; await s.run("INSERT INTO fit_sessions (id, account, day, sport, workout, by, made, updated) VALUES (?1, ?2, ?3, 'ride', '{}', 'plan', 1, 1)", mine, s.me.account, day(2));
    await almost(s); await s.until('back', 'back'); assert.ok((await titles(s)).includes('Garmin’s own')); assert.ok((await s.alive()).filter((r) => r.title !== 'My session').every((r) => r.source === 'inflite'), 'nobody else’s'); assert.equal((await s.item(mine))!.deleted, null); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }); await s.until('here', 'on'); assert.equal((await titles(s)).length, 6);
  });
});
