// What a passkey was asked for, kept for five minutes and good once; and the checks on what a device locked for us.
import { Refused, type BodyOf } from '@inflite/contract';
import { LockError } from '@inflite/crypto/bytes.ts';
import { ECDH, ECDSA, importPublic } from '@inflite/crypto/pairs.ts';
import { checkSecond } from '@inflite/crypto/second.ts';
import { hashText, newId, secret } from '@inflite/server';
import { homeOf, MIN, type Any } from './env.ts';
import { OPENS, parsed, type WrapOut } from './store.ts';
import type { Expected } from './webauthn.ts';

export type Kind = 'join' | 'signin' | 'confirm' | 'passkey' | 'recover';
interface About { rp: string; [k: string]: unknown }
interface Whose { account?: string; session?: string }
/** `whose`: the only sign-in, or account, it can be finished by. */
export async function begin(c: Any, kind: Kind, data: About, whose: Whose = {}) {
  const id = newId('cer'), challenge = secret();
  await c.env.DB.prepare('INSERT INTO ceremonies (id, kind, challenge, account, session, data, expires) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, kind, challenge, whose.account ?? null, whose.session ?? null, JSON.stringify(data), c.now.getTime() + 5 * MIN).run();
  return { id, challenge };
}
/** Taken as it's read, so of two finishes at once only one goes on. */
export async function take<D extends About>(c: Any, id: string, kinds: Kind[], whose: Whose = {}): Promise<{ kind: Kind; account: string | null; data: D; expected: Expected }> {
  const r = await c.env.DB.prepare('DELETE FROM ceremonies WHERE id = ?1 AND kind IN (SELECT value FROM json_each(?2)) AND expires > ?3 RETURNING *').bind(id, JSON.stringify(kinds), c.now.getTime()).first<{ kind: Kind; challenge: string; account: string | null; session: string | null; data: string }>();
  if (!r || (r.account !== null && r.account !== whose.account) || (r.session !== null && r.session !== whose.session)) throw new Refused('cannot', 'That took too long, or was already used. Start again.', { field: 'ceremony' });
  // (used at the address it's being finished at, and no other of ours: until inflite.ai is given to this InFlite its pages are the older one's, which the same passkeys work on)
  const data = parsed<D>(r.data)!; return { kind: r.kind, account: r.account, data, expected: { challenge: r.challenge, rp: data.rp, origins: [homeOf(c.env, c.origin)] } };
}

/* ---- what devices lock ---- */
type NewWrap = BodyOf<'keys.wrap'>; type NewSealed = BodyOf<'keys.start'>['sealed'][number];
const bad = (message: string, field: string) => new Refused('bad_request', message, { field });
export const LATE = 'Your keys changed on another device. Open InFlite again to catch up.';
export function checkWrap(w: NewWrap, epoch: number, kinds: WrapOut['kind'][]): NewWrap {
  if (!kinds.includes(w.kind)) throw bad(w.kind === 'password' ? 'A password can’t open your account key. Use a passkey or a recovery key.' : 'That kind of key can’t be used here.', 'wrap');
  if (w.epoch !== epoch) throw new Refused('changed_elsewhere', LATE, { current: epoch });
  if (!/^[\w.:-]{1,80}$/.test(w.id) || !w.for || !w.box || w.box.length > 2000 || (w.salt?.length ?? 0) > (w.kind === 'device' || w.kind === 'trusted' ? 1600 : 400) || (w.iv?.length ?? 0) > 64 || (w.kind === 'recovery') !== !!w.proof || (w.proof && w.proof.length < 32)) throw bad('That locked key isn’t right.', 'wrap');
  return w;
}
export function checkSealed(all: NewSealed[], epoch: number): NewSealed[] {
  const names = new Set(all.map((s) => s.name)); if (names.size !== all.length || !names.has('box') || !names.has('sign')) throw bad('Those locked keys aren’t right.', 'sealed');
  for (const s of all) fits(s, epoch, s.name === 'was' ? 64000 : 8000); return all;
}
export function fits(s: { iv: string; box: string; epoch: number }, epoch: number, most = 8000) {
  if (s.epoch !== epoch) throw new Refused('changed_elsewhere', LATE, { current: epoch }); if (!s.iv || s.iv.length > 64 || !s.box || s.box.length > most) throw bad('That locked key isn’t right.', 'sealed');
}
export async function checkKeys(k: { box: string; sign: string; kem?: string }, sealed: NewSealed[]) {
  if (!!k.kem !== sealed.some((s) => s.name === 'kem')) throw bad('Those public keys aren’t right.', 'keys'); if (k.kem) await checkKem(k.kem, 'keys');
  try { await Promise.all([importPublic(k.box, ECDH), importPublic(k.sign, ECDSA)]); } catch { throw bad('Those public keys aren’t right.', 'keys'); }
}
/** One that nobody could lock anything to would stop whoever tried. */
export async function checkKem(kem: string, field = 'kem') { try { await checkSecond(kem); } catch (e) { if (!(e instanceof LockError)) throw e; throw bad('That public key isn’t right.', field); } }
/** The public half that goes beside each of these, where it has one. */
export const pubOf = (name: string, k: { box: string; sign: string; kem?: string }, chat: string | null = null) => name === 'box' ? k.box : name === 'sign' ? k.sign : name === 'kem' ? k.kem ?? null : name === 'chat' ? chat : null;
export async function checkBox(key: string, field = 'key') { try { await importPublic(key, ECDH); } catch { throw bad('That public key isn’t right.', field); } }
/** One of each kind for each thing it's for: a new one takes the old one's place. There's one recovery key. `pub`: a trusted
 *  person's key, as it is now. With another way to open the key, a copy kept only because it was the last one can go. (Not a trusted person's: that one may open again) */
export async function saveWrap(db: D1Database, account: string, w: NewWrap, now: number, pub: string | null = null) {
  return [
    w.kind === 'recovery' ? db.prepare("DELETE FROM wraps WHERE account = ? AND kind = 'recovery'").bind(account) : db.prepare('DELETE FROM wraps WHERE account = ? AND kind = ? AND whose = ?').bind(account, w.kind, w.for),
    db.prepare('INSERT INTO wraps (id, account, kind, whose, alg, salt, iv, box, epoch, proof, pub, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(w.id, account, w.kind, w.for, w.alg, w.salt ?? null, w.iv ?? null, w.box, w.epoch, w.proof ? await hashText(w.proof) : null, pub, now),
    ...(w.kind === 'device' ? [] : [db.prepare(`DELETE FROM wraps AS w WHERE account = ?1 AND kind NOT IN ('device', 'trusted') AND id <> ?2 AND NOT ${OPENS}`).bind(account, w.id)]),
  ];
}
export const saveSealed = (db: D1Database, account: string, s: NewSealed, pub: string | null = null) =>
  db.prepare('INSERT INTO sealed (account, name, iv, box, epoch, pub) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (account, name) DO UPDATE SET iv = ?3, box = ?4, epoch = ?5, pub = COALESCE(?6, pub)').bind(account, s.name, s.iv, s.box, s.epoch, pub);
