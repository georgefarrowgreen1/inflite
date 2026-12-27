// The rule that keeps rides dry and clear of the day, and whose it is: the older InFlite's until someone's calendar moves
// here, ours from then on, and only ever one of the two.
import test, { mock } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor, Item, NewItem } from '@inflite/contract'; import { background } from '@inflite/server';
import { clashOf } from '../src/rules.ts'; import type { Row } from '../src/store.ts'; import { busy, whatsOn } from '../src/views/busy.ts'; import { ada, at, envWith, maya, meteo, online, shared } from './scene.ts'; import { handlers } from '../src/handlers.ts'; import { tester } from '@inflite/server/testing.ts';

const NOW = '2026-12-21T07:00:00Z', day = '2026-12-21', both: Actor = { ...ada, gen1: { id: 'g', cookie: 'c' } }, away: Actor = { ...ada }, gone: Actor = { ...ada, gen1gone: true };
const ride = (time: string, o = {}, more = {}): NewItem => ({ type: 'activity', title: 'Endurance ride', starts: at(day, time), data: { sport: 'ride', planned: true, minutes: 60, ...o }, ...more }) as NewItem, event = (title: string, from: string, to?: string, more = {}): NewItem => ({ type: 'event', title, starts: at(day, from), ...to ? { ends: at(day, to) } : {}, data: {}, ...more }) as NewItem;
type Level = 'do' | 'suggest' | 'quiet';
/** The older InFlite's rules: what they're set to, and what it's asked. `up: false`: it can't be reached. `lost`: does as it's told, and the answer never comes. */
function there(levels: Record<string, Level> = {}) {
  const x = { up: true, lost: false, asked: [] as string[], levels: { moveRide: 'do', addRide: 'do', holdRide: 'do', ...levels } as Record<string, Level>, meanwhile: null as (() => Promise<unknown>) | null,
    fetch: async (u: Request | string, i?: RequestInit) => {
      assert.equal(new URL(String(u)).pathname, '/api/account/today/rules'); const b = i?.body ? JSON.parse(String(i.body)) as { rule: string; level: Level } : null; await x.meanwhile?.();
      if (!x.up) return new Response('', { status: 503 }); if (!new Headers(i?.headers).get('cookie')) return Response.json({ error: 'Sign in first.' }, { status: 401 });
      if (b) { x.asked.push(`${b.rule} ${b.level}`); x.levels[b.rule] = b.level; if (x.lost) return new Response('', { status: 502 }); return Response.json({ ...b, setBy: 'you' }); }
      return Response.json({ rules: Object.entries(x.levels).map(([rule, level]) => ({ rule, level, name: rule })) });
    } }; return x;
}
/** Rain, by the hour, on the day itself. */
const wetFrom = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => 24 + a + i);
async function stage(run: (s: ReturnType<typeof made>) => Promise<void>, { wet = [] as number[], older = there() } = {}) { mock.timers.enable({ apis: ['Date'], now: Date.parse(NOW) }); try { await online((u) => u.pathname.includes('forecast') ? meteo('Europe/London', '2026-12-20', 5, { wet }) : undefined, () => run(made(older))); } finally { mock.timers.reset(); } }
function made(older: ReturnType<typeof there>) {
  const env = envWith({ GEN1: older as never }), core = tester('core', handlers, env), list = async (who: Actor = ada) => (await core.ok(who, 'items.list', { query: { limit: 100 } })).items;
  const mode = async (who: Actor = both) => (await core.ok(who, 'rules.list')).rules.find((r) => r.id === 'ride-weather')!.mode, row = async () => { const r = await env.DB.prepare("SELECT back, was FROM homes WHERE part = 'gen1-rules'").first<{ back: number | null; was: string }>(); return r && { here: r.back === null, ...JSON.parse(r.was) as { level?: Level; on?: true; give?: Level } }; };
  return { env, core, older, list, mode, row, make: async (i: NewItem, who: Actor = ada) => (await core.ok(who, 'items.make', { body: i })).item, get: async (i: Item) => (await list()).find((x) => x.id === i.id)!, when: async (i: Item) => (await list()).find((x) => x.id === i.id)!.starts!.slice(11, 16),
    go: async (who: Actor = ada) => { const r = await core.call(background(who, 'rule'), 'rules.run'); assert.ok(r.ok); return r; }, set: (to: Level, who: Actor = both) => core.ok(who, 'rules.set', { params: { id: 'ride-weather' }, body: { mode: to } }),
    move: async (o: { back?: boolean; quiet?: boolean } = {}, who: Actor = both) => { const r = await core.call(background(who, 'connector'), 'rules.move', { body: { back: false, ...o } }); return r.ok ? 'ok' : r.error.code; } };
}

/* ---- what a ride runs into ---- */
test('a ride runs into the first thing within a quarter of an hour of it, as the older InFlite has it', () => {
  const t = (s: string) => Date.parse(at(day, s)), on = (...all: [string, string, string][]) => all.map(([name, from, to]) => ({ name, from: t(from), to: t(to) })), of = (...all: [string, string, string][]) => clashOf({ from: t('14:00'), to: t('15:00') }, on(...all))?.name ?? null;
  for (const [what, all, want] of [
    ['nothing on', [], null], ['begins during it', [['call', '14:30', '15:30']], 'call'], ['ends during it', [['call', '13:30', '14:30']], 'call'], ['inside it', [['call', '14:15', '14:30']], 'call'], ['all round it', [['call', '12:00', '18:00']], 'call'], ['the very same time', [['call', '14:00', '15:00']], 'call'], ['a moment with no length', [['call', '14:30', '14:30']], 'call'],
    ['ends as it begins', [['call', '13:00', '14:00']], 'call'], ['begins as it ends', [['call', '15:00', '16:00']], 'call'], ['ten minutes before', [['call', '13:00', '13:50']], 'call'], ['ten minutes after', [['call', '15:10', '16:00']], 'call'],
    ['a quarter of an hour before', [['call', '13:00', '13:45']], null], ['a quarter of an hour after', [['call', '15:15', '16:00']], null], ['well clear', [['call', '09:00', '10:00'], ['tea', '17:00', '18:00']], null],
    ['two of them, the later first', [['tea', '14:45', '15:30'], ['call', '14:10', '14:20']], 'call'], ['one that’s clear and one that isn’t', [['breakfast', '08:00', '09:00'], ['tea', '14:45', '15:30']], 'tea'],
  ] as [string, [string, string, string][], string | null][]) assert.equal(of(...all), want, what);
});
test('what’s on is every timed event, repeats too, and sessions planned', () => {
  const r = (id: string, type: string, from: string | null, data = {}, ends: string | null = null) => ({ id, type, source: 'inflite', starts: from && Date.parse(from), ends: ends && Date.parse(ends), data: JSON.stringify(data) }) as unknown as Row;
  const rows = [r('a', 'event', at(day, '09:00')), r('b', 'event', at('2026-12-14', '10:00'), { repeat: { every: 'week' } }, at('2026-12-14', '10:15')), r('c', 'activity', at(day, '12:00'), { planned: true, minutes: 45 }), r('d', 'activity', at(day, '13:00'), {}), r('e', 'event', null), r('f', 'task', at(day, '14:00'))], on = whatsOn({ rows, zone: 'Europe/London' }, 'x', Date.parse(at(day, '00:00')), Date.parse(at(day, '23:00')));
  assert.deepEqual(on.map((o) => [o.r.id, ...[o.from, o.to].map((x) => new Date(x).toISOString().slice(11, 16))]), [['a', '09:00', '09:30'], ['b', '10:00', '10:15'], ['c', '12:00', '12:45']]); assert.deepEqual(busy({ rows, zone: 'Europe/London' }, 'a', Date.parse(at(day, '00:00')), Date.parse(at(day, '11:00'))), [[on[1]!.from, on[1]!.to]]);
});

/* ---- moving it ---- */
test('a ride that overlaps an event moves to the nearest dry, free time that day, once, says which event, and undo is final', () => stage(async (s) => {
  const r = await s.make(ride('12:00')); await s.make(event('Lunch with Sam', '12:30', '13:30')); await s.make(event('Dentist', '14:00', '14:30')); const out = await s.go(); assert.deepEqual(out.body, { did: 1, suggested: 0 });
  const m = await s.get(r); assert.equal(m.starts, at(day, '11:15'), 'nearest that’s a quarter of an hour clear of lunch'); assert.deepEqual([m.because?.by, m.because?.title, m.because?.text], ['rule', 'Moved from 12:00', 'It overlapped Lunch with Sam.']); assert.deepEqual(out.tell!.map((t) => [t.title, t.body]), [['Endurance ride is now at 11:15', 'It overlapped Lunch with Sam. Undo it from your day.']]);
  assert.equal((await s.core.ok(ada, 'journal.list')).entries.find((e) => e.id === m.because!.journal)!.say, 'Moved “Endurance ride” to 11:15, clear of Lunch with Sam');
  assert.deepEqual((await s.go()).body, { did: 0, suggested: 0 }); await s.core.ok(ada, 'journal.undo', { params: { id: m.because!.journal! } }); assert.deepEqual((await s.go()).body, { did: 0, suggested: 0 }); assert.equal(await s.when(r), '12:00');
}));
test('the time it’s given is dry as well as free, and it says when there were two reasons', async () => {
  await stage(async (s) => { const r = await s.make(ride('12:00')); await s.make(event('Lunch', '12:30', '13:30')); await s.go(); assert.equal(await s.when(r), '13:45', 'the morning’s wet'); assert.equal((await s.get(r)).because!.text, 'It overlapped Lunch.'); }, { wet: wetFrom(8, 12) });
  await stage(async (s) => { const r = await s.make(ride('12:00')); await s.make(event('Lunch', '12:30', '13:30')); await s.go(); const m = await s.get(r); assert.equal(m.because!.text, 'It overlapped Lunch. Rain at 12:00.'); assert.equal((await s.core.ok(ada, 'journal.list')).entries.find((e) => e.id === m.because!.journal)!.say, `Moved “Endurance ride” to ${await s.when(r)}, out of the rain and clear of Lunch`); }, { wet: wetFrom(12, 13) });
});
test('one that only ran close to something says so, and one it gave a time isn’t close to anything', () => stage(async (s) => {
  const r = await s.make(ride('12:00')); await s.make(event('Call with Tom', '13:05', '13:30')); await s.go(); const m = await s.get(r); assert.deepEqual([await s.when(r), m.because!.text], ['11:45', 'It was too close to Call with Tom.']);
}));
test('close to one thing and over another, it’s the one it was over that’s named; and a parcel’s window isn’t somewhere to be', () => stage(async (s) => {
  const r = await s.make(ride('12:00')); await s.make(event('Call', '11:20', '11:50')); await s.make(event('Lunch', '12:30', '13:00')); await s.go(); const m = await s.get(r); assert.equal(m.because!.text, 'It overlapped Lunch.'); assert.equal((await s.core.ok(ada, 'journal.list')).entries.find((e) => e.id === m.because!.journal)!.who, 'Ride times');
  await s.core.ok(background(both, 'connector'), 'item.apply', { body: { connector: 'gen1-day', items: [{ type: 'event', ref: 'parcel:1', title: 'Parcel from a shop', readonly: true, starts: at(day, '14:00'), ends: at(day, '15:30'), data: {} }] } as never }); const home = await s.make(ride('14:15', {}, { title: 'Spin' })); assert.deepEqual((await s.go()).body, { did: 0, suggested: 0 }); assert.equal(await s.when(home), '14:15');
}));
test('left where it is: nowhere free, about to start, indoors, done, a swim, or only beside another session, an all-day thing or something that lasts for days', () => stage(async (s) => {
  const over = await s.make(ride('12:00')); await s.make(event('Conference', '07:30', '16:30')); assert.deepEqual((await s.go()).body, { did: 0, suggested: 0 }); assert.equal(await s.when(over), '12:00'); await s.core.ok(ada, 'items.remove', { params: { id: over.id }, query: { version: 1 } }); const c = (await s.list()).find((i) => i.title === 'Conference')!; await s.core.ok(ada, 'items.remove', { params: { id: c.id }, query: { version: 1 } });
  await s.make(event('Early call', '08:30', '09:00')); const all = [ride('08:30'), ride('08:30', { indoor: true }), ride('08:30', { sport: 'swim' }), ride('08:30', { done: true })]; await s.make(ride('12:00')); await s.make(ride('13:00', { sport: 'run', minutes: 20 }, { title: 'Run off it' })); for (const i of all) await s.make(i);
  await s.make({ type: 'event', title: 'Tom away', allDay: day, data: {} }); assert.deepEqual((await s.go()).body, { did: 0, suggested: 0 }); assert.deepEqual((await s.list()).filter((i) => i.version !== 1), []);
  await s.make({ type: 'event', title: 'The cottage', starts: at('2026-12-19', '15:00'), ends: at(day, '12:30'), data: {} } as NewItem); assert.deepEqual((await s.go()).body, { did: 0, suggested: 0 }); assert.deepEqual((await s.list()).filter((i) => i.version !== 1), []);
}));
test('what’s the ride itself, put in the calendar too, isn’t in its way', () => stage(async (s) => {
  const r = await s.make(ride('12:00')); await s.make(event('endurance ride ', '12:00', '13:00')); const club = await s.make(event('Club run', '11:30', '13:00')); await s.core.ok(ada, 'items.change', { params: { id: r.id }, body: { version: 1, links: [club.id] } }); assert.deepEqual((await s.go()).body, { did: 0, suggested: 0 });
  const other = await s.make(ride('14:00', {}, { title: 'Easy spin' })); await s.make(event('Chain gang', '14:00', '15:00', { links: [other.id] })); assert.deepEqual((await s.go()).body, { did: 0, suggested: 0 });
}));
test('a ride agreed with someone is never moved, nor is their own that’s the same ride; one beside it is moved clear', () => stage(async (s) => {
  const agreed = (ref: string, title: string, from: string, to: string) => ({ type: 'activity', ref, title, readonly: true, starts: at(day, from), ends: at(day, to), data: { sport: 'ride', planned: true } }); await s.core.ok(background(both, 'connector'), 'item.apply', { body: { connector: 'gen1-fitness', items: [agreed('offer:1', 'Ride with Leo', '12:00', '14:00')] } as never });
  const same = await s.make(ride('12:30')); await s.make(event('Call', '13:00', '13:15')); assert.deepEqual((await s.go()).body, { did: 0, suggested: 0 }); assert.equal(await s.when(same), '12:30'); await s.core.ok(ada, 'items.remove', { params: { id: same.id }, query: { version: 1 } });
  const beside = await s.make(ride('14:10')); await s.go(); assert.equal(await s.when(beside), '14:15'); assert.equal((await s.get(beside)).because!.text, 'It was too close to Ride with Leo.'); assert.equal((await s.list()).find((i) => i.title === 'Ride with Leo')!.starts, at(day, '12:00'));
}));
test('two rides in the way of the same thing are given two times; on Suggest it’s offered, once, with its reason', () => stage(async (s) => {
  await s.set('suggest', ada); const a = await s.make(ride('12:00', { minutes: 45 })), b = await s.make(ride('12:15', { minutes: 45 }, { title: 'Run' })); await s.make(event('Lunch', '12:30', '13:00')); assert.deepEqual([(await s.go()).body, (await s.go()).body], [{ did: 0, suggested: 2 }, { did: 0, suggested: 0 }]);
  const { plans } = await s.core.ok(ada, 'plans.list'), to = plans.map((p) => String(p.steps[0]!.args!.starts)); assert.equal(new Set(to).size, 2); assert.ok(Math.abs(Date.parse(to[0]!) - Date.parse(to[1]!)) >= 45 * 60e3); assert.deepEqual([a.version, b.version], [1, 1]); assert.match(plans[0]!.steps[0]!.say, /^Move it to \d\d:\d\d\. It overlapped Lunch\.$/);
  const p = plans.find((x) => x.steps[0]!.target === a.id)!; await s.core.ok(ada, 'plans.approve', { params: { id: p.id } }); assert.equal((await s.get(a)).starts, p.steps[0]!.args!.starts);
}));
test('a ride other people can see doesn’t tell them what of yours was in its way', () => stage(async (s) => {
  await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const r = await s.make(ride('12:00', {}, { space: 'spc_home' })); await s.make(event('Counselling', '12:30', '13:00')); await s.go(); const seen = (await s.list(maya)).find((i) => i.id === r.id)!; assert.equal(seen.because!.text, 'It overlapped something else.');
  assert.doesNotMatch(JSON.stringify([seen, await s.core.ok(maya, 'journal.list')]), /Counselling/); assert.equal((await s.core.ok(maya, 'journal.list')).entries.find((e) => e.item === r.id && e.by === 'rule')!.say, 'Moved “Endurance ride” to 11:15, clear of something else');
  const t = await s.make(ride('14:30', {}, { space: 'spc_home', title: 'Spin' })); await s.make(event('Boiler man', '14:45', '15:00', { space: 'spc_home' })); await s.go(); assert.equal((await s.get(t)).because!.text, 'It overlapped Boiler man.');
}));

/* ---- whose rule it is ---- */
test('1.0’s rule goes quiet before ours goes on, and if it can’t, ours stays off', () => stage(async (s) => {
  const r = await s.make(ride('12:00')); await s.make(event('Lunch', '12:30', '13:30')); assert.equal(await s.mode(), 'quiet'); s.older.up = false; assert.equal(await s.move(), 'source_down'); assert.equal(await s.row(), null); assert.equal(await s.mode(), 'quiet'); s.older.up = true;
  s.older.meanwhile = async () => { assert.equal(await s.mode(), 'quiet', 'until it has answered'); }; assert.equal(await s.move(), 'ok'); s.older.meanwhile = null; assert.deepEqual(s.older.asked, ['moveRide quiet']); assert.equal(await s.mode(), 'do'); assert.deepEqual(await s.row(), { here: true, level: 'do', mode: '', on: true }); await s.go(both); assert.equal(await s.when(r), '11:15');
  assert.equal(await s.move(), 'ok'); assert.equal(s.older.asked.length, 1, 'asked again, there’s nothing to do');
}));
test('`moveRide`’s level is taken, and given back, and `addRide` is never touched', async () => {
  for (const level of ['do', 'suggest', 'quiet'] as const) await stage(async (s) => {
    await s.move(); assert.deepEqual([await s.mode(), s.older.levels.moveRide, s.older.levels.addRide], [level, 'quiet', 'suggest'], level); assert.equal(await s.move({ back: true }), 'ok'); assert.deepEqual([await s.mode(), s.older.levels.moveRide, s.older.levels.addRide], ['quiet', level, 'suggest'], level); assert.equal((await s.row())!.here, false);
    const n = s.older.asked.length; await s.move({ back: true }); assert.equal(s.older.asked.length, n); await s.move(); assert.deepEqual([await s.mode(), s.older.levels.moveRide], [level, 'quiet'], 'and here again'); assert.ok(s.older.asked.every((a) => a.startsWith('moveRide ')));
  }, { older: there({ moveRide: level, addRide: 'suggest' }) });
});
test('asked, and the answer lost: what it was set to is still known', () => stage(async (s) => {
  s.older.lost = true; assert.equal(await s.move(), 'source_down'); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['quiet', 'quiet']); s.older.lost = false; assert.equal(await s.move(), 'ok'); assert.equal(await s.mode(), 'suggest');
  // (and going back is the same the other way: ours is off from the first moment, and it's asked until it has answered)
  s.older.up = false; assert.equal(await s.move({ back: true }), 'source_down'); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['quiet', 'quiet']); s.older.up = s.older.lost = true; assert.equal(await s.move({ back: true }), 'source_down'); s.older.lost = false; assert.equal(await s.move({ back: true }), 'ok'); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['quiet', 'suggest']); assert.deepEqual(await s.row(), { here: false, level: 'suggest' });
}, { older: there({ moveRide: 'suggest' }) }));
test('come here again before it had all gone back, it’s still what it was', () => stage(async (s) => { await s.move(); s.older.up = false; await s.move({ back: true }); s.older.up = true; await s.move(); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['suggest', 'quiet']); await s.move({ back: true }); assert.equal(s.older.levels.moveRide, 'suggest');
  // (and the same when what's between is only a note of it)
  await s.move(); s.older.up = false; await s.move({ back: true }); s.older.up = true; await s.move({ quiet: false }); await s.move(); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['suggest', 'quiet']); await s.move({ back: true }); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['quiet', 'suggest']); }, { older: there({ moveRide: 'suggest' }) }));
test('what they’ve chosen here stands, and what they choose after it came goes back with it', async () => {
  // (turned on here before: that one was quiet from then on, and it all stays as it is, there and back)
  await stage(async (s) => { await s.set('suggest'); await s.move(); assert.equal(await s.mode(), 'suggest'); await s.move({ back: true }); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['suggest', 'quiet']); });
  await stage(async (s) => { await s.set('suggest'); s.older.levels.moveRide = 'do'; await s.move(); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['suggest', 'quiet']); await s.move({ back: true }); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['quiet', 'do'], 'never both'); });
  await stage(async (s) => { await s.move(); s.older.up = false; await s.set('suggest'); assert.equal(await s.mode(), 'suggest', 'and that one needn’t be asked'); s.older.up = true; await s.move({ back: true }); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['quiet', 'suggest']); });
  await stage(async (s) => { await s.move(); await s.set('quiet'); await s.move({ back: true }); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['quiet', 'quiet']); });
  // (turned on here again while it's still to go back; or turned on there by hand)
  await stage(async (s) => { await s.move(); s.older.up = false; await s.move({ back: true }); s.older.up = true; await s.set('do'); await s.move({ back: true }); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['do', 'quiet'], 'never both'); });
  await stage(async (s) => { await s.move(); s.older.levels.moveRide = 'suggest'; await s.move({ back: true }); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['quiet', 'suggest']); });
});
test('for someone who hasn’t come it’s only written down: theirs goes on doing it until they have', () => stage(async (s) => {
  assert.equal(await s.move({ quiet: false }), 'ok'); assert.deepEqual([await s.row(), s.older.asked, await s.mode()], [{ here: true, level: 'do', mode: '' }, [], 'quiet']); s.older.levels.moveRide = 'suggest'; await s.move(); assert.deepEqual([await s.mode(), s.older.levels.moveRide], ['suggest', 'quiet'], 'as it is when they come');
  const never = made(there()); await never.move({ quiet: false }); await never.move({ back: true }); assert.deepEqual([never.older.asked, (await never.row())!.here, await never.mode()], [[], false, 'quiet']);
}));
test('nobody signed in there: once it’s known that one goes on, ours keeps out of its way; and once it has gone, ours is as that was', () => stage(async (s) => {
  assert.equal(await s.move({}, away), 'source_signed_out'); assert.equal(await s.row(), null); await s.move({ quiet: false }); assert.equal(await s.mode(away), 'quiet'); await assert.rejects(s.set('do', away), /source_signed_out/); assert.equal(await s.mode(away), 'quiet');
  assert.equal(await s.mode(gone), 'suggest'); s.older.up = false; assert.equal(await s.move({}, gone), 'ok'); assert.equal(await s.mode(gone), 'suggest'); assert.deepEqual([(await s.row())!.on, s.older.asked], [true, []]);
  const none = made(there()); assert.equal(await none.move({}, gone), 'ok'); assert.equal(await none.mode(gone), 'do'); assert.equal((await none.core.ok(both, 'rules.list')).rules.find((r) => r.id === 'leave')!.mode, 'do');
}, { older: there({ moveRide: 'suggest' }) }));
test('gone back with nothing written down: there’s nothing to do', () => stage(async (s) => { assert.equal(await s.move({ back: true }), 'ok'); assert.deepEqual([await s.row(), s.older.asked], [null, []]); }));
