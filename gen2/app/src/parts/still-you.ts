// What InFlite says of someone now, after something about them was changed.
import { me, signedIn, type Me } from '../data.ts';

/** Kept and shown everywhere, unless they've signed out as it was on its way: it would sign them in here again, or in somebody else's place. */
export async function stillYou(now: Me): Promise<void> { if (me.peek()?.account === now.account) await signedIn(now); }
