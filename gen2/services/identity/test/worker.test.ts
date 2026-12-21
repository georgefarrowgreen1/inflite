// The Worker itself, on real workerd and a real D1: what's undone when two people race, and the daily sweep.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import { routes, type Actor, type Reply, type RouteName } from '@inflite/contract'; import { proveOpened, recoveryHint, recoveryProof, wrapPasskey } from '@inflite/crypto'; import { newId } from '@inflite/server';
import { Authenticator } from './support/authenticator.ts'; import { GEN2_KEY, Gen1 } from './support/gen1.ts'; import { cookieOf, invited, join, joining, signIn, who, type World } from './support/people.ts';
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url)), date = '2026-10-01', gen1 = new Gen1(); let mf: Miniflare, w: World;
before(async () => {
  const out = await build({ entryPoints: [at('../src/index.ts')], bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'] });
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [
    { name: 'front', modules: true, script: 'export default { async fetch(r, env) { return Response.json(await env.IDENTITY.call(await r.json())); } }', compatibilityDate: date, serviceBindings: { IDENTITY: 'identity' } },
    { name: 'identity', modules: true, script: out.outputFiles[0]!.text, compatibilityDate: date, d1Databases: { DB: 'identity' }, bindings: { KEEP_KEY: 'k'.repeat(40), GEN2_KEY, RP_ID: 'inflite.ai', ORIGINS: 'https://2.inflite.ai' }, serviceBindings: { GEN1: (async (r: Request) => gen1.fetch(r.url, { method: r.method, headers: Object.fromEntries(r.headers), body: await r.text() })) as never } },
  ] }));
  const url = await mf.ready, db = await mf.getD1Database('DB', 'identity') as unknown as D1Database; for (const s of readFileSync(at('../migrations/0001_identity.sql'), 'utf8').replace(/^--.*$/gm, '').split(';')) if (s.trim()) await db.prepare(s).run();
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
  assert.equal((await w.t.ok(a, 'access.notme')).ended, 3); assert.deepEqual(codes([await signIn(w, p.on)]), ['not_found']); await w.t.ok(a, 'recover.start', { body: { account: 'Zoe', by: 'trusted', key: p.keys.keys.box } }); await w.t.ok(a, 'me.change', { body: { name: 'Zed' } }); await w.t.ok(a, 'me.delete', { body: { sure: 'delete my account' }, key: 'leaving-1234' }); assert.equal(await w.db.prepare('SELECT 1 FROM accounts WHERE id = ?').bind(p.id).first(), null);
});
test('the daily sweep runs, and clears what’s run out', async () => { await w.db.prepare('UPDATE recoveries SET expires = 1').run(); assert.ok(await count('recoveries') > 0); assert.equal((await (await mf.getWorker('identity')).scheduled({ cron: '17 3 * * *' })).outcome, 'ok'); assert.equal(await count('recoveries'), 0); });
