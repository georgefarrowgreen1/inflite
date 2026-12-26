// Someone's own Google Drive, as somewhere to keep files: what's said of it, and where it stands. Pure.
import type { AnswerOf } from '@inflite/contract';
import type { Connection } from './getting-in.ts';
import { count, sizeName } from './words.ts';

export const DRIVE = 'google-drive';
type Room = AnswerOf<'files.room'>;
export type Drive = NonNullable<Room['drive']>;
/** none: there's nothing to offer, or nobody to offer it to. keys: whoever runs InFlite hasn't set it up. out: Google has signed it out. left: disconnected, with files still in it. */
export type Stands = 'none' | 'keys' | 'off' | 'left' | 'on' | 'back' | 'out' | 'down' | 'paused';
/** `c`: undefined while it isn't known. */
export function standsOf(c: Pick<Connection, 'state'> | undefined | null, d: Drive | undefined, who: { role?: string } | null | undefined): Stands {
  if (who?.role === 'guest' || c === null) return 'none';
  if (d && d.state !== 'off') return c?.state === 'signed-out' ? 'out' : d.state === 'back' ? 'back' : c?.state === 'failing' ? 'down' : c?.state === 'paused' ? 'paused' : 'on';
  if (!c) return 'none'; if (c.state === 'soon') return who?.role === 'owner' ? 'keys' : 'none'; return d?.count ? 'left' : 'off';
}
/** Whether its files can be opened. */
export const opens = (s: Stands) => s === 'on' || s === 'back' || s === 'down' || s === 'paused';
/** Why it didn't connect, in the sheet it's tried again from. Null: they said no themselves, which needs nothing said back. */
export function whyNot(why: string | undefined, d?: Pick<Drive, 'who' | 'count'>): string | null {
  switch (why) {
    case 'no': return null;
    case 'late': return 'That took too long, so Google’s yes had run out. Go again, and it’ll be quick.';
    case 'down': return 'Google isn’t answering just now. Try again in a few minutes.';
    case 'ticked': return 'Google shows a box to tick, for the files InFlite puts there. Go again, and leave it ticked.';
    case 'other': return d?.count ? `Your files are in ${d.who}’s Drive. Go again, and choose that account.` : 'That’s another Google account. Go again, and choose the one you had.';
    default: return 'Google couldn’t finish that, and nothing’s changed. Try again.';
  }
}
/** What moving all of them would do. */
export function moveSaid(r: Pick<Room, 'used' | 'limit'>, d: Drive): { ask: string; tight?: string; go: string } {
  const { count: n, size } = d.here, free = d.limit === undefined || d.used === undefined ? Infinity : Math.max(0, d.limit - d.used), left = Math.max(0, r.used - size), one = n === 1;
  const frees = r.used <= 0 || size < r.used * .1 ? '' : left < r.used * .1 ? ', and frees nearly all of your room in InFlite' : `, and leaves ${sizeName(left)} here`;
  return { ask: `Move the ${one ? 'one' : n.toLocaleString('en-GB')} that ${one ? 'is' : 'are'} here too? That’s ${sizeName(size)}${frees}.`, ...size > free ? { tight: `Your Drive has ${sizeName(free)} free, so what doesn’t fit stays here.` } : {}, go: one ? 'Move it' : `Move all ${n.toLocaleString('en-GB')}` };
}
/** Bringing them back: whether there's room, and what's said of it. */
export function backSaid(r: Pick<Room, 'used' | 'limit'>, d: Drive): { fits: boolean; say: string } { const left = Math.max(0, r.limit - r.used), fits = d.size <= left; return { fits, say: fits ? `${sizeName(d.size)}. There’s room for them.` : `They’re ${sizeName(d.size)}, and there’s ${sizeName(left)} left here.` }; }
/** What's still in InFlite once the rest has gone. */
export function staysSaid(r: Pick<Room, 'used'>, d: Drive): string { const left = Math.max(0, r.used - d.here.size); return `${left ? `${sizeName(left)}: pictures in your notes, and files other people put in or have a copy of. ` : ''}Notes, your diary and everything else always stay here.`; }
/** For its row in Settings. */
export const roomSaid = (r: Room): string => r.drive?.state === 'on' ? `Google Drive, ${count(r.drive.count, 'file')}` : `${sizeName(r.used)} of ${sizeName(r.limit)}`;
export const folderAt = (id: string) => `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`;
export const fileAt = (id: string) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;
