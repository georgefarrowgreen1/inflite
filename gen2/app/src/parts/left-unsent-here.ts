// What's kept here for somebody who isn't: ./left-unsent.ts, joined to this page. data.ts loads it when there's some, and session.ts when a key's opened.
import { openKeys, openWas, type Sealed } from '@inflite/crypto';
import { say } from '@inflite/ui';
import { disk, filed, flush, kept, load, lock, me, pause, unsent } from '../data.ts';
import { go } from '../router.ts';
import { openAway } from './left-files-here.ts';
import { lockedHere } from './left-files-look.ts';
import { LOCK, LOCKED, lockOthers, putBack } from './left-unsent.ts';

/** whose key has been opened in this page */
let opened = '';
const alone = <T>(go: () => Promise<T>) => lock('inflite:queue', go);
/** Somebody's signed in, and there's something here that wasn't sent. */
export async function othersHere(): Promise<void> {
  // (files are uploads.ts's to lock, which has a note of its own for them)
  if (!await alone(() => lockOthers(disk, Date.now())) && !filed.has('locked')) filed.set('left', false);
  // (theirs opens by itself with their key, which may still be on its way as they come in)
  const who = me.peek()?.account, waits = async () => me.peek()?.account === who && (!!await kept.get(LOCKED) || opened !== who && await lockedHere() > 0); if (!who || !await waits()) return; await pause(8000); if (!await waits()) return;
  say('Something you hadn’t sent is locked on this device. Open your notes with your passkey to send it', () => go('/settings/recovery'), 'Open');
}
/** Their account key's open here: what's kept for them is put back and sent, and what they leave here from now on can be locked to it. */
export async function keyOpen(who: string, k: { ak: Uint8Array; sealed: Sealed[] }): Promise<void> {
  const { keys, box } = await openKeys(k.ak, k.sealed), stays = () => me.peek()?.account === who; if (!stays()) return; if (await kept.get(LOCK) !== keys.box) await kept.set(LOCK, keys.box);
  opened = who; const files = filed.has('locked'), rest = !!await kept.get(LOCKED); if (!stays() || !files && !rest) return; const all = [box, ...(await openWas(k.ak, k.sealed)).box];
  if (files) void openAway(who, all).catch(() => {}); if (!rest) return; const names = await alone(() => putBack(disk, who, all)); if (!stays()) return;
  // (these two read theirs once, as somebody comes in. The others look each time)
  if (names.includes('mail.post')) (await load.quietly(() => import('./post.ts'))).begin(); if (names.includes('draft:outings')) (await load.quietly(() => import('./fit/said.ts'))).begin();
  // (counting them is what shows them)
  await (await load.quietly(() => import('./waits.ts'))).loadWaits(); await unsent(); await flush();
}
