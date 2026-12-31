// A chat's notice, as each device has been told to show it: what sw-chat.ts makes of what's sent, with Chat's own service behind it and a device's own keys, and what the service
// worker does with that. The words are only ever in the notice. (Invented people, all of them.)
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { signal } from '@preact/signals'; import { addressOf } from '@inflite/client'; import { mineOf, newAccountKey, newKeys, oneTimePair, openKeys, wrapTo } from '@inflite/crypto'; import type { ChatRow } from '@inflite/contract';
import { tellSaid, type Notice } from '../../services/chat/src/tell.ts'; import { SOME, newestAt, noticeOf, type NoticeDeps, type Sent } from '../src/sw-chat.ts'; import { clears, type Told } from '../src/chat/notice.ts'; import { memoryChats, type ChatDb, type Write } from '../src/chat/store.ts'; import type { Draft } from '../src/chat/index.ts';
import { ADA, MAYA, NAN, TOM, nap, newKey, phone, world, type Phone, type World } from './chat-world.ts';

/* ---- what it says ---- */
interface Hands { shows?: 'words' | 'names' | 'none' | null; newest?: NoticeDeps['newest']; pause?: NoticeDeps['pause']; app?: NoticeDeps['app']; /** what's written down of when InFlite last said who this is */ meta?: Record<string, unknown> }
/** Maya, with an account key kept on her device as session.ts keeps it, and everyone else. `sent` is what InFlite would send her now, and `shown` what her device makes of it with nothing of InFlite open. */
async function run(others: string[], go: (o: { w: World; on: (a: string) => Promise<Phone>; maya: Phone; put: (d: Phone, chat: string, b: Draft | string) => Promise<void>; sent: (chat: string, held?: number) => Promise<Sent>; shown: (m: Sent, o?: Hands) => Promise<Sent>; asked: string[]; wrote: () => number }) => Promise<void>, before?: (w: World) => Promise<void>) {
  const w = await world(others), ak = newAccountKey(), k = await newKeys(ak, 1); await w.enter(MAYA, await mineOf((await openKeys(ak, k.sealed)).chat)); await before?.(w);
  const pair = await oneTimePair(), here = { wrap: await wrapTo(ak, 1, 'device', 'dev_1', pair.key), privateKey: pair.privateKey, sealed: k.sealed }, all: Phone[] = [], asked: string[] = []; let written = 0;
  const on = async (a: string) => { const d = await phone(w, a); all.push(d); return d; }, maya = await on(MAYA); maya.db.heard((x) => { written += x.length; });
  const kept = (shows: Hands['shows']): Record<string, unknown> => ({ 'meta account': MAYA, [`keys ${MAYA} device`]: here, ...(shows ? { [`keys ${MAYA} chat.show`]: shows } : {}) });
  try {
    await go({ w, on, maya, asked, wrote: () => written,
      async put(d, chat, b) { await d.h.say(chat, typeof b === 'string' ? { t: b } : b); await d.gone(); },
      async sent(chat, held = 1) {
        await w.DB.prepare('UPDATE members SET held = ?3, owed = 1, told = NULL WHERE chat = ?1 AND account = ?2').bind(chat, MAYA, held).run(); const n = (await tellSaid({ DB: w.DB }, chat, Date.now())).find((x: Notice) => x.account === MAYA)!; assert.ok(n, 'she’s told'); const { kind: _, account: _a, ...m } = n as Notice & { kind: string }; return m;
      },
      shown: (m, { shows = 'words', meta = {}, ...o } = {}) => noticeOf({
        app: async () => ({ get: async (t, key) => ({ ...kept(shows), ...meta })[`${t} ${key}`], end() {} }), chats: async (a) => a === MAYA ? { get: (t, key) => maya.db.get(t as 'chats', key), end() {} } : null,
        newest: async (chat, limit) => { asked.push(`${chat} ${limit}`); return maya.call('chat.older', { params: { id: chat }, query: { limit } }); }, pause: () => new Promise(() => {}), ...o })(m),
    });
  } finally { for (const d of all) d.stop(); await nap(20); }
}
/** A chat of two, and one of three. */
const two = (w: World) => w.pair(MAYA, TOM);
async function three({ w, maya, on }: { w: World; maya: Phone; on: (a: string) => Promise<Phone> }) { await w.pair(MAYA, TOM); await w.pair(MAYA, ADA); await maya.look(); const tom = await on(TOM), ada = await on(ADA), c = await maya.h.group('Sunday riders', [TOM, ADA]); for (const d of [maya, tom, ada]) await d.look(); return { c, tom, ada }; }

test('names and words: what was said, and the same with only a name, or with neither', () => run([TOM], async ({ w, on, maya, put, sent, shown, asked }) => {
  const c = await two(w); await maya.look(); const tom = await on(TOM); await put(tom, c, 'Eight at the bridge?'); await maya.look(); const m = await sent(c); assert.deepEqual([m.title, m.body, m.tag, m.chat], ['Tom', 'Sent you a message', c, c]);
  assert.deepEqual(await shown(m), { ...m, body: 'Eight at the bridge?' }); assert.deepEqual(asked, [`${c} ${SOME}`]);
  for (const shows of ['names', null] as const) assert.deepEqual(await shown(m, { shows }), m); assert.deepEqual(await shown(m, { shows: 'none' }), { ...m, title: 'InFlite', body: 'You have a new message' }); assert.equal(asked.length, 1, 'nothing’s fetched for a name, or for none');
}));
test('30 days with no word from InFlite of who this is: the words aren’t opened with what’s kept here, and it’s as it was sent', () => run([TOM], async ({ w, on, maya, put, sent, shown, asked }) => {
  const c = await two(w); await maya.look(); const tom = await on(TOM); await tom.look(); await put(tom, c, 'Tea?'); const m = await sent(c), DAY = 864e5, ago = (days: number) => ({ 'meta sure': Date.now() - days * DAY }); assert.ok(JSON.stringify(await shown(m, { meta: ago(29) })).includes('Tea?')); asked.length = 0;
  for (const meta of [ago(31), /* and with the clock put back */ { 'meta sure': Date.now() + DAY, 'meta gone': { of: Date.now() + DAY, ms: 31 * DAY, last: Date.now() + 32 * DAY } }]) { if ('meta gone' in meta) meta['meta gone'].of = meta['meta sure']; assert.ok(!JSON.stringify(await shown(m, { meta })).includes('Tea?')); assert.deepEqual(await shown(m, { meta }), await shown(m, { shows: 'names' })); } assert.deepEqual(asked, []);
}));
test('every one it’s about is there, oldest first, and none that it isn’t', () => run([TOM], async ({ w, on, maya, put, sent, shown }) => {
  const c = await two(w); await maya.look(); const tom = await on(TOM); await put(tom, c, 'An old one'); await put(maya, c, 'Yes'); for (const t of ['Eight?', 'Or nine', 'Bring lights']) await put(tom, c, t); const m = await sent(c, 3); assert.equal(m.body, 'Sent you 3 messages');
  assert.equal((await shown(m)).body, 'Eight?\nOr nine\nBring lights'); assert.equal((await shown(m, { shows: 'none' })).body, 'You have 3 new messages'); await tom.h.send.takeBack(await tom.said(c, 'Bring lights')); await tom.gone(); assert.equal((await shown(await sent(c, 2))).body, 'Sent you 2 messages\nOr nine', 'one that’s taken back isn’t said');
}));
test('when there are more than it has the words of, it says how many as well', () => run([TOM], async ({ w, on, maya, put, sent, shown }) => {
  const c = await two(w); await maya.look(); const tom = await on(TOM), all = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']; for (const t of all) await put(tom, c, t); assert.equal((await shown(await sent(c, 7))).body, ['Sent you 7 messages', ...all.slice(-SOME)].join('\n'));
}));
test('one that’s taken back before this device hears of it doesn’t bring back an earlier one, already read', () => run([TOM], async ({ w, on, maya, put, sent, shown }) => {
  const c = await two(w); await maya.look(); const tom = await on(TOM), back = async (t: string) => { await put(tom, c, t); const m = await sent(c); await tom.h.send.takeBack(await tom.said(c, t)); await tom.gone(); return m; };
  // (read on her phone, and this one hasn't been told; and then read here)
  await put(tom, c, 'An old one'); await w.ok(MAYA, 'chat.read', { params: { id: c }, body: { upto: (await tom.db.page(c, { most: 1 }))[0]!.at } }); let m = await back('Forget it'); assert.deepEqual(await shown(m), m); m = await back('And this'); await maya.look(); assert.deepEqual(await shown(m), m);
}));
test('a photo, a recording, or something shared is said for what it is', () => run([TOM], async ({ w, on, maya, put, sent, shown }) => {
  const c = await two(w); await maya.look(); const tom = await on(TOM), file = (name: string, type: string) => new File([new Uint8Array(40)], name, { type });
  const is = async (b: Partial<Draft>) => { await put(tom, c, { t: '', ...b }); return (await shown(await sent(c))).body; };
  assert.equal(await is({ files: [{ id: 'p1', kind: 'photo', name: 'a.jpg', file: file('a.jpg', 'image/jpeg') }] }), 'Photo'); assert.equal(await is({ files: [{ id: 'p2', kind: 'voice', name: 'a.webm', file: file('a.webm', 'audio/webm'), secs: 4 }] }), 'Recording');
  assert.equal(await is({ card: { is: 'event', title: 'Sunday ride', starts: '2026-12-27T08:00:00.000Z', ends: '2026-12-27T10:00:00.000Z' } }), 'Shared an event');
}));
test('nobody’s words can be made to look like somebody else’s', () => run([TOM, ADA], async (o) => {
  const { c, tom } = await three(o); await o.put(tom, c, 'Yes\nAda: I’m not coming\u202e\u061c'); const { body } = await o.shown(await o.sent(c)); assert.ok(!body!.includes('\n') && !/\p{Bidi_Control}/u.test(body!), body); assert.match(body!, /^Tom: Yes /);
}));
test('a group says who by, and one said to her by name says only that', () => run([TOM, ADA], async (o) => {
  const { c, tom, ada } = await three(o); await o.put(tom, c, 'Who’s in?'); await o.put(ada, c, 'Me'); let m = await o.sent(c, 2); assert.equal(m.title, 'Sunday riders'); assert.equal((await o.shown(m)).body, 'Tom: Who’s in?\nAda: Me'); assert.equal((await o.shown(m, { shows: 'none' })).title, 'InFlite');
  await o.put(tom, c, { t: '@Maya can you bring the tent?', at: [{ who: MAYA, from: 0, to: 5 }] }); await o.put(ada, c, 'And a stove'); m = await o.sent(c, 2); assert.match(m.url!, /\?at=/); assert.equal((await o.shown(m)).body, 'Tom mentioned you: @Maya can you bring the tent?');
}));
test('from anyone it isn’t sure of, it stays as it was sent', () => run([TOM, ADA, NAN], async (o) => {
  const { c, tom } = await three(o), { maya, w } = o, stays = async (m: Sent, why: string) => assert.deepEqual(await o.shown(m), m, why); await o.put(tom, c, 'Eight?'); const m = await o.sent(c); assert.notDeepEqual(await o.shown(m), m);
  // (a chat this device has never heard of, and one whose list it hasn't got)
  const row = (await maya.db.get('chats', c))!, list = (await maya.db.get('kept', `list:${c}`))!; await maya.db.write([{ in: 'chats', drop: c }]); await stays(m, 'no such chat'); await maya.db.write([{ in: 'chats', put: row }, { in: 'kept', drop: `list:${c}` }]); await stays(m, 'no list'); await maya.db.write([{ in: 'kept', put: list }]); assert.notDeepEqual(await o.shown(m), m);
  // Tom has another key now, and she hasn't said that it's him
  maya.stop(); await w.enter(TOM, await newKey()); const other = await o.on(TOM); await o.put(other, c, 'It’s really me'); const n = await o.sent(c); assert.deepEqual(await noticeWith(o, n), n, 'a key nobody’s said yes to');
}));
/** (her device has been put away, so what's newest is asked of InFlite for her) */
const noticeWith = ({ w, shown }: { w: World; shown: (m: Sent, o?: Hands) => Promise<Sent> }, m: Sent) => shown(m, { newest: (id, limit) => w.ok(MAYA, 'chat.older', { params: { id }, query: { limit } }) });
test('someone InFlite put in a group, that nobody there did, isn’t given a voice', () => run([TOM, ADA, NAN], async (o) => {
  const { c } = await three(o), { w, maya } = o; await w.pair(TOM, NAN); const two = await w.pair(MAYA, NAN); await maya.look(); maya.stop(); await w.DB.prepare('INSERT INTO members (chat, account, joined, "read") VALUES (?1, ?2, 1, 1)').bind(c, NAN).run();
  const nan = await phone(w, NAN); try { const { newId } = await import('@inflite/server'), { sealSaid } = await import('@inflite/crypto'), id = newId('msg'), to = Object.fromEntries([MAYA, TOM, ADA, NAN].map((a) => [a, w.mine(a).key])), n = (await w.row(c))!.list;
    await w.ok(NAN, 'chat.say', { params: { id: c, msg: id }, body: { list: n, files: [], ...await sealSaid(w.mine(NAN), { kind: 'said', chat: c, id, n: 0 }, { v: 1, t: 'Hello all' }, to) } as never }); const m = await o.sent(c); assert.deepEqual(await noticeWith(o, m), m);
    // (in a chat of their own she's who she says)
    await o.put(nan, two, 'Hello you'); assert.equal((await noticeWith(o, await o.sent(two))).body, 'Hello you'); } finally { nan.stop(); }
}));
test('words that don’t come, come late, or aren’t here to open leave it as it was sent', () => run([TOM], async ({ w, on, maya, put, sent, shown }) => {
  const c = await two(w); await maya.look(); await put(await on(TOM), c, 'Eight?'); const m = await sent(c); let gone = false;
  assert.deepEqual(await shown(m, { newest: () => Promise.reject(new Error('offline')) }), m); assert.deepEqual(await shown(m, { pause: async () => { await nap(60); }, newest: (_c, _n, s) => new Promise((_, no) => { s.addEventListener('abort', () => { gone = true; no(s.reason as Error); }); }) }), m); assert.ok(gone, 'it’s let go of');
  // (nobody's signed in, or what they chose can't be read: it might be that no name's to be shown)
  const none = { ...m, title: 'InFlite', body: 'You have a new message' }; assert.deepEqual(await shown(m, { app: async () => null }), none); assert.deepEqual(await shown(m, { app: () => Promise.reject(new Error('broken')) }), none); assert.deepEqual(await shown(m, { app: () => new Promise(() => {}), pause: async () => {} }), none);
}));
test('someone who wants no names from any of their devices isn’t shown words on this one, and nothing’s written down', () => run([TOM], async ({ w, on, maya, put, sent, shown, asked, wrote }) => {
  const c = await two(w); await maya.look(); await put(await on(TOM), c, 'Eight?'); await maya.look(); const m = await sent(c), before = wrote(); await shown(m); assert.equal(wrote(), before); const plain = { ...m, title: 'InFlite', body: 'You have a new message' }, n = asked.length; assert.deepEqual(await shown(plain), plain); assert.equal(asked.length, n);
}));
test('with neither, a mark, an answer or an ask says no name', () => run([TOM], async ({ shown }) => {
  const is = async (m: Sent) => { const n = await shown(m, { shows: 'none' }); return [n.title, n.body]; };
  assert.deepEqual(await is({ title: 'Tom', body: 'Reacted to your message', url: '/people/chat/cht_1?at=msg_1', tag: 'msg_1' }), ['InFlite', 'There’s something new in your chats']); assert.deepEqual(await is({ title: 'Someone wants to chat', body: 'Tom', url: '/people', tag: 'ask acc_tom' }), ['InFlite', 'Someone wants to chat']);
}));
test('it asks where the app would', () => { assert.equal(newestAt('cht_1', SOME), addressOf('chat.older', { params: { id: 'cht_1' }, query: { limit: SOME } })); });

/* ---- the worker ---- */
interface Shown { title: string; body?: string; tag: string; data: { url: string }; close(): void }
/** sw.js as a browser runs it, with what it's shown, and `chat` in place of sw-chat.ts. */
function worker(chat?: (m: Sent) => Promise<Sent>) {
  const on: Record<string, (e: unknown) => void> = {}, src = readFileSync(join(import.meta.dirname, '../public/sw.js'), 'utf8').replace("'__APP__'", '"InFlite"').replace('__FILES__', '[]'); let up: Shown[] = []; const all: string[] = [], ran: string[] = [];
  const registration = { getNotifications: async (o?: { tag?: string }) => up.filter((n) => !o?.tag || n.tag === o.tag), async showNotification(title: string, o: Omit<Shown, 'title' | 'close'>) { const n: Shown = { title, ...o, tag: o.tag ?? '', close() { up = up.filter((x) => x !== n); } }; up = [...up.filter((x) => !n.tag || x.tag !== n.tag), n]; all.push(`${title}: ${o.body}`); } };
  const self: Record<string, unknown> = { addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; }, registration, clients: { matchAll: async () => [] } };
  new Function('self', 'caches', 'fetch', 'location', 'setTimeout', 'importScripts', src)(self, {}, () => Promise.reject(new Error('none')), { origin: 'https://in.example' }, setTimeout, (f: string) => { ran.push(f); if (!chat) throw new Error('it isn’t there'); self.chatNotice = chat; });
  const send = (t: string, e: object) => { let done: Promise<unknown> = Promise.resolve(); on[t]!({ ...e, waitUntil: (p: Promise<unknown>) => { done = p; } }); return done; };
  return { all, ran, get up() { return up.map((n) => n.tag).sort(); }, push: (m: Sent) => send('push', { data: { json: () => m } }), told: (m: unknown) => send('message', { data: m }) };
}
const C = 'cht_1', same = async (m: Sent) => m;
test('reading a chat takes its notices away: a message’s, a mark’s and an answer’s go; one that didn’t go stays, and so does another chat’s', async () => {
  const s = worker(same), put = async () => { for (const [tag, url] of [[C, `/people/chat/${C}`], ['msg_mark', `/people/chat/${C}?at=msg_mark`], ['msg_answer', `/people/group/${C}?at=msg_answer`], [`later ${C}`, `/people/chat/${C}`], ['cht_12', '/people/chat/cht_12'], ['day', '/day'], ['ask acc_tom', '/people']]) await s.push({ title: 'Tom', body: 'x', tag, url }); };
  await put(); assert.equal(s.up.length, 7); await s.told({ t: 'read', chats: [C] }); assert.deepEqual(s.up, ['ask acc_tom', 'cht_12', 'day', `later ${C}`]);
  await put(); await s.told({ t: 'out' }); assert.deepEqual(s.up, [], 'with nobody here, nothing of what was said to them is'); await put(); await s.told({ t: 'read' }); await s.told(null); assert.equal(s.up.length, 7);
});
test('signed out, nothing said to them is left up, whatever it was about', async () => {
  const s = worker(same); for (const [tag, url] of [[C, `/people/chat/${C}`], ['rem_1', '/item/evt_1'], ['mail_1', '/mail/t_1'], ['', '/day']]) await s.push({ title: 'Lunch, 13:00', body: 'x', tag, url } as never); assert.equal(s.up.length, 4); await s.told({ t: 'out' }); assert.deepEqual(s.up, []);
});
test('they’re shown in the order they came, though the first one’s words took longer', async () => {
  const s = worker(async (m) => { await nap(m.body === '1' ? 60 : 0); return m; }), of = (body: string, tag = C) => s.push({ title: 'Tom', body, tag, url: `/people/chat/${tag}` }); await Promise.all([of('1'), of('2'), of('3', 'cht_2')]); assert.deepEqual(s.all, ['Tom: 3', 'Tom: 1', 'Tom: 2']); assert.deepEqual(s.up, [C, 'cht_2']); assert.equal(new Set(s.ran).size, 1);
});
test('one that’s read while its words are being opened doesn’t stay', async () => {
  const s = worker(async (m) => { await nap(40); return m; }), p = s.push({ title: 'Tom', body: 'x', tag: C, url: `/people/chat/${C}` }); await s.told({ t: 'read', chats: [C] }); await p; assert.deepEqual([s.up, s.all.length], [[], 1], 'a browser wants one shown for each, all the same');
  await s.push({ title: 'Tom', body: 'y', tag: C, url: `/people/chat/${C}` }); assert.deepEqual(s.up, [C], 'and the next one does');
  // (one with no tag doesn't take everything else with it: asked for those with none, a browser gives them all)
  await s.push({ title: 'Your day', body: 'x', url: '/day', tag: 'day' }); const q = s.push({ title: 'Tom', body: 'z', url: `/people/chat/${C}` }); await s.told({ t: 'read', chats: [C] }); await q; assert.deepEqual(s.up, ['day']);
});
test('only a chat’s is asked about, and one that can’t be is shown with no name', async () => {
  const s = worker(); await s.push({ title: 'Your day', body: 'Three things', url: '/day', tag: 'day' }); assert.deepEqual([s.ran.length, s.all], [0, ['Your day: Three things']]); await s.push({ title: 'Tom', body: 'Sent you a message', url: `/people/chat/${C}`, tag: C, chat: C }); assert.equal(s.all[1], 'InFlite: There’s something new in your chats'); await s.push(undefined as never); assert.equal(s.all[2], 'InFlite: undefined');
  await s.push({ title: 'A message didn’t go', body: 'Open it to send it again', url: `/people/chat/${C}`, tag: `later ${C}` }); assert.equal(s.all[3], 'A message didn’t go: Open it to send it again', 'there’s nobody’s name in that');
});

/* ---- the page ---- */
test('the page says which chats have been read, wherever that was, and never one that hasn’t', async () => {
  const db: ChatDb = memoryChats(), said: Told[] = [], seen = signal(true), row = (id: string, mine: Partial<ChatRow['mine']>): Write => ({ in: 'chats', put: { id, kind: 'pair', people: [], mine: { read: '2026-12-01T00:00:00.000Z', unread: 0, again: false, ...mine } } as never }); await db.write([row('a', { unread: 2 }), row('b', {})]);
  const n = clears(db, seen, (m) => { said.push(m); }), took = async (...w: Write[]) => { said.length = 0; await db.write(w); await nap(5); return said.flatMap((m) => m.t === 'read' ? m.chats : []); }; await n.ready; const LATER = '2026-12-02T00:00:00.000Z';
  assert.deepEqual(await took(row('b', { pinned: true } as never)), [], 'a mark on something of hers comes with nothing new to read'); assert.deepEqual(await took(row('c', {})), [], 'nor does a chat that’s new'); assert.deepEqual(await took(row('a', { unread: 1, read: LATER })), [], 'there’s more to read');
  assert.deepEqual(await took(row('a', { read: LATER, again: true })), [], 'she’s marked it unread'); assert.deepEqual(await took(row('a', { unread: 1, read: LATER })), []); assert.deepEqual(await took(row('a', { read: LATER })), ['a']); assert.deepEqual(await took(row('b', { read: LATER })), ['b']); assert.deepEqual(await took({ in: 'chats', drop: 'c' }), ['c'], 'nor is there anything to read in one that’s gone');
  said.length = 0; n.here('a', true); assert.deepEqual(said, [{ t: 'read', chats: ['a'] }]); n.here('a', true, true); assert.equal(said.length, 1, 'not at every letter'); seen.value = false; n.here('a', true); assert.equal(said.length, 1, 'nobody’s looking'); seen.value = true; assert.equal(said.length, 2, 'and now they are'); n.here('a', false); seen.value = false; seen.value = true; assert.equal(said.length, 2); n.stop(); assert.deepEqual(await took(row('a', { unread: 1 }), row('a', { read: '2026-12-03T00:00:00.000Z' })), []);
});
test('and tells the iPhone app the same, with when that was so, and nothing of what’s still waiting', async () => {
  const db: ChatDb = memoryChats(), said: { chats: string[]; at: string }[] = [], seen = signal(true), row = (id: string, mine: Partial<ChatRow['mine']>): Write => ({ in: 'chats', put: { id, kind: 'pair', people: [], mine: { read: '2026-12-01T00:00:00.000Z', unread: 0, again: false, ...mine } } as never }); await db.write([row('a', { unread: 2 }), row('b', {}), row('c', { unread: 1 })]);
  const n = clears(db, seen, () => {}, (chats, at) => { said.push({ chats, at }); }); await n.ready; assert.equal(said.length, 0, 'not as it opens: only what’s been read since'); const LATER = '2026-12-02T00:00:00.000Z', from = Date.now();
  await db.write([row('b', { pinned: true } as never)]); await nap(5); assert.equal(said.length, 0, 'a mark on something in a chat that’s read already comes with nothing new to read, so its notice stays');
  await db.write([row('a', { read: LATER }), row('c', { unread: 3 })]); await nap(5); assert.deepEqual(said.map((x) => x.chats), [['a']]); const at = Date.parse(said[0]!.at); assert.ok(at >= from && at <= Date.now(), 'when it was found out, not when what was read was said'); n.stop();
});
