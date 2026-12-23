// The same bridge with the real first generation at the other end: its middleware, account API and functions/_gen2.js on
// its own database. Only where its repository is beside this one; everywhere else the stand-in in support/gen1.ts serves.
import assert from 'node:assert/strict'; import { existsSync } from 'node:fs'; import { after, before, test } from 'node:test';
import { proveOpened, renewKeys, renewalText, wrapPasskey } from '@inflite/crypto'; import { sweep } from '../src/sweep.ts'; import { Authenticator, b64 } from './support/authenticator.ts'; import { GEN2_KEY } from './support/gen1.ts'; import { carryOn, confirm, did, join, resolved, signIn, who, world } from './support/people.ts';
const beside = new URL('../../../../../georgefarrowgreen/', import.meta.url), there = existsSync(new URL('functions/_gen2.js', beside)), skip = there ? false : 'the first generation isn’t beside this';
interface Real { env: Record<string, unknown>; dispatch(r: Request): Promise<Response>; close(): Promise<void> }
interface Pigeon { db(env: unknown): Promise<D1Database>; issueSession(env: unknown, id: string, r: Request, at: number): Promise<string>; hex(b: Uint8Array): string; sha256(s: string): Promise<Uint8Array>; requireUser(r: Request, env: unknown): Promise<{ id: string }> }
let B: Real, P: Pigeon, D: D1Database, withSession: (r: Response, q: Request, env: unknown, hash: string, keep: boolean) => Promise<Response>;
const load = (path: string) => import(new URL(path, beside).href);
before(async () => { if (!there) return; B = await (await load('.tools/tests/fixtures/identity-backend.mjs')).createIdentityBackend(); Object.assign(B.env, { GEN2_KEY, PIGEON_PEPPER: 'a-pepper-for-tests' }); P = await load('functions/_pigeon.js'); ({ withSession } = await load('functions/_account.js')); D = await P.db(B.env); }, { timeout: 60000 });
after(async () => { await B?.close(); });
const real = () => world({ gen1: { fetch: (at, init) => B.dispatch(new Request(at, init)) } }), row = <T>(sql: string, ...v: unknown[]) => D.prepare(sql).bind(...v).first<T>();
/** The sign-in a browser with this one is given on that generation's other site, by its own way from one to the other. */
async function handed(cookie: string, to: string) {
  const at = new URL(to), jar = new Map<string, string>(), names = ['__Secure-account', '__Host-account', 'account']; let url = `${at.origin}/api/hop/start?fresh=1&to=${encodeURIComponent(to)}`;
  for (let i = 0; i < 6 && new URL(url).pathname.startsWith('/api/hop'); i++) {
    const here = new URL(url).hostname === at.hostname, r = await B.dispatch(new Request(url, { headers: { Cookie: here ? [...jar].map(([k, v]) => `${k}=${v}`).join('; ') : names.map((n) => `${n}=${cookie}`).join('; ') } }));
    if (here) for (const c of r.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(c)!; jar.set(k!, v!); } url = r.headers.get('location')!;
  }
  return names.map((n) => jar.get(n)).find(Boolean)!;
}
/** Whose a Chat token is, there. */
const chat = (bearer: string) => P.requireUser(new Request('https://chat.inflite.ai/api/pigeon/sync', { headers: { Authorization: `Bearer ${bearer}` } }), B.env).then((u) => u.id, () => null);

test('someone who joins here has an account there that Chat takes, renamed and removed with theirs', { skip }, async () => {
  const w = real(), p = await join(w, 'Zoë Reed'), a = await who(w, p); assert.equal(await chat(a.gen1!.bearer!), a.gen1!.id); const u = await row<{ name: string; pub: string }>('SELECT name, pub FROM pg_users WHERE id = ?', a.gen1!.id); assert.equal(u!.name, 'Zoë Reed'); assert.equal(Buffer.from(JSON.parse(u!.pub).x, 'base64url').toString('hex'), Buffer.from(p.keys.keys.box, 'base64url').subarray(1, 33).toString('hex'));
  await w.t.ok(a, 'me.change', { body: { name: 'Zoë' } }); await w.t.settled(); assert.equal((await row<{ name: string }>('SELECT name FROM pg_users WHERE id = ?', a.gen1!.id))!.name, 'Zoë');
  // (a new account key leaves Chat's as it was, and they're still asked there by the same name)
  const name = async () => (await w.t.ok(a, 'keys.of', { params: { account: p.id }, query: { chat: 'yes' } })).chat, had = await name(); assert.ok(had); const { sealed } = await w.t.ok(a, 'keys.get'), n = await renewKeys(p.ak, 1, sealed), all = { from: 1, others: false, keys: n.keys, chat: n.chat, sealed: n.sealed, wraps: [await wrapPasskey(n.ak, 2, p.passkey, await p.on.prf(p.passkey))] };
  await w.t.ok(a, 'keys.replace', { body: { ...all, proof: await proveOpened(p.keys.sign, await renewalText(all)) } }); assert.equal(await name(), had); assert.equal(await chat(a.gen1!.bearer!), a.gen1!.id);
  await w.t.ok(a, 'access.notme'); assert.equal(await chat(a.gen1!.bearer!), null); const b = await who(w, p); assert.equal(await chat(b.gen1!.bearer!), a.gen1!.id, 'and services have a new way in'); assert.equal((await sweep(w.env)).missing, 0);
  await w.t.ok(b, 'me.delete', { body: { sure: 'delete my account', now: true } }); await w.t.settled(); assert.equal(await row('SELECT 1 FROM pg_users WHERE id = ?', a.gen1!.id), null);
});
test('a member there carries on here, signs in with their passkey, and is signed out from there', { skip }, async () => {
  const id = crypto.randomUUID(), on = new Authenticator(), now = Date.now(), c = await on.make({ challenge: 'x', rp: { id: 'inflite.ai' }, user: { id: b64(new TextEncoder().encode(id)) } }), pk = c.id as string, j = await crypto.subtle.exportKey('jwk', ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair).publicKey) as JsonWebKey;
  await D.prepare("INSERT INTO pg_users(id,handle,name,email,email_ok,pub,salt,proof_hash,vault,swift,swift_at,created_at,pw_at) VALUES(?,'maya_i','Maya','maya@home.example',?,?,'a2:salt','p1:x','the-locked-key',1,?,?,?)").bind(id, now, JSON.stringify({ kty: j.kty, crv: j.crv, x: j.x, y: j.y }), now, now, now).run();
  await D.prepare("INSERT INTO pg_passkeys(id,user_id,public_key,alg,label,vault,created_at,sign_count,rp) VALUES(?,?,?,-7,'iPhone','the-passkeys-copy',?,0,'inflite.ai')").bind(pk, id, await on.spki(pk), now).run();
  const q = new Request('https://account.inflite.ai/api/account/me', { headers: { Origin: 'https://account.inflite.ai' } }), token = await P.issueSession(B.env, id, q, now), cookie = /=([\w-]+)/.exec((await withSession(Response.json({}), q, B.env, P.hex(await P.sha256(token)), true)).headers.get('set-cookie')!)![1]!;
  const w = real(), first = await signIn(w, on); assert.equal((await did<{ me: { name: string } }>(Promise.resolve(first))).me.name, 'Maya', 'by its passkey alone'); const v = await carryOn(w, { cookies: new Set([cookie]) } as never); assert.equal((await did<{ first: boolean; me: { fresh: boolean; email: string } }>(Promise.resolve(v.r))).first, false);
  const a = await who(w, { cookie: v.cookie }); assert.equal(await chat(a.gen1!.bearer!), id); const k = await w.t.ok(a, 'keys.get'); assert.ok(k.old!.vault && k.old!.passkeys[0]!.vault, 'its locked key, to bring across');
  // (ended here, that sign-in there is no way back in, though it's still good there)
  await w.t.ok(await who(w, { cookie: first.cookieValue }), 'access.end', { params: { id: a.access } }); assert.equal((await carryOn(w, { cookies: new Set([cookie]) } as never)).cookie, '');
  // (nor is one it's handed there on the way to the older home page and back, until they've shown it's them there again)
  const home = await handed(cookie, 'https://georgefarrowgreen.com/'), back = await handed(home, 'https://account.inflite.ai/'); assert.ok(home && back && back !== cookie); assert.equal((await carryOn(w, { cookies: new Set([back]) } as never)).cookie, ''); await D.prepare('UPDATE pg_sessions SET auth_at = ? WHERE user_id = ?').bind(Date.now() + 5, id).run(); Object.assign(v, await carryOn(w, { cookies: new Set([back]) } as never)); assert.ok(v.cookie);
  await D.prepare("DELETE FROM pg_sessions WHERE user_id = ? AND label = 'InFlite 2'").bind(id).run(); await w.db.prepare('UPDATE accounts SET gen1_checked = 0').run(); await resolved(w, { cookie: v.cookie }); assert.equal(await resolved(w, { cookie: v.cookie }), null); assert.ok(await resolved(w, { cookie: first.cookieValue })); await confirm(w, { cookie: first.cookieValue, on });
  await D.prepare('DELETE FROM pg_users WHERE id = ?').bind(id).run(); assert.equal((await sweep(w.env)).missing, 1);
});
