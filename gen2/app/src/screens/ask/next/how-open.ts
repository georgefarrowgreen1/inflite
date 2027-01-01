// The question InFlite asks once, as it's opened, of something they said three days ago or more: "Still got a cold?". It needs no model. Today only says "How are you now?" (native/mind-paper.ts, `offerPart`), and it takes the day's one place there for something InFlite says first. PAGE's.
import { load } from '../../../load.ts';
import { addDays, dateName, dayAt, daysFrom, weekdayName } from '../../../parts/words.ts';
import { firstOff, saidToday } from '../mind/first.ts';
import { readerOver } from '../mind/reading.ts';
import { account, minded, put, trying } from '../mind/store.ts';
import type { Minded, Read } from '../mind/types.ts';
import type { Clock } from '../when.ts';
import { askedHow, bringHow, held, inFitness } from './how-keep.ts';
import type { HowYouAre } from './how-types.ts';
import { DAYS_ON, FINE, YES, askHow } from './how-words.ts';
import { HOW } from './on.ts';

/** Reading what Fitness has isn't waited for past this: it's asked the next time instead. */
const SOON = 8000;
const now_ = () => load.quietly(() => import('../../../parts/now.ts')).then((n) => n.nowHere());
/** “You said so on Monday.” The day, and never what they said. */
const saidOn = (day: string, today: string): string => `You said so on ${daysFrom(day, today) < 7 ? weekdayName(day) : dateName(day, today)}.`;
/** Whether it's to be asked of this. Nobody's asked if they're still expecting, and nobody's told that they said something only the model made of it. */
const isDue = (is: HowYouAre, today: string): boolean => !is.asks && (is.is === 'ill' || is.is === 'hurt' || is.is === 'worn out') && is.by !== 'model' && is.by !== 'fitness' && today >= addDays(is.still ?? is.since, DAYS_ON);
const isIt = (m: Minded): boolean => !!m.first && !!m.how?.asks?.opened;

/** Puts the question on a page of its own, as something InFlite says first (`Minded.first`), and gives its id. Undefined: there's nothing to ask, it's been asked, or they've told it not to say things first. It needs no model. */
export async function askOnOpening(o: { read?: Read; clock?: Clock } = {}): Promise<string | undefined> {
  if (!HOW.on || firstOff.peek() || trying.peek()) return undefined; await bringHow(); const may = () => { const h = held.peek(); return h?.is && !h.asked ? h.is : undefined; }, is = may(); if (!is) return undefined;
  const { today, zone, now } = o.clock ?? await now_(); if (!isDue(is, today)) return undefined; const who = account(), isToday = (m: Minded) => dayAt(zone, m.at) === today, busy = () => minded.peek().some((m) => m.state === 'look' || m.state === 'busy');
  // (one put here and never looked at is still to be asked, but only the one. Whatever else InFlite's said today was that day's)
  const had = minded.peek().find((m) => isIt(m) && m.state === 'made' && isToday(m)); if (had) return had.id; if (busy() || minded.peek().some((m) => m.first && !isIt(m) && isToday(m))) return undefined;
  // (Fitness asks by itself about what it's been told, on its own day. Where that can't be read, it isn't known whether it would)
  if (inFitness.peek()) return undefined; const signal = AbortSignal.timeout(SOON), read = o.read ?? readerOver(await load.quietly(() => import('../../../data.ts')), signal), fit = await read('fitness.get', {}).catch(() => null), off = fit?.home === 'here' ? fit.today.off : null; if (!fit || off?.kind === 'ill' || off?.kind === 'hurt') return undefined;
  if (!HOW.on || firstOff.peek() || trying.peek() || busy() || may() !== is || account() !== who) return undefined; const id = crypto.randomUUID(); minded.value = minded.peek().filter((m) => !isIt(m) || m.state !== 'made');
  put({ id, asked: '', on: '/', at: now, state: 'made', finds: [], first: true, reply: { title: askHow(is, true), says: saidOn(is.still ?? is.since, today), blocks: [], next: [YES, FINE] }, /* (what they said stays where it's locked) */ how: { asks: { is: { ...is, quote: '' }, wants: '', opened: true } }, ...(who ? { account: who } : {}) }); return id;
}
/** They've seen it on Today: it isn't asked again, whether or not they answer, and nothing else is said first that day. */
export async function wasAsked(): Promise<void> { const { today } = await now_(); saidToday(today); await askedHow(today); }
