// Recordings: making one, and playing one, which carries on while they look at another chat.
import type { Had, Line, Put } from '../../chat/index.ts';

export function Played(_: { of: Line; file: Had }) { return null; }
/** In the box's place while it's being made. */
export function Recording(_: { onDone(put: Put): void; onClose(): void }) { return null; }
