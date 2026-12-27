// What a list shows beside it, and an item said without saying anything twice.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Item } from '@inflite/contract';
import { nextOf, type View } from '../src/parts/days.ts'; import { factsOf, leadOf } from '../src/parts/facts.ts'; import { beside, besideNow, at, look, holdBeside, opensBeside, roomy, staysBeside } from '../src/router.ts';

type Line = View['moments'][number];
const line = (id: string, slot: Line['slot'], day: string, from = '', to = '', past = false) => ({ id, item: id, type: 'event', slot, title: id, source: 'inflite', space: 'me', actions: [], past, ...(from ? { at: `${day}T${from}:00Z`, until: `${day}T${to}:00Z` } : {}) }) as unknown as Line;
const day = (date: string, ...moments: Line[]) => ({ date, zone: 'UTC', moments }) as unknown as View, T = '2026-12-22', W = '2026-12-23', at_ = (t: string, d = T) => Date.parse(`${d}T${t}:00Z`), all = () => true;
test('beside a day is what’s on now, or else what’s next', () => {
  const days = [day(T, line('birthday', 'all-day', T), line('dentist', 'timed', T, '09:30', '10:00'), line('dinner', 'timed', T, '19:00', '21:30'), line('passport', 'to-do', T)), day(W, line('walk', 'timed', W, '08:00', '09:00'))], is = (t: string, f = all) => nextOf(days, T, T, at_(t), f)?.id;
  assert.equal(is('07:00'), 'dentist'); assert.equal(is('09:45'), 'dentist', 'it’s on'); assert.equal(is('10:00'), 'dinner'); assert.equal(is('20:00'), 'dinner'); assert.equal(is('22:00'), 'walk', 'tomorrow’s first, once today’s are over');
  assert.equal(is('22:00', ((m: Line) => m.id !== 'walk') as typeof all), 'birthday'); assert.equal(is('07:00', ((m: Line) => m.id === 'passport') as typeof all), 'passport'); assert.equal(is('07:00', (() => false) as typeof all), undefined);
  assert.equal(nextOf(days, W, T, at_('07:00'), all)?.id, 'walk', 'another day begins with its own'); assert.equal(nextOf(days, T, W, at_('12:00', W), all)?.id, 'dentist', 'and so does one that’s over'); assert.equal(nextOf([], T, T, at_('07:00'), all), undefined);
});
test('what’s beside a list isn’t an address: only a wide screen has it, and an open item takes its place', () => {
  at.value = look('/library'); beside.value = { of: '/library', href: '/item/itm_1' }; roomy.value = false; assert.equal(besideNow(), null); roomy.value = true; assert.equal(besideNow(), '/item/itm_1');
  at.value = look('/item/itm_2', '/library'); assert.equal(besideNow(), null); at.value = look('/people'); assert.equal(besideNow(), null, 'it was another list’s'); at.value = look('/weather'); beside.value = { of: '/weather', href: '/weather/map' }; assert.equal(besideNow(), null, 'an app has both columns'); at.value = look('/'); beside.value = { of: '/', href: '/item/itm_1' }; assert.equal(besideNow(), null, 'and so has today');
  assert.deepEqual(['/item/x', '/people/x', '/people/chat/x', '/note/x', '/mail/x', '/library/folder/x', '/ask/plan/x', '/space/x'].map(opensBeside), [true, true, true, true, true, false, false, false]);
});
test('what someone’s looking through stays, and an hour after they stop it follows the clock again', () => {
  const next = '/item/itm_2', in_ = () => true, stays = (mins: number, clock = true, still = in_) => staysBeside(beside.value, '/', next, still, clock, Date.now() + mins * 60e3); beside.value = { of: '/', href: '/item/itm_1', held: false }; assert.ok(!stays(0), 'nobody has touched it');
  holdBeside(); assert.ok(stays(0)); assert.ok(stays(59)); assert.ok(!stays(61)); assert.ok(!stays(0, true, () => false), 'it’s gone from the list'); assert.ok(stays(61, false), 'a list that doesn’t follow the clock');
  const held = beside.value; held.used = Date.now() - 50 * 60e3; assert.ok(!stays(15)); holdBeside(); assert.ok(stays(15), 'looked at again, it’s an hour from then'); assert.equal(beside.value, held);
});
test('an item’s page says its name and its time once', () => {
  const a = { zone: 'Europe/London', now: Date.parse('2026-12-22T08:00:00Z') }, base = { id: 'itm_1', space: 'me', owner: 'acc_1', source: 'gen1-fitness', sealed: false, links: [], version: 1, created: '', updated: '' }, item = (x: object) => ({ ...base, ...x }) as unknown as Item;
  for (const i of [
    item({ type: 'activity', title: 'Endurance ride', starts: '2026-12-22T17:30:00Z', data: { sport: 'ride', planned: true, minutes: 75, effort: 'Endurance' } }), item({ type: 'activity', title: 'Swim', starts: '2026-12-21T08:00:00Z', data: { sport: 'swim', planned: false, minutes: 40 } }),
    item({ type: 'activity', title: 'Morning loop', starts: '2026-12-20T08:00:00Z', data: { sport: 'ride', planned: false, minutes: 65, distance: 24800 } }), item({ type: 'event', title: 'Dentist', starts: '2026-12-22T09:30:00Z', ends: '2026-12-22T10:00:00Z', data: { location: 'Alder Dental' } }),
  ]) {
    const facts = factsOf(i, a).map((f) => f.text ?? f.ways?.map((w) => w.label).join() ?? ''), lead = leadOf(i, a), all = [lead, ...facts].join(' | '); assert.ok(!all.toLowerCase().includes(i.title.toLowerCase()), `${i.title}: ${all}`); const times = all.match(/\b(?:08:00|09:30|17:30)\b/g) ?? []; assert.equal(times.length, 1, all); assert.equal((all.match(/\b(?:75|40|65) min/g) ?? []).length, i.type === 'activity' ? 1 : 0, all);
  }
});
