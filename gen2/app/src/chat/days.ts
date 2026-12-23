// Everything that's said goes 30 days after it was, for everyone, read or not, as it did in the older Chat: here by this device's own clock, so that it's so however long it's been since
// there was a connection. (InFlite does the same: services/chat's timer.ts. The number's in the contract, and comes by way of the client.)
//
// `within` is what this device keeps with nothing past that in it. Everything that shows, finds, opens or sends reads it that way. Only what follows InFlite reads the rest, to clear it
// (wire.ts), and what puts a group's list together (groups.ts): who's in it is told by its numbered notes, however old, which are kept for that and never drawn.
import { chatDays } from '@inflite/client';
import type { Said } from '@inflite/contract';
import type { ChatDb, Out } from './store.ts';

export const KEEPS = chatDays * 864e5;
/** How soon after it's read something goes, when that says more than what's so of everything. (A chat could be set to 30 days once, and still can in the older Chat.) */
export const sooner = (days: number | undefined): 1 | 7 | undefined => days && days < chatDays ? days as 1 | 7 : undefined;
type Sent = Pick<Said, 'at' | 'was'>;
/** When it was said. One from the older Chat has its own time, or when it landed there if that was later: its place in the chat may be later than either. */
export const sentAt = (s: Sent): number => s.was ? s.was.landed ?? s.was.sentAt : Date.parse(s.at);
export const goesBy = (s: Sent): number => sentAt(s) + KEEPS;
export const isPast = (s: Sent, now: number): boolean => goesBy(s) <= now;
/** Part of who's in a group, so it stays here for as long as InFlite has it. */
export const isList = (s: Said): boolean => s.note?.n !== undefined;
/** Written here that long ago, and never gone: it isn't sent now, as if it had only just been said, until they say so. (It stays: the 30 days are from when something's sent.) */
export const isStale = (o: Out, now: number): boolean => o.do === 'say' && o.at + KEEPS <= now;
/** Whether everything that's still there is here, when this device has gone back so far in a chat. */
export const isWhole = (back: string | true | undefined, now: number): boolean => back === true || !!back && Date.parse(back) + KEEPS <= now;

export function within(db: ChatDb, now: () => number = Date.now): ChatDb {
  const has = <T extends Said>(s: T | undefined) => s && !isPast(s, now()) ? s : undefined, some = (all: Said[]) => { const t = now(); return all.filter((s) => !isPast(s, t)); };
  return {
    lasting: db.lasting, write: (w) => db.write(w), marksOn: (ids) => db.marksOn(ids), filesHere: () => db.filesHere(), heard: (f) => db.heard(f),
    get: async (t, key) => { const x = await db.get(t, key); return t === 'said' ? has(x as Said | undefined) as typeof x : x; }, all: async (t) => { const x = await db.all(t); return t === 'said' ? some(x as Said[]) as typeof x : x; },
    said: async (id) => has(await db.said(id)), fading: async () => some(await db.fading()),
    // (as many as were asked for, whatever there was among them that's past)
    async page(chat, { before, after, most }) {
      for (let out: Said[] = []; ;) {
        const all = await db.page(chat, { ...(before === undefined ? {} : { before }), ...(after === undefined ? {} : { after }), most: most - out.length }), is = some(all); out = after === undefined ? [...is, ...out] : [...out, ...is];
        if (out.length >= most || all.length < most - (out.length - is.length)) return out; if (after === undefined) before = all[0]!.at; else after = all.at(-1)!.at;
      }
    },
  };
}
