// Everyone's gone back to the older Chat: what this person said here since is put back there, from their own device.
import { signal, type ReadonlySignal } from '@preact/signals';

/** Something that couldn't go back. `to`: the chat's name. `at`: when it was said, or was to be. `words`: to copy. `why`: a sentence. */
export interface NotSent { id: string; to: string; at: number; words: string; why: string }
const shown = signal<NotSent[]>([]);
export const notSent: ReadonlySignal<NotSent[]> = shown;
/** They've read it, or copied it: it isn't listed again on this device. */
export const letGo = async (id: string): Promise<void> => { shown.value = shown.value.filter((x) => x.id !== id); };
