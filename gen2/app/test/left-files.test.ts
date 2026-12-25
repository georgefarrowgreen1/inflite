// Files somebody was still sending from a browser that another person has signed in to since: locked a piece at a time, whole one way or the other whatever it's
// closed in the middle of, and on their way again once their owner's key is open here.
import test from 'node:test'; import assert from 'node:assert/strict'; import { newAccountKey, newKeys } from '@inflite/crypto';
import { MONTH, cameIn, dropLocked, gone, left, lockedFor, memoryFiles, tidyOwn, type FilesDb } from '../src/parts/files-db.ts';
import { lockFiles, openFiles, type Away } from '../src/parts/left-files.ts'; import { filesGoing, type Going, type GoingDeps } from '../src/parts/files-going.ts';

const ada = await newKeys(newAccountKey(), 1), other = await newKeys(newAccountKey(), 1), NOW = 1e12, WORDS = 'All of the words in the lease';
const row = (id: string, o: Partial<Going> = {}): Going => ({ by: 'acc_ada', id, name: `${id}.txt`, mime: 'text/plain', size: WORDS.length, to: { folder: 'doc_f' }, at: NOW - 1000, key: `key-${id}`, up: { upload: 'upl_1', part: 4, parts: 8 }, etags: ['e', null], ...o });
/** A browser that's Tom's now, with a file of Ada's in it, in pieces of 10 bytes. */
async function world(o: { box?: boolean; rows?: Going[] } = {}) {
  const db = memoryFiles(), away = memoryFiles(), w = { who: 'acc_tom' as string | undefined, room: Infinity, now: NOW }, d: Away = { db, away, who: async () => w.who, box: async (a) => a === 'acc_ada' && o.box !== false ? ada.keys.box : undefined, room: async () => w.room, now: () => w.now, piece: 10 };
  for (const g of o.rows ?? [row('lease')]) await db.write([{ in: 'going', key: `${g.by} ${g.id}`, put: g }, { in: 'bytes', key: `${g.by} ${g.id}`, put: new Blob([WORDS.slice(0, g.size)], { type: g.mime }) }]);
  const all = (x: ReturnType<typeof memoryFiles>) => [x.shelves.going.size, x.shelves.bytes.size], open = (box = [ada.box]) => openFiles(d, 'acc_ada', box); return { db, away, w, d, open, has: () => [all(db), all(away)] };
}
const words = async (db: FilesDb, key = 'acc_ada lease') => { const b = await db.get<Blob>('bytes', key); return b && await b.text(); };
const written = async (x: ReturnType<typeof memoryFiles>) => (await Promise.all([...x.shelves.bytes.values()].map((b) => (b as Blob).text()))).join() + JSON.stringify([...x.shelves.going.entries()]);

test('locked for its owner alone, with its name; and back as it was, to go on from the part it was at', async () => {
  const x = await world(); await lockFiles(x.d); assert.deepEqual(x.has(), [[0, 0], [1, 3]]); assert.doesNotMatch(await written(x.away), /words|lease\.txt|the lease|doc_f|upl_1/); assert.equal(await lockedFor(x.away, 'acc_ada'), 1);
  assert.deepEqual(await x.open(), { files: 0, stuck: 0 }, 'not while the browser’s his'); x.w.who = 'acc_ada'; assert.deepEqual(await x.open([other.box]), { files: 0, stuck: 0 }, 'nor with another key'); assert.deepEqual(x.has(), [[0, 0], [1, 3]]);
  assert.deepEqual(await x.open([other.box, ada.box]), { files: 1, stuck: 0 }); assert.deepEqual(x.has(), [[1, 1], [0, 0]]); assert.deepEqual(await x.db.get('going', 'acc_ada lease'), row('lease')); assert.equal(await words(x.db), WORDS); assert.equal((await x.db.get<Blob>('bytes', 'acc_ada lease'))!.type, 'text/plain');
});
test('an empty file, and the person who’s here’s own, and one of someone whose key was never open here', async () => {
  const x = await world({ rows: [row('none', { size: 0 }), row('his', { by: 'acc_tom' }), row('hers', { by: 'acc_uma' })] }); await lockFiles(x.d); assert.deepEqual([[...x.db.shelves.going.keys()], [...x.away.shelves.going.keys()]], [['acc_tom his', 'acc_uma hers'], ['acc_ada none']]); x.w.who = 'acc_ada'; assert.equal((await x.open()).files, 1); assert.equal(await words(x.db, 'acc_ada none'), '');
});

/** The same, closed after the nth thing that's written, whichever store it's to: a page that's gone writes nothing more. */
function closing(d: Away, after: number): Away { let n = 0; const shut = (db: FilesDb): FilesDb => ({ ...db, write: async (all, sure) => { if (n++ >= after) throw new Error('closed'); return db.write(all, sure); } }); return { ...d, db: shut(d.db), away: shut(d.away) }; }
const wholeIn = async (x: Awaited<ReturnType<typeof world>>) => [await words(x.db) === WORDS && x.db.shelves.going.size === 1, x.away.shelves.going.size === 1 && x.away.shelves.bytes.size === 3];
test('closed in the middle of being locked, wherever that was, it’s here whole, and it’s finished the next time from the piece it was at', async () => {
  for (let n = 0; n <= 5; n++) {
    const x = await world(); await lockFiles(closing(x.d, n)); const [plain, locked] = await wholeIn(x); assert.ok(plain || locked, `after ${n}`); assert.equal(plain, n < 5); let more = 0; const d = { ...x.d, away: { ...x.away, write: async (...a: Parameters<FilesDb['write']>) => { more++; return x.away.write(...a); } } };
    await lockFiles(d); assert.deepEqual(x.has(), [[0, 0], [1, 3]]); assert.equal(more, n >= 5 ? 0 : Math.max(0, 3 - n) + 1, `the rest of it only, after ${n}`); x.w.who = 'acc_ada'; await x.open(); assert.equal(await words(x.db), WORDS);
  }
});
test('its owner’s back before it was finished: it’s as it was, once, and nothing of the locked copy stays', async () => {
  for (let n = 0; n <= 5; n++) { const x = await world(); await lockFiles(closing(x.d, n)); x.w.who = 'acc_ada'; await tidyOwn(x.db, x.away, 'acc_ada'); assert.deepEqual(x.has(), n < 5 ? [[1, 1], [0, 0]] : [[0, 0], [1, 3]], `after ${n}`); await x.open(); assert.deepEqual(x.has(), [[1, 1], [0, 0]]); assert.equal(await words(x.db), WORDS); }
});
test('closed in the middle of being opened, wherever that was, it’s here whole; opened again it’s there once', async () => {
  for (let n = 0; n <= 5; n++) { const x = await world(); await lockFiles(x.d); x.w.who = 'acc_ada'; await openFiles(closing(x.d, n), 'acc_ada', [ada.box]); const [plain, locked] = await wholeIn(x); assert.ok(plain || locked, `after ${n}`); await x.open(); assert.deepEqual(x.has(), [[1, 1], [0, 0]], `after ${n}`); assert.equal(await words(x.db), WORDS); }
});
test('the browser changes hands while it’s being locked: it stops there, and nothing that’s plain has gone', async () => {
  const x = await world(); let n = 0; await lockFiles({ ...x.d, who: async () => ++n > 3 ? 'acc_ada' : 'acc_tom' }); assert.deepEqual(await wholeIn(x), [true, false]); assert.ok(x.away.shelves.bytes.size < 3);
  const y = await world(); await lockFiles(y.d); y.w.who = 'acc_ada'; n = 0; await openFiles({ ...y.d, who: async () => ++n > 3 ? 'acc_tom' : 'acc_ada' }, 'acc_ada', [ada.box]); assert.deepEqual(await wholeIn(y), [false, true]);
  // (what had been opened of it doesn't stay to be read)
  await cameIn(y.db, 'acc_tom', NOW, async () => true); assert.deepEqual(y.has(), [[0, 0], [1, 3]]);
});
test('what’s written isn’t what was to be: the plain one stays', async () => { const x = await world(), bad: FilesDb = { ...x.away, write: async (all, sure) => x.away.write(all.map((p) => p.put instanceof Blob ? { ...p, put: new Blob(['?'.repeat(p.put.size)]) } : p), sure) }; await lockFiles({ ...x.d, away: bad }); assert.deepEqual(await wholeIn(x), [true, false]); });

test('no room for both copies: it stays as it is, nothing half done takes up what there is, and it’s tried again; after a month there’s word of it', async () => {
  const x = await world({ rows: [row('lease'), row('note', { size: 4 })] }); x.w.room = 20 * 1024 ** 2 + 10; await lockFiles(x.d); assert.deepEqual([[...x.db.shelves.going.keys()], [...x.away.shelves.going.keys()]], [['acc_ada lease'], ['acc_ada note']], 'the small one fits');
  // (and when the browser only says so half way)
  const y = await world(), small = memoryFiles({ left: 210 }); await lockFiles({ ...y.d, away: small }); assert.deepEqual([small.shelves.bytes.size, await words(y.db)], [0, WORDS]); await lockFiles(y.d); assert.deepEqual(y.has(), [[0, 0], [1, 3]]);
  x.w.now = NOW + MONTH; await cameIn(x.db, 'acc_tom', x.w.now, async () => true); assert.equal(await words(x.db), WORDS, 'it may fit today'); await lockFiles(x.d); assert.equal(x.db.shelves.bytes.size, 0); const g = await x.db.get<Going>('going', 'acc_ada lease'); assert.deepEqual([g!.lost, g!.name, g!.to, g!.at], [true, '', {}, NOW - 1000]);
});
test('no room to open it: it stays locked, and whoever’s here is told how many', async () => {
  const x = await world(); await lockFiles(x.d); x.w.who = 'acc_ada'; x.w.room = 10; assert.deepEqual(await x.open(), { files: 0, stuck: 1 }); assert.deepEqual(x.has(), [[0, 0], [1, 3]]); x.w.room = Infinity; const tight = memoryFiles({ left: 20 }); assert.deepEqual(await openFiles({ ...x.d, db: tight }, 'acc_ada', [ada.box]), { files: 0, stuck: 1 }); assert.equal(tight.shelves.bytes.size, 0); assert.equal((await x.open()).files, 1);
});

/** What sends them, with nothing to send them to: only what's said matters here. */
function sender(db: FilesDb, said: string[]) { const no = async () => { throw new Error('not sent'); }, d: GoingDeps = { db, account: () => 'acc_ada', same: async () => true, now: () => NOW, lock: (_n, go) => go(), tabs: { post() {}, hear() {} }, upload: no, marked() {}, landed() {}, say: (t) => { said.push(t); }, day: () => '3 December' }; return filesGoing(d); }
const rest = async () => { for (let i = 0; i < 40; i++) await new Promise((ok) => setImmediate(ok)); };
test('the browser let go of the file, or of part of what was locked: they’re told which it was', async () => {
  const x = await world(); await x.db.write([{ in: 'bytes', key: 'acc_ada lease' }]); await lockFiles(x.d); assert.deepEqual(x.has(), [[0, 0], [1, 0]]); const y = await world(); await lockFiles(y.d); await y.away.write([{ in: 'bytes', key: 'acc_ada lease 1' }]);
  for (const z of [x, y]) { z.w.who = 'acc_ada'; assert.equal((await z.open()).files, 1); assert.deepEqual(z.has(), [[1, 0], [0, 0]]); const said: string[] = [], s = sender(z.db, said); await s.begin(); await rest(); assert.deepEqual(said, ['This browser didn’t keep “lease.txt”, so it isn’t in your Library. Add it again.']); }
});
test('one that couldn’t be locked and waited a month: its name goes, and its owner’s told there was one, until they say they’ve seen it', async () => {
  const x = await world({ box: false }); await cameIn(x.db, 'acc_tom', NOW + MONTH); assert.deepEqual(x.has(), [[1, 0], [0, 0]]); assert.doesNotMatch(await written(x.db), /lease\.txt|doc_f/); await cameIn(x.db, 'acc_tom', NOW + 9 * MONTH); assert.equal(x.db.shelves.going.size, 1);
  const s = sender(x.db, []); await s.begin(); await rest(); const [f] = s.list.value; assert.deepEqual([f!.name, f!.lost, await s.left()], ['A file from 3 December', true, 0]); assert.match(f!.error!.message, /gone from this device/); await s.stop('lease'); assert.deepEqual([s.list.value, x.db.shelves.going.size], [[], 0]);
});
test('their sign-in ends: what’s locked stays for them. They sign out on purpose, having been asked, and it goes, but not anybody else’s', async () => {
  const x = await world(); await lockFiles(x.d); await x.away.write([{ in: 'going', key: 'acc_uma a', put: {} }]); await left(x.db, 'acc_ada', 'ended'); assert.equal(await lockedFor(x.away, 'acc_ada'), 1); await dropLocked(x.away, 'acc_ada'); assert.deepEqual([[...x.away.shelves.going.keys()], x.away.shelves.bytes.size], [['acc_uma a'], 0]); assert.equal(typeof gone, 'function');
});
