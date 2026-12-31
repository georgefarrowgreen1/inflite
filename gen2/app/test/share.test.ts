// What another app shares to InFlite: taken in by the service worker (src/sw-share.ts), kept on the device for whoever it's for (src/parts/shared-here.ts), and what's said about it (src/parts/shared.ts).
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { caches, had } from './caches.ts';
import { calledOf, filesSaid, forChat, hiddenSaid, restOf, wordsOf } from '../src/parts/shared.ts';
import { KEPT_FOR, SHARED, filesOf, isOver, letGo, tidied, whatsHere } from '../src/parts/shared-here.ts';
import { elsewhere, takeIn, type ShareDeps } from '../src/sw-share.ts';

Object.assign(globalThis, { caches }); beforeEach(() => { had.clear(); });
const OWN = 'https://2.inflite.ai', NOW = 1_800_000_000_000, file = (name: string, text = 'x', type = 'text/plain') => new File([text], name, { type });
const form = (words: Record<string, string>, files: File[] = []) => { const f = new FormData(); for (const [k, v] of Object.entries(words)) f.append(k, v); for (const x of files) f.append('files', x); return f; };
const take = (f: FormData | Error, over: Partial<ShareDeps> = {}, referrer = '') => takeIn({ whose: async () => 'acc_maya', room: async () => 1e9, now: () => NOW, own: OWN, ...over })({ referrer, formData: async () => { if (f instanceof Error) throw f; return f; } });

test('words and several files are kept as they came, with whose they are', async () => {
  assert.equal(await take(form({ title: 'The gate', text: 'Eight\u0000 at the gate', url: 'https://example.org/gate' }, [file('a.txt', 'one'), file('b.pdf', 'two', 'application/pdf'), file('a.txt', 'three')])), 'here'); const w = (await whatsHere())!;
  assert.deepEqual({ ...w, files: w.files.map((f) => f.name) }, { who: 'acc_maya', at: NOW, title: 'The gate', text: 'Eight at the gate', url: 'https://example.org/gate', files: ['a.txt', 'b.pdf', 'a.txt'] });
  assert.deepEqual(await Promise.all((await filesOf(w)).map(async (f) => [f.name, f.type, await f.text()])), [['a.txt', 'text/plain', 'one'], ['b.pdf', 'application/pdf', 'two'], ['a.txt', 'text/plain', 'three']]);
  had.get(SHARED)!.delete(`${OWN}/file/1`); assert.deepEqual((await filesOf(w)).map((f) => f.name), ['a.txt', 'a.txt'], 'one the browser cleared is left out');
});
test('a second takes the place of the first, all of it', async () => { await take(form({}, [file('a.txt'), file('b.txt')])); await take(form({ text: 'Only words' })); const w = (await whatsHere())!; assert.deepEqual([w.text, w.files], ['Only words', []]); assert.deepEqual([...had.get(SHARED)!.keys()], [`${OWN}/what`]); });
test('nothing’s kept when nobody’s signed in, when there’s nothing in it, or when it can’t be read', async () => {
  for (const whose of [async () => undefined, async () => '']) assert.equal(await take(form({ text: 'Hello' }), { whose }), 'out'); assert.equal(await take(form({ title: ' ', text: '' }, [file('empty.txt', '')])), 'none'); assert.equal(await take(new TypeError('no')), 'lost'); assert.equal(await take(form({ other: 'x' })), 'none'); assert.equal(had.size, 0);
});
test('with no room for it, or a device that won’t keep it, none of it’s left', async () => {
  assert.equal(await take(form({}, [file('film.mp4', 'x'.repeat(600))]), { room: async () => 1000 }), 'full', 'it’s on the device twice while it goes up'); assert.equal(had.size, 0); const { open } = caches; let puts = 0;
  caches.open = async (n) => { const c = await open(n); return { ...c, put: async (r, a) => { if (++puts > 1) throw new DOMException('no', 'QuotaExceededError'); await c.put(r, a); } }; }; try { assert.equal(await take(form({}, [file('a.txt'), file('b.txt')])), 'full'); } finally { caches.open = open; } assert.equal(puts, 2); assert.equal(had.size, 0);
});
test('a page on another site can’t put anything here, where the browser says it was one', async () => {
  await take(form({ text: 'Mine' })); assert.equal(await take(form({ text: 'Theirs' }), {}, 'https://elsewhere.example/'), 'lost'); assert.equal((await whatsHere())!.text, 'Mine'); assert.ok(!elsewhere('', OWN)); assert.ok(!elsewhere('android-app://com.example/', OWN)); assert.ok(!elsewhere(`${OWN}/day`, OWN)); assert.ok(elsewhere('https://2.inflite.ai.example/', OWN));
});
test('it’s kept for a day, and half of one isn’t kept at all', async () => {
  await take(form({ text: 'Hello' })); await tidied(NOW + KEPT_FOR); assert.ok(await whatsHere()); await tidied(NOW + KEPT_FOR + 1); assert.equal(had.size, 0); await tidied(NOW); assert.equal(had.size, 0, 'nor is one made by looking'); await (await caches.open(SHARED)).put('/file/0', new Response('x')); await tidied(NOW); assert.equal(had.size, 0);
  assert.ok(isOver({ at: NOW + 7200e3 }, NOW), 'a clock that’s been put back doesn’t keep it for ever'); await take(form({ text: 'Hello' })); await letGo(NOW - 1); assert.ok(await whatsHere(), 'dealt with in one window, it isn’t the one that’s come since that goes'); await letGo(NOW); assert.equal(await whatsHere(), null);
});
test('what it’s called, and what’s under that', () => {
  const w = { title: '', text: '', url: '', files: [] as { name: string; type: string; size: number }[] }, link = 'https://example.org/gate'; assert.equal(calledOf({ ...w, title: 'The gate', text: 'More' }), 'The gate'); assert.equal(calledOf({ ...w, text: '\n  First\nSecond' }), 'First'); assert.equal(calledOf({ ...w, files: [{ name: 'plan.v2.pdf', type: '', size: 1 }] }), 'plan.v2'); assert.equal(calledOf(w), '');
  assert.equal(wordsOf({ text: 'Look', url: link }), `Look\n${link}`); assert.equal(wordsOf({ text: `Look ${link}`, url: link }), `Look ${link}`); assert.equal(restOf({ ...w, url: link }), '', 'not the same twice'); assert.equal(restOf({ ...w, title: 'The gate', url: link }), link);
  assert.deepEqual(forChat({ title: 'The gate', text: '', url: link }), { words: `The gate\n${link}`, short: false }); assert.deepEqual([forChat({ ...w, text: 'x'.repeat(9000) }).words.length, forChat({ ...w, text: 'x'.repeat(9000) }).short], [8000, true]);
});
test('what files are, and what’s hidden in them', () => {
  const f = (name: string) => ({ name, size: 1000 }), pic = { type: 'image/jpeg' }, film = { type: 'video/mp4' }, other = { type: 'application/pdf' }; assert.equal(filesSaid([]), ''); assert.equal(filesSaid([f('a'), f('b')]), 'a and b, 2 KB'); assert.equal(filesSaid(['a', 'b', 'c', 'd', 'e'].map(f)), 'a, b, c and 2 more, 5 KB');
  assert.equal(hiddenSaid([], true), ''); assert.equal(hiddenSaid([pic], false), 'A picture keeps when and where it was taken, if it says.'); assert.equal(hiddenSaid([pic], true), 'A picture keeps when and where it was taken, if it says. In a chat, it goes smaller and without that.'); assert.equal(hiddenSaid([film, film], true), 'Films keep when and where they were taken, if they say. In a chat, a film goes without that.');
  assert.equal(hiddenSaid([pic, film], true), 'Pictures and films keep when and where they were taken, if they say. In a chat, they go without that, and a picture smaller.'); assert.equal(hiddenSaid([other], true), 'It goes as it is, with any hidden details in it.'); assert.equal(hiddenSaid([{ type: 'video/x-matroska' }], true), 'It goes as it is, with any hidden details in it.', 'a film InFlite can’t look through');
});
