// Photos, films, recordings and files: made ready once, sealed before they're anywhere, kept until there's too much, and opened only here.
import { afterEach, mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Said } from '@inflite/contract'; import { CallFailed, type Call } from '@inflite/client'; import { openFile, sealFile } from '@inflite/crypto'; import { sealPhoto } from '../../packages/crypto/src/chat-gen1.ts'; import { signal } from '@preact/signals';
import { MAYA, TOM } from '../../services/chat/test/fakes.ts';
import type { Put, Sent } from '../src/chat/index.ts'; import { media, type Draw } from '../src/chat/media.ts'; import { seeOnce } from '../src/chat/once.ts'; import { memoryChats, newTurn, type FileHere } from '../src/chat/store.ts';
import { turn } from './chat-page.ts';

const DAY = 864e5, NOW = Date.parse('2026-12-21T10:00:00Z'), stops: (() => void)[] = []; afterEach(() => { for (const f of stops.splice(0)) f(); mock.timers.reset(); });
const put = (x: Partial<Put> = {}): Put => ({ id: 'p1', file: new Blob(['a picture'], { type: 'image/png' }), kind: 'photo', ...x }), said = (x: Partial<Said> = {}): Said => ({ id: 'msg_1', chat: 'cht_1', by: TOM, at: '2026-12-21T09:00:00.000Z', form: 2, n: 0, files: [], ...x });
/** A device, and what InFlite has of files. */
function device(o: { most?: number; draw?: Draw } = {}) {
  const db = memoryChats(), has = new Map<string, Uint8Array>(), asked: string[] = [], w = { now: NOW, fail: null as CallFailed | null }, online = signal(true), drawn: number[] = [];
  const call = (async (n: string, a: { params: { file: string } }) => { asked.push(`${n} ${a.params.file}`); if (w.fail) throw w.fail; const d = has.get(a.params.file); if (!d) throw new CallFailed('not_found'); return new Response(d as BodyInit); }) as unknown as Call;
  const m = media({ db, call, online, now: () => w.now, draw: o.draw ?? (async (f, most) => { drawn.push(most); return { blob: new Blob([most > 100 ? await f.arrayBuffer() : 'tiny'], { type: 'image/jpeg' }), w: 800, h: 600 }; }), film: async () => ({ w: 640, h: 360, secs: 12, tiny: 'data:image/jpeg;base64,/9j/a' }), ...(o.most ? { most: o.most } : {}) }); stops.push(() => m.stop());
  /** something sent by somebody else */ const sent = async (id: string, words: string, x: Partial<Sent> = {}): Promise<Sent> => { const { k, data } = await sealFile('cht_1', id, new TextEncoder().encode(words)); has.set(id, data); return { id, k, kind: 'photo', mime: 'image/jpeg', size: words.length, ...x }; };
  return { db, has, asked, w, online, drawn, call, m, sent };
}
test('a photo’s drawn again, sealed under a key of its own, and waits here to go up; the same one is only made ready once', async () => {
  const d = device(), p = put({ alt: ' A dog on the beach ' }), [a, b] = await Promise.all([d.m.ready('cht_1', p), d.m.ready('cht_1', p)]); assert.equal(a, b); const { id, k, tiny, ...of } = a.sent; assert.deepEqual(of, { kind: 'photo', mime: 'image/jpeg', size: 9, w: 800, h: 600, alt: 'A dog on the beach' }); assert.match(id, /^cfl_/); assert.equal(tiny, `data:image/jpeg;base64,${btoa('tiny')}`); assert.deepEqual(d.drawn, [2048, 24]);
  const f = (await d.db.get('files', id))!; assert.deepEqual([f.out, f.used, f.size], [true, Infinity, f.data.byteLength]); assert.deepEqual(a.out, { id, size: f.size }); assert.equal(new TextDecoder().decode(await openFile('cht_1', id, k, new Uint8Array(f.data))), 'a picture'); await assert.rejects(openFile('cht_2', id, k, new Uint8Array(f.data)));
  assert.notEqual((await d.m.ready('cht_2', p)).sent.id, id, 'and in another chat it’s sealed again');
});
const T = (s: string) => new TextEncoder().encode(s), part = (s: string | number[]) => { const b = typeof s === 'string' ? T(s) : s; return [b.length, ...b]; };
/** One that moves: two pictures, each with how long it stays and colours of its own, and that it goes round again. `more` is what else a program put in. */
const HEAD = [...T('GIF89a'), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255], AGAIN = [0x21, 0xff, ...part('NETSCAPE2.0'), 3, 1, 0, 0, 0], frame = (c: number) => [0x21, 0xf9, 4, 0, 10, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x80, c, 0, 0, 0, c, 0, 2, 2, 0x44, 1, 0];
const PLACE = 'Quay House, 12:04', NOTES = [0x21, 0xfe, ...part(PLACE), ...part('on a phone'), 0], XMP = [0x21, 0xff, ...part('XMP DataXMP'), ...part(`<x>${PLACE}</x>`), 0], OVER = [0x21, 1, ...part(new Array<number>(12).fill(0)), ...part(PLACE), 0];
test('a picture that moves is sent with its pictures and whether it goes round, and nothing else that was in it', async () => {
  const bare = [...HEAD, ...AGAIN, ...frame(1), ...frame(2), 0x3b], full = [...HEAD, ...NOTES, ...AGAIN, ...XMP, ...frame(1), 0x21, 0xf9, 4, 1, 9, 9, 0, 0, ...OVER, ...NOTES, ...frame(2), 0x3b, ...T(PLACE)], d = device(), go = async (id: string, b: number[], type = 'image/gif') => { const { sent } = await d.m.ready('cht_1', put({ id, file: new Blob([new Uint8Array(b)], { type }) })); return { sent, is: await openFile('cht_1', sent.id, sent.k, new Uint8Array((await d.db.get('files', sent.id))!.data)) }; };
  for (const [id, b] of [['full', full], ['bare', bare]] as const) { const { sent, is } = await go(id, b); assert.deepEqual([...is], bare, id); assert.deepEqual([sent.mime, sent.size], ['image/gif', bare.length]); } assert.equal((await go('called', full, 'image/png')).sent.mime, 'image/gif', 'whatever it’s called');
  // (one that can't be followed to its end is sent still, as every other photo is)
  for (const [id, b] of [['cut', full.slice(0, 60)], ['odd', [...HEAD, ...frame(1), 7, ...T(PLACE), 0x3b]], ['none', [...HEAD, 0x3b]], ['head', [...T('GIF89a')]]] as const) assert.equal((await go(id, [...b])).sent.mime, 'image/jpeg', id);
});
test('a photo that’s only called a GIF is drawn again like any other', async () => {
  const d = device({ draw: async () => ({ blob: new Blob(['drawn'], { type: 'image/jpeg' }), w: 4, h: 3 }) }), { sent } = await d.m.ready('cht_1', put({ file: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe1]), `Exif GPS ${PLACE}`], { type: 'image/gif' }) })); assert.equal(sent.mime, 'image/jpeg'); assert.equal(new TextDecoder().decode(await openFile('cht_1', sent.id, sent.k, new Uint8Array((await d.db.get('files', sent.id))!.data))), 'drawn');
});
test('one to be seen once has nothing to stand for it', async () => {
  const d = device(), once = await d.m.ready('cht_1', put({ once: true })); assert.deepEqual([once.sent.once, once.sent.tiny, once.out.once], [true, undefined, true]);
});
test('a recording, a film and a file say what they are', async () => {
  const d = device(), voice = (await d.m.ready('cht_1', put({ id: 'v', kind: 'voice', file: new Blob(['aaa'], { type: 'audio/webm;codecs=opus' }), secs: 4.2, peaks: [1, 2], name: 'x' }))).sent; assert.deepEqual([voice.mime, voice.secs, voice.peaks, voice.name], ['audio/webm', 4.2, [1, 2], undefined]);
  const film = (await d.m.ready('cht_1', put({ id: 'f', kind: 'video', file: new Blob(['aaa'], { type: 'video/mp4' }) }))).sent; assert.deepEqual([film.w, film.h, film.secs, !!film.tiny], [640, 360, 12, true]); const file = (await d.m.ready('cht_1', put({ id: 'd', kind: 'file', name: 'Plan.pdf', file: new Blob(['aaa']) }))).sent; assert.deepEqual([file.name, file.mime, file.size], ['Plan.pdf', 'application/octet-stream', 3]);
});
test('what can’t be sent is said so that it can be shown, and may be tried again', async () => {
  let no = true; const d = device({ draw: async (f) => { if (no) throw new Error('HEIC'); return { blob: f, w: 1, h: 1 }; } }), code = (e: CallFailed) => e instanceof CallFailed && e.code === 'cannot'; await assert.rejects(d.m.ready('cht_1', put()), (e: CallFailed) => code(e) && /Send it as a file, or save it as a JPEG/.test(e.message)); no = false; assert.ok(await d.m.ready('cht_1', put()));
  await assert.rejects(d.m.ready('cht_1', put({ id: 'b', kind: 'file', file: new Blob([new Uint8Array(25 * 1024 * 1024 + 1)]) })), (e: CallFailed) => code(e) && /up to 25 MB/.test(e.message)); await assert.rejects(d.m.ready('cht_1', put({ id: 'n', kind: 'file', file: new Blob([]) })), /is empty/); assert.equal((await d.db.filesHere()).length, 1);
});
test('up, it stays here to be looked at, but for one to be seen once; not going, it goes, unless something else still wants it', async () => {
  const d = device(), a = await d.m.ready('cht_1', put()), b = await d.m.ready('cht_1', put({ id: 'o', once: true })), c = await d.m.ready('cht_1', put({ id: 'c' })); await d.db.write(await d.m.up([a.out, b.out])); assert.deepEqual([(await d.db.get('files', a.sent.id))?.used, (await d.db.get('files', a.sent.id))?.out, await d.db.get('files', b.sent.id)], [NOW, undefined, undefined]); assert.equal(await (await d.m.file(said(), a.sent)).text(), 'a picture'); assert.deepEqual(d.asked, []);
  await d.db.write([{ in: 'out', put: { turn: newTurn(NOW), chat: 'cht_1', id: 'msg_9', at: NOW, tries: 0, do: 'say', box: '', files: [c.out] } }]); await d.m.drop([c.sent.id]); assert.ok(await d.db.get('files', c.sent.id)); await d.db.write([{ in: 'out', clear: true }]); await d.m.drop([c.sent.id]); assert.equal(await d.db.get('files', c.sent.id), undefined); assert.notEqual((await d.m.ready('cht_1', put({ id: 'c' }))).sent.id, c.sent.id, 'and it can be chosen again');
});
test('one from somebody else is fetched once, opened, and kept here as it came: sealed', async () => {
  const d = device(), s = await d.sent('cfl_a', 'the sea', { name: undefined }); await d.db.write([{ in: 'said', put: said() }]); const [f, g] = await Promise.all([d.m.file(said(), s), d.m.file(said(), s)]); assert.deepEqual([await f.text(), await g.text(), f.name, f.type], ['the sea', 'the sea', 'Photo.jpg', 'image/jpeg']); assert.equal(d.asked.length, 1); await d.m.file(said(), s); assert.equal(d.asked.length, 1);
  const is = (await d.db.get('files', 'cfl_a'))!; assert.deepEqual(new Uint8Array(is.data), d.has.get('cfl_a')); assert.doesNotMatch(new TextDecoder().decode(is.data), /the sea/); d.w.now += 2 * DAY; await d.m.file(said(), s); await turn(); assert.equal((await d.db.get('files', 'cfl_a'))!.used, d.w.now);
  // (spoilt on the disk: InFlite's isn't)
  await d.db.write([{ in: 'files', put: { ...is, data: new ArrayBuffer(is.size) } }]); assert.equal(await (await d.m.file(said(), s)).text(), 'the sea'); assert.equal(d.asked.length, 2);
  // (and what's been taken back isn't kept after all)
  const t = await d.sent('cfl_b', 'gone'); await d.db.write([{ in: 'said', put: said({ id: 'msg_2', at: '2026-12-21T09:01:00.000Z', back: true }) }]); await d.m.file(said({ id: 'msg_2' }), t); assert.equal(await d.db.get('files', 'cfl_b'), undefined);
});
test('one from the older InFlite opens with what it was locked with there', async () => {
  const d = device(), p = await sealPhoto('uuid-1', new TextEncoder().encode('the old sea')), v = await sealPhoto('uuid-2', new TextEncoder().encode('the old song'), 'voice'); d.has.set('cfl_a', p.data); d.has.set('cfl_b', v.data); const was = (id: string) => ({ id, from: 'u1', type: 'msg', sentAt: 1 });
  assert.equal(await (await d.m.file(said({ form: 1, was: was('uuid-1') }), { id: 'cfl_a', k: `${p.k}.${p.iv}`, kind: 'photo', mime: 'image/jpeg', size: 0 })).text(), 'the old sea'); assert.equal(await (await d.m.file(said({ form: 1, was: was('uuid-2') }), { id: 'cfl_b', k: `${v.k}.${v.iv}`, kind: 'voice', mime: 'audio/mp4', size: 0 })).text(), 'the old song');
});
test('when there’s too much, those looked at longest ago go, and never one that’s still to go up', async () => {
  const d = device({ most: 60_000 }), here = async () => (await d.db.filesHere()).map((f) => f.id).sort(), old = (id: string, used: number): FileHere => ({ id, chat: 'cht_1', data: new ArrayBuffer(16_000), size: 16_000, used }); await d.db.write([{ in: 'files', put: old('cfl_1', 30) }, { in: 'files', put: old('cfl_2', 10) }, { in: 'files', put: { ...old('cfl_3', 5), out: true } }]); const s = await d.sent('cfl_4', 'new'); await d.db.write([{ in: 'said', put: said() }]); await d.m.file(said(), s); assert.deepEqual(await here(), ['cfl_1', 'cfl_3', 'cfl_4']);
  assert.ok(await d.m.size() > 48_000); await d.m.clear(); assert.deepEqual(await here(), ['cfl_3']); assert.equal(await (await d.m.file(said(), s)).text(), 'new', 'it comes back when it’s looked at');
});
test('files still to go up are never let go of to make room, however little there is', async () => {
  const d = device({ most: 20_000 }), waits = (id: string): FileHere => ({ id, chat: 'cht_1', data: new ArrayBuffer(16_000), size: 16_000, used: Infinity, out: true }); await d.db.write([{ in: 'files', put: waits('cfl_1') }, { in: 'files', put: waits('cfl_2') }, { in: 'said', put: said() }]); await d.m.file(said(), await d.sent('cfl_3', 'new')); assert.deepEqual((await d.db.filesHere()).map((f) => f.id).sort(), ['cfl_1', 'cfl_2', 'cfl_3']);
});
test('a file that comes once Chat’s been stopped is given to whoever asked, and isn’t written down', async () => {
  const d = device(), s = await d.sent('cfl_a', 'the sea'); await d.db.write([{ in: 'said', put: said() }]); let on = () => {}; const slow = new Promise<void>((ok) => { on = ok; }), real = d.db.write; let wrote = 0; d.db.write = async (x) => { wrote++; return real(x); };
  const m = media({ db: d.db, online: d.online, now: () => d.w.now, call: (async (...a: Parameters<Call>) => { const r = await d.call(...a); await slow; return r; }) as unknown as Call }), f = m.file(said(), s); await turn(); m.stop(); on(); assert.equal(await (await f).text(), 'the sea'); assert.deepEqual([wrote, await d.db.filesHere()], [0, []]);
});
test('full, with nothing here that can be had again, it’s said', async () => {
  const d = device(); d.db.write = async () => { throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); }; await assert.rejects(d.m.ready('cht_1', put()), /There isn’t room left on this device/); assert.deepEqual(await d.db.filesHere(), []);
});
test('as an address: one for everybody who’s looking, let go of a little after the last has, and tried again when there’s a connection', async () => {
  const made: string[] = [], shut: string[] = [], was = [URL.createObjectURL, URL.revokeObjectURL] as const; URL.createObjectURL = () => { made.push(`blob:${made.length}`); return made.at(-1)!; }; URL.revokeObjectURL = (u) => { shut.push(u); }; stops.push(() => { [URL.createObjectURL, URL.revokeObjectURL] = was; }); mock.timers.enable({ apis: ['setTimeout'] });
  const quiet = async () => { for (const end = performance.now() + 80; performance.now() < end;) await new Promise((ok) => setImmediate(ok)); }, d = device(), s = await d.sent('cfl_a', 'the sea'), a = d.m.look(said(), s); assert.equal(a.url.value, undefined); assert.equal(d.asked.length, 0, 'nothing’s asked for until it’s wanted'); const one = a.use(), two = d.m.look(said(), s).use(); await quiet(); assert.equal(a.url.value, 'blob:0'); assert.equal(d.asked.length, 1);
  one(); one(); mock.timers.tick(60e3); assert.deepEqual(shut, []); two(); mock.timers.tick(10e3); const three = d.m.look(said(), s).use(); mock.timers.tick(60e3); assert.deepEqual(shut, []); three(); mock.timers.tick(31e3); assert.deepEqual(shut, ['blob:0']); assert.equal(a.url.value, undefined, 'nobody’s left with an address that’s gone');
  const t = await d.sent('cfl_b', 'far away'), far = d.m.look(said(), t); d.w.fail = new CallFailed('offline'); d.online.value = false; far.use(); await quiet(); assert.equal(far.url.value, null); d.w.fail = null; d.online.value = true; await quiet(); assert.equal(far.url.value, 'blob:1');
  const none = d.m.look(said(), { ...t, id: 'cfl_none' }); none.use(); await quiet(); assert.equal(none.url.value, null); const n = d.asked.length; d.online.value = false; d.online.value = true; await quiet(); assert.equal(d.asked.length, n, 'one that isn’t there is asked for once');
});

test('a photo to be seen once: opened, never kept, and seen from that moment', async () => {
  const d = device(), s = await d.sent('cfl_a', 'just this once', { once: true }), m = said({ files: [{ id: 'cfl_a', size: 1, once: true, opened: [], gone: false }] }); await d.db.write([{ in: 'said', put: m }]); const b = await seeOnce({ db: d.db, call: d.call, account: MAYA, pause: turn, now: () => d.w.now }, m, s); assert.equal(await b.text(), 'just this once'); assert.deepEqual((await d.db.said('msg_1'))!.files[0]!.opened, [MAYA]); assert.deepEqual(await d.db.filesHere(), []); assert.deepEqual(d.asked, ['chat.file.once cfl_a']);
});
test('the connection goes while it’s coming: it’s asked for again; but not once it’s been seen, nor for longer than InFlite gives it', async () => {
  const d = device(), s = await d.sent('cfl_a', 'just this once', { once: true }), m = said({ files: [{ id: 'cfl_a', size: 1, once: true, opened: [], gone: false }] }); await d.db.write([{ in: 'said', put: m }]); let n = 0; const o = (call: Call) => ({ db: d.db, call, account: MAYA, pause: async (ms: number) => { d.w.now += ms; }, now: () => d.w.now });
  const breaks = (async (...a: Parameters<Call>) => { const r = await d.call(...a) as Response; return ++n < 3 ? { arrayBuffer: async () => { throw new TypeError('network'); } } : r; }) as unknown as Call; assert.equal(await (await seeOnce(o(breaks), m, s)).text(), 'just this once'); assert.equal(n, 3);
  const never = (async (...a: Parameters<Call>) => { await d.call(...a); return { arrayBuffer: async () => { throw new TypeError('network'); } }; }) as unknown as Call; await assert.rejects(seeOnce(o(never), m, s), (e: CallFailed) => e.code === 'offline');
  d.w.fail = new CallFailed('cannot', 'You’ve already opened this photo.'); await d.db.write([{ in: 'said', put: m }]); await assert.rejects(seeOnce(o(d.call), m, s), /already opened/); assert.deepEqual((await d.db.said('msg_1'))!.files[0]!.opened, [MAYA]); d.w.fail = new CallFailed('offline'); await d.db.write([{ in: 'said', put: m }]); const before = d.asked.length; await assert.rejects(seeOnce(o(d.call), m, s)); assert.equal(d.asked.length - before, 2); assert.deepEqual((await d.db.said('msg_1'))!.files[0]!.opened, [], 'nothing was opened, so they can press it again');
});
