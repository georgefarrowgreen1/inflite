// What people are called where several have the same name. Everyone here is invented.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { tellApart, withName } from '../src/parts/apart.ts';
const who = (account: string, name: string, joined = '2026-01-10') => ({ account, name, joined: `${joined}T12:00:00.000Z` }), names = (...a: Parameters<typeof tellApart>) => Object.fromEntries(tellApart(...a));

test('a first name does, until somebody else has it', () => {
  assert.deepEqual(names([who('a', 'Maya Okafor'), who('b', 'Tom Reyes')]), { a: 'Maya', b: 'Tom' });
  assert.deepEqual(names([who('a', 'Sam Lee'), who('b', 'Sam Hart'), who('c', 'Tom Reyes')]), { a: 'Sam Lee', b: 'Sam Hart', c: 'Tom' }); assert.deepEqual(names([who('a', 'Zoë Lee'), who('b', 'Zoe Hart')]), { a: 'Zoë Lee', b: 'Zoe Hart' }, 'an accent doesn’t tell them apart when it’s said');
  assert.deepEqual(names([who('a', 'Sam'), who('b', 'Sam Lee')]), { a: 'Sam', b: 'Sam Lee' }); assert.deepEqual(names([who('a', 'Sam Lee'), who('a', 'Sam Lee', '2026-03-01')]), { a: 'Sam' }, 'someone in two spaces is one person'); assert.deepEqual(names([]), {});
});
test('two with the very same name go by what you call them, and then by when they joined', () => {
  const two = [who('a', 'Sam Lee', '2026-03-04'), who('b', 'Sam Lee', '2026-05-20')];
  assert.deepEqual(names(two, [{ account: 'a', name: 'Sam from work' }, { account: 'b', name: 'Sam Lee' }]), { a: 'Sam from work', b: 'Sam Lee, who joined in May' }); assert.deepEqual(names(two, [{ account: 'a', name: 'sam  LEE' }, { name: 'Sam next door' }]), { a: 'Sam Lee, who joined in March', b: 'Sam Lee, who joined in May' });
  assert.deepEqual(names([who('a', 'Sam Lee', '2026-03-04'), who('b', 'Sam Lee', '2026-03-20')]), { a: 'Sam Lee, who joined on 4 March', b: 'Sam Lee, who joined on 20 March' }); assert.deepEqual(names([who('a', 'Sam Lee', '2025-03-04'), who('b', 'Sam Lee', '2026-03-04')]), { a: 'Sam Lee, who joined in March 2025', b: 'Sam Lee, who joined in March 2026' });
  assert.deepEqual(names([...two, who('c', 'Tom Reyes')], [{ account: 'a', name: 'Tom Reyes' }]), { a: 'Sam Lee, who joined in March', b: 'Sam Lee, who joined in May', c: 'Tom' }, 'never by someone else’s name'); assert.deepEqual(names(two, two.map((m) => ({ account: m.account, name: 'Sam from work' }))), { a: 'Sam Lee, who joined in March', b: 'Sam Lee, who joined in May' }, 'one name for both of them is no help');
});
test('three who joined on one day are numbered, the same on every device', () => {
  const three = ['c', 'a', 'b'].map((a) => who(a, 'Sam Lee')), want = { a: 'Sam Lee 1', b: 'Sam Lee 2', c: 'Sam Lee 3' }; for (const order of [three, three.toReversed(), [three[1]!, three[2]!, three[0]!]]) assert.deepEqual({ ...names(order) }, want);
  assert.deepEqual(names([...three, who('d', 'Sam Lee', '2026-07-01')]), { ...want, d: 'Sam Lee, who joined in July' }); assert.deepEqual(names([who('a', 'Sam Lee'), who('b', 'Sam Lee'), who('c', 'Sam Lee 1')]), { a: 'Sam Lee 2', b: 'Sam Lee 3', c: 'Sam Lee 1' }); assert.equal(names([who('a', 'Sam Lee', '2026-03-31'), who('b', 'Sam Lee', '2026-05-01')], [], 'Pacific/Auckland').a, 'Sam Lee, who joined in April');
});
test('everyone always has a name of their own, and it’s never an address', () => {
  const pool = ['Sam Lee', 'Sam', 'Sam Hart', 'sam lee', 'tom@reyes.example', 'Someone', '', 'Ada Lind', 'Sam Lee 1']; let seed = 7; const roll = (n: number) => (seed = seed * 48271 % 2147483647) % n;
  for (let i = 0; i < 400; i++) {
    const all = Array.from({ length: 1 + roll(9) }, (_, n) => who(`acc_${n}`, pool[roll(pool.length)]!, `202${roll(2) + 5}-0${1 + roll(3)}-0${1 + roll(3)}`)), people = all.filter(() => roll(2)).map((m) => ({ account: m.account, name: ['sam@lee.example', 'Sam from work', 'Sam Lee', 'Ada'][roll(4)]! })), got = names(all, people), said = Object.values(got);
    assert.equal(said.length, all.length); assert.equal(new Set(said.map((s) => s.toLowerCase())).size, all.length, JSON.stringify(got)); for (const s of said) assert.doesNotMatch(s, /@/); assert.deepEqual(got, names(all.toReversed(), people.toReversed()));
  }
});
test('a name that says when they joined closes its comma', () => { assert.equal(withName('Tom', 'owes you £5'), 'Tom owes you £5'); assert.equal(withName('Sam Lee, who joined in May', 'owes you £5'), 'Sam Lee, who joined in May, owes you £5'); });
