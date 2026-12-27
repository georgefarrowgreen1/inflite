import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, NewItem } from '@inflite/contract';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts';
import { alertViews } from '../src/views/alerts.ts'; import { makeDays } from '../src/views/day.ts'; import { onceEach, weekViews as fitnessViews } from '../src/fitness/week.ts'; import { morningViews, summary } from '../src/views/morning.ts'; import { fileName, headersFor, rangeOf } from '../src/views/files.ts';
import { addDays, dayAt } from '../src/views/when.ts';
import { RHYTHM, done, planned } from './fit-stage.ts'; import { ada, add, addAll, at, envWith, gen1, maya, meteo, online, shared, tom } from './scene.ts';
const core = (env: Env) => tester('core', { ...fitnessViews, ...alertViews, ...morningViews } as unknown as Handlers<'core', Env>, env), sys = (a: Actor): Actor => ({ ...a, via: 'system' }), today = dayAt('Europe/London', Date.now());
const ride = (title: string, starts: string, data = {}): NewItem => ({ type: 'activity', title, starts, data: { sport: 'ride', planned: false, ...data } });

test('a training week: planned, done, and each outing counted once', async () => {
  const M = '2026-12-14', env = envWith({ GEN1: gen1({ '/api/fitness/me': { data: { plan: { id: 'base', start: Date.parse(at('2026-11-30', '00:00')) } } } }) }), c = core(env), me: Actor = { ...ada, gen1: { id: 'g', cookie: 'c' } };
  await add(env, ada, ride('Morning ride', at(M, '08:00'), { minutes: 90, distance: 40000, climb: 400, load: 60 }), { source: 'gen1-fitness', ref: 'a' }); await add(env, ada, ride('Lunch loop', at(M, '08:01'), { minutes: 91, distance: 40100 }), { source: 'strava', ref: 'b' }); await add(env, ada, ride('Second', at(M, '17:00'), { minutes: 30, distance: 10000 }));
  await addAll(env, ada, [ride('Endurance', at(M, '07:30'), { planned: true, done: true, minutes: 90 }), ride('Turbo', at('2026-12-16', '18:00'), { planned: true, done: true, minutes: 45 }), { type: 'activity', title: 'Long ride', allDay: '2026-12-19', data: { sport: 'ride', planned: true, minutes: 180 } }, ride('Next week', at('2026-12-21', '08:00'))]);
  await shared(env, 'spc_club', 'Club', [[maya, 'owner'], [ada, 'edit']]); await add(env, maya, { ...ride('Club run', at(M, '10:00')), space: 'spc_club' });
  const w = await c.ok(me, 'fitness.week', { query: { from: M } }); assert.deepEqual(w.plan, { name: 'Winter base', week: 3, of: 8 }); assert.equal(w.days.length, 7); assert.deepEqual(w.days[0]!.done.map((x) => x.title), ['Morning ride', 'Second']); assert.deepEqual(w.days[2]!.done.map((x) => x.title), ['Turbo']); assert.deepEqual(w.days[5]!.planned.map((x) => x.title), ['Long ride']); assert.deepEqual(w.totals, { minutes: 165, distance: 50000, climb: 400, load: 60 });
  const { from: _, count, ...last } = w.weeks[11]!; assert.deepEqual([last, count], [w.totals, 3], 'and the twelve weeks say the same of it');
  assert.equal((await c.ok(me, 'fitness.week', { query: { from: '2027-03-01' } })).plan, null, 'past the end of the plan there is none'); assert.equal((await core(envWith()).ok(me, 'fitness.week', { query: { from: M } })).plan, null, 'Fitness not answering doesn’t stop the week');
  assert.equal((await makeDays(env, { ...ada, home: undefined }, M, '2026-12-15', Date.parse(at(M, '20:00')))).days[0]!.moments.filter((m) => m.title.includes('ride') || m.title.includes('loop')).length, 1, 'nor is it in the day twice');
});
test('twelve weeks and form, from what each activity says of itself, and nothing when too few do', async () => {
  const env = envWith(), c = core(env), first = '2026-10-05'; await addAll(env, ada, Array.from({ length: 70 }, (_, i) => ride(`Ride ${i}`, at(addDays(first, i), '08:00'), { minutes: 60, distance: 25000, load: 50 })));
  const w = await c.ok(ada, 'fitness.week', { query: { from: '2026-12-07' } }); assert.equal(w.weeks.length, 12); assert.deepEqual([w.weeks[0]!.from, w.weeks[11]!.from], ['2026-09-21', '2026-12-07']); assert.deepEqual(w.weeks[11], { from: '2026-12-07', minutes: 420, distance: 175000, climb: 0, load: 350, count: 7 }); assert.equal(w.weeks[0]!.count, 0);
  // (the first generation's own fitness() in fitness/load.js, given the same seventy days)
  assert.deepEqual(w.form, { fitness: 41, fatigue: 50, form: -10, on: '2026-12-13', before: 32, said: 42, of: 42, guessed: 0 });
  const few = envWith(); await addAll(few, ada, Array.from({ length: 10 }, (_, i) => ride(`Walk ${i}`, at(addDays('2026-12-01', i), '08:00'), { minutes: 60, ...(i < 7 ? { load: 40 } : {}) }))); assert.equal((await core(few).ok(ada, 'fitness.week', { query: { from: '2026-12-07' } })).form, null);
});
test('where Fitness lives here, the week has its sessions, its plan by name, and form from every activity’s load', async () => {
  const s = await planned(), M = '2026-11-02', week = (from = M, who: Actor = ada) => s.call('fitness.week', { query: { from } }, who); await done(s, Array.from({ length: 70 }, (_, i) => ({ day: addDays(M, -70 + i), load: 50, how: i % 7 === 0 ? 'time' : 'power' }))); await s.set(RHYTHM); s.to('2026-11-02', '07:00'); const w = await week();
  assert.equal(w.plan.name, 'Your weekly rhythm'); assert.deepEqual(w.days.map((d: { sessions: unknown[]; planned: unknown[] }) => [d.sessions.length, d.planned.length]), [[0, 0], [1, 1], [0, 0], [1, 1], [0, 0], [1, 1], [1, 1]]); assert.equal(w.days[1].sessions[0].id, w.days[1].planned[0].id); assert.deepEqual([w.form.of, w.form.guessed, w.form.said, w.form.on], [41, 5, 36, M]); assert.equal(w.form.form, 0, 'fifty every day, and nothing yet today');
  const older = await week('2026-10-05'); assert.equal(older.form.on, '2026-10-11'); assert.equal(older.plan, null, 'before the plan began there was none'); await s.set({ plan: { is: 'programme', id: 'ftp', from: '2026-11-04' } }); assert.deepEqual((await week('2026-11-09')).plan, { name: 'FTP builder', week: 2, of: 6 }); assert.equal((await week('2027-03-01')).plan, null); await s.set({ plan: { is: 'none' } }); assert.equal((await week()).plan, null);
  assert.equal((await week(M, maya)).form, null); await s.run('DELETE FROM homes'); const old = await week(); assert.ok(old.days.every((d: { sessions: unknown[] }) => !d.sessions.length), 'and with it in the older one, none of that'); assert.equal(old.form.guessed, 0);
});
test('moving a session where the plan’s made here has the plan made round it before it answers', async () => {
  const s = await planned(); await done(s, Array.from({ length: 30 }, (_, i) => ({ day: addDays('2026-11-02', -2 * i - 1) }))); await s.set(RHYTHM); const x = (await s.get()).sessions[0]!, r = await s.call('fitness.move', { params: { id: x.id }, body: { starts: at('2026-11-04', '18:00') } }); assert.equal(r.item.starts, at('2026-11-04', '18:00')); const [row] = await s.rows<{ day: string; held: number }>('SELECT day, held FROM fit_sessions WHERE id = ?1', x.id); assert.deepEqual({ ...row }, { day: '2026-11-04', held: 1 }); assert.equal((await s.rows('SELECT 1 FROM fit_people WHERE plan_due IS NOT NULL')).length, 0);
});
test('moving a session keeps its length, and what’s done or past stays put', async () => {
  const env = envWith(), c = core(env), soon = at(addDays(today, 2), '12:30'), a = await add(env, ada, ride('Endurance', at(addDays(today, 1), '17:30'), { planned: true, minutes: 75 })), b = await add(env, ada, ride('Done', at(addDays(today, -1), '08:00'), { minutes: 60 }));
  const r = await c.ok(ada, 'fitness.move', { params: { id: a.id }, body: { starts: soon } }); assert.equal(r.item.starts, soon); assert.equal(Date.parse(r.item.ends!) - Date.parse(soon), 75 * 60e3); assert.match(r.journal, /^jrn_/);
  await assert.rejects(c.ok(ada, 'fitness.move', { params: { id: b.id }, body: { starts: soon } }), /already done/); await assert.rejects(c.ok(ada, 'fitness.move', { params: { id: a.id }, body: { starts: '2026-01-01T09:00:00Z' } }), /has passed/); await assert.rejects(c.ok(maya, 'fitness.move', { params: { id: a.id }, body: { starts: soon } }), /not_found/);
});
test('reminders: before an event, when to set off, and what’s due', async () => {
  const env = envWith(), c = core(env), T = '2026-12-17'; await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'view']]);
  await add(env, ada, { type: 'event', title: 'Dentist', starts: at(T, '09:30'), space: 'spc_home', data: { alerts: [10, 1440], location: 'High Street' } }); await add(env, ada, { type: 'event', title: 'Dinner at Maya’s', starts: at(T, '19:00'), data: { leave: at(T, '18:35') } }); await add(env, ada, { type: 'event', title: 'Choir', starts: at('2026-03-26', '19:00'), data: { alerts: [30], repeat: { every: 'week' } } });
  await add(env, ada, { type: 'event', title: 'Bins', allDay: FRI, data: { alerts: [720] } }); await addAll(env, ada, [{ type: 'task', title: 'Ring the garage', data: { due: at(T, '15:00') } }, { type: 'task', title: 'Pay the deposit', data: { due: FRI, alert: at(T, '16:00') } }, { type: 'task', title: 'Done already', data: { due: at(T, '15:00'), done: at(T, '08:00') } }]);
  const ask = async (who: Actor, from: string, to: string) => { const r = await c.ok(sys(who), 'day.alerts', { query: { from, to } }); return [r.alerts.map((a) => `${a.at.slice(11, 16)} ${a.title}${a.body ? ` / ${a.body}` : ''}`), r.next]; };
  assert.deepEqual(await ask(ada, at(T, '00:00'), at(T, '23:59')), [['09:20 Dentist / Today at 09:30, High Street', '15:00 Ring the garage / Due now', '16:00 Pay the deposit / Due tomorrow', '18:30 Choir / Today at 19:00', '18:35 Time to set off for Dinner at Maya’s / It starts at 19:00.', '21:00 Bins / Tomorrow'], at('2026-12-24', '18:30')]);
  assert.deepEqual(await ask(maya, at(T, '00:00'), at(T, '12:00')), [['09:20 Dentist / Today at 09:30, High Street'], null]); assert.deepEqual(await ask(tom, at(T, '00:00'), at(T, '23:00')), [[], null]); assert.deepEqual((await ask(ada, at('2026-12-16', '09:29'), at('2026-12-16', '09:31')))[0], ['09:30 Dentist / Tomorrow at 09:30, High Street']);
  assert.deepEqual((await ask(ada, at('2026-04-02', '18:00'), at('2026-04-02', '19:00')))[0], ['17:30 Choir / Today at 19:00'], 'half an hour before 19:00 on summer’s clocks'); await assert.rejects(c.ok(ada, 'day.alerts', { query: { from: at(T, '00:00'), to: at(T, '01:00') } }), /not_found/);
  const ids = (await c.ok(sys(ada), 'day.alerts', { query: { from: at(T, '00:00'), to: at(T, '23:59') } })).alerts.map((a) => a.id); assert.ok(ids.every((i) => i.length <= 80)); assert.equal(new Set(ids).size, ids.length);
});
const FRI = '2026-12-18';
test('the morning, in a sentence or two', async () => {
  const T = '2026-12-17', env = envWith(), now = Date.parse(at(T, '07:00')), say = (e: Env, who = ada, d = T) => makeDays(e, who, d, addDays(d, 1), now).then(summary); await addAll(env, ada, [{ type: 'event', title: 'Dentist', starts: at(T, '09:30'), data: {} }, ride('Endurance ride', at(T, '12:30'), { planned: true, minutes: 75 }), { type: 'money', title: 'Water bill', data: { kind: 'bill', amount: -4210, currency: 'GBP', due: FRI } }, { type: 'person', title: 'Maya', data: { birthday: '--12-17' } }, { type: 'task', title: 'Post the cards', data: { due: T } }]);
  await online((u) => u.pathname === '/v1/forecast' ? meteo('Europe/London', '2026-12-16', 5, { wet: [41, 42, 43, 44, 45, 46, 47] }) : undefined, async () => {
    assert.deepEqual(await say(env), { title: 'Thursday 17 December', body: 'It’s Maya’s birthday. Dentist at 09:30 and Endurance ride, 75 min at 12:30. Water bill, £42.10: due tomorrow. To do: Post the cards. Dry until 17:00, then rain. High 9°.' });
    assert.equal((await say(envWith()))!.body, 'Nothing planned. Dry until 17:00, then rain. High 9°.');
  });
  assert.equal(await say(envWith(), { ...ada, home: undefined }), null); assert.equal(await core(envWith()).ok(sys(maya), 'day.morning'), null);
});
test('a file’s name can’t hide what it is, and only harmless kinds open in the browser', () => {
  for (const [a, b] of [['invoice\u202efdp.exe', 'invoicefdp.exe'], ['../../etc/passwd', '-..-etc-passwd'], ['a\r\nSet-Cookie: x=1.pdf', 'aSet-Cookie: x=1.pdf'], ['', 'File'], ['...', 'File'], [`${'é'.repeat(300)}.jpeg`, `${'é'.repeat(195)}.jpeg`], ['👩‍👧.png', '👩‍👧.png']] as const) assert.equal(fileName(a), b);
  const h = (name: string, mime: string) => headersFor(name, mime, '"e"'); for (const m of ['text/html', 'image/svg+xml', 'application/xhtml+xml', 'text/xml', 'application/javascript', 'nonsense', '']) { assert.equal(h('x', m).get('content-type'), 'application/octet-stream', m); assert.match(h('x', m).get('content-disposition')!, /^attachment/); }
  assert.equal(h('“Été” 100%.pdf', 'application/pdf').get('content-disposition'), `inline; filename="Ete 100_.pdf"; filename*=UTF-8''%E2%80%9C%C3%89t%C3%A9%E2%80%9D%20100%25.pdf`); assert.match(h('x', 'image/png').get('content-security-policy')!, /default-src 'none'.*sandbox/); assert.equal(h('x', 'image/png').get('x-content-type-options'), 'nosniff'); assert.equal(h('x"; filename="evil.exe', 'text/plain').get('content-disposition')!.split(';').length, 3);
});
test('ranges', () => {
  for (const [r, x] of [['bytes=0-99', { offset: 0, length: 100 }], ['bytes=900-', { offset: 900, length: 100 }], ['bytes=-10', { offset: 990, length: 10 }], ['bytes=-5000', { offset: 0, length: 1000 }], ['bytes=990-5000', { offset: 990, length: 10 }], ['bytes=1000-', 'none'], ['bytes=-0', 'none'], ['bytes=5-2', null], ['bytes=0-1,5-6', null], ['items=0-1', null], ['bytes=-', null], [undefined, null]] as const) assert.deepEqual(rangeOf(r, 1000), x, r);
});
test('rowing that the older InFlite still calls something else, and a service calls rowing, is one outing', () => {
  const row = (id: string, sport: string, starts = '2026-12-14T07:00:00.000Z', planned = false) => ({ id, starts, ends: new Date(Date.parse(starts) + 24e5).toISOString(), data: { sport, planned, minutes: 40, distance: 8000 } }) as never;
  assert.equal(onceEach([row('a', 'other'), row('b', 'row')]).length, 1); assert.equal(onceEach([row('b', 'row'), row('a', 'other')]).length, 1); assert.equal(onceEach([row('a', 'row'), row('b', 'row', '2026-12-14T17:00:00.000Z')]).length, 2); assert.equal(onceEach([row('a', 'ride'), row('b', 'row')]).length, 2); assert.equal(onceEach([row('a', 'other', undefined, true), row('b', 'row')]).length, 2);
});
