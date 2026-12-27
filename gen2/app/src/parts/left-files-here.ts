// The files kept here for somebody who isn't: ./left-files.ts, joined to this page.
import { say } from '@inflite/ui';
import { disk, filed, load, me } from '../data.ts';
import { go } from '../router.ts';
import { files, lockedAway, lockedFor } from './files-db.ts';
import { alone, boxOf, noted } from './left-files-look.ts';
import { lockFiles, openFiles, type Away } from './left-files.ts';
import { count } from './words.ts';

const here: Away = {
  db: files, away: lockedAway, now: Date.now, box: boxOf,
  // (the page may have changed hands before the disk says so, or after)
  who: async () => { const who = await disk.get<string>('meta', 'account'); return who && who === me.peek()?.account ? who : undefined; },
  room: async () => { const e = await navigator.storage?.estimate?.().catch(() => undefined); return e?.quota ? e.quota - (e.usage ?? 0) : Infinity; },
};
/** Somebody's signed in: anyone else's are locked away. What isn't yet is still noted as going, so it's gone on with the next time InFlite's opened. */
export const lockAway = (): Promise<void> => alone(async () => { filed.set('locked', true); await lockFiles(here).finally(noted); });
/** Their key's open here. */
export async function openAway(who: string, box: CryptoKeyPair[]): Promise<void> {
  // (written down first: closed in the middle, the next opening knows to send what's been put back)
  const { files: n, stuck } = await alone(async () => { if (await lockedFor(lockedAway, who)) filed.set('going', true); const r = await openFiles(here, who, box); await noted(); return r; }); if (me.peek()?.account !== who) return;
  if (stuck) say(`There isn’t room on this device to open ${count(stuck, 'file')} you hadn’t sent. ${stuck === 1 ? 'It stays' : 'They stay'} locked here until there is`, () => go('/settings/storage'), 'Storage');
  if (n) await (await load.quietly(() => import('./uploads.ts'))).begin();
}
