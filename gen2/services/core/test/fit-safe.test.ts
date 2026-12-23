// What someone recorded or wrote in themselves stays, whatever fails while it's coming in and whichever service goes. And what only Strava knows of stays theirs.
import test from 'node:test'; import assert from 'node:assert/strict'; import { background } from '@inflite/server';
import { letGo, tidyLoose } from '../src/fitness/bytes.ts'; import { workOut } from '../src/fitness/work.ts';
import { ada, ctx, shared, tom } from './scene.ts'; import { DAY, HOUR, NOW, T0, asFit, asTcx, byHand, rideId, says, sha, stage } from './fit-rides.ts';
const ID = rideId(T0), live = background(ada, 'connector'); type S = Awaited<ReturnType<typeof stage>>;
const tidyAll = async (s: S) => { await tidyLoose(s.env, Date.now() + 2 * DAY); const { unnamed, missing } = await s.loose(); assert.deepEqual([unnamed, missing], [[], []]); };
/** The next batch that saves an activity goes through, and then says it didn't. */
const lost = (s: S) => { const db = s.db as { batch: (all: D1PreparedStatement[]) => Promise<unknown> }, real = db.batch; db.batch = async function (this: unknown, all) { const r = await real.call(s.db, all); if ((await s.rows('SELECT 1 FROM fit_activities')).length) { db.batch = real; throw new Error('the connection was lost'); } return r; }; };
/** Several rides in one file, as some watches write them. */
const several = (n: number) => { const all = Array.from({ length: n }, (_, i) => new TextDecoder().decode(asTcx({ start: T0 + i * HOUR, watts: 200 + i * 20, secs: 1200 }))), one = /<Activity [\s\S]*<\/Activity>/; return new TextEncoder().encode(all[0]!.replace(one, all.map((x) => one.exec(x)![0]).join(''))); };

/* ---- failing half way ---- */
test('read back wrongly once it’s in, it’s still in, and is proved the next time', async () => {
  const s = await stage(), f = asFit({ start: T0, watts: 200 }); let down = true; s.hooks.get = () => { if (down) throw new Error('down'); }; await assert.rejects(s.send(ada, f, { id: ID }), /busy/); down = false; assert.deepEqual((await s.loose()).missing, []); await tidyAll(s); assert.ok((await s.one(ID)).line);
  const r = await s.send(ada, f, { id: ID }); assert.deepEqual([r.added, r.already, r.kept?.sha256], [[], [ID], await sha(f)]); assert.equal((await s.alive()).length, 1);
});
test('saved, and told that it wasn’t: nothing it names is deleted, then or by the tidying', async () => {
  for (const q of [{ id: ID }, {}]) { const s = await stage(), f = asFit({ start: T0, watts: 200 }); lost(s); await assert.rejects(s.send(ada, f, q)); assert.equal((await s.alive()).length, 1); await tidyAll(s); const r = await s.send(ada, f, q); assert.equal(r.already.length, 1); assert.ok((await s.core.raw(ada, 'fitness.streams', { params: { id: r.already[0]! } })).ok); }
});
test('the same when two are joined, parted and worked out again', async () => {
  const s = await stage(), [x, y] = [(await s.send(ada, asFit({ start: T0, watts: 200 }))).added[0]!, (await s.send(ada, asFit({ start: T0 + 3 * HOUR, watts: 150 }))).added[0]!]; await s.core.ok(ada, 'fitness.join', { params: { id: x }, body: { other: y } }); const aside = (await s.rows<{ ref: string }>('SELECT ref FROM fit_sources WHERE key IS NOT NULL'))[0]!;
  lost(s); await assert.rejects(s.core.ok(ada, 'fitness.part', { params: { id: x }, body: { source: 'inflite', ref: aside.ref } })); assert.deepEqual((await s.loose()).missing, []); await tidyAll(s); assert.equal((await s.alive()).length, 2);
  await s.run('UPDATE fit_activities SET worked = 0'); for (const { streams } of await s.rows<{ streams: string }>('SELECT streams FROM fit_activities')) s.all.delete(streams); lost(s); await assert.rejects(workOut(ctx(s.env, ada, NOW), [x])); await workOut(ctx(s.env, ada, NOW), [x, y]); await tidyAll(s);
});
test('nothing’s deleted that a row names, whoever says it’s spare, and nothing at all while that can’t be asked', async () => {
  const s = await stage(); await s.send(ada, asFit({ start: T0, watts: 200 }), { id: ID }); await s.list('garmin', [says('g', T0)]); await s.ingest('garmin', 'g', asFit({ start: T0, watts: 200, beats: 140 })); const { file, streams, key } = (await s.rows<{ file: string; streams: string; key: string }>('SELECT file, streams, (SELECT key FROM fit_sources WHERE key IS NOT NULL) AS key FROM fit_activities'))[0]!; assert.ok(key);
  s.all.set('fit/spare', new Uint8Array(1)); await s.run('INSERT INTO fit_loose (key, at) SELECT value, 1 FROM json_each(?1)', JSON.stringify([file, streams, key, 'fit/spare'])); await letGo({ ...s.env, DB: { prepare: () => { throw new Error('down'); } } as never }, [file, 'fit/spare']); assert.equal(s.all.size, 4); await letGo(s.env, [file, streams, key]); assert.equal(s.all.size, 4); assert.equal(await tidyLoose(s.env, NOW), 1); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
});
test('its samples lost, or its file, sending it again puts them back', async () => {
  for (const q of [{ id: ID }, {}]) for (const what of ['streams', 'file'] as const) { const s = await stage(), f = asFit({ start: T0, watts: 200 }), id = (await s.send(ada, f, q)).added[0]!, at = async () => (await s.rows<Record<string, string>>('SELECT file, streams FROM fit_activities'))[0]!; s.all.delete((await at())[what]!); await s.send(ada, f, q); assert.deepEqual((await s.loose()).missing, [], what); assert.ok((await s.core.raw(ada, 'fitness.streams', { params: { id } })).ok); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }); }
});

/* ---- several in one file ---- */
test('two in a file, and it fails between them: the next time brings the other, and the time after nothing', async () => {
  const f = several(2); for (const way of ['by hand', 'its own id', 'a service'] as const) {
    const s = await stage(), send = async () => { if (way !== 'a service') return (await s.send(ada, f, { name: 'two.tcx', ...(way === 'by hand' ? {} : { id: ID }) })).added.length; return Number((await s.ingest('garmin', 'g', f, 'tcx')).fresh); }; let n = 0; s.hooks.put = () => { if (++n === 3) throw new Error('down'); };
    await assert.rejects(send()); assert.equal((await s.alive()).length, 1); s.hooks.put = undefined; assert.equal(await send(), 1, way); assert.equal((await s.alive()).length, 2, way); const was = [await s.rows('SELECT * FROM items ORDER BY id'), await s.rows('SELECT * FROM fit_activities ORDER BY item'), await s.rows('SELECT * FROM fit_sources ORDER BY ref')]; n = 0; s.hooks.put = () => { n++; };
    assert.equal(await send(), 0, way); assert.equal(n, 0, 'not even read'); assert.deepEqual([await s.rows('SELECT * FROM items ORDER BY id'), await s.rows('SELECT * FROM fit_activities ORDER BY item'), await s.rows('SELECT * FROM fit_sources ORDER BY ref')], was); await tidyAll(s);
  }
});
test('one of two thrown away and the file added again, it’s back, as one by itself would be', async () => {
  const s = await stage(), f = several(2), { added } = await s.send(ada, f, { name: 'two.tcx' }); assert.equal(added.length, 2); await s.core.ok(ada, 'items.remove', { params: { id: added[1]! }, query: { version: (await s.one(added[1]!)).version } }); assert.deepEqual((await s.send(ada, f, { name: 'two.tcx' })).added, [added[1]]); assert.equal((await s.alive()).length, 2);
});

/* ---- a service goes ---- */
const end = (s: S, connector: string) => s.core.ok(live, 'source.end', { body: { connector, keep: false } }), rowOf = async (s: S, id: string) => (await s.rows<{ title: string; starts: number; ends: number; data: string; deleted: number | null; version: number }>('SELECT title, starts, ends, data, deleted, version FROM items WHERE id = ?1', id))[0]!;
test('one written in by hand and joined to a service’s is theirs again when the service goes', async () => {
  for (const by of ['them', 'itself'] as const) {
    const s = await stage(), hand = (await s.core.ok(ada, 'items.make', { body: byHand(T0 + 2 * 60e3, 'Out with Tom', { minutes: 55, notes: 'Wind all the way' }) })).item, was = await rowOf(s, hand.id), far = by === 'them' ? T0 + 3 * HOUR : T0; await s.list('strava', [says('v', far, { title: 'Evening Ride', data: { climb: 300, notes: 'From the service' } })]);
    if (by === 'them') { const other = (await s.alive()).find((x) => x.id !== hand.id)!.id; await s.core.ok(ada, 'fitness.join', { params: { id: hand.id }, body: { other } }); } await s.ingest('strava', 'v', asFit({ start: far, watts: 200 })); assert.equal((await s.alive()).length, 1); assert.equal((await s.one(hand.id)).recorded, true);
    const v = (await s.one(hand.id)).version; await s.core.ok(ada, 'items.change', { params: { id: hand.id }, body: { version: v, title: 'Out with Tom and Maya' } }); await end(s, 'strava');
    const now = await rowOf(s, hand.id), a = await s.one(hand.id), d = JSON.parse(now.data) as Record<string, unknown>; assert.deepEqual([now.title, now.starts, now.ends, now.deleted], ['Out with Tom and Maya', was.starts, was.ends, null], by); assert.deepEqual([d.minutes, d.notes, d.distance, d.climb, d.power], [55, 'Wind all the way', undefined, undefined, undefined], by);
    assert.deepEqual([a.sources, a.recorded, a.minutes, a.line, a.power, a.device], [[], false, 55, undefined, undefined, undefined], by); assert.equal(s.all.size, 0); assert.deepEqual(await s.rows('SELECT 1 FROM carried'), []); assert.doesNotMatch(JSON.stringify([await s.rows('SELECT * FROM items WHERE deleted IS NULL'), await s.rows('SELECT * FROM fit_activities'), await s.rows('SELECT * FROM fit_sources')]), /Evening Ride|From the service/);
    // (and disconnecting it again, or another, finds nothing to take)
    await end(s, 'strava'); await end(s, 'garmin'); assert.deepEqual((await s.alive()).map((x) => x.title), ['Out with Tom and Maya']);
  }
});
test('two services on one written in by hand: it’s theirs again once both have gone, whichever goes first', async () => {
  for (const order of [['strava', 'garmin'], ['garmin', 'strava']]) {
    const s = await stage(), hand = (await s.core.ok(ada, 'items.make', { body: byHand(T0 + 9 * HOUR, 'Out with Tom', { minutes: 55 }) })).item; await s.list('strava', [says('v', T0, { title: 'Evening Ride' })]); await s.list('garmin', [says('g', T0 + 4 * HOUR)]); for (const { id } of (await s.alive()).filter((x) => x.id !== hand.id)) await s.core.ok(ada, 'fitness.join', { params: { id: hand.id }, body: { other: id } });
    await end(s, order[0]!); assert.equal((await rowOf(s, hand.id)).deleted, null); assert.doesNotMatch(JSON.stringify(await s.rows('SELECT more, raw FROM carried')), order[0] === 'strava' ? /strava|Evening Ride/ : /garmin/); await end(s, order[1]!); const a = await s.one(hand.id), r = await rowOf(s, hand.id); assert.deepEqual([a.title, r.starts, a.minutes, a.sources], ['Out with Tom', T0 + 9 * HOUR, 55, []]); assert.deepEqual(await s.rows('SELECT 1 FROM carried'), []);
  }
});
test('the name a service gave goes with it, and one they gave it doesn’t', async () => {
  for (const named of [false, true]) {
    const s = await stage(); await s.list('garmin', [says('g', T0, { title: 'Lunch Ride' })]); await s.list('strava', [says('v', T0, { title: 'Kestrel climb' })]); const id = (await s.alive())[0]!.id; assert.equal((await s.one(id)).title, 'Kestrel climb'); if (named) await s.core.ok(ada, 'items.change', { params: { id }, body: { version: (await s.one(id)).version, title: 'Mine' } });
    await end(s, 'strava'); await workOut(ctx(s.env, ada, NOW), (await s.rows<{ item: string }>('SELECT item FROM fit_activities WHERE worked = 0')).map((r) => r.item)); assert.equal((await s.one(id)).title, named ? 'Mine' : 'Lunch Ride');
  }
});

/* ---- only theirs ---- */
test('what only Strava knows of can’t be moved to where others are, and can once its file’s here', async () => {
  const s = await stage(); await shared(s.env, 'spc_club', 'Club', [[tom, 'owner'], [ada, 'edit']]); await s.list('strava', [says('v', T0)]); const id = (await s.alive())[0]!.id, move = async (space: string) => { const r = await s.core.call(ada, 'items.change', { params: { id }, body: { version: (await rowOf(s, id)).version, space } }) as { error?: { code: string; message: string } }; return r.error?.message; };
  assert.equal(await move('spc_club'), 'Strava lets only you see this one. Add its file to share it.'); assert.equal((await s.core.ok(tom, 'items.list', { query: { type: 'activity' } })).items.length, 0); await s.send(ada, asFit({ start: T0, watts: 200 })); assert.equal((await s.alive()).length, 1); assert.equal(await move('spc_club'), undefined); assert.equal(await move('me'), undefined);
});
