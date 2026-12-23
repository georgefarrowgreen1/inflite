// Looking for what was said, on this device alone.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { signal } from '@preact/signals'; import type { Said } from '@inflite/contract';
import type { Body, Chat, Found } from '../src/chat/index.ts'; import { MOST_FOUND, allIn, matched, searcher, wordsOf } from '../src/chat/search.ts'; import { memoryChats, newTurn } from '../src/chat/store.ts';
import { ADA, MAYA, TOM } from './chat-world.ts';

const shows = (f: Pick<Found, 'sub' | 'marks'>) => { let s = ''; let at = 0; for (const [a, z] of f.marks) { s += `${f.sub.slice(at, a)}[${f.sub.slice(a, z)}]`; at = z; } return s + f.sub.slice(at); };
const them = (account: string, name: string) => ({ account, name, avatar: null, online: false, lastSeen: null, came: true, keyChanged: false, checked: false }), chatOf = (id: string, name: string, o: Partial<Chat> = {}) => ({ id, kind: 'friend', name, people: [them(TOM, 'Tom Reyes'), them(ADA, 'Ada Bell')], ...o }) as Chat;
/** A device with these said in it, oldest first. What's sealed here is only written down: opening it for real is open.ts's. */
async function having(all: [chat: string, by: string, what: string | Body, more?: Partial<Said>][], o: { chats?: Chat[]; quiet?: () => Promise<unknown> } = {}) {
  const { chats = [chatOf('cht_tom', 'Tom Reyes'), chatOf('cht_ride', 'Sunday riders', { kind: 'group' })] } = o;
  const db = memoryChats(), bodies = new Map<string, Body>(); let opened = 0;
  await db.write(all.map(([chat, by, what, more], i) => { const id = `msg_${i}`; bodies.set(id, typeof what === 'string' ? { v: 1, t: what } : what); return { in: 'said', put: { id, chat, by, at: new Date(17e11 + i * 1000).toISOString(), form: 2, n: 0, files: [], ...more } as Said }; }));
  const find = searcher({ db, account: MAYA, shown: { chats: signal(chats), words: async (some) => { opened += some.length; return new Map(some.map((s) => [s.id, { body: bodies.get(s.id)! }])); } }, pause: async () => {}, now: () => 17e11 + 864e5, ...(o.quiet ? { quiet: o.quiet } : {}) });
  return { db, find, bodies, get opened() { return opened; }, async sees(q: string, chat?: string) { return (await find(q, chat)).map(shows); } };
}

test('accents, part words and emoji are found', async () => {
  const d = await having([['cht_tom', TOM, 'Shall we meet at the café?'], ['cht_tom', MAYA, 'Yes. The CAFÉ by the quay'], ['cht_ride', ADA, 'Smørrebrød for Sunday 🚲'], ['cht_tom', TOM, 'Cafetière’s broken']]);
  assert.deepEqual(await d.sees('cafe'), ['Tom: [Cafe]tière’s broken', 'You: Yes. The [CAFÉ] by the quay', 'Tom: Shall we meet at the [café]?'], 'newest first, and who said it');
  assert.deepEqual(await d.sees('café'), await d.sees('CAFE')); assert.deepEqual(await d.sees('smorre'), ['Ada: [Smørre]brød for Sunday 🚲']); assert.deepEqual(await d.sees('🚲'), ['Ada: Smørrebrød for Sunday [🚲]']); assert.deepEqual(await d.sees('quay cafe'), ['You: Yes. The [CAFÉ] by the [quay]'], 'all the words, wherever they are');
  assert.deepEqual(await d.sees('cafetiere\'s'), ['Tom: [Cafetière’s] broken']); assert.deepEqual(await d.sees('a'), [], 'one letter’s too little'); assert.deepEqual(await d.sees('  '), []); assert.deepEqual(await d.sees('xyz'), []);
  const [f] = await d.find('smorre'); assert.deepEqual([f!.chatId, f!.title, f!.msg, f!.token, f!.at], ['cht_ride', 'Sunday riders', 'msg_2', 'msg_2', 17e11 + 2000]);
});
test('nothing’s found in a chat I’ve left', async () => {
  const d = await having([['cht_tom', TOM, 'the lamp oil'], ['cht_ride', ADA, 'lamp for the ride'], ['cht_gone', ADA, 'a lamp']], { chats: [chatOf('cht_tom', 'Tom Reyes', { over: 'ended' }), chatOf('cht_ride', 'Sunday riders', { kind: 'group', over: 'left' })] });
  assert.deepEqual(await d.sees('lamp'), ['Tom: the [lamp] oil'], 'one that’s only ended is still theirs to read'); assert.deepEqual(await d.sees('lamp', 'cht_ride'), []);
});
test('in one chat alone', async () => {
  const d = await having([['cht_tom', TOM, 'the lamp oil'], ['cht_ride', ADA, 'lamp for the ride']]); assert.deepEqual(await d.sees('lamp', 'cht_ride'), ['Ada: [lamp] for the ride']); assert.equal(d.opened, 1);
});
test('what’s been taken back, deleted here or only happened isn’t found, waiting to be told or not', async () => {
  const d = await having([['cht_tom', TOM, 'lamp one'], ['cht_tom', MAYA, 'lamp two'], ['cht_tom', MAYA, 'lamp three', { back: true }], ['cht_ride', ADA, 'lamp four', { note: { is: 'joined', who: [TOM] } } as never]]);
  await d.db.write([{ in: 'out', put: { turn: newTurn(), chat: 'cht_tom', id: 'msg_1', at: 1, tries: 0, do: 'back' } }]); assert.deepEqual(await d.sees('lamp'), ['Tom: [lamp] one']);
});
test('a file’s name, what a photo’s of, and what’s on a card are found', async () => {
  const f = { id: 'cfl_a', k: 'k', mime: 'x/y', size: 1 }, d = await having([['cht_tom', TOM, { v: 1, files: [{ ...f, kind: 'file', name: 'Ferry times.pdf' }] }], ['cht_tom', TOM, { v: 1, t: 'Look', files: [{ ...f, kind: 'photo', name: 'IMG_1.jpg', alt: 'The harbour at dusk' }] }], ['cht_tom', MAYA, { v: 1, card: { is: 'place', name: 'Quay House', address: '4 Harbour Road' } }], ['cht_tom', MAYA, { v: 1, card: { is: 'note', title: 'To bring', list: [{ t: 'Lamp oil', done: false }] } }]]);
  assert.deepEqual(await d.sees('harbour'), ['You: Quay House 4 [Harbour] Road', 'Tom: Look The [harbour] at dusk']); assert.deepEqual(await d.sees('ferry'), ['Tom: [Ferry] times.pdf']); assert.deepEqual(await d.sees('lamp'), ['You: To bring [Lamp] oil']); assert.deepEqual(await d.sees('img'), [], 'a camera’s own name for a photo isn’t anybody’s words');
});
test('a long one is cut round what was found, and never in half of an emoji', () => {
  const t = `${'It went on and on about nothing much. '.repeat(8)}Then the lighthouse keeper waved, ${'and so did we, for a while. '.repeat(6)}`, m = matched(t, ['lighthouse'])!; assert.match(shows(m), /^….{0,40}the \[lighthouse\] keeper waved.*…$/); assert.ok(m.sub.length < 110, m.sub);
  assert.equal(shows(matched('aaa', ['aa'])!), '[aa]a'); assert.equal(shows(matched('quayside', ['quay', 'ayside'])!), '[quayside]', 'two that meet are one'); const e = matched(`now ${'🚲'.repeat(60)}`, ['now'])!; assert.doesNotMatch(e.sub, /[\ud800-\udbff](?![\udc00-\udfff])/); assert.equal(matched('ﬁne', ['fine'])!.marks.length, 1);
  assert.deepEqual(wordsOf('  Café  CAFE '), ['cafe']); assert.equal(allIn({ v: 1 }), '');
});
test('five thousand are gone through in less than half a second, and no more are shown than anybody would read', async () => {
  const d = await having(Array.from({ length: 5000 }, (_, i) => ['cht_tom', TOM, i % 1000 ? `Message ${i}, about the ferry and the café by the quay` : `The lighthouse, number ${i}`] as [string, string, string])), /* (the work it takes, not how long it had to wait for whatever else this machine is doing) */ at = process.cpuUsage(), found = await d.find('lighthouse'), { user, system } = process.cpuUsage(at), took = (user + system) / 1000;
  assert.equal(found.length, 5); assert.ok(took < 400, `it took ${Math.round(took)} ms`); assert.equal((await d.find('ferry')).length, MOST_FOUND);
});
test('what’s said, changed and taken away after the first look is found as it is now', async () => {
  const d = await having([['cht_tom', TOM, 'the lamp oil'], ['cht_tom', TOM, 'another lamp'], ['cht_ride', ADA, 'no lamp']]); assert.equal((await d.sees('lamp')).length, 3); const rows = await d.db.all('said'), of = (id: string) => rows.find((s) => s.id === id)!;
  d.bodies.set('msg_9', { v: 1, t: 'a new lamp' }); d.bodies.set('msg_0', { v: 1, t: 'the lantern' }); await d.db.write([{ in: 'said', put: { ...of('msg_1'), id: 'msg_9', at: new Date(18e11).toISOString() } }, { in: 'said', put: { ...of('msg_0'), n: 1 } }, { in: 'said', drop: ['cht_ride', of('msg_2').at] }, { in: 'said', put: { ...of('msg_1'), back: true } }]);
  assert.deepEqual(await d.sees('lamp'), ['Tom: a new [lamp]']); assert.deepEqual(await d.sees('lantern'), ['Tom: the [lantern]']); await d.db.write([{ in: 'said', clear: true }]); assert.deepEqual(await d.sees('lamp'), []);
});
test('it’s all opened in quiet moments, a few at a time and the newest first, and only while they’re quiet', async () => {
  let on = () => {}, asked = 0; const quiet = () => { asked++; return new Promise<void>((ok) => { on = ok; }); }, turn = async () => { on(); await new Promise((ok) => setTimeout(ok, 5)); };
  const d = await having(Array.from({ length: 120 }, (_, i) => ['cht_tom', TOM, `number ${i}`] as [string, string, string]), { quiet }); await new Promise((ok) => setTimeout(ok, 5)); assert.deepEqual([asked, d.opened], [1, 0]);
  await turn(); assert.equal(d.opened, 0); const at: number[] = []; for (let i = 0; i < 4; i++) { await turn(); at.push(d.opened); } assert.deepEqual(at, [50, 100, 120, 120]); assert.equal(asked, 4, 'and then no more');
});
