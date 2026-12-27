// Replacing the account key: what's sent, and sealing every note again afterwards. It's given what it needs, so it can be
// tested without a browser. ../session.ts gives it the real thing, and packages/crypto/docs/keys.md says why it's so.
import { LockError, lockNote, noteEpoch, openKeys, openNote, openWas, proveOpened, renewKeys, renewalText, wrapPasskey, wrapRecovery, type Note, type Renewal, type Sealed } from '@inflite/crypto';

export interface Key { ak: Uint8Array; epoch: number; sealed: Sealed[] }
/** A sealed note's words, with whichever of this person's keys it takes. */
export async function openWithKey(k: Key, sealed: string, id: string): Promise<Note> {
  const e = noteEpoch(sealed), ak = e === k.epoch ? k.ak : (await openWas(k.ak, k.sealed)).ak(e); if (!ak) throw new LockError(e > k.epoch ? 'unsupported' : 'wrong_key'); return openNote(ak, sealed, id);
}
/** The next key, and what's sent to put it in this one's place. Nothing here is written down or changes anything. `over`: the number of the
 *  present key, when this is an earlier one that takes its place back. */
export async function renewal(k: Key, passkey: { id: string; prf: Uint8Array } | null, code: string, others: boolean, over?: number): Promise<{ next: Key; body: Renewal & { proof: string; over?: true } }> {
  const [{ sign }, n] = await Promise.all([openKeys(k.ak, k.sealed), renewKeys(k.ak, k.epoch, k.sealed, (over ?? k.epoch) + 1)]);
  const all: Renewal = { from: k.epoch, others, keys: n.keys, chat: n.chat, ...(n.kem ? { kem: n.kem } : {}), sealed: n.sealed, wraps: await Promise.all([...(passkey ? [wrapPasskey(n.ak, n.epoch, passkey.id, passkey.prf)] : []), wrapRecovery(n.ak, n.epoch, code)]) };
  return { next: { ak: n.ak, epoch: n.epoch, sealed: n.sealed }, body: { ...all, ...(over ? { over: true as const } : {}), proof: await proveOpened(sign, await renewalText(all)) } };
}

export interface SealedNote { id: string; version: number; sealed: string }
export interface Notes {
  /** every sealed note on this device, with nothing of its own still to be sent */ all(): Promise<SealedNote[]>; /** brings this device up to date first */ fetch(): Promise<void>;
  /** 'moved': it isn't as it was, so it's looked at again */ change(id: string, version: number, sealed: string): Promise<'done' | 'moved'>;
  /** between one and the next: each is a change that every device hears of */ pause(): Promise<void>; told?(left: number): void; on(): boolean;
}
/** Seals again, with the key in use, whatever still takes an older one. It can stop anywhere: the next to look, here or on another
 *  device, goes on from what's left. Gives the ones it did, and how many wouldn't open. */
export async function renewNotes(k: Key, n: Notes): Promise<{ done: string[]; shut: number; left: number }> {
  const done: string[] = [], shut = new Set<string>(), old = async () => (await n.all()).filter((x) => { try { return noteEpoch(x.sealed) < k.epoch && !shut.has(x.id); } catch { return false; } });
  for (let go = 0; go < 6; go++) {
    await n.fetch(); const all = await old(); let left = all.length; n.told?.(left); if (!left) break;
    for (const x of all) {
      if (!n.on()) return { done, shut: shut.size, left }; let words: Note; try { words = await openWithKey(k, x.sealed, x.id); } catch (e) { if (!(e instanceof LockError)) throw e; shut.add(x.id); continue; }
      if (await n.change(x.id, x.version, await lockNote(k.ak, k.epoch, words)) === 'done') { done.push(x.id); n.told?.(--left); } await n.pause();
    }
  }
  return { done, shut: shut.size, left: (await old()).length };
}
