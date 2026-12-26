// What an app or a key may know of a vote: how many can come to each time, and never who. It's asked wherever one could be
// told of a vote, and imports nothing that imports it.
import type { Actor, ItemData } from '@inflite/contract';
type Event = ItemData['event']; type Kept = { type: string; data: string };

export const isApp = (a: Actor) => a.via === 'token' || a.via === 'app';
const eventOf = (r: Kept | null | undefined) => r?.type === 'event' ? JSON.parse(r.data) as Event : null;
export const hasVote = (r: Kept | null | undefined) => !!eventOf(r)?.poll;
/** The time it was settled on, if it has been. */
export const settledOn = (r: Kept | null | undefined) => eventOf(r)?.poll?.settled;
/** The same event with a count in place of each list of names (`Counted`, in the contract). */
export const tally = (d: Event, me: string): Event => ({ ...d, poll: { ...d.poll!, options: d.poll!.options.map(({ yes, ...o }) => ({ ...o, yes: yes.length, mine: yes.includes(me) })) } }) as unknown as Event;

/** A vote as it was asked: the same thing, with nobody's answer in it. */
export function unanswered<T extends Kept>(r: T): T { const d = eventOf(r); return d?.poll ? { ...r, data: JSON.stringify({ ...d, poll: { ...d.poll, options: d.poll.options.map((o) => ({ ...o, yes: [] })) } }) } : r; }

/** Everything about it but who said yes, and what changes with every write. */
const but = (json: string) => { const { version: _, seq: _s, updated: _u, because: _b, data, ...r } = JSON.parse(json) as Kept & Record<string, unknown>, d = JSON.parse(data) as Event; return JSON.stringify([r, { ...d, poll: d.poll && { ...d.poll, options: d.poll.options.map(({ yes: _y, ...o }) => o) } }]); };
/** Whether a line of the history is somebody's answer to a vote. What was there before is forgotten after a while: then any change
 *  to something with a vote may have been one, so it's taken for one. */
export function answered(e: { did: string; say: string; before: string | null; after: string | null }, now: Kept | undefined): boolean {
  if (/^Said .+ (suits|doesn’t suit) for “/s.test(e.say)) return true; if (e.did === 'made' || e.did === 'removed' || e.did === 'said') return false;
  const [a, b] = [e.before, e.after].map((s) => s ? JSON.parse(s) as Kept : null); if (![a, b, now].some(hasVote)) return false; return !a || !b || but(e.before!) === but(e.after!);
}
