// One thing said, or what there is in place of it, and all that can be done with it.
import type { Chat, Line } from '../../chat/index.ts';

export interface MessageProps { of: Line; chat: Chat; /** begins a run of theirs, so their name's over it */ first: boolean; /** ends one, so when it was, and their picture, are by it */ last: boolean; onAnswer(): void; onEdit(): void; onForward(): void; onPick(): void }
export function Message(_: MessageProps) { return null; }
