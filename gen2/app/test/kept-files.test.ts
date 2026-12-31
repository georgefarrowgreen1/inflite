// What's kept of someone's files on this device, without a browser: what's fetched and let go, that a replaced file's old bytes are
// never shown as the new, a full disk, signing out, and files going up that outlast the page.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { signal } from '@preact/signals';
import { CallFailed } from '@inflite/client';
import { cameIn, keyFor, left, marks, memoryFiles, type FilesDb } from '../src/parts/files-db.ts';
import { MOST, SMALL, filesHere, safeType, type Doc, type HereDeps, type HereNote, type Kept } from '../src/parts/files-here.ts';
import { filesGoing, type Going, type GoingDeps, type GoNote } from '../src/parts/files-going.ts';

const MB = 1024 ** 2, rest = async () => { for (let i = 0; i < 60; i++) await new Promise((ok) => setImmediate(ok)); };
const doc = (id: string, o: object = {}, title = id): Doc => ({ id, type: 'document', title, space: 'me', owner: 'acc_maya', source: 'inflite', links: [], version: 1, created: '', updated: '', data: { kind: 'file', file: `files/${id}-1`, mime: 'image/png', size: 3, ...o } }) as unknown as Doc, folder = (id: string, o: object = {}) => doc(id, { kind: 'folder', file: undefined, mime: undefined, size: undefined, ...o });
/** Bytes that say they're as many as they're wanted to be. */
const big = (n: number): Blob => { const b = new Blob(['x']); Object.defineProperty(b, 'size', { value: n }); b.slice = ((_a: number, _b: number, type: string) => { const c = big(n); Object.defineProperty(c, 'type', { value: type }); return c; }) as Blob['slice']; return b; };
function locks() { const at = new Map<string, Promise<unknown>>(); return <T>(name: string, go: () => Promise<T>): Promise<T> => { const mine = (at.get(name) ?? Promise.resolve()).then(go, go); at.set(name, mine.catch(() => {})); return mine; }; }
function tabs<N>() { const all: ((n: N) => void)[] = []; return () => { let me: (n: N) => void = () => {}; return { post: (n: N) => { for (const f of all) if (f !== me) queueMicrotask(() => f(structuredClone(n))); }, hear: (f: (n: N) => void) => { me = f; all.push(f); } }; }; }

/** A browser with their Library in it. `lib` is what they have; `net` counts what's fetched. */
function world(lib: Doc[] = [], db: FilesDb & { shelves: ReturnType<typeof memoryFiles>['shelves'] } = memoryFiles()) {
  const w = { who: 'acc_maya', lib, leaving: new Set<string>(), saving: false, now: 1e12, fetched: [] as string[], said: [] as string[], persisted: 0, body: (id: string): Blob | Error => { const i = w.lib.find((x) => x.id === id)!; return i.data.size! > 100 ? big(i.data.size!) : new Blob(['x'.repeat(i.data.size!)]); }, most: 0, urls: [] as string[] }, online = signal(true), lock = locks(), tab = tabs<HereNote>(); let doing = 0;
  const open = (o: Partial<HereDeps> = {}) => filesHere({ db, account: () => w.who, same: async () => true, all: async () => w.lib, leaving: () => w.leaving, address: (id) => `/v2/files/${id}`, now: () => w.now++, online, saving: () => w.saving, lock, tabs: tab(), say: (t) => { w.said.push(t); }, persist: () => { w.persisted++; }, marked: () => {}, unurl: () => {}, later: (go) => { setImmediate(go); },
    url: (b) => { const u = `blob:${w.urls.length} ${b.type}`; w.urls.push(u); return u; }, bytes: async (id) => { if (!online.peek()) throw new CallFailed('offline'); w.fetched.push(id); w.most = Math.max(w.most, ++doing); await new Promise((ok) => setImmediate(ok)); doing--; const b = w.body(id); if (b instanceof Error) throw b; return b; }, ...o });
  const kept = () => [...db.shelves.kept].map(([k, r]) => [k.split(' ')[1], (r as Kept).file]).sort(); return { ...w, w, db, online, open, kept, bytes: () => [...db.shelves.bytes.keys()].map((k) => k.split(' ')[1]).sort() };
}
type World = ReturnType<typeof world>; const started = async (x: World) => { const h = x.open(); await h.begin(); await rest(); return h; };

test('a file asked for is fetched and shown from here, with a connection or none', async () => {
  const a = doc('itm_a'), x = world([a]), h = await started(x); assert.equal(h.hereOf('itm_a'), undefined); await h.keep(a); assert.deepEqual(h.hereOf('itm_a'), { state: 'coming', asked: true, folder: false }); await rest(); assert.deepEqual(h.hereOf('itm_a'), { state: 'here', asked: true, folder: false }); assert.deepEqual([x.w.said, x.w.persisted, x.w.fetched], [['“itm_a” is on its way to this device'], 1, ['itm_a']]);
  assert.equal(h.src(a), undefined, 'still looking'); await rest(); assert.equal(h.src(a), 'blob:0 image/png'); x.online.value = false; assert.equal(h.src(a), 'blob:0 image/png'); assert.equal((await h.bytes(a))!.size, 3);
  const again = await started(x); assert.equal(again.hereOf('itm_a')?.state, 'here'); assert.deepEqual(x.w.fetched, ['itm_a']); await again.takeOff(a); assert.deepEqual([x.kept(), x.bytes(), again.hereOf('itm_a')], [[], [], undefined]);
});
test('a folder keeps what’s in it, folders in it too, and what’s added later; two at a time', async () => {
  const f = folder('itm_f'), sub = folder('itm_s', { folder: 'itm_f' }), x = world([f, sub, doc('itm_a', { folder: 'itm_f' }), doc('itm_b', { folder: 'itm_s' }), doc('itm_c', { folder: 'itm_s' }), doc('itm_d')]), h = await started(x);
  await h.keep(f); assert.equal(h.hereOf('itm_f')?.state, 'coming'); await rest(); assert.deepEqual([x.bytes(), x.w.most, h.hereOf('itm_f')?.state, h.hereOf('itm_b')], [['itm_a', 'itm_b', 'itm_c'], 2, 'here', { state: 'here', asked: false, folder: true }]);
  x.w.lib = [...x.w.lib, doc('itm_e', { folder: 'itm_s' })]; await h.right(); assert.ok(x.bytes().includes('itm_e')); assert.deepEqual(h.sum().asked.map((r) => [r.title, r.files, r.size, r.state]), [['itm_f', 4, 12, 'here']]);
  // one of them taken off by itself stays off, and is back when it's asked for; the rest go with the folder
  await h.takeOff(x.w.lib[2]!); await rest(); assert.ok(!x.bytes().includes('itm_a')); assert.equal(h.hereOf('itm_a'), undefined); await h.keep(x.w.lib[3]!); await h.takeOff(f); await rest(); assert.deepEqual([x.bytes(), x.kept()], [['itm_b'], [['itm_b', 'files/itm_b-1']]]);
});
test('a small picture among others isn’t one that’s been opened: it’s fetched by whoever shows it, and by nobody else; opened, it’s kept', async () => {
  const a = doc('itm_a'), x = world([a]), h = x.open(); assert.equal(h.src(a, { card: true }), undefined, 'still looking'); await h.begin(); await rest(); for (let i = 0; i < 3; i++) assert.equal(h.src(a, { card: true }), '/v2/files/itm_a'); await rest(); assert.deepEqual([x.w.fetched, x.kept()], [[], []]);
  assert.equal(h.src(a), '/v2/files/itm_a'); await rest(); assert.deepEqual([x.w.fetched, x.kept()], [['itm_a'], [['itm_a', 'files/itm_a-1']]]); assert.equal(h.src(a, { card: true }), '/v2/files/itm_a', 'and it stays the picture it was, so the app isn’t sent it again');
  // from this device once it's here, and nobody's taken to have looked at it since
  const again = await started(x), used = () => ([...x.db.shelves.kept.values()][0] as Kept).used, was = used(); x.w.now += 2 * 36e5; again.src(a, { card: true }); await rest(); x.online.value = false; assert.match(again.src(a, { card: true })!, /^blob:/); assert.equal(used(), was); again.src(a); await rest(); assert.notEqual(used(), was); assert.deepEqual(x.w.fetched, ['itm_a']);
});
test('replaced somewhere else: the old bytes are never shown as the new, and the new come', async () => {
  const a = doc('itm_a'), b = doc('itm_b'), x = world([a, b]), h = await started(x); await h.keep(a); await rest(); await h.wasOpened(b); h.src(a); h.src(b); await rest(); assert.match(h.src(a)!, /^blob:/); assert.match(h.src(b)!, /^blob:/); x.online.value = false;
  const a2 = doc('itm_a', { file: 'files/itm_a-2', size: 5 }), b2 = doc('itm_b', { file: 'files/itm_b-2' }); x.w.lib = [a2, b2]; assert.equal(h.src(a2), '/v2/files/itm_a'); assert.equal(await h.bytes(a2), undefined); await h.right(); await rest();
  assert.deepEqual([h.hereOf('itm_a')?.state, h.hereOf('itm_b'), x.bytes()], ['coming', undefined, ['itm_a']], 'what was only opened goes; what was asked for waits for the new one');
  x.online.value = true; await h.right(); await rest(); assert.equal((await h.bytes(a2))!.size, 5); x.online.value = false; h.src(a2); await rest(); assert.match(h.src(a2)!, /^blob:/); assert.notEqual(h.src(a2), 'blob:0 image/png');
  // bytes that aren't what the item says it holds aren't kept as if they were
  const a3 = doc('itm_a', { file: 'files/itm_a-3', size: 9 }); x.w.lib = [a3]; x.w.body = () => new Blob(['short']); x.online.value = true; await h.right(); await rest(); assert.deepEqual([h.hereOf('itm_a')?.state, await h.bytes(a3)], ['coming', undefined]);
});
test('what was only opened: the least lately goes first, never one asked for, and no big one or on a saving connection', async () => {
  const of = (n: number) => doc(`itm_${n}`, { size: 9 * MB }), all = Array.from({ length: 24 }, (_, i) => of(i)), x = world([...all, doc('itm_big', { size: SMALL }), doc('itm_kept', { size: 150 * MB })]), h = await started(x); await h.keep(x.w.lib.at(-1)!); await rest();
  for (const i of all.slice(0, 22)) await h.wasOpened(i); assert.equal(MOST, 200 * MB); x.w.now += 120e3; await h.wasOpened(all[0]!); await h.wasOpened(all[22]!); await h.wasOpened(all[23]!); const here = x.bytes(); assert.ok(here.includes('itm_0') && here.includes('itm_kept') && here.includes('itm_23') && !here.includes('itm_1') && !here.includes('itm_2') && here.includes('itm_3')); assert.equal(here.length, 23);
  await h.wasOpened(x.w.lib.at(-2)!); x.w.saving = true; await h.wasOpened(all[1]!); assert.ok(!x.bytes().includes('itm_big') && !x.bytes().includes('itm_1'));
  // asked for, it's fetched all the same
  await h.keep(all[1]!); await rest(); assert.ok(x.bytes().includes('itm_1'));
});
test('opened again from this device, connection or not, is opened lately: it isn’t the first to go', async () => {
  const all = Array.from({ length: 24 }, (_, i) => doc(`itm_${i}`, { size: 9 * MB })), x = world(all), h = await started(x); for (const i of all.slice(0, 22)) await h.wasOpened(i); x.w.now += 864e5; const day = await started(x); x.online.value = false; day.src(all[0]!); await rest(); assert.match(day.src(all[0]!)!, /^blob:/); x.online.value = true; await day.wasOpened(all[22]!); await day.wasOpened(all[23]!); assert.ok(x.bytes().includes('itm_0')); assert.ok(!x.bytes().includes('itm_1'));
});
test('taken off while it’s still coming, here or in another tab, it stays off; and what’s kept somewhere else is never promised', async () => {
  const f = folder('itm_f'), a = doc('itm_a', { folder: 'itm_f' }), b = doc('itm_b', { size: 300 * MB }), x = world([f, a, b]); let go = () => {}; const slow: HereDeps['bytes'] = async (id) => { await new Promise<void>((ok) => { const was = go; go = () => { was(); ok(); }; }); return x.w.body(id) as Blob; };
  const h = x.open({ bytes: slow }), two = await started(x); await h.begin(); await rest(); await h.keep(b); await h.keep(f); await rest(); await h.takeAllOff(); go(); await rest(); assert.deepEqual([x.kept(), x.bytes(), h.sum().files], [[], [], 0]);
  await h.keep(b); await rest(); await two.takeOff(b); go(); await rest(); assert.deepEqual([x.kept(), x.bytes()], [[], []]);
  x.w.said.length = 0; await two.keep(doc('itm_g', { file: undefined })); assert.deepEqual([x.kept(), x.w.said], [[], ['“itm_g” is kept somewhere else, so it can’t be kept on this device.']]);
});
test('a full disk, and they go from here as room’s being made: it’s never kept as the next person’s', async () => {
  const db = memoryFiles({ left: 10 }), a = doc('itm_a', { size: 5 }), b = doc('itm_b', { size: 8 }), x = world([a, b], db), h = await started(x); await h.wasOpened(a); assert.deepEqual(x.bytes(), ['itm_a']);
  const write = db.write; db.write = async (all) => { await write(all); if (all.every((p) => p.put === undefined)) { h.forget(); x.w.who = 'acc_tom'; } }; await h.wasOpened(b); await rest(); assert.deepEqual([...db.shelves.kept.keys(), ...db.shelves.bytes.keys()], []);
});
for (const how of ['as what’s here is first read', 'as it’s written down']) test(`a file being kept as they go, ${how}: nobody’s told of it, and it’s never on the next person’s shelf`, async () => {
  const a = doc('itm_a'), db = memoryFiles(), x = world([a], db), { all, write } = db; let go = () => {}, on = false; const gate = new Promise<void>((ok) => { go = ok; }), h = x.open(); if (how.includes('written')) { await h.begin(); await rest(); db.write = async (w) => { await write(w); on = true; await gate; }; } else db.all = (async (s: never, w: never) => { const had = await all(s, w); if (!on) { on = true; await gate; } return had; }) as typeof all;
  const going = h.keep(a); await rest(); assert.ok(on); x.w.who = 'acc_tom'; h.forget(); const his = h.begin(); go(); await going; await his; await rest(); assert.deepEqual(x.w.said, []); assert.equal(x.w.persisted, 0); assert.deepEqual([...db.shelves.kept.keys()].filter((k) => k.startsWith('acc_tom')), []);
});
test('and taking one off as they go is said to nobody', async () => {
  const a = doc('itm_a'), db = memoryFiles(), x = world([a], db), h = await started(x); await h.keep(a); await rest(); x.w.said.length = 0; const { write } = db; let go = () => {}; const gate = new Promise<void>((ok) => { go = ok; }); db.write = async (w) => { await write(w); await gate; };
  const going = h.takeOff(a); await rest(); x.w.who = 'acc_tom'; h.forget(); go(); await going; await rest(); assert.deepEqual(x.w.said, []); assert.deepEqual(x.kept(), []);
});
test('a full disk: what was only opened makes way; then the change before stays, and they’re told once', async () => {
  const room = { left: 10 }, a = doc('itm_a'), x = world([a, doc('itm_b', { size: 5 })], memoryFiles(room)), h = await started(x); await h.keep(a); await h.wasOpened(x.w.lib[1]!); await rest(); assert.deepEqual(x.bytes(), ['itm_a', 'itm_b']); assert.equal(room.left, 2);
  const a2 = doc('itm_a', { file: 'files/itm_a-2', size: 8 }); x.w.lib = [a2, x.w.lib[1]!]; await h.right(); await rest(); assert.deepEqual([x.bytes(), h.hereOf('itm_a')?.state], [['itm_a'], 'here']); assert.equal(room.left, 2);
  const a3 = doc('itm_a', { file: 'files/itm_a-3', size: 80 }); x.w.lib = [a3]; x.w.said.length = 0; await h.right(); await rest(); await h.right(); await rest(); assert.deepEqual([x.kept(), h.hereOf('itm_a')?.state, x.w.said.length, x.w.fetched.filter((i) => i === 'itm_a').length], [[['itm_a', 'files/itm_a-2']], 'full', 1, 3]); assert.match(x.w.said[0]!, /^There isn’t room on this device to keep “itm_a”/);
});
test('gone from their Library: its bytes go with it, and what was asked for is back when it is. While it can still be taken back here, nothing goes', async () => {
  const a = doc('itm_a'), b = doc('itm_b'), x = world([a, b]), h = await started(x); await h.keep(a); await h.wasOpened(b); await rest(); x.w.lib = []; x.w.leaving = new Set(['itm_a', 'itm_b']); await h.right(); assert.deepEqual(x.bytes(), ['itm_a', 'itm_b']);
  x.w.leaving = new Set(); await h.right(); assert.deepEqual([x.bytes(), x.kept(), h.sum().files, h.sum().asked, [...x.db.shelves.kept.values()].map((r) => (r as Kept).title)], [[], [['itm_a', undefined]], 0, [], ['']], 'not even its name'); x.w.lib = [a, b]; await h.right(); await rest(); assert.deepEqual(x.bytes(), ['itm_a']);
  x.w.lib = []; await h.right(); x.w.now += 31 * 864e5; await h.right(); assert.deepEqual(x.kept(), []);
});
test('while it’s being looked at with a connection its address doesn’t change under it; without one it’s what’s here', async () => {
  const a = doc('itm_a'), x = world([a]), h = await started(x); assert.equal(h.src(a), '/v2/files/itm_a'); await rest(); assert.deepEqual(x.bytes(), ['itm_a']); assert.equal(h.src(a), '/v2/files/itm_a'); x.online.value = false; assert.equal(h.src(a), undefined); await rest(); assert.match(h.src(a)!, /^blob:/);
  // (and what the browser has cleared by itself isn't promised)
  x.db.shelves.bytes.clear(); const again = await started(x); assert.equal(again.src(a), undefined); await rest(); assert.equal(again.src(a), '/v2/files/itm_a'); assert.equal(again.hereOf('itm_a'), undefined);
});
test('HTML that says it’s a picture is never given an HTML type, nor is anything else that could do something', async () => {
  for (const m of ['text/html', 'image/svg+xml', 'application/xhtml+xml', 'text/xml', 'TEXT/HTML; charset=utf-8', 'image/png, text/html', 'text/javascript', '', undefined, 'image', 'constructor']) assert.equal(safeType(m), 'application/octet-stream'); assert.deepEqual([safeType('Image/PNG; x=text/html'), safeType('text/plain'), safeType('application/pdf')], ['image/png', 'text/plain;charset=utf-8', 'application/pdf']);
  const page = '<script>alert(1)</script>', a = doc('itm_a', { size: page.length }), b = doc('itm_b', { size: page.length, mime: 'text/html' }), x = world([a, b]); x.w.body = () => new Blob([page], { type: 'text/html' }); const h = await started(x); await h.keep(a); await h.keep(b); await rest(); h.src(a); h.src(b); await rest(); assert.deepEqual([h.src(a)!.split(' ')[1], h.src(b)!.split(' ')[1]], ['image/png', 'application/octet-stream']);
  assert.deepEqual([...x.db.shelves.bytes.values()].map((v) => (v as Blob).type), ['image/png', 'application/octet-stream']);
});
test('two tabs: each file’s fetched once, and what one does the other shows', async () => {
  const a = doc('itm_a'), b = doc('itm_b'), x = world([a, b]), one = await started(x), two = await started(x); await one.keep(a); void two.right(); await rest(); await two.keep(b); await rest(); assert.deepEqual([x.w.fetched.sort(), one.hereOf('itm_b')?.state, two.hereOf('itm_a')?.state], [['itm_a', 'itm_b'], 'here', 'here']); await two.takeAllOff(); await rest(); assert.deepEqual([one.hereOf('itm_a'), one.sum().files, x.bytes()], [undefined, 0, []]);
});
test('a browser that won’t keep files says so, once, and shows them as ever', async () => {
  const a = doc('itm_a'), x = world([a]), db: FilesDb = { ...x.db, write: async () => { throw new DOMException('no', 'UnknownError'); } }, h = x.open({ db }); await h.begin(); await h.keep(a); assert.deepEqual([x.w.said, h.able.value, h.hereOf('itm_a'), h.src(a)], [['This browser doesn’t keep files. Open InFlite in Safari or Chrome.'], false, undefined, '/v2/files/itm_a']);
});

/* ---- going up ---- */
/** InFlite as an upload sees it: parts of 4 bytes, and one file for each upload that's finished. */
function up(db = memoryFiles()) {
  const w = { who: 'acc_maya', made: [] as string[], parts: [] as string[], keys: new Map<string, string>(), ups: new Map<string, string>(), stop: null as null | ((at: string) => Promise<void> | void), said: [] as string[], landed: [] as string[], now: 1e12 }, lock = locks(), tab = tabs<GoNote>();
  const upload: GoingDeps['upload'] = async (file, _to, told, signal, far) => {
    const at = async (s: string) => { await new Promise((ok) => setImmediate(ok)); if (signal.aborted) throw new Error('stopped'); await w.stop?.(s); if (signal.aborted) throw new Error('stopped'); };
    let u = far.up; if (!u) { await at('start'); const id = w.keys.get(far.key) ?? `upl_${w.ups.size}`; w.keys.set(far.key, id); w.ups.set(id, file.name); u = { upload: id, part: 4, parts: Math.ceil(file.size / 4) }; await far.note({ up: u }); }
    const etags = far.etags?.slice() ?? Array.from({ length: u.parts }, () => null); for (let n = 0; n < u.parts; n++) if (!etags[n]) { await at(`part ${n}`); if (!w.ups.has(u.upload)) throw new CallFailed('not_found'); w.parts.push(`${file.name} ${n}`); etags[n] = 'e'; void far.note({ etags: etags.slice() }); told((n + 1) / u.parts, false); }
    if (!w.ups.has(u.upload)) throw new CallFailed('not_found', undefined, w.made.includes(`${u.upload} ${file.name}`) ? { field: 'landed' } : {}); if (!w.made.includes(`${u.upload} ${file.name}`)) w.made.push(`${u.upload} ${file.name}`); await at('finish'); return { id: `itm_${u.upload}`, title: file.name } as never;
  };
  const open = (o: Partial<GoingDeps> = {}) => filesGoing({ db, account: () => w.who, same: async () => true, now: () => w.now++, lock, tabs: tab(), upload, marked: () => {}, landed: (_id, name) => { w.landed.push(name); }, say: (t) => { w.said.push(t); }, day: (at) => new Date(at).toISOString().slice(0, 10), ...o });
  return { w, db, open, upload, rows: () => [...db.shelves.going.values()] as Going[] };
}
const file = (name = 'Rota.txt', text = 'milk, oil, tea') => new File([text], name, { type: 'text/plain' }), hang = () => new Promise<void>(() => {}), /** a page that'll be closed: nobody hears it, or waits for it */ shut = () => ({ lock: locks(), tabs: { post() {}, hear() {} } });
test('added, written down, sent, and there once', async () => {
  const { w, db, open } = up(), g = open(), a = await g.add(file(), {}); assert.deepEqual([db.shelves.going.size, db.shelves.bytes.size, g.list.value.map((s) => s.name)], [1, 1, ['Rota.txt']]); assert.equal((await a.item)?.title, 'Rota.txt'); await rest(); assert.deepEqual([w.made, w.landed, g.list.value, db.shelves.going.size, db.shelves.bytes.size, await g.left()], [['upl_0 Rota.txt'], ['Rota.txt'], [], 0, 0, 0]);
});
for (const at of ['start', 'part 2', 'finish']) test(`closed at the ${at}, opened again: it carries on, and it’s in the Library once`, async () => {
  const { w, db, open } = up(), g = open(shut()); w.stop = (s) => s === at ? hang() : undefined; void g.add(file(), {}); await rest(); assert.equal(await g.left(), 1); const before = w.parts.length;
  // (the page has gone, and its lock with it)
  w.stop = null; const again = open(); await again.begin(); assert.deepEqual(again.list.value.map((s) => [s.name, s.done]), [['Rota.txt', at === 'start' ? 0 : at === 'part 2' ? 8 / 14 : 1]]); await rest(); assert.deepEqual([w.made, w.landed, db.shelves.going.size, w.parts.length], [['upl_0 Rota.txt'], ['Rota.txt'], 0, 4]); assert.ok(before <= 4);
});
test('one that takes another’s place says which, once it’s in: in the tab it was added in, in another, and after InFlite was closed', async () => {
  const { w, open } = up(), over: (string | undefined)[] = [], landed: GoingDeps['landed'] = (_id, _name, _item, x) => { over.push(x); }, one = open({ landed }), two = open({ landed }); await (await one.add(file(), { replaces: 'itm_old' })).item; await (await two.add(file('Lease.txt'), { replaces: 'itm_other' })).item; await (await one.add(file('New.txt'), {})).item; await rest(); assert.deepEqual(over, ['itm_old', 'itm_other', undefined]);
  w.stop = (s) => s === 'finish' ? hang() : undefined; const x = up(), shutting = x.open(shut()); x.w.stop = w.stop; void shutting.add(file(), { replaces: 'itm_old' }); await rest(); x.w.stop = null; const again = x.open({ landed }); await again.begin(); assert.equal(again.list.value[0]?.replaces, 'itm_old'); await rest(); assert.equal(over.at(-1), 'itm_old'); assert.equal(over.length, 4);
});
test('two tabs: it goes up once, and both show how it’s getting on', async () => {
  const { w, open } = up(), one = open(), two = open(); let go = () => {}; w.stop = (s) => s === 'part 1' ? new Promise<void>((ok) => { go = ok; }) : undefined; const first = w.stop; w.stop = (s) => s === 'start' ? new Promise<void>((ok) => { go = ok; }) : first(s); const a = await one.add(file(), {}); await rest(); assert.deepEqual(two.list.value.map((s) => [s.name, s.done]), [['Rota.txt', 0]]); w.stop = first; go(); await rest(); assert.deepEqual(two.list.value.map((s) => [s.name, s.done]), [['Rota.txt', 0.25]]); const b = await two.add(file('Lease.txt', 'one'), {}); await rest(); go(); assert.ok(await a.item); assert.ok(await b.item); await rest();
  assert.deepEqual([w.made.length, w.parts.length, one.list.value, two.list.value, w.landed.sort()], [2, 5, [], [], ['Lease.txt', 'Rota.txt']], 'each said in the tab it was added in');
});
test('it waited longer than InFlite keeps a start: it begins again, and is there once. Finished, removed and never heard: it isn’t put back', async () => {
  const { w, db, open } = up(), g = open({ lock: locks() }); w.stop = (s) => s === 'part 2' ? hang() : undefined; void g.add(file(), {}); await rest(); w.stop = null; w.ups.clear(); w.now += 8 * 864e5; const b = open({ lock: locks() }); await b.begin(); await rest(); assert.deepEqual([w.made, db.shelves.going.size], [['upl_0 Rota.txt'], 0]);
  w.stop = (s) => s === 'finish' ? hang() : undefined; void b.add(file('Lease.txt'), {}); await rest(); assert.equal(w.made.length, 2); w.stop = null; w.ups.clear(); const c = open({ lock: locks() }); await c.begin(); await rest(); assert.deepEqual([w.made.length, await c.left(), c.list.value], [2, 0, []]);
});
test('refused, it says why and waits to be asked again; stopped, it’s gone in every tab', async () => {
  const { w, db, open, rows } = up(), one = open(), two = open(); w.stop = (s) => { if (s === 'start') throw new CallFailed('cannot', 'There’s no room left.'); }; const a = await one.add(file(), {}); await rest(); assert.equal(two.list.value[0]?.error?.message, 'There’s no room left.'); assert.equal(rows().length, 1); w.stop = null; two.again(a.id); assert.equal((await a.item)?.title, 'Rota.txt'); await rest(); assert.deepEqual([one.list.value, two.list.value], [[], []]);
  w.stop = (s) => s === 'part 1' ? new Promise((ok) => setImmediate(ok)) : undefined; let go = () => {}; w.stop = (s) => s === 'part 1' ? new Promise<void>((ok) => { go = ok; }) : undefined; const b = await one.add(file('Lease.txt'), {}); await rest(); await two.stop(b.id); go(); assert.equal(await b.item, null); await rest(); assert.deepEqual([one.list.value, two.list.value, db.shelves.going.size, db.shelves.bytes.size, w.made.length], [[], [], 0, 0, 1]);
});
test('refused at the very end, and what was up let go of there: asked again it goes from the start, and never without a word', async () => {
  const { w, db, open, upload } = up(); let no = true; const g = open({ upload: async (f, to, told, signal, far) => { if (!no) return upload(f, to, told, signal, far); await far.note({ up: { upload: 'upl_x', part: 4, parts: 4 }, etags: ['e', 'e', 'e', 'e'] }); throw new CallFailed('not_allowed'); } });
  const a = await g.add(file(), {}); await rest(); assert.equal(g.list.value[0]?.error?.code, 'not_allowed'); no = false; g.again(a.id); await rest(); assert.deepEqual([(await a.item)?.title, w.made.length, db.shelves.going.size], ['Rota.txt', 1, 0]);
});
test('refused at the very end and the answer lost: it says why once it’s asked again, and it’s still here to try', async () => {
  const { w, db, open } = up(), one = open(shut()); w.stop = (s) => s === 'finish' ? hang() : undefined; void one.add(file(), {}); await rest(); assert.equal(await one.left(), 1);
  // (it was refused there, and what was up forgotten, before the page was closed)
  w.made.length = 0; w.ups.clear(); w.stop = (s) => { if (s === 'start') throw new CallFailed('not_allowed', 'You can’t add to that space any more.'); }; const two = open(); await two.begin(); await rest(); assert.deepEqual([two.list.value.map((s) => s.error?.message), await two.left(), db.shelves.bytes.size, w.landed], [['You can’t add to that space any more.'], 1, 1, []]);
});
test('refused because the account’s to be deleted, it goes by itself once that’s called off, from where it was', async () => {
  const { w, open } = up(), g = open(); let leaving = true; w.stop = (s) => { if (leaving && s === 'part 2') throw new CallFailed('not_allowed', undefined, { field: 'leaving' }); }; const a = await g.add(file(), {}); await rest(); assert.equal(await g.left(), 1);
  w.stop = (s) => { if (s === 'start') throw new CallFailed('cannot'); }; const b = await g.add(file('Lease.txt'), {}); await rest(); leaving = false; w.stop = null; g.stays(); assert.equal((await a.item)?.title, 'Rota.txt'); await rest(); assert.deepEqual([w.made, w.parts.length], [['upl_0 Rota.txt'], 4], 'nothing went up twice'); assert.deepEqual(g.list.value.map((s) => s.id), [b.id], 'and what was refused for another reason still waits to be asked');
});
test('no room to write it down: nothing’s half kept, and whoever asked hears', async () => { const { db, open } = up(memoryFiles({ left: 5 })), g = open(); await assert.rejects(g.add(file(), {})); assert.deepEqual([db.shelves.going.size, g.list.value], [0, []]); });

/* ---- whose it is ---- */
async function both() { const db = memoryFiles(), a = doc('itm_a'), x = world([a, doc('itm_b')], db), h = await started(x); await h.keep(a); await h.wasOpened(x.w.lib[1]!); await rest(); const u = up(db), g = u.open(); u.w.stop = hang; void g.add(file(), {}); await rest(); return { db, x, u, a, h, g, has: () => (['kept', 'bytes', 'going'] as const).map((s) => db.shelves[s].size) }; }
test('signed out on purpose, all of it goes, and nothing half done brings it back', async () => {
  const { db, h, g, a, has } = await both(); assert.deepEqual(has(), [2, 3, 1]); h.forget(); g.forget(); assert.equal(await left(db, 'acc_maya', 'on purpose'), false); assert.deepEqual(has(), [0, 0, 0]); await assert.rejects(db.write([{ in: 'kept', key: 'acc_maya itm_a', put: a }])); assert.deepEqual([h.hereOf('itm_a'), g.list.value], [undefined, []]); db.open();
});
test('the note that says to look here is taken away only when there’s nothing, though another tab puts something here just then', async () => {
  const db = memoryFiles(), has = new Set(['kept', 'going']), note = { has: (x: string) => has.has(x), set: (x: string, on: boolean) => { if (on) has.add(x); else has.delete(x); } }; await db.write([{ in: 'kept', key: 'acc_maya itm_a', put: {} }]); let n = 0;
  await marks({ ...db, all: async (s, who) => { const all = await db.all(s, who); if (s === 'going' && !n++) await db.write([{ in: 'going', key: 'acc_maya a', put: {} }]); return all as never; } }, note); assert.deepEqual([...has].sort(), ['going', 'kept']); await db.write([{ in: 'going', key: 'acc_maya a' }]); await marks(db, note); assert.deepEqual([...has], ['kept']);
});
test('a sign-in that ran out keeps what InFlite hasn’t got and what was asked for, with nothing to read; both are as they were on coming back', async () => {
  const { db, x, u, has } = await both(); assert.equal(await left(db, 'acc_maya', 'ended'), true); assert.deepEqual(has(), [1, 1, 1]); const [k] = db.shelves.kept.values() as unknown as Kept[]; assert.deepEqual([k!.title, k!.file, k!.want], ['', undefined, 'yes']);
  x.w.fetched.length = 0; const h = await started(x); await rest(); assert.deepEqual([x.w.fetched, h.sum().asked.map((r) => r.title)], [['itm_a'], ['itm_a']]); u.w.stop = null; const g = u.open({ lock: locks() }); await g.begin(); await rest(); assert.deepEqual([u.w.made.length, has()], [1, [1, 1, 0]]);
});
test('somebody else signs in: nothing of the last person’s but what they hadn’t sent, never shown, and for a month; then only that there was one', async () => {
  const { db, u, x, has } = await both(); await cameIn(db, 'acc_tom', u.w.now); assert.deepEqual(has(), [0, 1, 1]); x.w.who = u.w.who = 'acc_tom'; const g = u.open({ lock: locks() }); await g.begin(); await rest(); assert.deepEqual([g.list.value, await g.left(), u.w.made], [[], 0, []]);
  assert.equal(await left(db, 'acc_tom', 'on purpose'), true); assert.ok(db.shelves.going.has([...db.shelves.going.keys()][0]!)); await cameIn(db, 'acc_tom', u.w.now + 31 * 864e5); assert.deepEqual(has(), [0, 0, 1]); assert.ok((await db.all<Going>('going'))[0]![1].lost); assert.equal(keyFor('acc_tom', 'x'), 'acc_tom x');
});
