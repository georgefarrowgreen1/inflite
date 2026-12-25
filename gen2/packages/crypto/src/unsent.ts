// What someone hadn't sent from a browser that somebody else has signed in to since: it waits there, and only they can open it.
import { b64u, check, context, json, lock, random, unb64u, unlock, utf8 } from './bytes.ts';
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
