// Zips and gzips from people and services: what comes out is counted, and what a file says of itself decides nothing.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { once } from 'node:events'; import { setFlagsFromString } from 'node:v8'; import { runInNewContext } from 'node:vm'; import { constants, crc32, createGzip, deflateRawSync, gunzipSync, gzipSync, inflateRawSync } from 'node:zlib';
import { unpack, type Limits, type Unpacked } from '../src/unpack.ts';

const MB = 1024 * 1024, LIMITS: Limits = { each: 25 * MB, all: 128 * MB, files: 50 }, enc = new TextEncoder();
const bytes = (s: string) => enc.encode(s), text = (b: Uint8Array) => new TextDecoder().decode(b);
interface Entry { name: string; data?: Uint8Array; packed?: Uint8Array; says?: number; crc?: number; method?: number; flags?: number; at?: number }
/** A zip with whatever it's told to say, true or not. */
function zip(entries: Entry[], more: { count?: number; note?: string } = {}): Uint8Array<ArrayBuffer> {
  const parts: Buffer[] = [], dir: Buffer[] = []; let at = 0;
  for (const e of entries) {
    const data = e.data ?? new Uint8Array(), method = e.method ?? 8, packed = Buffer.from(e.packed ?? (method === 8 ? deflateRawSync(data) : data)), name = Buffer.from(e.name), says = e.says ?? data.length, sum = e.crc ?? crc32(data);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50); l.writeUInt16LE(20, 4); l.writeUInt16LE(e.flags ?? 0, 6); l.writeUInt16LE(method, 8); l.writeUInt32LE(sum, 14); l.writeUInt32LE(packed.length, 18); l.writeUInt32LE(says, 22); l.writeUInt16LE(name.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(e.flags ?? 0, 8); c.writeUInt16LE(method, 10); c.writeUInt32LE(sum, 16); c.writeUInt32LE(packed.length, 20); c.writeUInt32LE(says, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(e.at ?? at, 42);
    parts.push(l, name, packed); dir.push(c, name); at += 30 + name.length + packed.length;
  }
  const d = Buffer.concat(dir), note = Buffer.from(more.note ?? ''), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(more.count ?? entries.length, 8); end.writeUInt16LE(more.count ?? entries.length, 10); end.writeUInt32LE(d.length, 12); end.writeUInt32LE(at, 16); end.writeUInt16LE(note.length, 20);
  return new Uint8Array(Buffer.concat([...parts, d, end, note]));
}
const all = async (b: Uint8Array, o: Partial<Limits> & { name?: string } = {}) => { const out: Unpacked[] = []; for await (const f of unpack(b, { ...LIMITS, ...o })) out.push(f); return out; };
const said = (f: Unpacked) => 'bytes' in f ? [f.name, f.bytes.length] : [f.name, f.why];
const noughts = (n: number) => deflateRawSync(Buffer.alloc(n), { level: 9 });
/** How much room it asks for, one piece at a time, while `f` runs. */
async function held(f: () => Promise<unknown>): Promise<number[]> { const real = globalThis.Uint8Array, asked: number[] = []; globalThis.Uint8Array = new Proxy(real, { construct(t, a, n) { if (typeof a[0] === 'number') asked.push(a[0]); return Reflect.construct(t, a, n) as object; } }); try { await f(); } finally { globalThis.Uint8Array = real; } return asked; }
/** Like a recording: numbers that hardly change, with some that do. */
const ride = (n: number, seed = 7) => { const out = new Uint8Array(n); let x = seed, v = 120; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; out[i] = i % 4 ? i % 251 : v = (v + (x >> 16) % 5 - 2) & 255; } return out; };

test('a zip’s files, one at a time, by their own names', async () => {
  const a = ride(300_000), b = bytes('<gpx/>'), z = zip([{ name: 'rides/2026/one.fit', data: a }, { name: 'two.gpx', data: b, method: 0 }, { name: 'rides/' }, { name: '__MACOSX/rides/._one.fit', data: b }, { name: 'rides/.DS_Store', data: b }, { name: 'win\\three.tcx', data: bytes('é') }, { name: './rides/./four.fit', data: b }, { name: '../five.fit', data: b }, { name: './.hidden', data: b }], { note: 'from Maya' }), out = await all(z);
  assert.deepEqual(out.map(said), [['one.fit', 300_000], ['two.gpx', 6], ['three.tcx', 2], ['four.fit', 6], ['five.fit', 6]]); assert.ok(out.every((f) => 'bytes' in f)); assert.deepEqual((out[0] as { bytes: Uint8Array }).bytes, a); assert.equal(text((out[1] as { bytes: Uint8Array }).bytes), '<gpx/>');
  // and the same when the zip is a slice of something longer
  const wide = new Uint8Array(z.length + 20); wide.set(z, 9); assert.deepEqual(await all(wide.subarray(9, 9 + z.length)), out);
});
test('every way of packing gives back what went in', async () => {
  for (const [what, data] of [['nothing', new Uint8Array()], ['one', bytes('a')], ['a ride', ride(1_000_003)], ['the same', new Uint8Array(70_000).fill(9)], ['no pattern', crypto.getRandomValues(new Uint8Array(60_000))]] as const)
    for (const o of [{ level: 1 }, { level: 9 }, { level: 0 }, { strategy: constants.Z_FIXED }, { strategy: constants.Z_HUFFMAN_ONLY }, { strategy: constants.Z_RLE }, { windowBits: 9 }, { memLevel: 1 }]) {
      const [f] = await all(new Uint8Array(gzipSync(data, o))), [g] = await all(zip([{ name: 'x.fit', data, packed: deflateRawSync(data, o) }])); for (const r of [f, g]) { assert.ok(r && 'bytes' in r, `${what} ${JSON.stringify(o)}`); assert.deepEqual(r.bytes, new Uint8Array(data)); assert.equal(r.bytes.buffer.byteLength, data.length, 'and no more room kept than that'); }
    }
});
test('a gzip: its name without .gz, or the one inside it, or none', async () => {
  const g = new Uint8Array(gzipSync('hello')); assert.deepEqual((await all(g, { name: 'ride.fit.gz' })).map(said), [['ride.fit', 5]]); assert.deepEqual((await all(g)).map(said), [['', 5]]);
  const named = new Uint8Array([...g.subarray(0, 3), 8 | 4 | 16 | 2, ...g.subarray(4, 10), 2, 0, 1, 2, ...bytes('own.gpx'), 0, ...bytes('a note'), 0, 9, 9, ...g.subarray(10)]); assert.deepEqual((await all(named)).map(said), [['own.gpx', 5]]);
  // a name as long as the file costs no more than one that isn't
  const slashes = new Uint8Array(24 * MB).fill(47), far = new Uint8Array(Buffer.concat([g.subarray(0, 3), Buffer.from([8]), g.subarray(4, 10), slashes, bytes('own.gpx\0'), g.subarray(10)])), before = process.memoryUsage().heapUsed; assert.deepEqual((await all(far)).map(said), [['own.gpx', 5]]); assert.ok(process.memoryUsage().heapUsed - before < 60 * MB);
  // several one after another are one file, as gzip has it; and what trails after isn't its business
  assert.deepEqual((await all(new Uint8Array(Buffer.concat([gzipSync('hello '), gzipSync('there'), Buffer.alloc(12)])))).map((f) => 'bytes' in f && text(f.bytes)), ['hello there']);
});
test('something that isn’t packed is handed over as it is, if it isn’t too big', async () => {
  const g = bytes('<?xml version="1.0"?><gpx/>'), [f] = await all(g, { name: 'a.gpx' }); assert.ok(f && 'bytes' in f && f.name === 'a.gpx' && f.bytes.length === g.length);
  assert.deepEqual((await all(new Uint8Array(11), { each: 10, name: 'b.fit' })).map(said), [['b.fit', 'big']]);
});
test('a zip that says 1 KB and gives 200 MB is stopped at 25 MB, having held no more than that', async () => {
  const z = zip([{ name: 'a.fit', data: bytes('fine') }, { name: 'bomb.gpx', packed: noughts(200 * MB), says: 1024 }, { name: 'c.fit', data: bytes('fine too') }]); let out: Unpacked[] = [];
  const asked = await held(async () => { out = await all(z); }); assert.deepEqual(out.map(said), [['a.fit', 4], ['bomb.gpx', 'big'], ['c.fit', 8]]);
  assert.ok(Math.max(...asked) <= 25 * MB, `${Math.max(...asked)}`); assert.equal(asked.filter((n) => n > MB).length, 1, 'and that once'); assert.match((out[1] as { say: string }).say, /^Too big: 25 MB is the most/);
});
test('25 MB of gzip that would be 25 GB of noughts, the same, in under a second’s work', async () => {
  // one member of 25 MB of noughts, a thousand times over, is what such a file is made of
  const one = gzipSync(Buffer.alloc(25 * MB), { level: 9 }), many = new Uint8Array(Buffer.concat(Array.from({ length: Math.floor(25 * MB / one.length) }, () => one))); assert.ok(many.length > 24 * MB && many.length / one.length > 1000);
  const t = process.cpuUsage(); assert.deepEqual((await all(many, { name: 'long.fit.gz' })).map(said), [['long.fit', 'big']]); const { user, system } = process.cpuUsage(t), ms = (user + system) / 1000; assert.ok(ms < 1000, `${ms} ms`); // (of work: a busy machine takes longer by the clock)
});
test('a file that gives nothing and is all work is stopped too, and one written a few bytes at a time isn’t', async () => {
  // eight tables of codes and nothing in them, 91 bytes, over and over: zlib finds an empty file, and a reader that makes each table whole takes minutes over 24 MB
  const eight = Buffer.from('BMCBAAAAAAAQ/9UkAA4EAAAAAID4ryYBcCAAAAAAAMR/NQmAAwEAAAAAIP6rSQAcCAAAAAAA8V9NAuBAAAAAAACI/2oSAAcCAAAAAED8V5MAOBAAAAAAAOK/mg==', 'base64'), head = gzipSync('').subarray(0, 10);
  const of = (n: number) => new Uint8Array(Buffer.concat([head, ...Array.from({ length: n }, () => eight), Buffer.from([3, 0]), Buffer.alloc(8)])); assert.equal(gunzipSync(of(9)).length, 0); assert.deepEqual((await all(of(9))).map(said), [['', 0]]); assert.deepEqual((await all(of(250_000))).map(said), [['', 'damaged']]);
  // nor by putting a few in each of many, one after another
  assert.deepEqual((await all(new Uint8Array(Buffer.concat(Array.from({ length: 1000 }, () => of(9)))))).map(said), [['', 'damaged']]);
  // and a file with something in it may have a table for each 128 bytes, no more: five of 25 MB with one for each 37 were a quarter of a minute's work
  const little = deflateRawSync(Buffer.alloc(512), { finishFlush: constants.Z_SYNC_FLUSH }), much = Buffer.concat([...Array.from({ length: 4000 }, () => [eight, little]).flat(), Buffer.from([3, 0])]), gives = inflateRawSync(much); assert.equal(gives.length, 4000 * 512); assert.deepEqual((await all(zip([{ name: 'a.fit', data: gives, packed: much }]))).map(said), [['a.fit', 'damaged']]);
  // a recorder that sends each line on as it's written makes tables as small as anything honest does
  const g = createGzip(), out: Buffer[] = [], lines = Array.from({ length: 4000 }, (_, i) => bytes(`${1e9 + i * 7919 % 1e6},${i * 31 % 977},${i * 17 % 211}\n`)); g.on('data', (d: Buffer) => out.push(d)); for (const l of lines) { g.write(l); await new Promise<void>((done) => g.flush(() => done())); } g.end(); await once(g, 'end');
  const [f] = await all(new Uint8Array(Buffer.concat(out))); assert.ok(f && 'bytes' in f); assert.deepEqual(Buffer.from(f.bytes), Buffer.concat(lines));
});
test('many names for the same bytes: they’re unpacked once', async () => {
  const data = ride(5000), z = zip([{ name: 'a.fit', data }, { name: 'b.fit', data, packed: new Uint8Array() }, { name: 'c.fit', data, packed: new Uint8Array() }]), dir = Buffer.from(z.buffer), packed = deflateRawSync(data).length;
  // (the second and third are made to point at the first's)
  for (let at = dir.indexOf('PK\x01\x02', 0, 'latin1'); at >= 0; at = dir.indexOf('PK\x01\x02', at + 1, 'latin1')) { dir.writeUInt32LE(packed, at + 20); dir.writeUInt32LE(0, at + 42); } assert.deepEqual((await all(z)).map(said), [['a.fit', 5000], ['b.fit', 'damaged'], ['c.fit', 'damaged']]);
});
test('a file has only its own bytes with it, so that keeping one isn’t keeping the zip', async () => {
  const z = zip([{ name: 'plain.fit', data: ride(100), method: 0 }, { name: 'packed.fit', data: ride(9000) }]); for (const f of await all(z)) { assert.ok('bytes' in f); assert.equal(f.bytes.buffer.byteLength, f.bytes.length, f.name); }
});
test('one good file and one that runs over: the good one is read, and the other named', async () => {
  const z = zip([{ name: 'big.gpx', data: new Uint8Array(1001) }, { name: 'good.fit', data: bytes('good') }]); assert.deepEqual((await all(z, { each: 1000 })).map(said), [['big.gpx', 'big'], ['good.fit', 4]]);
  assert.deepEqual((await all(zip([{ name: 'just.fit', data: new Uint8Array(1000) }]), { each: 1000 })).map(said), [['just.fit', 1000]]);
  assert.deepEqual((await all(zip([{ name: 'plain.fit', data: new Uint8Array(1001), method: 0 }]), { each: 1000 })).map(said), [['plain.fit', 'big']]);
});
test('all of them together: stopped where the lot passes its most, whatever each one says', async () => {
  const z = zip(Array.from({ length: 6 }, (_, i) => ({ name: `${i}.gpx`, data: new Uint8Array(1000), says: 1 }))), out = await all(z, { all: 3500 }); assert.deepEqual(out.map(said), [['0.gpx', 1000], ['1.gpx', 1000], ['2.gpx', 1000], ['3 more files', 'most']]);
  // what came out of one that was refused counts too, or fifty of those would be over a gigabyte of work
  const packed = noughts(40 * MB), bombs = zip(Array.from({ length: 50 }, (_, i) => ({ name: `${i}.gpx`, packed }))), got = await all(bombs); assert.equal(got.length, 6); assert.deepEqual(said(got.at(-1)!), ['45 more files', 'most']); assert.match((got.at(-1) as { say: string }).say, /128 MB/);
});
test('51 files: fifty of them, and one line for the rest', async () => {
  const of = (n: number) => zip([{ name: 'rides/' }, { name: '.hidden', data: bytes('x') }, ...Array.from({ length: n }, (_, i) => ({ name: `${i}.fit`, data: bytes(`ride ${i}`) }))]);
  const out = await all(of(51)); assert.equal(out.length, 51); assert.ok(out.slice(0, 50).every((f) => 'bytes' in f)); assert.deepEqual(said(out[50]!), ['1 more file', 'many']); assert.match((out[50] as { say: string }).say, /^50 is the most in one zip/);
  assert.equal((await all(of(50))).length, 50); assert.deepEqual(said((await all(of(3000))).at(-1)!), ['2950 more files', 'many']);
});
test('a zip in a zip isn’t opened; a gzip in one is, once', async () => {
  const inner = zip([{ name: 'a.fit', data: bytes('a') }]), g = new Uint8Array(gzipSync('a ride')), out = await all(zip([{ name: 'inner.zip', data: inner }, { name: 'sly.fit', data: inner }, { name: 'one.fit.gz', data: g }, { name: 'two.fit.gz.gz', data: new Uint8Array(gzipSync(g)) }]));
  assert.deepEqual(out.map(said), [['inner.zip', 'inside'], ['sly.fit', 'inside'], ['one.fit', 6], ['two.fit.gz', 'inside']]); assert.equal((out[0] as { say: string }).say, 'There’s a zip inside this zip. Unzip it first, then add them.');
  assert.deepEqual((await all(new Uint8Array(gzipSync(inner)), { name: 'rides.zip.gz' })).map(said), [['rides.zip', 'inside']]);
  // the limits hold through both, and both count
  assert.deepEqual((await all(zip([{ name: 'x.fit.gz', data: new Uint8Array(gzipSync(new Uint8Array(5000))) }]), { each: 4999 })).map(said), [['x.fit', 'big']]);
});
test('a road for Astra of 9 MB from 1 MB is refused at 8', async () => {
  const road = { each: 8 * MB, all: 8 * MB, files: 1 }, packed = (n: number) => new Uint8Array(gzipSync(ride(n))); assert.deepEqual((await all(packed(9 * MB), road)).map(said), [['', 'big']]);
  const [ok] = await all(packed(8 * MB), road); assert.ok(ok && 'bytes' in ok && ok.bytes.length === 8 * MB);
});
test('cut short anywhere: an end, not a wait, and never a throw', async () => {
  const g = new Uint8Array(gzipSync(ride(3000))), z = zip([{ name: 'a.fit', data: ride(1500) }, { name: 'b.gpx', data: bytes('fine'), method: 0 }]);
  for (let n = 0; n < g.length; n++) { const out = await all(g.subarray(0, n), { name: 'a.fit.gz' }); assert.equal(out.length, 1); if (n > 1) assert.equal(said(out[0]!)[1], 'damaged', `${n}`); }
  for (let n = 4; n < z.length; n++) assert.deepEqual((await all(z.subarray(0, n), { name: 'z.zip' })).map(said), [['z.zip', 'damaged']], `${n}`);
});
test('damaged is said, for that one, and the others are read', async () => {
  const data = ride(5000), bad = Buffer.from(deflateRawSync(data)); bad[700]! ^= 0x55;
  const out = await all(zip([{ name: 'bent.fit', data, packed: bad }, { name: 'sum.fit', data, crc: 1 }, { name: 'gone.fit', data, at: 9e6 }, { name: 'good.fit', data }])); assert.deepEqual(out.map(said), [['bent.fit', 'damaged'], ['sum.fit', 'damaged'], ['gone.fit', 'damaged'], ['good.fit', 5000]]);
  // a gzip has a sum of its own, and is held to it
  const g = new Uint8Array(gzipSync(data)); g[g.length - 6]! ^= 1; assert.deepEqual((await all(g, { name: 'a.fit.gz' })).map(said), [['a.fit', 'damaged']]);
  // any byte of it changed gives an answer: right, or said to be wrong, and never something else passed off as the ride
  const z = zip([{ name: 'a.fit', data: ride(400) }]), was = ride(400); for (let i = 0; i < z.length; i++) for (const by of [1, 0x80, 0xff]) { const w = z.slice(); w[i]! ^= by; for (const f of await all(w, { name: 'w.zip' })) if ('bytes' in f && f.name === 'a.fit') assert.deepEqual(f.bytes, was, `${i}`); }
  // a file that points at bytes before its own beginning, and codes no packer makes
  for (const b of [[0x4b, 4, 0x42, 0], [7], [6, 0], [1, 5, 0, 0, 0], [0xfd, 0xff, 0xff, 0xff], [0xed, 0xfd, 1, 0, 0, 0, 0, 0, 0, 0]]) assert.deepEqual((await all(zip([{ name: 'x', packed: new Uint8Array(b) }]))).map(said), [['x', 'damaged']], b.join());
});
test('locked, packed another way, and empty: each says what to do', async () => {
  const out = await all(zip([{ name: 'locked.fit', data: bytes('x'), flags: 1 }, { name: 'odd.fit', data: bytes('x'), method: 93 }, { name: 'fine.fit', data: bytes('x') }])); assert.deepEqual(out.map(said), [['locked.fit', 'locked'], ['odd.fit', 'way'], ['fine.fit', 1]]);
  for (const f of out.slice(0, 2)) assert.match((f as { say: string }).say, /Unzip it first, then add it\.$/);
  assert.deepEqual((await all(zip([]), { name: 'none.zip' })).map(said), [['none.zip', 'empty']]); assert.deepEqual((await all(zip([{ name: 'folder/' }]), { name: 'none.zip' })).map(said), [['none.zip', 'empty']]);
  // in the way of a zip over 4 GB, whether the whole of it says so or one file does
  assert.deepEqual((await all(zip([{ name: 'a.fit', data: bytes('a') }], { count: 0xffff }), { name: 'z.zip' })).map(said), [['z.zip', 'way']]); assert.deepEqual((await all(zip([{ name: 'a.fit', data: bytes('a'), says: 0xffffffff }, { name: 'b.fit', data: bytes('b') }]))).map(said), [['a.fit', 'way'], ['b.fit', 1]]);
  // says it has more files than it has
  assert.deepEqual((await all(zip([{ name: 'a.fit', data: bytes('a') }], { count: 9 }), { name: 'z.zip' })).map(said), [['a.fit', 1], ['z.zip', 'damaged']]);
});
test('a name is only what can be seen of it, and no longer than anyone would write', async () => {
  const [a, b] = await all(zip([{ name: 'rides/a\u202e\u200b\n\u0007b.fit', data: bytes('a') }, { name: `${'é'.repeat(300)}.fit`, data: bytes('b') }])); assert.equal(a!.name, 'ab.fit'); assert.ok(b!.name.length <= 200 && /^é+…é+\.fit$/.test(b!.name), b!.name);
});
test('let go of before the next is opened, and nothing is opened that isn’t asked for', async () => {
  setFlagsFromString('--expose-gc'); const gc = runInNewContext('gc') as () => void, real = globalThis.Uint8Array, two = unpack(zip(['a', 'b'].map((n) => ({ name: `${n}.fit`, data: new Uint8Array(3 * MB) }))), LIMITS); let left: boolean | undefined;
  const first = await (async () => new WeakRef(((await two.next()).value as { bytes: Uint8Array }).bytes))(); await new Promise((done) => setImmediate(done));
  // (looked for just as the room for the second is asked for)
  globalThis.Uint8Array = new Proxy(real, { construct(t, a, by) { if (a[0] === 3 * MB) { gc(); left = !!first.deref(); } return Reflect.construct(t, a, by) as object; } }); try { await two.next(); } finally { globalThis.Uint8Array = real; } assert.equal(left, false);
  const z = zip([{ name: 'a.fit', data: new Uint8Array(2 * MB) }, { name: 'b.fit', data: new Uint8Array(2 * MB) }]), asked = await held(async () => { for await (const _ of unpack(z, LIMITS)) break; }); assert.equal(asked.filter((n) => n >= 2 * MB).length, 1);
});
