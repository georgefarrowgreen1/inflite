// What this page does for the iPhone app's widgets and the buttons on its notifications.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { signal } from '@preact/signals';
import { doActs, type NoticeAct } from '../src/native/acts.ts'; import { shapeOf, trainingOf, weeksOf } from '../src/native/training.ts';

const ZONE = 'Europe/London', item = (id: string, day: string, x: object = {}, title = 'Long ride') => ({ id, type: 'activity', title, space: 'me', version: 1, allDay: day, data: { sport: 'ride', planned: true, minutes: 60, ...x } });
const session = (id: string, day: string, steps: object[], x: object = {}) => ({ id, day, starts: null, sport: 'ride', workout: { id: 'long-out', sport: 'ride', kind: 'long', name: 'Long ride', about: '', steps }, is: { minutes: 180, load: 120, intensity: .7, hard: false }, state: 'planned', activity: null, ...x });
const STEPS = [{ kind: 'warm', secs: 600, from: .4, to: .6 }, { kind: 'work', secs: 1200, from: .9, to: .9 }, { kind: 'cool', secs: 600, from: .5, to: .4 }];
type Week = Parameters<typeof trainingOf>[0][number]; const week = (from: string, days: Record<string, { planned?: object[]; done?: object[]; sessions?: object[] }>) => ({ from, days: Object.entries(days).map(([date, d]) => ({ date, planned: [], done: [], sessions: [], ...d })) }) as unknown as Week;

test('the week, as the widget draws it', () => {
  const w = week('2026-12-21', { '2026-12-21': { done: [item('itm_a', '2026-12-21', { planned: undefined, minutes: 45 }, 'Commute')] }, '2026-12-23': { planned: [item('itm_b', '2026-12-23', { distance: 68000 })], sessions: [session('itm_b', '2026-12-23', STEPS)] } });
  const t = trainingOf([w], ZONE, '2026-12-22'); assert.equal(t.days.length, 7); assert.deepEqual(t.days[0], { date: '2026-12-21', planned: 1, done: 1, minutes: 45 }); assert.deepEqual(t.days[2], { date: '2026-12-23', planned: 1, done: 0, minutes: 180 });
  const [next, ...rest] = t.next; assert.deepEqual(rest, []); assert.equal(next!.title, 'Long ride'); assert.equal(next!.detail, '68 km, 3 hours'); assert.equal(next!.start, '/fitness/record?session=itm_b'); assert.equal(next!.page, '/fitness/session/itm_b');
  assert.equal(next!.shape.length, 40); assert.equal(Math.max(...next!.shape), 1); assert.ok(next!.shape.every((x) => x >= 0 && x <= 1)); assert.deepEqual(shapeOf(undefined), []);
});
test('next week’s only asked for once this one has nothing left', async () => {
  const asked: string[] = [], ahead = week('2026-12-21', { '2026-12-27': { planned: [item('itm_b', '2026-12-27')] } }), empty = week('2026-12-21', {}), later = week('2026-12-28', { '2026-12-29': { planned: [item('itm_c', '2026-12-29')] } }), get = (first: Week) => async (from: string) => { asked.push(from); return from === '2026-12-21' ? first : later; }, now = Date.parse('2026-12-24T12:00:00Z');
  assert.deepEqual((await weeksOf(get(ahead), ZONE, now)).next.map((n) => n.id), ['itm_b']); assert.deepEqual(asked, ['2026-12-21']);
  const t = await weeksOf(get(empty), ZONE, now); assert.deepEqual(t.next.map((n) => n.id), ['itm_c']); assert.equal(t.days.length, 14); assert.deepEqual(asked, ['2026-12-21', '2026-12-21', '2026-12-28']);
});
test('what’s pressed on a notification is done once, and kept when InFlite can’t be reached', async () => {
  const asks = signal<{ id: string; dir: 'in' | 'out'; account?: string }[]>([]), did: unknown[] = []; let away = false;
  const chat = { asks, read: async (c: string, upto: number) => { did.push(['read', c, upto]); }, answer: async (id: string, yes: boolean) => { if (away) throw Object.assign(new Error('offline'), { code: 'offline' }); did.push([id, yes]); return yes ? 'cht_new' : undefined; } };
  const act = (id: string, is: NoticeAct['is'], of: string): NoticeAct => ({ id, is, of, at: '2026-12-21T09:00:00Z' });
  assert.deepEqual(await doActs([act('1', 'read', 'cht_1')], chat), { done: ['1'] }); assert.deepEqual(did, [['read', 'cht_1', Date.parse('2026-12-21T09:00:00Z')]]);
  // (they'd asked since this device last heard; and one this person asked is no answer to it)
  did.length = 0; setTimeout(() => { asks.value = [{ id: 'ask_out', dir: 'out', account: 'acc_tom' }, { id: 'ask_1', dir: 'in', account: 'acc_tom' }]; }, 5); assert.deepEqual(await doActs([act('2', 'yes', 'acc_tom')], chat, 500), { done: ['2'], open: 'cht_new' }); assert.deepEqual(did, [['ask_1', true]]);
  assert.deepEqual(await doActs([act('3', 'no', 'acc_tom')], chat, 500), { done: ['3'] }); assert.deepEqual(did.at(-1), ['ask_1', false]);
  assert.deepEqual(await doActs([act('4', 'yes', 'acc_amir')], chat, 10), { done: ['4'] }, 'answered somewhere else'); away = true; assert.deepEqual(await doActs([act('5', 'yes', 'acc_tom')], chat, 500), { done: [] });
});
