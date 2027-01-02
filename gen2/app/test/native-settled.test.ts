// Settings' own pages, as the app has them: Notifications, You and Rules (../src/native/notices-paper.ts, you-paper.ts).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { noticesPaper, type NoticesIn } from '../src/native/notices-paper.ts';
import { rulesPaper, youPaper, type RulesIn, type YouIn } from '../src/native/you-paper.ts';
import { AWAY, CLOCK, OVER, isSettled, partOf, rowOf } from './native-settled-good.ts';

const phone = { id: 'dev_1', name: 'iPhone', here: true, state: 'ok', made: '2026-12-20T09:00:00Z', sent: '2027-01-01T18:00:00Z' }, mac = { id: 'dev_2', name: 'Mac', here: false, state: 'lost', made: '2026-12-24T09:00:00Z', sent: null };
const notices = (o: Partial<NoticesIn> = {}) => noticesPaper({ ...OVER, ...CLOCK, state: 'on', why: '', turning: '', canSettings: true, quiet: '22:00-07:00', morning: '07:15', older: false, ride: 'all', off_: [], mails: true, guest: false, chats: true, where: 'Home and Whitby', amounts: { on: false, ready: true, says: 'Off. The evening summary doesn’t say how your investments did.' }, devices: [phone, mac] as never, missed: [], whole: [], went: null, came: false, busy: '', ...o });
test('Notifications: here, when, what for, and sending one now', () => {
  const p = isSettled('/settings/notifications', notices(), 'set-notices'); assert.equal(rowOf(p, 'Quiet hours')?.end, '22:00 to 7:00'); assert.ok(rowOf(p, 'On this iPhone')?.turn?.on); assert.deepEqual((partOf(p, 'kinds') as { rows: { title: string }[] }).rows.map((r) => r.title), ['Messages', 'Mail', 'Weather', 'Rain and warnings', 'Money', 'Amounts in notifications', 'Fitness', 'Things you share']);
  assert.match(JSON.stringify(partOf(p, 'kinds')), /warnings come in quiet hours too/); const d = partOf(p, 'devices'); assert.ok(d?.k === 'set' && d.ends?.[0]?.label === 'Send me one now' && d.rows[1]!.act?.label === 'Remove' && !d.rows[0]!.act);
});
test('What didn’t come is first, a few of it, with a way to be rid of it', () => {
  const missed = Array.from({ length: 7 }, (_, i) => ({ id: `m${i}`, why: 'lost', title: `Bins out, ${i + 1}`, body: 'Black bin', at: '2027-01-02T07:00:00Z', url: '/day' })), p = isSettled('/settings/notifications', notices({ missed: missed as never }), 'set-notices-missed'); const first = p.parts[0]; assert.ok(first?.k === 'list' && first.rows.length === 5 && first.end?.label === 'Clear all 7'); assert.ok(JSON.stringify(p).includes('Show all 7'));
});
test('Turned off for this iPhone, nobody to tell, a guest, and no connection', () => {
  const off = isSettled('/settings/notifications', notices({ state: 'refused', why: 'Turned off for InFlite in this iPhone’s Settings. Allow them there, then come back.', quiet: '', morning: null, off_: ['weather', 'money'], devices: [] }), 'set-notices-none'); assert.equal(rowOf(off, 'On this iPhone')?.act?.label, 'Settings'); assert.equal(rowOf(off, 'Quiet hours')?.end, 'Off'); assert.equal(rowOf(off, 'Rain and warnings'), undefined); assert.ok(!JSON.stringify(off).includes('quiet hours too'));
  const guest = isSettled('/settings/notifications', notices({ guest: true, mails: false, amounts: null, chats: false, state: null, devices: null })); assert.equal(rowOf(guest, 'Fitness'), undefined); assert.equal(rowOf(guest, 'Mail'), undefined); assert.equal(rowOf(guest, 'On this iPhone')?.turn, undefined);
  const away = isSettled('/settings/notifications', notices({ ...AWAY, wrong: { message: 'That needs a passkey.', field: 'first' } })); assert.ok(partOf(away, 'needs')); assert.ok(rowOf(away, 'Mail')?.turn?.off); assert.match(JSON.stringify(partOf(away, 'wrong')), /Add a passkey/);
});
test('A test says how it went with each', () => { const p = isSettled('/settings/notifications', notices({ went: [{ id: 'dev_1', went: 'sent' }, { id: 'dev_2', went: 'gone' }], came: true })); assert.match(rowOf(p, 'iPhone')!.detail!, /It arrived here/); assert.match(rowOf(p, 'Mac')!.detail!, /stopped them/); });

const you = (o: Partial<YouIn> = {}) => youPaper({ ...OVER, account: 'acc_ada', name: 'Ada Lind', email: 'ada@example.com', home: 'Whitby', zone: 'Europe/London', zoneName: 'London, Europe', created: '2026-03-04T10:00:00Z', role: 'member', chats: true, now: CLOCK.now, today: CLOCK.today, ...o });
test('You: each thing opens, and a photo can only be taken away where there’s one', () => {
  const p = isSettled('/settings/you', you({ pic: 'pic:1' }), 'set-you'); assert.ok(partOf(p, 'without')); assert.match(rowOf(p, 'Time zone')!.detail!, /10:00 there/); assert.equal(rowOf(p, 'On InFlite since')?.end, '4 March 2026');
  const none = isSettled('/settings/you', you({ ...AWAY, name: 'Maximiliana Featherstonehaugh-Cholmondeley', home: null, email: 'None', role: 'owner' }), 'set-you-none'); assert.equal(partOf(none, 'without'), undefined); assert.equal(rowOf(none, 'Home')?.detail, 'Not said yet'); assert.ok(rowOf(none, 'Your name')?.off); assert.ok(!rowOf(none, 'Email')?.off, 'a code that’s been sent can be read with no connection');
});
const rules = (o: Partial<RulesIn> = {}) => rulesPaper({ ...OVER, ...CLOCK, chosen: {}, known: false, theirs: false, rules: [{ id: 'birthdays', label: 'Birthdays', detail: 'From the people you keep here.', mode: 'do', last: null }, { id: 'ride-weather', label: 'Rides and the weather', detail: 'A ride moves when rain is coming.', mode: 'suggest', last: '2027-01-01T08:00:00Z' }] as never, ...o });
test('Rules: each is one of three, and what’s just been chosen shows', () => {
  const p = isSettled('/settings/rules', rules(), 'set-rules'); assert.equal(rowOf(p, 'Birthdays')?.pick?.on, 'do'); assert.match(rowOf(p, 'Birthdays')!.detail!, /shown on the day/); assert.match(rowOf(p, 'Rides and the weather')!.detail!, /last did something/); assert.doesNotMatch(JSON.stringify(p), /older InFlite/);
  const q = isSettled('/settings/rules', rules({ chosen: { birthdays: 'quiet' }, theirs: true, off: true })); assert.equal(rowOf(q, 'Birthdays')?.pick?.on, 'quiet'); assert.ok(rowOf(q, 'Birthdays')?.pick?.off); assert.match(JSON.stringify(q), /older InFlite/);
});
