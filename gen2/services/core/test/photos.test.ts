// People's photos: who sees one, what's kept of a picture, and what becomes of the one before. The last test is on real
// workerd, so that every query is one D1 takes and the bytes really come and go.
import { after, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import type { Actor } from '@inflite/contract'; import { newId, rawCall } from '@inflite/server'; import { tester, testActor } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { bare, keep, photoFrom, photoViews } from '../src/photos.ts'; import { letGo } from '../src/stored.ts';
import { ada, ctx, envWith, maya, shared, tom } from './scene.ts';

/* ---- pictures ---- */
const text = (s: string) => [...s].map((c) => c.charCodeAt(0)), join = (...all: ArrayLike<number>[]) => Uint8Array.from(all.flatMap((x) => Array.from(x)));
const part = (mark: number, body: ArrayLike<number>) => join([0xff, mark, (body.length + 2) >> 8, (body.length + 2) & 255], body);
const START = [0xff, 0xd8], END = [0xff, 0xd9], JFIF = part(0xe0, [...text('JFIF\0'), 1, 2, 0, 0, 1, 0, 1, 0, 0]), ADOBE = part(0xee, [...text('Adobe'), 0, 100, 0, 0, 0, 0, 1]);
const frame = (wide = 512, high = 512, mark = 0xc0) => part(mark, [8, high >> 8, high & 255, wide >> 8, wide & 255, 1, 1, 0x11, 0]), tables = join(part(0xdb, new Uint8Array(65).fill(1)), part(0xc4, new Uint8Array(20)));
/** One pass over the picture: with a marker's first byte in it, and a place to start again from. */
const scan = (fill: number, n = 60) => join(part(0xda, [1, 1, 0, 0, 63, 0]), new Uint8Array(n).fill(fill), [0xff, 0x00, 0xff, 0xd3, fill]);
const jpeg = (fill = 7, n?: number) => join(START, JFIF, frame(), tables, scan(fill, n), END);
/** Where a phone says a picture was taken. */
const PLACE = part(0xe1, text('Exif\0\0GPS 50.8703 N 0.0110 E')), says = (b: Uint8Array, s: string) => Buffer.from(b).includes(s);

/* ---- a house ---- */
function bucket() {
  const all = new Map<string, Uint8Array>(), types = new Map<string, unknown>(); let down = false;
  return { all, types, down: (x: boolean) => { down = x; }, async put(k: string, v: Uint8Array, o: { httpMetadata?: { contentType?: string } }) { if (down) throw new Error('R2 is down'); all.set(k, v.slice()); types.set(k, o?.httpMetadata?.contentType); }, async get(k: string) { const b = all.get(k); return b ? { size: b.length, body: new Blob([b.slice()]).stream() } : null; }, async delete(k: string | string[]) { for (const x of [k].flat()) all.delete(x); } };
}
const zed = testActor({ account: 'acc_zed', name: 'Zed' }), guest: Actor = { ...tom, role: 'guest' };
/** Maya runs Home, with Ada and Tom (a guest) in it. Zed isn't. */
async function stage() {
  const files = bucket(), env = envWith({ FILES: files as unknown as R2Bucket }), core = tester('core', handlers, env), db = env.DB; await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [ada, 'edit'], [guest, 'view']]);
  const put = (who: Actor, b: BodyInit, headers?: Record<string, string>) => core.raw(who, 'photo.put', { raw: b, headers }), get = (who: Actor, whose: Actor, v?: string, headers?: Record<string, string>) => core.raw(who, 'photo.get', { params: { account: whose.account }, query: { v }, headers });
  return { env, core, db, files, put, get, set: async (who: Actor, b: Uint8Array = jpeg()) => { const r = await put(who, b as BodyInit); assert.equal(r.status, 200, await r.clone().text()); return ((await r.json()) as { v: string }).v; },
    list: async (who: Actor) => Object.fromEntries((await core.ok(who, 'photo.list')).photos.map((x) => [x.account, x.v])), row: (who: Actor) => db.prepare('SELECT * FROM photos WHERE account = ?1').bind(who.account).first<Record<string, unknown>>(),
    on: (state = 'on') => db.prepare("INSERT INTO crossings (account, area, state, started) VALUES ('acc_maya', 'photo', ?1, 1) ON CONFLICT DO UPDATE SET state = ?1").bind(state).run() };
}
const refused = async (r: Response, code: string, words: RegExp) => { const { error } = await r.json() as { error: { code: string; message: string } }; assert.equal(error.code, code); assert.match(error.message, words); };

/* ---- who sees one ---- */
test('someone in a space with you sees it, nobody else does, and leaving ends it', async () => {
  const s = await stage(), v = await s.set(maya); for (const who of [maya, ada, guest]) { assert.deepEqual(await s.list(who), { acc_maya: v }, who.name); const r = await s.get(who, maya, v); assert.equal(r.status, 200, who.name); assert.deepEqual(new Uint8Array(await r.arrayBuffer()), jpeg()); }
  const own = await s.set(zed); assert.deepEqual(await s.list(zed), { acc_zed: own }, 'their own, in no space at all'); assert.equal((await s.get(zed, zed, own)).status, 200); const no = await s.get(zed, maya, v), none = await s.get(zed, ada); assert.equal(no.status, 404); const said = (x: { error: { code: string; message: string } }) => [x.error.code, x.error.message]; assert.deepEqual(said(await no.json() as never), said(await none.json() as never), 'the same as having none');
  await s.core.ok(ada, 'spaces.leave', { params: { id: 'spc_home', account: ada.account } }); assert.deepEqual(await s.list(ada), {}); assert.equal((await s.get(ada, maya, v, { 'if-none-match': `"${v}"` })).status, 404, 'not even that it’s the one they had'); assert.deepEqual(await s.list(guest), { acc_maya: v });
});
test('the list and the photo agree, for everyone and everyone', async () => {
  const s = await stage(), all = [maya, ada, guest, zed]; await shared(s.env, 'spc_club', 'Club', [[ada, 'owner'], [zed, 'view']]); for (const who of all) await s.set(who); await s.core.ok(ada, 'photo.remove');
  for (const who of all) { const seen = await s.list(who); for (const whose of all) assert.equal((await s.get(who, whose)).status === 200, whose.account in seen, `${who.name}, ${whose.name}`); }
  assert.deepEqual(Object.keys(await s.list(ada)), ['acc_maya', 'acc_tom', 'acc_zed'], 'each once'); assert.deepEqual(Object.keys(await s.list(zed)), ['acc_zed']);
});
test('someone goes just as their other device sends a new photo: neither is left', async () => {
  const s = await stage(); await s.set(maya); await s.set(ada); const batch = s.db.batch.bind(s.db); let did = false; s.db.batch = (async (all: D1PreparedStatement[]) => { if (!did && all.length > 15) { did = true; await s.set(maya, jpeg(9)); } return batch(all); }) as typeof s.db.batch;
  await s.core.ok({ ...maya, via: 'system' }, 'core.remove'); assert.ok(did); assert.equal(await s.row(maya), null); assert.deepEqual([...s.files.all.keys()], [(await s.row(ada))!.key]); assert.deepEqual((await s.db.prepare("SELECT account, who FROM stored WHERE gone IS NULL OR account <> ''").all()).results, []);
});
test('a guest may have one, and it isn’t for a key or an outside app to change', async () => {
  const s = await stage(), v = await s.set(guest); assert.deepEqual(await s.list(maya), { acc_tom: v });
  const key: Actor = { ...maya, via: 'token', scopes: ['people:read'] }, other: Actor = { ...key, scopes: ['items:read'] }; assert.deepEqual(await s.list(key), { acc_tom: v }); assert.equal((await s.get(key, tom)).status, 200);
  for (const who of [key, { ...maya, via: 'app' } as Actor]) { await refused(await s.put(who, jpeg()), 'not_allowed', /key/); const r = await s.core.call(who, 'photo.remove'); assert.ok(!r.ok && r.error.code === 'not_allowed'); } assert.equal((await s.get(other, tom)).status, 403); assert.equal((await s.core.call(other, 'photo.list')).ok, false); assert.equal(await s.row(maya), null);
});

/* ---- how it's sent ---- */
test('it’s kept by a browser for a day under its own address, and asked about again under any other', async () => {
  const s = await stage(), v = await s.set(maya), h = async (r: Response) => [r.status, r.headers.get('cache-control'), r.headers.get('etag')]; assert.match(v, /^[a-z0-9]{8,40}$/);
  const r = await s.get(ada, maya, v); assert.deepEqual(await h(r), [200, 'private, max-age=86400', `"${v}"`]); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.equal(r.headers.get('content-length'), String(jpeg().length));
  const same = await s.get(ada, maya, v, { 'if-none-match': `W/"x", W/"${v}"` }); assert.deepEqual(await h(same), [304, 'private, max-age=86400', `"${v}"`]); assert.equal(same.body, null);
  const now = await s.set(maya, jpeg(9)); assert.notEqual(now, v); for (const asked of [undefined, v]) assert.deepEqual(await h(await s.get(ada, maya, asked)), [200, 'private, no-cache', `"${now}"`]); assert.equal((await s.get(ada, maya, now, { 'if-none-match': `"${v}"` })).status, 200);
});
test('one changed while it’s being fetched is given as it is now', async () => {
  const s = await stage(); await s.set(maya); const get = s.files.get.bind(s.files); let once = true; s.files.get = async (k) => { if (once) { once = false; await s.set(maya, jpeg(9)); s.files.all.delete(k); } return get(k); };
  assert.deepEqual(new Uint8Array(await (await s.get(ada, maya)).arrayBuffer()), jpeg(9)); s.files.all.clear(); assert.equal((await s.get(ada, maya)).status, 404, 'its bytes are lost: the same as none');
});

/* ---- what's kept of a picture ---- */
test('a photo with a place in it is stored without', async () => {
  const s = await stage(), v = await s.set(maya, join(START, JFIF, PLACE, part(0xed, text('Photoshop 50.87')), part(0xfe, text('taken at home')), frame(), tables, scan(7), PLACE, scan(8), END, text('and a film, taken at 50.87')));
  const want = join(START, JFIF, frame(), tables, scan(7), scan(8), END), kept = [...s.files.all.values()]; assert.equal(kept.length, 1); assert.deepEqual(kept[0], want); assert.deepEqual([...s.files.types.values()], ['image/jpeg']); assert.deepEqual(new Uint8Array(await (await s.get(ada, maya, v)).arrayBuffer()), want);
  const row = await s.row(maya); assert.equal(row!.size, want.length); assert.match(String(row!.key), /^photos\/[a-z0-9]+$/); assert.equal(row!.sha, (await photoFrom(want)).sha);
});
test('only what draws it stays: every note goes, wherever it is, and a small copy inside the first', () => {
  for (let m = 0xe1; m <= 0xef; m++) if (m !== 0xee) assert.deepEqual(bare(join(START, JFIF, part(m, text('secret')), frame(), scan(1), END))!.jpeg, join(START, JFIF, frame(), scan(1), END), m.toString(16));
  // (Adobe's says how the colours are kept: without it they come out wrong)
  assert.deepEqual(bare(join(START, ADOBE, frame(), scan(1), END))!.jpeg, join(START, ADOBE, frame(), scan(1), END)); assert.deepEqual(bare(join(START, part(0xee, [...ADOBE.slice(4), ...text('secret')]), frame(), scan(1), END))!.jpeg, join(START, ADOBE, frame(), scan(1), END)); assert.ok(!says(bare(join(START, part(0xee, text('secret, and long enough')), frame(), scan(1), END))!.jpeg, 'secret'));
  assert.deepEqual(bare(join(START, part(0xe0, [...text('JFIF\0'), 1, 2, 0, 0, 1, 0, 1, 1, 1, ...text('sec')]), frame(), scan(1), END))!.jpeg, join(START, JFIF, frame(), scan(1), END)); assert.ok(!says(bare(join(START, JFIF, part(0xe0, text('JFXX\0\x10secret')), frame(), scan(1), END))!.jpeg, 'JFXX'));
  // (padding before a marker, passes that build it up, and the same again gives the same)
  const slow = join(START, [0xff, 0xff], JFIF, frame(300, 200, 0xc2), tables, scan(1), tables, [0xff], scan(2), [0xff, 0xff], END), out = bare(slow)!; assert.deepEqual([out.wide, out.high], [300, 200]); assert.deepEqual(out.jpeg, join(START, JFIF, frame(300, 200, 0xc2), tables, scan(1), tables, scan(2), END)); assert.deepEqual(bare(out.jpeg)!.jpeg, out.jpeg);
});
test('a PNG, 99 bytes, one that stops short, and 400 KB and one more are refused, and nothing’s kept', async () => {
  const s = await stage(), MOST = 400 * 1024, big = (n: number) => jpeg(7, n - jpeg(7, 0).length); assert.equal(big(MOST).length, MOST);
  await refused(await s.put(maya, join([0x89], text('PNG\r\n\x1a\n'), new Uint8Array(200))), 'bad_request', /isn’t a JPEG/); const small = (n: number) => join(START, frame(), scan(1, n - join(START, frame(), scan(1, 0), END).length), END); assert.equal(small(99).length, 99); assert.ok(bare(small(99))); await refused(await s.put(maya, small(99)), 'bad_request', /didn’t arrive whole/); await refused(await s.core.raw(maya, 'photo.put'), 'bad_request', /isn’t a JPEG/);
  for (const b of [jpeg().slice(0, -2), jpeg().slice(0, -1), jpeg().slice(0, 110), join(START, JFIF, frame(), tables, END, new Uint8Array(99)), join(START, JFIF, tables, scan(1), END), join(START, frame(0), scan(1), END), join(START, frame(), frame(9, 9), scan(1), END), join(START, frame(), scan(1), jpeg()), join(START, [0xff, 0xe1, 0xff, 0xff], new Uint8Array(200)), join(START, JFIF, new Uint8Array(200))]) { assert.equal(bare(b), null, Buffer.from(b).toString('hex').slice(0, 60)); await refused(await s.put(maya, b), 'bad_request', /didn’t arrive whole/); }
  await refused(await s.put(maya, big(MOST + 1)), 'too_big', /400 KB/); await refused(await s.put(maya, jpeg(), { 'content-length': String(MOST + 1) }), 'too_big', /400 KB/);
  // (no length said: it's counted as it comes, and no more is asked for than it takes to know)
  let left = 8; const endless = new ReadableStream<Uint8Array>({ pull(x) { if (!left--) throw new Error('asked for more than it needed'); x.enqueue(new Uint8Array(100 * 1024).fill(255)); } }, { highWaterMark: 0 }), broken = new ReadableStream<Uint8Array>({ start(x) { x.enqueue(jpeg()); }, pull(x) { x.error(new Error('lost')); } });
  const loose = (raw: ReadableStream<Uint8Array>) => photoViews['photo.put']({ ...ctx(s.env, maya, 1), raw, headers: {} } as never); await assert.rejects(loose(endless), { code: 'too_big' }); assert.ok(left > 0); await assert.rejects(loose(broken), { code: 'bad_request' });
  // (small to send, and enormous to draw for everyone who sees it)
  await refused(await s.put(maya, join(START, frame(20000, 65535), scan(1), new Uint8Array(100), END)), 'too_big', /20,000 by 65,535 pixels.*2,048/);
  assert.equal(s.files.all.size, 0); assert.equal(await s.row(maya), null); await s.set(maya, big(MOST)); await s.set(maya, small(100)); await s.set(maya, join(START, frame(2048, 2048), tables, scan(1), END));
});

/* ---- changing it, and taking it away ---- */
test('a new one takes the place of the last, whose bytes go, and everyone who can see it hears', async () => {
  const s = await stage(), a = await s.set(maya), r = await s.put(maya, jpeg(9)), { touched } = JSON.parse(decodeURIComponent(r.headers.get('x-inflite-after')!)) as { touched: { space: string; kind: string }[] }; assert.deepEqual(touched.map((t) => [t.space, t.kind]), [['acc_maya', 'photos'], ['spc_home', 'photos']]);
  const { v } = await r.json() as { v: string }; assert.notEqual(v, a); assert.deepEqual([...s.files.all.keys()], [(await s.row(maya))!.key]); assert.deepEqual([...s.files.all.values()], [jpeg(9)]);
  // (two at once: the last is the one, and nothing's left of the other)
  await Promise.all([s.set(maya, jpeg(1)), s.set(maya, jpeg(2)), s.set(ada)]); assert.deepEqual([...s.files.all.keys()].sort(), [(await s.row(maya))!.key, (await s.row(ada))!.key].sort());
  const gone = await s.core.call(maya, 'photo.remove'); assert.ok(gone.ok); assert.deepEqual(gone.touched?.map((t) => [t.space, t.kind]), [['acc_maya', 'photos'], ['spc_home', 'photos']]); assert.deepEqual([...s.files.all.keys()], [(await s.row(ada))!.key]);
});
test('taken away, it’s gone for everyone; there’s nothing to do twice; and it can be put back', async () => {
  const s = await stage(), a = await s.set(maya); await s.core.ok(maya, 'photo.remove'); assert.deepEqual(await s.list(ada), {}); assert.equal((await s.get(maya, maya, a)).status, 404); const row = await s.row(maya); assert.deepEqual([row!.key, row!.size, row!.sha, row!.owed], [null, 0, null, 0]); assert.notEqual(row!.v, a);
  for (const who of [maya, ada]) { const again = await s.core.call(who, 'photo.remove'); assert.ok(again.ok); assert.deepEqual(again.touched, []); } assert.deepEqual(await s.row(maya), row); assert.equal(await s.row(ada), null); const b = await s.set(maya); assert.deepEqual(await s.list(ada), { acc_maya: b });
});
test('one that can’t be kept changes nothing', async () => {
  const s = await stage(), v = await s.set(maya); s.files.down(true); assert.equal((await s.put(maya, jpeg(9))).status, 500); s.files.down(false); assert.deepEqual(await s.list(maya), { acc_maya: v });
  // (kept, and then not written down: it isn't left behind)
  const batch = s.db.batch.bind(s.db); let once = true; s.db.batch = (async (all: D1PreparedStatement[]) => { if (once) { once = false; throw new Error('D1 is busy'); } return batch(all); }) as typeof s.db.batch; assert.equal((await s.put(maya, jpeg(9))).status, 500); assert.equal(s.files.all.size, 1); assert.deepEqual(new Uint8Array(await (await s.get(ada, maya, v)).arrayBuffer()), jpeg());
  // (written down, and the answer lost on its way back: it's theirs, so its bytes stay)
  once = true; s.db.batch = (async (all: D1PreparedStatement[]) => { const r = await batch(all); if (once) { once = false; throw new Error('D1 went quiet'); } return r; }) as typeof s.db.batch; assert.equal((await s.put(maya, jpeg(9))).status, 500); assert.deepEqual(new Uint8Array(await (await s.get(ada, maya)).arrayBuffer()), jpeg(9));
});

/* ---- the first generation ---- */
test('it’s owed to the first generation only once photos have moved, and stops being if they go back', async () => {
  const s = await stage(), owed = async () => (await s.row(maya))!.owed; await s.db.prepare("INSERT INTO crossings (account, area, state, started) VALUES ('acc_maya', 'files', 'on', 1), ('acc_ada', 'photo', 'on', 1)").run();
  for (const [state, want] of [[null, 0], ['copying', 0], ['checked', 0], ['on', 1], ['back', 0]] as const) { if (state) await s.on(state); await s.set(maya); assert.equal(await owed(), want, String(state)); } await s.on(); await s.core.ok(maya, 'photo.remove'); assert.equal(await owed(), 1, 'taken away is something to tell it too');
  await s.db.prepare("UPDATE photos SET gen1 = 5 WHERE account = 'acc_maya'").run(); await s.set(maya); assert.equal((await s.row(maya))!.gen1, 5, 'what it last said there is still so');
});
test('one brought from it is kept the same way, owes nothing, and gives way to one chosen here since', async () => {
  const s = await stage(), c = () => ctx(s.env, maya, 9000), b = (n: number) => join(START, JFIF, PLACE, frame(), scan(n), END), first = await keep(c(), b(1), { over: null, gen1: 500 }); assert.ok(first); assert.equal(first.owed, false);
  const row = await s.row(maya); assert.deepEqual([row!.v, row!.gen1, row!.at, row!.owed], [first.v, 500, 500, 0]); assert.equal(row!.sha, (await photoFrom(b(1))).sha, 'so both sides can be compared'); assert.ok(!says([...s.files.all.values()][0]!, 'GPS'));
  await s.on(); const mine = await s.set(maya, jpeg(9)); for (const [over, x] of [[first.v, b(2)], [first.v, null], [null, b(2)]] as const) assert.equal(await keep(c(), x, { over, gen1: 9999 }), null); const now = await s.row(maya); assert.deepEqual([now!.v, now!.gen1, now!.owed], [mine, 500, 1]); assert.equal(s.files.all.size, 1);
  const second = await keep(c(), b(2), { over: mine, gen1: 700 }); assert.ok(second); assert.equal((await s.row(maya))!.gen1, 700); const away = c(); assert.ok(await keep(away, null, { over: second.v, gen1: null })); const last = await s.row(maya); assert.deepEqual([last!.key, last!.gen1, last!.owed, last!.at], [null, null, 0, 9000]); assert.deepEqual(away.touched, ['acc_maya', 'spc_home']);
  assert.equal(await keep({ ...c(), actor: zed }, b(1), { over: 'v_gone', gen1: 1 }), null, 'someone who’s gone meanwhile stays gone'); assert.equal(await s.row(zed), null); await assert.rejects(keep(c(), new Uint8Array(300), { over: last!.v as string, gen1: 1 }), /isn’t a JPEG/);
});

test('it’s seen through even if whoever sent it has gone, and only then is the first generation told', async () => {
  const s = await stage(); let open = () => {}; for (const [state, told] of [['checked', 0], ['on', 1]] as const) for (const b of [jpeg(9), null]) {
    await s.on(state); await s.set(maya); const jobs: Promise<unknown>[] = [], c = { ...ctx(s.env, maya, 1), raw: b && new Blob([b]).stream(), headers: {}, later: (p: Promise<unknown>) => { jobs.push(p); } } as never, batch = s.db.batch.bind(s.db), gate = new Promise<void>((f) => { open = f; });
    // (nothing holds a Worker open for someone who's gone but what it was told to finish: here, until it's written down)
    let at = () => {}; const there = new Promise<void>((f) => { at = f; }); s.db.batch = (async (all: D1PreparedStatement[]) => { s.db.batch = batch; at(); await gate; return batch(all); }) as typeof s.db.batch;
    const asked = photoViews[b ? 'photo.put' : 'photo.remove'](c); await there; assert.equal(jobs.length, 1, `${state}: held while it’s being done`); open(); await jobs[0]; const row = (await s.row(maya))!; assert.equal(row.size, b ? b.length : 0); assert.equal(row.owed, told); await asked; assert.equal(jobs.length, 1 + told, `${state}: and told after`); await Promise.all(jobs);
  }
  // (one that fails is only the asker's to hear of)
  const jobs: Promise<unknown>[] = []; s.files.down(true); await assert.rejects(photoViews['photo.put']({ ...ctx(s.env, maya, 1), raw: new Blob([jpeg()]).stream(), headers: {}, later: (p: Promise<unknown>) => { jobs.push(p); } } as never), /R2 is down/); await Promise.all(jobs);
});

/* ---- real workerd ---- */
let mf: Miniflare | undefined; after(() => mf?.dispose());
test('it all holds on a real D1 and R2', async () => {
  const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)), out = await build({ stdin: { contents: "import { service } from '@inflite/server/service.ts'; import { photoViews } from './photos.ts'; export default class extends service('core', photoViews) {}", resolveDir: here('../src'), loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'] });
  const date = '2026-10-01', front = 'export default { fetch: (r, env) => env.CORE.fetch(r) }'; mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [{ name: 'front', modules: true, script: front, compatibilityDate: date, serviceBindings: { CORE: 'core' } }, { name: 'core', modules: true, script: out.outputFiles[0]!.text, compatibilityDate: date, d1Databases: { DB: 'core' }, r2Buckets: { FILES: 'files' } }] }));
  const url = await mf.ready, env = { DB: await mf.getD1Database('DB', 'core'), FILES: await mf.getR2Bucket('FILES', 'core') } as unknown as Env; for (const f of readdirSync(here('../migrations')).sort()) for (const q of readFileSync(here(`../migrations/${f}`), 'utf8').replace(/--.*$/gm, '').split(/;\s*(?:\n|$)/)) if (q.trim()) await env.DB.prepare(q).run(); await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [ada, 'edit']]);
  const ask = (actor: Actor, route: string, o: { params?: object; query?: object } = {}, init: RequestInit = {}) => fetch(url, { ...init, headers: { ...init.headers as Record<string, string>, 'x-inflite-call': rawCall({ route, actor, params: {}, query: {}, ...o, request: newId('req'), origin: 'https://2.inflite.ai' } as never) } }), set = async (b: Uint8Array) => { const r = await ask(maya, 'photo.put', {}, { method: 'POST', body: b as BodyInit }); assert.equal(r.status, 200, await r.clone().text()); return (await r.json() as { v: string }).v; }, one = (who: Actor, v: string, headers?: Record<string, string>) => ask(who, 'photo.get', { params: { account: maya.account }, query: { v } }, { headers });
  await env.DB.prepare("INSERT INTO crossings (account, area, state, started) VALUES ('acc_maya', 'photo', 'on', 1)").run(); const first = await set(jpeg()), v = await set(join(START, PLACE, frame(), scan(3, 300 * 1024), END)), r = await one(ada, v); assert.notEqual(first, v); assert.equal(r.status, 200); assert.equal(r.headers.get('etag'), `"${v}"`); assert.deepEqual(new Uint8Array(await r.arrayBuffer()), join(START, frame(), scan(3, 300 * 1024), END));
  assert.equal((await one(ada, v, { 'if-none-match': `"${v}"` })).status, 304); assert.equal((await one(zed, v)).status, 404); assert.deepEqual(await (await ask(ada, 'photo.list')).json(), { photos: [{ account: 'acc_maya', v }] }); assert.equal(await env.DB.prepare('SELECT owed FROM photos').first('owed'), 1);
  assert.equal((await ask(maya, 'photo.put', {}, { method: 'POST', body: new Uint8Array(400 * 1024 + 1) })).status, 413); assert.equal((await ask(maya, 'photo.remove', {}, { method: 'DELETE' })).status, 200); assert.equal((await one(maya, v)).status, 404); assert.deepEqual((await env.FILES.list()).objects, []);
});
