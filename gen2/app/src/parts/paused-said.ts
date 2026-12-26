// An assistant that's stopped for now, in words: why, since when, and what it did. Pure. What holds it to this is the server.
import type { Way } from './getting-in.ts';
import { dayAt, dayShort, timeAt } from './words.ts';

type Paused = NonNullable<Way['paused']>;
/** "Paused at 14:31", "Paused yesterday". */
export function pausedAt(p: Paused, now: number, zone: string): string { const day = dayAt(zone, p.at), today = dayAt(zone, now); return `Paused ${day === today ? `at ${timeAt(zone, p.at)}` : dayShort(day, today)}`; }
/** What happened, what that means, and for one InFlite paused, what it may have been. How many and what sort, never which. */
export function whyPaused(why: Paused['why']): { title: string; says: string; maybe?: string } {
  if (why === 'you') return { title: 'You paused it', says: 'It can’t see or change anything until you let it go on. What you chose for it is kept.' };
  const says = 'That’s far more than most questions need, so InFlite stopped it. It can’t see or change anything until you say so.';
  return why === 'mail' ? { title: 'It opened 60 emails in an hour', says, maybe: 'If you asked it to tidy your inbox, this is probably that.' } : { title: 'It asked for 600 things in an hour', says, maybe: 'If you gave it something big to do, this is probably that.' };
}
/** Between when, for one InFlite paused. */
export const betweenSaid = (p: Paused, zone: string): string | null => { if (!p.from) return null; const from = timeAt(zone, p.from), to = timeAt(zone, p.at); return from === to ? `All at ${to}` : `Between ${from} and ${to}`; };
/** One that whoever runs InFlite doesn't allow just now. Nothing of it is lost. `known`, as the list gives it: one from before that was noted may be one InFlite can check, once it's added again. */
export const barredSaid = (why: NonNullable<Way['barred']>, known: Way['known']): { title: string; says: string; short: string; again?: true } => why === 'off'
  ? { title: 'Assistants are turned off', says: 'Whoever runs this InFlite has turned them off for everyone, so this one can’t see or change anything. If they’re turned back on, it carries on as it was.', short: 'Assistants are turned off here' }
  : known === undefined ? { title: 'InFlite hasn’t checked it', says: 'Only assistants InFlite can check are allowed here, and this was connected before it kept a note of that. Add it again so that it can be checked, then end this one.', short: 'Add it again so that it can be checked', again: true }
  : { title: 'It isn’t one InFlite can check', says: 'Whoever runs this InFlite only allows assistants it can check, so this one can’t see or change anything. If that’s changed back, it carries on as it was.', short: 'Only checked ones are allowed here' };

/* ---- for whoever runs InFlite ---- */
/** "4 people have one connected". */
export const connectedSaid = (n: number): string => n === 0 ? 'Nobody has one connected' : n === 1 ? 'One person has one connected' : `${n.toLocaleString('en-GB')} people have one connected`;
