// A company that isn't theirs, or that they only follow, as the app has it (../src/native/invest-paper.ts). Made-up ones.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts'; import { ask, base, company, holding, line, story } from './native-invest-made.ts';
import { inkOf, investPaper, letterOf, type InvestIn } from '../src/native/invest-paper.ts'; import type { Part } from '../src/native/paper.ts';

const c = company({ symbol: 'HBF.L', name: 'Harbour Foods', price: 8.42, change: -.1, percent: -1.17, day: { low: 8.38, high: 8.56 }, year: { low: 7.1, high: 10.55 }, dividend: { year: .345, each: .12, last: '2026-10-09' } }), news = { offered: true, stories: [story('Fish fingers, but not as you know them', 'Market Day', '2026-12-29T09:00:00.000Z', 2)] };
const made = (o: Partial<InvestIn> = {}) => investPaper({ ...base, symbol: 'HBF.L', name: 'Harbour Foods', every: [], c, line: line(9.6, 8.42, 1.2, 4), news, kept: '', ...o }), part = <K extends Part['k']>(ps: Part[], id: string, k: K) => { const x = ps.find((y) => y.id === id); return x?.k === k ? x as Extract<Part, { k: K }> : undefined; };

test('its price is at the top, with what today did, and it says they don’t own any', () => {
  const p = made(), s = part(p.parts, 'stock', 'stock')!; fixture('company', { at: '/money/company', ...p }); assert.deepEqual([s.letter, s.detail, s.big, s.beside, s.each, s.more], ['H', 'You don’t own any', '£8.42', { text: 'Down 10p today, 1.2%', tone: 'down' }, undefined, 'Priced at 14:18']); assert.equal(p.acts, undefined);
  assert.deepEqual(part(p.parts, 'begin', 'acts')!.acts.map((a) => [a.id, a.kind]), [['own', undefined], ['follow', 'go']]); assert.equal(part(p.parts, 'news', 'list')!.end, undefined); assert.ok(!p.parts.some((x) => ['mine', 'trades', 'trade', 'alert', 'kept'].includes(x.id)));
});
test('where it sits this year, what it is, and what it pays', () => {
  const p = made().parts, [year, day] = part(p, 'sits', 'sits')!.rows; assert.deepEqual([year!.low, year!.high, year!.at, day!.label], ['£7.10, lowest', 'highest, £10.55', .383, 'A day']); const a = part(p, 'about', 'about')!; assert.deepEqual([a.name, a.code, a.text, a.items], ['Share, London', 'HBF.L', undefined, [{ value: '4.1%', label: 'paid out a year' }, { value: '34.5p', label: 'a share, over a year' }]]); assert.deepEqual(part(p, 'pays', 'list')!.rows.map((r) => r.id), ['pays:last']);
  assert.match(part(made({ c: { ...c, kind: 'fund', dividend: null } }).parts, 'about', 'about')!.text!, /^A fund holds/); assert.equal(part(made({ c: { ...c, year: null } }).parts, 'sits', 'sits'), undefined);
});
test('one they follow can have an alert, be bought and be let go; an index can’t be owned', () => {
  const item = holding({ kind: 'watch', symbol: 'HBF.L', units: undefined, each: undefined, trades: undefined }, { id: 'itm_hbf', title: 'Harbour Foods' }), p = made({ item, ask: { ...ask, label: 'Stop following' }, kept: 'Private. Only you can see it.' }); assert.deepEqual(part(p.parts, 'begin', 'acts')!.acts.map((a) => a.id), ['own']); assert.deepEqual(p.acts![0]!.acts!.map((a) => a.label), ['Share with a space', 'Its history', 'Stop following']); assert.equal(part(p.parts, 'alert', 'list')!.rows[0]!.title, 'No alert on it'); isPaper({ at: '/money/held/itm_hbf', ...p });
  assert.deepEqual(part(made({ c: { ...c, kind: 'index' } }).parts, 'begin', 'acts')!.acts.map((a) => a.id), ['follow']);
});
test('each has a letter and a colour that’s always the same', () => { assert.equal(letterOf('  “éclair”'), 'É'); assert.equal(letterOf('…'), '?'); for (const s of ['NLE.L', 'HBF.L', '']) { assert.equal(inkOf(s), inkOf(s)); assert.ok(inkOf(s) >= 0 && inkOf(s) < 6); } });
