// The talk that's going on: which it is, how long it lasts, and all that's been said in it. It's what ./store.ts holds; nothing's kept here but whether they're resting from it.
import { signal } from '@preact/signals';
import { load } from '../../../load.ts';
import type { Minded } from './types.ts';

/** They've come to Ask afresh, or gone back to its start, with a talk still going: nothing's on the page, and it offers to carry on. */
export const rests = signal(false);
/** What's been said, the oldest first: those with something to go back to. An offer that wasn't opened isn't among them. */
export const talkOf = (all: readonly Minded[]): Minded[] => all.filter((m) => !m.first && (!!m.reply || !!m.wrong));
/** What waits for gold, until it's kept, changed or left, however much is said since. With `today`, one for a day that's gone isn't waiting any more: it can't be done. */
export const waitsIn = (all: readonly Minded[], today?: string): Minded | undefined => all.findLast((m) => !!m.change && m.state === 'made' && !m.first && !(today && m.change.day && m.change.day < today));
/** What it's held by on this phone (./talk-keep.ts). */
export const TALK = 'ifl:hive:talk:1:';
export const HOURS = 2 * 3600e3, DAYS = 30 * 86_400e3;
/** Whether it's come to its end: two hours since the last thing said, unless something waits: then once the day that's for has passed, and after thirty days whatever it's for. `today`: as 2027-04-16. */
export function isOver(all: readonly Minded[], now: number, today: string): boolean {
  const last = talkOf(all).at(-1), waits = waitsIn(all); if (!last) return false; const since = now - last.at; if (since <= HOURS) return false; if (!waits || since > DAYS) return true; const day = waits.change?.day ?? waits.day; return !!day && day < today;
}
/** Ends it. Only what they said is kept, as it always was, and which facts were used; what's on the phone of it goes. */
export async function endTalk(): Promise<void> { rests.value = false; (await load.quietly(() => import('./mind.ts'))).afresh(); }
