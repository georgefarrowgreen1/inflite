// Astra's rooms as they're sent: the classes src/index.ts makes and what wrangler.jsonc says of them, on real workerd. (What a room does is world.test.ts's and pair.test.ts's.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import type { Actor, Call, Reply } from '@inflite/contract'; import { newId, rawCall } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts'; import { siteOf } from '../../../tools/cloud.mjs';
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url)), actor = (name: string, access = `ses_${name}`): Actor => testActor({ account: `acc_${name}`, name: name[0]!.toUpperCase() + name.slice(1), access }), sys = (a: Actor): Actor => ({ ...a, via: 'system' });
const maya = actor('maya'), phone = actor('maya', 'ses_phone'), tom = actor('tom'), ada = actor('ada');
interface Kinds { compatibility_date: string; durable_objects: { bindings: { name: string; class_name: string }[] }; migrations: { tag: string; new_sqlite_classes: string[] }[] } const sent = siteOf('live').services.live as unknown as Kinds;
// (all of src/index.ts, with a clock that can be put forward, a count of how often a world has woken, and a way to see what the pair keeps)
const ENTRY = `export { default, Account } from './index.ts'; import { Pair as Sent, World as Road } from './index.ts'; let ahead = 0, woken = 0; const now = Date.now; Date.now = () => now() + ahead;
export class World extends Road { constructor(ctx, env) { super(ctx, env); woken++; } }
export class Pair extends Sent { woken() { return woken; } async test(later) { if (later) { ahead += 11 * 60e3; await this.alarm(); } return [...this.ctx.storage.kv.list()].map(([k]) => k); } }`;
// (core and identity in one: Maya and Tom have Astra here and ride together, and Ada hasn't)
const AROUND = `import { WorkerEntrypoint } from 'cloudflare:workers'; const here = ['acc_maya', 'acc_tom'];
export default class extends WorkerEntrypoint { async call(c) { const me = c.actor?.account; if (c.route === 'actor.of') return { ok: true, body: { actor: null } };
  return c.route !== 'astra.company' ? { ok: false, error: { code: 'not_found', message: c.route } } : here.includes(me) ? { ok: true, body: { name: c.actor.name, with: here.filter((a) => a !== me) } } : { ok: false, error: { code: 'cannot', message: 'Astra hasn’t moved here yet.' } }; } }`;
const FRONT = `export default { async fetch(r, env) { const h = new URL(r.url).searchParams.get('call'); if (h) return env.LIVE.fetch(new Request('https://live/', { headers: { upgrade: r.headers.get('upgrade') ?? '', 'x-inflite-call': h } })); return Response.json(await env.LIVE.call(await r.json())); } }`;
const kept = mkdtempSync(join(tmpdir(), 'inflite2-rooms-')); let mf: Miniflare, url: URL, script: string;
/** The Worker as it was before (its tag `v1` and no more), or as it's sent now. */
const having = (tags: string[]) => {
  const made = sent.migrations.filter((m) => tags.includes(m.tag)).flatMap((m) => m.new_sqlite_classes), rooms = Object.fromEntries(sent.durable_objects.bindings.filter((b) => made.includes(b.class_name)).map((b) => [b.name, { className: b.class_name, useSQLite: true }])), compatibilityDate = sent.compatibility_date;
  return convertV4MiniflareOptions({ port: 0, cf: false, resourcePersistencePath: kept, workers: [
    { name: 'front', modules: true, script: FRONT, compatibilityDate, serviceBindings: { LIVE: 'live' } }, { name: 'around', modules: true, script: AROUND, compatibilityDate },
    { name: 'live', modules: true, script, compatibilityDate, bindings: { KEEP_KEY: 'k'.repeat(40) }, d1Databases: { DB: 'live' }, serviceBindings: { CORE: 'around', IDENTITY: 'around' }, durableObjects: rooms, queueProducers: { JOBS: 'jobs' } },
  ] });
};
before(async () => {
  const out = await build({ stdin: { contents: ENTRY, resolveDir: at('../src'), loader: 'js' }, bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'], plugins: [{ name: 'connectors', setup(b) { b.onResolve({ filter: /^@inflite\/connectors$/ }, () => ({ path: 'c', namespace: 'c' })); b.onLoad({ filter: /.*/, namespace: 'c' }, () => ({ contents: 'export const older = undefined, readFile = undefined, connectors = [];' })); } }] }); script = out.outputFiles[0]!.text;
  mf = new Miniflare(having(['v1'])); url = await mf.ready; const db = await mf.getD1Database('DB', 'live'); for (const f of readdirSync(at('../migrations')).sort()) for (const s of readFileSync(at(`../migrations/${f}`), 'utf8').replace(/--.*$/gm, '').split(';')) if (s.trim()) await db.prepare(s).run();
}, { timeout: 60_000 });
after(async () => { await mf?.dispose(); rmSync(kept, { recursive: true, force: true }); });

const callOf = (a: Actor, route: string, o: object = {}) => ({ route, actor: a, params: {}, query: {}, request: newId('req'), origin: 'https://2.inflite.ai', ...o }) as unknown as Call;
const call = async (a: Actor, route: string, o: object = {}) => await (await fetch(url, { method: 'POST', body: JSON.stringify(callOf(a, route, o)) })).json() as Reply;
type Said = Record<string, unknown> & { t: string };
/** A socket, once it's been let in or turned away. */
async function open(a: Actor, route: 'live' | 'astra.world' | 'astra.pair', query: object = {}) {
  const ws = new WebSocket(`${url.href.replace('http', 'ws')}?call=${encodeURIComponent(rawCall(callOf(a, route, { query })))}`), said: Said[] = []; let closed: number | null = null, inside = false, pongs = 0, n = 0; ws.onopen = () => { inside = true; }; ws.onmessage = (m) => { if (m.data === 'pong') pongs++; else said.push(JSON.parse(m.data as string) as Said); }; ws.onclose = (e) => { closed = e.code; }; ws.onerror = () => { closed ??= 0; };
  const until = async <T>(f: () => T | undefined | false | null, what = ''): Promise<T> => { const end = Date.now() + 8000; for (;;) { const v = f(); if (v) return v; if (Date.now() > end) throw new Error(`never came: ${what} ${JSON.stringify(said).slice(0, 400)}`); await new Promise((x) => setTimeout(x, 10)); } }, say = (m: object | string) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  await until(() => inside || closed !== null, 'the way in'); return { ws, said, until, say, inside, closed: () => closed, pongs: () => pongs, at(op: string, o: object = {}) { const k = ++n; say({ paths: 4, volcano: true, edge: 0, s: 5, dir: 1, speed: 9, pick: 0, ...o, t: 'at', n: k, op }); return until(() => said.find((m) => m.n === k), op); } };
}
const DOORS = [['astra.riding'], ['astra.next'], ['astra.next.send', { body: { route: 'lake', dir: 1 } }], ['astra.next.take', { params: { id: 'nxt_1' } }]] as const, SOCKETS = [['astra.world', {}], ['astra.pair', { as: 'ride' }], ['astra.pair', { as: 'phone' }]] as const;
const shut = async (a: Actor) => { for (const [route, o] of DOORS) { const r = await call(a, route, o); assert.ok(!r.ok && r.error.code === 'cannot', `${route}: ${JSON.stringify(r)}`); } for (const [route, query] of SOCKETS) assert.equal((await open(a, route, query)).inside, false, route); };
const pose = (seq: number) => ({ t: 'p', seq, edge: 0, s: 20, dir: 1, speed: 9, pick: 0, lane: 0, standing: false, sampleMs: 0 }), data = { paths: 4, volcano: true, edge: 3, s: 100, dir: 1, pick: 0, turns: true, seconds: 60, metres: 500, speed: 8, climb: 4, remaining: 200, grade: 2, ahead: Array.from({ length: 41 }, (_, i) => [0, i * 25, i]) };
const sleep = (what: 'World' | 'Pair', name: string) => mf.unsafeEvictDurableObject('live', what, { name, webSockets: 'hibernate' } as never), pairOf = async (name: string) => { const ns = await mf.getDurableObjectNamespace('PAIR', 'live') as unknown as { idFromName(n: string): unknown; get(id: unknown): { woken(): Promise<number>; test(later: boolean): Promise<string[]> } }; return ns.get(ns.idFromName(name)); };
const keeps = async (later = false) => (await pairOf('acc_maya')).test(later), woken = async () => (await pairOf('acc_nobody')).woken();

test('made beside what’s there: people’s own objects go on as they were, and nobody’s way in opens before Astra’s theirs', async () => {
  await shut(maya); const a = await open(ada, 'live'), t = await open(tom, 'live'); a.say('ping'); await a.until(() => a.said[0]?.t === 'hello' && a.pongs() === 1); assert.ok((await call(sys(ada), 'live.end', { body: { access: [ada.access] } })).ok, 'a sign-in ends with no rooms to tell'); await a.until(() => a.closed() === 4001); assert.ok(t.inside);
  // (…and it's released)
  await mf.setOptions(having(sent.migrations.map((m) => m.tag))); url = await mf.ready; const still = await open(ada, 'live'); await still.until(() => still.closed() !== null, 'to be turned away'); assert.deepEqual(still.said, [], 'the sign-in that ended before is still known to have'); const again = await open(tom, 'live'); await again.until(() => again.said[0]?.t === 'hello'); again.ws.close();
  await shut(actor('ada', 'ses_ada2')); const r = await call(actor('ada', 'ses_ada2'), 'astra.riding'); assert.equal(!r.ok && r.error.message, 'Astra hasn’t moved here yet.', 'it’s core that says so now'); assert.ok((await call(sys(ada), 'live.end', { body: { access: ['ses_ada2'] } })).ok);
});
test('two people ride together, one with a phone beside her, and it all goes on after both rooms have slept', async () => {
  const m = await open(maya, 'astra.world'), t = await open(tom, 'astra.world'), ride = await open(maya, 'astra.pair', { as: 'ride' }), by = await open(phone, 'astra.pair', { as: 'phone' }), M = { session: (await m.at('join')).session }, T = { session: (await t.at('join')).session }; let turns = 0;
  const all = async (seq: number) => {
    // (a room that's slept knows nobody until they've each said where they are)
    await m.at('move', M); const ids = [(await t.at('move', T)).riders, (await m.at('move', M)).riders].map((x) => (x as { id: string }[]).map((r) => r.id)); assert.deepEqual(ids, [['acc_maya'], ['acc_tom']]); const had = t.said.length; m.say(pose(seq)); assert.equal((await t.until(() => t.said.slice(had).find((x) => x.t === 'p'), 'her pose')).id, 'acc_maya');
    const seen = by.said.length, asks = ride.said.length; ride.say({ t: 'f', data }); await by.until(() => by.said.slice(seen).some((x) => x.t === 'f'), 'a frame'); by.say({ t: 'do', n: ++turns, kind: 'turn', edge: 3, dir: 1, pick: 1 }); const d = await ride.until(() => ride.said.slice(asks).find((x) => x.t === 'do'), 'the turn'); ride.say({ t: 'did', n: d.n }); await by.until(() => by.said.some((x) => x.t === 'did' && x.n === turns), 'that it’s done');
  };
  await all(1); const woke = await woken(); await sleep('World', 'free'); await sleep('Pair', 'acc_maya'); assert.deepEqual([m, t, ride, by].map((x) => x.closed()), [null, null, null, null]);
  for (const x of [m, ride]) { x.say('ping'); await x.until(() => x.pongs() === 1, 'a pong'); } assert.equal(await woken(), woke, 'asked if it’s there, it answers in its sleep'); await all(2); assert.equal(await woken(), woke + 1);
  // (her sign-in on the bike ends, and so does all it had open. The phone's is another, and Tom rides on)
  assert.ok((await call(sys(maya), 'live.end', { body: { access: [maya.access] } })).ok); await m.until(() => m.closed() === 4001); await ride.until(() => ride.closed() === 4001); await by.until(() => by.said.at(-1)?.t === 'ride' && by.said.at(-1)!.on === false, 'that the ride’s over'); assert.equal(by.closed(), null); assert.deepEqual((await t.at('move', T)).riders, []);
  for (const [route, query] of [SOCKETS[0], SOCKETS[1]]) assert.equal((await open(maya, route, query)).inside, false, 'and it’s let into neither again');
  // (a ride that’s closed, and not only lost, is over for the phone at once)
  const bike = await open(actor('maya', 'ses_bike'), 'astra.pair', { as: 'ride' }); await by.until(() => by.said.at(-1)?.on === true, 'that there’s another'); bike.ws.close(1000); await by.until(() => by.said.at(-1)?.on === false, 'that it’s over too'); t.ws.close(1000); by.ws.close(1000);
});
test('the pair’s clock empties it, and someone who’s deleted leaves no route behind', async () => {
  assert.ok((await keeps()).includes('ended:ses_maya')); assert.deepEqual(await keeps(true), []); const next = { body: { route: 'lake', dir: 1 } }; assert.ok((await call(phone, 'astra.next.send', next)).ok); assert.deepEqual(await keeps(), ['next']);
  assert.ok((await call(sys(maya), 'live.remove')).ok); assert.ok(!(await keeps()).includes('next')); assert.deepEqual(await keeps(true), []);
});
