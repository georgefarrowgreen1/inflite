// The queue every ride goes by, in a real browser: its own store, its own locks, and more than one tab. InFlite is played here.
// app/test/rides.test.ts has every way it can go wrong; this is that the page does the same.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { resolve } from 'node:path'; import { build } from 'esbuild';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs';
import type { person } from '../../packages/client/test/core.ts'; import type { ride } from '../../app/test/ride-kept.ts';

type Q = { data: typeof import('../../app/src/data.ts'); rides: typeof import('../../app/src/parts/rides.ts'); db: typeof import('../../app/src/parts/ride/db.ts'); session: typeof import('../../app/src/session.ts'); person: typeof person; ride: typeof ride }; declare global { var q: Q }
const AT = 'http://localhost:9/', SOURCE = `import * as data from './app/src/data.ts'; import * as rides from './app/src/parts/rides.ts'; import * as db from './app/src/parts/ride/db.ts'; import * as session from './app/src/session.ts'; import { person } from './packages/client/test/core.ts'; import { ride } from './app/test/ride-kept.ts'; globalThis.q = { data, rides, db, session, person, ride };`;
let b: Browser, js = '';
before(async () => { [b, js] = await Promise.all([launch(), build({ stdin: { contents: SOURCE, resolveDir: resolve(import.meta.dirname, '../..'), loader: 'ts' }, bundle: true, format: 'esm', write: false, target: 'es2024', jsx: 'automatic', jsxImportSource: 'preact', external: ['/hive/*', '/chats/*', '/gen1/*'], logLevel: 'error' }).then((r) => r.outputFiles[0]!.text)]); }, { timeout: 60_000 });
after(async () => { await b?.close(); });
/** A browser, and what its InFlite was sent. `net`: down, nothing gets there; lost, it's done and the answer isn't heard; held, nothing's answered. */
async function open() {
  const c = await b.newContext(), w = { net: 'up' as 'up' | 'down' | 'lost' | 'held', who: 'acc_ada' as string | null, asked: 0, sent: [] as { id: string | null; size: number }[], had: new Map<string, string>() };
  await c.route(`${AT}**`, async (r) => {
    const q = r.request(), u = new URL(q.url()); if (!u.pathname.startsWith('/v2/')) return r.fulfill({ contentType: 'text/html', body: `<!doctype html><script type="module">${js.replaceAll('</script', '<\\/script')}</script>` });
    const no = (status: number, code: string) => r.fulfill({ status, json: { error: { code, message: 'Not just now.', request: 'r' } } }); if (u.pathname !== '/v2/fitness/files') return u.pathname === '/v2/me' && !w.who ? no(401, 'signed_out') : u.pathname === '/v2/signout' ? r.fulfill({ json: { ok: true } }) : no(503, 'busy');
    w.asked++; if (w.net === 'down') return r.abort('connectionrefused'); if (w.net === 'held') return; const body = q.postDataBuffer()!, id = u.searchParams.get('id'), sha256 = createHash('sha256').update(body).digest('hex'); w.sent.push({ id, size: body.length }); w.had.set(id ?? sha256, sha256);
    return w.net === 'lost' ? r.abort('connectionreset') : r.fulfill({ json: { added: [id ?? 'itm_file'], already: [], unread: [], kept: id ? { id, size: body.length, sha256 } : null } });
  });
  const tab = async (signIn = false) => { const p = await c.newPage(); await p.goto(AT); await p.waitForFunction(() => !!globalThis.q); await p.evaluate((n) => n ? q.data.signedIn(q.person()) : q.data.open(), signIn); return p; }; return { c, w, tab };
}
const save = (p: Page, start = 1766300000000) => p.evaluate((start) => q.rides.saveRide({ by: 'recorder', start, name: 'Morning ride', sport: 'ride', indoor: false, minutes: 60, file: new Uint8Array(300_000).fill(start % 250).buffer }), start), left = (p: Page) => p.evaluate(async () => { const db = await q.db.openRides(), [ride] = await db.rides('acc_ada'); return { sending: (await db.waiting('acc_ada')).length, rides: ride ? 1 : 0, rows: ride ? (await db.rows(ride.id)).length : 0, shown: q.rides.saving.value.length }; });
const none = { sending: 0, rides: 0, rows: 0, shown: 0 }, empty = (p: Page) => p.waitForFunction(() => !q.rides.saving.value.length);

test('a ride with no connection is kept in place of its readings, outlives the page, and goes up once when there’s one', { timeout: 60_000 }, async () => {
  const { c, w, tab } = await open(), p = await tab(true); w.net = 'down'; const id = await p.evaluate(async () => { const id = await q.rides.rideId('acc_ada', 1766300000000); await (await q.db.openRides()).write([{ in: 'rides', start: q.ride(id, 'acc_ada', 1766300000000) }, { in: 'rows', ride: id, n: 0, put: new ArrayBuffer(88) }]); return id; });
  assert.deepEqual(await save(p), { item: id }); assert.deepEqual(await left(p), { sending: 1, rides: 0, rows: 0, shown: 1 }); await p.close(); w.net = 'up'; const next = await tab(); await next.waitForFunction(() => q.data.me.value); await empty(next); assert.deepEqual(w.sent, [{ id, size: 300_000 }]); assert.deepEqual(await left(next), none); await c.close();
});
test('gone in the middle of sending, or with the answer lost, it’s sent again as the same ride', { timeout: 60_000 }, async () => {
  const { c, w, tab } = await open(), p = await tab(true); w.net = 'held'; const asked = p.waitForRequest('**/v2/fitness/files**'); await save(p); await asked; await p.close(); w.net = 'lost'; const q2 = await tab(), lost = q2.waitForEvent('requestfailed'); await lost; assert.equal((await left(q2)).sending, 1); w.net = 'up'; await q2.evaluate(() => q.rides.flush()); await empty(q2); assert.deepEqual([w.sent.length, w.had.size, await left(q2)], [2, 1, none]); await c.close();
});
test('two tabs show the same, one of them sends, and when it’s shut the other goes on', { timeout: 60_000 }, async () => {
  const { c, w, tab } = await open(), a = await tab(true), other = await tab(); w.net = 'held'; const asked = a.waitForRequest('**/v2/fitness/files**'); await save(a); await asked; await other.waitForFunction(() => q.rides.saving.value.length === 1); assert.deepEqual(await other.evaluate(() => q.rides.saving.value), await a.evaluate(() => q.rides.saving.value)); await other.waitForTimeout(1300); assert.equal(w.asked, 1);
  w.net = 'up'; await a.close(); await empty(other); assert.deepEqual([w.sent.length, await left(other)], [1, none]);
  const more = await tab(); await Promise.all([save(other, 1766300000001), save(more, 1766300000002), ...['x', 'y'].map((n) => more.evaluate((n) => q.rides.sendFile({ name: `${n}.gpx`, file: new TextEncoder().encode(n).buffer }), n))]); await empty(other); await empty(more); assert.deepEqual([w.sent.length, w.had.size, await left(more)], [5, 5, none]); await c.close();
});
test('signing out counts what isn’t up, and a sign-in that ran out leaves it for whose it is', { timeout: 60_000 }, async () => {
  const { c, w, tab } = await open(), p = await tab(true); w.net = 'down'; await save(p); assert.equal(await p.evaluate(() => q.session.signOut()), 1); assert.equal((await left(p)).sending, 1); w.who = null; await p.reload(); await p.waitForFunction(() => !!globalThis.q); await p.evaluate(() => q.data.open()); await p.waitForFunction(() => q.data.state.value === 'out'); assert.deepEqual(await left(p), { ...none, sending: 1 });
  w.net = 'up'; await p.evaluate(() => q.data.signedIn(q.person('acc_tom', 'Tom'))); await p.waitForTimeout(300); assert.deepEqual([w.sent.length, await left(p)], [0, { ...none, sending: 1 }]);
  await p.evaluate(() => q.data.signedIn(q.person())); await p.evaluate(async () => { while ((await (await q.db.openRides()).waiting('acc_ada')).length) await new Promise((ok) => setTimeout(ok, 50)); }); assert.equal(w.sent.length, 1);
  w.net = 'down'; await save(p, 1766300000003); assert.equal(await p.evaluate(() => q.session.signOut(true)), 0); assert.deepEqual(await left(p), none); await c.close();
});
test('in a window that keeps nothing it goes up all the same, and closing is only asked about while something’s waiting', { timeout: 60_000 }, async () => {
  const { c, w, tab } = await open(); await c.addInitScript(() => { const real = indexedDB.open.bind(indexedDB); indexedDB.open = (name: string, v?: number) => { if (name === 'inflite2-ride') throw new DOMException('no', 'SecurityError'); return real(name, v); }; });
  const p = await tab(true); let asked = 0; p.on('dialog', (d) => { asked++; void d.dismiss(); }); w.net = 'down'; await save(p); await p.waitForTimeout(200); await p.mouse.click(5, 5); await p.goto(`${AT}away`).catch(() => {}); assert.equal(asked, 1); assert.equal((await left(p)).shown, 1); w.net = 'up'; await p.evaluate(() => q.rides.flush()); await empty(p); assert.equal(w.sent.length, 1); await p.goto(`${AT}away`); assert.equal(asked, 1); await c.close();
});
