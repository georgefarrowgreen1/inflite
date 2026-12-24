// A race's pacing that was kept with no connection, on this device until InFlite has it. It goes whenever this has been loaded and there's a connection,
// whatever's on the screen: the shell looks for it wherever InFlite is opened, and it's sent before signing out. race-reads.ts shows it.
import { effect, signal } from '@preact/signals';
import type { Race, SendBody } from '@inflite/contract'; import { say } from '@inflite/ui';
import { call, failed, kept, lock, me, online, onFlush, refresh, same } from '../../data.ts'; import { paceKept } from './race.ts';

type Body = SendBody<'races.set'>; export type Said = Omit<Body, 'revision' | 'plan'>;
export const saidOf = ({ id: _, revision: __, item: ___, plan: ____, ...r }: Race): Said => r;
/** Races are asked for again. */
export const again = () => { void refresh((_, service) => service === 'core'); };
export interface Held { plan: unknown; bike?: string; target?: number; at: string }
export type All = Record<string, Held>;
// (`draft:` is what's counted before signing out, and what stays for them when a sign-in runs out: packages/client/src/store.ts)
const NAME = 'draft:pacing', REFUSED = ['bad_request', 'too_big', 'cannot', 'not_allowed'], /** it may well go in a minute */ LATER = ['busy', 'slow_down', 'source_down', 'broken'];
/** What's waiting on this device, by the race it's for, and whose it is. Null until it's been looked for. */
export const waiting = signal<{ of: string; all: All } | null>(null);
const going = new Map<string, Promise<void>>(), /** asked for again while they were on their way */ more = new Set<string>(), who = () => me.peek()?.account ?? '';
/** One at a time, whichever tab it's in. */
export const held = (change?: (all: All) => void) => lock('inflite:pacing', async () => { const of = who(), all = { ...await kept.get<All>(NAME) }; if (of !== who()) return; if (change) { change(all); await kept.set(NAME, Object.keys(all).length ? all : undefined); } waiting.value = { of, all }; });
/** …but not one that was kept since. */
export const drop = (id: string, at: string) => held((all) => { if (all[id] && all[id].at <= at) delete all[id]; });
/** Put with the race as InFlite has it this moment, since what's kept with it is all that this changes. `now`: they've just asked for it, so it's kept whatever's there. */
export async function send(id: string, h: Held, now = false): Promise<void> {
  for (let turn = 0, { bike } = h; ; turn++) {
    const { race } = await call('races.get', { params: { id } }), was = paceKept(race.plan); if (!now && was && was.at > h.at) return;
    try { await call('races.set', { params: { id }, body: { ...saidOf(race), bike, target: h.target, revision: race.revision, plan: h.plan } }); again(); return; }
    // (somebody changed the race in that moment, or the bike's gone since)
    catch (e) { const { code, field } = failed(e); if (turn > 1 || code !== 'changed_elsewhere' && field !== 'bike') throw e; if (field === 'bike') bike = race.bike; }
  }
}
let timer: ReturnType<typeof setTimeout> | undefined;
async function sendOne(of: string, id: string, h: Held): Promise<void> {
  // (somebody else may be signed in by now, in another tab: theirs isn't the race to change)
  if (who() !== of || !await same()) return;
  // (a race that's gone has no need of one; what InFlite won't take is said; and anything else is tried again)
  try { await send(id, h); } catch (e) {
    const { code, message, field } = failed(e); if (who() !== of) return;
    if (field !== 'leaving' && REFUSED.includes(code)) say(`Your pacing couldn’t be kept. ${message}`); else if (code !== 'not_found') { if (LATER.includes(code)) { clearTimeout(timer); timer = setTimeout(() => { void sendAll(); }, 60e3); } return; }
  }
  await drop(id, h.at);
}
/** One at a time for each race. One that's on its way is looked at again after, if it's asked for meanwhile: InFlite may have been too busy for it, or another kept since. */
function sendIt(of: string, id: string, h: Held): Promise<void> {
  const k = `${of} ${id}`; let on = going.get(k); if (on) { more.add(k); return on; }
  going.set(k, on = sendOne(of, id, h).catch(() => {}).then(async () => {
    going.delete(k); if (!more.delete(k) || !online.peek()) return; await held(); const now = waiting.peek(), left = now?.of === of ? now.all[id] : undefined; if (left) return sendIt(of, id, left);
  }).catch(() => {})); return on;
}
/** Everything that's waiting. It's done once each has gone, or won't for now. */
export async function sendAll(): Promise<void> {
  if (!who() || !online.peek()) return; await held(); const now = waiting.peek(); if (!now || now.of !== who()) return;
  await Promise.all(Object.entries(now.all).map(([id, h]) => sendIt(now.of, id, h)));
}
/** It's to be looked for again: somebody else may be here now. Nothing's there when it can't be read. */
const open = () => { const of = who(); return held().catch(() => { if (of === who()) waiting.value = { of, all: {} }; }); };

let whose: string | undefined;
effect(() => { const now = me.value?.account, on = online.value; if (now !== whose) { whose = now; if (now) void open(); } if (now && on) void sendAll().catch(() => {}); });
onFlush(sendAll);
