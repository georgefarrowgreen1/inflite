// How two people come to chat, by their own screens from the first press to the first words: a link, an invitation, a question; and what happens when
// somebody's in a group whom nobody there put in it. Every Worker is real.
import { after, afterEach, before, test } from 'node:test'; import assert from 'node:assert/strict'; import sharp from 'sharp';
import { friends, group, person, stranger, town, until, type Person, type Town } from './talking.ts';

let t: Town, maya: Person, tom: Person, ada: Person, sam: Person, eve: Person; const all: Person[] = [], comes = async (...a: Parameters<typeof person>) => { const x = await person(...a); all.push(x); return x; };
before(async () => { t = await town(); [maya, tom, sam] = await Promise.all([comes(t, 'Maya Lind'), comes(t, 'Tom Reyes', { phone: true }), comes(t, 'Sam Hill')]); }, { timeout: 180_000 });
after(async () => { await t?.stop(); }); afterEach(() => { for (const x of all) x.fine(); });
/** Somebody's link, from their own screens. */
async function linkOf(x: Person): Promise<string> { await x.go('/people'); await x.hit(x.button('Start something')); await x.hit(x.item('A chat')); await x.hit(x.sheet.getByRole('button', { name: 'Share your link' })); const url = (await x.sheet.locator('code').textContent())!; await x.p.keyboard.press('Escape'); return url; }
/** A photo of their own, and whether one of them can see another's: InFlite gives it, and says it's there, or does neither. */
const face = async (x: Person, background: string) => x.p.evaluate(async (a) => { await hands.data.call('photo.put', { body: new Uint8Array(a) }); }, [...await sharp({ create: { width: 256, height: 256, channels: 3, background } }).jpeg().toBuffer()]);
const sees = async (x: Person, whose: Person) => { const [got, named] = await x.p.evaluate(async (a) => [(await fetch(`/v2/photos/${a}`)).status, (await hands.data.call('photo.list')).photos.some((p) => p.account === a)] as const, whose.account); assert.ok(got === 200 || got === 404, `${got}`); assert.equal(named, got === 200, 'the list says what the photo does'); return named; };
const follows = async (x: Person, url: string) => { await x.p.goto(url); await x.p.reload(); }, chats = async (x: Person) => { await x.ready(); return x.p.evaluate(() => talk.chats.value!.length); }, pageOf = (url: string) => url.split('#')[0]!, codeOf = (url: string) => url.split('#')[1]!;

test('a link opened signed out: signed in, they’re asked, and then they’re chatting; its code is in no request for a page', { timeout: 150_000 }, async () => {
  await face(maya, '#263'); const link = await linkOf(maya), code = codeOf(link), asked: string[] = []; tom.d.context.on('request', (r) => { asked.push(`${r.url()} ${JSON.stringify(r.headers())}${r.isNavigationRequest() ? r.postData() ?? '' : ''}`); }); assert.ok(code.length >= 20);
  await tom.p.evaluate(() => hands.session.signOut()); await follows(tom, link); await tom.hit(tom.button('Sign in with a passkey')); await tom.says('Maya Lind would like to chat with you.'); assert.equal(await tom.pane.locator('.i-av img').count(), 0); assert.equal(await tom.p.evaluate(() => talk.chats.value?.length ?? 0), 0, 'looking agrees to nothing'); await tom.ready(); assert.equal(await sees(tom, maya), false, 'nor shows her photo');
  await tom.press('Chat with Maya'); await tom.path(/^\/people\/chat\/cht_/); assert.equal(new URL(tom.p.url()).hash, ''); await tom.box.waitFor(); await tom.say('It’s me, from the allotment'); const chat = await friends(maya, tom); await maya.open(chat); await maya.heard('from the allotment'); await maya.say('So it is'); await tom.heard('So it is'); assert.equal(await sees(tom, maya), true);
  assert.ok(asked.some((x) => x.startsWith(`${pageOf(link)} `)), 'its page was asked for'); assert.deepEqual(asked.filter((x) => x.includes(code)), []); assert.ok(!(await tom.p.evaluate(() => performance.getEntriesByType('resource').map((x) => x.name).join())).includes(code));
});
test('a link that’s been used, one that’s old, your own, and one from a friend already each say so', { timeout: 120_000 }, async () => {
  const link = await linkOf(maya); await follows(maya, link); await maya.says('This is your own link'); await maya.ready(); await sam.p.goto(link); await sam.p.reload(); await sam.press('Chat with Maya'); await sam.path(/^\/people\/chat\/cht_/); ada = await comes(t, 'Ada Bell');
  await follows(ada, link); await ada.says('This link has been used, or has run out. Ask for another.'); assert.equal(await chats(ada), 0);
  // (nobody's used this one, but it's more than a week since it was made)
  const old = await linkOf(maya); await t.db.prepare('UPDATE links SET until = until - 8 * 864e5').run(); await follows(ada, old); await ada.says('This link has been used, or has run out. Ask for another.'); await follows(ada, `${pageOf(old)}#${codeOf(old).slice(0, 8)}`); await ada.says('This link isn’t whole'); assert.equal(await chats(ada), 0);
  // (friends already, so there's nothing to ask: it's their chat that opens)
  const chat = await friends(maya, tom); await follows(tom, await linkOf(maya)); await tom.path(`/people/chat/${chat}`); await tom.heard('So it is'); assert.equal(await chats(tom), 1); for (const x of [ada, tom, sam]) await x.ready();
});
/** An invitation from her own screens, with the switch left on or turned off. */
async function invites(who: string, friend: boolean): Promise<string> {
  await maya.go('/people'); await maya.button('Start something').click(); await maya.item('A chat').click(); await maya.sheet.getByRole('button', { name: 'Invite someone' }).click(); const on = maya.sheet.getByRole('switch', { name: 'Chat with them as soon as they join' }); await on.waitFor(); assert.equal(await on.isChecked(), true); if (!friend) { await on.click(); assert.equal(await on.isChecked(), false); }
  await maya.sheet.getByLabel('Who’s it for?').fill(who); await maya.sheet.getByRole('button', { name: 'Make a link' }).click(); const url = (await maya.sheet.locator('code').textContent())!; await maya.p.keyboard.press('Escape'); return url;
}
test('invited to chat, and they both have the chat as soon as it’s taken; invited without, and neither has', { timeout: 150_000 }, async () => {
  await maya.p.evaluate(() => hands.session.confirm()); const had = await chats(maya); eve = await comes(t, 'Eve Marsh', { link: await invites('Eve', true) }); await maya.line('Eve Marsh').getByText('You can chat now').waitFor(); assert.equal(await chats(maya), had + 1); await eve.go('/people'); await eve.line('Maya Lind').getByRole('link').click(); await eve.box.waitFor(); await eve.say('That was quick'); await maya.line('Eve Marsh').getByText('That was quick').waitFor();
  const bo = await comes(t, 'Bo Holt', { link: await invites('Bo', false) }); await Promise.all([bo.look(), maya.look()]); assert.equal(await chats(bo), 0); assert.equal(await chats(maya), had + 1); await bo.go('/people'); await bo.main.getByText('Nobody’s here yet').waitFor(); assert.equal(await maya.line('Bo Holt').count(), 0);
});
test('whoever asks sees no photo of the one they’ve asked until it’s a yes, and the one who’s asked sees theirs', { timeout: 120_000 }, async () => {
  await face(ada, '#a35'); await face(tom, '#357'); await t.db.prepare("UPDATE people SET handle = 'tomr' WHERE account = ?1").bind(tom.account).run();
  await tom.go('/people'); assert.equal(await sees(ada, tom), false); assert.equal(await sees(tom, ada), false, 'nor before she asks');
  await ada.go('/people'); await ada.button('Start something').click(); await ada.item('A chat').click(); await ada.sheet.getByLabel('Who with?').fill('@tomr'); await ada.sheet.getByRole('button', { name: 'Find @tomr in Chat' }).click(); await ada.sheet.getByRole('button', { name: 'Ask Tom Reyes to chat' }).click(); await ada.main.getByText('You’ve asked Tom Reyes').waitFor(); await tom.main.getByText('Ada Bell wants to chat').waitFor();
  assert.equal(await sees(tom, ada), true); assert.equal(await sees(ada, tom), false); await tom.hit(tom.button('Chat with Ada Bell')); await ada.line('Tom Reyes').waitFor(); assert.equal(await sees(ada, tom), true); assert.equal(await sees(tom, ada), true);
});
test('blocked: at once neither sees the other’s photo, and there’s no way back in by name, by link or by writing. Nothing says why', { timeout: 120_000 }, async () => {
  await face(eve, '#747'); await t.db.prepare("UPDATE people SET handle = 'mayal' WHERE account = ?1").bind(maya.account).run(); const link = await linkOf(maya), chat = await friends(maya, eve); assert.deepEqual([await sees(maya, eve), await sees(eve, maya)], [true, true]); await eve.open(chat); await maya.open(chat);
  await maya.press('More for this chat'); await maya.item('Block Eve').click(); await maya.sheet.getByRole('button', { name: 'Block', exact: true }).click(); await maya.toast('Eve’s blocked'); assert.deepEqual([await sees(maya, eve), await sees(eve, maya)], [false, false]); await maya.pane.getByText('You’ve blocked Eve. They aren’t told.').waitFor(); assert.equal(await maya.box.count(), 0);
  await eve.say('Did I say something?'); await eve.state('Did I say something?', 'lost'); await maya.look(); assert.equal(await maya.msg('Did I say something?').count(), 0); assert.ok(!(await eve.pane.innerText()).includes('block'));
  // (her own list still has their chat, so it's InFlite that's asked by name, as it is for anyone she doesn't know)
  assert.equal(await eve.p.evaluate(() => hands.data.call('chat.find', { body: { handle: 'mayal' } })), null);
  await follows(eve, link); await eve.says('This link has been used, or has run out. Ask for another.'); await eve.ready(); await maya.go('/people'); await until('she isn’t asked', async () => !await maya.main.getByText('Eve Marsh wants to chat').count());
});
test('somebody nobody added: it’s said at once, nothing goes, whoever runs the group takes them out, and what was waiting goes, once', { timeout: 150_000 }, async () => {
  const walk = await group(maya, 'Saturday walk', [tom, ada]), there = async () => (await t.db.prepare('SELECT count(*) AS n FROM said WHERE chat = ?1 AND note IS NULL').bind(walk).first<number>('n'))!; await maya.open(walk); await tom.open(walk); await ada.open(walk); await maya.say('Nine, at the stile'); await tom.heard('Nine, at the stile');
  await tom.cut(true); await tom.say('Bringing the flask'); await tom.say('And the good biscuits'); await stranger(t, walk, sam); await tom.cut(false); await Promise.all([maya.look(), tom.look(), ada.look()]);
  for (const x of [maya, tom, ada]) { await x.says('InFlite’s list of who’s here doesn’t match the group’s own. Nothing will be sent until it does.'); await x.says('Sam Hill is on InFlite’s list, but nobody here added them.'); assert.equal(await x.box.count(), 0); } await tom.state('Bringing the flask', 'waiting'); await tom.press('Look again'); await tom.says('It still doesn’t match.'); assert.equal(await there(), 1);
  // (only she can put it right, and they're told so)
  await tom.press('See who’s here'); await tom.sheet.getByText('Not added by anyone here').waitFor(); await tom.hit(tom.sheet.getByRole('button', { name: 'Sam Hill' })); await tom.sheet.getByText(/^Ask Maya, who runs this group, to take Sam out/).waitFor(); assert.equal(await tom.sheet.getByRole('button', { name: 'Take out of the group' }).count(), 0); await tom.close();
  await maya.press('See who’s here'); await maya.sheet.getByRole('button', { name: 'Take out of the group' }).click(); await maya.sheet.getByText('Take Sam out of the group?').waitFor(); await maya.sheet.getByRole('button', { name: 'Take out of the group' }).click();
  for (const x of [maya, ada]) { await x.heard('And the good biscuits'); assert.deepEqual(await x.all(), ['Nine, at the stile', 'Bringing the flask', 'And the good biscuits']); await x.box.waitFor(); } await tom.state('And the good biscuits', null); assert.equal(await there(), 3); assert.equal(await tom.msg('Bringing the flask').count(), 1);
  // (he was never sent any of it, and nothing's left of the warning)
  assert.equal(await t.db.prepare('SELECT count(*) AS n FROM wraps w JOIN said s ON s.id = w.msg WHERE s.chat = ?1 AND w.account = ?2').bind(walk, sam.account).first('n'), 0); await sam.look(); assert.ok(!(await sam.chat(walk)) || (await sam.chat(walk))!.over); for (const x of [maya, tom, ada]) assert.equal(await x.p.getByText('nobody here added them').count(), 0);
});
