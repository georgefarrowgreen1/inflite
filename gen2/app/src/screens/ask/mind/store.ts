// What's been asked of Ask's mind while InFlite's open, and what came of each. It's in this page's memory and nowhere else: what's kept
// on this device of a conversation is Ask's own history (../talk.ts), which has the questions and never an answer that came from records.
// It's one person's, too: signed out, or with somebody else signed in, there's none of it, and nothing that was still being worked out for
// them turns up afterwards.
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import { load } from '../../../load.ts';
import { locks, openLocks, shutting } from '../../../native/locks.ts';
import { waitsIn } from './talk-now.ts';
import type { Change, Minded } from './types.ts';

export const minded = signal<Minded[]>([]);
/** What was made from something that's locked on this iPhone now (../../../native/locks.ts). Nobody's shown it, and it's as it was once that's open again. */
let away: readonly Minded[] = []; const isAway = (m: Minded): boolean => !!m.locked?.some((a) => locks.peek()?.shut.includes(a));
/** All of it, for what's held on this device: that has to have what isn't shown as well. */
export const every = (): Minded[] => away.length ? [...away, ...minded.peek()].sort((a, b) => a.at - b.at) : minded.peek();
/** Puts some among the rest, each where it may be. */
export const lay = (all: Minded[]): void => { away = all.filter(isAway); minded.value = away.length ? all.filter((m) => !isAway(m)) : all; };
const marked = (m: Minded): Minded => { const open = openLocks().filter((a) => !m.locked?.includes(a)); return open.length ? { ...m, locked: [...m.locked ?? [], ...open] } : m; };
locks.subscribe(() => { if (away.length || minded.peek().some(isAway)) lay(every()); }); shutting.add((_, on) => { if (on.length) clear(); });
export const at = (id: string): Minded | undefined => every().find((m) => m.id === id);
/** Whose this page is, once that's known. */
let whose: string | undefined;
/** Whether it's theirs. Nobody's given what was somebody else's, whichever way it got here. */
export const mine = (m: Pick<Minded, 'account'>): boolean => !m.account || !whose || m.account === whose;
export const account = (): string | undefined => whose;
export const put = (it: Minded): void => { if (!mine(it)) return; const m = marked(whose && !it.account ? { ...it, account: whose } : it), all = every(); lay(all.some((x) => x.id === m.id) ? all.map((x) => x.id === m.id ? m : x) : [...all, m]); };
export const patch = (id: string, p: Partial<Minded>): void => { if (at(id)) lay(every().map((m) => m.id === id ? marked({ ...m, ...p }) : m)); };
/** It's being tried out on a made-up life (../trial/start.ts), which has the model to itself: InFlite offers nothing meanwhile. */
export const trying = signal(false);
const MOST = 40, ALL = 200;
/** What's from long ago in one sitting is only what was asked and what came of it by its title, so that an open page doesn't fill up. What waits stays whole, and so does what's being done. */
export const trim = (): void => { const all = minded.peek(); if (all.length <= MOST) return; const old = all.length - MOST, light = (m: Minded): Minded => m.change && m.state === 'made' || m.state === 'busy' || m.state === 'look' || m.first || !m.finds.length && !m.facts && !m.picture && !m.once && !m.reply?.blocks.length ? m : (({ facts: _, picture: __, change: ___, once: ____, ...x }) => ({ ...x, finds: [], ...(x.reply ? { reply: { ...x.reply, blocks: [], next: [] } } : {}) }))(m); minded.value = all.map((m, i) => i < old ? light(m) : m).filter((m, i) => i >= all.length - ALL || !!m.change && m.state === 'made'); };
/** What's waiting to be kept, and whose it is, however much has been said since. */
export const waitingIn = (all: readonly Minded[]): (Minded & { change: Change }) | undefined => { const m = waitsIn(all), first = all.findLast((x) => x.first); /* (one InFlite offered is only among these once it's been opened, and then it's the last) */ return (first && first === all.findLast((x) => !x.heard) && first.change && first.state === 'made' ? first : m) as (Minded & { change: Change }) | undefined; };
export const waiting = computed(() => waitingIn(minded.value));
export const clear = (): void => { away = []; minded.value = []; };

/* ---- one person's ---- */
const leaving = new Set<() => void>();
/** What else there is to stop or forget when they go. */
export const whenOut = (f: () => void): void => { leaving.add(f); };
function gone(): void { clear(); whose = undefined; for (const f of leaving) f(); }
/** Listens from the moment there's anything of this here at all, and not from the first thing that's asked: what InFlite offers by itself is here before that. */
export function follow(d: { state: ReadonlySignal<string>; me: ReadonlySignal<{ account: string } | null> }): void { d.me.subscribe((m) => { if (!m || m.account === whose) return; if (whose) gone(); whose = m.account; }); d.state.subscribe((s) => { if (s === 'out') gone(); }); }
void load.quietly(() => import('../../../data.ts')).then(follow).catch(() => { /* there's no page round it, as in a test */ });
