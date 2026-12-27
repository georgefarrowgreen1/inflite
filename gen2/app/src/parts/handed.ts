// What's to go into a page that's about to open: files for a note that's just been made, or words and files for a new letter. That page has its own way of taking them in, so they're only
// passed on. They're in memory, for whoever's here now, and are taken once.
import { me } from '../data.ts';

/** `to`: the note's id, or 'letter'. */
export interface Handed { to: string; files: File[]; subject?: string; body?: string }
let held: { who: string | undefined; it: Handed } | null = null;
export const hand = (it: Handed): void => { held = { who: me.peek()?.account, it }; };
export function handed(to: string): Handed | null { const was = held; if (was?.it.to !== to) return null; held = null; return was.who && was.who === me.peek()?.account ? was.it : null; }
