// Identity on Node's own SQLite, and people who join it and sign in with software passkeys. For any test that needs
// someone really signed in: `const w = world(), maya = await join(w, 'Maya'), actor = await who(w, maya)`.
import { openKeys as opens, proveOpened as proves, secondText as textOf, type Sealed as OneSealed } from '@inflite/crypto';
import { fileURLToPath } from 'node:url';
import type { Actor, Reply } from '@inflite/contract';
import { askCommit, askWords, keptTo, newAccountKey, newKeys, newPart, newRecoveryKey, oneTimePair, openTo, wrapPasskey, wrapRecovery, wrapTo, newSeed, openKeys, secondOf } from '@inflite/crypto';
import { hashText, newId, secret } from '@inflite/server';
import { testDb, tester } from '@inflite/server/testing.ts';
import type { Env } from '../../src/env.ts';
import { handlers } from '../../src/handlers.ts';
import { Authenticator } from './authenticator.ts';
import { GEN2_KEY, Gen1, type Theirs } from './gen1.ts';

export const migrations = fileURLToPath(new URL('../../migrations', import.meta.url));
export type World = ReturnType<typeof world>;
/** `gen1: false`: nothing bound to the first generation at all. Otherwise a stand-in, or something else that answers `fetch`. */
export function world(o: { gen1?: false | NonNullable<Env['GEN1']>; owner?: string } = {}) {
  const stand = new Gen1(), env: Env = { DB: testDb(migrations), KEEP_KEY: 'keep-key-for-tests-0123456789abcdef', RP_ID: 'inflite.ai', ORIGINS: 'https://2.inflite.ai', OWNER_GEN1: o.owner, ...(o.gen1 === false ? {} : { GEN1: o.gen1 ?? stand, GEN2_KEY }) };
  return { env, db: env.DB, gen1: stand, t: tester('identity', handlers, env), row: <T = Record<string, unknown>>(sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(...v).first<T>() };
}
/** The two public halves that an account's row has. The second key's is with what's sealed (second.test.ts). */
export const twoOf = ({ box, sign }: { box: string; sign: string }) => ({ box, sign });
export const cookieOf = (r: Reply) => { const l = r.ok && r.cookie?.find((x) => x.startsWith('__Host-inflite=')); return l ? l.slice(15).split(';')[0]! : ''; };
export async function did<T = unknown>(p: Promise<Reply>): Promise<T> { const r = await p; if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`); return r.body as T; }
/** The code it was refused with. Not being refused fails the test. */
export async function refused(p: Promise<Reply>) { const r = await p; if (r.ok) throw new Error('it wasn’t refused'); return r.error.code; }

/** An invitation nobody here sent, as the first of all is. */
export async function invited(w: World, o: { role?: 'member' | 'guest'; by?: string; space?: string } = {}) {
  const code = secret(24), now = Date.now();
  await w.db.prepare('INSERT INTO invites (id, hash, by, role, space, space_name, space_kind, space_role, created, expires) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(newId('inv'), await hashText(code), o.by ?? null, o.role ?? 'member', o.space ?? null, o.space ? 'Home' : null, o.space ? 'household' : null, o.space ? 'edit' : null, now, now + 864e5).run(); return code;
}
export interface Person { id: string; name: string; cookie: string; on: Authenticator; passkey: string; ak: Uint8Array; keys: Awaited<ReturnType<typeof newKeys>>; recovery: string }
/** What a browser sends to finish joining. */
export async function joining(w: World, name: string, o: { on?: Authenticator; code?: string; alg?: -7 | -257 } = {}) {
  const on = o.on ?? new Authenticator(), code = o.code ?? await invited(w), { ceremony, options } = await w.t.ok(null, 'join.start', { body: { invite: code, name } }), credential = await on.make(options, o.alg), passkey = credential.id as string;
  const ak = newAccountKey(), k = await newKeys(ak, 1), { code: recovery } = await newRecoveryKey();
  return { on, passkey, ak, keys: k, recovery, options, body: { ceremony, credential, wraps: [await wrapPasskey(ak, 1, passkey, await on.prf(passkey)), await wrapRecovery(ak, 1, recovery)], keys: k.keys, sealed: k.sealed, zone: 'Europe/London', device: `${name}’s phone` } };
}
export async function join(w: World, name = 'Maya', o: Parameters<typeof joining>[2] = {}): Promise<Person> {
  const { body, options: _, ...p } = await joining(w, name, o), r = await w.t.call(null, 'join.finish', { body }), { me } = await did<{ me: { account: string } }>(Promise.resolve(r)); await w.t.settled();
  return { ...p, id: me.account, name, cookie: cookieOf(r) };
}
/** Whoever a cookie belongs to, as the front door finds out before every call. */
export const resolved = async (w: World, body: { cookie?: string; token?: string }): Promise<Actor | null> => { const r = await w.t.ok(null, 'actor.resolve', { body }); await w.t.settled(); return r.actor; };
export async function who(w: World, p: { cookie: string }): Promise<Actor> { const a = await resolved(w, { cookie: p.cookie }); if (!a) throw new Error('nobody’s signed in'); return a; }
/** Signs in on a new browser, or this one if `as` is given. Answers the new cookie. */
export async function signIn(w: World, on: Authenticator, o: { device?: string; as?: Actor; pick?: string; zone?: string } = {}): Promise<Reply & { cookieValue: string }> {
  const { ceremony, options } = await w.t.ok(null, 'signin.start', { body: {} }), r = await w.t.call(o.as ?? null, 'signin.finish', { body: { ceremony, credential: await on.use(options, {}, o.pick), device: o.device ?? 'Another browser', ...(o.zone ? { zone: o.zone } : {}) } }); await w.t.settled(); return { ...r, cookieValue: cookieOf(r) };
}
/** Confirms it's them, on the sign-in they have. */
export async function confirm(w: World, p: { cookie: string; on: Authenticator }) {
  const a = await who(w, p), { ceremony, options } = await w.t.ok(a, 'signin.start', { body: { purpose: 'confirm' } }), r = await w.t.call(a, 'signin.finish', { body: { ceremony, credential: await p.on.use(options), device: 'x' } }); await w.t.settled(); return did(Promise.resolve(r));
}
/** Someone already signed in to the first generation carries on here. */
export async function carryOn(w: World, a: Theirs, cookie = [...a.cookies][0]!) {
  const { handle } = await import('@inflite/server'), r = await handle('identity', handlers, w.env, { route: 'signin.gen1', actor: null, params: {}, query: {}, body: { device: 'Their laptop', zone: 'Europe/Paris' }, request: newId('req'), origin: 'https://2.inflite.ai', agent: 'Test', headers: { gen1: cookie } } as never); return { r, cookie: cookieOf(r) };
}

/* ---- helping someone back in, each side doing what its device does ---- */
export type Asker = Awaited<ReturnType<typeof asking>>;
export async function asking(w: World, account: string, /** who they say they're asking */ helper?: string, /** one of theirs that this takes the place of */ instead?: { id: string; secret: string }, /** as someone else answered that */ wrong = true) {
  const pair = await oneTimePair(), seed = newSeed(), kem = await secondOf(seed), nonce = newPart(), commit = await askCommit(pair.key, nonce), r = await w.t.call(null, 'recover.start', { body: { account, by: 'trusted', commit, ...(helper ? { helper } : {}), ...(instead ? { instead: { id: instead.id, secret: instead.secret, ...(wrong ? { wrong } : {}) } } : {}) } }), s = await did<{ id: string; secret: string }>(Promise.resolve(r)); let part = '';
  const wait = (shown = false) => w.t.ok(null, 'recover.wait', { params: { id: s.id }, body: { secret: s.secret, ...(shown ? { key: pair.key, nonce, kem } : {}) } });
  return { ...s, pair, /** both of what it's opened with */ box: { key: pair.key, kems: [seed] }, nonce, commit, r, wait, /** takes the helper's part, shows its own, and gives the words on its screen */ async words() { const a = await wait(); if (a.state !== 'answered') throw new Error(a.state); part ||= a.part!; await wait(true); return askWords(pair.key, nonce, part); } };
}
/** What somebody's device opens with beside their private key. */
export const boxOf = async (p: Pick<Person, 'ak' | 'keys'>) => ({ key: p.keys.keys.box, kems: [(await openKeys(p.ak, p.keys.sealed)).second!.seed] });
/** One person chooses another. */
export async function trust(w: World, p: Person, h: Person) { const x = await wrapTo(p.ak, 1, 'trusted', h.id, h.keys.keys.box, h.keys.keys.kem); await w.t.ok(await who(w, p), 'keys.wrap', { params: { id: x.id }, body: x }); return x; }
/** The helper presses that they're talking to them. */
export async function answered(w: World, h: Person, account: string) {
  const a = await who(w, h), { asks } = await w.t.ok(a, 'recover.asks', { query: { waiting: 'yes' } }), ask = asks.find((x) => x.account === account); if (!ask) throw new Error('nobody’s asking'); const part = newPart(), r = await w.t.ok(a, 'recover.answer', { body: { account, ids: ask.requests.map((x) => x.id), part } });
  const held = new Map(ask.requests.map((x) => [x.id, x.commit])), ak = await openTo(r.wrap, h.keys.box.privateKey, await boxOf(h));
  /** Finds the request with those words, among the ones it held before it gave its part. */
  const find = async (said: string) => { const now = (await w.t.ok(a, 'recover.asks')).asks.find((x) => x.account === account); for (const x of now?.requests ?? []) if (x.key && x.nonce && held.has(x.id) && await keptTo(held.get(x.id)!, x.key, x.nonce) && await askWords(x.key, x.nonce, part) === said) return x; return null; };
  return { a, ask, part, wrap: r.wrap, ak, find, help: async (said: string, o: Record<string, unknown> = {}) => { const x = await find(said); if (!x) throw new Error('no request has those words'); return w.t.call(a, 'recover.help', { params: { id: x.id }, body: { yes: true, account, code: said, wrap: await wrapTo(ak, r.wrap.epoch, 'device', x.id, x.key!, x.kem), ...o } }); } };
}
/** All of it, up to the helper's yes. */
export async function helped(w: World, h: Person, p: Person, name = p.name) { const s = await asking(w, name), on = await answered(w, h, p.id); await did(on.help(await s.words())); return s; }
/** Shows the account key's open on the device a Chat key is put there from. */
export const chatProof = async (ak: Uint8Array, all: OneSealed[], l: { sealed: OneSealed; pub: string }) => proves((await opens(ak, all)).sign, `chat:${await textOf(l.sealed, l.pub)}`);
