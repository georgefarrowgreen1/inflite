// A page never says that there's nothing over things that are something. Where what they asked for isn't here and what's shown is only what's nearest to it, the title says that that's what they are, and that it isn't here is said under it. A day that has nothing on it is another thing, and is as good an answer as any. Pure.
import type { Find } from '../../../native/parts-mind.ts';
import type { Reply } from '../mind/types.ts';

/** It says that none of it was found, and not that there's none of it on a day. */
const NOT_FOUND = /^\W*(?:sorry,?\s+)?(?:nothing(?:[’']s| is| was| here| in InFlite| that)?\s+(?:here\b|says?\b|found\b|was found\b|match\p{L}*|like (?:that|it)\b|by that name\b|called\b)|there[’']?s (?:nothing (?:here|in InFlite|like that|by that name)|no record)\b|no (?:record|match\p{L}*|results?)\b|(?:I |InFlite )?(?:can[’']t|couldn[’']t|could not|didn[’']t) find\b)|^[^.]{0,40}\b(?:wasn[’']t found|couldn[’']t be found|(?:isn[’']t|aren[’']t) (?:here|kept here|in InFlite))\W*$/iu;
/** What's over things that were found beside what was asked for. */
export const nearestOf = (n: number): string => n === 1 ? 'This is the nearest thing here' : 'These are the nearest things here';
const ended = (s: string): string => `${s.replace(/[.\s]+$/, '')}.`;
/** How many things of theirs are laid out on it. */
export const shownOn = (r: Pick<Reply, 'blocks'>, finds: readonly Find[] = []): number => r.blocks.reduce((n, b) => n + (b.b === 'finds' || b.b === 'rows' ? b.items.length : 0), finds.length);
/** `own`: it's somebody's own answer. Where that has more to it than that it isn't here, it's the answer, and what was only come across on the way isn't put under it. */
export function nearest(reply: Reply, finds: Find[] = [], own = false): { reply: Reply; finds: Find[] } {
  const n = NOT_FOUND.test(reply.title) && !reply.figure ? shownOn(reply, finds) : 0; if (!n) return { reply, finds }; if (own && reply.says && n === finds.length) return { reply, finds: [] };
  return { reply: { ...reply, title: nearestOf(n), says: `${ended(reply.title)} ${reply.says ?? ''}`.trim() }, finds };
}
