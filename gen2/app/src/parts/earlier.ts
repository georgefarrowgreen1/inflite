// This device's own copies of account keys: the one in use, and any that somebody has started again without, for as long as InFlite keeps
// its half of them. And what's sent to bring an earlier one back. It's given what it needs, so it can be tested without a browser;
// ../session.ts gives it the real thing, and packages/crypto/docs/keys.md says why it's so.
import { carried, joinText, joinWas, openKeys, openTo, proveOpened, type NewWrap, type Sealed } from '@inflite/crypto';
import type { Key } from './renew.ts';

/** One, locked to a private key that this browser won't give up. */
export interface Here { wrap: NewWrap; privateKey: CryptoKey; sealed: Sealed[] }
/** What's kept on this device for whoever's signed in: 'device' is the copy in use, 'earlier' the rest. */
export interface Copies { get<T>(k: string): Promise<T | undefined>; set(k: string, v: unknown): Promise<unknown>; /** it goes, if what's there as it goes is the one that's meant */ drop(k: string, only: (now: unknown) => boolean): Promise<unknown> }
export interface Stands { epoch?: number; has: { earlier?: boolean } }

const others = async (c: Copies) => await c.get<Here[]>('earlier') ?? [];
/** Opens nothing it can't check: the account's own sealed keys have to open with it too. Null: it won't open. */
export async function openCopy(h: Here): Promise<Key | null> { try { const ak = await openTo(h.wrap, h.privateKey); await openKeys(ak, h.sealed); return { ak, epoch: h.wrap.epoch, sealed: h.sealed }; } catch { return null; } }
/** Puts one by, in place of any there is of that number. */
export async function putBy(c: Copies, h: Here): Promise<void> { await c.set('earlier', [h, ...(await others(c)).filter((x) => x.wrap.epoch !== h.wrap.epoch)]); }
export const earlierCopy = async (c: Copies, epoch: number): Promise<Here | undefined> => (await others(c)).find((x) => x.wrap.epoch === epoch);
/** Once it's been used, or has gone. */
export async function letGo(c: Copies, epoch: number): Promise<void> { const all = await others(c), left = all.filter((x) => x.wrap.epoch !== epoch); if (left.length !== all.length) await c.set('earlier', left.length ? left : undefined); }
/** This device's copy goes, and never one that's been put in its place since it was read. */
export const dropCopy = (c: Copies, h: Here): Promise<unknown> => c.drop('device', (now) => (now as Here | undefined)?.wrap.id === h.wrap.id);
/** A copy that isn't the one in use any more is put by while there's an earlier key to bring back, and forgotten when there isn't. */
export async function tidy(c: Copies, who: Stands): Promise<void> {
  const here = await c.get<Here>('device'), old = (h: Here) => h.wrap.epoch < (who.epoch ?? 0);
  if (here && old(here)) { if (who.has.earlier) await putBy(c, here); await dropCopy(c, here); }
  if (!who.has.earlier) { const all = await others(c), left = all.filter((h) => !old(h)); if (left.length !== all.length) await c.set('earlier', left.length ? left : undefined); }
}

/** With both open: the present key once it opens what the earlier one does, and what's sent to say so. */
export async function joined(now: Key, then: Key): Promise<{ next: Key; body: { epoch: number; was: Sealed; kem?: string; proofs: { now: string; then: string } } }> {
  const was = await joinWas(now, then), [a, b] = await Promise.all([openKeys(now.ak, now.sealed), openKeys(then.ak, then.sealed)]), { kem } = await carried(b), text = await joinText(then.epoch, now.epoch, was, now.sealed.find((s) => s.name === 'was') ?? null, kem);
  return { next: { ...now, sealed: [...now.sealed.filter((s) => s.name !== 'was'), was] }, body: { epoch: then.epoch, was, ...(kem ? { kem } : {}), proofs: { now: await proveOpened(a.sign, text), then: await proveOpened(b.sign, text) } } };
}
