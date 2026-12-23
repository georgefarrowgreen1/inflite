// The box: writing, answering, changing what was said, and what goes with it. It's the only thing here that calls say(), edit() and later().
import type { Chat, Draft, Line } from '../../chat/index.ts';

export interface ComposeProps { chat: Chat; /** as it was left, here or on another device */ draft: Draft; answering?: Line; changing?: Line; /** neither, any more */ onDone(): void; /** Up in an empty box */ onEditLast(): void }
export function Compose(_: ComposeProps) { return null; }
