// What there is locked away here for whom, for whatever sends files or counts them. The locking itself is in ./left-files-here.ts, which few browsers ever load.
// One tab at a time, and never while somebody's signing out.
import { disk, filed, lock, me } from '../data.ts';
import { LOCK, files, lockedAway, lockedFor, tidyOwn } from './files-db.ts';

export const alone = <T>(go: () => Promise<T>) => lock('inflite:files-left', async () => { files.open(); lockedAway.open(); return go(); });
export const boxOf = async (account: string) => { const b = await disk.get('keys', `${account} ${LOCK}`); return typeof b === 'string' ? b : undefined; };
/** Whether there's something of theirs here to lock it to. */
export const lockable = async (account: string) => !!await boxOf(account);
/** The note that says to look goes with the last of them. */
export async function noted() { if (!(await lockedAway.keys('going')).length && !(await lockedAway.keys('bytes')).length) filed.set('locked', false); }
/** They're back: before what's theirs is looked at, so that nothing that's here twice is sent from both. */
export async function tidy(who: string): Promise<void> { lockedAway.open(); if ((await lockedAway.keys('going', who)).length || (await lockedAway.keys('bytes', who)).length) await alone(async () => { await tidyOwn(files, lockedAway, who); await noted(); }); }
/** How many of whoever's here are locked. (It waits for nobody: another tab may be locking somebody else's for a while, and this is asked as they sign out) */
export const lockedHere = async (): Promise<number> => { const who = me.peek()?.account; if (!who || !filed.has('locked')) return 0; lockedAway.open(); return lockedFor(lockedAway, who); };
