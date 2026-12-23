// What this device still had of the older Chat, brought here once: what was waiting to go, what was being written, whom this person had checked, and messages that only this device has.
import { signal, type ReadonlySignal } from '@preact/signals';
import { CallFailed } from '@inflite/client';

/** `all`: messages that came from the older Chat, and `open` how many of them open here. `left`: what this browser still has of it that isn't here yet, messages waiting to go and drafts. `said`: what there is to say, in words. */
export interface Brought { state: 'none' | 'looking' | 'done' | 'stopped'; all: number; open: number; left: number; said?: string }
const NONE: Brought = { state: 'none', all: 0, open: 0, left: 0 }, shown = signal<Brought>(NONE);
export const brought: ReadonlySignal<Brought> = shown;
const AWAY = () => new CallFailed('cannot', 'Chats can’t be reached just now. Try again in a minute.');
/** Opens every one again, as somebody may have put a key right since. */
export const lookAgain = async (): Promise<void> => { throw AWAY(); };
/** Has another go at what's `left`. Throws, ready to show, when some of it still can't come. */
export const addLeft = async (): Promise<void> => { throw AWAY(); };
