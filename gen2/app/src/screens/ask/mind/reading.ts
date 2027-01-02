// How a look-up of Ask's reads InFlite, when it's really theirs: what every page reads by, so that an answer this device has already is used
// while there's no connection. What's only tried (what a plan would be, a way to ride) or comes as bytes is asked for each time and never kept
// on the device, and goes when the question does. The trial and the tests put their own in its place.
import type { AnswerOf } from '@inflite/contract';
import { CallFailed } from '@inflite/client';
import { isShut } from '../../../native/locks.ts';
import type { Read } from './types.ts';

type Data = Pick<typeof import('../../../data.ts'), 'answer' | 'call'>;
/** (whose answers are only for now. A chat's are kept by Chat, locked, and nowhere else) */
const NOW = new Set<string>(['fitness.streams', 'season.try', 'plan.preview', 'routes.find', 'chat.sync']);
export const readerOver = (d: Data, signal: AbortSignal): Read => async (name, ask) => {
  signal.throwIfAborted(); /* (the one of these that Chat's own client asks for as well, and so goes by everybody else whole) */ if (name === 'chat.sync' && isShut('chats')) throw new CallFailed('cannot', 'Chats are locked.'); if (NOW.has(name)) return await (d.call as (n: string, a: object) => Promise<unknown>)(name, { ...ask, signal }) as AnswerOf<typeof name>; return (await d.answer(name, ask)).data;
};
