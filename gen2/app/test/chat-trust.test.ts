// Whose keys this person trusts. A key that isn't theirs is somebody in between, so nothing's ever sealed to one that nobody here has said yes to; and a warning when nothing's wrong is
// one people learn to ignore.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { NO_KEYS, shown, trust, trusts, type Held, type Keys } from '../src/chat/trust.ts';

const met = (keys: Keys, account: string, key: string) => trust.met(keys, { account, key }), of = (...all: [string, string][]) => all.reduce((k, [a, key]) => met(k, a, key).keys, NO_KEYS), held = (keys: Keys, lists: Held['lists'] = {}): Held => ({ keys, lists }), agreed = (keys: Keys, a: string, key: string) => trust.agreed(held(keys), a, key).keys;

test('the first key’s kept', () => {
  const first = met(NO_KEYS, 'acc_tom', 'K1'); assert.equal(first.is, 'new'); assert.deepEqual(first.keys.who, { acc_tom: { key: 'K1', old: [] } }); assert.deepEqual(NO_KEYS.who, {}, 'and what it was given is as it was');
  const again = met(first.keys, 'acc_tom', 'K1'); assert.deepEqual([again.is, again.keys === first.keys], ['same', true]); const other = met(first.keys, 'acc_tom', 'K2'); assert.deepEqual([other.is, other.keys === first.keys], ['changed', true], 'another isn’t taken by being shown');
  assert.equal(met(first.keys, 'toString', 'K9').is, 'new', 'only what’s been put there');
});
test('a changed key stops sending and still opens the old', () => {
  const keys = agreed(of(['acc_tom', 'K1']), 'acc_tom', 'K2'); assert.equal(met(keys, 'acc_tom', 'K2').is, 'same'); assert.deepEqual(trust.opens(keys, 'acc_tom', null), ['K2', 'K1']); assert.deepEqual(trust.opens(keys, 'acc_tom', 'K1'), ['K1', 'K2']); assert.equal(met(keys, 'acc_tom', 'K1').is, 'changed', 'the old one again is a change too');
  assert.deepEqual(trust.opens(of(['acc_tom', 'K1']), 'acc_tom', 'K2'), ['K1'], 'one that’s only been shown opens nothing'); assert.deepEqual(trust.opens(keys, 'acc_ada', 'K3'), []); assert.deepEqual(agreed(keys, 'acc_tom', 'K1').who.acc_tom, { key: 'K1', old: ['K2'], n: 2 });
  assert.equal(agreed(keys, 'acc_tom', 'K2'), keys); assert.deepEqual(trusts(keys, 'acc_maya', ['M1', 'M0']), { acc_tom: ['K2', 'K1'], acc_maya: ['M1', 'M0'] });
});
test('checking is about the key, and can be taken back', () => {
  const one = trust.checked(of(['acc_tom', 'K1']), 'acc_tom', true); assert.ok(trust.isChecked(one, 'acc_tom')); assert.ok(!trust.isChecked(agreed(one, 'acc_tom', 'K2'), 'acc_tom')); const off = trust.checked(one, 'acc_tom', false); assert.ok(!trust.isChecked(off, 'acc_tom')); assert.ok(trust.isChecked(trust.checked(off, 'acc_tom', true), 'acc_tom'));
  assert.equal(trust.checked(one, 'acc_tom', true), one); assert.equal(trust.checked(NO_KEYS, 'acc_tom', true), NO_KEYS, 'nobody there'); assert.ok(!trust.isChecked(NO_KEYS, 'acc_tom'));
});
test('two devices’ keys are put together without trusting something nobody checked', () => {
  const k1 = of(['acc_tom', 'K1']), k2 = agreed(k1, 'acc_tom', 'K2'), both = (a: Keys, b: Keys) => [trust.merged(a, b), trust.merged(b, a)].map((k) => k.who.acc_tom!);
  for (const t of both(k1, k2)) assert.deepEqual(t, { key: 'K2', old: ['K1'], n: 1 }, 'the later one is the one that was agreed to'); assert.deepEqual(Object.keys(trust.merged(of(['acc_tom', 'K1']), of(['acc_ada', 'A1'])).who).sort(), ['acc_ada', 'acc_tom']);
  // each met a different one first, and nobody's compared either
  for (const m of [trust.merged(k1, of(['acc_tom', 'K9'])), trust.merged(of(['acc_tom', 'K9']), k1)]) { for (const key of ['K1', 'K9']) assert.equal(met(m, 'acc_tom', key).is, 'changed', `${key} isn’t trusted until somebody says`); assert.deepEqual([...trust.opens(m, 'acc_tom', null)].sort(), ['K1', 'K9']); assert.ok(!trust.isChecked(trust.checked(m, 'acc_tom', true), 'acc_tom')); const said = agreed(m, 'acc_tom', 'K9'); assert.equal(met(said, 'acc_tom', 'K9').is, 'same'); for (const t of both(said, m)) assert.deepEqual([t.key, t.doubt], ['K9', undefined], 'and once they have, it’s settled on both'); }
  for (const t of both(trust.checked(k1, 'acc_tom', true), of(['acc_tom', 'K9']))) assert.deepEqual([t.key, t.checked, t.doubt], ['K1', 'K1', undefined], 'the one that was compared is right');
  // a check isn't carried to another key, and one that was taken back stays so
  for (const t of both(trust.checked(k1, 'acc_tom', true), k2)) assert.deepEqual([t.key, t.checked], ['K2', undefined]); const yes = trust.checked(k1, 'acc_tom', true), off = trust.checked(yes, 'acc_tom', false); for (const t of both(yes, off)) assert.equal(t.checked, undefined); for (const t of both(yes, k1)) assert.equal(t.checked, 'K1');
  for (const t of both(agreed(k2, 'acc_tom', 'K1'), k2)) assert.deepEqual([t.key, t.doubt], ['K1', undefined], 'there and back again is later still'); for (const t of both(k2, agreed(k1, 'acc_tom', 'K3'))) assert.equal(t.doubt, true, 'each agreed to another at once'); assert.equal(both(agreed(k2, 'acc_tom', 'K1'), { v: 1, who: { acc_tom: { key: 'K2', old: ['K1'] } } })[0]!.key, 'K1', 'one from before that was counted');
  const more = trust.merged({ ...k1, later: 1 } as never, k2) as unknown as { later: number }; assert.equal(more.later, 1, 'what this version doesn’t know is left alone');
});
test('putting two together gives the same whichever comes first, and once is enough', () => {
  let seed = 7; const pick = (n: number) => (seed = seed * 48271 % 2147483647) % n, start = of(['acc_tom', 'K1'], ['acc_ada', 'A1']);
  for (let i = 0; i < 400; i++) {
    const go = (k: Keys) => { for (let j = pick(4); j > 0; j--) { const who = ['acc_tom', 'acc_ada'][pick(2)]!; k = pick(2) ? agreed(k, who, `K${1 + pick(4)}`) : trust.checked(k, who, !!pick(2)); } return k; }, a = go(start), b = go(start), ab = trust.merged(a, b), ba = trust.merged(b, a);
    for (const who of ['acc_tom', 'acc_ada']) { const [x, y] = [ab.who[who]!, ba.who[who]!]; assert.deepEqual([x.key, x.checked, !!x.doubt, [...x.old].sort()], [y.key, y.checked, !!y.doubt, [...y.old].sort()]); const said = [a, b].map((k) => k.who[who]!.key); assert.ok(said.includes(x.key)); if (x.checked) assert.ok([a, b].some((k) => trust.isChecked(k, who) && k.who[who]!.key === x.key), 'checked by somebody'); }
    assert.deepEqual(trust.merged(ab, ab), ab); const next = trust.merged(ab, b); for (const who of ['acc_tom', 'acc_ada']) assert.deepEqual([next.who[who]!.key, !!next.who[who]!.doubt], [ab.who[who]!.key, !!ab.who[who]!.doubt], 'nor does it change its mind when it meets one of them again');
  }
});
test('my own key being wrong is said', () => { assert.ok(trust.mineIsRight('M1', 'M1')); assert.ok(!trust.mineIsRight('M1', 'M2')); assert.ok(trust.mineIsRight('M1', null), 'nobody’s been given any yet'); });
test('a friend who comes across with the same key is who they were, and with another it’s asked about', () => {
  const was = trust.checked(agreed(of(['old_9f', 'K0']), 'old_9f', 'K1'), 'old_9f', true), tom = { account: 'acc_tom', key: 'K1', gen1: '9f' }, s = shown(held(was), tom); assert.equal(s.is, 'same'); assert.deepEqual(s.held.keys.who, { acc_tom: { key: 'K1', old: ['K0'], checked: 'K1', n: 1 } }, 'what was checked still is'); assert.equal(shown(s.held, tom).held.keys, s.held.keys);
  const other = shown(held(was), { ...tom, key: 'K9' }); assert.equal(other.is, 'changed'); assert.ok(!trust.opens(other.held.keys, 'acc_tom', 'K9').includes('K9')); const yes = trust.agreed(other.held, 'acc_tom', 'K9'); assert.equal(shown(yes, { ...tom, key: 'K9' }).is, 'same'); assert.deepEqual(trust.opens(yes.keys, 'acc_tom', null), ['K9', 'K1', 'K0']);
  assert.deepEqual([shown(held(NO_KEYS), { ...tom, key: null }).is, shown(held(NO_KEYS), tom).is], [null, 'new']); assert.equal(shown(held(NO_KEYS), { account: 'old_9f', key: 'K1', gen1: '9f' }).held.keys.who.old_9f!.key, 'K1');
});
