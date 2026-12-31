import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, Item, NewItem } from '@inflite/contract'; import { DayView } from '@inflite/contract';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts';
import { dayViews, makeDays, type Moment } from '../src/views/day.ts';
import { addDays, dayAt } from '../src/views/when.ts';
import { ada, add, addAll, alter, at, envWith, home, maya, meteo, online, shared, tom } from './scene.ts';

const T = '2026-12-17', NOW = '08:10', FRI = '2026-12-18', SAT = '2026-12-19', SUN = '2026-12-20';
const plain: Actor = { ...ada, home: undefined };
const days = async (env: Env, who: Actor, from = T, to = addDays(from, 1), now: string = at(T, NOW), space?: string) => { const r = await makeDays(env, who, from, to, Date.parse(now), space); for (const d of r.days) DayView.parse(JSON.parse(JSON.stringify(d))); return r; };
const line = (m: Moment, zone = 'Europe/London') => [m.at && m.slot === 'timed' ? new Date(m.at).toLocaleTimeString('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' }) : m.slot, m.title, m.detail, m.from, ...m.actions.map((a) => `[${a.label}]`)].filter(Boolean).join(' / ');
const lines = async (env: Env, who: Actor = plain, from = T, now?: string, space?: string) => (await days(env, who, from, undefined, now, space)).days[0]!.moments.map((m) => line(m, who.zone));
const event = (title: string, day: string, a?: string, b?: string, data: Record<string, unknown> = {}): NewItem => ({ type: 'event', title, ...(a ? { starts: at(day, a), ...(b ? { ends: at(day, b) } : {}) } : { allDay: day }), data }) as NewItem;

test('the day as drawn: every line of it', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]);
  const dentist = await add(env, ada, { ...event('Dentist', T, '09:30', '10:00'), space: 'spc_home' }); await alter(env, ada, dentist.id, { version: 1, data: { location: 'High Street' } }, { by: 'rule', title: 'Maya can’t make it, so you’re taking Ada' });
  const ride = await add(env, ada, { type: 'activity', title: 'Endurance ride', starts: at(T, '17:30'), data: { sport: 'ride', planned: true, minutes: 75 } }, { source: 'gen1-fitness', ref: 'r1' });
  await alter(env, ada, ride.id, { version: 1, starts: at(T, '12:30') }, { by: 'rule', title: 'Moved from 17:30', text: 'Rain from 17:00.' });
  await add(env, ada, { type: 'message', title: 'A pigeon from Tom', data: { kind: 'pigeon', thread: 't', from: 'Tom Hale', lands: at(T, '14:20'), miles: 212.4, preview: 'with a tailwind' } });
  await add(env, ada, { type: 'money', title: 'Water bill', data: { kind: 'bill', amount: -4210, currency: 'GBP', due: FRI, from: 'itm_mail1' } });
  await add(env, ada, event('Dinner at Maya’s', T, '19:00', '22:00', { leave: at(T, '18:35'), location: '12 Mill Lane' }));
  await online((u) => u.pathname === '/v1/forecast' ? meteo('Europe/London', '2026-12-16', 5, { wet: [41, 42, 43] }) : undefined, async () => {
    const r = await days(env, ada); assert.deepEqual(r.missing, []); const d = r.days[0]!;
    assert.deepEqual(d.moments.map((m) => line(m)), [
      '09:30 / Dentist / Maya can’t make it, so you’re taking Ada / Home calendar / [Undo]', '12:30 / Endurance ride, 75 min / Moved from 17:30. Rain from 17:00. / Fitness / [Undo]',
      '14:20 / Tom’s pigeon lands / 212 miles, with a tailwind', 'to-do / Water bill, £42.10 / Due tomorrow / From Mail / [Mark paid]', '19:00 / Dinner at Maya’s / Leave at 18:35']);
    assert.equal(d.weather!.place, 'Lewes'); assert.equal(d.weather!.hours[0]!.time, '08:00'); assert.equal(d.weather!.hours.find((h) => h.rain)!.time, '17:00'); assert.match(d.weather!.say, /^Rain from 17:00 to 20:00\./);
    const u = d.moments[1]!.actions[0]!; assert.equal(u.route, 'journal.undo'); assert.match(u.params!.id!, /^jrn_/);
  });
});
test('a ride says what the weather will do to it, and offers the better time a rule found', async () => {
  const env = envWith(), ride = await add(env, ada, { type: 'activity', title: 'Endurance ride', starts: at(T, '17:30'), data: { sport: 'ride', planned: true, minutes: 75 } });
  await add(env, ada, { type: 'activity', title: 'Long ride', starts: at(SAT, '09:00'), data: { sport: 'ride', planned: true, minutes: 180 } }); await add(env, ada, { type: 'activity', title: 'Turbo', starts: at(SAT, '18:00'), data: { sport: 'ride', planned: true, minutes: 60, indoor: true } });
  await env.DB.prepare("INSERT INTO plans (id, account, title, steps, state, by, created, updated) VALUES ('pln_1', ?1, 'Ride before the rain', ?2, 'proposed', 'rule', ?3, ?3)").bind(ada.account, JSON.stringify([{ id: 's1', do: 'change', say: 'x', target: ride.id, patch: { version: 1, starts: at(T, '12:30') } }]), Date.parse(at(T, '07:00'))).run();
  await online((u) => u.pathname === '/v1/forecast' ? meteo('Europe/London', '2026-12-16', 5, { wet: [41, 42, 86, 87] }) : undefined, async () => {
    assert.deepEqual(await lines(env, ada), ['17:30 / Endurance ride, 75 min / Expect rain / Fitness / [Move to 12:30]']);
    assert.deepEqual(await lines(env, ada, SAT), ['09:00 / Long ride, 3 hours / Dry until 14:00 / Fitness', '18:00 / Turbo, 1 hour / Fitness']);
  });
});
test('repeats fall where they should, without the ones removed or moved', async () => {
  const env = envWith(); await add(env, ada, { ...event('Choir', '2026-12-03', '19:00', '21:00', { repeat: { every: 'week' }, except: [at('2026-12-24', '19:00')] }) }); await add(env, ada, event('Bins', '2026-12-04', undefined, undefined, { repeat: { every: 'week', interval: 2 } }));
  await add(env, ada, event('Rent day', '2026-10-31', undefined, undefined, { repeat: { every: 'month' } }));
  const r = await days(env, plain, T, '2027-03-02'), on = (t: string) => r.days.filter((d) => d.moments.some((m) => m.title === t)).map((d) => d.date);
  assert.deepEqual(on('Choir').slice(0, 3), [T, '2026-12-31', '2027-01-07']); assert.deepEqual(on('Bins').slice(0, 2), [FRI, '2027-01-01']); assert.deepEqual(on('Rent day'), ['2026-12-31', '2027-01-31', '2027-02-28']);
  const ids = r.days.flatMap((d) => d.moments.map((m) => m.id)); assert.equal(new Set(ids).size, ids.length, 'no two lines share an id');
});
test('what repeats is found among what repeats, however much else there is, and says the same as it would read any other way', async () => {
  const env = envWith(), db = env.DB; await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); await shared(env, 'spc_club', 'Club', [[ada, 'view'], [maya, 'owner']]);
  // (3,000 events and rides that don't, over two years, and 90 things that do, some removed and most of them there twice, as from two calendars)
  const many = Array.from({ length: 3090 }, (_, i) => { const rep = i % 34 === 0 && i < 3060, k = Math.floor(i / 68), ride = i % 17 === 0 && k % 5 === 0, starts = Date.parse(at(addDays(T, rep ? -(k % 40) : i % 730 - 600), `${String(8 + (rep ? k : i) % 12).padStart(2, '0')}:00`)); return { id: `itm_${i}`, type: ride ? 'activity' : 'event', title: rep ? `Club ${k}` : `Thing ${i % 40}`, space: [ada.account, 'spc_home', 'spc_club'][(rep ? k : i) % 3], source: i % 68 === 34 ? 'icloud~2' : 'calendar-link~1', starts, ends: starts + 36e5, repeats: rep ? 1 : 0, data: JSON.stringify(ride ? { sport: 'ride', planned: true, minutes: 60, ...rep && { repeat: { every: 'week' } } } : rep ? { repeat: { every: 'week' } } : {}), updated: 2000 + i * 7919 % 13, deleted: i % 408 === 0 ? 1 : null }; });
  await db.prepare("INSERT INTO items (id, type, title, space, owner, source, readonly, starts, ends, repeats, data, seq, created, updated, deleted) SELECT value ->> 'id', value ->> 'type', value ->> 'title', value ->> 'space', 'acc_ada', value ->> 'source', 1, value ->> 'starts', value ->> 'ends', value ->> 'repeats', value ->> 'data', key + 1, 1, value ->> 'updated', value ->> 'deleted' FROM json_each(?1)").bind(JSON.stringify(many)).run();
  const seen = new Set<string>(), as = (f: (q: string) => string): Env => ({ ...env, DB: new Proxy(db, { get: (o, k) => k === 'prepare' ? (q: string) => { if (/repeats = 1/.test(q)) seen.add(q); return o.prepare(f(q)); } : Reflect.get(o, k) as unknown }) }), found = as((q) => q), through = as((q) => q.replace('+type IN', 'type IN'));
  for (const who of [plain, maya, { ...plain, via: 'token', scopes: ['items:read'] } as Actor]) for (const [from, to] of [[T, FRI], ['2026-12-14', '2026-12-21'], ['2026-12-01', '2027-01-31'], ['2025-12-01', '2025-12-08']] as const) { const a = await days(found, who, from, to), b = await days(through, who, from, to); assert.deepEqual(a.days, b.days); assert.deepEqual(a.missing, []); if (from > '2026') assert.ok(a.days.some((d) => d.moments.some((m) => m.title.startsWith('Club')))); }
  for (const s of ['me', 'spc_home']) assert.deepEqual((await days(found, plain, T, SUN, at(T, NOW), s)).days, (await days(through, plain, T, SUN, at(T, NOW), s)).days);
  // (of the same thing from two calendars, the one that's shown is the one that was left alone the longest, as ever)
  const twins = many.filter((r) => r.title === 'Club 3' && r.deleted === null).sort((a, b) => a.updated - b.updated), day = dayAt('Europe/London', twins[0]!.starts); assert.equal(twins.length, 2); const shown = async () => (await days(found, plain, day)).days[0]!.moments.filter((m) => m.title === 'Club 3').map((m) => m.item); assert.deepEqual(await shown(), [twins[0]!.id]); await db.prepare('UPDATE items SET updated = 9999 WHERE id = ?1').bind(twins[0]!.id).run(); assert.deepEqual(await shown(), [twins[1]!.id]);
  const asked = [...seen].filter((q) => q.includes('+type')); assert.ok(asked.length >= 3); for (const q of asked) { const plan = (await db.prepare(`EXPLAIN QUERY PLAN ${q}`).bind(...Array.from({ length: Math.max(...[...q.matchAll(/\?(\d+)/g)].map((m) => Number(m[1]))) }, () => 'x')).all<{ detail: string }>()).results.map((r) => r.detail).join('\n'); assert.match(plan, /SEARCH items USING INDEX items_repeats \(space=\?\)/, q); assert.doesNotMatch(plan, /items_type|items_owner|SCAN items\b/, plan); }
});
test('a repeat stays at its own time on the wall when the clocks change, and where it lives', async () => {
  const env = envWith(); await add(env, ada, event('Stand-up', '2026-03-02', '09:00', '09:15', { repeat: { every: 'week' } })); await add(env, ada, { type: 'event', title: 'New York call', starts: at('2026-03-02', '10:00', 'America/New_York'), data: { zone: 'America/New_York', repeat: { every: 'week' } } });
  const on = (d: string) => lines(env, plain, d, at(d, '06:00'));
  assert.deepEqual(await on('2026-03-02'), ['09:00 / Stand-up', '15:00 / New York call']); assert.deepEqual(await on('2026-03-23'), ['09:00 / Stand-up', '14:00 / New York call']); assert.deepEqual(await on('2026-03-30'), ['09:00 / Stand-up', '15:00 / New York call']);
});
test('things that last: whole days, nights, and midnight', async () => {
  const env = envWith(); await add(env, ada, { type: 'event', title: 'Away', allDay: '2026-12-16', allDayUntil: FRI, data: {} }); await add(env, ada, { type: 'event', title: 'Night train', starts: at(T, '22:00'), ends: at(FRI, '07:30'), data: {} }); await add(env, ada, { type: 'event', title: 'Party', starts: at(T, '20:00'), ends: at(FRI, '00:00'), data: {} });
  assert.deepEqual(await lines(env), ['all-day / Away / Day 2 of 3', '20:00 / Party', '22:00 / Night train']); assert.deepEqual(await lines(env, plain, FRI), ['all-day / Away / Day 3 of 3', 'all-day / Night train / Until 07:30']); assert.deepEqual(await lines(env, plain, SAT), []);
});
test('to-dos: due, late, undated, done', async () => {
  const env = envWith(); await addAll(env, ada, [{ type: 'task', title: 'Post the cards', data: { due: T } }, { type: 'task', title: 'Renew passport', data: { due: '2026-12-10' } }, { type: 'task', title: 'Fix the shelf', data: { notes: 'Two brackets\nand screws' } }, { type: 'task', title: 'Milk', data: { list: 'itm_list' } }, { type: 'task', title: 'Ring the garage', data: { due: at(T, '15:00') } }, { type: 'task', title: 'Saturday job', data: { due: SAT } }, { type: 'task', title: 'Water the plants', data: { due: T, done: at(T, '07:30') } }, { type: 'task', title: 'Old one', data: { done: '2026-11-01T10:00:00Z' } }]);
  assert.deepEqual(await lines(env), ['07:30 / Water the plants / Done / [Not done]', '15:00 / Ring the garage / [Done]', 'to-do / Fix the shelf / Two brackets / [Done]', 'to-do / Post the cards / Due today / [Done]', 'to-do / Renew passport / Was due on 10 December / [Done]']);
  assert.deepEqual(await lines(env, plain, SAT), ['to-do / Saturday job / Due / [Done]']); assert.deepEqual(await lines(env, plain, '2026-12-10'), [], 'what’s late is a matter for today, not for the day it was due');
  const done = (await days(env, plain)).days[0]!.moments.find((m) => m.title === 'Post the cards')!.actions[0]!; assert.equal(done.route, 'items.change'); assert.equal((await alter(env, ada, done.params!.id!, done.body as never, {}, at(T, '09:00')) as Extract<Item, { type: 'task' }>).data.done, at(T, NOW)); assert.ok(!(await lines(env)).some((l) => l.startsWith('to-do / Post')));
});
test('a to-do that comes round again shows on its days ahead, and only the next can be done', async () => {
  const env = envWith(); await add(env, ada, { type: 'task', title: 'Water the plants', data: { due: T, repeat: { every: 'week' } } }); await add(env, ada, { type: 'task', title: 'Pill', data: { due: at(T, '21:00'), repeat: { every: 'day' } } });
  assert.deepEqual(await lines(env), ['to-do / Water the plants / Due today / [Done]', '21:00 / Pill / [Done]']); assert.deepEqual(await lines(env, plain, '2026-12-24'), ['to-do / Water the plants', '21:00 / Pill']); assert.deepEqual(await lines(env, plain, FRI), ['21:00 / Pill']);
  // (said on each of its days, and on nothing else: whoever would move one has all the rest to think of)
  await add(env, ada, { type: 'task', title: 'Post it', data: { due: T } }); assert.deepEqual((await days(env, plain)).days[0]!.moments.map((m) => [m.title, m.repeats]).sort(), [['Pill', true], ['Post it', undefined], ['Water the plants', true]]); assert.deepEqual((await days(env, plain, FRI)).days[0]!.moments.map((m) => m.repeats), [true]);
});
test('bills: the day before, the day, late, and paid, one time or every month', async () => {
  const env = envWith(), bill = (title: string, due: string, data = {}): NewItem => ({ type: 'money', title, data: { kind: 'bill', amount: -1200, currency: 'GBP', due, ...data } });
  await addAll(env, ada, [bill('Gas', T), bill('Phone', '2026-12-14'), bill('Ancient', '2026-11-01'), bill('Rent', FRI, { repeat: { every: 'month' }, amount: -90000 }), bill('Tax', '2027-01-31'), bill('Broadband', '2026-12-15', { paid: at(T, '07:00') }), { type: 'money', title: 'Films', data: { kind: 'subscription', amount: -799, currency: 'GBP', due: '2026-11-17', repeat: { every: 'month' } } }, { type: 'money', title: 'Corner shop', data: { kind: 'payment', amount: -300, currency: 'GBP', due: T } }]);
  assert.deepEqual(await lines(env), ['all-day / Films, £7.99 / Renews today', 'all-day / Broadband, £12 / Paid', 'to-do / Gas, £12 / Due today / [Mark paid]', 'to-do / Phone, £12 / Was due on 14 December / [Mark paid]', 'to-do / Rent, £900 / Due tomorrow / [Mark paid]']);
  assert.deepEqual(await lines(env, plain, '2027-01-17'), ['all-day / Films, £7.99 / Renews'], 'the day before is only worth saying today'); assert.deepEqual(await lines(env, plain, FRI), ['to-do / Rent, £900 / Due / [Mark paid]']); assert.deepEqual(await lines(env, plain, '2027-01-18'), ['all-day / Rent, £900 / Due']);
  const pay = (await days(env, plain)).days[0]!.moments.find((m) => m.title.startsWith('Rent'))!.actions[0]!, rent = await alter(env, ada, pay.params!.id!, pay.body as never) as Extract<Item, { type: 'money' }>; assert.equal(rent.data.due, '2027-01-18'); assert.equal(rent.data.paid, undefined);
});
test('money that’s to come in comes, and isn’t due or paid', async () => {
  const env = envWith(), comes = (title: string, due: string, data = {}): NewItem => ({ type: 'money', title, data: { kind: 'bill', amount: 5000, currency: 'GBP', due, ...data } });
  await addAll(env, ada, [comes('Refund', T), comes('Wages', FRI, { repeat: { every: 'month' } }), comes('Deposit', '2026-12-14'), comes('Prize', '2026-12-15', { paid: at(T, '07:00') })]);
  assert.deepEqual(await lines(env), ['all-day / Prize, £50 / Came', 'to-do / Deposit, £50 / Was due on 14 December / [It came]', 'to-do / Refund, £50 / Comes today / [It came]', 'to-do / Wages, £50 / Comes tomorrow / [It came]']); assert.deepEqual(await lines(env, plain, '2027-01-18'), ['all-day / Wages, £50 / Comes']);
});
test('a line that’s due, or coming in, has the day as well as the words, whatever its words are', async () => {
  const env = envWith(); await addAll(env, ada, [{ type: 'task', title: 'Form', data: { due: T, notes: 'Both sides' } }, { type: 'task', title: 'Shelf', data: {} }, { type: 'money', title: 'Gas', data: { kind: 'bill', amount: -1200, currency: 'GBP', due: '2026-12-14' } }, { type: 'money', title: 'Wages', data: { kind: 'bill', amount: 5000, currency: 'GBP', due: FRI } }]);
  assert.deepEqual((await days(env, plain)).days[0]!.moments.filter((m) => m.slot === 'to-do').map((m) => [m.title.split(',')[0], m.detail, m.due, m.comes]).sort((x, y) => String(x[0]).localeCompare(String(y[0]))), [['Form', 'Both sides', T, undefined], ['Gas', 'Was due on 14 December', '2026-12-14', undefined], ['Shelf', undefined, undefined, undefined], ['Wages', 'Comes tomorrow', undefined, FRI]]);
});
test('a bill for the 31st still means the 31st after February', async () => {
  const env = envWith(); let bill = await add(env, ada, { type: 'money', title: 'Rent', data: { kind: 'bill', amount: -90000, currency: 'GBP', due: '2027-01-31', repeat: { every: 'month' } } }) as Extract<Item, { type: 'money' }>; const due: string[] = [];
  for (let i = 0; i < 4; i++) { const on = bill.data.due!, a = (await days(env, plain, on, undefined, at(on, '08:00'))).days[0]!.moments[0]!.actions[0]!; bill = await alter(env, ada, bill.id, a.body as never) as typeof bill; due.push(bill.data.due!); }
  assert.deepEqual(due, ['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
});
test('birthdays once each, however many address books they’re in', async () => {
  const env = envWith(); await addAll(env, ada, [{ type: 'person', title: 'Maya', data: { birthday: '1986-12-17' } }, { type: 'person', title: 'maya', data: { birthday: '--12-17' } }, { type: 'person', title: 'Tom', data: { birthday: '--12-18' } }, { type: 'person', title: 'Leap', data: { birthday: '2004-02-29' } }]);
  assert.deepEqual(await lines(env), ['all-day / Maya’s birthday / Turns 40']); assert.deepEqual(await lines(env, plain, '2027-02-28'), ['all-day / Leap’s birthday / Turns 23']);
  await env.DB.prepare("INSERT INTO rules (account, id, mode) VALUES (?1, 'birthdays', 'quiet')").bind(ada.account).run(); assert.deepEqual(await lines(env), []);
});
test('a vote shows on each day it could be, until it’s settled', async () => {
  const env = envWith(); await shared(env, 'spc_club', 'Club', [[ada, 'owner'], [maya, 'edit'], [tom, 'view']]);
  const p = await add(env, ada, { type: 'event', title: 'Sunday ride', space: 'spc_club', data: { poll: { options: [{ id: 'a', starts: at(SUN, '08:00') }, { id: 'b', starts: at(SUN, '09:00') }] } } });
  assert.deepEqual(await lines(env, maya), ['to-do / Vote: Sunday ride / Sunday at 08:00 or 09:00 / Club calendar']);
  const d = JSON.parse((await env.DB.prepare('SELECT data FROM items WHERE id = ?1').bind(p.id).first<string>('data'))!); d.poll.options[0].yes = [maya.account, tom.account]; await env.DB.prepare('UPDATE items SET data = ?2 WHERE id = ?1').bind(p.id, JSON.stringify(d)).run();
  assert.deepEqual(await lines(env, maya), []); assert.deepEqual(await lines(env, maya, SUN), ['08:00 / Sunday ride? / One of 2 times to vote on. You and 1 other have said yes. / Club calendar / [I can’t] / [Settle on this]', '09:00 / Sunday ride? / One of 2 times to vote on. No one has said yes yet. / Club calendar / [I can]']);
  assert.deepEqual((await days(env, tom, SUN)).days[0]!.moments[0]!.actions.map((a) => a.label), ['I can’t'], 'someone who can only look can still vote, but not settle it');
});
test('a trip shows its days and its parts', async () => {
  const env = envWith(); await add(env, ada, { type: 'trip', title: 'Lisbon trip', allDay: FRI, allDayUntil: SUN, data: { place: 'Lisbon', parts: [{ id: 'p1', kind: 'flight', title: 'TP1339', starts: at(FRI, '07:40'), ends: at(FRI, '10:25'), from: 'Gatwick', to: 'Lisbon', reference: 'Q7XK2M' }, { id: 'p2', kind: 'stay', title: 'Casa Verde', starts: at(FRI, '15:00'), ends: at(SUN, '11:00') }] } });
  assert.deepEqual(await lines(env, plain, FRI), ['all-day / Lisbon trip / Day 1 of 3', '07:40 / TP1339 / Gatwick to Lisbon. Reference Q7XK2M.', '15:00 / Casa Verde / Until Sunday']); assert.deepEqual(await lines(env, plain, SAT), ['all-day / Lisbon trip / Day 2 of 3']); assert.deepEqual(await lines(env, plain, '2026-12-21'), []);
});
test('the same thing from two calendars is one line', async () => {
  const env = envWith(); await add(env, ada, event('Dentist', T, '09:30', '10:00'), { source: 'google', ref: 'g1', chip: 'Work' }); await add(env, ada, event('dentist ', T, '09:30', '10:00', { location: 'High Street' }), { source: 'icloud', ref: 'i1' }); await addAll(env, ada, [event('Walk', T, '11:00'), event('Walk', T, '11:00')]);
  assert.deepEqual(await lines(env), ['09:30 / dentist / High Street / iCloud', '11:00 / Walk', '11:00 / Walk']);
});
test('a calendar that’s one of several is named as a calendar, never by its id', async () => {
  const env = envWith(); await add(env, ada, event('Quiz night', T, '19:30', '22:00'), { source: 'calendar-link~0a1b2c3d', ref: 'q1' }); assert.deepEqual(await lines(env), ['19:30 / Quiz night / Calendar']);
});
test('nothing on a line is said twice: where it’s from, or when to leave', async () => {
  const env = envWith(), table = await add(env, ada, event('Table at The Mill', T, '13:00', '14:00', { location: 'Mill Lane' }), { source: 'mail', ref: 'm1', chip: 'From your mail' }), choir = await add(env, ada, event('Choir', T, '19:30', '21:00'));
  await alter(env, ada, table.id, { version: 1, data: { notes: 'For two' } }, { by: 'rule', title: 'From your mail' }); await alter(env, ada, choir.id, { version: 1, data: { leave: at(T, '19:05') } }, { by: 'rule', title: 'Set off at 19:05', text: 'It’s about 25 min from home.' });
  assert.deepEqual(await lines(env), ['13:00 / Table at The Mill / Mill Lane / From your mail / [Undo]', '19:30 / Choir / Set off at 19:05. It’s about 25 min from home. / [Undo]']);
});
test('only what someone may see: not another person’s day, nor a space they’ve left', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'view']]); await add(env, ada, event('Secret', T, '10:00')); await add(env, ada, { ...event('Shared', T, '11:00'), space: 'spc_home' }); await add(env, ada, { type: 'task', title: 'Shared job', space: 'spc_home', data: {} });
  assert.deepEqual(await lines(env, maya), ['11:00 / Shared / Ada added this / Home calendar', 'to-do / Shared job / Ada added this / Home'], 'someone who can only look is offered nothing they can’t do');
  assert.deepEqual(await lines(env, ada, T, undefined, 'me'), ['10:00 / Secret']); await assert.rejects(lines(env, tom, T, undefined, 'spc_home'), /That space isn’t here/);
  await env.DB.prepare("DELETE FROM members WHERE account = 'acc_maya'").run(); assert.deepEqual(await lines(env, maya), []);
});
test('a key that may see the day sees no money, messages or rides without being allowed them', async () => {
  const env = envWith(); await addAll(env, ada, [event('Dentist', T, '09:30'), { type: 'money', title: 'Gas', data: { kind: 'bill', amount: -1, currency: 'GBP', due: T } }, { type: 'activity', title: 'Ride', starts: at(T, '12:00'), data: { sport: 'ride', planned: true } }, { type: 'message', title: 'x', data: { kind: 'pigeon', thread: 't', from: 'Tom', lands: at(T, '14:00') } }]);
  const key = (...scopes: ('day:read' | 'money:read')[]): Actor => ({ ...plain, via: 'token', scopes }); assert.deepEqual((await lines(env, key('day:read'))).length, 1); assert.deepEqual((await lines(env, key('day:read', 'money:read'))).length, 2);
});
test('a line says what can be done about it: when to go, where, who with, and whether its times are this person’s to change', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const reed = await add(env, ada, { type: 'person', title: 'Tom Reed', data: {} });
  const dinner = await add(env, ada, event('Dinner', T, '19:00', '22:00', { leave: at(T, '18:35'), location: ' 12 Mill Lane ', people: [reed.id, 'itm_gone'] })); await add(env, ada, { type: 'activity', title: 'Spin', starts: at(T, '17:30'), data: { sport: 'ride', planned: true, indoor: true, minutes: 40 } });
  await add(env, ada, event('Choir', '2026-12-10', '20:00', '21:00', { repeat: { every: 'week', interval: 1 } })); await add(env, ada, { ...event('Dentist', T, '09:30', '10:00'), space: 'spc_home' }); await add(env, ada, { type: 'task', title: 'Pills', data: { due: at(T, '12:00') } });
  const on = Object.fromEntries((await days(env, plain)).days[0]!.moments.map((m) => [m.title, m])), some = (m?: Moment) => ({ leave: m?.leave, where: m?.where, with: m?.with, session: m?.session, yours: m?.yours }), none = { leave: undefined, where: undefined, with: undefined, session: undefined, yours: undefined };
  assert.deepEqual(some(on.Dinner), { ...none, leave: at(T, '18:35'), where: '12 Mill Lane', with: [{ id: reed.id, name: 'Tom' }], yours: dinner.version }); assert.deepEqual(some(on['Spin, 40 min']), { ...none, session: { sport: 'ride', indoor: true }, yours: 1 });
  assert.deepEqual(some(on.Choir), none, 'one of many isn’t changed from here'); assert.deepEqual(some(on.Dentist), none, 'nor is what’s shared'); assert.equal(on.Pills?.yours, 1);
});
test('the whole day’s weather comes with it', async () => {
  const env = envWith(); await add(env, ada, event('Dentist', T, '09:30')); await online((u) => u.pathname === '/v1/forecast' ? meteo('Europe/London', '2026-12-16', 5, { wet: [41, 42, 43] }) : undefined, async () => { const d = (await days(env, ada)).days[0]!.weather!.day!; assert.ok(d.high >= d.low); assert.ok(d.sky); if (d.sunrise && d.sunset) assert.ok(Date.parse(d.sunrise) < Date.parse(d.sunset)); });
});
test('hostile words stay words', async () => {
  const env = envWith(); await add(env, ada, event('<img src=x onerror=alert(1)>', T, '09:00', '10:00', { notes: '<script>steal()</script><p>Bring <b>shoes</b></p>' }), { source: 'google', ref: 'g', chip: '"><script>' });
  const m = (await days(env, plain)).days[0]!.moments[0]!; assert.equal(m.title, '<img src=x onerror=alert(1)>'); assert.equal(m.detail, 'Bring shoes');
});
test('one source down: the day says what’s missing, and shows the rest', async () => {
  const env = envWith(); await add(env, ada, event('Dentist', T, '09:30'));
  await online(() => undefined, async () => { const r = await days(env, ada); assert.equal(r.days[0]!.moments.length, 1); assert.equal(r.days[0]!.weather, null); assert.deepEqual(r.missing.map((m) => m.source), ['weather']); });
  const db = env.DB, broken = { ...env, DB: Object.assign(Object.create(db) as D1Database, { prepare: (s: string) => { if (s.includes("'pigeon'")) throw new Error('D1_ERROR: gone'); return db.prepare(s); } }) }, log = console.error; console.error = () => {};
  try { const r = await days(broken, plain); assert.equal(r.days[0]!.moments.length, 1); assert.deepEqual(r.missing, [{ source: 'messages', label: 'Pigeons', message: 'Pigeons couldn’t be read just now.' }]); } finally { console.error = log; }
  await env.DB.prepare("INSERT INTO items (id, type, title, space, owner, source, data, starts, seq, created, updated) VALUES ('itm_bad', 'event', 'Bad', ?1, ?1, 'outlook', '{\"repeat\":', ?2, 9, 1, 1)").bind(ada.account, Date.parse(at(T, '10:00'))).run().catch(() => {});
  const log2 = console.error; console.error = () => {}; try { const r = await days(env, plain); assert.deepEqual(r.days[0]!.moments.map((m) => m.title), ['Dentist']); assert.equal(r.missing[0]?.source, 'outlook'); } finally { console.error = log2; }
});
test('a day reads the same alone or in a run', async () => {
  const env = envWith(); await addAll(env, ada, [event('A', T, '22:00'), { type: 'event', title: 'B', starts: at(T, '23:00'), ends: at(SAT, '02:00'), data: {} }, event('C', '2026-11-01', '08:00', '09:00', { repeat: { every: 'day' } }), { type: 'task', title: 'D', data: { due: FRI } }, { type: 'money', title: 'E', data: { kind: 'bill', amount: -1, currency: 'GBP', due: SAT, repeat: { every: 'week' } } }]);
  const all = await days(env, plain, '2026-12-15', '2026-12-30'); for (const d of all.days) assert.deepEqual((await days(env, plain, d.date)).days[0], d, d.date);
});
test('the days are the person’s own: Lord Howe’s midnight isn’t London’s', async () => {
  const env = envWith(), zone = 'Australia/Lord_Howe', who = { ...plain, zone }; await add(env, ada, { type: 'event', title: 'Swim', starts: at('2026-10-04', '00:30', zone), ends: at('2026-10-04', '01:30', zone), data: {} });
  assert.deepEqual(await lines(env, who, '2026-10-04', '2026-10-01T00:00:00Z'), ['00:30 / Swim']); assert.deepEqual(await lines(env, who, '2026-10-03', '2026-10-01T00:00:00Z'), []);
});
test('day.get: its answer, and what it won’t do', async () => {
  const env = envWith(), c = tester('core', dayViews as unknown as Handlers<'core', Env>, env), today = dayAt('Europe/London', Date.now()); await add(env, ada, { type: 'task', title: 'Now', data: {} });
  const r = await c.ok(plain, 'day.get', { query: { from: today } }); assert.equal(r.days.length, 1); assert.equal(r.days[0]!.moments[0]!.title, 'Now'); assert.equal((await c.ok(plain, 'day.get', { query: { from: today, to: addDays(today, 7) } })).days.length, 7);
  await assert.rejects(c.ok(plain, 'day.get', { query: { from: today, to: today } }), /bad_request/); await assert.rejects(c.ok(plain, 'day.get', { query: { from: '2026-01-01', to: '2027-01-01' } }), /62 days or fewer/);
  void home;
});
test('a key that sees the day is shown no suggestion of a kind it wasn’t allowed', async () => {
  const env = envWith(), plan = (id: string, item: object) => env.DB.prepare("INSERT INTO plans (id, account, title, steps, state, by, created, updated) VALUES (?1, ?2, 'Found in your mail', ?3, 'proposed', 'rule', ?4, ?4)").bind(id, ada.account, JSON.stringify([{ id: 's1', do: 'create', say: 'x', item }]), Date.parse(at(T, '07:00'))).run();
  await plan('pln_1', { type: 'money', title: 'Water', data: { kind: 'bill', amount: 4200, currency: 'GBP', due: T } }); await plan('pln_2', { type: 'task', title: 'Ring the plumber', data: { due: T } });
  const seen = async (scopes: Actor['scopes']) => (await days(env, { ...plain, via: 'token', scopes })).days[0]!.moments.map((m) => m.title).sort();
  assert.deepEqual(await seen(['day:read']), ['Ring the plumber']); assert.deepEqual(await seen(['day:read', 'money:read']), ['Ring the plumber', 'Water']);
});
