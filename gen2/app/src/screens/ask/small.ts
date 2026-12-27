// The small talk: a hello, how it is, a goodnight. Said back in a line, and never made out to be more than it is.
import { timeAt } from '../../parts/words.ts';
import type { Clock } from './when.ts';

export type Small = 'hello' | 'how' | 'who' | 'bye' | 'sorry' | 'well';
const IS: readonly (readonly [RegExp, Small])[] = [
  [/^(?:(?:hi|hello|hey|hiya|yo|morning|afternoon|evening|good (?:morning|afternoon|evening))(?: (?:there|ask|inflite|again))?)$/, 'hello'],
  [/^(?:(?:hi|hello|hey)[, ]+)?(?:how are you(?: (?:doing|today|getting on))?|how's it going|how is it going|you (?:ok|okay|alright|all right)|are you (?:ok|okay|alright|all right)|what's up|sup)$/, 'how'],
  [/^(?:who are you|what are you|what's your name|are you (?:an? )?(?:real(?: person| human)?|human|person|robot|bot|ai|a\.i|chatgpt|claude)|who made you|can (?:i|we) (?:talk|chat)(?: to you)?|(?:talk|chat) (?:to|with) me|let's (?:talk|chat))$/, 'who'],
  [/^(?:bye|goodbye|good night|night|night night|see you(?: later| tomorrow)?|later)$/, 'bye'],
  [/^(?:sorry|my bad|oops|whoops)$/, 'sorry'],
  [/^(?:(?:well done|good (?:job|work)|nice(?: one)?|great|brilliant|awesome|amazing|cool|lovely|i love (?:it|you|this)|you're (?:great|the best|brilliant)))$/, 'well'],
];
export const smallIn = (t: string): Small | null => IS.find(([is]) => is.test(t))?.[1] ?? null;
/** `name` is only theirs where it's known. */
export function smallSaid(of: Small, c: Pick<Clock, 'now' | 'zone'>, name?: string | null): string {
  const hour = Number(timeAt(c.zone, c.now).slice(0, 2)), who = name?.trim().split(/\s+/)[0], to = who ? `, ${who}` : '';
  switch (of) {
    case 'hello': return `${hour < 4 || hour >= 22 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}${to}${hour < 4 || hour >= 22 ? '?' : '.'}`;
    case 'how': return 'All well here. What do you need?';
    case 'who': return 'I’m Ask. I know what’s in your InFlite, but I can’t hold a real conversation yet.';
    case 'bye': return hour >= 20 || hour < 4 ? `Good night${to}.` : `See you${to}.`;
    case 'sorry': return 'No harm done.';
    case 'well': return 'Glad that helped.';
  }
}
