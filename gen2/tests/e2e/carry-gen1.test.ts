// Files and the photo brought here from the first generation, against its own code: its lists, its bytes, and what it does with
// a photo are what tools/older/files.mjs pretends. It needs a running first generation (see gen1.test.ts).
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { randomBytes } from 'node:crypto'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { photoOf, seedFiles } from '../../tools/older/files.mjs'; import { device, type Device } from './people.ts'; import { gen1Of, signInThere, stack, type Stack } from './stack.ts'; import type {} from './hands.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null;
let s: Stack, b: Browser, d: Device;
before(async () => { if (g) [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: folder, vars: { live: { MOVES: 'files:ask,photo:ask' } } }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

const wait = (ms: number) => new Promise((f) => setTimeout(f, ms)), op = () => randomBytes(18).toString('base64url');
/** Its account page: all that may change a photo there. */
const ACCOUNT = g?.hub.replace('://', '://account.');
async function until<T>(what: string, f: () => Promise<T | null | undefined | false>, secs = 90): Promise<T> { for (const end = Date.now() + secs * 1000; Date.now() < end;) { const x = await f(); if (x) return x; await wait(1000); } throw new Error(`never happened: ${what}`); }
/** Asked there as its own page asks. It answers one person only so many times in a minute: then it's asked again. */
async function ask(path: string, { method = 'GET', body, raw, headers }: { method?: string; body?: object; raw?: Uint8Array; headers?: Record<string, string> } = {}): Promise<Response> {
  const p = g!.member; for (;;) { const r = await fetch(`http://127.0.0.1:${g!.ports.account}${path}`, { method, headers: { cookie: p.cookie, origin: g!.hub, ...body ? { 'content-type': 'application/json' } : {}, 'x-inflite': '1', 'x-inflite-owner': p.id, 'x-inflite-files-owner': p.id, 'x-forwarded-for': p.ip, ...Object.fromEntries(Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])) }, body: raw as BodyInit ?? (body && JSON.stringify(body)) }); if (r.status !== 429) return r; await r.text(); await wait(10e3); }
}
const seeding = async (path: string, o: object = {}) => { const r = await ask(path, o), t = await r.text(); let j: unknown = null; try { j = JSON.parse(t); } catch { /* an outage page */ } return { s: r.status, j, t }; }, good = (what: string, r: { s: number; j: unknown; t?: string }) => { assert.ok(r.s < 300, `${what}: ${r.s} ${r.t}`); return r.j; };
interface Node { id: string; parentId: string | null; kind: string; name: string; size: number; version: number; createdAt: number; modifiedAt: number; favourite?: boolean }
const all = async () => { const out: Node[] = []; for (let cursor: string | null = null; ;) { const r = await (await ask(`/api/account/today/files/list?view=search&sort=name${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).json() as { items: Node[]; cursor: string | null }; out.push(...r.items); if (!(cursor = r.cursor)) return out; } };
const shaOf = async (r: Response) => { assert.equal(r.status, 200, r.url); return Buffer.from(await crypto.subtle.digest('SHA-256', await r.arrayBuffer())).toString('hex'); };
const there = async (q: string) => shaOf(await ask(`/api/account/today/files/content?${q}`)), here = (path: string) => d.page.evaluate(async (p) => { const r = await fetch(p); return r.ok ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map((x) => x.toString(16).padStart(2, '0')).join('') : `${r.status}`; }, path);
const move = (id: string) => d.page.evaluate(async (x) => (await hands.data.call('moves.list')).moves.find((m) => m.id === x), id), start = (id: 'files' | 'photo') => d.page.evaluate((x) => hands.data.call('moves.start', { params: { id: x }, body: {} } as never), id);
const item = (id: string) => d.page.evaluate(async (x) => (await hands.data.call('items.get', { params: { id: x } } as never) as { item: { title: string; data: { folder?: string }; created: string } }).item, `itm_${id}`);
const moved = (id: 'files' | 'photo') => until(`${id} moved`, async () => { const m = await move(id); assert.notEqual(m!.state, 'stuck', JSON.stringify(m)); return m!.state === 'moved' && m; }, 200);
/** Every file and folder there is here, and holds the same. */
async function same() {
  const nodes = await all(); for (const n of nodes) {
    const i = await item(n.id); assert.deepEqual([i.title, i.data.folder, Date.parse(i.created)], [n.name, n.parentId ? `itm_${n.parentId}` : undefined, n.createdAt]); if (n.kind !== 'file') continue; assert.equal(await here(`/v2/files/itm_${n.id}`), await there(`id=${n.id}`), n.name); if (n.version < 2) continue;
    const { versions: old } = await (await ask(`/api/account/today/files/history?id=${n.id}`)).json() as { versions: { id: string }[] }, now = await d.page.evaluate(async (id) => (await hands.data.call('file.versions', { params: { id } } as never) as { versions: { id: string }[] }).versions, `itm_${n.id}`); assert.equal(now.length, old.length, n.name); for (const [k, v] of old.entries()) assert.equal(await here(`/v2/files/itm_${n.id}/versions/${now[k]!.id}`), await there(`id=${n.id}&versionId=${v.id}`), `${n.name}, earlier`);
  } return nodes;
}

test('every file comes, with its folder and its earlier versions, and opens here as it does there', { skip, timeout: 420_000 }, async () => {
  await seedFiles({ ask: seeding, good, op, account: ACCOUNT }); d = await device(b, s); await d.context.addCookies([{ name: 'account', value: await signInThere(g!, g!.member), url: s.url }]); await d.page.evaluate(async () => { await hands.session.carryOn(); });
  assert.equal((await move('files'))!.state, 'offered'); await start('files'); const m = await moved('files'); assert.deepEqual(m.left, []); const nodes = await same(), n = (kind: string) => nodes.filter((x) => x.kind === kind).length; assert.ok(n('file') >= 6 && n('folder') >= 3); assert.deepEqual(m.parts.slice(0, 2).map((p) => [p.there, p.here]), [[n('file'), n('file')], [n('folder'), n('folder')]]); assert.ok(m.parts[2]!.here! >= 1); assert.ok(nodes.some((x) => x.size === 25 * 1024 ** 2)); assert.ok(!nodes.some((x) => /Old quote|Never finished/.test(x.name)));
});
test('what changes there afterwards comes when InFlite’s next opened', { skip, timeout: 240_000 }, async () => {
  const list = (await all()).find((n) => n.name === 'Guest list.csv')!, papers = (await all()).find((n) => n.name === 'Papers')!, post = async (path: string, body: object, method = 'POST') => good(path, await seeding(`/api/account/today/files/${path}`, { method, body: { ...body, operationId: op() } }));
  await post('item', { id: list.id, version: list.version, name: 'Guests.csv' }, 'PATCH'); await post('folders', { parentId: papers.id, name: 'Letters' }); await wait(61e3); await d.page.reload(); await d.page.waitForFunction(() => typeof hands !== 'undefined'); await until('the new name', async () => (await item(list.id)).title === 'Guests.csv'); await until('the new folder', async () => (await all()).find((n) => n.name === 'Letters') && await item((await all()).find((n) => n.name === 'Letters')!.id).catch(() => null)); await same();
});
test('the photo goes both ways', { skip, timeout: 240_000 }, async () => {
  const mine = await d.page.evaluate(async () => (await hands.data.call('me.get')).account), kept = async () => shaOf(await ask('/api/account/me/photo')), shown = () => here(`/v2/photos/${mine}`); await start('photo'); await moved('photo'); assert.equal(await shown(), await kept());
  await d.page.evaluate(async (a) => { const r = await fetch('/v2/photos/me', { method: 'PUT', headers: { 'x-inflite': '1' }, body: new Uint8Array(a) }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); }, [...photoOf('dusk')]); const now = await shown(); await until('it’s there', async () => await kept() === now, 30);
  assert.equal((await ask('/api/account/me/photo', { method: 'DELETE', headers: { origin: ACCOUNT! } })).status, 200); await wait(61e3); await d.page.reload(); await d.page.waitForFunction(() => typeof hands !== 'undefined'); await until('it has gone here too', async () => await shown() === '404', 60);
});
test('and back: it’s in the Bin here, as it was there, and comes again', { skip, timeout: 240_000 }, async () => {
  await d.page.evaluate(() => hands.data.call('moves.back', { params: { id: 'files' } } as never)); await until('gone back', async () => (await move('files'))!.state === 'offered'); const nodes = await all(); for (const n of nodes.slice(0, 3)) assert.equal(await here(`/v2/files/itm_${n.id}`), '404'); await start('files'); await moved('files'); await same(); assert.deepEqual(d.errors, []);
});
