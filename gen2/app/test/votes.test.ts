// Who a vote an assistant wrote could be put to, and what's said of that before anybody's asked.
import test from 'node:test'; import assert from 'node:assert/strict';
import type { Space } from '../src/parts/kinds.ts'; import type { Plan } from '../src/screens/ask/records.ts';
import { gone } from '../src/screens/ask/leave-out.ts'; import { earlier } from '../src/screens/ask/together.ts'; import { asked, hears, isVote, meant, whom } from '../src/screens/ask/votes.ts';

const who = (account: string, name: string) => ({ account, name, role: 'edit' as const, joined: '2026-01-01T00:00:00Z' }), maya = who('acc_maya', 'Maya Hill'), tom = who('acc_tom', 'Tom Hall'), ada = who('acc_ada', 'Ada'), many = Array.from({ length: 11 }, (_, i) => who(`acc_${i}`, `Person${i} X`));
const space = (id: string, name: string, members: ReturnType<typeof who>[], o: Partial<Space> = {}): Space => ({ id, name, kind: 'group', role: 'edit', members, version: 1, created: '2026-01-01T00:00:00Z', ...o }) as Space;
const all = [space('me', 'Yours', [maya], { kind: 'private', role: 'owner' }), space('spc_home', 'Home', [maya, tom, ada]), space('spc_club', 'Sunday club', [maya, ...many]), space('spc_two', 'Us', [maya, tom]), space('spc_look', 'Street', [maya, ada], { role: 'view' }), space('spc_one', 'Empty', [maya])];
const plan = (o: object = {}, step: object = {}): Plan => ({ id: 'pln_a', title: 'x', state: 'proposed', steps: [{ id: '1', do: 'create', say: '', item: { type: 'event', title: 'Lunch', data: { poll: { options: [{ id: '1', starts: '2027-01-02T12:30:00Z' }, { id: '2', starts: '2027-01-03T12:30:00Z', ends: '2027-01-03T14:00:00Z' }] } }, ...o }, ...step }], results: [], journal: [], was: [], created: '2026-12-30T00:00:00Z', by: 'app', from: { id: 'app_1', name: 'Claude' } }) as unknown as Plan;

test('only where they may add, and somebody else is', () => assert.deepEqual(whom(all, 'acc_maya').map((x) => [x.id, x.detail, x.others]), [['spc_home', 'Tom and Ada', 'Tom and Ada'], ['spc_club', '11 people', '11 people'], ['spc_two', 'Just the two of you', 'Tom']]));
test('it’s ticked where everyone it named is, with the fewest besides', () => {
  for (const [named, to] of [[['Tom'], 'spc_two'], [['tom hall'], 'spc_two'], [['Tom', 'Ada'], 'spc_home'], [['Ada'], 'spc_home'], [['Zebedee'], ''], [['Tom', 'Zebedee'], ''], [[], ''], [['Maya'], ''], [['Person3'], 'spc_club']] as [string[], string][]) assert.equal(meant(named, all, 'acc_maya'), to, named.join());
});
test('what it’ll hear is said, and only what’s so', () => {
  const [home, , two] = whom(all, 'acc_maya'); assert.equal(hears('Claude', home, false), 'Claude can’t see this space. It’s told only how many can come to each time, and never who.'); assert.equal(hears('Claude', two, false), 'Claude can’t see this space. It’s told only how many can come to each time, and never who. With only two of you, that shows who.');
  for (const sees of [true, null]) assert.equal(hears('Claude', home, sees), 'Claude is told only how many can come to each time, and never who.'); assert.equal(hears('Claude', undefined, null), 'Claude is told only how many can come to each time, and never who.');
});
test('a vote by itself, its times and who it’s for', () => {
  assert.equal(isVote(plan()), true); assert.equal(isVote(plan({ data: {} })), false); assert.equal(isVote({ steps: [...plan().steps, ...plan().steps] }), false); assert.equal(isVote({ steps: [{ id: '1', do: 'settle', say: '', target: 'pln_a', args: { option: '1' } }] }), false);
  assert.deepEqual(asked(plan({}, { args: { who: ['Tom', 3] } }), { zone: 'Europe/London', today: '2026-12-30', now: Date.parse('2026-12-30T09:00:00Z') }), { title: 'Lunch', times: ['Saturday 2 January, 12:30', 'Sunday 3 January, 12:30 to 14:00'], gone: 0, space: 'me', who: ['Tom'] });
  for (const [now, gone] of [['2027-01-02T12:29:00Z', 0], ['2027-01-02T12:30:00Z', 1], ['2027-01-04T09:00:00Z', 2]] as const) assert.equal(asked(plan(), { zone: 'Europe/London', today: '2027-01-02', now: Date.parse(now) }).gone, gone, now);
});
test('one with anything in it that page doesn’t show isn’t given that page', () => {
  const { poll } = (plan().steps[0]!.item as { data: { poll: object } }).data; for (const o of [{ data: { poll, notes: 'x' } }, { data: { poll, location: 'x' } }, { data: { poll, zone: 'Asia/Tokyo' } }, { links: ['itm_a'] }, { starts: '2027-01-02T12:30:00Z' }, { allDay: '2027-01-02' }, { sealed: true }]) assert.equal(isVote(plan(o)), false, JSON.stringify(o)); assert.equal(isVote(plan({ space: 'spc_home', links: [], sealed: false, data: { poll, notes: undefined } })), true);
});
test('it’s never ticked beside something else that waits', () => { const other = { ...plan({ data: {} }), id: 'pln_b' }, vote = { ...plan(), id: 'pln_c' }; assert.deepEqual(earlier([plan(), other, vote], plan()).map((p) => p.id), ['pln_b']); });
test('it’s over with the last of its times, and settling with the one it’s for', () => {
  const c = (now: string) => ({ now: Date.parse(now), zone: 'Europe/London', today: now.slice(0, 10) }) as never, made = Date.parse('2026-12-30T00:00:00Z'), vote = plan().steps[0]!, settle = { id: '1', do: 'settle', say: '', target: 'pln_a', args: { option: '1', starts: '2027-01-02T12:30:00Z' } } as never;
  assert.deepEqual([gone(vote, made, c('2027-01-02T13:00:00Z')), gone(vote, made, c('2027-01-03T14:00:00Z')), gone(settle, made, c('2027-01-02T12:00:00Z')), gone(settle, made, c('2027-01-02T12:30:00Z'))], [false, true, false, true]);
});
