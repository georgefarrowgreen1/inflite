// Numbers changed with no connection, on this device: what ./numbers-wait.ts needs of it. They go whenever this has been loaded and there's a
// connection, and are gone from here once someone signs out, which sends what it can first.
import { effect } from '@preact/signals';
import { say } from '@inflite/ui';
import { call, kept, lock, me, online, onFlush, refresh, same } from '../../data.ts';
import { nameOf, readNumber } from './numbers-said.ts'; import { waiter, type Held } from './numbers-wait.ts';

// (what nobody's had yet is counted by what begins so: it's asked about before signing out, and waits for whoever's signed out by something else)
const NAME = 'draft:fit-numbers', NOT_NOW = 'fit-numbers-not-now', ASKED = 'fit-numbers-asked';
export const numbers = waiter({
  who: () => me.peek()?.account, same,
  read: () => kept.get<Held[]>(NAME), write: (all) => kept.set(NAME, all), lock: (go) => lock('inflite:fit-numbers', go), online: () => online.peek(), later: (go, ms) => { setTimeout(go, ms); },
  call: ({ what, day, value }) => call('fitness.number.set', { params: { what, day }, body: { value } }), gone: () => { void refresh((_, service) => service === 'core'); }, refused: (h, why) => say(`${nameOf(h.what)} wasn’t changed. ${why.message}`),
});
/** What someone said not now to: the figure, or null when they haven't. */
export const notNow = { get: async (): Promise<number | null> => await kept.get<number>(NOT_NOW).catch(() => null) ?? null, set: (value: number | null) => kept.set(NOT_NOW, value ?? undefined).catch(() => {}) };
/** Whether they've answered the three first questions here, though they knew none of them: they aren't asked again. */
export const wasAsked = { get: async (): Promise<boolean> => !!await kept.get<boolean>(ASKED).catch(() => true), set: () => kept.set(ASKED, true).catch(() => {}) };
/** The first three, those of them they knew. */
export const keepFirst = async (v: { ftp: string; weight: string; max: string }, today: string): Promise<void> => { for (const w of ['ftp', 'weight', 'max'] as const) if (v[w].trim()) await numbers.put({ what: w, day: today, value: readNumber(w, v[w]) }); };
export const firstSaid = (any: boolean): string => any ? 'Kept. You can change them whenever they do' : 'InFlite works it out as you ride';

let who: string | undefined;
effect(() => { const now = me.value?.account, on = online.value; if (now !== who) { who = now; void numbers.open().catch(() => {}); } if (now && on) void numbers.send().catch(() => {}); });
onFlush(() => numbers.send());
