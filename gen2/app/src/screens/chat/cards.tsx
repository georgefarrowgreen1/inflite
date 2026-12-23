// Something shared in a message, answered where it is: an event, some times, a note, a place, or a thing in a space everyone there is in.
import type { Card, Chat, Line } from '../../chat/index.ts';

/** `of.body.card`, with everyone's answers from `of.marks`. */
export function Shared(_: { of: Line; chat: Chat }) { return null; }
/** The sheet that makes one, from the box's plus. */
export function MakeCard(_: { is: 'event' | 'times' | 'note' | 'place'; onDone(card: Card): void; onClose(): void }) { return null; }
