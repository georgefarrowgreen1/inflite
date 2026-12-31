// What's been asked of Ask's mind while InFlite's open, and what came of each. It's in this page's memory and nowhere else: what's kept
// on this device of a conversation is Ask's own history (../talk.ts), which has the questions and never an answer that came from records.
// It's one person's, too: signed out, or with somebody else signed in, there's none of it, and nothing that was still being worked out for
// them turns up afterwards.
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import { load } from '../../../load.ts';
import type { Change, Minded } from './types.ts';

export const minded = signal<Minded[]>([]);
export const at = (id: string): Minded | undefined => minded.peek().find((m) => m.id === id);
/** Whose this page is, once that's known. */
let whose: string | undefined;
/** Whether it's theirs. Nobody's given what was somebody else's, whichever way it got here. */
export const mine = (m: Pick<Minded, 'account'>): boolean => !m.account || !whose || m.account === whose;
export const account = (): string | undefined => whose;
export const put = (it: Minded): void => { if (!mine(it)) return; const m = whose && !it.account ? { ...it, account: whose } : it;  minded.value = minded.peek().some((x) => x.id === m.id) ? minded.peek().map((x) => x.id === m.id ? m : x) : [...minded.peek(), m]; };
export const patch = (id: string, p: Partial<Minded>): void => { if (at(id)) minded.value = minded.peek().map((m) => m.id === id ? { ...m, ...p } : m); };
/** It's being tried out on a made-up life (../trial/start.ts), which has the model to itself: InFlite offers nothing meanwhile. */
export const trying = signal(false);
const MOST = 40;
/** Those from long ago in one sitting go, so that an open page doesn't fill up. */
export const trim = (): void => { if (minded.peek().length > MOST) minded.value = minded.peek().slice(-MOST); };
/** What's waiting to be kept, and whose it is. Something further back than the last few things said has been forgotten about. */
export const waitingIn = (all: readonly Minded[]): (Minded & { change: Change }) | undefined => { const m = all.slice(-4).findLast((x) => x.change && x.state === 'made'); return m as (Minded & { change: Change }) | undefined; };
export const waiting = computed(() => waitingIn(minded.value));
export const clear = (): void => { minded.value = []; };

/* ---- one person's ---- */
const leaving = new Set<() => void>();
/** What else there is to stop or forget when they go. */
export const whenOut = (f: () => void): void => { leaving.add(f); };
function gone(): void { clear(); whose = undefined; for (const f of leaving) f(); }
/** Listens from the moment there's anything of this here at all, and not from the first thing that's asked: what InFlite offers by itself is here before that. */
export function follow(d: { state: ReadonlySignal<string>; me: ReadonlySignal<{ account: string } | null> }): void { d.me.subscribe((m) => { if (!m || m.account === whose) return; if (whose) gone(); whose = m.account; }); d.state.subscribe((s) => { if (s === 'out') gone(); }); }
void load.quietly(() => import('../../../data.ts')).then(follow).catch(() => { /* there's no page round it, as in a test */ });
