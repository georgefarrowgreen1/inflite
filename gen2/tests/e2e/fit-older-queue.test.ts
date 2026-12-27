// A ride that was paused in the older Fitness, all the way: out of its database, into the queue every ride goes by, and up to InFlite as one
// ride, in a real browser. InFlite is played here. (tests/e2e/fit-older.test.ts and rides-queue.test.ts each have one side of it.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { resolve } from 'node:path'; import { build } from 'esbuild'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { MAYA, paused } from '../../app/test/fit-older.ts'; import type { person } from '../../packages/client/test/core.ts';

type Way = { data: typeof import('../../app/src/data.ts'); rides: typeof import('../../app/src/parts/rides.ts'); db: typeof import('../../app/src/parts/ride/db.ts'); older: typeof import('../../app/src/parts/fit/older.ts'); person: typeof person }; declare global { var way: Way }
const AT = 'http://localhost:9/', START = Date.parse('2026-03-03T09:12:30.250Z'), SOURCE = `import * as data from './app/src/data.ts'; import * as rides from './app/src/parts/rides.ts'; import * as db from './app/src/parts/ride/db.ts'; import * as older from './app/src/parts/fit/older.ts'; import { person } from './packages/client/test/core.ts'; globalThis.way = { data, rides, db, older, person };`;
let b: Browser, js = '';
before(async () => { [b, js] = await Promise.all([launch(), build({ stdin: { contents: SOURCE, resolveDir: resolve(import.meta.dirname, '../..'), loader: 'ts' }, bundle: true, format: 'esm', write: false, target: 'es2024', jsx: 'automatic', jsxImportSource: 'preact', external: ['/hive/*', '/chats/*', '/gen1/*'], logLevel: 'error' }).then((r) => r.outputFiles[0]!.text)]); }, { timeout: 60_000 });
after(async () => { await b?.close(); });

test('a paused ride goes from the older database to the queue, and up once, and the longer one goes as the same ride', { timeout: 60_000 }, async () => {
  const c = await b.newContext(), w = { up: false, sent: [] as { id: string | null; size: number }[] };
  await c.route(`${AT}**`, (r) => {
    const q = r.request(), u = new URL(q.url()); if (!u.pathname.startsWith('/v2/')) return r.fulfill({ contentType: 'text/html', body: `<!doctype html><script type="module">${js.replaceAll('</script', '<\\/script')}</script>` });
    if (u.pathname === '/v2/left') return r.fulfill({ json: { account: MAYA, on: true } }); if (u.pathname !== '/v2/fitness/files') return r.fulfill({ status: 503, json: { error: { code: 'busy', message: 'Not just now.', request: 'r' } } }); if (!w.up) return r.abort('connectionrefused');
    const body = q.postDataBuffer()!, id = u.searchParams.get('id'); w.sent.push({ id, size: body.length }); return r.fulfill({ json: { added: [id], already: [], unread: [], kept: { id, size: body.length, sha256: createHash('sha256').update(body).digest('hex') } } });
  });
  const p = await c.newPage(); await p.goto(AT); await p.waitForFunction(() => !!globalThis.way); await p.evaluate(() => way.data.signedIn(way.person()));
  const put = (ride: unknown) => p.evaluate(([key, ride]) => new Promise<void>((ok, no) => { const r = indexedDB.open('fitness', 1); r.onupgradeneeded = () => { r.result.createObjectStore('files'); }; r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); t.objectStore('files').put(ride, key as string[]); t.oncomplete = () => { r.result.close(); ok(); }; }; }), [['ride-in-progress', MAYA] as string[], ride] as const);
  const waiting = () => p.evaluate(async () => (await (await way.db.openRides()).sending(way.data.me.value!.account)).map((x) => ({ id: x.id, name: x.name, size: x.file.byteLength }))), up = () => p.waitForFunction(() => !way.rides.saving.value.length);
  await put(paused(600)); const id = await p.evaluate((start) => way.rides.rideId(way.data.me.value!.account, start), START); assert.equal(await p.evaluate(() => way.older.pausedRide()), 'taken'); const [kept, ...more] = await waiting(); assert.deepEqual([kept!.id, kept!.name, more], [id, 'Outdoor ride', []]); assert.equal(await p.evaluate(() => way.older.pausedRide()), 'none');
  w.up = true; await p.evaluate(() => way.rides.flush()); await up(); assert.deepEqual(w.sent, [{ id, size: kept!.size }]); assert.deepEqual(await waiting(), []);
  await put(paused(900)); assert.equal(await p.evaluate(() => way.older.pausedRide()), 'taken'); await p.evaluate(() => way.rides.flush()); await up(); assert.deepEqual(w.sent.map((x) => x.id), [id, id]); assert.ok(w.sent[1]!.size > w.sent[0]!.size); await c.close();
});
