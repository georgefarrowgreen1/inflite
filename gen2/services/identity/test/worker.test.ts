// The Worker itself, on real workerd and a real D1: what's undone when two people race, and the daily sweep.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import { routes, type Actor, type Reply, type RouteName } from '@inflite/contract'; import { newPart, proveOpened, recoveryHint, recoveryProof, wrapPasskey } from '@inflite/crypto'; import { newId } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts'; import { notice } from '../src/store.ts';
import { Authenticator } from './support/authenticator.ts'; import { GEN2_KEY, Gen1 } from './support/gen1.ts'; import { cookieOf, invited, join, joining, signIn, who, type World } from './support/people.ts';
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url)), date = '2026-10-01', gen1 = new Gen1(); let mf: Miniflare, w: World, there: { url: URL; db: D1Database };
before(async () => {
  const out = await build({ entryPoints: [at('../src/index.ts')], bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'] });
  const one = (name: string) => ({ name, modules: true, script: out.outputFiles[0]!.text, compatibilityDate: date, d1Databases: { DB: name }, bindings: { KEEP_KEY: 'k'.repeat(40), GEN2_KEY, RP_ID: 'inflite.ai', ORIGINS: 'https://2.inflite.ai' }, serviceBindings: { GEN1: (async (r: Request) => gen1.fetch(r.url, { method: r.method, headers: Object.fromEntries(r.headers), body: await r.text() })) as never } });
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [
    { name: 'front', modules: true, script: 'export default { async fetch(r, env) { return Response.json(await (new URL(r.url).pathname === "/stopped" ? env.STOPPED : env.IDENTITY).call(await r.json())); } }', compatibilityDate: date, serviceBindings: { IDENTITY: 'identity', STOPPED: 'stopped' } },
    one('identity'), one('stopped'),
  ] }));
  const url = await mf.ready, db = await mf.getD1Database('DB', 'identity') as unknown as D1Database, stopped = await mf.getD1Database('DB', 'stopped') as unknown as D1Database; for (const f of readdirSync(at('../migrations')).sort()) for (const s of readFileSync(at(`../migrations/${f}`), 'utf8').replace(/^--.*$/gm, '').split(';')) if (s.trim()) await Promise.all([db, stopped].map((d) => d.prepare(s).run()));
  // (one the owner has stopped the first generation at)
  await stopped.prepare("INSERT INTO settings (k, v, at) VALUES ('first', 'shut', 1)").run(); there = { url, db: stopped };
  const call = async (actor: Actor | null, route: RouteName, a: { body?: unknown } = {}): Promise<Reply> => await (await fetch(url, { method: 'POST', body: JSON.stringify({ route, actor, params: {}, query: {}, request: newId('req'), origin: 'https://2.inflite.ai', agent: 'Test', ...a, body: (routes[route] as { body?: { parse(x: unknown): unknown } }).body?.parse(a.body) }) })).json() as Reply;
  w = { db, gen1, t: { call, settled: async () => {}, ok: async (...a: Parameters<typeof call>) => { const r = await call(...a); if (!r.ok) throw new Error(`${a[1]}: ${r.error.code}: ${r.error.message}`); return r.body; } } } as unknown as World;
});
after(() => mf?.dispose());
const codes = (all: Reply[]) => all.map((r) => r.ok ? 'fine' : r.error.code).sort(), count = async (t: string) => (await w.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>())!.n;

test('one invitation, two people at once: one joins and nothing of the other’s is left', async () => {
  const code = await invited(w), two = await Promise.all([joining(w, 'Maya', { code }), joining(w, 'Tom', { code })]); assert.deepEqual(codes(await Promise.all(two.map((x) => w.t.call(null, 'join.finish', { body: x.body })))), ['fine', 'not_found']);
  assert.deepEqual([await count('accounts'), await count('passkeys'), await count('sessions'), await count('guard')], [1, 1, 1, 0]); assert.equal(gen1.all.size, 1, 'nor in the first generation');
});
test('signing in once however often it’s sent, a counting passkey, the last passkey, and twenty invitations', async () => {
  const p = await join(w, 'Ada', { on: new Authenticator({ counts: true }) }), a = await who(w, p); assert.ok(a.gen1?.bearer); const s = await w.t.ok(null, 'signin.start', { body: {} }), body = { ceremony: s.ceremony, credential: await p.on.use(s.options), device: 'x' }; assert.deepEqual(codes(await Promise.all([1, 2, 3].map(() => w.t.call(null, 'signin.finish', { body })))), ['cannot', 'cannot', 'fine']);
  assert.deepEqual(codes([await w.t.call(a, 'passkey.remove', { params: { id: p.passkey } })]), ['cannot']); const all = await Promise.all(Array.from({ length: 23 }, (_, i) => w.t.call(a, 'invite.make', { body: {}, key: `invite-${i}-key` }))); assert.equal(all.filter((r) => r.ok).length, 20); assert.equal((await w.t.ok(a, 'access.list')).access.length, 4);
});
test('back in with a recovery key, then everything else ended, then gone', async () => {
  const p = await join(w, 'Zoe'), s = await w.t.ok(null, 'recover.start', { body: { account: await recoveryHint(p.recovery), by: 'recovery', proof: await recoveryProof(p.recovery) } }), o = await w.t.ok(null, 'recover.passkey', { params: { id: s.id }, body: { secret: s.secret, proof: await proveOpened(p.keys.sign, s.id) } }), on = new Authenticator(), credential = await on.make(o.options), id = credential.id as string;
  const body = { secret: s.secret, ceremony: o.ceremony, credential, wrap: await wrapPasskey(p.ak, 1, id, await on.prf(id)), device: 'x' }, r = await Promise.all([1, 2].map(() => w.t.call(null, 'recover.finish', { params: { id: s.id }, body }))); assert.equal(r.filter((x) => x.ok).length, 1, 'once'); const a = await who(w, { cookie: cookieOf(r.find((x) => x.ok)!) });
  assert.equal((await w.t.ok(a, 'access.notme')).ended, 3); assert.deepEqual(codes([await signIn(w, p.on)]), ['not_found']); await w.t.ok(a, 'recover.start', { body: { account: 'Zoe', by: 'trusted', commit: newPart() } }); await notice(w.db, a.account, 'A thing to say', 'Now').run(); const told = await w.t.call(testActor({ account: 'acc_inflite', via: 'system', access: '', fresh: false }), 'identity.due'); assert.deepEqual(told.ok && told.tell!.map((t) => t.title), ['A thing to say']); assert.equal(await count('notices'), 0); await w.t.ok(a, 'me.change', { body: { name: 'Zed' } }); await w.t.ok(a, 'me.delete', { body: { sure: 'delete my account' }, key: 'leaving-1234' }); assert.equal(await w.db.prepare('SELECT 1 FROM accounts WHERE id = ?').bind(p.id).first(), null);
});
test('once the first generation’s been stopped, neither a call nor the sweep asks it anything', async () => {
  const x = gen1.add({ name: 'Ada' }), n = () => gen1.asked.length, on = async (path: string) => await (await fetch(new URL(path, there.url), { method: 'POST', body: JSON.stringify({ route: 'signin.gen1', actor: null, params: {}, query: {}, request: 'req_1', origin: 'https://2.inflite.ai', agent: 'Test', body: { device: 'x', zone: 'Europe/London' }, headers: { gen1: x.cookie } }) })).json() as Reply;
  let was = n(); assert.ok(!(await on('/stopped')).ok); await there.db.prepare("INSERT INTO accounts (id, name, known, role, zone, gen1, created) VALUES ('acc_ada1', 'Ada', 'ada', 'member', 'Europe/London', ?, 1)").bind(x.id).run();
  assert.equal((await (await mf.getWorker('stopped')).scheduled({ cron: '17 3 * * *' })).outcome, 'ok'); assert.equal(n(), was); was = n(); assert.ok((await on('/')).ok); assert.ok(n() > was, 'and where it’s joined, it does');
  was = n(); assert.equal((await (await mf.getWorker('identity')).scheduled({ cron: '17 3 * * *' })).outcome, 'ok'); assert.ok(n() > was);
});
test('the daily sweep runs, and clears what’s run out', async () => { await w.db.prepare('UPDATE recoveries SET expires = 1').run(); assert.ok(await count('recoveries') > 0); assert.equal((await (await mf.getWorker('identity')).scheduled({ cron: '17 3 * * *' })).outcome, 'ok'); assert.equal(await count('recoveries'), 0); });
