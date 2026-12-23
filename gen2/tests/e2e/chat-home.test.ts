// Chats that live here, from one end to the other with every Worker real: an invitation that's a chat as soon as it's taken, on every device of whoever
// sent it; what's written with no connection; a stranger put in a group behind everyone's back; and nothing that was said to be found in what's kept.
import { after, afterEach, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { another, friends, group, person, searched, stranger, town, until, type Person, type Town } from './talking.ts';

let t: Town, maya: Person, desk: Person, ada: Person, tom: Person, chat: string; const all: string[] = [], /** one nobody has by chance, and not among those the app offers */ MARK = '👩🏽‍🚀';
before(async () => { t = await town(); maya = await person(t, 'Maya Lind', { phone: true }); desk = await another(maya); }, { timeout: 180_000 });
after(async () => { await t?.stop(); }); afterEach(() => { for (const x of [maya, desk, ada, tom]) x?.fine(); });
const says = async (x: Person, words: string) => { await x.say(words); all.push(words); };
/** What's there of a chat, as the service has it: whose, and in the order they came. */
const there = async (id: string) => (await t.db.prepare('SELECT id, "by" FROM said WHERE chat = ?1 AND note IS NULL ORDER BY "at"').bind(id).all<{ id: string; by: string }>()).results;

test('Maya invites Ada, Ada joins and answers, and it’s on Maya’s other device too', { timeout: 120_000 }, async () => {
  ada = await person(t, 'Ada Bell', { friend: maya }); chat = await friends(maya, ada); await maya.open(chat); await says(maya, 'Welcome in. The kettle is on the left'); await ada.open(chat); await ada.heard('The kettle is on'); await says(ada, 'Found it, behind the biscuits');
  await maya.heard('behind the biscuits'); await maya.foot('The kettle is on', /^Read/); await desk.look(); await desk.go('/people'); await desk.line('Ada Bell').getByText('behind the biscuits').waitFor(); await desk.open(chat); await desk.heard('behind the biscuits'); assert.deepEqual(await desk.all(), ['Welcome in. The kettle is on the left', 'Found it, behind the biscuits']);
  // (and what she says there is hers here)
  await says(desk, 'Then the tin is yours to keep'); await maya.heard('the tin is yours'); assert.ok(await maya.msg('the tin is yours').getAttribute('data-me') !== null); await ada.heard('the tin is yours');
});
test('three written with no connection wait, and go once each, in order, when there’s one', { timeout: 90_000 }, async () => {
  const three = ['One is the bread', 'Two is the lamp oil', 'Three is the string']; await maya.cut(true); for (const x of three) { await says(maya, x); await maya.state(x, 'waiting'); } await ada.look(); assert.equal((await there(chat)).length, 3); await maya.cut(false);
  await ada.heard('Three is the string'); assert.deepEqual((await ada.all()).slice(-3), three); await maya.state('Three is the string', null); await desk.heard('Three is the string'); for (const x of [maya, desk]) assert.deepEqual((await x.all()).slice(-3), three); assert.equal((await there(chat)).length, 6);
});
test('an answer that’s lost on its way back doesn’t say it twice', { timeout: 90_000 }, async () => {
  // (it's said and kept, and she never hears so. Twice over, and the connection seems fine throughout)
  let lost = 0; await maya.d.context.route(/\/v2\/chats\/[^/]+\/said\/|\/v2\/chats\/.*msg_/, async (r) => { if (r.request().method() === 'GET' || lost >= 2) return r.fallback(); await r.fetch(); lost++; await r.abort('connectionreset'); });
  await says(maya, 'Only say this once'); await ada.heard('Only say this once'); await maya.state('Only say this once', null); assert.ok(lost > 0, 'an answer was lost'); await maya.d.context.unrouteAll({ behavior: 'wait' }); await ada.look();
  assert.equal(await ada.msg('Only say this once').count(), 1); assert.equal(await maya.msg('Only say this once').count(), 1); assert.equal((await there(chat)).length, 7);
});
test('a stranger put in a group behind everyone’s back is sent nothing, and nobody’s stopped for longer than it lasts', { timeout: 150_000 }, async () => {
  tom = await person(t, 'Tom Reyes', { friend: maya }); const sam = await person(t, 'Sam Hill'), walk = await group(maya, 'Saturday walk', [ada, tom]); await maya.open(walk); await says(maya, 'Boots, and a flask each'); await tom.open(walk); await tom.heard('a flask each');
  // (one's waiting as he's put there, so it's locked for nobody yet; and there's no box to write another in)
  await maya.cut(true); await says(maya, 'The gate code is on the note'); await stranger(t, walk, sam); await maya.cut(false); await Promise.all([maya.look(), tom.look()]); for (const x of [maya, tom]) await x.says('Sam Hill is on InFlite’s list, but nobody here added them.'); await maya.msg('The gate code is').getByText('Waiting: check who’s here').first().waitFor({ state: 'attached' }); assert.equal(await maya.box.count(), 0);
  // (nothing's locked for him, and there's nothing on his device but that the group is there)
  const locks = (x: Person) => t.db.prepare('SELECT count(*) AS n FROM wraps w JOIN said s ON s.id = w.msg WHERE s.chat = ?1 AND w.account = ?2').bind(walk, x.account).first<number>('n'); assert.equal((await there(walk)).length, 1); assert.ok(await locks(tom)); assert.equal(await locks(sam), 0); await sam.look(); await sam.go(`/people/group/${walk}`); await sam.says('Nothing’s been said yet'); assert.equal(await sam.log.locator('.i-talk-msg').count(), 0);
  await stranger(t, walk, sam, false); await Promise.all([maya.look(), tom.look()]); await tom.heard('The gate code is'); assert.equal((await there(walk)).length, 2); assert.equal(await locks(sam), 0); await until('the warning goes', async () => await maya.p.getByText('nobody here added them').count() === 0); sam.fine(); await sam.d.close();
});
test('four devices at once, and one cut off halfway: each thing that’s said is there once, in the same order everywhere, and nobody’s warned', { timeout: 120_000 }, async () => {
  const walk = await maya.p.evaluate(() => talk.chats.value!.find((c) => c.kind === 'group')!.id), at = [maya, desk, ada, tom], had = (await there(walk)).length, name = (i: number) => ['Phone', 'Desk', 'Ada', 'Tom'][i]!; for (const x of at) await x.open(walk);
  await Promise.all([...at.map((x, i) => x.p.evaluate(async ([id, who]) => { for (let n = 0; n < 6; n++) await talk.say(id!, { t: `${who} has said ${n} of them` }); }, [walk, name(i)])), maya.cut(true).then(() => maya.cut(false))]); await until('it’s all there', async () => (await there(walk)).length >= had + 24);
  const newest = (x: Person) => x.log.locator('.i-talk-msg').evaluateAll((a) => a.map((m) => (m as HTMLElement).dataset.id!).slice(-24)), order = (await there(walk)).slice(-24).map((x) => x.id); for (const x of at) await until(`${x.first} has them in that order`, async () => (await newest(x)).join() === order.join());
  assert.equal((await there(walk)).length, had + 24); const said = (await ada.all()).slice(-24); for (const i of at.keys()) assert.deepEqual(said.filter((w) => w.startsWith(name(i))), Array.from({ length: 6 }, (_, n) => `${name(i)} has said ${n} of them`)); all.push(...said); for (const x of at) assert.deepEqual([await x.p.getByText(/doesn’t match|Checking who’s here|nobody here added/).count(), await x.box.count()], [0, 1]);
});
test('the words of a whole conversation are nowhere in what InFlite keeps', { timeout: 120_000 }, async () => {
  // (files as well, with their names; a note; what's edited, and what it was; a mark; a draft; what's to go later; and what's looked for)
  await desk.open(chat); await desk.p.evaluate(async (id) => { await talk.say(id, { t: 'With the plan of the garden wall', files: [{ id: 'cfl_plan', file: new File(['the wall is nine bricks high and leans'], 'garden wall plan.txt', { type: 'text/plain' }), kind: 'file', name: 'garden wall plan.txt' }] }); }, chat);
  await ada.open(chat); await ada.heard('With the plan of the garden wall'); await desk.menu('Then the tin is yours', 'Edit'); await desk.box.fill('Then the tin is for both of us'); await desk.box.press('Enter'); await ada.heard('the tin is for both of us'); all.push('Then the tin is for both of us'); await desk.box.fill('Half a thought about the attic'); await ada.look();
  await until('the draft is kept', async () => await t.db.prepare("SELECT 1 AS n FROM kept WHERE account = ?1 AND name LIKE 'draft%'").bind(maya.account).first('n')); await ada.p.evaluate(() => talk.search('garden wall'));
  await desk.p.evaluate(async (id) => { await talk.say(id, { t: '', card: { is: 'note', title: 'What the attic wants', text: 'Two planks and the tall ladder' } }); await talk.later(id, { t: 'A year in the attic already' }, Date.now() + 864e5); }, chat); await ada.log.getByText('What the attic wants').first().waitFor(); await ada.p.evaluate(([id, r]) => talk.mark(id!, { r: r! }), [(await ada.msg('With the plan of the garden wall').getAttribute('data-id'))!, MARK]); await desk.msg('With the plan of the garden wall').locator('.i-talk-marks').getByText(MARK).first().waitFor();
  await until('what’s to go later is there', () => t.db.prepare('SELECT 1 AS n FROM later').first('n'));
  assert.deepEqual(await searched(t, [...all, 'With the plan of the garden wall', 'garden wall plan', 'the wall is nine bricks high', 'Half a thought about the attic', 'garden wall', 'What the attic wants', 'Two planks and the tall ladder', 'A year in the attic already', MARK]), []);
  // (it does find what's there to be found: a group's name isn't secret from the service, and here's what it would have been to have kept some words another way)
  const b64 = (n: number) => Buffer.from(`${'-'.repeat(n)}Boots, and a flask each.`).toString('base64'); await t.db.batch([t.db.prepare('CREATE TABLE seen (a TEXT, b TEXT, c TEXT, d BLOB)'), t.db.prepare('INSERT INTO seen VALUES (?1, ?2, ?3, ?4)').bind(b64(0), b64(1), b64(2), new TextEncoder().encode('Boots, and a flask each').buffer)]); const found = await searched(t, ['Saturday walk', 'Boots, and a flask each']);
  for (const x of ['chat chats.name: Saturday walk', 'the disk: Saturday walk', ...['a', 'b', 'c', 'd'].map((c) => `chat seen.${c}: Boots, and a flask each`)]) assert.ok(found.includes(x), `${x}, in ${found.join('; ')}`);
});
