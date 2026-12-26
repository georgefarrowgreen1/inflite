// What InFlite says of someone now, after something about them was changed.
import { signal } from '@preact/signals';
import { me, signedIn, type Me } from '../data.ts';
import type { Notifying } from '../notices.ts';

/** Whether whoever's here now still is, each time it's asked: for what's put away here after a wait. */
export const staying = (): () => boolean => { const who = me.peek()?.account; return () => me.peek()?.account === who; };
/** Kept and shown everywhere, unless they've signed out as it was on its way: it would sign them in here again, or in somebody else's place. */
export async function stillYou(now: Me): Promise<void> { if (me.peek()?.account === now.account) await signedIn(now); }
/** How notifications stand on this device, null until that's known. One for every screen (`useNotifying`, ./you.tsx), and here for what changes it with no screen. */
export const stands = signal<Notifying | null>(null);
