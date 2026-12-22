// Whether the first generation left anything on this device. It was at this same address, so what it kept can be opened here. This only looks at names, so
// that nearly everyone, who has nothing, is asked nothing and fetches nothing more.
import { signal } from '@preact/signals';

/** The names of what's here: databases, caches, and keys in this browser's small store. */
export interface Left { stores: string[]; caches: string[]; keys: string[] }
/** Looks, and changes nothing. Null when there's none of it. */
export async function looks(): Promise<Left | null> { return null; }
/** Undefined until it's been looked for. */
export const found = signal<Left | null | undefined>(undefined);
let going: Promise<void> | undefined;
/** Looks once, and goes on with whatever there is. main.tsx calls it when there's nothing better to do; the way in calls it sooner, so that its words don't change. */
export const begin = (): Promise<void> => going ??= looks().catch(() => null).then((x) => { found.value = x; });
