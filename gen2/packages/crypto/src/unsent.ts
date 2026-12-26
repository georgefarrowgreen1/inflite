// What someone hadn't sent from a browser that somebody else has signed in to since: it waits there, and only they can open it.
import { LockError, b64u, check, context, join, json, lock, random, unb64u, unlock, utf8, type Bytes } from './bytes.ts';
import { ECDH, importPublic, shared } from './pairs.ts';
import { openTo, wrapTo, type NewWrap } from './wraps.ts';
export interface Unsent { at: number; wrap: NewWrap; iv: string; box: string }
const about = (account: string) => { check(account); return context('inflite2/unsent/1', account); };
/** `publicBox` is that account's own `box`. Nothing that's here afterwards opens it, whoever has the browser. */
export async function lockUnsent(publicBox: string, account: string, what: unknown, at: number): Promise<Unsent> {
  const k = random(32), { iv, box } = await lock(k, null, about(account), utf8(JSON.stringify(what))); return { at, wrap: await wrapTo(k, 1, 'device', account, publicBox), iv: b64u(iv), box: b64u(box) };
}
/** `box`: their key, and any they had before it. */
export async function openUnsent<T>(box: CryptoKeyPair[], account: string, x: Unsent): Promise<T> {
  let no: unknown; check(box.length, 'missing'); for (const b of box) try { check(x.wrap.for === account, 'wrong_key'); return json<T>(await unlock(new Uint8Array(await openTo(x.wrap, b.privateKey)), null, about(account), unb64u(x.iv, 'wrong_key'), unb64u(x.box, 'wrong_key'))); } catch (e) { no = e; } throw no;
}

/** A piece of a file that hadn't been sent: which file, which piece it is from 0, and of how many. One out of its place doesn't open. */
export interface Piece { id: string; n: number; of: number }
const piece = (account: string, p: Piece) => { check(account && p.id && Number.isInteger(p.n) && p.n >= 0 && p.n < p.of); return context('inflite2/unsent-file/1', account, p.id, p.n, p.of); };
/** How much longer a piece is once it's locked. */
export const PIECE_MORE = 65 + 12 + 16;
/** Each piece stands by itself, with a key of its own that nothing keeps, so that a file can be locked a little at a time and gone on with later. */
export async function lockPiece(publicBox: string, account: string, p: Piece, plain: Bytes): Promise<Bytes> {
  const about = piece(account, p), to = await importPublic(publicBox, ECDH), once = await crypto.subtle.generateKey(ECDH, false, ['deriveBits']) as CryptoKeyPair, from = new Uint8Array(await crypto.subtle.exportKey('raw', once.publicKey) as ArrayBuffer);
  const { iv, box } = await lock(await shared(once.privateKey, to), from, about, plain); return join(from, iv, box);
}
/** `box`: their key, and any they had before it. */
export async function openPiece(box: CryptoKeyPair[], account: string, p: Piece, x: Bytes): Promise<Bytes> {
  check(box.length, 'missing'); check(x.length >= PIECE_MORE, 'wrong_key'); const about = piece(account, p), salt = x.slice(0, 65), from = await importPublic(b64u(salt), ECDH).catch(() => { throw new LockError('wrong_key'); });
  let no: unknown; for (const b of box) try { return await unlock(await shared(b.privateKey, from), salt, about, x.slice(65, 77), x.slice(77)); } catch (e) { no = e; } throw no;
}
