// The number on InFlite's icon: what's counted, what the service worker makes of it while InFlite's shut, and that it's the number People shows. (Invented people, all of them.)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { addressOf } from '@inflite/client'; import type { ChatRow } from '@inflite/contract';
import { chatWaits, hushed, shownOn, type IconNote } from '../src/parts/icon-count.ts'; import { LETTERS, iconOf, syncAt, type IconDeps } from '../src/sw-icon.ts'; import type { Out } from '../src/chat/store.ts'; import { waitingSaid, type Conversation } from '../src/parts/talk.ts';

const NOW = Date.parse('2026-12-25T12:00:00Z'), WHO = 'acc_maya', T = (h: number) => new Date(NOW + h * 3600e3).toISOString();
const chat = (id: string, mine: Partial<ChatRow['mine']> = {}, last = T(-1)) => ({ id, kind: 'pair', list: 0, people: [], ended: false, last, mine: { read: T(-5), unread: 0, again: false, pinned: false, ...mine } }) as ChatRow;
const synced = (chats: ChatRow[] = [], more: object = {}) => ({ home: 'here', seq: 9, more: false, chats, people: [], said: [], marks: [], asks: [], later: [], kept: [], out: { chats: [], said: [], asks: [], later: [] }, ...more }), letters = (people: number, more: object = {}) => ({ threads: [], next: null, unread: people + 4, split: { people, updates: 4, from: [] }, missing: [], ...more });
/** What the worker makes of it: `put` is what went on the icon, if anything did. */
async function run(o: { note?: Partial<IconNote> | null; whose?: string; chats?: ChatRow[] | null; out?: Partial<Out>[]; sync?: unknown[]; mail?: unknown; now?: number; message?: boolean; ask?: IconDeps['ask']; during?: (set: (n: IconNote | null) => void) => void }) {
  let kept: IconNote | null = o.note === null ? null : { who: WHO, chats: true, mail: true, quiet: '', zone: 'UTC', n: 1, ...o.note }; const put: (number | null)[] = [], asked: string[] = [], pages = [...o.sync ?? [synced()]];
  await iconOf({ note: async () => kept, keep: async (n) => { kept = n; }, whose: async () => o.whose ?? WHO, held: async () => o.chats === null ? null : { seq: 3, chats: o.chats ?? [], out: (o.out ?? []) as Out[] },
    ask: o.ask ?? (async <T>(path: string, who: string) => { assert.equal(who, WHO); asked.push(path); o.during?.((n) => { kept = n; }); const is = path === LETTERS ? o.mail === undefined ? letters(0) : o.mail : pages.shift(); if (is instanceof Error) throw is; return is as T; }),
    put: async (n) => { put.push(n); }, now: () => o.now ?? NOW, pause: () => new Promise(() => {}) })(o.message ?? true);
  return { put, asked, kept: kept as IconNote | null };
}

test('a chat’s one, however much is new in it; a quiet one, and one only heard of at times, isn’t', () => {
  assert.deepEqual([{ unread: 3 }, { unread: 0, again: true }, { unread: 0 }, { unread: 2, quiet: 'always' }, { unread: 2, quiet: NOW }, { unread: 2, only: 'named' }, { unread: 0, again: true, only: 'none' }].map(chatWaits), [true, true, false, false, false, false, false]);
});
test('People says the same number: its chats, and every letter from people, though only the newest are lines there', () => {
  const line = (chat: object) => ({ key: 'a', via: 'chat', unread: 0, chat: { unread: 0, ...chat } }) as unknown as Conversation;
  assert.equal(waitingSaid([line({ unread: 2 }), line({ unread: 1, quiet: 'always' }), line({ again: true })], 5), '7 waiting for you'); assert.equal(waitingSaid([line({})], 0), '');
});
test('quiet hours, over midnight and not: it goes down, and never up', () => {
  const at = (t: string) => Date.parse(`2026-12-25T${t}:00Z`); assert.deepEqual(['21:59', '22:00', '03:00', '06:59', '07:00'].map((t) => hushed('22:00-07:00', 'UTC', at(t))), [false, true, true, true, false]); assert.deepEqual(['12:59', '13:00', '14:00'].map((t) => hushed('13:00-14:00', 'UTC', at(t))), [false, true, false]);
  assert.equal(hushed('22:00-07:00', 'Australia/Sydney', at('12:00')), true, 'by their own clocks'); assert.equal(hushed('', 'UTC', at('03:00')), false); assert.equal(hushed(null, 'UTC', at('03:00')), false);
  assert.deepEqual([shownOn(5, 2, true), shownOn(1, 2, true), shownOn(5, 2, false), shownOn(5, null, true)], [2, 1, 5, 5]);
});

test('while it’s shut: what this device had, with what’s changed since, and the letters', async () => {
  const had = [chat('a', { unread: 2 }), chat('b'), chat('c', { unread: 1 }), chat('d', { unread: 7 })];
  // (read on another device, new, muted there, and gone)
  const r = await run({ chats: had, sync: [synced([chat('a'), chat('b', { unread: 1 })], { more: true, seq: 5 }), synced([chat('c', { unread: 1, quiet: 'always' }), chat('e', { unread: 1 })], { out: { chats: ['d'], said: [], asks: [], later: [] } })], mail: letters(3) });
  assert.deepEqual(r.put, [5]); assert.equal(r.kept!.n, 5); assert.deepEqual(r.asked.toSorted(), [syncAt(3), syncAt(5), LETTERS].toSorted());
});
test('what’s been done here and hasn’t gone counts as done', async () => {
  const chats = ['read', 'some', 'marked', 'quiet', 'loud'].map((id) => chat(id, { unread: id === 'marked' ? 0 : 1, ...(id === 'loud' ? { quiet: 'always' as const } : {}) }));
  const out = [{ chat: 'read', do: 'read', upto: T(-1) }, { chat: 'some', do: 'read', upto: T(-2) }, { chat: 'marked', do: 'mine', set: { again: true } }, { chat: 'quiet', do: 'mine', set: { quiet: 'always' } }, { chat: 'loud', do: 'mine', set: { quiet: null } }] as Partial<Out>[];
  assert.deepEqual((await run({ chats, out })).put, [3], 'some, marked and loud');
});
test('quiet that’s over is over', async () => { assert.deepEqual((await run({ chats: [chat('a', { unread: 1, quiet: T(-1) }), chat('b', { unread: 1, quiet: T(1) })] })).put, [1]); });
test('everything read: nothing’s on it', async () => { assert.deepEqual((await run({ note: { n: 4 }, message: false })).put, [0]); });
test('only what they have, and are told about, is asked for', async () => {
  const r = await run({ note: { chats: false }, mail: letters(2) }); assert.deepEqual([r.put, r.asked], [[2], [LETTERS]]); const m = await run({ note: { mail: false }, chats: [chat('a', { unread: 1 })] }); assert.deepEqual([m.put, m.asked], [[1], [syncAt(3)]]);
});
test('it can’t be counted: a dot for a message, and for anything else it’s left as it is', async () => {
  const cannot: Parameters<typeof run>[0][] = [{ sync: [new Error('offline')] }, { mail: new Error('503') }, { chats: null }, { sync: [synced([], { again: true })] }, { sync: [synced([], { home: 'gen1' })] }, { mail: letters(2, { missing: [{ part: 'mail' }] }) }, { sync: Array.from({ length: 9 }, () => synced([], { more: true })) }];
  for (const o of cannot) { assert.deepEqual((await run(o)).put, [null]); assert.deepEqual((await run({ ...o, message: false })).put, []); assert.deepEqual((await run({ ...o, note: { quiet: '11:00-13:00' } })).put, [], 'nor in quiet hours'); }
});
test('it takes no longer than it may, and then says only that there’s something', async () => {
  const put: unknown[] = [], stopped: boolean[] = []; await iconOf({ note: async () => ({ who: WHO, chats: true, mail: true, quiet: '', zone: 'UTC', n: 1 }), keep: async () => {}, whose: async () => WHO, held: async () => ({ seq: 1, chats: [], out: [] }), ask: (_p, _w, signal) => new Promise((_ok, no) => { signal.addEventListener('abort', () => { stopped.push(true); no(new Error('late')); }); }), put: async (n) => { put.push(n); }, now: () => NOW, pause: async () => {} })(true);
  assert.deepEqual(put, [null]); assert.equal(stopped.length, 2, 'and what was asked for is let go of');
});
test('in quiet hours nothing’s added', async () => { const o = { chats: [chat('a', { unread: 1 }), chat('b', { unread: 1 })], mail: letters(1) }; assert.deepEqual((await run({ ...o, note: { n: 1, quiet: '11:00-13:00' } })).put, [1]); assert.deepEqual((await run({ ...o, note: { n: 1, quiet: '13:00-14:00' } })).put, [3]); });
test('signed out, somebody else in, or turned off: nothing’s asked for them, and nothing’s left', async () => {
  let r = await run({ note: null }); assert.deepEqual([r.put, r.asked], [[], []]); r = await run({ whose: 'acc_tom' }); assert.deepEqual([r.put, r.asked, r.kept], [[0], [], null]);
  r = await run({ sync: [null] }); assert.deepEqual([r.put, r.kept], [[0], null], 'their sign-in has ended'); r = await run({ chats: [chat('a', { unread: 1 })], during: (set) => { set(null); } }); assert.deepEqual([r.put, r.kept], [[], null], 'as it was being counted');
});
test('the two addresses are the contract’s', () => { assert.equal(syncAt(3), addressOf('chat.sync', { query: { since: 3 } })); assert.equal(LETTERS, addressOf('mail.list', { query: { limit: 1 } })); });
