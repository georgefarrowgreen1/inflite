// Something here mustn't be interrupted: a ride being recorded. While `holding` says why, no new version of InFlite is taken,
// Fitness and Astra stay where they are, and the page asks before it goes.
import { signal } from '@preact/signals';

/** A whole sentence, ready to show: 'Your ride is being recorded.' Null when there's nothing to wait for. Whoever sets it clears it. */
export const holding = signal<string | null>(null);
const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); };
// (only while there's something: a page that always asks isn't listened to)
holding.subscribe((why) => { if (!('addEventListener' in globalThis)) return; if (why) addEventListener('beforeunload', stay); else removeEventListener('beforeunload', stay); });
/** Hears each time there's nothing to wait for any more: for what was put off. */
export function whenFree(go: () => void): () => void { let held = !!holding.peek(); return holding.subscribe((why) => { if (held && !why) go(); held = !!why; }); }
