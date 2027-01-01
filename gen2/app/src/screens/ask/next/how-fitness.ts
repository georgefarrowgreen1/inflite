// What Fitness itself has been told of their being ill or hurt (`fit.today.off`). It's only ever read, and never kept: it goes as they go. ENGINE's.
import type { Stretch } from '@inflite/contract';
import { partOf } from '../mind/coach-care.ts';
import { soon } from '../mind/coach-reads.ts';
import type { Read } from '../mind/types.ts';
import { onDrop, toldFitness } from './how-keep.ts';

/** How long what was read is good for, where nothing's being put in or kept, and how long it's waited for where something is. */
const FRESH = 60_000, WAITED = 2500; let read_ = 0, off: Stretch | null = null, life = 0, missed = false;
/** What it has may be other than it was: it's read again the next time that it matters. */
export const fitnessAgain = (): void => { read_ = 0; };
/** It couldn't be read the last time that it was tried, so nobody knows if it has them as ill or hurt. Whoever's about to say yes to something says nothing of it then. */
export const unreadNow = (): boolean => missed;
/** What it has just now, as it has it. */
export const offNow = (): Stretch | null => off;
onDrop.add(() => { life++; read_ = 0; off = null; missed = false; });
/** `now`: read there and then, as a session's about to go in, or a page is about to say what it has. Where it can't be read, what it had is what it has. */
export async function fitness(read: Read, now = false): Promise<void> {
  if (!now && read_ && Date.now() - read_ < FRESH) return; const mine = life; let t: ReturnType<typeof setTimeout> | undefined; const fit = await Promise.race([soon(read('fitness.get', {})), new Promise<null>((ok) => { t = setTimeout(() => ok(null), WAITED); })]); clearTimeout(t); if (mine !== life) return; missed = !fit; if (!fit) return; read_ = Date.now(); const x = fit.home === 'here' ? fit.today.off : null; off = x && (x.kind === 'ill' || x.kind === 'hurt') ? x : null;
  const part = off?.kind === 'hurt' && off.name ? partOf(off.name).word : undefined; toldFitness(off ? { is: off.kind as 'ill' | 'hurt', ...(part ? { part } : {}), since: off.from, quote: '', by: 'fitness', ...(off.sports?.length ? { sports: off.sports } : {}), ...(off.worse ? { worse: true } : {}) } : null);
}
