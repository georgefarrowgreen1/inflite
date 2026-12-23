// Chats that live here, from one end to the other with every Worker real: an invitation that's a chat as soon as it's taken, on every device of whoever
// sent it; what's written with no connection; a stranger put in a group behind everyone's back; and nothing that was said to be found in what's kept.
import { after, afterEach, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { another, friends, group, person, searched, stranger, town, until, type Person, type Town } from './talking.ts';

let t: Town, maya: Person, desk: Person, ada: Person, tom: Person, chat: string; const all: string[] = [];
before(async () => { t = await town(); maya = await person(t, 'Maya Lind', { phone: true }); desk = await another(maya); }, { timeout: 180_000 });
after(async () => { await t?.stop(); }); afterEach(() => { for (const x of [maya, desk, ada, tom]) x?.fine(); });
const says = async (x: Person, words: string) => { await x.say(words); all.push(words); };
/** What's there of a chat, as the service has it: whose, and in the order they came. */
const there = async (id: string) => (await t.db.prepare('SELECT id, "by" FROM said WHERE chat = ?1 AND note IS NULL ORDER BY "at"').bind(id).all<{ id: string; by: string }>()).results;

test('Maya invites Ada, Ada joins and answers, and it’s on Maya’s other device too', { timeout: 120_000 }, async () => {
  ada = await person(t, 'Ada Bell', { friend: maya }); chat = await friends(maya, ada); await maya.open(chat); await says(maya, 'Welcome in. The kettle is on the left'); await ada.open(chat); await ada.heard('The kettle is on'); await says(ada, 'Found it, behind the biscuits');
  await maya.heard('behind the biscuits'); await maya.foot('The kettle is on', /^Read/); await desk.p.evaluate(() => talk.caughtUp()); await desk.go('/people'); await desk.line('Ada Bell').getByText('behind the biscuits').waitFor(); await desk.open(chat); await desk.heard('behind the biscuits'); assert.deepEqual(await desk.all(), ['Welcome in. The kettle is on the left', 'Found it, behind the biscuits']);
  // (and what she says there is hers here)
  await says(desk, 'Then the tin is yours to keep'); await maya.heard('the tin is yours'); assert.ok(await maya.msg('the tin is yours').getAttribute('data-me') !== null); await ada.heard('the tin is yours');
});
test('three written with no connection wait, and go once each, in order, when there’s one', { timeout: 90_000 }, async () => {
  const three = ['One is the bread', 'Two is the lamp oil', 'Three is the string']; await maya.cut(true); for (const x of three) { await says(maya, x); await maya.foot(x, 'Waiting to send'); } await ada.p.evaluate(() => talk.caughtUp()); assert.equal((await there(chat)).length, 3); await maya.cut(false);
  await ada.heard('Three is the string'); assert.deepEqual((await ada.all()).slice(-3), three); await maya.foot('Three is the string', /^(Sent|Delivered|Read)/); await desk.heard('Three is the string'); for (const x of [maya, desk]) assert.deepEqual((await x.all()).slice(-3), three); assert.equal((await there(chat)).length, 6);
});
test('an answer that’s lost on its way back doesn’t say it twice', { timeout: 90_000 }, async () => {
  // (it's said and kept, and she never hears so. Twice over, and the connection seems fine throughout)
  let lost = 0; await maya.d.context.route(/\/v2\/chats\/[^/]+\/said\/|\/v2\/chats\/.*msg_/, async (r) => { if (r.request().method() === 'GET' || lost >= 2) return r.fallback(); await r.fetch(); lost++; await r.abort('connectionreset'); });
  await says(maya, 'Only say this once'); await ada.heard('Only say this once'); await maya.foot('Only say this once', /^(Sent|Delivered|Read)/); assert.ok(lost > 0, 'an answer was lost'); await maya.d.context.unrouteAll({ behavior: 'wait' }); await ada.p.evaluate(() => talk.caughtUp());
  assert.equal(await ada.msg('Only say this once').count(), 1); assert.equal(await maya.msg('Only say this once').count(), 1); assert.equal((await there(chat)).length, 7);
});
test('a stranger put in a group behind everyone’s back is sent nothing, and nobody’s stopped for longer than it lasts', { timeout: 150_000 }, async () => {
  tom = await person(t, 'Tom Reyes', { friend: maya }); const sam = await person(t, 'Sam Hill'), walk = await group(maya, 'Saturday walk', [ada, tom]); await maya.open(walk); await says(maya, 'Boots, and a flask each'); await tom.open(walk); await tom.heard('a flask each');
  await stranger(t, walk, sam); await maya.says('Sam Hill is on InFlite’s list, but nobody here added them.'); await tom.says('Sam Hill is on InFlite’s list, but nobody here added them.');
  await maya.box.fill('The gate code is on the note'); await maya.button('Send').click(); await maya.heard('The gate code is'); all.push('The gate code is on the note'); await maya.p.evaluate(() => talk.caughtUp());
  // (nothing's locked for him, and there's nothing on his device but that the group is there)
  assert.equal((await there(walk)).length, 1); assert.equal(await t.db.prepare('SELECT count(*) AS n FROM wraps WHERE account = ?1').bind(sam.account).first('n'), 0); await sam.p.evaluate(() => talk.caughtUp()); if (await sam.chat(walk)) { await sam.go(`/people/group/${walk}`); await sam.pane.locator('.i-chat-head').waitFor(); assert.doesNotMatch((await sam.pane.textContent())!, /flask|gate code/); }
  await stranger(t, walk, sam, false); await tom.heard('The gate code is'); assert.equal((await there(walk)).length, 2); assert.equal(await t.db.prepare('SELECT count(*) AS n FROM wraps WHERE account = ?1').bind(sam.account).first('n'), 0); await until('the warning goes', async () => await maya.p.getByText('nobody here added them').count() === 0); sam.fine(); await sam.d.close();
});
test('the words of a whole conversation are nowhere in what InFlite keeps', { timeout: 120_000 }, async () => {
  // (files as well, with their names; what's edited, and what it was; a mark's word; a draft; and what's looked for)
  await desk.open(chat); await desk.p.evaluate(async (id) => { await talk.say(id, { t: 'With the plan of the garden wall', files: [{ id: 'cfl_plan', file: new File(['the wall is nine bricks high and leans'], 'garden wall plan.txt', { type: 'text/plain' }), kind: 'file', name: 'garden wall plan.txt' }] }); }, chat);
  await ada.open(chat); await ada.heard('With the plan of the garden wall'); await desk.menu('Then the tin is yours', 'Edit'); await desk.box.fill('Then the tin is for both of us'); await desk.box.press('Enter'); await ada.heard('the tin is for both of us'); all.push('Then the tin is for both of us'); await desk.box.fill('Half a thought about the attic'); await ada.p.evaluate(() => talk.caughtUp());
  await until('the draft is kept', async () => await t.db.prepare("SELECT 1 AS n FROM kept WHERE account = ?1 AND name LIKE 'draft%'").bind(maya.account).first('n')); await ada.p.evaluate(() => talk.search('garden wall'));
  assert.deepEqual(await searched(t, [...all, 'With the plan of the garden wall', 'garden wall plan', 'the wall is nine bricks high', 'Half a thought about the attic', 'garden wall']), []);
  // (it does find what's there to be found: a group's name isn't secret from the service)
  assert.ok((await searched(t, ['Saturday walk'])).some((x) => x.startsWith('chat chats.name')));
});
