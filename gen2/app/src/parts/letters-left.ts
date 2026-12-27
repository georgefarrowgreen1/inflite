// How many letters from people haven't been read, as Mail's own list says it: with what's been done here and is still on its way.
import type { AnswerOf } from '@inflite/contract';
import { unreadLeft } from './mail.ts';
import { under } from './post.ts';

/** Undefined when InFlite didn't say: there's no mail, or it hasn't come yet. */
export const lettersLeft = (of: AnswerOf<'mail.list'> | undefined, now: number): number | undefined => of?.split && unreadLeft(of.split, of.threads, under.value.flatMap((j) => j.do === 'change' || j.do === 'read' ? [j] : []), now).people;
