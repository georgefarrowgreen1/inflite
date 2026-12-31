// The ten seconds before anything's sent to somebody, with Stop. It's this page that counts them: if InFlite's shut, or iOS stops it, before they're over then nothing has been sent, and it's never sent late.
// It isn't any one screen's, so leaving Ask for another page neither stops it nor sends it sooner.
import { signal } from '@preact/signals';
import type { Sending } from './talk-types.ts';

/** `wait`: how long, in ms. `late`: this long after it should have gone it doesn't go at all, as they'd not be expecting it. A test may say none. */
export const PACE = { wait: 10_000, late: 20_000 };
/** What's about to go. */
export const sending = signal<Sending | null>(null);
type Went = 'go' | 'stopped' | 'late'; const counting = new Map<string, Promise<Went>>(); let stop: (() => void) | null = null, before: Promise<unknown> = Promise.resolve(), whose = 0;
/** What's being kept that has something to go to somebody, and isn't at its ten seconds yet: whether they've said already that it isn't to. */
const early = new Map<string, boolean>();
/** One of those has begun, and is over. */
export const willSend = (id: string): void => { early.set(id, early.get(id) ?? false); }, wontSend = (id: string): void => { early.delete(id); };
/** What's still to go to somebody, inside its ten seconds or before them. Undefined: nothing is. */
export const toGo = (): string | undefined => sending.peek()?.id ?? [...early].findLast(([, off]) => !off)?.[0];
const count = (id: string, to: string): Promise<Went> => new Promise((ok) => { const till = Date.now() + PACE.wait, over = (w: Went) => { clearTimeout(timer); stop = null; sending.value = null; ok(w); }, timer = setTimeout(() => over(Date.now() > till + PACE.late ? 'late' : 'go'), PACE.wait); stop = () => over('stopped'); sending.value = { id, to, till }; });
/** Waits, and says whether it may go. Asked for twice, it's the one wait: nothing's ever sent once for each. Another thing's waits for this one's to be over, as there's one Stop. */
export function tenSeconds(id: string, to: string): Promise<Went> {
  const isOff = () => early.get(id) === true; if (isOff()) return Promise.resolve('stopped'); if (PACE.wait <= 0) { early.delete(id); return Promise.resolve('go'); } const had = counting.get(id); if (had) return had; const w = whose, starts = () => { early.delete(id); return count(id, to); }, mine = (counting.size ? before.then((): Went | Promise<Went> => w === whose && !isOff() ? starts() : 'stopped') : starts()).finally(() => { counting.delete(id); }); counting.set(id, mine); before = mine; return mine;
}
/** They'd rather it didn't, whether or not it's being counted yet. True: it was in time. */
export function stopSending(): boolean { const s = stop, id = toGo(); if (s) s(); else if (id) early.set(id, true); return !!s || !!id; }
/** They've signed out, or somebody else is here: nothing of theirs goes, and nothing says that it's about to. */
export function noneSending(): void { whose++; stop?.(); for (const id of early.keys()) early.set(id, true); }
