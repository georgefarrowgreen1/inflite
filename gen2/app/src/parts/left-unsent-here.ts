// What's kept here for somebody who isn't: ./left-unsent.ts, joined to this page. data.ts loads it when there's some, and session.ts when a key's opened.
import { openKeys, openWas, type Sealed } from '@inflite/crypto';
import { say } from '@inflite/ui';
import { disk, filed, flush, kept, load, lock, me, pause, unsent } from '../data.ts';
import { go } from '../router.ts';
import { LOCK, LOCKED, lockOthers, putBack } from './left-unsent.ts';

const alone = <T>(go: () => Promise<T>) => lock('inflite:queue', go);
/** Somebody's signed in, and there's something here that wasn't sent. */
export async function othersHere(): Promise<void> {
  if (!await alone(() => lockOthers(disk, Date.now()))) filed.set('left', false);
  // (theirs opens by itself with their key, which may still be on its way as they come in)
  const who = me.peek()?.account; if (!who || !await kept.get(LOCKED)) return; await pause(8000); if (me.peek()?.account !== who || !await kept.get(LOCKED)) return;
  say('Something you hadn’t sent is locked on this device. Open your notes with your passkey to send it', () => go('/settings/recovery'), 'Open');
}
/** Their account key's open here: what's kept for them is put back and sent, and what they leave here from now on can be locked to it. */
export async function keyOpen(who: string, k: { ak: Uint8Array; sealed: Sealed[] }): Promise<void> {
  const { keys, box } = await openKeys(k.ak, k.sealed), stays = () => me.peek()?.account === who; if (!stays()) return; if (await kept.get(LOCK) !== keys.box) await kept.set(LOCK, keys.box);
  if (!stays() || !await kept.get(LOCKED)) return; const was = (await openWas(k.ak, k.sealed)).box, names = await alone(() => putBack(disk, who, [box, ...was])); if (!stays()) return;
  // (these two read theirs once, as somebody comes in. The others look each time)
  if (names.includes('mail.post')) (await load.quietly(() => import('./post.ts'))).begin(); if (names.includes('draft:outings')) (await load.quietly(() => import('./fit/said.ts'))).begin();
  // (counting them is what shows them)
  await (await load.quietly(() => import('./waits.ts'))).loadWaits(); await unsent(); await flush();
}
