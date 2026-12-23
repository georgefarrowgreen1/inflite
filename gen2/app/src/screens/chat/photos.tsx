// Photos and films: in a message, large, seen once, and on their way into one.
import type { Line, Put } from '../../chat/index.ts';

/** Those in a message, and any other files. One to be seen once is a button that says so. */
export function Files(_: { of: Line; onOpen(file: string): void }) { return null; }
/** One, large, with the rest of the chat's either side. `line` and `file` are the one it opens at. */
export function Large(_: { chat: string; line: string; file: string; onForward(line: string): void; onClose(): void }) { return null; }
/** One to be seen once: opening this is the once. */
export function Once(_: { of: Line; file: string; onClose(): void }) { return null; }
/** What's going with what's being written, over the box: in what order, what each is of, and taking one out. */
export function Going(_: { all: Put[]; onChange(all: Put[]): void }) { return null; }
