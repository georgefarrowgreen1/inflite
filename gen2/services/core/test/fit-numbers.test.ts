// Your numbers and what they touch, your nights and mornings, and how all of it stands today.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { Actor, Fitness } from '@inflite/contract'; import { background } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts';
import { bestTime } from '../src/fitness/sessions.ts'; import { formOf, seriesOf } from '../src/fitness/form.ts'; import { readySaid, sourceOn } from '../src/fitness/nights.ts'; import { numberBack } from '../src/fitness/numbers.ts'; import { workOut } from '../src/fitness/work.ts';
import { addDays, dayAt, startOf } from '../src/views/when.ts'; import { ada, add, addAll, ctx, maya, meteo, online, tom } from './scene.ts'; import { HOUR, NOW, asFit, byHand, says, stage } from './fit-rides.ts';

type S = Awaited<ReturnType<typeof stage>>; const Z = 'Europe/London', today = dayAt(Z, NOW), day = (n: number) => addDays(today, n), at = (n: number, hour = 8) => startOf(Z, day(n)) + hour * HOUR, live = background(ada, 'connector');
const key = (...scopes: string[]) => testActor({ account: 'acc_ada', name: 'Ada', via: 'token', scopes: scopes as Actor['scopes'] });
const set = (s: S, what: string, on: number, value: number | null, who: Actor = ada) => s.core.ok(who, 'fitness.number.set', { params: { what, day: day(on) }, body: { value } } as never), now = (s: S, who: Actor = ada): Promise<Fitness> => s.core.ok(who, 'fitness.get', {});
const loads = async (s: S) => Object.fromEntries((await s.rows<{ day: string; load: number; how: string }>('SELECT day, load, how FROM fit_activities ORDER BY start')).map((r) => [r.day, [r.load, r.how]]));
const watts = (n: number, power: number, more: object = {}) => says(`w${n}`, at(n), { title: `Ride ${n}`, secs: 3600, data: { power, ...more } });
const nights = (s: S, connector: string, all: object[]) => s.core.ok(live, 'fitness.nights.apply', { body: { connector, nights: all.map((n) => ({ source: connector, ...n })) } } as never), night = (n: number, o: object = {}) => ({ day: day(n), hrv: 60, low: 50, high: 70, rest: 48, minutes: 450, ...o });

/* ---- form ---- */
test('seventy days of 50 is fifty fit, and neither tired nor fresh: it isn’t begun from nought, as if they’d never done a thing before', () => {
  const days = Array.from({ length: 70 }, (_, i) => ({ day: addDays('2026-10-05', i), load: 50, count: 1, guessed: 0 })); assert.deepEqual(formOf(days, '2026-12-13'), { fitness: 50, fatigue: 50, form: 0, on: '2026-12-13', before: 50, said: 42, of: 42, guessed: 0 });
  assert.equal(formOf(days.slice(0, 5), '2026-10-09'), null, 'too few to say'); assert.equal(formOf(days, '2027-02-01'), null, 'and too long ago'); assert.equal(formOf([], '2026-12-13'), null); assert.equal(seriesOf(days, '2026-10-14').length, 10); assert.equal(formOf(days.map((d) => ({ ...d, guessed: 1 })), '2026-12-13')!.said, 0);
});
test('form is there when the service gave no load for any of it, and says what it went by', async () => {
  const s = await stage(); await s.list('strava', Array.from({ length: 12 }, (_, i) => says(`s${i}`, at(-i - 1), { secs: 3600 }))); const f = (await now(s)).form!; assert.ok(f.fitness > 0); assert.deepEqual([f.on, f.of, f.guessed, f.said], [today, 12, 12, 0]);
  await set(s, 'heart', -30, 165); assert.equal((await now(s)).form!.guessed, 12, 'no heart rate, so nothing better'); assert.equal((await now(s)).count, 12); assert.equal((await now(s)).first, day(-12));
});
test('a night isn’t an activity: a month of them changes neither form nor how many', async () => {
  const s = await stage(); await s.list('garmin', Array.from({ length: 8 }, (_, i) => watts(-i - 1, 180))); const was = await now(s); assert.deepEqual(await nights(s, 'garmin', Array.from({ length: 30 }, (_, i) => night(-i))), { added: 30, changed: 0 }); const is = await now(s); assert.deepEqual([is.form, is.count, is.first], [was.form, was.count, was.first]); assert.equal((await s.alive()).length, 8);
});
test('two thousand activities are one question each, as ten are', async () => {
  const asked = async (n: number) => {
    const s = await stage(), all = Array.from({ length: n }, (_, i) => ({ id: `itm_a${i}`, start: at(-1) - i * 9 * HOUR })); await s.run("INSERT INTO items (id, type, title, space, owner, source, starts, links, data, version, seq, created, updated) SELECT json_extract(value, '$.id'), 'activity', 'Ride', 'acc_ada', 'acc_ada', 'inflite', json_extract(value, '$.start'), '[]', '{\"sport\":\"ride\",\"planned\":false}', 1, 1, 1, 1 FROM json_each(?1)", JSON.stringify(all));
    await s.run("INSERT INTO fit_activities (item, account, start, day, sport, seconds, metres, load, how, sums, updated) SELECT json_extract(value, '$.id'), 'acc_ada', json_extract(value, '$.start'), json_extract(value, '$.day'), 'ride', 3600, 25000, 50, 'time', '{}', 1 FROM json_each(?1)", JSON.stringify(all.map((a) => ({ ...a, day: dayAt(Z, a.start) }))));
    let count = 0; const real = s.db.prepare.bind(s.db); (s.db as { prepare: unknown }).prepare = (q: string) => { count++; return real(q); }; const f = await now(s); assert.equal(f.count, n); const p = await s.core.ok(ada, 'fitness.progress', { query: { from: day(-800), to: day(1) } }); assert.equal(p.weeks.reduce((x, w) => x + w.count, 0), n); return count;
  };
  assert.equal(await asked(2000), await asked(10));
});

/* ---- numbers ---- */
test('a new FTP touches that day and what follows, up to the next one, and nothing before', async () => {
  const s = await stage(); await set(s, 'ftp', -60, 200); await s.list('garmin', [-40, -30, -20, -10, -5].map((n) => watts(n, 200))); const all = await loads(s); assert.deepEqual(Object.values(all), Array(5).fill([100, 'power']));
  const versions = async () => Object.fromEntries((await s.rows<{ id: string; day: string; version: number }>('SELECT i.id, a.day, i.version FROM items i JOIN fit_activities a ON a.item = i.id')).map((r) => [r.day, r.version])), before = await versions();
  await set(s, 'ftp', -10, 200); const r = await set(s, 'ftp', -25, 250); assert.equal(r.redone, 1, 'only the one between'); assert.deepEqual(await loads(s), { ...all, [day(-20)]: [64, 'power'] }); const after = await versions(); assert.deepEqual(Object.keys(after).filter((d) => after[d] !== before[d]), [day(-20)]);
  assert.equal((await s.rows<{ load: number }>("SELECT json_extract(i.data, '$.load') AS load FROM items i JOIN fit_activities a ON a.item = i.id WHERE a.day = ?1", day(-20)))[0]!.load, 64, 'and the diary says the same'); assert.deepEqual(r.entries.map((e) => [e.what, e.day, e.value, e.how]), [['ftp', day(-10), 200, 'you'], ['ftp', day(-25), 250, 'you'], ['ftp', day(-60), 200, 'you']]);
  const out = await set(s, 'ftp', -25, null); assert.equal(out.redone, 1); assert.deepEqual(await loads(s), all, 'taken out, it’s as it was');
});
test('sent again it does nothing, and the history says once what each change did', async () => {
  const s = await stage(); await s.list('garmin', [watts(-3, 200), watts(-2, 200)]); const lines = async () => (await s.rows<{ say: string }>("SELECT say FROM journal WHERE did = 'said' ORDER BY rowid")).map((r) => r.say); assert.equal((await set(s, 'ftp', -5, 200)).redone, 2); assert.equal((await set(s, 'ftp', -5, 200)).redone, 0); assert.equal((await lines()).length, 1); assert.match((await lines())[0]!, /^Set your FTP from .+: 2 rides worked out again$/);
  await set(s, 'ftp', -5, 210); await set(s, 'weight', 0, 68.26); await set(s, 'ftp', -5, null); await set(s, 'ftp', -5, null); const said = await lines(); assert.equal(said.length, 4); assert.match(said[1]!, /^Changed your FTP/); assert.equal(said[2], 'Set your weight from today'); assert.match(said[3]!, /^Took out your FTP/); assert.equal((await now(s)).numbers.weight?.value, 68.3);
});
test('more than a hundred at once are all done, and the history has one line for them', async () => {
  const s = await stage(); await set(s, 'ftp', -400, 200); await s.list('garmin', Array.from({ length: 230 }, (_, i) => watts(-i - 1, 200))); assert.equal((await set(s, 'ftp', -300, 250)).redone, 230); assert.deepEqual(await s.rows('SELECT load, worked > 0 AS done, count(*) AS n FROM fit_activities GROUP BY 1, 2'), [{ load: 64, done: 1, n: 230 }]); assert.deepEqual(await s.rows("SELECT json_extract(data, '$.load') AS load, count(*) AS n FROM items WHERE type = 'activity' GROUP BY 1"), [{ load: 64, n: 230 }]); assert.equal((await s.rows("SELECT id FROM journal WHERE did = 'said' AND say LIKE '%230 rides worked out again'")).length, 1);
});
test('what a number can’t be is refused in words, and so is a day that hasn’t come', async () => {
  const s = await stage(); await assert.rejects(set(s, 'ftp', 0, 20), /FTP is usually between 50 and 600 W\./); await assert.rejects(set(s, 'run', 0, 60), /Threshold pace is usually between 2:00 and 15:00 a km\./); await assert.rejects(set(s, 'heart', 0, 20), /between 80 and 230\./); await assert.rejects(set(s, 'ftp', 1, 200), /hasn’t come yet/); await assert.rejects(set(s, 'ftp', 0, 200, key('rides:read', 'rides:write')), /not_allowed/); assert.deepEqual((await s.core.ok(ada, 'fitness.numbers', {})).entries, []);
  // (a pace typed for a mile isn't a whole number of seconds for a kilometre)
  const paces = (await set(s, 'run', 0, 259.7)).entries; assert.equal(paces.find((e) => e.what === 'run')!.value, 259.7);
});
test('a load they set themselves stands, whatever the numbers become', async () => {
  const s = await stage(); await set(s, 'ftp', -9, 200); const { item } = await s.core.ok(ada, 'items.make', { body: byHand(at(-3), 'Out with Tom', { power: 200 }) }); assert.deepEqual((await loads(s))[day(-3)], [100, 'power']); const { item: now } = await s.core.ok(ada, 'items.get', { params: { id: item.id } }); await s.core.ok(ada, 'items.change', { params: { id: item.id }, body: { version: now.version, data: { load: 77 } } } as never);
  await set(s, 'ftp', -9, 250); assert.equal((await s.rows<{ load: number }>("SELECT json_extract(data, '$.load') AS load FROM items"))[0]!.load, 77); assert.equal((await loads(s))[day(-3)]![0], 77);
});
test('one with a recording: its load at once, and its zones from its samples straight after', async () => {
  const s = await stage(); await set(s, 'ftp', -9, 200); const f = await s.send(ada, asFit({ start: at(-3), secs: 3600, watts: 200, beats: 150 })), id = f.added[0]!, was = await s.one(id); assert.equal(was.how, 'power'); const r = await set(s, 'ftp', -9, 250); assert.equal(r.redone, 1); await s.core.settled(); const is = await s.one(id);
  assert.ok(Math.abs(is.load - was.load * .64) <= 1, `${was.load} to ${is.load}`); assert.equal(is.sums.ftp, 250); assert.ok(is.sums.zones); assert.notDeepEqual(is.sums.zones, was.sums.zones); assert.equal((await s.rows<{ n: number }>('SELECT count(*) AS n FROM fit_activities WHERE worked = 0'))[0]!.n, 0);
  assert.equal((await workOut(ctx(s.env, ada, NOW), [id])), 1); assert.equal((await s.one(id)).load, is.load, 'and worked out whole, it’s the same');
});
test('heart, running and swimming numbers touch only what goes by them', async () => {
  const s = await stage(); await s.list('garmin', [says('r', at(-4), { secs: 3000, data: { sport: 'run', distance: 10000, heart: 150 } }), says('s', at(-3), { secs: 1800, data: { sport: 'swim', distance: 1500 } }), says('b', at(-2), { secs: 3600, data: { heart: 140 } }), says('w', at(-1), { secs: 3600, data: { sport: 'strength', distance: undefined } })]);
  assert.equal((await set(s, 'swim', -9, 120)).redone, 1); assert.equal((await loads(s))[day(-3)]![1], 'pace'); assert.equal((await set(s, 'run', -9, 300)).redone, 1); assert.deepEqual((await loads(s))[day(-4)], [83, 'pace']); assert.equal((await set(s, 'heart', -9, 160)).redone, 2); const l = await loads(s); assert.deepEqual([l[day(-4)]![1], l[day(-2)], l[day(-1)]![1]], ['heart', [77, 'heart'], 'time']); assert.equal((await set(s, 'max', -9, 190)).redone, 0);
});
test('its zones, and an FTP the rides say, until it’s the one they’ve given', async () => {
  const s = await stage(); let n = await s.core.ok(ada, 'fitness.numbers', {}); assert.deepEqual(n, { entries: [], zones: { power: null, heart: null, run: null }, suggest: null });
  const r = await s.send(ada, asFit({ start: at(-3), secs: 3600, watts: 260 })); assert.equal(r.added.length, 1); await set(s, 'ftp', -9, 200); n = await set(s, 'heart', -9, 168); n = await set(s, 'run', -9, 300); assert.deepEqual(n.zones, { power: [0, 110, 150, 180, 210, 240, 300], heart: [0, 136, 151, 158, 168], run: [420, 360, 330, 300, 285] });
  assert.equal(n.suggest!.what, 'ftp'); assert.ok(n.suggest!.value > 230 && n.suggest!.value < 275); assert.match(n.suggest!.say, /^Your last (six|twelve) weeks say your FTP is about \d+ W\.$/); assert.deepEqual((await set(s, 'ftp', 0, n.suggest!.value)).suggest, null); assert.equal((await now(s)).suggest, null);
});
test('a change is put back from the history: the number, its loads, and only if nobody’s changed it since', async () => {
  const s = await stage(); await set(s, 'ftp', -9, 200); await s.list('garmin', [watts(-3, 200)]); await set(s, 'ftp', -9, 250); assert.equal((await loads(s))[day(-3)]![0], 64); const last = async () => (await s.rows<{ id: string; account: string; did: 'said'; before: string; undone: number | null; undoes: string | null; say: string }>("SELECT * FROM journal WHERE did = 'said' ORDER BY rowid DESC LIMIT 1"))[0]!;
  const e = await last(), c = ctx(s.env, ada, NOW + 5); Object.assign(c, { tell: () => {}, later: () => {} }); await assert.rejects(numberBack(ctx(s.env, tom, NOW), e), /nothing to put back/); await numberBack(c, e); assert.equal((await loads(s))[day(-3)]![0], 100); assert.equal((await s.rows<{ undone: number }>('SELECT undone FROM journal WHERE id = ?1', e.id))[0]!.undone, NOW + 5); const back = await last(); assert.equal(back.undoes, e.id); assert.match(back.say, /^Put your FTP back from .+: 1 ride worked out again$/); await assert.rejects(numberBack(c, e), /changed since/);
});
test('Undo in the history puts a number back', async () => {
  const s = await stage(), day = addDays(today, -3), set = (value: number) => s.core.ok(ada, 'fitness.number.set', { params: { what: 'ftp', day }, body: { value } } as never); await set(200); await set(250); const list = async () => (await s.core.ok(ada, 'journal.list', { query: {} })).entries, [e] = await list(); assert.equal(e!.undo, 'can', JSON.stringify(e)); await assert.rejects(s.core.ok(tom, 'journal.undo', { params: { id: e!.id } }), /not_found/);
  const r = await s.core.ok(ada, 'journal.undo', { params: { id: e!.id } }); assert.equal(r.entry.undo, 'done'); assert.equal((await s.core.ok(ada, 'fitness.numbers', {})).entries[0]!.value, 200); await assert.rejects(s.core.ok(ada, 'journal.undo', { params: { id: e!.id } }), /undone already/); assert.match((await list())[0]!.say, /^Put your FTP back/); const first = (await list()).at(-1)!; await assert.rejects(s.core.ok(ada, 'journal.undo', { params: { id: e!.id } }), /already/); await s.core.ok(ada, 'journal.undo', { params: { id: first.id } }); assert.deepEqual((await s.core.ok(ada, 'fitness.numbers', {})).entries, []);
});
test('stopped half way, the same number sent again finishes what was left', async () => {
  const s = await stage(); await set(s, 'ftp', -9, 200); await s.list('garmin', [watts(-3, 200), watts(-2, 200)]); await s.run('UPDATE fit_activities SET was = ?1', JSON.stringify({ kind: 'power', tss: 100, iF: 1, ftp: 200, np: 200, moving: 3600, secs: 3600 }));
  const real = s.db.batch.bind(s.db); let n = 0; (s.db as { batch: unknown }).batch = (all: D1PreparedStatement[]) => { if (++n === 2) throw new Error('D1_ERROR: gone away'); return real(all); }; await assert.rejects(set(s, 'ftp', -9, 250)); assert.equal((await loads(s))[day(-3)]![0], 100); assert.equal((await set(s, 'ftp', -9, 250)).redone, 2); assert.deepEqual(Object.values(await loads(s)), [[64, 'power'], [64, 'power']]);
  assert.equal((await set(s, 'ftp', -9, 250)).redone, 0); assert.equal((await s.rows("SELECT id FROM journal WHERE say LIKE 'Changed your FTP%'")).length, 1);
});
test('one in the Bin when a number changes has the new load once it’s put back', async () => {
  const s = await stage(); await set(s, 'ftp', -9, 200); await s.list('garmin', [watts(-3, 200)]); const id = (await s.alive())[0]!.id, { item: now } = await s.core.ok(ada, 'items.get', { params: { id } }), gone = await s.core.ok(ada, 'items.remove', { params: { id }, query: { version: now.version } } as never) as { journal: string };
  assert.equal((await set(s, 'ftp', -9, 250)).redone, 0); await s.core.ok(ada, 'journal.undo', { params: { id: gone.journal } }); assert.equal((await loads(s))[day(-3)]![0], 64);
});
test('what came from the older InFlite is scaled with the number, and goes back to what it was', async () => {
  const s = await stage(); await set(s, 'ftp', -9, 200); await s.list('garmin', [watts(-3, 200)]); const first = { kind: 'power', tss: 90, iF: 1, ftp: 200, np: 200, moving: 3600, secs: 3600 }; await s.run('UPDATE fit_activities SET was = ?1', JSON.stringify(first)); await set(s, 'ftp', -9, 250); assert.equal((await loads(s))[day(-3)]![0], 58, '90 × 0.64'); await set(s, 'ftp', -9, 200); const l = (await loads(s))[day(-3)]![0] as number; assert.ok(Math.abs(l - 90) <= 1, String(l)); assert.deepEqual(JSON.parse((await s.rows<{ was: string }>('SELECT was FROM fit_activities'))[0]!.was).first, first, 'with what it said at first beside it');
});

/* ---- nights and mornings ---- */
test('a night read twice is one, one with less keeps what it had, and only news is written', async () => {
  const s = await stage(); assert.deepEqual(await nights(s, 'garmin', [night(-1), night(-1, { score: 80 }), night(0)]), { added: 2, changed: 0 }); assert.deepEqual(await nights(s, 'garmin', [night(-1), night(0)]), { added: 0, changed: 0 }); assert.deepEqual(await nights(s, 'garmin', [{ day: day(0), minutes: 400 }]), { added: 0, changed: 1 }); assert.deepEqual(await nights(s, 'garmin', []), { added: 0, changed: 0 });
  const r = await s.core.ok(ada, 'fitness.nights', { query: { from: day(-5), to: day(1) } }); assert.deepEqual(r.nights, [{ day: day(0), source: 'garmin', hrv: 60, low: 50, high: 70, rest: 48, minutes: 400 }, { day: day(-1), source: 'garmin', hrv: 60, low: 50, high: 70, rest: 48, minutes: 450, score: 80 }]); assert.deepEqual(r.usual, { hrv: [50, 70] }); assert.deepEqual((await s.core.ok(ada, 'fitness.nights', { query: { from: day(1), to: day(1) } })).nights, []);
  await assert.rejects(s.core.ok(ada, 'fitness.nights.apply', { body: { connector: 'garmin', nights: [] } }), /not_found/);
});
test('one source at a time: the one with the most, kept until it has none for a fortnight', () => {
  const rows = (source: string, from: number, to: number) => Array.from({ length: to - from }, (_, i) => ({ day: day(from + i), source })), sorted = (a: { day: string }[]) => a.sort((x, y) => x.day < y.day ? -1 : 1) as { day: string; source: string }[];
  assert.equal(sourceOn([], today), null); const both = sorted([...rows('garmin', -40, -10), ...rows('apple-health', -30, 0)]); assert.equal(sourceOn(both, day(-10)), 'garmin'); assert.equal(sourceOn(both, day(0)), 'garmin', 'four nights left in the fortnight'); assert.equal(sourceOn(both, day(4)), 'apple-health'); assert.equal(sourceOn(sorted([...rows('garmin', -3, 0), ...rows('apple-health', -3, 0)]), today), 'garmin'); assert.equal(sourceOn(rows('you', -300, -200), today), 'you');
  assert.equal(sourceOn(sorted([...rows('you', -12, 1), ...rows('garmin', -9, 1)]), today), 'garmin', 'what they write in themselves never shuts a watch out'); assert.equal(sourceOn(sorted([...rows('garmin', -40, -20), ...rows('you', -2, 1)]), today), 'you');
});
test('a night written in counts in the three before today, and one written in first is filled in by the watch that comes after', async () => {
  const s = await stage(), put = (n: number, minutes: number) => s.core.ok(ada, 'fitness.night', { params: { day: day(n) }, body: { minutes } } as never); await put(0, 370); assert.equal((await now(s)).today.night!.source, 'you'); await nights(s, 'garmin', Array.from({ length: 20 }, (_, i) => night(-i, { minutes: i ? 450 : 440 }))); assert.deepEqual((await now(s)).today.night, { day: today, source: 'you', hrv: 60, low: 50, high: 70, rest: 48, minutes: 370 });
  assert.doesNotMatch((await now(s)).today.ready!.say, /three short nights/); await put(-1, 380); await put(-2, 370); assert.match((await now(s)).today.ready!.say, /three short nights/);
});
test('typed in by hand it stands for its day, over the watch’s, and taken out the watch’s is back', async () => {
  const s = await stage(); await nights(s, 'garmin', Array.from({ length: 10 }, (_, i) => night(-i))); const put = (n: number, body: object | null, who: Actor = ada) => s.core.ok(who, 'fitness.night', { params: { day: day(n) }, body } as never); assert.deepEqual((await put(0, { minutes: 300 })).night, { day: today, source: 'you', hrv: 60, low: 50, high: 70, rest: 48, minutes: 300 }); assert.equal((await now(s)).today.night!.minutes, 300); assert.equal((await put(0, null)).night!.minutes, 450); assert.equal((await put(-20, { rest: 50 })).night!.rest, 50); assert.equal((await put(-20, null)).night, null);
  await assert.rejects(put(1, { minutes: 300 }), /hasn’t come yet/); await assert.rejects(put(0, {}), /Write in how long you slept/); assert.deepEqual((await put(0, { rest: 60 }, key('health:write'))).night, { day: today, source: 'you', rest: 60 }, 'a key that only writes is told only that'); await assert.rejects(put(0, { rest: 60 }, key('rides:write')), /not_allowed/); assert.equal((await now(s, tom)).today.night, null);
});
test('how the morning is, said from what’s known, and null from nothing', async () => {
  assert.equal(readySaid(null, null, null), null); assert.deepEqual(readySaid({ form: 0, fitness: 50 }, { sleep: 0, legs: 0, mood: 1 }, null)!.say, 'You slept badly and your legs are heavy.'); assert.equal(readySaid({ form: 0, fitness: 50 }, null, null)!.say, 'Much as you usually are.');
  const s = await stage(), check = (n: number, body: object | null, who: Actor = ada) => s.core.ok(who, 'fitness.check', { params: { day: day(n) }, body } as never); const first = await check(0, { sleep: 2, legs: 2, mood: 2 }); assert.equal(first.ready!.word, 'Ready'); assert.equal(first.changed, null); const t = (await now(s)).today; assert.deepEqual(t.check, { sleep: 2, legs: 2, mood: 2 }); assert.deepEqual(t.ready, first.ready); const bad = await check(0, { sleep: 0, legs: 0, mood: 0 }); assert.ok(bad.ready!.score < first.ready!.score); assert.equal((await check(0, null)).ready, null); assert.equal((await s.rows('SELECT day FROM fit_checks')).length, 0);
  await assert.rejects(check(1, { sleep: 1, legs: 1, mood: 1 }), /hasn’t come yet/); assert.deepEqual(await check(0, { sleep: 1, legs: 1, mood: 1 }, key('rides:write')), { ready: null, changed: null });
});
test('a night well under their usual is said so, and one good one isn’t', async () => {
  const s = await stage(); await nights(s, 'garmin', [...Array.from({ length: 20 }, (_, i) => night(-i - 1, { hrv: 60 + i % 3, rest: 48 + i % 2 })), night(0, { hrv: 35, rest: 60, minutes: 300 })]); const low = (await now(s)).today.ready!; assert.match(low.say, /heart rate variability is under its usual/); assert.match(low.say, /resting heart rate is 1[12] over its usual/); await nights(s, 'garmin', [night(0, { hrv: 62, rest: 48, minutes: 480 })]); assert.ok((await now(s)).today.ready!.score > low.score);
});

/* ---- today ---- */
test('a recording is waited for only while there’s an activity it’s of', async () => {
  const s = await stage(); await s.list('garmin', [watts(-3, 200), watts(-2, 200)]); assert.equal((await now(s)).waiting, 2); const [a] = await s.alive(), { item } = await s.core.ok(ada, 'items.get', { params: { id: a!.id } }); await s.core.ok(ada, 'items.remove', { params: { id: a!.id }, query: { version: item.version } } as never); assert.equal((await now(s)).waiting, 1);
});
test('nothing yet: every part of it has an answer, and none is made up', async () => {
  const s = await stage(), f = await now(s); assert.equal(f.home, 'here'); assert.deepEqual([f.version, f.numbers, f.form, f.goals, f.next, f.race, f.stopped, f.waiting, f.pace, f.suggest, f.count, f.first], [0, {}, null, [], null, null, [], 0, {}, null, 0, null]); assert.deepEqual(f.today, { day: today, session: null, done: [], night: null, check: null, ready: null, best: null, why: [], off: null }); assert.deepEqual(f.room, { used: 0, limit: 5 * 1024 ** 3 });
  await s.run('DELETE FROM homes'); const away = await now(s, { ...ada, gen1: { id: 'g', cookie: 'c', bearer: 'b' } }); assert.notEqual(away.home, 'here'); assert.equal(away.form, null);
});
test('today’s session, the best time for it round the rest of the day, the next one and what’s been done', async () => {
  const s = await stage(), workout = { id: 'x', sport: 'ride', kind: 'Endurance', name: 'Endurance', about: '', steps: [{ kind: 'steady', secs: 3600, from: .65 }] }, late = NOW > at(0, 16), base = late ? 1 : 0;
  const [a, b] = await addAll(s.env, ada, [base + 0, base + 3].map((n) => ({ type: 'activity', title: 'Endurance', allDay: day(n), data: { sport: 'ride', planned: true, minutes: 60 } }) as never)); for (const [i, n] of [[a!, base], [b!, base + 3]] as const) await s.run("INSERT INTO fit_sessions (id, account, day, sport, workout, by, revision, made, updated) VALUES (?1, 'acc_ada', ?2, 'ride', ?3, 'plan', 1, 1, 1)", i.id, day(n), JSON.stringify(workout));
  await online((u) => u.pathname === '/v1/forecast' ? meteo(Z, today, 7, {}) : undefined, async () => { const f = await now(s); if (!late) { assert.equal(f.today.session!.id, a!.id); assert.equal(f.today.session!.is.minutes, 60); if (f.today.best) { assert.ok(Date.parse(f.today.best.from) >= NOW - HOUR); assert.match(f.today.best.say, /dry|rain/i); } assert.equal(f.next!.id, b!.id); } else assert.equal(f.next!.id, a!.id); });
  assert.equal((await now(s, tom)).next, null);
  const eve = await stage(), last = at(0, 23) + 40 * 6e4, still = { id: 'itm_x', day: today, sport: 'ride', state: 'planned', is: { minutes: 60, load: 50, intensity: .7, hard: false } } as const; await online((u) => u.pathname === '/v1/forecast' ? meteo(Z, today, 7, {}) : undefined, async () => { assert.equal(await bestTime(ctx(eve.env, ada, last), still), null, 'tomorrow’s hours aren’t offered for today'); assert.equal(dayAt(Z, Date.parse((await bestTime(ctx(eve.env, ada, last), { ...still, day: day(1) }))!.from)), day(1)); });
  const down = await stage(); await online(() => new Response('no', { status: 503 }), async () => assert.equal(await bestTime(ctx(down.env, ada, NOW), { id: 'itm_x', day: today, sport: 'ride', state: 'planned', is: { minutes: 60, load: 50, intensity: .7, hard: false } }), null, 'the forecast down stops nothing'));
});
test('usual speed goes by rides out on the road, and off it along a gravel route', async () => {
  const s = await stage(); await s.list('garmin', [says('a', at(-2), { secs: 3600, data: { distance: 25000 } }), says('b', at(-3), { secs: 3600, data: { distance: 27000 } }), says('c', at(-4), { secs: 3600, data: { distance: 29000 } }), says('d', at(-5), { secs: 3600, data: { distance: 40000, indoor: true } }), says('e', at(-6), { secs: 900, data: { distance: 9000 } })]); assert.deepEqual((await now(s)).pace, { road: 27 });
  const route = await add(s.env, ada, { type: 'document', title: 'Gravel loop', data: { kind: 'route', distance: 25000, by: 'gravel' } } as never); await s.run("UPDATE items SET data = json_set(data, '$.route', ?1) WHERE type = 'activity' AND json_extract(data, '$.distance') = 25000", route.id); assert.deepEqual((await now(s)).pace, { road: 28, offroad: 25 });
});
test('what only Strava knows of is theirs alone: a key has the rest, and what’s made of it', async () => {
  const s = await stage(); await s.list('strava', [says('s', at(-1), { secs: 7200, data: { distance: 60000 } })]); await s.list('garmin', [says('g', at(-3), { secs: 3600, data: { distance: 25000 } })]); const me = await now(s), k = await now(s, key('rides:read')); assert.deepEqual([me.count, k.count], [2, 1]); assert.deepEqual([me.pace, k.pace], [{ road: 27.5 }, { road: 25 }]); assert.equal(k.first, day(-3)); assert.ok(!JSON.stringify(k).includes('line')); assert.equal((await now(s, maya)).count, 0);
});
test('a number changed again while the last change is still being worked out: every ride goes by the last one', async () => {
  // (held at each lot of a hundred in turn, as a second device or an Undo might fall)
  for (const hold of [1, 2]) {
    const s = await stage(); await set(s, 'ftp', -400, 200); await s.list('garmin', Array.from({ length: 180 }, (_, i) => watts(-i - 1, 200))); const batch = s.db.batch.bind(s.db); let n = 0, there = () => {}, on = () => {}; const at = new Promise<void>((ok) => { there = ok; }), go = new Promise<void>((ok) => { on = ok; });
    s.db.batch = (async (all: D1PreparedStatement[]) => { if (n++ === hold) { there(); await go; } return batch(all); }) as typeof s.db.batch; const first = set(s, 'ftp', -300, 250); await at; await set(s, 'ftp', -300, 300); on(); await first; assert.deepEqual(await s.rows('SELECT load, worked > 0 AS done, count(*) AS n FROM fit_activities GROUP BY 1, 2'), [{ load: 44, done: 1, n: 180 }], `held at ${hold}`); assert.deepEqual(await s.rows("SELECT json_extract(data, '$.load') AS load, count(*) AS n FROM items WHERE type = 'activity' GROUP BY 1"), [{ load: 44, n: 180 }]);
  }
});
test('a number changed while a ride’s being put in: the ride goes by the new one', async () => {
  const s = await stage(); await set(s, 'ftp', -30, 200); const batch = s.db.batch.bind(s.db); let once = false; s.db.batch = (async (all: D1PreparedStatement[]) => { if (!once) { once = true; await set(s, 'ftp', -30, 250); } return batch(all); }) as typeof s.db.batch;
  await s.send(ada, asFit({ start: at(-3), secs: 3600, watts: 199 })); assert.equal(once, true); const [r] = await s.rows<{ load: number }>('SELECT load FROM fit_activities'); assert.ok(Math.abs(r!.load - 64) <= 2, `${r!.load}`);
});
