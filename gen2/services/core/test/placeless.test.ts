// Where a photo or a film was taken goes no further than whoever put it here: others in the space get the same picture, as long, without it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { crc32 } from 'node:zlib';
import { blank, blanking, placesIn } from '../src/placeless.ts'; import { ada, maya, tom } from './scene.ts'; import { shelf } from './shelf.ts';
const raw = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0)), join = (...all: (Uint8Array | string)[]) => new Uint8Array(Buffer.concat(all.map((x) => typeof x === 'string' ? raw(x) : x))), has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s, 'latin1'));
const u16 = (n: number, le: boolean) => le ? [n & 255, n >> 8] : [n >> 8, n & 255], u32 = (n: number, le: boolean) => { const b = [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]; return le ? b.reverse() : b; };
/** What a camera writes: which way up, what it's called, its own notes, and the place: north, and three numbers that here are letters, to be looked for. */
function camera(le = true, notes = 'Maker near HOMEPLACE') {
  const e = (tag: number, type: number, n: number, v: number[]) => [...u16(tag, le), ...u16(type, le), ...u32(n, le), ...v], at = (n: number) => u32(n, le);
  // (the first list is at 8 with three entries, then the camera's at 50 with one, then the place's at 68 with two, then what they lead to at 98)
  return join(le ? 'II*\0' : 'MM\0*', new Uint8Array(at(8)), new Uint8Array([...u16(3, le), ...e(0x112, 3, 1, [...u16(6, le), 0, 0]), ...e(0x8769, 4, 1, at(50)), ...e(0x8825, 4, 1, at(68)), ...at(0),
    ...u16(1, le), ...e(0x927c, 7, notes.length, at(122)), ...at(0), ...u16(2, le), ...e(1, 2, 2, [78, 0, 0, 0]), ...e(2, 5, 3, at(98)), ...at(0)]), 'FIFTYNORTH-ZEROWEST-24..', notes);
}
const XMP = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><d exif:GPSLatitude="50,NORTH" photoshop:City="HOMETOWN" dc:format="keep-this"><Iptc4xmpExt:LocationCreated><r Iptc4xmpExt:City="HOMETOWN"/></Iptc4xmpExt:LocationCreated><dc:title>keep-title</dc:title></d></x:xmpmeta>';
const press = (() => { const d = join(...[[0x05, 'keep-name'], [0x5a, 'HOMETOWN'], [0x65, 'HOMELAND']].map(([t, v]) => join(new Uint8Array([0x1c, 2, t as number, 0, (v as string).length]), v as string))); return join('Photoshop 3.0\0', '8BIM\x04\x04\0\0', new Uint8Array(u32(d.length, false)), d); })();
const jpeg = (...parts: (Uint8Array | string)[]) => join('\xff\xd8', ...parts.map((p) => { const b = join(p); return join('\xff\xe1', new Uint8Array(u16(b.length + 2, false)), b); }), '\xff\xda', 'the picture itself'.repeat(40), '\xff\xd9');
const box = (type: string, ...in_: (Uint8Array | string)[]) => { const b = join(...in_); return join(new Uint8Array(u32(b.length + 8, false)), type, b); }, chunk = (type: string, b: Uint8Array) => { const d = join(type, b); return join(new Uint8Array(u32(b.length, false)), d, new Uint8Array(u32(crc32(d), false))); };
const film = () => join(box('ftyp', 'qt  \0\0\0\0'), box('mdat', '+51.1234-000.1234/ is in what was filmed'), box('moov', box('udta', box('\xa9xyz', '\0\x12\x15\xc7+51.1234-000.1234/')), box('meta', 'keep-title', '+51.1234-000.1234+012.300/')));
const strip = async (b: Uint8Array) => { const all = await placesIn(async (at, n) => b.slice(at, at + n), b.length), out = new Uint8Array(b); blank(out, 0, all); assert.equal(out.length, b.length); return { all, out }; };
const SECRET = ['FIFTYNORTH', 'ZEROWEST', 'HOMEPLACE', 'HOMETOWN', 'HOMELAND', '50,NORTH', '51.1234'], clean = (b: Uint8Array, of = SECRET) => assert.deepEqual(of.filter((s) => has(b, s)), []);

test('a photo: the camera’s own place, an editor’s words and a newspaper’s, and nothing else', async () => {
  for (const le of [true, false]) {
    const was = jpeg(join('Exif\0\0', camera(le)), `http://ns.adobe.com/xap/1.0/\0${XMP}`, press), { out } = await strip(was); clean(out); for (const s of ['keep-this', 'keep-title', 'keep-name', 'the picture itself'.repeat(40)]) assert.ok(has(out, s), s);
    // (which way up it is stays, and the way to its place is an entry that leads nowhere)
    const t = Buffer.from(out).indexOf('Exif') + 6; assert.deepEqual([...out.subarray(t + 10, t + 22)], [...was.subarray(t + 10, t + 22)]); assert.equal(has(out.subarray(t, t + 50), le ? '\x25\x88' : '\x88\x25'), false);
  }
});
test('an iPhone’s own notes stay, as they say how bright it should be; a raw photo’s too, or it couldn’t be opened', async () => {
  assert.ok(has((await strip(jpeg(join('Exif\0\0', camera(true, 'Apple iOS\0keep-these'))))).out, 'keep-these')); const r = await strip(join(camera(true, 'keep-these'), 'x'.repeat(64))); assert.ok(has(r.out, 'keep-these')); clean(r.out);
});
test('wherever in it they are, and in a photo with a film after it', async () => {
  const far = 4 * 1024 ** 2 - 9, was = join(jpeg('nothing'), 'z'.repeat(far - jpeg('nothing').length), camera(), 'z'.repeat(50), film()), { out } = await strip(was); clean(out); assert.ok(has(out, 'keep-title'));
});
test('a PNG still adds up', async () => {
  const was = join('\x89PNG\r\n\x1a\n', chunk('IHDR', new Uint8Array(13)), chunk('eXIf', camera()), chunk('iTXt', raw(`XML:com.adobe.xmp\0\0\0\0\0${XMP}`)), chunk('tEXt', raw('Title\0keep-title')), chunk('IDAT', raw('the picture')), chunk('IEND', new Uint8Array(0))), { out } = await strip(was); clean(out); assert.ok(has(out, 'keep-title'));
  const b = Buffer.from(out); for (let at = 8; at < b.length;) { const n = b.readUInt32BE(at); assert.equal(b.readUInt32BE(at + 8 + n), crc32(b.subarray(at + 4, at + 8 + n)), b.toString('latin1', at + 4, at + 8)); at += 12 + n; }
});
test('a film: what’s said of it, and not a byte of what was filmed', async () => {
  const was = film(), { out } = await strip(was); assert.ok(has(out, '+51.1234-000.1234/ is in what was filmed')); clean(out.subarray(Buffer.from(out).indexOf('moov'))); assert.ok(has(out, 'keep-title'));
});
test('what isn’t a photo or a film is never touched, nor one that says nothing, and one that’s broken is only passed over', async () => {
  for (const b of [raw(`%PDF-1.7 ${XMP}`), join('PK\x03\x04', camera()), jpeg('nothing'), raw('short')]) assert.deepEqual((await strip(b)).all, []);
  const c = camera(); for (let i = 8; i < c.length; i++) for (const v of [0, 0x7f, 0xff]) { const b = new Uint8Array(c); b[i] = v; await strip(jpeg(join('Exif\0\0', b)).subarray(0, 60 + i)); }
  const many = join('\xff\xd8', `<x:xmpmeta>${'<exif:GPSAltitude>'.repeat(20_000)}`), t = performance.now(); await strip(many); assert.ok(performance.now() - t < 2000);
});
test('as it goes by, however it’s cut up', async () => {
  const was = jpeg(join('Exif\0\0', camera())), { all, out } = await strip(was); for (const [from, size] of [[0, 7], [31, 13]] as const) {
    const s = new ReadableStream<Uint8Array>({ start(c) { for (let i = from; i < was.length; i += size) c.enqueue(was.subarray(i, i + size)); c.close(); } }).pipeThrough(blanking(from, all)); assert.deepEqual(new Uint8Array(await new Response(s as ReadableStream<Uint8Array<ArrayBuffer>>).arrayBuffer()), out.subarray(from)); }
});
test('shared: whoever put it there has it whole; the others have it without, whole or in pieces, and so are its earlier versions', async () => {
  const s = await shelf(), was = jpeg(join('Exif\0\0', camera())), { id } = await s.up(maya, 'Garden.jpg', was, { space: 'spc_home', mime: 'image/jpeg' }), get = async (who: typeof ada, headers: Record<string, string> = {}, name: 'file.get' | 'file.version' = 'file.get', version?: string) => { const r = await s.core.raw(who, name, { params: { id, ...(version ? { version } : {}) }, headers } as never); return { r, b: new Uint8Array(await r.arrayBuffer()) }; };
  const hers = await get(maya); assert.deepEqual(hers.b, was); const his = await get(tom), { out } = await strip(was); assert.deepEqual(his.b, out); clean(his.b); assert.equal(his.r.headers.get('content-length'), String(was.length)); assert.deepEqual(await get(ada).then((x) => x.b), out, 'whoever runs the space too');
  // (what a browser kept from before isn't taken for the same)
  const [a, b] = [hers.r, his.r].map((r) => r.headers.get('etag')!); assert.notEqual(a, b); assert.equal((await get(tom, { 'if-none-match': a! })).r.status, 200); assert.equal((await get(tom, { 'if-none-match': b! })).r.status, 304);
  const part = await get(tom, { range: 'bytes=100-180', 'if-range': b! }); assert.equal(part.r.status, 206); assert.deepEqual(part.b, out.subarray(100, 181)); assert.equal((await get(tom, { range: 'bytes=100-180', 'if-range': a! })).r.status, 200);
  await s.up(ada, 'Garden.jpg', 'another', { space: 'spc_home', replaces: id }); const [v] = (await s.earlier(tom, id)).versions; assert.deepEqual((await get(tom, {}, 'file.version', v!.id)).b, out); assert.deepEqual((await get(maya, {}, 'file.version', v!.id)).b, was);
  // (a copy of someone else's is still theirs)
  const { item } = await s.copy(tom, id, { space: 'me' }).catch(() => ({ item: null })); void item; assert.ok(!(await s.all<{ value: string }>("SELECT value FROM cache WHERE key LIKE 'places%'")).some((r) => /NORTH|WEST/.test(r.value)));
});
test('and once whoever put it there has left, whoever looks after it has it without too, even from before it was written down whose it was', async () => {
  const s = await shelf(), was = jpeg(join('Exif\0\0', camera())), { id } = await s.up(maya, 'Garden.jpg', was, { space: 'spc_home', mime: 'image/jpeg' }); await s.db.prepare("UPDATE stored SET who = ''").run();
  const get = async (who: typeof ada) => new Uint8Array(await (await s.core.raw(who, 'file.get', { params: { id }, headers: {} } as never)).arrayBuffer()); assert.deepEqual(await get(maya), was); clean(await get(ada));
  await s.core.ok(ada, 'spaces.leave', { params: { id: 'spc_home', account: maya.account } }); assert.equal((await s.item(ada, id)).title, 'Garden.jpg'); clean(await get(ada)); clean(await get(tom));
});
