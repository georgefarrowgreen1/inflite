// Their numbers as the app has them (../src/native/numbers-paper.ts), and the made-up ones the app's own tests draw: `node --test` with WRITE=1 writes them. Nobody in them is real.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import type { NumberEntry } from '@inflite/contract';
import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts';
import { changeSaid, numbersPaper, type Asked } from '../src/native/numbers-paper.ts'; import type { Part } from '../src/native/paper.ts'; import type { Known } from '../src/screens/fitness/numbers-said.ts';
const TODAY = '2026-12-30', e = (what: NumberEntry['what'], day: string, value: number, how: NumberEntry['how'] = 'you'): NumberEntry => ({ what, day, value, how });
const of: Known = { entries: [e('ftp', '2026-02-02', 231), e('ftp', '2026-05-11', 240), e('ftp', '2026-08-20', 248), e('ftp', '2026-11-14', 255), e('heart', '2026-10-04', 168, 'seen'), e('max', '2026-08-12', 186), e('weight', '2026-12-01', 71.5), e('rest', '2026-12-10', 48)], zones: { power: [0, 141, 194, 232, 268, 306, 383], heart: [0, 136, 151, 158, 168], run: null }, suggest: { what: 'ftp', value: 262, say: 'Your rides say you could hold about 262 watts now.' } as Known['suggest'] };
const paper = (o: Partial<Asked> = {}) => numbersPaper({ of, waits: [], suggest: null, using: false, zoned: null, zonesLate: false, today: TODAY, notes: [], ...o }), part = <K extends Part['k']>(p: { parts: Part[] }, k: K) => p.parts.find((x) => x.k === k) as Extract<Part, { k: K }>;
test('the one that matters most is large, with what it was before it', () => {
  const p = paper(), h = part(p, 'hold'); isPaper({ at: '/fitness/numbers', ...p }); assert.deepEqual([h.label, h.value, h.unit, h.change, h.press], ['What you can hold for an hour', '255', 'watts', { text: 'Up 7 since November', way: 'up' }, 'change:ftp']); assert.deepEqual(h.was.map((x) => x.value), ['231', '240', '248', '255']);
  assert.deepEqual(part(p, 'smalls').items.slice(0, 2).map((x) => [x.value, x.label]), [['3.6', 'watts a kilo'], ['168', 'threshold heart']]);
});
test('every zone’s here, the hardest first, as the web’s own table says it', () => {
  const b = part(paper(), 'bands'); assert.deepEqual(b.rows.map((r) => [r.name, r.value, r.heart]).slice(-4), [['Threshold', '232 to 267', '158'], ['Tempo', '194 to 231', '151'], ['Endurance', '141 to 193', '136'], ['Recovery', 'Up to 140', undefined]]); assert.deepEqual([b.rows.length, b.rows[0]!.value, b.rows[0]!.part, b.choose!.on], [7, '383 and over', 1, 'power']);
  const h = part(paper({ zoned: 'heart' }), 'bands'); assert.equal(h.rows.length, 5); assert.equal(h.detail, 'beats a minute');
});
test('a pace that’s quicker is up, and one that’s never changed says since when', () => {
  assert.deepEqual(changeSaid([e('run', '2026-03-01', 280), e('run', '2026-12-05', 268)], 'run', TODAY), { text: 'Quicker since 5 December, from 4:40', way: 'up' }); assert.deepEqual(changeSaid([e('ftp', '2025-11-01', 200)], 'ftp', TODAY), { text: 'The same since November 2025' }); assert.deepEqual(changeSaid([e('ftp', '2026-11-01', 200), e('ftp', TODAY, 190)], 'ftp', TODAY), { text: 'Down 10 today', way: 'down' });
});
test('one that’s waiting to go is laid over, what’s suggested can be used or not, and what’s missing can be added', () => {
  const p = paper({ waits: [{ what: 'weight', day: TODAY, value: 70 } as never], suggest: of.suggest, zonesLate: true }); isPaper({ at: '/fitness/numbers', ...p }, true); const w = part(p, 'smalls').items.find((x) => x.id === 'weight')!; assert.deepEqual([w.value, w.waits], ['70', true]); assert.deepEqual(part(p, 'note').acts!.map((a) => a.id), ['use', 'notnow']); assert.ok(p.parts.some((x) => x.id === 'late')); assert.deepEqual(part(p, 'list').rows.map((r) => r.press), ['change:run', 'change:swim', 'change:height']);
  assert.equal(p.acts![0]!.acts!.length, 8); const none = paper({ of: { entries: [e('weight', TODAY, 70)], zones: { power: null, heart: null, run: null }, suggest: null } }); isPaper({ at: '/fitness/numbers', ...none }); assert.equal(part(none, 'hold').label, 'Weight'); assert.equal(part(none, 'bands'), undefined);
});
test('the made-up ones the app draws', () => { fixture('numbers', { at: '/fitness/numbers', ...paper() }); });
