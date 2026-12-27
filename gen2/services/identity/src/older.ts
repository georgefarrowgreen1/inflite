// What's kept of the first generation for each person who came from it, so that nothing of it has to be running for them to
// have it: the name they go by in Chat, and their Chat key as it was locked there, by their password or a passkey. It's locked
// again at rest, and only a device of theirs can open what's inside.
import { keep, reveal } from '@inflite/server';
import { fromJwk } from '@inflite/crypto/pairs.ts';
import type { Env } from './env.ts';
import type { Adopted } from './gen1.ts';
import type { Account } from './store.ts';

interface Row { handle: string | null; pub: string | null; kept: string; at: number }
interface Locks { salt: string | null; vault: string | null; keys: { id: string; vault: string }[] }
export interface OldKeys { vault: string | null; salt: string | null; passkeys: { id: string; vault: string | null }[] }

const pubOf = (p: Adopted['pub']) => { try { return p ? fromJwk({ kty: 'EC', crv: 'P-256', x: p.x, y: p.y }) : null; } catch { return null; } };
/** Kept, or put right: what's there now is what opens. (An empty vault is how one made from here has none.) */
export async function keepOld(env: Env, account: string, from: Adopted, now: number): Promise<D1PreparedStatement> {
  const locks: Locks = { salt: from.vault ? from.salt : null, vault: from.vault || null, keys: from.passkeys.flatMap(({ id, vault }) => vault ? [{ id, vault }] : []) };
  return env.DB.prepare('INSERT INTO older (account, handle, pub, kept, at) SELECT id, ?2, ?3, ?4, ?5 FROM accounts WHERE id = ?1 ON CONFLICT (account) DO UPDATE SET handle = excluded.handle, pub = excluded.pub, kept = excluded.kept, at = excluded.at')
    .bind(account, from.handle || null, pubOf(from.pub), await keep(env.KEEP_KEY, 'older', account, JSON.stringify(locks)), now);
}
const rowOf = (env: Env, account: string) => env.DB.prepare('SELECT handle, pub, kept, at FROM older WHERE account = ?').bind(account).first<Row>();

/** The public half of the Chat key: the one brought across, or kept when the account key was replaced, and `box` otherwise. */
export const chatPub = async (env: Env, a: Pick<Account, 'id' | 'box'>) => await env.DB.prepare("SELECT pub FROM sealed WHERE account = ? AND name = 'chat'").bind(a.id).first<string>('pub') ?? a.box;
/** The public half of their second key, which goes beside either. Null: no device of theirs has made one yet. */
export const secondPub = (env: Env, account: string) => env.DB.prepare("SELECT pub FROM sealed WHERE account = ? AND name = 'kem'").bind(account).first<string>('pub');
/** The same for anyone, so that someone who hasn't come yet is known in Chat by the key their friends already have. */
export const chatKeyOf = async (env: Env, a: Pick<Account, 'id' | 'box'>) => await chatPub(env, a) ?? (await rowOf(env, a.id))?.pub ?? null;
export const handleKept = async (env: Env, account: string) => (await rowOf(env, account))?.handle ?? null;
/** Their old Chat key as it's kept here, for a device to open. Null: there's none, nothing opens it, or it's been brought already. */
export async function oldLeft(env: Env, a: Pick<Account, 'id' | 'box'>): Promise<OldKeys | null> {
  const o = await rowOf(env, a.id); if (!o || o.pub && o.pub === await chatPub(env, a)) return null; let l: Locks;
  try { l = JSON.parse(await reveal(env.KEEP_KEY, 'older', a.id, o.kept)) as Locks; } catch { console.error(JSON.stringify({ where: 'identity', what: 'a kept older key wouldn’t open' })); return null; }
  return l.vault || l.keys.length ? { vault: l.vault, salt: l.salt, passkeys: l.keys } : null;
}
