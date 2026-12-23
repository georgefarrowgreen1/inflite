// Who's still in the first generation. The one mistake that matters is the quiet one: somebody with no row counted as finished.
import test from 'node:test'; import assert from 'node:assert/strict';
import { MoveId, PARTS, Part, Rest, Standing, routes, stillThere, whoseThere } from '../src/index.ts';

const said = (account: string, is: Standing['is'], parts: readonly Part[] = Part.options, more: Partial<Standing> = {}): Standing[] => parts.map((part) => ({ account, part, is, chose: false, ...more }));
const of = (rows: ReturnType<typeof stillThere>, part: Part) => rows.find((r) => r.part === part)!;

test('no row is left: someone nobody spoke of still has everything there', () => {
  const rows = stillThere(['acc_maya'], []); assert.deepEqual(rows.map((r) => r.part), Object.keys(PARTS), 'every part answers'); assert.ok(rows.every((r) => r.n === 1 && r.chose === 0));
  const two = stillThere(['acc_maya', 'acc_tom'], said('acc_tom', 'here')); assert.ok(two.every((r) => r.n === 1), 'Tom’s being finished says nothing of Maya');
});
test('whose each part is comes to the same as how many, and is asked for by itself', () => {
  const who = ['acc_maya', 'acc_tom', 'acc_maya'], some = [...said('acc_tom', 'here'), ...said('acc_maya', 'left', ['notes']), ...said('acc_maya', 'none', ['files']), ...said('acc_tom', 'left', ['files'])], whose = whoseThere(who, some), rows = stillThere(who, some);
  for (const r of rows) assert.equal(whose[r.part]?.length ?? 0, r.n, r.part); assert.deepEqual([whose.notes, whose.files, whose.chat], [['acc_maya'], ['acc_tom'], ['acc_maya']]); assert.ok(!JSON.stringify(rows).includes('acc_'));
});
test('nothing else that’s left can go by the name of a part', () => { for (const what of Part.options) assert.ok(!Rest.safeParse({ what, say: 'x', n: 1, stops: 'both' }).success, what); assert.ok(Rest.safeParse({ what: 'to-bring', say: 'x', n: 1, stops: 'both' }).success); });
test('here and none are both finished; one part missing is one part left', () => {
  assert.ok(stillThere(['acc_maya'], said('acc_maya', 'here')).every((r) => r.n === 0)); assert.ok(stillThere(['acc_maya'], said('acc_maya', 'none')).every((r) => r.n === 0));
  const most = stillThere(['acc_maya'], said('acc_maya', 'here', Part.options.filter((p) => p !== 'files'))); assert.deepEqual(most.filter((r) => r.n).map((r) => r.part), ['files']);
});
test('a service that didn’t answer has everything of its own left', () => {
  const core = Part.options.filter((p) => PARTS[p] === 'core'), rows = stillThere(['acc_maya'], said('acc_maya', 'here', core)); assert.deepEqual(rows.filter((r) => r.n).map((r) => r.part), ['chat', 'mail']);
});
test('two answers about one thing: the worse one stands, whichever came first', () => {
  const l = said('acc_maya', 'left', ['notes']), h = said('acc_maya', 'here', ['notes']); for (const both of [[...l, ...h], [...h, ...l]]) assert.equal(of(stillThere(['acc_maya'], both), 'notes').n, 1);
});
test('someone named twice is one person, and someone nobody asked about isn’t counted', () => {
  assert.equal(of(stillThere(['acc_maya', 'acc_maya'], []), 'files').n, 1); assert.equal(of(stillThere([], said('acc_tom', 'left')), 'files').n, 0);
});
test('what they chose to leave is said, and holds nothing up', () => {
  const r = of(stillThere(['acc_maya'], said('acc_maya', 'here', ['files'], { chose: true })), 'files'); assert.deepEqual([r.n, r.chose], [0, 1]); assert.equal(r.say, 'Files: nobody’s is only in the older InFlite now, though one person chose to leave some of it behind.');
});
test('it says it in words the owner can use', () => {
  assert.equal(of(stillThere(['acc_maya', 'acc_tom'], []), 'files').say, 'Files: 2 people’s are still only in the older InFlite.'); assert.equal(of(stillThere(['acc_maya'], []), 'photo').say, 'Photos: one person’s is still only in the older InFlite.');
  assert.equal(of(stillThere(['acc_maya'], said('acc_maya', 'here')), 'photo').say, 'Photos: nobody’s is only in the older InFlite now.');
});
test('an answer has room for the most people it can be asked about, and nothing else gets in', () => {
  const r = routes['core.stands']; assert.equal(r.access, 'internal'); assert.ok(r.body.safeParse({ accounts: Array(500).fill('acc_maya') }).success); assert.ok(!r.body.safeParse({ accounts: Array(501).fill('acc_maya') }).success);
  assert.deepEqual(r.output.parse({ rows: [{ account: 'acc_maya', part: 'files', is: 'here' }] }).rows[0], { account: 'acc_maya', part: 'files', is: 'here', chose: false }); assert.ok(!Standing.safeParse({ account: 'acc_maya', part: 'hive', is: 'here' }).success);
});
// (the diary is five of the parts here, money is what was kept in Markets, and a planned route comes with Fitness)
test('everything that can move is one of these parts', () => { const inside: Partial<Record<MoveId, Part[]>> = { diary: ['calendar', 'notes', 'reminders', 'people', 'rules'], money: ['markets'] }; for (const m of MoveId.options) for (const p of inside[m] ?? [m]) assert.ok(p in PARTS, `${p} isn’t in PARTS`); });
