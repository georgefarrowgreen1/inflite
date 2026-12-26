// Going back to the older Fitness, and here again: each ride is there once, whoever says it and however often.
import assert from 'node:assert/strict'; import { beforeEach, describe, test } from 'node:test';
import { arrive } from '../src/fitness/arrive.ts'; import type { Row } from '../src/store.ts';
import { MIN, at, day, iso, pretend, shown, stage, trip, type Stage } from './carry-fit.ts'; import { five, whole } from './carry-whole.ts'; import { asFit } from './fit-rides.ts'; import { ctx } from './scene.ts';

beforeEach(() => pretend());
/** The diary as the older one, Strava, Garmin and Apple Health had left it, less what no reader sees: a version, and when. */
const kept = (all: Row[]) => all.map((r) => { const { outside: _, load: __, ...d } = JSON.parse(r.data) as Record<string, unknown>; return [r.id, r.type, r.title, r.starts, r.ends, r.all_day, r.source, r.ref, r.mark, r.chip, r.readonly, r.links, JSON.stringify(d)]; }).sort((a, b) => String(a[0]) < String(b[0]) ? -1 : 1), done = (all: Row[]) => all.filter((r) => (JSON.parse(r.data) as { done?: boolean }).done).map((r) => `${r.title} ${iso(r.starts!)}`).sort();

/** After the switch, one from each place: Garmin and the older one both, Strava and the older one both, Garmin alone, and one recorded here that went to Strava, and one that went nowhere. */
async function since(s: Stage) {
  await s.apply('garmin', [s.says('201', at(-1, 6), { title: 'Both, by Garmin' }), s.says('203', at(-1, 14), { title: 'Garmin alone' })]); await s.apply('strava', [s.says('202', at(-1, 9), { title: 'Both, by Strava' })]); await s.ride('g201', at(-1, 6), { name: 'Both, by Garmin' }); await s.ride('s202', at(-1, 9), { name: 'Both, by Strava' });
  const rec = async (ref: string, start: number, title: string) => { const { came } = await arrive(ctx(s.env, s.me, s.now()), [{ source: 'inflite', ref, recording: { bytes: asFit({ start, secs: 1800 } as never), kind: 'fit' }, own: { title, sport: 'ride', by: 'recorder' } }], { quiet: true }); return came[0]!.id!; };
  const sent = await rec('rec-1', at(0, 6), 'Sent on'), only = await rec('rec-2', at(0, 8), 'Only here'); await s.run("INSERT INTO fit_sends (item, dest, account, state, ref, due, at) VALUES (?1, 'strava', ?2, 'sent', '204', 1, 1)", sent, s.me.account); return { sent, only };
}
/** Everything there and at each service, read whole again as it is after a move. */
const readAll = async (s: Stage, name = 'Both, by Strava', sent = 'Sent on') => {
  const acts = s.state.list<Parameters<Stage['says1']>[0]>('act/maya/').map(([, a]) => a); await s.apply('gen1-fitness', acts.map(s.says1));
  await s.apply('strava', [s.says('9001', s.state.get<{ start: number }>('act/maya/g101')!.start + 40e3, { title: 'Morning Ride' }), s.says('9002', at(-1, 18), { title: 'Commute home' }), s.says('202', at(-1, 9), { title: name, updated: name }), s.says('204', at(0, 6), { title: sent, updated: sent })]);
  await s.apply('garmin', [s.says('8002', s.state.get<{ start: number }>('act/maya/s102')!.start - 20e3, { title: 'Road Cycling' }), s.says('101', s.state.get<{ start: number }>('act/maya/g101')!.start), s.says('201', at(-1, 6), { title: 'Both, by Garmin' }), s.says('203', at(-1, 14), { title: 'Garmin alone' })]);
};

describe('going back', () => {
  test('what was in the diary before is there again, whole, with what pointed at it, and nothing else', async () => {
    const s = await whole(), lost = await s.by('strava', '9001'), stays = await s.by('gen1-fitness', 'g101'), note = async (title: string, links: string[]) => (await s.core.ok(s.me, 'items.make', { body: { type: 'document', title, links, data: { kind: 'note', body: '<p>.</p>' } } as never })).item.id; await s.core.ok(s.me, 'items.make', { body: { type: 'document', title: 'n', data: { kind: 'note', body: '' } } as never });
    await note('To Strava’s', [lost.id]); await note('To both', [stays.id, lost.id]); await note('To the older one’s', [stays.id]);
    const was = kept((await s.items('deleted IS NULL')).filter((r) => r.type !== 'event')); await s.until('here', 'on'); assert.equal((await s.list()).activities.length, 6); const a = await s.until('back', 'back'); assert.deepEqual(a.left, []);
    const now = kept((await s.items('deleted IS NULL')).filter((r) => r.type !== 'event' && !r.id.startsWith('itm_or1-'))); assert.deepEqual(now, was); await assert.rejects(s.list(), /still in the older/); assert.equal(await s.one("SELECT count(*) FROM came WHERE settled = 0"), 0);
    // (outings are dates, and stay the person's own)
    assert.deepEqual((await s.alive('event')).map((e) => e.title), ['Beacon and back', 'Sunday’s long one']);
  });
  test('each ride is there once: read twice, renamed at Strava and read again, here again, and back again', async () => {
    const s = await whole(); await s.until('here', 'on'); const { only } = await since(s); assert.equal((await s.list()).activities.length, 11);
    const a = await s.until('back', 'back'); assert.deepEqual(a.left, ['2 activities were recorded or added here and aren’t in the older InFlite. They stay in your diary, and you can download them: Only here and Sent on.']);
    const want = ['Both, by Garmin', 'Both, by Strava', 'Commute home', 'Garmin alone', 'Only here', 'Ride 1', 'Ride 2', 'Ride 3', 'Ride 4', 'Ride 5', 'Sent on'], twins = ['Lunch Ride', 'Morning Ride', 'Road Cycling'], night = (r: { ref: string | null }) => !!r.ref?.startsWith('night:'), names = async () => { const all = await s.alive(); assert.deepEqual(all.filter(night).map((r) => r.title).sort(), ['Slept 6 h', 'Slept 7 h 12 min'], 'and each night, once'); return done(all.filter((r) => !night(r))).map((x) => x.slice(0, -25)); };
    assert.deepEqual(await names(), [...want, ...twins].sort()); for (const n of [0, 1]) { await readAll(s); assert.deepEqual(await names(), [...want, ...twins].sort(), `read ${n + 1}`); } await readAll(s, 'New at Strava', 'New there too'); assert.deepEqual(await names(), [...want, ...twins].sort(), 'renamed at Strava');
    const by = async (t: string) => { const r = (await s.alive()).find((x) => x.title === t)!; return `${r.source} ${r.ref} ${r.readonly}`; }; assert.deepEqual([await by('Both, by Garmin'), await by('Both, by Strava'), await by('Garmin alone'), await by('Only here')], ['gen1-fitness g201 1', 'gen1-fitness s202 1', 'garmin 203 1', 'inflite null 0']);
    // and here again: each once still, with its recording, and nothing fetched that hadn't changed
    let files = 0; const fetch = s.gen1.fetch.bind(s.gen1); s.gen1.fetch = (async (r: Request | string | URL, i?: RequestInit) => { if (/acts\/[gsi][\w-]*(\?|$)/.test(r instanceof Request ? r.url : String(r))) files++; return fetch(r, i); }) as never;
    await s.until('here', 'on'); assert.deepEqual((await s.list()).activities.map((x) => x.title).sort(), want); assert.ok(files <= 4, `${files} files read, for the two that are new there`); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }); assert.ok(await s.item(only));
    await s.until('back', 'back'); await readAll(s, 'New at Strava', 'New there too'); assert.deepEqual(await names(), [...want, ...twins].sort()); await s.until('here', 'on'); assert.deepEqual((await s.list()).activities.map((x) => x.title).sort(), want);
  });
  test('one that went to Strava from here, and was fetched from there by the older one, is the older one’s', async () => {
    const s = await stage(); await five(s); await s.until('here', 'on'); const { sent } = await since(s); await s.ride('s204', at(0, 6), { name: 'Sent on' }); await s.until('back', 'back'); const r = (await s.item(sent))!; assert.deepEqual([r.source, r.ref, r.readonly], ['gen1-fitness', 's204', 1]);
  });
  test('when the older one doesn’t answer, nothing has changed', async () => { const s = await whole(); await s.until('here', 'on'); const was = await shown(s), rules = await s.rows('SELECT * FROM rules'); await s.wrong('503', { after: 0, times: 2 }); for (const _ of [0, 1]) await assert.rejects(s.carry('back'), /source_down/); assert.deepEqual(await shown(s), was); assert.deepEqual(await s.rows('SELECT * FROM rules'), rules); assert.equal((await s.list()).activities.length, 6); await s.until('back', 'back'); });
  test('sessions made here go, races and outings stay, and a day moved here is where they put it', async () => {
    const s = await whole(); await s.until('here', 'on'); const plan = (await s.alive()).find((r) => r.title === 'Up the steps')!, race = (await s.alive()).find((r) => r.title === 'Downland Hundred')!; await s.core.ok(s.me, 'items.change', { params: { id: plan.id }, body: { version: plan.version, allDay: day(3) } });
    const made = (await s.core.ok(s.me, 'items.make', { body: { type: 'activity', title: 'From the plan here', allDay: day(5), data: { sport: 'ride', planned: true } } as never })).item.id; await s.run("INSERT INTO fit_sessions (id, account, day, sport, workout, by, made, updated) VALUES (?1, ?2, ?3, 'ride', '{}', 'plan', 1, 1)", made, s.me.account, day(5));
    const mine = (await s.core.ok(s.me, 'items.make', { body: { type: 'activity', title: 'Put there by hand', allDay: day(6), data: { sport: 'ride', planned: true } } as never })).item.id; await s.until('back', 'back'); assert.equal((await s.item(made))!.deleted !== null, true); assert.equal((await s.item(mine))!.deleted, null);
    const p = (await s.item(plan.id))!; assert.deepEqual([p.source, p.ref, p.all_day, p.readonly], ['gen1-fitness', `plan:${day(2)}`, day(3), 0]); const r = (await s.item(race.id))!; assert.deepEqual([r.source, r.ref, r.deleted], ['gen1-fitness', `plan:${day(5)}`, null]);
  });
  test('an event’s day that was only put here by coming is gone again, and one they’ve changed is theirs', async () => {
    for (const changed of [false, true]) { const s = await whole(); await s.run("DELETE FROM items WHERE title = 'Downland Hundred'"); await s.until('here', 'on'); const r = (await s.alive()).find((x) => x.title === 'Downland Hundred')!; assert.equal(r.source, 'inflite'); if (changed) await s.core.ok(s.me, 'items.change', { params: { id: r.id }, body: { version: r.version, data: { notes: 'Bib 41.' } } as never });
      await s.until('back', 'back'); assert.equal((await s.item(r.id))!.deleted === null, changed); await s.until('here', 'on'); assert.equal((await s.alive()).filter((x) => x.title === 'Downland Hundred').length, 1, 'and once when they’re here again'); }
  });
  test('a ride parted here from its twin is two there as well, as it was', async () => {
    const s = await whole(), garmin = await s.by('garmin', '8002'); await s.until('here', 'on'); const one = (await s.list()).activities.find((x) => x.title === 'Ride 2')!; await s.core.ok(s.me, 'fitness.part', { params: { id: one.id }, body: { source: 'garmin', ref: '8002' } }); assert.equal((await s.list()).activities.length, 7);
    await s.until('back', 'back'); const all = await s.alive(), g = all.filter((r) => r.source === 'garmin' && r.ref === '8002'); assert.equal(g.length, 1); assert.equal(all.filter((r) => r.source === 'gen1-fitness' && r.ref === 's102').length, 1); void garmin; await s.until('here', 'on'); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 });
  });
  test('one put in the Bin here stays there, and one removed there since is the person’s own', async () => {
    const s = await whole(); await s.until('here', 'on'); const gone = (await s.list()).activities.find((x) => x.title === 'Ride 5')!; await s.core.ok(s.me, 'items.remove', { params: { id: gone.id }, query: { version: (await s.item(gone.id))!.version } }); s.remove('i-103'); await s.until('back', 'back'); assert.notEqual((await s.item(gone.id))!.deleted, null);
    const stays = (await s.alive()).find((r) => r.title === 'Ride 3')!; assert.equal(stays.source, 'inflite'); await readAll(s); assert.equal((await s.alive()).some((r) => r.title === 'Ride 5'), false); assert.equal((await s.alive()).filter((r) => r.title === 'Ride 3').length, 1);
  });
  test('wanted here after all, part of the way back: it’s here again, each once', async () => {
    const s = await whole(); await s.until('here', 'on'); await s.wrong('503', { after: 2, times: 1 }); let threw = 0; try { await s.carry('back'); } catch { threw++; } assert.equal(threw, 1); await s.until('here', 'on'); assert.equal((await s.list()).activities.length, 6);
  });
  for (const lost of [false, true]) test(`stopped at every write in turn, ${lost ? 'with the answer lost' : 'before it’s written'}: the same in the end`, async () => {
    const go = async (n: number) => { const s = await whole(); await s.until('here', 'on'); await since(s); const t = trip(s, n, lost); for (let i = 0; i < 30; i++) { try { const a = await s.carry('back'); if (a.state === 'back') break; s.wait((a.next ?? 1) * 1000); } catch (e) { assert.match(String(e), /quiet|busy|D1|fault|wrong/, `write ${n}`); s.wait(3 * MIN); } } t.well(); await readAll(s); return { s, did: t.did(), shown: await shown(s) }; };
    const well = await go(1e9); let n = 0; for (; ; n++) { const r = await go(n); if (!r.did) break; assert.deepEqual(r.shown, well.shown, `stopped at write ${n}`); assert.equal(await r.s.one("SELECT mode FROM rules WHERE id = 'usual-ride'"), 'quiet'); assert.equal(r.s.state.get('rule/maya'), 'suggest'); } assert.ok(n > 8, `${n} writes`);
  });
  test('stopped part of the way through the switch and taken back: the diary is as it was', async () => {
    for (let n = 6; ; n += 3) { const s = await whole(), was = kept((await s.items('deleted IS NULL'))), t = trip(s, n, false); let on = false; for (let i = 0; i < 20 && !on; i++) { try { on = (await s.carry('here')).state === 'on'; } catch { break; } s.wait(1000); } if (on || !t.did()) break; t.well(); s.wait(4 * MIN); await s.until('back', 'back'); assert.deepEqual(kept((await s.items('deleted IS NULL'))), was, `stopped at ${n}`); assert.equal(await s.one('SELECT count(*) FROM fit_activities'), 0); assert.deepEqual(await s.loose(), { unnamed: [], missing: [], rows: 0 }); assert.equal(await s.one('SELECT count(*) FROM homes'), 0); }
  });
});
