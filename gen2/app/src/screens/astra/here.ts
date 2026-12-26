// Astra on this device, as its pages see it: ./kept.ts and ./adopt.ts joined to this page, for whoever's signed in. What's here is drawn at once and put in step with InFlite
// behind it, so nothing waits for a connection but somebody who's never been in Astra on this device: for a moment, in case it's only this device they're new to.
//
//   const here = useHere();   null until it's read, then what's paused, their career, and what's to be asked or said
import { useEffect, useState } from 'preact/hooks';
import { ridePreferences, type Favourite, type Setup } from '@inflite/astra/rules/identity.js';
import { rideIn, type Flat } from '@inflite/astra/rules/book.js';
import type { Paused } from '@inflite/astra';
import { answer, call, CallFailed, failed, kept as notes, load, lock, me, online, onLive } from '../../data.ts';
import { adopt, adoptRide, lengthOf, movedOf, seenMoved as movedSeen, type AdoptDeps } from './adopt.ts';
import { changed, GONE, onChanged, openMine, type Mine } from './db.ts';
import { files } from './files.ts';
import { GARAGE, KIT, RIDE, keeper, owed, routeOf, type GarageRow, type Keeper } from './kept.ts';

export interface HerePaused { /** ms */ start: number; name: string; /** one everyone has, or null for one of their own */ route: string | null; dir: 1 | -1; secs: number; metres: number; climb: number; /** how many more wait after it: one the older Astra paused */ others: number }
export interface HereGarage { setup: Setup | null; /** ms */ at: number | null }
export interface Here { paused: HerePaused | null; book: Flat; last: Favourite | null; favourites: Favourite[]; /** never ridden or set up here, or anywhere InFlite knows of */ fresh: boolean; /** a garage that's been changed on two devices */ asks: { here: HereGarage; theirs: HereGarage } | null; /** one line to show once */ moved: string | null }
export interface Own { mine: Mine; kept: Keeper }

/* ---- whose it is ---- */
const made = new Map<string, Promise<Own>>(), locks = navigator.locks as LockManager | undefined, lockOf = (account: string) => `fitness:ride:${account}`;
/** Whose things have been taken off this device: nothing's begun again for them until they're back. (Being signed out comes just after, and isn't that) */
let gone: string | null = null, last: string | null = null; me.subscribe((m) => { const is = m?.account ?? null; if (is && is !== last) { gone = null; made.clear(); } last = is; });
/** The engine holds it for as long as it's open. This never waits: it's told whether it was free. */
export const trying = async <T>(account: string, go: (free: boolean) => Promise<T>): Promise<T> => locks ? await locks.request(lockOf(account), { ifAvailable: true }, (l) => go(!!l)) as T : go(true);
const riding = async (account: string) => !!(await locks?.query())?.held?.some((l) => l.name === lockOf(account));
/** False once somebody else has signed in, or all of theirs has been taken off this device: not when a sign-in has only run out. */
export const theirs = (account: string): boolean => gone !== account && (me.peek()?.account ?? account) === account;
/** Their part of what's kept here, and what keeps it in step. Refused once it's been taken away. */
export async function own(account: string): Promise<Own> {
  if (gone === account) throw new Error(GONE); const had = made.get(account);
  if (had) { const o = await had; if ((await o.mine.get<{ device: string }>(['here']))?.device === o.mine.device) return o; if (made.get(account) === had) { made.delete(account); gone = account; } throw new Error(GONE); }
  // (somebody else may sign in, here or in another tab, while something's on its way: nothing's asked or sent as them)
  const asking = (async (...a: Parameters<typeof call>) => { if (me.peek()?.account !== account) throw new CallFailed('signed_out'); return call(...a); }) as typeof call;
  const one = openMine(account).then((mine): Own => ({ mine, kept: keeper({ mine, call: asking, now: Date.now, riding: () => riding(account), changed: () => changed(account) }) })); made.set(account, one); one.catch(() => { if (made.get(account) === one) made.delete(account); }); return one;
}
/** It's been taken away: whoever's still drawing or riding it hears, in every tab. */
export function lost(account: string): void { made.delete(account); gone = account; changed(account); }

/* ---- in step ---- */
const going = new Map<string, Promise<void>>(), again = new Set<string>(), waits = new Map<string, number>();
/** What the older Astra left on this device, once, and everything that differs from InFlite's, both ways. What can't be done now is still owed. Asked for while it's being done,
 *  it's done once more: a ride may have been saved since it looked. */
export function freshen(account: string): Promise<void> {
  const had = going.get(account); if (had) { again.add(account); return had; } const go = (async () => { do {
    again.delete(account); const { mine, kept } = await own(account); await lock(`inflite:astra:${account}`, async () => {
      await kept.sync(); const { home, since } = await call('astra.home'); if (home !== 'here' || !since) return; const older = () => load.quietly(() => import('../../parts/fit/older.ts'));
      const deps: AdoptDeps = {
        mine, store: async () => (await older()).browserStore(), now: Date.now, paused: async (o) => (await older()).pausedRide(o), trying: (f) => trying(account, f),
        // (older.ts remembers whose it was once it's been asked)
        whose: async () => { const known = (await notes.get<{ id?: string }>('fit:older').catch(() => undefined))?.id; return known ?? call('left.look').then((r) => r.account, (e: unknown) => { if (failed(e).code === 'not_allowed') return null; throw e; }); },
      };
      if (await adopt(deps, since)) await kept.sync(); const was = waits.get(account) ?? 0, is = Number(await adoptRide(deps) === 'waiting'); waits.set(account, is); if (is !== was) changed(account);
    });
  } while (again.has(account)); })().finally(() => { going.delete(account); }); going.set(account, go); return go;
}

/** Two readings at least, or there's nothing to save: the engine only throws one like that away. */
const some = (p: Paused | undefined): boolean => lengthOf(p) > 1;
async function read(account: string): Promise<Here> {
  const { mine, kept } = await own(account), [p, book, likes, kit, row, moved] = await Promise.all([mine.get<Paused>(RIDE), kept.flat(), ridePreferences({ get: (k) => mine.get((k as string[]).slice(0, -1)) }, account), mine.get<Setup>(KIT), mine.get<GarageRow>(GARAGE), movedOf(mine)]);
  const world = p?.ride.world as { dir?: number; ascent?: number } | undefined, spot = ({ route, dir, name }: Favourite): Favourite => ({ route, dir, name });
  return {
    paused: p && some(p) ? { start: p.ride.start, name: p.name, route: routeOf(p), dir: world?.dir === -1 ? -1 : 1, secs: p.ride.s.t.at(-1) ?? 0, metres: p.ride.distance || 0, climb: Math.round(world?.ascent ?? 0), others: waits.get(account) ?? 0 } : null,
    book, last: likes.last && spot(likes.last), favourites: likes.favorites.map(spot), fresh: !p && !book.rides && !likes.onboarded && !likes.last && !kit, moved, asks: row?.asks ? { here: { setup: kit ?? null, at: row.at ?? null }, theirs: { setup: row.asks.body, at: row.asks.at ?? null } } : null,
  };
}
/** How long somebody who seems new here is waited for, in case InFlite knows them. */
const NEW = 4000;
export function useHere(): Here | null {
  const who = me.value?.account ?? null, [is, set] = useState<{ who: string; here: Here } | null>(null);
  useEffect(() => {
    if (!who) return; let on = true, sure = !online.peek(), n = 0;
    const look = () => { const mine = ++n; void read(who).then((here) => { if (on && mine === n && (sure || !here.fresh)) set({ who, here }); }, () => { /* it's been taken away, and so will this be */ }); };
    const go = () => { void freshen(who).catch(() => {}).then(() => { if (!on || sure) return; sure = true; look(); }); }, late = setTimeout(() => { if (!sure) { sure = true; look(); } }, NEW);
    let was = online.peek(); const offs = [onChanged((a) => { if (a === who) look(); }), onLive((note) => { if (note.t === 'changed' && note.kind === 'astra') go(); }), online.subscribe((yes) => { if (yes && !was) go(); was = yes; })];
    look(); if (was) go(); return () => { on = false; clearTimeout(late); for (const off of offs) off(); };
  }, [who]);
  return is && is.who === who ? is.here : null;
}

/* ---- what can be done from a page ---- */
const whose = (): string => { const who = me.peek()?.account; if (!who) throw new CallFailed('signed_out'); return who; }, BUSY = 'That ride’s open in another tab. Finish it or close it there first.';
/** With the ride that's paused, while nobody has it open. */
const withPaused = async (go: (o: Own, p: Paused, account: string) => Promise<void>) => { const account = whose(), o = await own(account); await trying(account, async (free) => { const p = await o.mine.get<Paused>(RIDE); if (!p) return; if (!free) throw new CallFailed('cannot', BUSY); await go(o, p, account); }); };
/** What's said of a ride of Astra's besides its file: which of everyone's roads, and how many metres of it. */
export const aboutRide = (p: Paused | undefined): { course?: string; ridden?: number } => { const course = p && routeOf(p); return course ? { course, ridden: Math.round(p.ride.world?.metres ?? p.ride.distance) } : {}; };
/** The paused ride, kept in Fitness as far as it got. It only leaves here once it's in the queue every ride goes by, and it's counted once however often this is tried. */
export const saveAsItIs = (): Promise<void> => withPaused(async ({ mine, kept }, p, account) => {
  const [{ rideOf }, { saveRide }] = await Promise.all([load.quietly(() => import('../../parts/fit/older.ts')), load.quietly(() => import('../../parts/rides.ts'))]); await saveRide({ ...await rideOf(p), by: 'astra', ...aboutRide(p), account });
  const book = await kept.flat(); await kept.book(book, rideIn(book, p.ride.world, new Date(p.ride.start)), p.ride.start); await mine.change([], () => [[RIDE, undefined]]); changed(account); void freshen(account).catch(() => {});
});
/** For good: ask first. */
export const throwAway = (): Promise<void> => withPaused(async ({ mine }, _, account) => { await mine.change([], () => [[RIDE, undefined]]); changed(account); void freshen(account).catch(() => {}); });
export const seenMoved = async (): Promise<void> => { const who = whose(); await movedSeen((await own(who)).mine); };
/** Which garage it's to be, of two that were both changed. With no connection it's kept here, and goes when there's one. */
export const chooseGarage = async (which: 'here' | 'theirs'): Promise<void> => { const { kept } = await own(whose()); try { await kept.choose(which); } catch (e) { if (!['offline', 'busy', 'slow_down'].includes(failed(e).code)) throw e; } };
/** Whether all of Astra's own files are on this device, so that it opens with no connection. */
export async function filesHere(): Promise<boolean> { if (!files || !('caches' in globalThis)) return false; return (await Promise.all(files.all.map((f) => caches.match(f, { cacheName: NAME })))).every(Boolean); }
/** public/sw.js's. */
const NAME = 'inflite2-astra';

/* ---- when they go (./left.ts) ---- */
/** What of theirs is only here: a paused ride, and what InFlite hasn't had. That's sent first, if it can be, for five seconds at most. */
export async function onlyHere(account: string): Promise<number> {
  const { mine, kept } = await own(account); if (await owed(mine.get) && online.peek() && me.peek()?.account === account) await Promise.race([kept.sync().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]);
  // (one that's being ridden, in another tab, has more in it than was last written down)
  const p = await mine.get<Paused>(RIDE); return await owed(mine.get) + Number(!!p && (some(p) || await riding(account)));
}
