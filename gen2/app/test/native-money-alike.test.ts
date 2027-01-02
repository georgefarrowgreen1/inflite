// What every page inside Money does alike (../src/native/money-alike.ts). Nobody and nothing in them is real.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { go, hiding, nothing, topOf } from '../src/native/money-alike.ts'; import { moneyPaper, type MoneyIn } from '../src/native/money-paper.ts'; import type { Page } from '../src/native/page-bits.ts'; import type { Part } from '../src/native/paper.ts'; import { isPaper } from './native-good.ts';

const page = (...parts: Part[]): Page => ({ title: 'Bills', look: 'plain', parts }), ids = (p: Page) => p.parts.map((x) => x.id);
test('what’s only about right says so small, over its figure', () => { assert.deepEqual(topOf({ value: 'About £48', text: 'a month' }), { id: 'top', k: 'purseTop', before: 'About', value: '£48', text: 'a month' }); assert.deepEqual(topOf({ value: '£48' }), { id: 'top', k: 'purseTop', value: '£48' }); });
test('hidden, no amount is left and everything still does what it did', () => {
  const p = hiding(page({ id: 'between', k: 'list', rows: [{ id: 'between:acc_1 GBP', title: 'Ada owes you £12.50', acts: [{ id: 'see:acc_1 GBP', label: 'See what it’s for' }], press: 'see:acc_1 GBP', end: '£12.50' }] })), row = (p.parts[0] as Extract<Part, { k: 'list' }>).rows[0]!;
  assert.deepEqual([row.press, row.acts![0]!.id, row.id, row.end, row.title], ['see:acc_1 GBP', 'see:acc_1 GBP', 'between:acc_1 GBP', '•••', 'Ada owes you •••']);
});
test('hidden, what’s being typed is still theirs to see, and what’s said over it isn’t', () => { const p = hiding(page({ id: 'cost', k: 'input', label: 'Was £20', value: '£25', holds: 'For example £40' } as Part)), i = p.parts[0] as Extract<Part, { k: 'input' }>; assert.deepEqual([i.label, i.value], ['Was •••', '£25']); });
test('the way to see them is before what’s done with it all, which stays at its foot', () => {
  const add: Part = { id: 'add', k: 'acts', acts: [go('add', 'Add a bill')] }, say: Part = { id: 's', k: 'say', text: '£40 to pay' }; assert.deepEqual(ids(hiding(page(say, add))), ['s', 'amounts', 'add']); assert.deepEqual(ids(hiding(page(say))), ['s', 'amounts']); assert.deepEqual(ids(hiding(page(say, add, { ...say, id: 't' }))), ['s', 'amounts', 'add', 't']);
  const none = page(nothing('No bills yet', 'Add one, and it’s in your day when it’s due.'), add); assert.equal(hiding(none), none);
});
const front = (o: Partial<MoneyIn> = {}) => moneyPaper({ at: '/money', opens: true, lines: true, glassy: true, whole: { value: '£2,400', land: { name: 'Investments', value: '£2,400' }, water: { name: 'Accounts', value: '£400' }, but: null, label: 'Over a year' }, asked: [], due: [{ id: 'itm_a', title: 'Northside Broadband', detail: 'Friday', amount: '£31', late: false }], few: 3, every: false, toPay: '£31', between: [{ id: 'acc_1 GBP', title: 'Ada owes you £12.50', detail: 'For Dinner' }], month: null, round: '', had: [{ id: 'x', its: 'itm_f', name: 'Fell Hundred', detail: '', value: '£2,400', href: '/money/held/itm_f' }], more: 0, earns: null, glances: [], empty: null, coming: null, guest: false, notes: [], ...o });
test('the front is hidden as its other pages are, and its lines have the faces they have there', () => {
  const p = hiding(front()); isPaper({ at: '/money', ...p }); assert.doesNotMatch(JSON.stringify(p), /£\s?\d/); assert.ok(ids(p).includes('amounts')); const rows = (id: string) => (front().parts.find((x) => x.id === id) as Extract<Part, { k: 'list' }>).rows; assert.deepEqual([rows('due')[0]!.face, rows('had')[0]!.face], [{ id: 'itm_a', name: 'Northside Broadband' }, { id: 'itm_f', name: 'Fell Hundred' }]);
  assert.equal((front({ lines: false }).parts.find((x) => x.id === 'due') as Extract<Part, { k: 'list' }>).rows[0]!.face, undefined);
});
