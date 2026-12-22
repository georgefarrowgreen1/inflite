// "From your Library": files that are already in InFlite, sent as copies. This device reads each one, then seals it like any other.
import type { Put } from '../../chat/index.ts';

/** `room`: how many more the message can take. */
export function FromLibrary(_: { room: number; onDone(all: Put[]): void; onClose(): void }) { return null; }
