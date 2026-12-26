// The road map's own tool: it's the one that's named or it isn't there at all.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { gzipSync } from 'node:zlib';
import { fetchRoads, hereIs, lock, unpack, type Lock } from '../roads.mjs';

/** A tar, as GNU's makes one. */
const tar = (files: [name: string, body: string | Buffer, type?: string][]) => Buffer.concat([...files.flatMap(([name, body, type = '0']) => { const b = Buffer.from(body), h = Buffer.alloc(512); h.write(name, 0); h.write('0000644\0', 100); h.write(`${b.length.toString(8).padStart(11, '0')}\0`, 124); h.write(type, 156); h.write('ustar\0', 257); return [h, b, Buffer.alloc((512 - b.length % 512) % 512)]; }), Buffer.alloc(1024)]);
const MAP: Parameters<typeof tar>[0] = [['./', '', '5'], ['./1.bin', Buffer.alloc(700, 7)], ['./20.bin', Buffer.alloc(512, 9)], ['./kinds.json', '["highway=road"]'], ['./map.json', '{}']], packed = gzipSync(tar(MAP)), sum = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const place = () => { const dir = mkdtempSync(join(tmpdir(), 'roads-')); return { dir, to: join(dir, 'map') }; }, named = (o: Partial<Lock> = {}): Lock => ({ url: 'https://example.com/a/roads.tar.gz', sha256: sum(packed), bytes: packed.length, squares: 2, ...o });

test('which map it is: one release’s, by its checksum', () => { assert.match(lock.url, /^https:\/\/github\.com\/georgefarrowgreen1\/inflite\/releases\/download\/roads-[\w-]+\/roads\.tar\.gz$/); assert.match(lock.sha256, /^[0-9a-f]{64}$/); assert.ok(lock.squares > 1000 && lock.bytes > 1e8); });
test('it’s got once, unpacked whole, and only the map is sent', async () => {
  const { dir, to } = place(); let asked = 0; const get = (async () => { asked++; return new Response(new Uint8Array(packed)); }) as typeof fetch, o = { to, lock: named(), get, say: () => {} }; assert.ok(!hereIs(o)); assert.equal(await fetchRoads(o), to); assert.equal(readFileSync(join(to, '1.bin')).length, 700); assert.equal(readFileSync(join(to, 'kinds.json'), 'utf8'), '["highway=road"]'); assert.ok(hereIs(o));
  assert.deepEqual(readFileSync(join(to, '.assetsignore'), 'utf8').trim().split('\n'), ['.whole', '.assetsignore']); await fetchRoads(o); assert.equal(asked, 1); assert.deepEqual(readdirSync(dir), ['map'], 'nothing else is left about');
  const other = gzipSync(tar([...MAP.slice(0, 2), ...MAP.slice(3)])); await fetchRoads({ ...o, lock: named({ sha256: sum(other), squares: 1 }), get: (async () => new Response(new Uint8Array(other))) as typeof fetch }); assert.ok(!existsSync(join(to, '20.bin')), 'a newer one takes its place'); rmSync(dir, { recursive: true });
});
test('one that isn’t what was asked for, isn’t whole, or can’t be had leaves the one before as it was', async () => {
  const { dir, to } = place(), was = named({ sha256: 'an older one' }); mkdirSync(to); writeFileSync(join(to, '.whole'), was.sha256); const cut = gzipSync(tar(MAP).subarray(0, 900)); let asked = 0;
  for (const [body, o, why] of [[packed, { sha256: '0'.repeat(64) }, /isn’t the road map that was asked for/], [packed, { squares: 3 }, /has 4 files, and should have 5/], [cut, { sha256: sum(cut) }, /isn’t whole/], [null, {}, /answered 404/]] as [Buffer | null, Partial<Lock>, RegExp][]) await assert.rejects(fetchRoads({ to, lock: named(o), say: () => {}, get: (async () => { asked++; return new Response(body && new Uint8Array(body), { status: body ? 200 : 404 }); }) as typeof fetch }), why);
  assert.equal(asked, 3 + 1 + 1 + 3); assert.ok(hereIs({ to, lock: was })); assert.deepEqual(readdirSync(dir), ['map']); rmSync(dir, { recursive: true });
});
test('nothing but the map’s own files comes out of it, and it’s the same however it arrives', async () => {
  const { dir } = place(); for (const [name, type] of [['../1.bin', '0'], ['/etc/passwd', '0'], ['a/1.bin', '0'], ['1.bin', '2'], ['.assetsignore', '0']] as const) await assert.rejects(unpack(tar([[name, 'x', type]]), dir), /something else in it/); assert.deepEqual(readdirSync(dir), []); const all = tar(MAP); async function* bits() { for (let i = 0; i < all.length; i += 333) yield all.subarray(i, i + 333); }
  assert.equal(await unpack(bits(), dir), 4); assert.equal(readFileSync(join(dir, '1.bin')).length, 700); assert.ok(readFileSync(join(dir, '20.bin')).every((b) => b === 9)); rmSync(dir, { recursive: true });
});
