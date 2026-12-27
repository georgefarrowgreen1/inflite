// Bringing someone's Fitness here: every ride with its recording, counted on both sides, and nothing shown until it's switched.
import assert from 'node:assert/strict'; import { beforeEach, describe, test } from 'node:test';
import type { Act } from '../../../tools/older/fitness.d.mts'; import { newHere } from '../src/carry/fit-new.ts'; import { replan } from '../src/fitness/plan.ts'; import type { Fit, Src } from '../src/fitness/work.ts'; import { ctx, shared, tom } from './scene.ts';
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
  test('a workout they’d put on a day, that goes by how far, is as long in the diary as it takes', async () => {
    const s = await stage(); await five(s); s.state.put('me/maya', { ver: 1, data: { swaps: { [Date.parse(`${day(30)}T00:00:00Z`)]: 'run-800s' } } }); await s.until('here', 'on');
    const [r] = await s.rows<{ minutes: number; id: string }>("SELECT i.id, json_extract(i.data, '$.minutes') AS minutes FROM fit_sessions f JOIN items i ON i.id = f.id WHERE i.title = '6 × 800 m'"), x = (await s.core.ok(s.me, 'session.get', { params: { id: r!.id } }) as { session: { is: { minutes: number } } }).session; assert.ok(x.is.minutes > 40, String(x.is.minutes)); assert.equal(r!.minutes, x.is.minutes);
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

describe('what it comes to', () => {
  const five5 = async () => { const s = await stage(); for (let i = 0; i < 12; i++) await s.ride(`g${200 + i}`, at(-1 - i * 2, 8), { name: `Ride ${i}`, watts: 150 + i * 5 }); return s; };
  test('form is said when it isn’t the same here, though every ride is by itself, and not when it is', async () => {
    const s = await five5(), form = /^Your form today comes out at (−?\d+) here and (−?\d+) in the older InFlite\.$/; assert.deepEqual((await s.until('copy', 'checked')).left, []);
    // (the same ride twice there, and once here: Strava's of a watch's, that were joined here before)
    const twice = await five5(); await twice.until('copy', 'checked'); const [f] = await twice.rows<{ item: string }>("SELECT item FROM carried WHERE ref = 'g200'"); await twice.ride('s900', at(-1, 8) + 5e3, { watts: 150 }); await twice.until('copy', 'checked'); await twice.run("UPDATE carried SET item = ?1 WHERE ref = 's900'", f!.item); await twice.run("UPDATE fit_sources SET item = ?1 WHERE ref = '900'", f!.item);
    twice.wait(HOUR); const a = await twice.until('copy', 'checked'), said = a.left.filter((x) => form.test(x)); assert.equal(said.length, 1, a.left.join('\n')); assert.equal(a.stuck, 0); assert.notEqual(form.exec(said[0]!)![1], form.exec(said[0]!)![2]);
  });
  test('the days of the next seven that would be planned otherwise are named, and only those', async () => {
    const plan = { ver: 7, data: { rhythm: { days: [60, 45, 60, 0, 60, 120, 90], run: false, swim: false, lean: 'punch', mode: 'build', objective: 'threshold', level: 'regular', start: at(-60, 0), at: at(-60, 9) }, profile: { ftp: 220 } } };
    // (as it's planned once it's here, which is what the older one is then made to have said)
    pretend({ replan }); const first = await five5(); first.state.put('me/maya', plan); await first.until('here', 'on'); const days = (await first.rows<{ day: string; workout: string; title: string; data: string }>("SELECT f.day, i.title, i.data FROM fit_sessions f JOIN items i ON i.id = f.id WHERE i.deleted IS NULL AND f.day < ?1 ORDER BY f.day", day(7))); assert.ok(days.length >= 4, `${days.length}`);
    const said = async (o: { change?: string; without?: string; move?: string } = {}) => { const s = await five5(); s.state.put('me/maya', plan); await s.apply('gen1-fitness', days.filter((d) => d.day !== o.without).map((d) => { const { minutes, sport } = JSON.parse(d.data) as { minutes: number; sport: string }; return s.plan(d.day, d.day === o.change ? 'Something else' : d.title, { data: { minutes, sport } }); })); return (await s.until('copy', 'checked')).left; };
    assert.deepEqual(await said(), []); const far = days.at(-1)!.day, name = new Date(`${far}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long' }); assert.deepEqual(await said({ change: far }), [`Your plan comes out differently here for ${name}. Once it’s here, the plan is made again.`]); assert.deepEqual(await said({ without: far }), [`Your plan comes out differently here for ${name}. Once it’s here, the plan is made again.`]);
  });
});

// One press for everything uses it here only if nothing's different, so what's said to differ is all that anybody's asked about.
describe('what they’d want to see before it’s used here', () => {
  type A = Awaited<ReturnType<Stage['carry']>>; const within = (a: A) => { assert.ok(a.differs, 'it’s always said'); assert.ok(a.differs.every((x) => a.left.includes(x)), 'and is some of what’s said in all'); return a.differs; };
  /** the same ride twice there and once here, so that form isn't the same */
  const apart = async (s: Stage) => { await s.ride('s900', at(-2, 8) + 5e3, { watts: 170 }); await s.until('copy', 'checked'); const item = await s.one<string>("SELECT item FROM carried WHERE ref = 'g101'"); await s.run("UPDATE carried SET item = ?1 WHERE ref = 's900'", item); await s.run("UPDATE fit_sources SET item = ?1 WHERE ref = '900'", item); s.wait(HOUR); };
  test('nothing’s different: it’s used at once', async () => { const s = await stage(); await five(s); assert.deepEqual(within(await s.until('copy', 'checked')), []); await s.until('here', 'on', { agreed: true }); assert.equal((await s.list()).activities.length, 5); });
  test('what isn’t the same is said, and with no word from them since, nothing’s switched, however often it’s asked', async () => {
    const s = await stage(); await five(s); await apart(s); const a = await s.until('copy', 'checked'); assert.deepEqual(within(a).map((x) => /^Your form today comes out at/.test(x)), [true]); assert.equal(a.stuck, 0);
    for (let i = 0; i < 4; i++) { const b = await s.carry('here', { agreed: true }); assert.equal(b.state, 'checked'); assert.equal(within(b).length, 1); s.wait(HOUR); } await assert.rejects(s.list()); assert.equal(await s.one("SELECT json_extract(kept, '$.step') FROM crossings"), null); assert.equal(await s.one("SELECT count(*) FROM homes"), 0); await s.until('here', 'on'); assert.equal((await s.list()).activities.length, 5, 'and it is once they’ve said so');
  });
  test('one that’s come to differ since it was last counted is found by the asking itself', async () => {
    const s = await stage(); await five(s); assert.deepEqual(within(await s.until('copy', 'checked')), []); await apart(s); const a = await s.until('here', 'checked', { agreed: true }); assert.equal(within(a).length, 1); await assert.rejects(s.list());
  });
  test('a file that differs, a route with a gap in it, and a week planned otherwise are all said', async () => {
    const s = await stage(); await five(s); await s.wrong('second', { times: null }); assert.deepEqual(within(await s.until('copy', 'checked', { turns: 300 })), ['5 files came across differently each time.']); const w = await whole(), a = await w.until('copy', 'checked'); assert.ok(within(a).some((x) => /^Your plan comes out differently here for/.test(x)), a.left.join('\n')); assert.ok(a.left.length > a.differs!.length);
  });
  test('a plan whose days there haven’t been read here can’t be compared, and that’s said: nothing’s switched till they’ve looked, or it can be', async () => {
    const UNSEEN = 'Your plan couldn’t be compared with the older InFlite’s. Once it’s here, the plan is made again.', w = await whole(), planned = "owner = 'acc_maya' AND source = 'gen1-fitness' AND ref LIKE 'plan:%'"; assert.ok(await w.one(`SELECT count(*) FROM items WHERE ${planned}`)); assert.ok(!within(await w.until('copy', 'checked')).includes(UNSEEN));
    await w.run(`UPDATE items SET deleted = 1 WHERE ${planned}`); w.wait(HOUR); assert.ok(within(await w.until('copy', 'checked')).includes(UNSEEN)); assert.equal((await w.carry('here', { agreed: true })).state, 'checked'); assert.equal(await w.one('SELECT count(*) FROM homes'), 0);
    // (a programme that's over has nothing to come on either side, so there's nothing to say)
    const s = await stage(); await five(s); s.settle(); const me = s.state.get('me/maya') as { ver: number; data: object }; s.state.put('me/maya', { ...me, data: { ...me.data, rhythm: null, swaps: {}, plan: { id: 'sportive', start: at(-400, 0), at: at(-400, 9) } } }); assert.deepEqual((await s.until('copy', 'checked')).left.filter((x) => /plan/i.test(x)), []);
  });
  test('what stays there as it was always going to, what they took out themselves, and what they’ve left behind aren’t', async () => {
    const s = await stage(); await five(s); s.settle(); s.outings(); const a = await s.until('copy', 'checked'); assert.ok(a.left.some((x) => /clubs stay in the older InFlite/.test(x))); assert.ok(a.left.some((x) => /saved posts stay/.test(x))); assert.ok(!within(a).some((x) => /stay in the older InFlite/.test(x)), a.differs!.join('\n'));
    const t = await stage(); await five(t); await t.until('here', 'on'); const [one] = (await t.list()).activities; await t.core.ok(t.me, 'items.remove', { params: { id: one!.id }, query: { version: (await t.item(one!.id))!.version } }); await t.until('back', 'back'); t.wait(HOUR); const b = await t.until('copy', 'checked'); assert.ok(!within(b).some((x) => /removed/.test(x)));
    const u = await stage(); await five(u); await u.wrong('second', { times: null, after: 0 }); await u.until('copy', 'checked', { turns: 300 }); const c = await u.until('copy', 'checked', { without: true, turns: 300 }); assert.ok(c.left.some((x) => /stayed behind/.test(x)), c.left.join('\n')); assert.ok(!within(c).some((x) => /stayed behind/.test(x)));
  });
  test('a switch that’s begun is finished, whatever’s come to differ since: half of it here would be worse', async () => {
    const s = await stage(); await five(s); await s.until('copy', 'checked'); const prepare = s.db.prepare.bind(s.db); let quiet = false; s.db.prepare = (sql: string) => { if (/^SELECT 1 FROM items WHERE owner.* LIMIT 1$/.test(sql)) { quiet = true; throw new Error('D1 went quiet'); } return prepare(sql); };
    for (let i = 0; i < 40 && !quiet; i++) await s.carry('here', { agreed: true }).then((a) => { if (a.state === 'checked') assert.deepEqual(a.differs, []); s.wait(Math.max(1, a.next ?? 1) * 1000); }, () => {}); assert.equal(quiet, true); s.db.prepare = prepare; s.wait(4 * MIN); s.alter('g101', { name: 'Named since' }); assert.deepEqual((await s.carry('copy')).differs, []); await s.until('here', 'on', { agreed: true }); assert.equal((await s.list()).activities.length, 5);
  });
  test('two asked at once: the one that finds the other at it doesn’t say it’s been checked', async () => {
    const s = await stage(); await five(s); await s.until('copy', 'checked'); s.wait(HOUR); const both = await Promise.all([s.carry('copy'), s.carry('here', { agreed: true })]); for (const a of both) if (a.state === 'checked') within(a); assert.ok(both.some((a) => a.state === 'copying'), both.map((a) => a.state).join()); await s.until('here', 'on', { agreed: true }); assert.equal((await s.list()).activities.length, 5);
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
  test('what they chose for a day is what they do on it, whatever had been asked of them there before', async () => {
    const s = await whole(), me = s.state.get('me/maya') as { data: { swaps?: object } }, asked = (s.state.get('rhythm/maya') as { day: string; feedback: object | null }[]).find((x) => x.day === day(0))!; assert.equal(asked.feedback, null);
    s.state.put('me/maya', { ...me, data: { ...me.data, swaps: { ...me.data.swaps, [Date.parse(`${day(0)}T00:00:00Z`)]: 'rh:endurance:45' } } }); await s.apply('gen1-fitness', [s.plan(day(0), 'Endurance 45 min', { data: { minutes: 45 } })]); await s.until('here', 'on');
    const [r] = await s.rows<{ workout: string; given: string; held: number }>('SELECT workout, given, held FROM fit_sessions WHERE day = ?1', day(0)), w = JSON.parse(r!.workout) as { id: string; name: string }; assert.deepEqual([w.id, w.name, r!.held], ['rh:endurance:45', 'Endurance 45 min', 1]); assert.equal(r!.given, r!.workout);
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
  test('an outing in the diary of a space they may only look at stays as it is there', async () => {
    const s = await whole(), had = (await s.core.ok(s.me, 'items.make', { body: { type: 'event', title: 'Beacon and back', starts: iso(at(6, 9)), ends: iso(at(6, 12)), data: {} } as never })).item, db = s.env.DB; s.state.put('outings', (s.state.get<{ id: string }[]>('outings') ?? []).map((e) => e.id === 'ev1' ? { ...e, coords: s.state.get<{ coords?: unknown }[]>('outings')!.find((x) => x.coords)!.coords } : e));
    await shared(s.env, 'spc_club', 'Club', [[tom, 'owner'], [s.me, 'view']]); await db.prepare("UPDATE items SET space = 'spc_club' WHERE id = ?1").bind(had.id).run(); await s.until('here', 'on');
    const now = (await s.item(had.id))!; assert.deepEqual([now.version, now.links], [had.version, '[]']); assert.equal((await s.alive('event')).filter((e) => e.title === 'Beacon and back').length, 1); assert.ok((await s.alive('document')).length, 'its way round is here all the same');
  });
  test('an outing said yes to there comes, and one called off is said and stays', async () => {
    const s = await on(), all = s.state.get<{ id: string; on: Record<string, string> }[]>('outings')!; s.state.put('outings', all.filter((e) => e.id !== 'ev2').map((e) => e.id === 'ev3' ? { ...e, on: { ...e.on, maya: 'yes' } } : e)); const a = await s.carry('here'); assert.deepEqual((await s.alive('event')).map((e) => e.title), ['Beacon and back', 'Sunday’s long one', 'Not for her']);
    assert.ok(a.left.some((x) => /^The ride on 24 December with Southdown Riders isn’t on your list in the older InFlite any more\. It’s still in your diary here\.$/.test(x)), a.left.join('\n')); const note = (await s.alive('event'))[2]!; await s.core.ok(s.me, 'items.remove', { params: { id: note.id }, query: { version: note.version } }); s.wait(HOUR); await s.carry('here'); assert.equal((await s.alive('event')).length, 2);
  });
  test('it’s left alone for a few minutes, unless the older one has just said something', async () => { const s = await on(); await s.carry('here'); await s.ride('i-soon', at(-1, 7)); await s.carry('here'); assert.equal((await titles(s)).length, 6); await s.run('UPDATE crossings SET looked = 0'); await s.carry('here'); assert.equal((await titles(s)).length, 7); });
  test('when it doesn’t answer, nothing here changes', async () => { const s = await on(), was = await shown(s); await s.wrong('503', { after: 0, times: 1 }); await assert.rejects(s.carry('here'), /source_down/); assert.deepEqual(await shown(s), was); assert.equal((await s.carry('here')).state, 'on'); });
});

describe('what an assistant is told of it', () => {
  test('while it’s in the older InFlite, that it’s empty for that reason and where to look, and the week there has it; once it’s here, only what’s so', async () => {
    const s = await stage(); await five(s); const app = { ...s.me, via: 'token', scopes: ['rides:read'] } as typeof s.me, get = (query = {}) => s.core.ok(app, 'fitness.get', { query }); await s.apply('gen1-fitness', [s.plan(day(1), 'Threshold')]);
    const was = await get(); assert.deepEqual([was.home, was.count], ['older', 0]); assert.match(was.note!, /older InFlite, and not because they’ve done nothing.*read_training_week/); assert.match((await get({ look: '1' })).note!, /or because they’ve never opened Fitness.*read_training_week/);
    const days = (await Promise.all([day(1), day(-6)].map((d) => s.core.ok(app, 'fitness.week', { query: { from: d } })))).flatMap((w) => w.days); assert.ok(days.some((d) => d.planned.some((i) => i.title === 'Threshold')));
    await s.until('copy', 'checked'); const half = await get(); assert.equal(half.home, 'moving'); assert.match(half.note!, /older InFlite/); await s.until('here', 'on'); const now = await get(); assert.deepEqual([now.home, now.count > 0, now.note], ['here', true, undefined]);
    const ada = await stage('ada'), fresh = { ...ada.me, gen1: undefined } as typeof ada.me, f = await ada.core.ok(fresh, 'fitness.get', {}); assert.deepEqual([f.home, f.count, f.note], ['here', 0, undefined], 'who’s new has done nothing, and that’s all it says');
  });
});

describe('someone with nothing there', () => {
  test('Fitness is here the first time they open it, with what their services had given them joined up', async () => {
    const s = await stage('ada'), me = { ...s.me, gen1: undefined } as typeof s.me, c = ctx(s.env, me, Date.now()); await s.apply('strava', [s.says('1', at(-1, 8), { title: 'Morning Ride' })]); await s.apply('garmin', [s.says('2', at(-1, 8) + 20e3, { title: 'Lewes Road Cycling' }), s.says('3', at(-3, 8))]); await s.apply('apple-health', [s.night(day(-1), 'Slept 7 h', 'Resting heart rate 48')]);
    assert.equal((await s.core.ok(me, 'fitness.get', {})).home, 'here'); assert.equal(await newHere(c), true); const l = (await s.core.ok(me, 'fitness.activities', { query: { limit: 10 } })).activities; assert.equal(l.length, 2); assert.equal(await s.one('SELECT count(*) FROM fit_nights'), 1); assert.equal(await s.one('SELECT count(*) FROM fit_people'), 0); assert.ok((await s.alive()).every((r) => r.source === 'inflite'));
  });
  test('a ride they’d written in by hand before then is among the rest, with its figures', async () => {
    const s = await stage('ada'), me = { ...s.me, gen1: undefined } as typeof s.me, { item } = await s.core.ok(me, 'items.make', { body: { type: 'activity', title: 'By the sea', starts: new Date(at(-9, 8)).toISOString(), ends: new Date(at(-9, 10)).toISOString(), data: { sport: 'ride', planned: false, done: true } } as never });
    assert.equal(await s.one('SELECT count(*) FROM fit_activities'), 0); await s.core.ok(me, 'fitness.get', {}); assert.equal(await s.one('SELECT count(*) FROM fit_activities'), 1); assert.deepEqual((await s.core.ok(me, 'fitness.activities', { query: { limit: 10 } })).activities.map((a) => a.id), [item.id]);
  });
  test('whatever they ask for first opens it, whoever asks for them, and several at once all have their answer', async () => {
    const s = await stage('ada'), me = { ...s.me, gen1: undefined } as typeof s.me; assert.deepEqual((await s.core.ok({ ...me, via: 'token', scopes: ['rides:read'] } as typeof me, 'gear.list', {})).gear, []); assert.equal(await s.one('SELECT count(*) FROM homes'), 1);
    const other = await stage('ada'), all = await Promise.all(['fitness.get', 'fitness.get', 'gear.list', 'fitness.activities'].map((n) => other.core.call(me, n as 'fitness.get', {}))); assert.deepEqual(all.map((r) => r.ok), [true, true, true, true], JSON.stringify(all).slice(0, 300)); assert.equal(await other.one('SELECT count(*) FROM homes'), 1);
    // (a job isn't somebody asking, and someone whose training is still there is told so)
    const third = await stage('ada'); assert.equal((await third.core.call({ ...me, via: 'system' } as typeof me, 'gear.list', {})).ok, false); await assert.rejects(third.core.ok(third.me, 'gear.list', {}), /still in the older/); assert.equal(await third.one('SELECT count(*) FROM homes'), 0);
  });
  test('someone who had one there, and isn’t signed in to it just now, is asked nothing and told nothing new', async () => { const s = await whole(); assert.equal(await newHere(ctx(s.env, { ...s.me, gen1: undefined } as typeof s.me, Date.now())), false); assert.equal(await newHere(ctx(s.env, s.me, Date.now())), false); assert.equal(await s.one('SELECT count(*) FROM homes'), 0); });
  test('signed in to one later, what’s there comes in beside what’s here', async () => {
    const s = await stage(), c = ctx(s.env, { ...s.me, gen1: undefined } as typeof s.me, Date.now()); await s.apply('garmin', [s.says('101', at(-2, 8), { title: 'Garmin’s' })]); assert.equal(await newHere(c), true); await five(s); await s.until('here', 'on'); const l = (await s.list()).activities; assert.equal(l.length, 5); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
  });
  for (const [what, there] of [['with no plan there', {}], ['with another plan there', { rhythm: { days: [30, 0, 30, 0, 30, 0, 30], run: true, mode: 'hold', objective: 'balanced', level: 'none', start: at(-60, 0), at: at(-60, 0) }, swaps: { [Date.parse(`${day(1)}T00:00:00Z`)]: null }, prefs: { nights: 'garmin' } }]] as const) for (const stopped of [false, true]) test(`the plan they’ve chosen here goes on, ${what}${stopped ? ', stopped on the way and begun again' : ''}`, async () => {
    pretend({ replan }); const s = await stage(), new1 = { ...s.me, gen1: undefined } as typeof s.me, days = [0, 45, 0, 45, 0, 150, 30], since = day(0), plan = { is: 'rhythm' as const, since };
    await s.core.ok(new1, 'fitness.get', {}); await s.core.ok(new1, 'fitness.set', { body: { version: 0, settings: { days, level: 'lots', aim: 'endurance', plan } } }); const seen = async () => (await s.rows<{ id: string; day: string; name: string }>("SELECT f.id, f.day, json_extract(f.workout, '$.name') AS name FROM fit_sessions f JOIN items i ON i.id = f.id WHERE i.deleted IS NULL ORDER BY f.day")).map((x) => `${x.day} ${x.id}`), was = await seen(); assert.equal(was.length, 8);
    await five(s); s.state.put('me/maya', { ver: 3, data: there }); if (stopped) {
      // (at the last step, with the plan's written down and nothing shown yet)
      const prepare = s.db.prepare.bind(s.db); let quiet = false; s.db.prepare = (sql: string) => { if (/^SELECT 1 FROM items WHERE owner.* LIMIT 1$/.test(sql)) { quiet = true; throw new Error('D1 went quiet'); } return prepare(sql); }; for (let i = 0; i < 40 && !quiet; i++) await s.carry('here').then((a) => { s.wait(Math.max(1, a.next ?? 1) * 1000); }, () => {}); assert.equal(quiet, true); s.db.prepare = prepare; assert.equal(await s.one("SELECT json_extract(kept, '$.step') FROM crossings"), 'last'); s.wait(4 * MIN); await s.until('back', 'back');
    }
    assert.equal((await s.until('copy', 'checked')).left.some((x) => /^The plan you’ve chosen here goes on/.test(x)), 'rhythm' in there); await s.until('here', 'on');
    const now = JSON.parse(await s.one<string>('SELECT data FROM fit_people')) as Record<string, unknown>; assert.deepEqual([now.days, now.level, now.aim, now.plan, now.run, now.mode], [days, 'lots', 'endurance', plan, false, 'build']); assert.equal(now.nights, 'rhythm' in there ? 'garmin' : 'auto'); assert.deepEqual(await seen(), was); assert.equal(await s.one("SELECT count(*) FROM journal WHERE say LIKE 'Your plan has ended%'"), 0); assert.equal((await s.list()).activities.length, 5);
  });
  test('with no plan chosen here, the one there comes, and the days they’d said here stand', async () => {
    const s = await stage(), new1 = { ...s.me, gen1: undefined } as typeof s.me, days = [0, 45, 0, 45, 0, 150, 30]; await s.core.ok(new1, 'fitness.get', {}); await s.core.ok(new1, 'fitness.set', { body: { version: 0, settings: { days } } }); await five(s);
    s.state.put('me/maya', { ver: 3, data: { rhythm: { days: [30, 0, 30, 0, 30, 0, 30], run: true, mode: 'hold', level: 'lots', start: at(-60, 0), at: at(-60, 0) } } }); await s.until('here', 'on'); const now = JSON.parse(await s.one<string>('SELECT data FROM fit_people')) as { plan: object } & Record<string, unknown>; assert.deepEqual([now.days, now.level, now.run, now.mode, now.plan], [days, 'lots', true, 'hold', { is: 'rhythm', since: day(-60) }]);
  });
  test('an account there that went while it was being copied: what had come is theirs', async () => {
    const s = await whole(); await s.until('copy', 'checked'); const me = { ...s.me, gen1: undefined, gen1gone: true } as typeof s.me; await s.run("UPDATE carried SET state = 'found' WHERE ref = 'g105'"); let ok = false; for (let i = 0; i < 9 && !ok; i++) ok = await newHere(ctx(s.env, me, Date.now())); assert.equal(ok, true);
    assert.deepEqual((await s.core.ok(me, 'fitness.activities', { query: { limit: 10 } })).activities.map((x) => x.title), ['Commute home', 'Ride 1', 'Ride 2', 'Ride 3', 'Ride 4', 'Ride 5']); assert.ok((await s.alive()).every((r) => r.source === 'inflite'));
  });
});
