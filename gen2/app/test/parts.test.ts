// The parts every screen shares, apart from how they look: words, kinds, rights, and what's sent when something's added or changed.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Item } from '@inflite/contract'; import { ItemPatch, NewItem } from '@inflite/contract';
import * as w from '../src/parts/words.ts'; import { detailOf, expiryName, glyphOf, hrefOf, kindOf, sourceOf, type Entry, type Space } from '../src/parts/kinds.ts'; import { copyOf, keptAs, mayEditIn, staysWith, whoIsIn, whoSees, whyNot, writable } from '../src/parts/rights.ts';
import { becauseSaid, entrySaid, saidOf, whenSaid } from '../src/parts/said.ts'; import { amountOf, begins, blank, bodyOf, check, draftOf, fromNowOn, endDay, newItemOf, oftenOf, onlyThis, ownItemOf, patchOf, repeatOf, type Draft } from '../src/parts/draft.ts';

const L = 'Europe/London', today = '2026-12-21', now = Date.parse('2026-12-21T13:05:00Z'), a = { zone: L, now };
const item = (x: object) => ({ id: 'itm_1', title: 'Dinner', space: 'me', owner: 'acc_m', source: 'inflite', sealed: false, links: [], version: 3, created: '2026-12-01T00:00:00Z', updated: '2026-12-01T00:00:00Z', data: {}, ...x }) as unknown as Item;

test('days are said as someone would say them, on the person’s own clocks', () => {
  assert.deepEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-26', '2027-01-02', '2027-12-26'].map((d) => w.dayName(d, today)), ['Yesterday', 'Today', 'Tomorrow', 'Saturday 26 December', 'Saturday 2 January', 'Sunday 26 December 2027']);
  assert.deepEqual(['2026-12-21', '2026-12-26', '2026-12-28', '2026-12-18'].map((d) => w.dayShort(d, today)), ['today', 'Saturday', '28 December', '18 December']);
  assert.equal(w.dayAt('Pacific/Auckland', '2026-12-26T12:00:00Z'), '2026-12-27'); assert.equal(w.dayAt('America/New_York', '2026-12-26T03:00:00Z'), '2026-12-25'); assert.equal(w.timeAt('Asia/Kolkata', '2026-12-26T12:00:00Z'), '17:30'); assert.equal(w.zoneOr('Nowhere/Here', undefined, 'Europe/Lisbon'), 'Europe/Lisbon'); assert.equal(w.zoneOr(null), L);
  assert.equal(w.daysName('2026-12-18', '2026-12-20', today), '18 to 20 December'); assert.equal(w.daysName('2026-12-30', '2027-01-02', today), '30 December to 2 January');
  assert.deepEqual([-10, 30, 300, 4 * 3600, 30 * 3600, 9 * 86400].map((s) => w.ago(now - s * 1000, now, L)), ['Just now', 'Just now', '5 min ago', '09:05', 'Yesterday', '12 December']);
});
test('a day keeps its capital in a sentence, unless it’s only today, tomorrow or yesterday', () => {
  assert.deepEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-29', '2026-12-31'].map((d) => w.within(w.dayName(d, today))), ['yesterday', 'today', 'tomorrow', 'Tuesday 29 December', 'Thursday 31 December']);
  assert.deepEqual(['2026-12-22T09:00:00Z', '2026-12-31T09:00:00Z'].map((starts) => w.within(w.whenName({ starts }, L, today))), ['tomorrow, 09:00', 'Thursday 31 December, 09:00']); assert.deepEqual([10, 300, 30 * 3600, 9 * 86400].map((s) => w.within(w.ago(now - s * 1000, now, L))), ['just now', '5 min ago', 'yesterday', '12 December']);
});
test('a day the clocks change keeps its times', () => {
  assert.equal(w.instantOn(L, '2027-03-28', '09:00'), '2027-03-28T08:00:00.000Z'); assert.equal(w.instantOn(L, '2027-03-27', '09:00'), '2027-03-27T09:00:00.000Z');
  assert.equal(w.instantOn(L, '2027-03-28', '01:30'), '2027-03-28T01:30:00.000Z', 'a time that’s skipped is as long after'); assert.equal(w.instantOn(L, '2026-10-25', '01:30'), '2026-10-25T00:30:00.000Z', 'one that comes twice is the first');
  for (const z of [L, 'Pacific/Auckland', 'America/St_Johns', 'Asia/Kathmandu']) for (const t of ['00:00', '09:15', '23:59']) assert.equal(w.timeAt(z, w.instantOn(z, '2026-12-26', t)), t, z);
});
test('when something is, whole', () => {
  const at = (starts: string, ends?: string) => w.whenName({ starts, ends }, L, today);
  assert.equal(at('2026-12-26T09:00:00Z', '2026-12-26T12:00:00Z'), 'Saturday 26 December, 09:00 to 12:00'); assert.equal(at('2026-12-31T22:00:00Z', '2027-01-01T01:00:00Z'), 'Thursday 31 December, 22:00 to 01:00 the next day'); assert.equal(at('2026-12-21T19:00:00Z'), 'Today, 19:00'); assert.equal(at('2026-12-26T09:00:00Z', '2026-12-29T12:00:00Z'), 'Saturday 26 December, 09:00 to 12:00 on 29 December');
  assert.equal(w.whenName({ allDay: '2026-12-26' }, L, today), 'Saturday 26 December'); assert.equal(w.whenName({ allDay: '2026-12-26', allDayUntil: '2026-12-28' }, L, today), '26 to 28 December'); assert.equal(w.whenName({}, L, today), '');
});
test('amounts', () => {
  assert.deepEqual([75, 60, 180, 150, 45, 0].map(w.lengthName), ['75 min', '1 hour', '3 hours', '2 h 30 min', '45 min', '0 min']); assert.deepEqual([48000, 9500, 62000, 900].map((m) => w.distance(m)), ['48 km', '9.5 km', '62 km', '0.9 km']); assert.equal(w.height(1610), '1,610 m');
  assert.deepEqual([w.money(-4210, 'GBP'), w.money(1200, 'GBP'), w.money(-500, 'JPY'), w.money(-4210, 'EUR', { sign: true }), w.money(4210, 'GBP', { sign: true }), w.money(100, 'nope')], ['£42.10', '£12', '¥500', '−€42.10', '+£42.10', '1.00 nop']);
  assert.deepEqual([1, 900, 1200, 2_400_000, 48_000_000].map(w.sizeName), ['1 byte', '900 bytes', '1.2 KB', '2.4 MB', '48 MB']); assert.equal(w.listOf(['Maya', 'Tom', 'Ada']), 'Maya, Tom and Ada'); assert.equal(w.degrees(-3.2), '−3°'); assert.equal(w.count(1200, 'mile'), '1,200 miles');
});
test('repeats, reminders and birthdays in words', () => {
  const r = (x: object, first = '2026-12-31') => w.repeatName({ interval: 1, ...x } as never, first, today);
  assert.equal(r({ every: 'week', on: [4, 2] }), 'Every Tuesday and Thursday'); assert.equal(r({ every: 'week', on: [1, 2, 3, 4, 5], until: '2027-03-03' }), 'Every weekday until 3 March'); assert.equal(r({ every: 'week', interval: 2 }), 'Every 2 weeks'); assert.equal(r({ every: 'month' }), 'Every month on the 31st, or the last day'); assert.equal(r({ every: 'month' }, '2026-12-22'), 'Every month on the 22nd'); assert.equal(r({ every: 'year', count: 3 }), 'Every year on 31 December, 3 times');
  assert.deepEqual([0, 10, 60, 1440, 2880, 10080].map(w.beforeName), ['At the time', '10 minutes before', '1 hour before', 'The day before', '2 days before', '1 week before']); assert.equal(w.birthdayName('--03-04'), '4 March'); assert.equal(w.birthdayName('1990-12-01'), '1 December');
});

test('everything has a kind, a glyph and somewhere it opens', () => {
  const doc = (kind: string) => item({ type: 'document', data: { kind } });
  assert.deepEqual(['note', 'list', 'file', 'folder', 'route'].map((k) => hrefOf(doc(k))), ['/note/itm_1', '/list/itm_1', '/file/itm_1', '/library/folder/itm_1', '/fitness/routes/itm_1']);
  const row = { id: 'itm_1', type: 'document' as const }; assert.deepEqual([kindOf({ ...row, kind: 'note' }), kindOf({ ...row, kind: 'list', end: '3 left' }), kindOf({ id: 'per_1', type: 'person', kind: 'business' }), kindOf(row)], ['note', 'list', 'business', 'document']); assert.equal(hrefOf(row), '/item/itm_1', 'which knows where to send it');
  assert.equal(hrefOf({ id: 'per_1', type: 'person' }), '/people/per_1'); assert.equal(hrefOf({ id: 'itm_1', type: 'trip' }), '/trip/itm_1'); assert.equal(hrefOf(item({ type: 'message', data: { kind: 'mail', thread: 'a/b' } })), '/people/mail/a%2Fb');
  assert.deepEqual(['holding', 'watch', 'bill'].map((kind) => hrefOf({ id: 'itm_1', type: 'money', kind })), ['/money/held/itm_1', '/money/held/itm_1', '/item/itm_1']);
  assert.equal(hrefOf({ id: 'itm_1@2026-12-26', item: 'itm_1', type: 'event' }), '/item/itm_1?on=2026-12-26'); assert.equal(hrefOf({ id: 'itm_1@2026-12-26#x', item: 'itm_1', type: 'trip' }), '/trip/itm_1'); assert.equal(hrefOf({ id: 'pln_1', type: 'task' }), '/ask/plan/pln_1'); assert.equal(glyphOf({ id: 'x', type: 'money', data: { kind: 'subscription' } }), 'repeat');
  assert.equal(sourceOf(item({ type: 'event', space: 'spc_h' }), [{ id: 'spc_h', name: 'Home' }]), 'Home calendar'); assert.equal(sourceOf(item({ type: 'event' })), undefined); assert.equal(sourceOf(item({ type: 'task', source: 'google-drive' })), 'Google drive'); assert.equal(sourceOf(item({ type: 'event', source: 'calendar-link~0a1b2c3d' })), 'Calendar'); assert.equal(sourceOf(item({ type: 'activity' })), 'Fitness');
});
test('the line under each thing', () => {
  const says = (x: object) => detailOf(item(x), L, now);
  assert.equal(says({ type: 'event', starts: '2026-12-26T19:00:00Z', data: { location: 'The Oak' } }), 'Saturday 26 December, 19:00, The Oak'); assert.equal(says({ type: 'task', data: { due: '2026-12-22' } }), 'Due tomorrow'); assert.equal(says({ type: 'task', data: { due: '2026-12-20' } }), 'Was due yesterday'); assert.equal(says({ type: 'money', data: { kind: 'bill', amount: -4210, currency: 'GBP', due: '2026-12-22' } }), '£42.10, due tomorrow');
  assert.equal(says({ type: 'document', data: { kind: 'route', distance: 48000, climb: 610 } }), '48 km, 610 m climbing'); assert.equal(says({ type: 'document', data: { kind: 'list', checks: [{ done: true }, { done: false }] } }), '1 of 2 done'); assert.equal(says({ type: 'document', sealed: true, data: { kind: 'note', sealed: 'x' } }), 'Only your devices can open this');
  assert.equal(says({ type: 'trip', allDay: '2027-02-12', allDayUntil: '2027-02-15', data: { parts: [] } }), '12 to 15 February'); assert.equal(expiryName('2026-12-01', today), 'Expired on 1 December');
});

const space = (id: string, role: Space['role'], names: string[], kind: Space['kind'] = 'household') => ({ id, name: id === 'spc_h' ? 'Home' : 'Ride club', kind, role, version: 1, created: '2026-01-01T00:00:00Z', members: names.map((name) => ({ account: `acc_${name[0]!.toLowerCase()}`, name, role: 'edit' as const, joined: '2026-01-01T00:00:00Z' })) }) satisfies Space;
test('who can see it, and who may change it', () => {
  const all = [space('spc_h', 'owner', ['Maya Okafor', 'Tom Reyes']), space('spc_c', 'view', ['Maya', 'Ada', 'Tom', 'Uma', 'Vic'], 'group')];
  assert.equal(whoSees('spc_h', all, 'acc_m'), 'You and Tom'); assert.equal(whoSees('spc_c', all, 'acc_m'), 'You and 4 others in Ride club'); assert.equal(whoSees('me', all, 'acc_m'), 'Only you');
  assert.equal(whyNot({ space: 'spc_h' }, all), null); assert.match(whyNot({ space: 'spc_c' }, all)!, /look at what’s in Ride club/); assert.match(whyNot({ space: 'me', readonly: true }, all)!, /can’t be changed here/); assert.equal(mayEditIn('spc_new', all), false, 'not until it’s known'); assert.deepEqual(writable(all).map((s) => s.id), ['spc_h']);
  assert.match(keptAs({ space: 'me', sealed: true }, all, 'acc_m'), /^Sealed/); assert.equal(keptAs({ space: 'spc_h' }, all, 'acc_m'), 'Shared. You and Tom can see it.');
});
test('two with the same first name are told apart wherever a space names them', () => {
  const s = space('spc_h', 'edit', ['Maya Okafor', 'Tom Reyes']), sam = (account: string, name: string, joined = '2026-01-01T00:00:00Z') => ({ account, name, role: 'edit' as const, joined }), two = [{ ...s, members: [...s.members, sam('acc_1', 'Sam Lee'), sam('acc_2', 'Sam Ito')] }], same = [{ ...s, members: [s.members[0]!, sam('acc_1', 'Sam Lee', '2026-03-01T00:00:00Z'), sam('acc_2', 'Sam Lee')] }];
  assert.equal(whoSees('spc_h', two, 'acc_m'), 'You, Tom, Sam Lee and Sam Ito'); assert.equal(whoIsIn(two[0]!, 'acc_m'), 'Household. You, Tom, Sam Lee and Sam Ito'); assert.equal(whoIsIn(s, 'acc_m'), 'Household. You and Tom'); assert.equal(staysWith({ space: 'spc_h', owner: 'acc_2' }, 'me', two, 'acc_m'), 'Sam Ito added this, so only they can take it out of Home.');
  assert.equal(whoSees('spc_h', same, 'acc_m'), 'You, Sam Lee, who joined in March and Sam Lee, who joined in January'); assert.equal(staysWith({ space: 'spc_h', owner: 'acc_1' }, 'me', same, 'acc_m'), 'Sam Lee, who joined in March, added this, so only they can take it out of Home.');
});
test('a thing stays with whoever added it, and that’s said before anyone presses anything', () => {
  const all = [space('spc_h', 'edit', ['Maya Okafor', 'Tom Reyes']), { ...space('spc_c', 'edit', ['Maya', 'Ada'], 'group') }], toms = { space: 'spc_h', owner: 'acc_t' };
  assert.equal(staysWith(toms, 'me', all, 'acc_m'), 'Tom added this, so only they can take it out of Home.'); assert.equal(staysWith(toms, 'me', all, 'acc_t'), null); assert.equal(staysWith(toms, 'spc_c', all, 'acc_m'), 'Tom added this and isn’t in Ride club, so it stays in Home.'); assert.equal(staysWith(toms, 'spc_h', all, 'acc_m'), null);
  assert.equal(staysWith({ space: 'spc_h', owner: 'acc_m' }, 'spc_c', all, 'acc_m'), null); assert.equal(staysWith({ space: 'me', owner: 'acc_m' }, 'spc_c', all, 'acc_m'), null); const run = [{ ...all[0]!, members: [{ ...all[0]!.members[0]!, role: 'owner' as const }] }]; assert.equal(staysWith({ space: 'spc_h', owner: 'acc_gone' }, 'me', run, 'acc_m'), null, 'what someone who’s left had added is whoever runs it’s');
  const copy = copyOf(item({ type: 'task', title: 'Bins', space: 'spc_h', data: { due: '2026-12-22', list: 'itm_9', notes: 'Green' } }), 'me')!; assert.deepEqual(copy, { type: 'task', title: 'Bins', space: 'me', data: { due: '2026-12-22', notes: 'Green' } }); assert.ok(NewItem.safeParse(copy).success); assert.equal(copyOf(item({ type: 'document', data: { kind: 'file' } }), 'me'), null);
});
test('receipts and reasons', () => {
  assert.equal(saidOf({ kind: 'move', label: 'Move to 12:30' }, 'Ride'), 'Moved to 12:30'); assert.equal(saidOf({ kind: 'done', label: 'Done', route: 'items.change' }, 'Call Nan'), '“Call Nan” is done'); assert.equal(saidOf({ kind: 'undo', label: 'Undo', route: 'journal.undo' }, 'Ride'), 'Put back');
  assert.equal(becauseSaid({ title: 'Moved from Sunday', text: 'Sunday is windy all day', by: 'rule', at: '2026-12-21T06:30:00Z', undo: true }, L, now), 'Sunday is windy all day. A rule of yours did this at 06:30.'); assert.equal(whenSaid('2026-12-20T06:30:00Z', L, now), 'yesterday at 06:30'); assert.equal(becauseSaid({ title: 'Tom added this', by: 'member', at: '2026-12-21T06:30:00Z', undo: true }, L, now), 'At 06:30.'); assert.equal(whenSaid('2026-12-03T06:30:00Z', L, now), 'on 3 December at 06:30');
  const e = { id: 'jrn_1', at: '2026-12-21T13:00:00Z', by: 'member', who: 'Tom', why: 'Rain from 17:00', say: 'Moved', space: 'me', undo: 'can' } as Entry; assert.equal(entrySaid(e, L, now), 'Tom, 5 min ago. Rain from 17:00.'); assert.equal(entrySaid({ ...e, by: 'you', why: undefined, at: '2026-12-21T06:30:00Z' }, L, now), 'You, at 06:30.'); assert.equal(entrySaid({ ...e, by: 'ask', who: 'Tom' }, L, now), 'Ask, approved by Tom, 5 min ago. Rain from 17:00.');
});

const sent = (d: Draft) => { const x = newItemOf(d); NewItem.parse(x); return x; };
test('what’s typed is what’s sent, and the contract takes all of it', () => {
  const e = blank('event', a, { title: ' Dinner ', day: '2026-12-26', from: '19:00' }); assert.deepEqual([e.from, e.to], ['19:00', '20:00']); assert.deepEqual(sent(e), { type: 'event', title: 'Dinner', space: 'me', starts: '2026-12-26T19:00:00.000Z', ends: '2026-12-26T20:00:00.000Z', data: { zone: L, location: undefined, notes: undefined, repeat: undefined, alerts: undefined, people: undefined } });
  assert.equal(blank('event', a).from, '14:00', 'the next whole hour'); assert.equal(blank('event', { zone: L, now: Date.parse('2026-12-21T23:30:00Z') }).to, '00:00', 'an hour, into tomorrow'); assert.equal(blank('event', a, { day: '2026-12-26' }).from, '09:00');
  const late = { ...e, from: '22:00', to: '01:00' }; assert.equal(endDay(late), '2026-12-27'); assert.equal((sent(late) as { ends: string }).ends, '2026-12-27T01:00:00.000Z'); assert.deepEqual(check(late), {});
  const days = sent({ ...e, allDay: true, until: '2026-12-28' }) as { allDay: string; allDayUntil: string; starts?: string }; assert.deepEqual([days.allDay, days.allDayUntil, days.starts], ['2026-12-26', '2026-12-28', undefined]);
  const vote = { ...e, space: 'spc_c', vote: true, times: [{ id: 't1', day: '2026-12-27', from: '08:00' }, { id: 't2', day: '2026-12-27', from: '09:00' }] }; assert.equal((sent(vote) as { data: { poll: { options: unknown[] } } }).data.poll.options.length, 2); assert.ok(check({ ...vote, times: vote.times.slice(0, 1) }).times); assert.ok(check({ ...vote, times: [vote.times[0]!, { ...vote.times[0]!, id: 't2' }] }).times);
  const todo = blank('todo', a, { title: 'Book a table', day: '2026-12-22', alerts: [1440] }); assert.deepEqual((sent(todo) as { data: object }).data, { due: '2026-12-22', notes: undefined, repeat: undefined, alert: '2026-12-21T09:00:00.000Z' }); assert.equal((sent({ ...todo, from: '10:30', alerts: [] }) as { data: { due: string } }).data.due, '2026-12-22T10:30:00.000Z');
  assert.deepEqual((sent(blank('bill', a, { title: 'Water', amount: '£1,042.1', day: '2026-12-22' })) as { data: object }).data, { kind: 'bill', amount: -104210, currency: 'GBP', due: '2026-12-22', payee: 'Water', repeat: undefined });
  assert.deepEqual((sent(blank('person', a, { title: 'Nan', birthDay: '4', birthMonth: '3', email: 'nan@post.example, n@work.example' })) as { data: { birthday: string; emails: string[] } }).data.birthday, '--03-04'); assert.equal((sent(blank('list', a, { title: 'Shopping', lines: 'Milk\n\n lamp oil \nStamps' })) as { data: { checks: { text: string }[] } }).data.checks.map((c) => c.text).join(), 'Milk,lamp oil,Stamps');
  sent(blank('note', a, { title: 'Boiler' })); sent(blank('trip', a, { title: 'Lisbon', day: '2027-02-12', until: '2027-02-15', place: 'Lisbon' })); sent(blank('place', a, { title: 'The Oak', at: { lat: 51.2, lon: -0.3 } }));
});
test('what’s wrong is said where it’s wrong', () => {
  for (const kind of ['event', 'todo', 'note', 'list', 'place', 'person', 'bill', 'trip'] as const) assert.match(check(blank(kind, a)).title ?? '', /^(Say|Give|What’s|Where are)/, `${kind}: more than its label says`);
  const e = blank('event', a, { title: 'x' }); assert.ok(check({ ...e, day: '' }).day); assert.ok(check({ ...e, day: '2026-02-30' }).day); assert.ok(check({ ...e, from: '' }).from); assert.ok(check({ ...e, allDay: true, until: '2026-12-01' }).until);
  assert.ok(check(blank('place', a, { title: 'x' })).at); assert.ok(check(blank('person', a, { title: 'x', email: 'nope' })).email); assert.ok(check(blank('person', a, { title: 'x', birthDay: '31', birthMonth: '2' })).birthday); assert.deepEqual(check(blank('person', a, { title: 'x', birthDay: '29', birthMonth: '2' })), {}); assert.ok(check(blank('todo', a, { title: 'x', repeat: { every: 'day', interval: 1 } })).day);
  assert.deepEqual(['10k', '1.5k', '42p', '42 pence', '1e3', '12 or 30', '12 30', '1 250', '1 250 000', '42 GBP', '42 pounds', 'US$42', '12.50 £'].map((s) => amountOf(s, 'GBP')), [null, null, null, null, null, null, null, 125000, 125000000, 4200, 4200, 4200, 1250]);
  assert.deepEqual(['42.10', '1,250', '£42', '.5', '42.105', '-3', 'lots', '1,2', ''].map((s) => amountOf(s, 'GBP')), [4210, 125000, 4200, 50, null, null, null, null, null]); assert.equal(amountOf('500', 'JPY'), 500); assert.equal(amountOf('5.0', 'JPY'), null);
});
test('changing something sends only what changed', () => {
  const event = item({ type: 'event', starts: '2026-12-26T19:00:00Z', ends: '2026-12-26T21:30:00Z', data: { location: 'The Oak', people: ['per_1'], leave: '2026-12-26T18:35:00Z', zone: L, except: [] } }), d = draftOf(event, a), patch = (x: Partial<Draft>) => { const p = patchOf(d, { ...d, ...x }); if (p) ItemPatch.parse({ version: 1, ...p }); return p; };
  assert.equal(patch({}), null); assert.deepEqual(patch({ title: 'Supper' }), { title: 'Supper' }); assert.deepEqual(patch({ place: '' }), { data: { location: null } }); assert.deepEqual(patch(begins(d, { from: '18:00' })), { starts: '2026-12-26T18:00:00.000Z', ends: '2026-12-26T20:30:00.000Z' }, 'as long as it was'); assert.deepEqual(patch({ allDay: true }), { starts: null, ends: null, allDay: '2026-12-26', allDayUntil: null });
  const bill = draftOf(item({ type: 'money', title: 'Water', data: { kind: 'bill', amount: -4210, currency: 'GBP', due: '2026-12-22', payee: 'Water' } }), a); assert.equal(bill.amount, '42.10'); assert.deepEqual(patchOf(bill, { ...bill, amount: '50' }), { data: { amount: -5000 } });
  const todo = draftOf(item({ type: 'task', data: { due: '2026-12-22T10:30:00Z', alert: '2026-12-22T09:30:00Z' } }), a); assert.deepEqual([todo.from, todo.alerts], ['10:30', [60]]); assert.deepEqual(patchOf(todo, { ...todo, day: '2026-12-23' })?.data, { due: '2026-12-23T10:30:00.000Z', alert: '2026-12-23T09:30:00.000Z' }, 'the reminder goes with it');
  const trip = draftOf(item({ type: 'trip', starts: '2027-02-12T07:00:00Z', ends: '2027-02-15T20:00:00Z', data: { parts: [] } }), a); assert.deepEqual([trip.day, trip.until], ['2027-02-12', '2027-02-15']); assert.throws(() => draftOf(item({ type: 'activity', data: { sport: 'ride' } }), a));
  const list = draftOf(item({ type: 'document', data: { kind: 'list', checks: [{ id: 'a', text: 'Milk', done: true }] } }), a); assert.deepEqual(patchOf(list, { ...list, title: 'Shop' }), { title: 'Shop' }, 'never what’s on it');
});
test('a bill put to another day is for its own again next time, or for the new one from now on, and it’s asked only when it could be either', () => {
  const on = (repeat: object, due: string, to: string) => { const d = draftOf(item({ type: 'money', title: 'Rent', data: { kind: 'bill', amount: -90000, currency: 'GBP', due, repeat } }), a); return fromNowOn(d, { ...d, day: to }); }, first = { every: 'month', interval: 1, day: 1 };
  assert.deepEqual(on(first, '2027-02-01', '2027-02-03'), { every: 'month', interval: 1 }); assert.deepEqual(on(first, '2027-02-03', '2027-02-02'), { every: 'month', interval: 1 }, 'put off, and not by as much'); assert.deepEqual(on({ ...first, day: 31 }, '2027-02-28', '2027-03-02'), { every: 'month', interval: 1 }); assert.deepEqual(on({ every: 'year', day: 25 }, '2026-12-25', '2026-12-28'), { every: 'year' });
  for (const [r, due, to] of [[first, '2027-02-01', '2027-02-01'], [first, '2027-02-03', '2027-02-01'], [{ ...first, day: 31 }, '2027-02-20', '2027-02-28'], [{ ...first, day: 15 }, '2027-02-15', '2027-02-10'], [first, '2027-02-01', '2027-01-29'], [{ every: 'year', day: 25 }, '2026-12-25', '2027-06-10'], [{ every: 'week' }, '2027-02-01', '2027-02-03'], [{ every: 'month' }, '2027-02-01', '2027-02-03'], [first, '2027-02-01', '']] as const) assert.equal(on(r, due, to), null, `${due} to ${to}`);
});
test('repeats are chosen simply, and a cleverer one is kept', () => {
  assert.deepEqual([null, { every: 'day', interval: 1 }, { every: 'week', interval: 1, on: [6] }, { every: 'week', interval: 1, on: [1, 2, 3, 4, 5] }, { every: 'week', interval: 2 }, { every: 'week', interval: 1, on: [2, 4] }, { every: 'month', interval: 3 }, { every: 'day', interval: 1, count: 4 }].map((r) => oftenOf(r as never, '2026-12-26')), ['no', 'day', 'week', 'weekdays', 'fortnight', 'own', 'own', 'own']);
  const clever = { every: 'week' as const, interval: 1, on: [2, 4], until: '2027-03-01' }; assert.equal(repeatOf('own', clever), clever); assert.deepEqual(repeatOf('month', clever), { every: 'month', interval: 1, until: '2027-03-01' }); assert.equal(repeatOf('no', clever), null);
});
test('one time of a repeat becomes an event of its own', () => {
  const e = item({ type: 'event', title: 'Yoga', starts: '2027-03-22T18:00:00Z', ends: '2027-03-22T19:00:00Z', data: { zone: L, repeat: { every: 'week', interval: 1 }, except: ['2027-04-05T17:00:00Z'], leave: '2027-03-22T17:40:00Z' } }) as Extract<Item, { type: 'event' }>, { item: one, except } = onlyThis(e, '2027-03-29', a);
  assert.deepEqual([one.starts, one.ends, one.data.leave, one.data.series, one.data.repeat], ['2027-03-29T17:00:00.000Z', '2027-03-29T18:00:00.000Z', '2027-03-29T16:40:00.000Z', 'itm_1', undefined], 'still at six once the clocks have changed'); assert.deepEqual(except, ['2027-04-05T17:00:00Z', '2027-03-29T17:00:00.000Z']);
  const d = draftOf(one, a), made = ownItemOf(one, d, { ...d, title: 'Yoga, outside', place: 'The park' }); NewItem.parse(made); assert.deepEqual([made.title, made.type === 'event' && made.data.location, made.type === 'event' && made.data.series], ['Yoga, outside', 'The park', 'itm_1']);
  assert.equal(onlyThis(item({ type: 'event', allDay: '2026-12-21', data: { repeat: { every: 'year', interval: 1 } } }) as typeof e, '2027-12-21', a).except[0], '2027-12-21T00:00:00.000Z');
});
test('what’s typed in a note is words, never markup', () => { assert.equal(bodyOf('Call <b>Tom</b> & "Ada"\nthen\n\n<img src=x onerror=alert(1)>'), '<p>Call &lt;b&gt;Tom&lt;/b&gt; &amp; &quot;Ada&quot;<br>then</p><p>&lt;img src=x onerror=alert(1)&gt;</p>'); });
