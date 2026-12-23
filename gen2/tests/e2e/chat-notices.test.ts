// What Chat's notices say, the whole way: Tom writes on his own device, the services say who's told, live seals it for Maya's browser, and what came is opened with
// that browser's own key and given to its real service worker, which shows it and is pressed. (Invented people, all three.) Who's told of what is in services/chat's own tests.
import { after, afterEach, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { another, friends, group, person, town, until, type Person, type Town } from './talking.ts'; import { notified, postbox, type Notified, type Sent } from './pushed.ts';

const post = postbox(); let t: Town, maya: Person, desk: Person, tom: Person, ada: Person, phone: Notified, chat: string, walk: string;
before(async () => {
  t = await town({ outside: post.outside }); maya = await person(t, 'Maya Lind', { phone: true }); tom = await person(t, 'Tom Reyes', { friend: maya }); ada = await person(t, 'Ada Bell', { friend: maya }); chat = await friends(maya, tom); walk = await group(maya, 'Saturday walk', [tom, ada]);
  desk = await another(maya); await maya.go('/people'); phone = await notified(maya.d, t.s, post); await maya.p.close(); await maya.back(); await tom.open(chat);
}, { timeout: 200_000 });
after(async () => { await t?.stop(); }); afterEach(() => { for (const x of [maya, desk, tom, ada]) x?.fine(); assert.deepEqual(phone?.wrong ?? [], []); });

/** Her clocks for a chat put on by so long, as if that had gone by: when she was last told, was last looking, and is next to be told. */
const later = async (ms: number, id = chat) => { await t.db.prepare('UPDATE members SET told = told - ?3, here = here - ?3, owed = owed - ?3 WHERE chat = ?1 AND account = ?2').bind(id, maya.account, ms).run(); };
const held = async (id = chat) => (await t.db.prepare('SELECT held, owed FROM members WHERE chat = ?1 AND account = ?2').bind(id, maya.account).first<{ held: number; owed: number | null }>())!;
/** Longer than a chat counts as looked at, and than the next notice of it waits for the last. And the other way, so far ahead that nothing said meanwhile is told of yet. */
const LONG = 90e3, AHEAD = -3600e3;
/** The next notice, and what her phone shows for it. */
const next = async () => { const n = await phone.next(); return { n, is: await phone.show(n) }; }, words = (x: { title: string; body?: string }) => `${x.title}: ${x.body}`;
const hears = async (x: Person, said: string, id = chat) => { await later(LONG, id); await x.say(said); return next(); };
/** She's read all there is in a chat, and is somewhere else: nothing's owed, and nothing's shown. */
const fresh = async (id = chat) => { await maya.p.bringToFront(); await maya.look(); await maya.open(id); await until('she’s read it all', async () => { await maya.log.locator('.i-talk-msg').last().scrollIntoViewIfNeeded(); return (await maya.chat(id))!.unread === 0 && (await held(id)).held === 0 && (await up(id)).length === 0; }); await maya.go('/people'); };
/** What her phone's showing for a chat. */
const up = async (id = chat) => (await phone.up()).filter((x) => x.tag === id);
/** What InFlite sent has none of what was said in it, whatever's shown. */
const sealed = (n: Sent, said: string) => { assert.ok(!JSON.stringify(n).includes(said)); };
const choose = async (what: string, says: string) => { await maya.go('/settings/chats'); await maya.hit(maya.p.getByRole('radio', { name: what, exact: true })); await maya.says(says); };

test('it says who it’s from until she chooses: then what they said, or neither, and InFlite never knew what', { timeout: 120_000 }, async () => {
  let { n, is } = await hears(tom, 'The gate is open'); assert.equal(words(is), 'Tom Reyes: Sent you a message'); assert.deepEqual([n.title, n.body, n.url, n.tag, n.chat], ['Tom Reyes', 'Sent you a message', `/people/chat/${chat}`, chat, chat]); sealed(n, 'gate');
  await choose('Names and words', 'InFlite still can’t read it.'); ({ n, is } = await hears(tom, 'Mind the third step')); assert.equal(words(is), 'Tom Reyes: The gate is open\nMind the third step', 'both of those she hasn’t read'); assert.equal(n.body, 'Sent you 2 messages'); sealed(n, 'third step');
  await choose('Neither', 'Notices here say only that there’s a message.'); ({ n, is } = await hears(tom, 'Kettle’s on')); assert.equal(is.title, 'InFlite'); assert.doesNotMatch(words(is), /Tom|Reyes|Kettle/); sealed(n, 'Kettle');
  assert.equal((await up()).length, 1, 'each takes the last one’s place'); await choose('Names and words', 'InFlite still can’t read it.');
});
test('with the words asked for and no answer in three seconds, it’s the plain one', { timeout: 60_000 }, async () => {
  await fresh();
  // (InFlite's there and never answers, which a connection that's gone wouldn't be)
  await phone.worker.evaluate(() => { const w = globalThis as unknown as { fetch: typeof fetch; was: typeof fetch }; w.was = w.fetch; w.fetch = (_, o) => new Promise((_ok, no) => { o?.signal?.addEventListener('abort', () => { no(new Error('late')); }); }); });
  try { await later(LONG); await tom.say('Said into the wind'); const n = await phone.next(), at = Date.now(), is = await phone.show(n); assert.equal(words(is), words(n)); assert.equal(is.body, 'Sent you a message'); assert.ok(Date.now() - at >= 2900, 'it’s given its three seconds'); }
  finally { await phone.worker.evaluate(() => { const w = globalThis as unknown as { fetch: typeof fetch; was: typeof fetch }; w.fetch = w.was; }); }
});
test('pressed, it opens the chat: in the page that’s open, or in one of its own when none is', { timeout: 90_000 }, async () => {
  await maya.go('/library'); await maya.p.bringToFront(); await phone.press(chat); await maya.path(`/people/chat/${chat}`); await maya.heard('Said into the wind'); assert.equal((await up()).length, 0);
  await fresh(); await maya.p.close(); const { is } = await hears(tom, 'Is anyone home'); assert.equal(is.body, 'Is anyone home', 'with nothing of InFlite open'); const to = await phone.press(is.tag); assert.equal(to, `/people/chat/${chat}`); await maya.back(to); await maya.heard('Is anyone home'); await maya.go('/people');
});
test('several one after another are one notice, with how many', { timeout: 90_000 }, async () => {
  await fresh(); const { n } = await hears(tom, 'One thing'); assert.equal(n.body, 'Sent you a message'); await later(AHEAD); await tom.say('And another'); await tom.say('And a third'); await until('they wait for each other', async () => (await held()).held === 3); assert.ok((await held()).owed); const came = (await phone.look()).length;
  await later(LONG - AHEAD); await t.s.tick('chat'); const { n: two, is } = await next(); assert.equal(two.body, 'Sent you 3 messages'); assert.equal(is.body, 'One thing\nAnd another\nAnd a third'); assert.equal((await phone.look()).length, came + 1); assert.equal((await up()).length, 1); assert.equal((await held()).owed, null);
});
test('looking at the chat she isn’t told; if it’s still not been read five minutes on, she is', { timeout: 90_000 }, async () => {
  // (open in front of her, and then she's in a tunnel)
  await maya.open(chat); await maya.heard('And a third'); await until('it’s read', async () => (await maya.chat(chat))!.unread === 0); await until('the notice has gone too', async () => (await up()).length === 0); await until('InFlite knows she’s there', async () => t.db.prepare('SELECT 1 AS ok FROM members WHERE chat = ?1 AND account = ?2 AND here IS NOT NULL').bind(chat, maya.account).first());
  await later(LONG); await maya.p.evaluate((id) => hands.data.call('chat.here', { params: { id }, body: { open: true } }), chat); await maya.cut(true); const came = (await phone.look()).length; await tom.say('Have you gone under'); await until('it’s kept for her', async () => (await held()).held === 1); const { owed } = await held(); assert.ok(owed! > Date.now() + 200e3, 'to be told of in five minutes'); await t.s.tick('chat'); assert.equal((await phone.look()).length, came);
  await later(300e3); await t.s.tick('chat'); const { n, is } = await next(); assert.equal(n.body, 'Sent you a message'); assert.equal(is.title, 'Tom Reyes'); await maya.cut(false); await maya.heard('Have you gone under'); await until('read, it goes', async () => (await up()).length === 0); await maya.go('/people');
});
test('read on her other device, there’s nothing left to tell her, and what her phone showed goes', { timeout: 90_000 }, async () => {
  await fresh(); await hears(tom, 'Left it by the door'); assert.equal((await up()).length, 1); await later(AHEAD); await tom.say('The blue one'); await until('it’s kept for her', async () => (await held()).held === 2); await desk.p.bringToFront(); await desk.open(chat); await desk.heard('The blue one'); await until('nothing’s owed', async () => { const h = await held(); return !h.held && h.owed === null; });
  await until('her phone’s is gone', async () => (await up()).length === 0); await desk.go('/people'); const came = (await phone.look()).length; await later(LONG - AHEAD); await t.s.tick('chat'); const { n } = await hears(tom, 'Did you find it'); assert.equal(n.body, 'Sent you a message'); assert.equal((await phone.look()).length, came + 1, 'and she was told of nothing in between');
});
test('in a group it says who by, and being named or answered opens that very message', { timeout: 120_000 }, async () => {
  await maya.open(walk); await maya.say('Who has the map'); await fresh(walk); await tom.open(walk); await tom.heard('Who has the map');
  let { n, is } = await hears(tom, 'Boots on, everyone', walk); assert.deepEqual([n.title, n.body, n.url], ['Saturday walk', 'Tom sent a message', `/people/group/${walk}`]); assert.equal(words(is), 'Saturday walk: Tom: Boots on, everyone');
  await later(LONG, walk); await tom.box.pressSequentially('Bring the flask @Ma'); await tom.pane.getByRole('button', { name: 'Name Maya Lind' }).waitFor(); await tom.box.press('Enter'); await tom.box.press('Enter'); ({ n } = await next()); assert.equal(n.body, 'Tom mentioned you'); assert.match(n.url, new RegExp(`^/people/group/${walk}\\?at=msg_`));
  // (a good way up by the time she presses it)
  await later(AHEAD, walk); await tom.p.evaluate(async (id) => { for (let i = 1; i <= 25; i++) await talk.say(id, { t: `Stile ${i}` }); }, walk); await until('they’re all said', async () => (await held(walk)).held === 27); await maya.look(); await maya.p.bringToFront(); await phone.press(walk); await maya.path(/^\/people\/group\/.*\?at=msg_/);
  const it = maya.msg('Bring the flask'); await it.waitFor(); await until('it’s the one in front of her', () => it.evaluate((x) => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })); await fresh(walk); await later(-AHEAD, walk);
  await tom.menu('Who has the map', 'Answer'); ({ n } = await hears(tom, 'I have it', walk)); assert.equal(n.body, 'Tom answered you'); assert.match(n.url, /\?at=msg_/);
});
test('with names off for her account no notice on any device has one, even sent; and a chat she’s quietened tells her nothing', { timeout: 90_000 }, async () => {
  await maya.go('/settings/chats'); const who = maya.p.getByRole('switch', { name: 'Say who it’s from', exact: true }); await maya.hit(who); await until('it’s kept', async () => /"names":false/.test((await t.db.prepare('SELECT notices FROM people WHERE account = ?1').bind(maya.account).first<string>('notices')) ?? '')); await fresh(); await tom.open(chat); const { n, is } = await hears(tom, 'Between us'); assert.deepEqual([n.title, n.body], ['InFlite', 'You have a new message']); assert.equal(words(is), 'InFlite: You have a new message', 'nor what was said, though she’d asked for that');
  await fresh(walk); await maya.p.evaluate((id) => hands.data.call('chat.mine', { params: { id }, body: { quiet: 'always' } }), chat); const came = (await phone.look()).length; await later(LONG); await tom.say('Shh'); await tom.state('Shh', null); await t.s.tick('chat'); await tom.open(walk); const { n: g } = await hears(tom, 'All here?', walk); assert.equal(g.url, `/people/group/${walk}`); assert.equal((await phone.look()).length, came + 1); sealed(g, 'Saturday');
});
