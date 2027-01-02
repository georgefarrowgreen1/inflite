// The three numbers that are asked for once, a question at a time, in the app from 14 on (../src/native/deep-numbers.ts). Written with WRITE=1.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts'; import { isDeep } from './native-deep-good.ts';
import { BEGIN, firstPaper, toldFirst, type First, type Press } from '../src/native/deep-numbers.ts'; import { wrongIn } from '../src/screens/fitness/numbers-said.ts'; import type { Paper } from '../src/native/paper.ts'; import type { AskOne } from '../src/native/parts-deep.ts';
const made = (s: First = BEGIN, o: { busy?: boolean; error?: string | null } = {}) => { const got = firstPaper({ s, busy: false, error: null, ...o }), p: Paper = { at: '/fitness/numbers', ...got.paper }; isPaper(p); isDeep(p); assert.equal(p.parts.length, 1); return { ...got, p, ask: p.parts[0] as unknown as AskOne & { id: string } }; };
const press = (s: First, p: Press | undefined, v = '') => { assert.ok(p); const r = toldFirst(s, p, v); assert.ok(r); return r; };

test('whether they know it is asked first, and one who doesn’t isn’t asked what it is', () => {
  const a = made(); assert.deepEqual([a.ask.id, a.ask.step, a.ask.of], ['knows', 1, 3]); assert.equal(a.ask.next.off, true, 'there’s nothing to say yes to yet'); assert.equal(a.ask.back, undefined); const no = press(BEGIN, a.does.knows, 'no'), n = made(no.s); assert.match(n.ask.sum!, /InFlite finds it in your rides with power, and asks before it uses it/); assert.equal(n.ask.next.off, undefined); const w = press(no.s, n.does.next); assert.equal(made(w.s).ask.id, 'weight'); assert.deepEqual([made(w.s).ask.step, made(w.s).ask.of], [2, 3]);
  const yes = press(BEGIN, a.does.knows, 'yes'); assert.equal(made(press(yes.s, made(yes.s).does.next).s).ask.id, 'ftp'); assert.equal(made(yes.s).ask.of, 4);
});
test('each has a wheel of what it can be, and what’s in front of them is what Next says yes to', () => {
  const at = (q: First['q']): First => ({ ...BEGIN, q, knows: true }); for (const q of ['ftp', 'weight', 'max'] as const) { const a = made(at(q)).ask.answer; assert.ok(a.is === 'wheel'); if (a.is === 'wheel') { for (const i of [a.items[0]!, a.items.at(-1)!]) assert.equal(wrongIn(q, i.id), null, `${q} ${i.id}`); assert.ok(a.items.some((i) => i.id === a.on)); } }
  const f = at('ftp'), n = press(f, made(f).does.next); assert.equal(n.s.v.ftp, '200'); assert.equal(n.s.q, 'weight'); assert.equal(press(f, made(f).does.ftp, '251').s.v.ftp, '251'); assert.equal(toldFirst(f, { told: 'ftp' }, '9'), null); assert.equal(press(at('weight'), made(at('weight')).does.weight, '68.5').s.v.weight, '68.5');
});
test('one that isn’t known is left, and the last keeps them', () => {
  const s: First = { q: 'max', knows: false, v: { ftp: '', weight: '70', max: '' } }, a = made(s); assert.equal(a.ask.next.label, 'Save'); assert.equal(a.ask.skip!.label, 'I don’t know'); const k = press(s, a.does.skip); assert.equal(k.keep, true); assert.deepEqual(k.s.v, { ftp: '', weight: '70', max: '' }); assert.equal(press(s, a.does.next).s.v.max, '185'); assert.equal(press(s, a.does.next).keep, true); assert.equal(press({ ...s, q: 'weight' }, made({ ...s, q: 'weight' }).does.skip).s.v.weight, ''); assert.equal(press(s, a.does.back).s.q, 'weight');
  // (one who knew it, and then said no, doesn't have it kept)
  assert.equal(press({ q: 'knows', knows: true, v: { ftp: '251', weight: '', max: '' } }, { told: 'knows' }, 'no').s.v.ftp, '');
});
test('while it’s kept, and when it couldn’t be', () => { const s: First = { ...BEGIN, q: 'max' }; assert.deepEqual([made(s, { busy: true }).ask.next.label, made(s, { busy: true }).ask.next.off], ['Saving', true]); assert.equal(made(s, { error: 'InFlite took too long.' }).ask.sum, 'InFlite took too long.'); });
test('the made-up ones the app draws', () => { fixture('deep-numbers-first', made().p); fixture('deep-numbers-weight', made({ ...BEGIN, q: 'weight', knows: false }).p); });
