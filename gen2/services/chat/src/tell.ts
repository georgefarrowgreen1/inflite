// Who's told of what, and in what words. A notice holds names, a group's name and counts, and never a word of what was said
// nor which mark: the service couldn't, since it can't read them. When it may come is live's to say.
import type { Telling } from '@inflite/contract';

/** What every notice of Chat's is. `chat` is which one, so that a device that can open it may show the words itself. */
export type Notice = Telling & { kind: 'chat' };
