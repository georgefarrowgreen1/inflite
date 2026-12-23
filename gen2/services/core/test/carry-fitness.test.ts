// Bringing someone's Fitness here: every ride with its recording, counted on both sides, and nothing shown until it's switched.
import assert from 'node:assert/strict'; import { beforeEach, describe, test } from 'node:test';
import type { Act } from '../../../tools/older/fitness.d.mts'; import { newHere } from '../src/carry/fit-new.ts'; import type { Fit, Src } from '../src/fitness/work.ts'; import { ctx } from './scene.ts';
import { HOUR, MIN, NOW, at, day, iso, pretend, shown, stage, trip, type Stage } from './carry-fit.ts'; import { five, whole } from './carry-whole.ts';

beforeEach(() => pretend());

describe('copying', () => {
  test('every ride comes with its file and its figures, and both sides agree', async () => {
    const s = await stage(), acts = await five(s), a = await s.until('copy', 'checked');
    assert.deepEqual(a.parts.slice(0, 2), [{ id: 'activities', name: 'Activities', there: 5, here: 5 }, { id: 'files', name: 'Files', there: 5, here: 5 }]); assert.equal(a.stuck, 0); assert.deepEqual(a.left, []);
    const fits = await s.rows<Fit>('SELECT * FROM fit_activities ORDER BY start DESC'); assert.equal(fits.length, 5); for (const [i, f] of fits.entries()) { const w = acts[i]!; assert.equal(f.start, w.start); assert.equal(f.load, Math.round(w.sum.tss as number)); assert.equal((JSON.parse(f.was!) as Act).id, w.id); assert.ok(f.file && f.streams && f.shape); }
    const names = (await s.rows<Src>('SELECT * FROM fit_sources ORDER BY source, ref')).map((x) => `${x.source} ${x.ref}`); assert.deepEqual(names, ['garmin 101', 'garmin 104', 'garmin 105', 'older i-103', 'strava 102']); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }); assert.deepEqual(s.gen1.noted(), {});
  });
  test('a byte spoilt on either read is caught, and it’s read again until it’s right', async () => {
    for (const as of ['first', 'second']) { const s = await stage(), acts = await five(s); await s.wrong(as, { times: 3 }); const a = await s.until('copy', 'checked'); assert.deepEqual(a.parts[1], { id: 'files', name: 'Files', there: 5, here: 5 }); for (const r of await s.rows<{ ref: string; size: number }>("SELECT ref, size FROM carried WHERE kind = 'activity'")) assert.equal(r.size, acts.find((x) => x.id === r.ref)!.size); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }); }
  });
  test('one that never comes the same twice is said, holds up the switch, and can be left behind', async () => {
    const s = await stage(); await five(s); await s.wrong('second', { times: null }); const a = await s.until('copy', 'checked', { turns: 300 }); assert.equal(a.stuck, 5); assert.deepEqual(a.left, ['5 files came across differently each time.']); assert.equal((await s.carry('here')).state, 'checked');
    await s.well(); const b = await s.until('here', 'on', { without: true }); assert.ok(b.left.every((x) => !/differently/.test(x))); assert.equal((await s.list()).activities.length, 0);
  });
  test('one that changes while it’s being copied comes as it is at the end, and one removed there goes', async () => {
    const s = await stage(); await five(s); let once = false; const fetch = s.gen1.fetch.bind(s.gen1); s.gen1.fetch = (async (r: Request | string | URL, i?: RequestInit) => { const url = r instanceof Request ? r.url : String(r); if (!once && /acts\/s102/.test(url)) { once = true; s.alter('s102', { name: 'Named since' }); s.remove('g105'); } return fetch(r, i); }) as never;
    const a = await s.until('here', 'on'); assert.equal(once, true); assert.equal(a.parts[0]!.there, 4); assert.deepEqual((await s.list()).activities.map((x) => x.title).sort(), ['Named since', 'Ride 1', 'Ride 3', 'Ride 4']); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
  });
  test('a review written on the last day comes too', async () => {
    const s = await stage(), acts = await five(s); await s.until('copy', 'checked'); s.state.put(`review/maya/${acts[1]!.id}`, { ver: 1, review: { effort: 6, notes: 'Late on.' } }); await s.until('here', 'on'); const f = (await s.rows<Fit>('SELECT * FROM fit_activities WHERE day = ?1', day(-5)))[0]!; assert.equal(f.effort, 6); assert.equal((JSON.parse((await s.item(f.item))!.data) as { notes?: string }).notes, 'Late on.');
  });
  test('another person’s id there is refused, and nothing’s written', async () => {
    const s = await stage(); await five(s); await s.wrong('someone', { times: null }); await assert.rejects(s.carry('copy'), /somebody else/); assert.equal(await s.one("SELECT count(*) FROM carried WHERE kind = 'activity'"), 0); assert.equal(await s.one('SELECT count(*) FROM fit_activities'), 0); assert.equal(s.box.all.size, 0); await s.well(); await s.until('copy', 'checked');
  });
  test('when it refuses, is busy or answers by halves, it says so and carries on from there', async () => {
    // (half a file is one that differs, and is read again without a word)
    for (const [as, says] of [['401', /source_signed_out/], ['409', /changed_elsewhere/], ['429', /slow_down/], ['503', /source_down/], ['half', /source_down/], ['lost', /source_down/]] as const) for (const after of [0, 3, 9]) { const s = await stage(); await five(s); await s.wrong(as, { after, times: 1 }); let said = 0; for (let i = 0; i < 30; i++) { try { if ((await s.carry('copy')).state === 'checked') break; } catch (e) { assert.match(String(e), says); said++; } s.wait(61 * MIN); } const a = await s.until('copy', 'checked'); assert.equal(a.parts[1]!.here, 5, `${as} after ${after}`); if (as === 'half') assert.ok(said <= 1); else assert.equal(said, 1, `${as} after ${after}`); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }); }
  });
  test('taken back before the switch, it’s as if nothing had been copied', async () => {
    const s = await whole(), was = await shown(s); await s.until('copy', 'checked'); await s.until('back', 'back'); assert.deepEqual(await shown(s), was); assert.equal(s.box.all.size, 0); assert.equal(await s.one("SELECT count(*) FROM carried"), 0); await s.until('here', 'on'); assert.equal((await s.list()).activities.length, 6);
  });
});

describe('the switch', () => {
  test('nothing shows until it’s here, and then all of it does, each ride once', async () => {
    const s = await whole(), before = await s.alive(), kept = new Map(await Promise.all(s.acts.map(async (a) => [a.id, (await s.by('gen1-fitness', a.id)).id] as const)));
    const note = (await s.core.ok(s.me, 'items.make', { body: { type: 'document', title: 'About that ride', links: [(await s.by('strava', '9001')).id], data: { kind: 'note', body: '<p>Windy.</p>' } } as never })).item;
    const c = await s.until('copy', 'checked'); assert.deepEqual(c.parts.map((p) => [p.id, p.there - p.here]), [['activities', 0], ['files', 0], ['plan', 0], ['outings', 0]]); assert.deepEqual((await s.alive()).map((r) => r.version), before.map((r) => r.version)); await assert.rejects(s.list(), /still in the older/);
    const a = await s.until('here', 'on'); assert.deepEqual(a.parts.find((p) => p.id === 'activities'), { id: 'activities', name: 'Activities', there: 5, here: 5 });
    const l = (await s.list()).activities; assert.equal(l.length, 6); assert.deepEqual(l.map((x) => x.title), ['Commute home', 'Ride 1', 'Ride 2', 'Ride 3', 'Ride 4', 'Ride 5']);
    // the ride keeps the item it had, or the one that a note was tied to
    const one = l.find((x) => x.title === 'Ride 1')!, linked = (await s.item(note.id))!; assert.deepEqual(JSON.parse(linked.links), [one.id]); assert.equal(linked.version, 1); assert.equal(l.find((x) => x.title === 'Ride 3')!.id, kept.get('i-103')); assert.equal(l.find((x) => x.title === 'Ride 2')!.id, kept.get('s102'));
    const all = await s.alive(); assert.ok(all.every((r) => r.source === 'inflite' && r.ref === null && !r.readonly && r.mark === null)); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
    assert.deepEqual((await s.rows<{ e: string }>("SELECT say AS e FROM journal ORDER BY at DESC, rowid DESC LIMIT 1")).map((x) => x.e), ['Fitness lives here now: 5 activities']);
  });
  test('twins are one, not in the Bin, and nothing old can put the other back', async () => {
    const s = await whole(), was = { strava: await s.by('strava', '9001'), garmin: await s.by('garmin', '8002'), same: await s.by('garmin', '101') }, first = await s.by('gen1-fitness', 'g101');
    await s.until('here', 'on'); const l = (await s.list()).activities, one = l.find((x) => x.title === 'Ride 1')!; assert.equal(one.id, first.id);
    for (const r of Object.values(was)) { const now = (await s.item(r.id))!; assert.ok(now.deleted !== null && now.gone !== null, 'gone, and not in the Bin'); assert.equal(now.title, ''); assert.equal((await s.core.call(s.me, 'items.change', { params: { id: r.id }, body: { version: now.version, title: 'Mine' } })).ok, false); }
     for (const r of Object.values(was)) { const [e] = await s.rows<{ id: string }>('SELECT id FROM journal WHERE item = ?1 ORDER BY at DESC LIMIT 1', r.id); assert.ok(e); const u = await s.core.call(s.me, 'journal.undo', { params: { id: e.id } }); assert.equal(u.ok, false); }
    // every place that has it is on the one that stayed, and each keeps where it had got to, so a name that hasn't changed there isn't news
    const src = await s.rows<Src>('SELECT * FROM fit_sources WHERE item = ?1 ORDER BY source, ref', one.id); assert.deepEqual(src.map((x) => `${x.source} ${x.ref}`), ['garmin 101', 'strava 9001']); assert.equal(src.find((x) => x.source === 'strava')!.mark, was.strava.mark);
    const v = (await s.item(one.id))!.version; await s.apply('strava', [s.says('9001', s.acts[0]!.start + 40e3, { title: 'Morning Ride' })]); await s.apply('gen1-fitness', s.acts.map(s.says1)); assert.equal((await s.list()).activities.length, 6); assert.equal((await s.item(one.id))!.version, v);
  });
  test('each planned day keeps its item, once, and what they’d moved, timed or agreed stays put', async () => {
    const s = await whole(), before = (await s.items("source = 'gen1-fitness' AND (ref LIKE 'plan:%' OR ref LIKE 'offer:%')")).map((r) => [r.id, r.title, r.starts, r.all_day, r.data]); assert.equal(before.length, 7); await s.until('here', 'on');
    for (const b of before) { const r = (await s.item(b[0] as string))!; assert.deepEqual([r.id, r.title, r.starts, r.all_day, r.data], b); assert.deepEqual([r.source, r.ref, r.readonly, r.deleted], ['inflite', null, 0, null]); }
    const plan = await s.rows<{ id: string; day: string; by: string; held: number; placed: number | null; state: string; workout: string }>('SELECT * FROM fit_sessions WHERE day >= ?1 ORDER BY day', day(-1)), names = plan.map((p) => [p.day, (JSON.parse(p.workout) as { name: string }).name, p.by, p.held, p.state]);
    assert.deepEqual(names, [[day(-1), 'Easy hour', 'older', 0, 'done'], [day(0), 'Threshold 2 × 10', 'older', 0, 'planned'], [day(1), 'Rest day', 'older', 1, 'planned'], [day(2), 'Up the steps', 'older', 1, 'planned'], [day(3), 'Endurance ride', 'older', 1, 'planned'], [day(4), 'Long loop with Tom', 'older', 1, 'planned'], [day(6), 'Usual ride', 'rule', 1, 'planned']]);
    for (const p of plan) { const r = await s.item(p.id); if (r) assert.equal(p.placed, r.version); else assert.equal(p.day, day(1)); }
    // (an event is a race here, and its day is the race's and nobody else's)
    const [race] = await s.rows<{ item: string; name: string; kind: string }>('SELECT * FROM fit_races WHERE day = ?1', day(5)); assert.deepEqual([race!.name, race!.kind], ['Downland Hundred', 'sportive']); assert.equal((await s.item(race!.item))!.title, 'Downland Hundred');
  });
  test('a day the diary had, that they’d since made a day off, is taken out quietly', async () => {
    const s = await whole(); await s.apply('gen1-fitness', [s.plan(day(1), 'Something once')]); const was = await s.by('gen1-fitness', `plan:${day(1)}`); await s.until('here', 'on'); const r = (await s.item(was.id))!; assert.ok(r.deleted && r.gone); assert.equal((await s.rows('SELECT 1 AS x FROM fit_sessions WHERE day = ?1', day(1))).length, 1);
    await s.until('back', 'back'); const now = (await s.item(was.id))!; assert.deepEqual([now.title, now.source, now.ref, now.deleted, now.all_day], [was.title, was.source, was.ref, null, day(1)]);
  });
  test('nights go out of the diary and into the nights, and one that Garmin or Apple Health has already said isn’t said twice', async () => {
    const s = await whole(); await s.until('here', 'on'); assert.equal((await s.items("source = 'apple-health'")).length, 0); const old = await s.rows<Record<string, unknown>>("SELECT rest, minutes, source FROM fit_nights WHERE day = ?1", day(-70)); assert.deepEqual(old.map((x) => ({ ...x })), [{ rest: 50, minutes: 360, source: 'apple-health' }]);
    assert.deepEqual((await s.rows<{ source: string }>('SELECT source FROM fit_nights WHERE day = ?1 ORDER BY source', day(-1))).map((x) => x.source), ['apple-health', 'garmin']); assert.equal((await s.list()).activities.some((x) => /Slept/.test(x.title)), false);
  });
  test('an outing in the diary already gains its route and isn’t doubled, one that wasn’t is made once, and one with no line is made without', async () => {
    const s = await whole(), had = (await s.core.ok(s.me, 'items.make', { body: { type: 'event', title: 'Beacon and back', starts: iso(at(6, 9)), ends: iso(at(6, 12)), data: {} } as never })).item; s.state.put('outings', (s.state.get<{ id: string; coords?: unknown }[]>('outings') ?? []).map((e) => e.id === 'ev1' ? { ...e, coords: s.state.get<{ coords?: unknown }[]>('outings')!.find((x) => x.coords)!.coords } : { ...e, coords: undefined }));
    const a = await s.until('here', 'on'), events = await s.alive('event'); assert.deepEqual(events.map((e) => [e.title, (JSON.parse(e.links) as string[]).length]), [['Beacon and back', 1], ['Sunday’s long one', 0]]); assert.equal(events[0]!.id, had.id); assert.match((JSON.parse(events[1]!.data) as { notes: string }).notes, /^A stop half way\.\n\nWith Southdown Riders\. Arranged in the older InFlite\.$/);
    assert.ok(a.left.includes('Tuesday’s ride with Southdown Riders is in your diary. Changes to it in the older InFlite won’t reach here.'), a.left.join('\n')); assert.ok(a.left.includes('2 clubs stay in the older InFlite: Southdown Riders, Lunch Loops.')); assert.ok(a.left.includes('5 saved posts stay in the older InFlite.')); const [way] = await s.alive('document'); assert.equal((JSON.parse(way!.data) as { distance: number; climb: number }).climb, 480);
    await s.wait(HOUR); await s.carry('here'); assert.equal((await s.alive('event')).length, 2);
  });
  test('a change that hasn’t reached the older one holds it up, in words, and it goes on by itself after', async () => {
    const s = await whole(); await s.until('copy', 'checked'); await s.run("INSERT INTO outbox (id, account, connector, item, did, before, version, due, at) VALUES ('out_1', ?1, 'gen1-fitness', ?2, 'changed', '{}', 1, 1, 1)", s.me.account, (await s.by('gen1-fitness', `plan:${day(2)}`)).id);
    const a = await s.carry('here'); assert.deepEqual([a.state, a.left[0], a.next], ['checked', '1 change made here hasn’t reached the older InFlite yet.', 60]); await assert.rejects(s.list()); await s.run('DELETE FROM outbox'); s.wait(MIN); await s.until('here', 'on'); assert.equal((await s.list()).activities.length, 6);
  });
  test('the usual ride: theirs goes quiet first, and ours goes on at the level it had, unless they’ve chosen here', async () => {
    const s = await whole(); assert.equal(s.state.get('rule/maya'), 'suggest'); await s.until('here', 'on'); const mode = () => s.one<string>("SELECT mode FROM rules WHERE id = 'usual-ride'"); assert.equal(s.state.get('rule/maya'), 'quiet'); assert.equal(await mode(), 'suggest');
    await s.until('back', 'back'); assert.equal(s.state.get('rule/maya'), 'suggest'); assert.equal(await mode(), 'quiet'); await s.until('here', 'on'); assert.equal(await mode(), 'suggest'); assert.equal(s.state.get('rule/maya'), 'quiet');
    await s.run("UPDATE rules SET mode = 'do'"); await s.until('back', 'back'); assert.equal(await mode(), 'quiet'); await s.until('here', 'on'); assert.equal(await mode(), 'do', 'what they chose here is remembered');
  });
});
describe('stopped', () => {
  for (const lost of [false, true]) test(`at every write in turn, ${lost ? 'with the answer lost' : 'before it’s written'}: the same in the end, and nothing loose`, async () => {
    const go = async (n: number) => { const s = await whole(), t = trip(s, n, lost); let threw = 0; for (let i = 0; i < 60; i++) { try { const a = await s.carry('here'); if (a.state === 'on' && !await s.one("SELECT json_extract(kept, '$.todo') IS NOT NULL FROM crossings")) break; s.wait(Math.max(1, a.next ?? 1) * 1000); } catch (e) { threw++; assert.match(String(e), /quiet|busy|D1|fault|wrong/, `write ${n}`); s.wait(3 * MIN); } } return { s, did: t.did(), shown: await shown(s), threw }; };
    const well = await go(1e9); assert.equal(well.did, false); assert.ok(well.shown.length > 30); let n = 0; for (; ; n++) { const r = await go(n); if (!r.did) break; assert.deepEqual(r.shown, well.shown, `stopped at write ${n}`); assert.deepEqual(await r.s.loose(), { unnamed: [], missing: [], rows: 0 }, `at write ${n}`); assert.equal((await r.s.list()).activities.length, 6); }
    assert.ok(n > 20, `${n} writes`);
  });
  test('a connection or the older one speaks up part of the way through: each ride is once all the same', async () => {
    let broke = 0; for (let n = 14; n < 40; n += 2) {
      const s = await whole(), t = trip(s, n, false); let on = false, spoke = false; const speak = async () => { spoke = true; await s.apply('strava', [s.says('9003', at(-4, 18), { title: 'While it moved' }), s.says('9001', s.acts[0]!.start + 40e3, { title: 'Morning Ride, renamed', updated: 'b' })]); await s.apply('gen1-fitness', [...s.acts.map((a) => s.says1({ ...a, name: `${a.name}!` })), s.plan(day(2), 'Up the steps, again')]); await s.apply('apple-health', [s.night(day(-2), 'Slept 8 h', 'Resting heart rate 47')]); };
      for (let i = 0; i < 40 && !on; i++) { try { const a = await s.carry('here'); on = a.state === 'on'; s.wait(Math.max(1, a.next ?? 1) * 1000); } catch { s.wait(4 * MIN); } if (t.did() && !spoke && !on) await speak(); } if (!spoke) continue; broke++; assert.ok(on, `at ${n}`);
      const l = (await s.list()).activities.map((x) => x.title); assert.equal(l.length, 7, `at ${n}: ${l.join(', ')}`); assert.ok((await s.alive()).every((r) => r.source === 'inflite'), `at ${n}`); assert.equal((await s.rows('SELECT 1 AS x FROM fit_sessions WHERE day = ?1', day(2))).length, 1); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }); }
    assert.ok(broke >= 5, `${broke}`);
  });
  test('asked twice at once, one of them does it', async () => { const s = await whole(); await s.until('copy', 'checked'); const [a, b] = await Promise.all([s.carry('here'), s.carry('here')]); assert.ok([a.state, b.state].includes('on')); assert.equal((await s.list()).activities.length, 6); });
});

describe('after the switch, while both run', () => {
  const on = async () => { const s = await whole(); await s.until('here', 'on'); s.wait(HOUR); return s; }, titles = async (s: Stage) => (await s.list()).activities.map((x) => x.title);
  test('a ride added there comes, once, with its recording, and one that a connection has brought already isn’t doubled', async () => {
    const s = await on(); await s.ride('i-late', at(-1, 7), { name: 'From the old phone' }); await s.apply('garmin', [s.says('777', at(0, 6), { title: 'Early' })]); await s.ride('g777', at(0, 6), { name: 'Early' });
    const a = await s.carry('here'); assert.equal(a.state, 'on'); assert.deepEqual(a.parts[0], { id: 'activities', name: 'Activities', there: 7, here: 7 }); assert.deepEqual((await titles(s)).slice(0, 3), ['Early', 'Commute home', 'From the old phone']); assert.equal((await titles(s)).length, 8); s.wait(HOUR); const v = await s.alive(); await s.carry('here'); assert.deepEqual(await s.alive(), v);
    const f = (await s.rows<Fit>("SELECT a.* FROM fit_activities a JOIN items i ON i.id = a.item WHERE i.title = 'From the old phone'"))[0]!; assert.ok(f.file && f.streams); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
  });
  test('a name given there is taken, unless they’ve given it one here', async () => {
    const s = await on(), l = (await s.list()).activities, id = (t: string) => l.find((x) => x.title === t)!.id, mine = id('Ride 3'), theirs = id('Ride 4'); await s.core.ok(s.me, 'items.change', { params: { id: mine }, body: { version: (await s.item(mine))!.version, title: 'My own name' } }); s.alter('i-103', { name: 'Not this' }); s.alter('g104', { name: 'Ditchling, both ways' });
    await s.carry('here'); assert.equal((await s.item(mine))!.title, 'My own name'); assert.equal((await s.item(theirs))!.title, 'Ditchling, both ways'); s.alter('g104', { name: 'And again' }); s.wait(HOUR); await s.carry('here'); assert.equal((await s.item(theirs))!.title, 'And again');
  });
  test('one removed there stays, and one removed here stays removed', async () => {
    const s = await on(), l = (await s.list()).activities, gone = l.find((x) => x.title === 'Ride 5')!; s.remove('i-103'); await s.core.ok(s.me, 'items.remove', { params: { id: gone.id }, query: { version: (await s.item(gone.id))!.version } }); for (let i = 0; i < 3; i++) { await s.carry('here'); s.wait(HOUR); } assert.deepEqual(await titles(s), ['Commute home', 'Ride 1', 'Ride 2', 'Ride 3', 'Ride 4']);
    s.alter('g105', { name: 'Changed there' }); await s.carry('here'); assert.deepEqual(await titles(s), ['Commute home', 'Ride 1', 'Ride 2', 'Ride 3', 'Ride 4']);
  });
  test('a plan changed there is only said, and saying how they feel isn’t that', async () => {
    const s = await on(), me = s.state.get<{ ver: number; data: { rhythm: object; feel: object } }>('me/maya')!; s.state.put('me/maya', { ver: 8, data: { ...me.data, feel: { ...me.data.feel, 1: { sleep: 2 } } } }); const was = await shown(s); assert.ok((await s.carry('here')).left.every((x) => !/plan/.test(x)));
    s.wait(HOUR); s.state.put('me/maya', { ver: 9, data: { ...me.data, rhythm: { ...me.data.rhythm, mode: 'hold' } } }); assert.equal((await s.carry('here')).left[0], 'You changed your plan in the older InFlite today. It isn’t used any more.'); s.wait(3 * 24 * HOUR); assert.equal((await s.carry('here')).left[0], 'You changed your plan in the older InFlite on Wednesday. It isn’t used any more.'); assert.deepEqual(await shown(s), was);
  });
  test('an outing said yes to there comes, and one called off is said and stays', async () => {
    const s = await on(), all = s.state.get<{ id: string; on: Record<string, string> }[]>('outings')!; s.state.put('outings', all.filter((e) => e.id !== 'ev2').map((e) => e.id === 'ev3' ? { ...e, on: { ...e.on, maya: 'yes' } } : e)); const a = await s.carry('here'); assert.deepEqual((await s.alive('event')).map((e) => e.title), ['Beacon and back', 'Sunday’s long one', 'Not for her']);
    assert.ok(a.left.some((x) => /^The ride on 24 December with Southdown Riders isn’t on your list in the older InFlite any more\. It’s still in your diary here\.$/.test(x)), a.left.join('\n')); const note = (await s.alive('event'))[2]!; await s.core.ok(s.me, 'items.remove', { params: { id: note.id }, query: { version: note.version } }); s.wait(HOUR); await s.carry('here'); assert.equal((await s.alive('event')).length, 2);
  });
  test('it’s left alone for a few minutes, unless the older one has just said something', async () => { const s = await on(); await s.carry('here'); await s.ride('i-soon', at(-1, 7)); await s.carry('here'); assert.equal((await titles(s)).length, 6); await s.run('UPDATE crossings SET looked = 0'); await s.carry('here'); assert.equal((await titles(s)).length, 7); });
  test('when it doesn’t answer, nothing here changes', async () => { const s = await on(), was = await shown(s); await s.wrong('503', { after: 0, times: 1 }); await assert.rejects(s.carry('here'), /source_down/); assert.deepEqual(await shown(s), was); assert.equal((await s.carry('here')).state, 'on'); });
});

describe('someone with nothing there', () => {
  test('Fitness is here the first time they open it, with what their services had given them joined up', async () => {
    const s = await stage('ada'), me = { ...s.me, gen1: undefined } as typeof s.me, c = ctx(s.env, me, Date.now()); await s.apply('strava', [s.says('1', at(-1, 8), { title: 'Morning Ride' })]); await s.apply('garmin', [s.says('2', at(-1, 8) + 20e3, { title: 'Lewes Road Cycling' }), s.says('3', at(-3, 8))]); await s.apply('apple-health', [s.night(day(-1), 'Slept 7 h', 'Resting heart rate 48')]);
    assert.equal((await s.core.ok(me, 'fitness.get', {})).home, 'here'); assert.equal(await newHere(c), true); const l = (await s.core.ok(me, 'fitness.activities', { query: { limit: 10 } })).activities; assert.equal(l.length, 2); assert.equal(await s.one('SELECT count(*) FROM fit_nights'), 1); assert.equal(await s.one('SELECT count(*) FROM fit_people'), 0); assert.ok((await s.alive()).every((r) => r.source === 'inflite'));
  });
  test('someone who had one there, and isn’t signed in to it just now, is asked nothing and told nothing new', async () => { const s = await whole(); assert.equal(await newHere(ctx(s.env, { ...s.me, gen1: undefined } as typeof s.me, Date.now())), false); assert.equal(await newHere(ctx(s.env, s.me, Date.now())), false); assert.equal(await s.one('SELECT count(*) FROM homes'), 0); });
  test('signed in to one later, what’s there comes in beside what’s here', async () => {
    const s = await stage(), c = ctx(s.env, { ...s.me, gen1: undefined } as typeof s.me, Date.now()); await s.apply('garmin', [s.says('101', at(-2, 8), { title: 'Garmin’s' })]); assert.equal(await newHere(c), true); await five(s); await s.until('here', 'on'); const l = (await s.list()).activities; assert.equal(l.length, 5); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
  });
  test('an account there that went while it was being copied: what had come is theirs', async () => {
    const s = await whole(); await s.until('copy', 'checked'); const me = { ...s.me, gen1: undefined, gen1gone: true } as typeof s.me; await s.run("UPDATE carried SET state = 'found' WHERE ref = 'g105'"); let ok = false; for (let i = 0; i < 9 && !ok; i++) ok = await newHere(ctx(s.env, me, Date.now())); assert.equal(ok, true);
    assert.deepEqual((await s.core.ok(me, 'fitness.activities', { query: { limit: 10 } })).activities.map((x) => x.title), ['Commute home', 'Ride 1', 'Ride 2', 'Ride 3', 'Ride 4', 'Ride 5']); assert.ok((await s.alive()).every((r) => r.source === 'inflite'));
  });
});
