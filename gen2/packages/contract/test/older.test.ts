// Whether anyone's anything is still only in the first generation: silence is never taken for "finished".
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { PARTS, Part, Standing, stillThere } from '../src/older.ts';

const [MAYA, TOM, ADA] = ['acc_maya', 'acc_tom', 'acc_ada'] as const, all = Object.keys(PARTS) as Part[];
const row = (account: string, part: Part, is: Standing['is'] = 'here', chose = false): Standing => ({ account, part, is, chose }), every = (...who: string[]) => who.flatMap((a) => all.map((p) => row(a, p)));
const left = (accounts: string[], said: Standing[]) => stillThere(accounts, said).filter((x) => x.n).map((x) => [x.part, x.n]);

test('an account with no rows at all is left in every part', () => { assert.deepEqual(left([MAYA, TOM], every(MAYA)), all.map((p) => [p, 1])); assert.deepEqual(left([MAYA], []), all.map((p) => [p, 1])); });
test('a pair nobody mentioned is left', () => assert.deepEqual(left([MAYA, TOM], every(MAYA, TOM).filter((r) => !(r.account === TOM && r.part === 'files'))), [['files', 1]]));
test('a service that didn’t answer: all its parts are left, for everyone', () => { const said = every(MAYA, TOM, ADA); assert.deepEqual(left([MAYA, TOM, ADA], said.filter((r) => PARTS[r.part] !== 'mail')), [['mail', 3]]); assert.deepEqual(left([MAYA, TOM], said.filter((r) => PARTS[r.part] !== 'core')).map(([p]) => p), all.filter((p) => PARTS[p] === 'core')); });
test('empty there, and read, isn’t left', () => assert.deepEqual(left([MAYA], all.map((p) => row(MAYA, p, 'none'))), []));
test('left behind by choice is said, and stops nothing', () => {
  const x = stillThere([MAYA, TOM], [...every(MAYA, TOM).filter((r) => r.part !== 'files'), row(MAYA, 'files', 'here', true), row(TOM, 'files')]).find((y) => y.part === 'files')!;
  assert.deepEqual([x.n, x.chose], [0, 1]); assert.match(x.say, /One person chose to leave some behind/);
});
test('said twice and not the same: what isn’t finished is believed, whichever came first', () => { const a = row(MAYA, 'notes'), b = row(MAYA, 'notes', 'left'), rest = every(MAYA).filter((r) => r.part !== 'notes'); for (const two of [[a, b], [b, a]]) assert.deepEqual(left([MAYA], [...rest, ...two]), [['notes', 1]]); assert.deepEqual(left([MAYA, MAYA], [...rest, a, a]), []); });
test('someone nobody asked about changes nothing, and nobody at all is nothing left', () => { assert.deepEqual(left([MAYA], [...every(MAYA), row(TOM, 'files', 'left')]), []); assert.deepEqual(left([], []), []); });
test('every part is in the answer every time, so that one missing from what’s kept can be noticed', () => { for (const said of [[], every(MAYA)]) assert.deepEqual(stillThere([MAYA], said).map((x) => x.part), all); });
test('it says how many, in words', () => {
  const says = (who: string[], part: Part) => stillThere(who, []).find((x) => x.part === part)!.say; assert.equal(says([MAYA, TOM], 'files'), 'Files: 2 people’s are still only in the older InFlite.'); assert.equal(says([MAYA], 'files'), 'Files: one person’s are still only in the older InFlite.'); assert.equal(says([MAYA], 'mail'), 'Mail: one person’s is still only in the older InFlite.'); assert.equal(says([], 'chat'), 'Chats: nothing is still only in the older InFlite.');
});
test('a row that isn’t a row isn’t taken for one', () => { assert.deepEqual(Standing.parse({ account: MAYA, part: 'files', is: 'here' }), row(MAYA, 'files')); for (const bad of [{ account: MAYA, part: 'passport', is: 'here' }, { account: MAYA, part: 'files', is: 'done' }, { part: 'files', is: 'here' }]) assert.ok(!Standing.safeParse(bad).success); });
