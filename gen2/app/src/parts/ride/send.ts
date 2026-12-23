// The queue in ../rides.ts, joined to this page: its store, its tabs, and saying what came of it.
import { say } from '@inflite/ui';
import { call, items, me, online, refresh, whose } from '../../data.ts';
import { go } from '../../router.ts';
import { rideQueue, saidAfter, saving, type Note } from '../rides.ts';
import { openRides, ridesHere } from './db.ts';

const queues = new Map<string, Promise<unknown>>(), channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('inflite2-rides') : null;
export const queue = rideQueue({
  open: openRides, any: async () => (await ridesHere()).length > 0, call, me, whose, online, saving, reachable: () => navigator.onLine !== false, now: Date.now, later: (f, ms) => { const t = setTimeout(f, ms); return () => clearTimeout(t); },
  // (one at a time across tabs; where a browser hasn't got that, in this one)
  lock: <T>(name: string, f: () => Promise<T>): Promise<T> => { if (navigator.locks) return navigator.locks.request(name, f) as Promise<T>; const mine = (queues.get(name) ?? Promise.resolve()).then(f, f); queues.set(name, mine.catch(() => {})); return mine; },
  tabs: { post: (n) => channel?.postMessage(n), hear: (f) => channel?.addEventListener('message', (e: MessageEvent<Note>) => f(e.data)) },
  done(d) { const s = saidAfter(d); if (d.landed.length) { void items.fetch(); void refresh((_, service) => service === 'core'); } if (s) say(s.say, () => go(s.to), s.label); },
});
// (in a window that forgets everything when it's closed, closing it is what would lose a ride)
const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); };
saving.subscribe((all) => { if (!all.length) removeEventListener('beforeunload', stay); else void openRides().then((db) => { if (!db.lasting && saving.peek().length) addEventListener('beforeunload', stay); }); });
