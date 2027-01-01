// What's kept here that needn't be asked for again. InFlite counts what changes for somebody, by its kind, and says the counts as the live stream opens (hello)
// and with each change (mark). Everything is written down with a number that only goes up, the turn: each kind, and each type of thing, has the turn it last
// moved at, and each answer the one there was just before it was asked for. An answer is good until something it's made from has a higher one, or its time runs out.
// Clocks aren't gone by: two devices' never agree. Whenever there's a doubt, whatever it is, InFlite is asked, as it is where there are no counts at all.
import type { Item, ItemType, LiveNote, Marked, Marks, RouteName, Service } from '@inflite/contract';
import { factOf } from './call.ts'; import type { Write } from './db.ts'; import type { Rest } from './later.ts'; import { CORE, leaves, type Entry, type Kept, type Kind } from './store.ts';

/* ---- what each answer is made from ---- */
type From = Marked | `item:${ItemType}` | /** every type of thing */ 'any' | 'any but place';
/** How many minutes it's good for at the most, what it's made from, and whether it says anything that goes by the day it is where they live. */
interface Good { mins: number; from: readonly From[]; day?: true }
const MAIL: Good = { mins: 10, from: ['mail', 'account'], day: true }, FIT: Good = { mins: 30, from: ['fitness', 'core', 'account', 'item:activity', 'item:event', 'item:document'], day: true }, THINGS: Good = { mins: 30, from: ['core', 'account', 'any'] };
/** Any route that isn't here is asked for as it always was: who has access, signing in, keys, prices, the weather, and whatever nobody says has changed. tests/e2e/says.test.ts proves the rest. */
const GOOD: Partial<Record<RouteName, Good>> = {
  'day.get': { mins: 10, from: ['core', 'account', 'any'], day: true }, 'mail.list': MAIL, 'mail.thread': MAIL, 'mail.addresses': MAIL,
  'people.get': { mins: 30, from: ['core', 'account', 'photos', 'mail', 'any'], day: true }, 'items.get': THINGS, 'bin.list': THINGS, 'journal.list': { mins: 30, from: ['core', 'account', 'fitness', 'any'] }, 'files.room': { mins: 30, from: ['core', 'item:document'] },
  'plan.get': FIT, 'workouts.list': FIT, 'session.get': FIT, 'season.get': FIT, 'astra.home': { mins: 30, from: ['astra', 'fitness', 'account', 'core', 'item:person'] }, 'connections.list': { mins: 30, from: ['connections', 'account'] },
  // (who's next with whom goes by the time, and nothing's written when a coffee's over)
  'people.list': { mins: 30, from: ['core', 'account', 'photos', 'any but place'], day: true }, 'library.get': { mins: 360, from: ['core', 'item:document', 'item:trip', 'item:task'], day: true },
  'spaces.list': { mins: 360, from: ['core', 'account'] }, 'photo.list': { mins: 360, from: ['photos', 'core'] }, 'rules.list': { mins: 360, from: ['account'] }, 'weather.choices': { mins: 360, from: ['account', 'core', 'item:place'] },
};
/** What an answer's made from; undefined for one that's always asked for. `older`: they still have the older InFlite, which says nothing of what changes there. */
export function goodFor(name: RouteName, ask: object, older = false): Good | undefined {
  const { q, friends, type } = ((ask as { query?: Record<string, unknown> }).query ?? {}) as { q?: string; friends?: string; type?: ItemType };
  // (what somebody typed is always asked for, and so are bytes, and People when it's Chat that says somebody's new)
  if (q || friends || factOf(name).raw || older && name.startsWith('mail.')) return;
  if (name === 'items.list') return { mins: 360, from: ['core', type ? `item:${type}` : 'any'] };
  const is = GOOD[name] ?? (name.startsWith('fitness.') ? FIT : undefined); return is && older && name === 'people.list' ? { ...is, mins: 10 } : is;
}
/** Which of them somebody has to be shown again when a thing of no known type has gone: all of them. */
export const EVERY = 'item:*';
type Moved = Record<string, number>;
/** The turn at which any of these last moved: 0 when none has. */
export const newest = (moved: Moved, from: readonly From[]): number => Math.max(0, ...Object.entries(moved).flatMap(([k, n]) => from.some((f) => f === k || (f.startsWith('any') ? k.startsWith('item:') && (f === 'any' || k !== 'item:place') : k === EVERY && f.startsWith('item:'))) ? [n] : []));
/** False for one with a part missing, or a forecast from before because a newer couldn't be had: it's asked for again, as it may be there by now. */
export const whole = (raw: unknown): boolean => { const r = raw as { missing?: unknown[]; days?: { weather?: { old?: string } | null }[] } | null; return !r?.missing?.length && !(Array.isArray(r?.days) && r.days.some((d) => d.weather?.old)); };
const dayIn = (zone: string, t: number) => new Date(t).toLocaleDateString('en-GB', { timeZone: zone });

/* ---- what a change is about, where there are no counts ---- */
const about: Record<Kind, (n: RouteName, s: Service) => boolean> = { items: (_, s) => s === 'core', mail: (n, s) => s === 'mail' || n === 'people.get', connections: (n, s) => s === 'live' && n !== 'notices.older' || n === 'access.list', account: (n, s) => s === 'identity' || /^(weather\.(choices|more)|mail\.people|chat\.reports|notices\.older|jobs\.list|likes\.(get|waiting))$/.test(n), chat: () => false, photos: (n) => n === 'photo.list',
  fitness: (n) => /^(fitness|session|workouts|goals|races|gear|share)\./.test(n) || n === 'plan.get', astra: (n) => n.startsWith('astra.'), /* (it comes with a note that says which) */ gone: () => false };

/* ---- whether this device has heard of everything ---- */
const SECOND = 1000, MIN = 60 * SECOND;
type Hello = Extract<LiveNote, { t: 'hello' }>; type Change = Extract<LiveNote, { t: 'changed' }>;
/** `pull`: brings this device's things up to date. True once it's reached the last page. */
export function trust({ d, entries, me, account, life, later, write, check, refresh, catchUp, sending }: Rest, pull: () => Promise<boolean>) {
  const now = d.now ?? Date.now, get = <T>(k: string) => d.db.get<T>('meta', k);
  /** The stream that everything's been heard on since its hello, and whose it was; 0 when it can't be said that it has. */
  let caught = 0, whose = life();
  /** The stream the last hello with counts came on; how many tries there have been at catching up; changes being looked into; changes heard; until when it's worth waiting to be caught up; when a change was last heard, and who's here last said. */
  let on = 0, tries = 0, busy = 0, heard = 0, hope = now() + 1.5 * SECOND, said = 0, seen = now();
  /** What a hello said that isn't written down yet, and the kinds that changes since were about, each with its count where it had one. They stay till they are. */
  let hers: Marks | undefined; const due = new Map<Marked, number | undefined>();
  /** Something isn't theirs to see any more that no sync finds, and what's been copied elsewhere hasn't been taken back yet: that waits until each answer it may be in is known to be from before. */
  let gone = false;
  /** The last hello had no counts, so there's nothing to wait for: whatever's wanted is asked for at once. */
  let mute = false;
  me.subscribe(() => { seen = now(); });
  const waits = new Set<() => void>(), hears = new Set<() => void>(), free = (all = waits) => { const go = [...all]; all.clear(); for (const f of go) f(); };
  /** True if it came to something, false if that was as long as it's worth waiting. */
  const until = (all: Set<() => void>, ms: number) => new Promise<boolean>((ok) => { all.add(() => ok(true)); later(() => ok(false), ms); });
  const up = () => !!caught && whose === life() && d.alive?.() === caught && !hers && !due.size, is = () => up() && !busy;
  /** How long ago that was. With the clock put back since, it can't be said, so it's taken as long ago. */
  const ago = (t: number) => { const ms = now() - t; return ms < 0 ? Infinity : ms; };
  /** Whether it's caught up, once that's settled when it's about to be. Something heard meanwhile is looked into first: that's no reason to ask for everything. */
  async function proved(): Promise<boolean> {
    const from = now(); for (let i = 0; i < 20 && !is(); i++) { const t = now(), left = Math.max(hope, caught && whose === life() && d.alive?.() === caught ? from + 1.5 * SECOND : 0) - t; if (!d.alive || d.reachable?.() === false || left <= 0) return false; if (!await until(waits, Math.min(left, 2 * SECOND))) break; }
    return is();
  }

  /* ---- what's written down ---- */
  /** What to write for these having moved. Only with the lock on 'inflite:queue', as all of it is read, and written together. */
  async function moves(kinds: Iterable<string>): Promise<Write[]> {
    const all = [...kinds]; if (!all.length) return [];
    // (it begins at the time, so that it's past any there was before if the browser clears what's kept under an open page)
    const [turn, moved] = await Promise.all([get<number>('turn'), get<Moved>('moved')]), n = turn ? turn + 1 : now();
    return [{ in: 'meta', key: 'turn', put: n }, { in: 'meta', key: 'moved', put: { ...moved, ...Object.fromEntries(all.map((k) => [k, n])) } }];
  }
  async function noted(mine: number): Promise<void> {
    if (!hers && !due.size) return;
    await d.lock('inflite:queue', async () => {
      const at = hers, some = new Map(due), had = await get<Marks>('marks'), all = new Set<string>(), next = { ...had, ...at } as Marks;
      if (at) for (const [k, n] of Object.entries(at)) if (k !== 'born' && (!had || had.born !== at.born || had[k as Marked] !== n)) all.add(k); if (at && had?.born !== at.born) all.add(EVERY);
      // (another tab may have written it already: then it's moved once, for them both)
      for (const [k, n] of some) if (n === undefined || !(next[k] >= n)) { all.add(k); if (n !== undefined) next[k] = n; }
      await write([...next.born ? [{ in: 'meta', key: 'marks', put: next } as const] : [], ...await moves(all)], mine);
      // (with no counts from before, nothing's known to have)
      if (had && all.has('gone')) { gone = true; await letGo(mine, true); }
      if (hers === at) hers = undefined; for (const [k, n] of some) if (due.get(k) === n) due.delete(k);
    });
  }
  /** Writes down what's moved, and gets the things that have. True: all of it's done. */
  async function done(mine: number, things: boolean): Promise<boolean> { busy++; try { await noted(mine); return (!things || await pull()) && mine === life(); } catch { return false; } finally { busy--; } }

  /* ---- one answer ---- */
  interface Here { who?: string; turn?: number; moved: Moved }
  const here = async (): Promise<Here> => { const [who, turn, moved] = await Promise.all([get<string>('account'), get<number>('turn'), get<Moved>('moved')]); return { who, turn, moved: moved ?? {} }; };
  const goodOf = (e: Entry) => goodFor(e.name, e.ask, me.peek()?.has.gen1);
  function fits(e: Entry, g: Good, { who, turn = 0, moved }: Here): boolean {
    const t = now(), age = t - e.at.peek(), zone = me.peek()?.zone; if (e.turn === undefined || e.turn < 0 || e.turn > turn || e.raw.peek() === undefined || e.error.peek() || who !== account()) return false;
    try { if (age < 0 || age >= g.mins * MIN || newest(moved, g.from) > e.turn || !whole(e.raw.peek()) || g.day && (!zone || dayIn(zone, e.at.peek()) !== dayIn(zone, t))) return false; } catch { return false; }
    e.old.value = false; e.sure = t; return true;
  }
  /** Whether this answer needn't be asked for, as somebody comes to look at it. */
  async function good(e: Entry): Promise<boolean> {
    // (with no counts kept there's nothing to hold it against, whatever the stream comes to say: an InFlite that says none is asked at once, as it always was)
    if (!is() && !await get('marks').catch(() => 0)) return false; if (!await proved()) return false; const g = goodOf(e); if (!g || !fits(e, g, await here()) || !is()) return false;
    // (nothing else may be asked for all this while, and it's by asking that a device that's been taken away finds out)
    if (ago(seen) > MIN) void check(); return true;
  }
  /** Asks again for what's on the screen and isn't good any more. `stream`: a new one, so anything may have changed that isn't counted. `same`: that isn't so. Otherwise only what these kinds are about. */
  async function renew(on: 'stream' | 'same' | Kind[]): Promise<void> {
    const h = await here(), want = new Set<Entry>(), lost = gone; gone = false;
    for (const e of entries.values()) {
      // (one that's on its way is only asked for again if something has moved since it was)
      const g = goodOf(e), turn = e.load ? e.asked ?? Infinity : e.turn, moved = g && turn !== undefined ? newest(h.moved, g.from) > turn : undefined, { service } = factOf(e.name);
      // (and one that was looked at lately is only marked, so that it's asked for when it's next looked at, however young it still is. One that's on its way may have been asked for before this stream could say anything: should it fail, it's asked for once more, as it would be on a page that's only now opened)
      if (Array.isArray(on) ? moved ?? on.some((k) => about[k]?.(e.name, service)) : g ? e.load ? moved : (e.users || e.raw.peek() !== undefined) && !fits(e, g, h) : on === 'stream') want.add(e); else if (on === 'stream' && e.load) e.twice = true;
    }
    const asked = refresh((_, __, e) => want.has(e)); if (lost) takeBack((e) => want.has(e)); free(); await asked;
  }

  /** What's been copied elsewhere is taken back, and is only made again from answers that have been asked for since. */
  function takeBack(from: (e: Entry) => boolean): void { for (const [key, e] of entries) if (from(e)) { e.old.value = true; if (!e.users) entries.delete(key); } for (const f of [...leaves]) f(); }
  /** The answers written down that may still tell of it go, so that nothing opens on them with no connection. `counted`: what's moved is written down, so one that has nothing to do with it is known. */
  async function letGo(mine: number, counted = false): Promise<void> {
    const { moved } = await here(); await write((await d.db.all<Kept>('answers')).flatMap(([key, k]): Write[] => { const g = goodFor(k.name, k.ask); return !CORE.includes(factOf(k.name).service) || counted && g && k.turn !== undefined && newest(moved, g.from) <= k.turn ? [] : [{ in: 'answers', key }]; }), mine);
  }

  /* ---- the stream ---- */
  /** One try at catching up. It's all been heard, and only what's moved is asked for; or it hasn't, and it's tried again before long. A sync that failed isn't one that found nothing: until one has reached the end, everything's asked for as it's looked at. */
  let trying: Promise<unknown> = Promise.resolve();
  function attempt(nth: number, mine: number, n = 0): Promise<void> { const is = caughtUp(nth, mine, n); trying = is.catch(() => {}); return is; }
  async function caughtUp(nth: number, mine: number, n: number): Promise<void> {
    const past = () => nth !== tries || mine !== life(), ok = d.alive?.() === on && await done(mine, true); if (past()) return free();
    hope = 0; if (ok) { caught = on; whose = mine; return renew('stream'); } free(); again(nth, mine, n);
  }
  function again(nth: number, mine: number, n = 0): void { later(() => { if (nth === tries && mine === life()) void attempt(nth, mine, n + 1).catch(() => {}); }, Math.min(MIN, 2 * SECOND * 2 ** n)); }
  /** The stream is open, and this is how things stand. */
  function hello(n: Hello): Promise<void> { const is = greeted(n); trying = is.catch(() => {}); return is; }
  async function greeted({ marks }: Hello): Promise<void> {
    const mine = life(), nth = ++tries; caught = on = 0; hers = undefined;
    // (an older InFlite, or one that's been told not to say: whoever's waiting asks)
    mute = !marks; if (!marks || !d.alive?.()) { hope = 0; free(); if (!marks) await write([{ in: 'meta', key: 'marks' }], mine).catch(() => {}); return; } on = d.alive(); hers = marks; const had = await get<Marks>('marks').catch(() => undefined);
    // (what they've chosen may have changed: how it looks, their units, or whether they're still leaving)
    if (had && had.account !== marks.account && mine === life()) void check(); await attempt(nth, mine);
  }
  /** Something changed, somewhere. Several in a moment are one look. */
  const kinds = new Set<Kind>(); let soon = false;
  function changed({ kind, seq, mark }: { kind: Kind; seq?: number; mark?: number }): void {
    if (kind === 'chat') return; kinds.add(kind); heard++; said = now(); free(hears);
    if (kind !== 'items') due.set(kind, mark); else if (seq === undefined) due.set('core', mark);
    if (soon) return; soon = true; busy++; const mine = life(); let n = 0;
    // (one that's most likely of this device's own making is looked into once that has its answer: what's asked for before that would only be asked for again)
    later(function go() { if (sending() && n++ < 10 && mine === life()) return later(go, 100); soon = false; busy--; const all = [...kinds]; kinds.clear(); if (mine !== life()) { due.clear(); return free(); } void heed(all, mine).catch(() => {}); }, 60);
  }
  async function heed(all: Kind[], mine: number): Promise<void> {
    const ok = await done(mine, all.includes('items')); if (mine !== life()) return free(); if (all.includes('account')) void check();
    // (heard while the hello's still being seen to: that asks for whatever this has moved as well)
    if (ok && on && !up()) await trying; if (mine !== life()) return free(); if (ok && up()) return renew(all); if (!ok && on) { caught = 0; again(++tries, mine); }
    const lost = all.includes('gone'); gone &&= !lost; if (lost) await letGo(life()).catch(() => {}); const is = (e: Entry) => all.some((k) => about[k]?.(e.name, factOf(e.name).service)); const asked = refresh((_, __, e) => is(e)); if (lost) takeBack(is); free(); await asked;
  }
  /** Back after being away, asleep or offline, or the stream's only now open: once that's proved, only what isn't good is asked for. If it isn't before long, anything may have changed. */
  let coming: { mine: number; is: Promise<void> } | undefined;
  function back(): Promise<void> {
    // (one that's still waiting from before they signed in comes to nothing, so it isn't this one)
    const mine = life(); if (is()) free(); if (coming?.mine === mine) return coming.is; hope = mute ? 0 : now() + 2 * SECOND;
    const me: typeof coming = coming = { mine, is: Promise.resolve().then(proved).then(async (yes) => { if (coming === me) coming = undefined; if (mine === life()) await (yes ? renew('same') : catchUp()); }) }; return me.is;
  }
  /** Somebody's here: their things are wanted, which the stream sees to as it opens. */
  let met = -1;
  async function first(): Promise<void> { if (met !== life()) { met = life(); hope = mute ? 0 : now() + 1.5 * SECOND; } else if (on && d.alive?.() === on) return; if (!await proved()) await pull(); }

  /* ---- this device's own changes ---- */
  /** What went from here by this device's own doing, and what each was: the sync only says that it's gone. */
  const went = new Map<string, ItemType>();
  const typeOf = (id: string, was?: Item | null): string => { const type = was?.type ?? went.get(id); return type ? `item:${type}` : id.startsWith('per_') ? 'item:person' : id.startsWith('plc_') ? 'item:place' : EVERY; };
  /** These have moved, whether or not anybody says so. */
  const move = (all: Iterable<string>, mine = life()): Promise<unknown> => d.lock('inflite:queue', async () => { if (mine === life()) await write(await moves(all), mine); });
  /** Something somebody did in InFlite that isn't a change to a thing here, like saying yes to a plan. What it changed is said by the stream, which is waited for: when it isn't, all of it is asked for. */
  async function echoed(): Promise<void> {
    const core = (_: RouteName, s: Service, e: Entry) => CORE.includes(s) && (e.turn = undefined, true); if (!up()) return void await refresh(core); const n = heard;
    // (those nothing's counted for are asked for whatever's heard, which may have been about something else: but not one that has been since this)
    const before = new Map([...entries.values()].map((e) => [e, { load: e.load, raw: e.raw.peek() }])), since = (e: Entry) => { const was = before.get(e); return !was || (e.load ? e.load !== was.load : !was.load && e.raw.peek() !== was.raw); };
    // (it may have been said before it was answered)
    if (ago(said) >= SECOND) await until(hears, 1.2 * SECOND);
    if (ago(said) >= SECOND && heard === n) { await move(['core', EVERY]).catch(() => {}); return void await refresh(core); }
    if (busy) await until(waits, 1.5 * SECOND);
    await refresh((_, s, e) => CORE.includes(s) && !goodOf(e) && !since(e));
  }
  return { good, hello, changed, back, first, echoed, moves, move, went, typeOf, /** another tab has brought these up to date */ heed: (all: Kind[]) => up() ? renew(all) : refresh((n, s) => all.some((k) => about[k]?.(n, s))) };
}
export type Trust = ReturnType<typeof trust>;
