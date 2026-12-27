// The places someone kept in the first generation's Weather without signing in, and how any that are only on this device come to be an account's.
// Weather draws it (parts/weather/brought.tsx). An address kept by the old Weather's own site hands its places over after the #, which no server is sent.
import { signal } from '@preact/signals';
import type { Item, NewItem } from '@inflite/contract';
import { idFor } from './read.ts';
import { alike, same, spotsIn, without, type Spot } from './spots.ts';
import { notes, type Notes } from './state.ts';
export { spotsIn, type Spot } from './spots.ts';

/** What the first generation left. Empty until it's been looked for. */
export const spots = signal<Spot[]>([]);
/** The ones handed over in an address: `#places=` and up to 4 KB of base64url JSON. */
export function handed(hash: string): Spot[] { const s = /^#places=([\w-]{1,4096})$/.exec(hash)?.[1]; if (!s) return []; try { return spotsIn(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))))); } catch { return []; } }
/** What this browser's small store has of them. When an account was keeping them they're that person's, and come with their Weather. */
export function ownerless(): Spot[] { try { return JSON.parse(localStorage.getItem('wx:acct') ?? 'null') ? [] : spotsIn(JSON.parse(localStorage.getItem('wx:places') ?? '[]')); } catch { return []; } }
/** Those an account was keeping in this browser. At Weather's own address they're shown with nobody signed in, as they were there. They're that person's, so they're never offered to, added for or cleared by anyone else. */
export function theirs(): Spot[] { try { return JSON.parse(localStorage.getItem('wx:acct') ?? 'null') ? spotsIn(JSON.parse(localStorage.getItem('wx:places') ?? '[]')) : []; } catch { return []; } }
/** Those of `ownerless` that nobody has yet. (`places said`: an earlier release was answered for all of them) */
export async function left(n: Notes = notes): Promise<Spot[]> { return await n.get('places said') ? [] : without(ownerless(), await n.get<Spot[]>('places gone') ?? []); }
/** Looks, here and in the address, which it's taken out of once it's written down. */
export async function offer(n: Notes = notes): Promise<void> {
  const by = handed(location.hash), had = await n.get<Spot[]>('places') ?? [], all = by.length ? spotsIn([...had, ...by]) : had; if (by.length) await n.set('places', all);
  if (location.hash.startsWith('#places=')) history.replaceState(history.state, '', location.pathname + location.search); spots.value = spotsIn([...all, ...await left(n)]);
}
/** These are kept somewhere else now: by an account, or by this Weather on this device. */
export async function letGo(some: Spot[], n: Notes = notes): Promise<void> {
  spots.value = without(spots.value, some); const had = await n.get<Spot[]>('places') ?? [], stay = without(had, some), old = await left(n), gone = old.filter((s) => some.some((x) => alike(s, x))); if (stay.length < had.length) await n.set('places', stay);
  if (gone.length) await n.set('places gone', [...await n.get<Spot[]>('places gone') ?? [], ...gone]);
}

/* ---- from this device to an account ---- */
type Place = Extract<Item, { type: 'place' }>;
/** Whoever's signed in, as this needs them. */
export interface Account {
  who: string;
  /** what InFlite says they have now, all of it. Null when it can't be asked, or something about a place hasn't been sent yet */
  there(): Promise<{ places: Item[]; home: Spot | null } | null>;
  /** the same as this device has it, what hasn't been sent in it */
  here(): Promise<{ places: Item[]; home: Spot | null }>;
  /** gives what InFlite has for it, or null once it's written down here to be sent */
  make(p: Extract<NewItem, { type: 'place' }>): Promise<Item | null>;
  save(id: string): Promise<unknown>; /** false: it isn't in the Bin any more */ restore(id: string): Promise<boolean>;
  /** what they asked to have, by its id, and when, until InFlite has said it does. It goes with the rest of what's theirs here */
  asked(): Promise<Record<string, number>>; ask(all: Record<string, number>): Promise<void>;
}
/** An id is made from the place and whose it is, so that twice is once. `after`: the one that was removed for good, or that's another place now. */
export const idOf = (who: string, s: Spot, after?: string) => idFor('plc', who, s.name, String(s.lat), String(s.lon), ...after ? [after] : []);
/** Whether this one of theirs is that place: by the same square and name; or by the id made from it, when it's been moved or renamed since, though not both. */
const isIt = (i: Item, s: Spot, id: string): i is Place => { if (i.type !== 'place') return false; const t = { name: i.title, lat: i.data.lat, lon: i.data.lon }; return alike(t, s) || i.id === id && (same(t, s) || alike({ ...t, lat: s.lat, lon: s.lon }, s)); };
const FAR = 50;
/** Makes a place one of theirs. One they've had comes back as they left it, off their places or in the Bin, and they've just asked for it; one they removed for good is made afresh. False: InFlite hasn't said so yet; or it was removed, or taken off their places, since `asked`, and stays so. */
async function arrive(s: Spot, a: Account, asked = Infinity): Promise<{ id: string; there: boolean }> {
  let id = await idOf(a.who, s);
  for (let n = 0; n < FAR; n++, id = await idOf(a.who, s, id)) {
    const i = await a.make({ id, type: 'place', title: s.name, data: { lat: s.lat, lon: s.lon, saved: true } }); if (!i) return { id, there: false }; const since = Date.parse(i.deleted ?? i.updated) > asked; if (i.deleted && since) break; if (!isIt(i, s, id)) continue; if (!i.data.saved && since) break;
    if (i.deleted && !await a.restore(id)) continue; if (!i.data.saved) await a.save(id); return { id, there: true };
  }
  return { id, there: false };
}
/** Adds these, as they've asked, and gives their ids. */
export async function add(all: Spot[], a: Account): Promise<string[]> {
  const ids = await Promise.all(all.map((s) => idOf(a.who, s))), now = Date.now(); await a.ask({ ...await a.asked(), ...Object.fromEntries(ids.map((id) => [id, now])) });
  const got = await Promise.allSettled(all.map((s) => arrive(s, a))), later = ids.filter((_, i) => { const x = got[i]!; return x.status === 'fulfilled' && !x.value.there; }); await a.ask(Object.fromEntries(Object.entries(await a.asked()).filter(([id]) => !ids.includes(id) || later.includes(id))));
  return got.map((x) => { if (x.status === 'rejected') throw x.reason; return x.value.id; });
}
/** What of this device's places to offer them: those they haven't got, and haven't said aren't theirs. One is let go of here only when it's in what InFlite has just said they have, and isn't one of `back`: those they've added and undone, which InFlite may not have heard yet; and what was asked for with no connection, and couldn't simply be made, is seen to. */
export async function settle(all: Spot[], not: string[], a: Account, go: (some: Spot[]) => unknown, back: () => string[] = () => []): Promise<Spot[]> {
  const id = new Map(await Promise.all(all.map(async (s) => [s, await idOf(a.who, s)] as const))), some = all.filter((s) => !not.includes(id.get(s)!)); if (!some.length) return [];
  const has = (t: { places: Item[]; home: Spot | null }) => (s: Spot) => !!t.home && alike(t.home, s) || t.places.some((i) => i.owner === a.who && !i.deleted && isIt(i, s, id.get(s)!) && !!i.data.saved);
  const asked = await a.asked(), any = !!Object.keys(asked).length; let t = await a.there(); const due = t ? some.filter((s) => asked[id.get(s)!] && !back().includes(id.get(s)!) && !has(t!)(s)) : [];
  // (once: what goes wrong with one leaves it here, to be offered)
  if (due.length) { await a.ask({}); await Promise.all(due.map((s) => arrive(s, a, asked[id.get(s)!]).catch(() => {}))); t = await a.there(); }
  // (with nothing waited for since it was said, or they might have undone it)
  if (t) { const undone = back(), there = some.filter(has(t)).filter((s) => !undone.includes(id.get(s)!)); if (there.length) await go(there); if (any && !due.length) await a.ask({}); } const had = has(t ?? await a.here()); return some.filter((s) => !had(s));
}
