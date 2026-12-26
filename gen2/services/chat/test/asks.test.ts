// Asking someone to chat, being asked, and links: a no, a block and nobody there all look the same to whoever asks.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, all, MAYA, person, TOM } from './fakes.ts';
import { chat, device } from './people.ts'; import { asksFor, chatsFor, DAILY, isOld } from '../src/store.ts'; import { DAY } from '../src/env.ts';

const code = (url: string) => url.split('#')[1]!, back = (db: D1Database, days: number) => db.prepare('UPDATE asks SET "at" = "at" - ?1, no = no - sign(no) * ?1').bind(days * DAY).run();

test('someone’s asked, hears of it, and says yes: both have a chat, and whoever asked is told', async () => {
  const w = await chat(); assert.deepEqual(await w.ok(MAYA, 'chat.ask', { body: { handle: '@Tom ' } }), { state: 'asked' }); assert.deepEqual(w.touched, [MAYA, TOM]); assert.deepEqual(w.told, [`${TOM}: Someone wants to chat: Maya`]);
  const [a] = await asksFor(w.DB, TOM); assert.equal(a!.dir, 'in'); const { chat: c } = await w.ok(TOM, 'chat.answer', { params: { id: a!.id }, body: { yes: true } }); assert.equal(c!.kind, 'pair'); assert.deepEqual(w.touched, [MAYA, TOM]); assert.deepEqual(w.told, [`${MAYA}: Tom: You can chat now`]);
  assert.deepEqual(await asksFor(w.DB, MAYA), []); assert.equal((await chatsFor(w.DB, MAYA))[0]!.id, c!.id); assert.match(await w.no(TOM, 'chat.answer', { params: { id: a!.id }, body: { yes: true } }), /^not_found: They’ve taken it back/);
  assert.deepEqual(await w.ok(MAYA, 'chat.ask', { body: { account: TOM } }), { state: 'friends', chat: (await chatsFor(w.DB, MAYA))[0] }, 'and asked again, there’s the chat'); assert.deepEqual(w.told, []);
});
test('two who ask each other are friends, however their asking crosses', async () => {
  const w = await chat(); await w.ok(MAYA, 'chat.ask', { body: { account: TOM } }); assert.equal((await w.ok(TOM, 'chat.ask', { body: { handle: 'maya' } })).state, 'friends'); assert.deepEqual(w.told, [`${MAYA}: Tom: You can chat now`]); assert.equal((await all(w.DB, 'SELECT 1 FROM asks')).length, 0);
  const x = await chat(), both = await Promise.all([x.ok(MAYA, 'chat.ask', { body: { account: TOM } }), x.ok(TOM, 'chat.ask', { body: { account: MAYA } })]); assert.deepEqual(both.map((b) => b.state).sort(), ['asked', 'friends']); assert.equal((await all(x.DB, 'SELECT 1 FROM asks')).length, 0); assert.equal((await all(x.DB, 'SELECT 1 FROM chats')).length, 1);
});
test('a no, a block and nobody there are the same answer, and nobody hears', async () => {
  const w = await chat(); await w.ok(MAYA, 'chat.ask', { body: { handle: 'tom' } }); const waiting = await asksFor(w.DB, MAYA), [a] = await asksFor(w.DB, TOM);
  await w.ok(TOM, 'chat.answer', { params: { id: a!.id }, body: { yes: false } }); assert.deepEqual(w.touched, [TOM], 'only his own devices'); assert.deepEqual(w.told, []); assert.deepEqual(await asksFor(w.DB, MAYA), waiting); assert.deepEqual(await asksFor(w.DB, TOM), []);
  await w.ok(ADA, 'chat.block', { params: { account: MAYA } }); const said = []; for (const handle of ['tom', 'ada', 'nobody']) { said.push(await w.ok(MAYA, 'chat.ask', { body: { handle } })); assert.deepEqual([w.told, w.touched.includes(TOM) || w.touched.includes(ADA)], [[], false], handle); }
  assert.deepEqual(said, [{ state: 'asked' }, { state: 'asked' }, { state: 'asked' }]); assert.deepEqual(await asksFor(w.DB, MAYA), waiting, 'by a name alone, someone who’s blocked her is as if nobody goes by it'); assert.deepEqual(await asksFor(w.DB, ADA), []);
  assert.equal(await w.ok(MAYA, 'chat.find', { body: { handle: 'ada' } }), null); assert.equal(await w.ok(ADA, 'chat.find', { body: { handle: 'maya' } }), null); assert.equal(await w.ok(MAYA, 'chat.find', { body: { handle: 'nobody' } }), null); assert.equal(await w.ok(MAYA, 'chat.find', { body: { handle: 'to' } }), null); assert.deepEqual(await w.ok(MAYA, 'chat.find', { body: { handle: ' @TOM' } }), { account: TOM, name: 'Tom', handle: 'tom' });
});
test('someone who’s blocked her but whom she can see is there looks like someone who hasn’t answered, and lifting it brings nothing up', async () => {
  for (const by of [{ account: TOM }, { handle: 'tom' }]) {
    const w = await chat(); await w.friends(MAYA, TOM); await w.ok(MAYA, 'chat.end', { params: { id: (await chatsFor(w.DB, MAYA))[0]!.id } }); await w.ok(TOM, 'chat.block', { params: { account: MAYA } }); await w.ok(MAYA, 'chat.ask', { body: by }); assert.deepEqual([w.told, w.touched], [[], [MAYA]]);
    assert.deepEqual((await asksFor(w.DB, MAYA)).map((a) => [a.dir, a.who.account]), [['out', TOM]]); await w.ok(TOM, 'chat.unblock', { params: { account: MAYA } }); assert.deepEqual(await asksFor(w.DB, TOM), []);
  }
});
test('a no lasts thirty days, and taking it back and asking again doesn’t get round it', async () => {
  const w = await chat(), ask = () => w.ok(MAYA, 'chat.ask', { body: { account: TOM } }), hers = async () => (await asksFor(w.DB, MAYA)).length, his = async () => (await asksFor(w.DB, TOM)).length; await ask(); const [a] = await asksFor(w.DB, TOM); await w.ok(TOM, 'chat.answer', { params: { id: a!.id }, body: { yes: false } });
  await ask(); assert.deepEqual([w.told, await hers(), await his()], [[], 1, 0]); await w.ok(MAYA, 'chat.unask', { params: { id: a!.id } }); assert.deepEqual(w.touched, [MAYA]); assert.equal(await hers(), 0); assert.match(await w.no(MAYA, 'chat.unask', { params: { id: a!.id } }), /^not_found/);
  await ask(); assert.deepEqual([w.told, await hers(), await his()], [[], 1, 0]); await back(w.DB, 31); await ask(); assert.deepEqual([w.told, await hers(), await his()], [[`${TOM}: Someone wants to chat: Maya`], 1, 1]);
  // (the same when it was taken back and the thirty days have gone by)
  const [b] = await asksFor(w.DB, TOM); await w.ok(TOM, 'chat.answer', { params: { id: b!.id }, body: { yes: false } }); await w.ok(MAYA, 'chat.unask', { params: { id: b!.id } }); await back(w.DB, 31); await ask(); assert.deepEqual([w.told.length, await hers(), await his()], [1, 1, 1]);
});
test('whichever it was, her own list never says: asked again it’s as it was, and taken back and asked again it’s new', async () => {
  for (const does of ['nothing', 'no', 'block'] as const) {
    const w = await chat(), ask = () => w.ok(MAYA, 'chat.ask', { body: { account: TOM } }), hers = async () => (await asksFor(w.DB, MAYA)).map((a) => [a.id, a.at]), seq = async () => (await all<{ seq: number }>(w.DB, 'SELECT seq FROM people WHERE account = ?1', MAYA))[0]!.seq; await ask(); const [a] = await asksFor(w.DB, TOM);
    if (does === 'no') await w.ok(TOM, 'chat.answer', { params: { id: a!.id }, body: { yes: false } }); if (does === 'block') await w.ok(TOM, 'chat.block', { params: { account: MAYA } });
    for (const days of [1, 31]) { await back(w.DB, days); const [was, n] = [await hers(), await seq()]; await ask(); assert.deepEqual([await hers(), await seq()], [was, n], `${does}, ${days} days on`); }
    if (does === 'no') await w.ok(TOM, 'chat.answer', { params: { id: a!.id }, body: { yes: false } }); await back(w.DB, 1); await w.ok(MAYA, 'chat.unask', { params: { id: a!.id } }); await ask(); const [[id, at]] = await hers() as [[string, string]]; assert.notEqual(id, a!.id, does); assert.ok(Date.now() - +new Date(at) < DAY / 2, `${does}: it says she asked just now`);
  }
});
test('someone who said no and asks after all is friends with who’s still waiting, but not with who’s taken it back', async () => {
  const w = await chat(), ask = async () => { await w.ok(MAYA, 'chat.ask', { body: { account: TOM } }); const [a] = await asksFor(w.DB, TOM); if (a) await w.ok(TOM, 'chat.answer', { params: { id: a.id }, body: { yes: false } }); return (await asksFor(w.DB, MAYA))[0]!.id; };
  const id = await ask(); await w.ok(MAYA, 'chat.unask', { params: { id } }); assert.equal((await w.ok(TOM, 'chat.ask', { body: { account: MAYA } })).state, 'asked'); assert.deepEqual((await asksFor(w.DB, MAYA)).map((a) => a.dir), ['in']);
  const x = await chat(); await x.ok(MAYA, 'chat.ask', { body: { account: TOM } }); const [a] = await asksFor(x.DB, TOM); await x.ok(TOM, 'chat.answer', { params: { id: a!.id }, body: { yes: false } }); assert.equal((await x.ok(TOM, 'chat.ask', { body: { account: MAYA } })).state, 'friends');
});
test('taking it back takes it from both, and only whoever asked may', async () => {
  const w = await chat(); await w.ok(MAYA, 'chat.ask', { body: { account: TOM } }); const [a] = await asksFor(w.DB, MAYA), p = { params: { id: a!.id } }; assert.match(await w.no(TOM, 'chat.unask', p), /^not_found/); assert.match(await w.no(ADA, 'chat.answer', { ...p, body: { yes: true } }), /^not_found/); assert.match(await w.no(MAYA, 'chat.answer', { ...p, body: { yes: true } }), /^not_found/, 'nobody says yes to themselves');
  await w.ok(MAYA, 'chat.unask', p); assert.deepEqual(w.touched, [MAYA, TOM]); assert.deepEqual([...await asksFor(w.DB, TOM), ...await asksFor(w.DB, MAYA)], []);
});
test('two things at once come to the same as one after the other: asked, answered, taken back, blocked or used just as the other’s being done', async () => {
  const w = await chat(), p = async () => ({ params: { id: (await asksFor(w.DB, MAYA)).find((a) => a.dir === 'out')!.id } }), ask = (a: string, b: string) => w.ok(a, 'chat.ask', { body: { account: b } }), chats = async () => (await chatsFor(w.DB, MAYA)).length, his = async () => (await asksFor(w.DB, TOM)).map((a) => a.dir);
  for (const yes of [true, false]) { await ask(MAYA, TOM); const a = await p(); w.meanwhile(() => w.ok(MAYA, 'chat.unask', a)); assert.match(await w.no(TOM, 'chat.answer', { ...a, body: { yes } }), /^not_found: They’ve taken it back/); assert.equal(await chats(), 0); }
  // (a no stands though it's taken back as it's said)
  await ask(MAYA, TOM); const a = await p(); w.meanwhile(() => w.ok(TOM, 'chat.answer', { ...a, body: { yes: false } })); await w.ok(MAYA, 'chat.unask', a); assert.deepEqual(w.touched, [MAYA]); await ask(MAYA, TOM); assert.deepEqual([w.told, await his()], [[], []]); await w.DB.prepare('DELETE FROM asks').run();
  await ask(MAYA, TOM); const b = await p(); w.meanwhile(() => w.ok(MAYA, 'chat.unask', b)); assert.equal((await ask(TOM, MAYA)).state, 'asked', 'she doesn’t want to any more'); assert.equal(await chats(), 0); await w.DB.prepare('DELETE FROM asks').run();
  w.meanwhile(() => w.ok(TOM, 'chat.block', { params: { account: MAYA } })); await ask(MAYA, TOM); assert.deepEqual([w.told, await his()], [[], []]); await w.ok(TOM, 'chat.unblock', { params: { account: MAYA } }); await w.DB.prepare('DELETE FROM asks').run(); w.meanwhile(() => ask(TOM, MAYA)); assert.equal((await ask(MAYA, TOM)).state, 'friends'); assert.equal(await chats(), 1);
  const l = { body: { code: code((await w.ok(MAYA, 'chat.link')).url) } }; w.meanwhile(() => w.ok(ADA, 'chat.ask', l)); await person(w.DB, 'acc_carol'); assert.match(await w.no('acc_carol', 'chat.ask', l), /^not_found: This link has been used/); assert.deepEqual([await chats(), (await chatsFor(w.DB, 'acc_carol')).length], [2, 0]);
});
test('oneself, and someone she’s blocked, are said plainly', async () => {
  const w = await chat(); assert.match(await w.no(MAYA, 'chat.ask', { body: { handle: 'Maya' } }), /That’s you/); assert.equal((await w.ok(MAYA, 'chat.find', { body: { handle: 'maya' } }))!.account, MAYA); await w.ok(MAYA, 'chat.block', { params: { account: TOM } }); assert.match(await w.no(MAYA, 'chat.ask', { body: { account: TOM } }), /^cannot: You’ve blocked them/);
});
test('forty a day, whoever they’re for and whatever comes of it', async () => {
  const w = await chat(); for (let i = 0; i < DAILY.asks; i++) await w.ok(MAYA, 'chat.ask', { body: { handle: i % 2 ? 'nobody' : 'tom' } }); for (const handle of ['nobody', 'ada', 'tom']) assert.match(await w.no(MAYA, 'chat.ask', { body: { handle } }), /That’s all for today/, handle); assert.equal((await w.ok(ADA, 'chat.ask', { body: { handle: 'maya' } })).state, 'asked');
  assert.deepEqual(await asksFor(w.DB, ADA).then((x) => x.map((a) => a.dir)), ['out'], 'and one past that isn’t kept');
});
test('fifty may be waiting at once', async () => {
  const many = Array.from({ length: 52 }, (_, i) => `acc_p${i}`), w = await chat({ people: [MAYA, ...many] }); for (const [i, to] of many.slice(0, 50).entries()) await w.DB.prepare('INSERT INTO asks (id, "by", "to", "at") VALUES (?1, ?2, ?3, 1)').bind(`ask_${i}`, MAYA, to).run();
  for (const b of [{ account: many[51]! }, { handle: 'nobody' }]) assert.match(await w.no(MAYA, 'chat.ask', { body: b }), /^cannot: 50 people haven’t answered/); assert.equal((await w.ok(MAYA, 'chat.ask', { body: { account: many[3]! } })).state, 'asked', 'one that’s waiting already'); await w.ok(MAYA, 'chat.unask', { params: { id: 'ask_0' } }); await w.ok(MAYA, 'chat.ask', { body: { account: many[51]! } });
});
test('a link makes two people friends, once, and isn’t kept as it is', async () => {
  const w = await chat(), { url, until } = await w.ok(MAYA, 'chat.link'); assert.match(url, /^https:\/\/2\.inflite\.ai\/people\/ask#[\w-]{32}$/); assert.ok(Math.abs(+new Date(until) - Date.now() - 7 * DAY) < 60_000); assert.equal(JSON.stringify([await all(w.DB, 'SELECT * FROM links'), await all(w.DB, 'SELECT * FROM once')]).includes(code(url)), false);
  assert.deepEqual(await w.ok(TOM, 'chat.link.read', { body: { code: code(url) } }), { account: MAYA, name: 'Maya' }); assert.match(await w.no(MAYA, 'chat.ask', { body: { code: code(url) } }), /your own link/); assert.deepEqual(await w.ok(MAYA, 'chat.link.read', { body: { code: code(url) } }), { account: MAYA, name: 'Maya' });
  const two = await Promise.all([w.call(TOM, 'chat.ask', { body: { code: code(url) } }), w.call(ADA, 'chat.ask', { body: { code: code(url) } })]); assert.equal(two.filter((r) => r.ok).length, 1, 'and two at once can’t both use it'); assert.equal((await chatsFor(w.DB, MAYA)).length, 1); for (const n of ['chat.ask', 'chat.link.read'] as const) assert.match(await w.no(ADA, n, { body: { code: code(url) } }), /^not_found: This link has been used, or has run out/);
});
test('a link tells whoever made it, runs out after a week, and does nothing across a block', async () => {
  const w = await chat(), link = async (by: string) => code((await w.ok(by, 'chat.link')).url), a = await link(MAYA); assert.equal((await w.ok(TOM, 'chat.ask', { body: { code: a } })).state, 'friends'); assert.deepEqual(w.told, [`${MAYA}: Tom: You can chat now`]);
  const b = await link(MAYA); assert.equal((await w.ok(TOM, 'chat.ask', { body: { code: b } })).state, 'friends', 'they’re friends already'); assert.equal((await all(w.DB, 'SELECT 1 FROM links')).length, 1, 'so it’s left for somebody else'); await w.DB.prepare('UPDATE links SET until = ?1').bind(Date.now() - 1).run(); assert.match(await w.no(ADA, 'chat.ask', { body: { code: b } }), /has run out/);
  const c = await link(MAYA); assert.equal((await all(w.DB, 'SELECT 1 FROM links')).length, 1, 'the old one’s gone'); await w.ok(MAYA, 'chat.block', { params: { account: ADA } }); for (const n of ['chat.ask', 'chat.link.read'] as const) assert.match(await w.no(ADA, n, { body: { code: c } }), /has run out/); const d = await link(ADA); assert.match(await w.no(MAYA, 'chat.ask', { body: { code: d } }), /You’ve blocked them/);
  for (let i = 1; i < 5; i++) await link(MAYA); assert.match(await w.no(MAYA, 'chat.link'), /^cannot: Five of your links/); assert.equal(await w.no(ADA, 'chat.link'), 'yes');
});
test('someone who comes by a friend’s invitation can chat with them at once, and nobody’s told while chats are in the older InFlite', async () => {
  const w = await chat(), p = w.system(TOM), { chat: id } = await w.ok(p, 'chat.pair', { body: { other: MAYA } }); assert.deepEqual(w.told, [`${MAYA}: Tom: You can chat now`]); assert.equal((await w.ok(p, 'chat.pair', { body: { other: MAYA } })).chat, id); assert.match(await w.no(p, 'chat.pair', { body: { other: 'acc_nobody' } }), /^cannot/); assert.match(await w.no(TOM, 'chat.pair', { body: { other: ADA } }), /^not_found/, 'only the front door may');
  const x = await chat({ home: 'gen1' }); await x.ok(x.system(TOM), 'chat.pair', { body: { other: MAYA } }); assert.deepEqual(x.told, []); assert.deepEqual(x.touched, [MAYA, TOM]);
});
test('an invitation taken again doesn’t bring back a friendship that’s ended since, though a new one does', async () => {
  const w = await chat(), p = w.system(TOM), { chat: id } = await w.ok(p, 'chat.pair', { body: { other: MAYA, again: true } }), on = async () => (await w.DB.prepare('SELECT ended FROM chats WHERE id = ?').bind(id).first<{ ended: number | null }>())!.ended === null; assert.ok(await on(), 'the first time never got this far');
  await w.ok(p, 'chat.pair', { body: { other: MAYA, again: true } }); assert.ok(await on()); await w.ok(MAYA, 'chat.end', { params: { id } }); assert.match(await w.no(p, 'chat.pair', { body: { other: MAYA, again: true } }), /^cannot/); assert.equal(await on(), false); await w.ok(p, 'chat.pair', { body: { other: MAYA } }); assert.ok(await on());
});
test('someone who hasn’t come across can be asked, and isn’t sent anything', async () => {
  const w = await chat(); await person(w.DB, 'old_7', { gen1: '7' }); assert.equal((await w.ok(MAYA, 'chat.ask', { body: { account: 'old_7' } })).state, 'asked'); assert.deepEqual([w.told, w.touched], [[], [MAYA]]); assert.ok((await asksFor(w.DB, MAYA)).every((a) => isOld(a.who.account) && !a.who.came));
});
test('what a device has of who’s asked is right from what’s changed alone', async () => {
  const w = await chat(), d = [MAYA, TOM].map((a) => device(w.DB, a)), right = async (why: string) => { for (const x of d) { await x.sync(); await x.right(why); } }, id = async () => (await asksFor(w.DB, MAYA))[0]!.id;
  await w.ok(MAYA, 'chat.ask', { body: { account: TOM } }); await right('asked'); await w.ok(TOM, 'chat.answer', { params: { id: await id() }, body: { yes: false } }); await right('no'); await w.ok(MAYA, 'chat.unask', { params: { id: await id() } }); await right('taken back'); await w.ok(MAYA, 'chat.ask', { body: { account: TOM } }); await right('asked again');
  await w.ok(TOM, 'chat.block', { params: { account: MAYA } }); await right('blocked'); await w.ok(TOM, 'chat.unblock', { params: { account: MAYA } }); await right('unblocked'); await w.ok(TOM, 'chat.ask', { body: { account: MAYA } }); await right('friends'); assert.equal(d[0]!.has.chats.size, 1);
});
