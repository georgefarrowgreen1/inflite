// The recorder. It runs outside any screen, so moving about InFlite changes nothing: it owns the clock, the place, the sensors, the lock
// that keeps another tab from steering, and what's on the disk, and says how the ride is once a second. ./machine.ts works the ride out,
// ./rows.ts keeps it, ./phone-source.ts is for one the iPhone app records, and ./here.ts joins all of it to the page. Nothing in recording,
// finishing or saving a ride asks for a connection, and nothing but the person ever ends one.
//
//   now.value          the ride that's on, as it is; null when there's none     done.value     one that's finished and not saved
//   other.value        one that's on in another tab, which can't be steered from here
//   look()             finds what there is here: called by itself when they sign in, and when the page is back
//   start(o) pause() carryOn() lap() finish()      save(said) throwAway() result(join) send()
// Whatever throws here is a CallFailed, whose message can be shown.
import { batch, computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { CallFailed, type Call } from '@inflite/client';
import type { RideNow, RideStep } from '../../native.ts';
import type { SaveRide } from '../rides.ts';
import { GONE, type Mark, type Reading, type Ride, type RideDb } from './db.ts';
import { reviewOf, rideName, sendNow, toSave, type Review, type Said } from './finish.ts';
import { machine, whole as worked, type Lap, type Machine, type RideSport } from './machine.ts';
import type { Place } from './page-source.ts';
import { ALOUD, UPDATE, wordsFor, type PhoneSource } from './phone-source.ts';
import { keeper, readingsOf, type Keeper } from './rows.ts';
import type { Sensors, Values } from './sensors.ts';
import { drop, lastOf, opener, roomFor, takeIn, theirs, tookIn, whole, type Key } from './store.ts';

/** What it's begun with. `lap`: one by itself each so many metres; for a run that's each kilometre unless it's null. `steps`: a workout's parts. `line`: a route, encoded, for the iPhone app. `aloud`: they want it said. */
export interface Start { sport: RideSport; indoor?: boolean; name?: string; session?: string; route?: string; gear?: string; steps?: RideStep[]; line?: string; lap?: number | null; aloud?: boolean; /** ill or hurt: indoors, never harder than the session asks */ easier?: boolean }
/** Which part of the workout it is by now. It goes by the time that counts, so a pause holds it. `left`: ms. */
export interface StepNow { n: number; of: number; is: RideStep; target: string; left: number; next: RideStep | null }
/** A ride as it is. Time is in ms, all less pauses; `quiet`: no signal, so the speed isn't known; `held`: readings that can't be put on the disk, and are tried again each 5 seconds. */
export interface Now extends Values {
  id: string; sport: RideSport; indoor: boolean; name: string; session?: string; route?: string; where: Ride['where']; state: Ride['state']; ms: number; moving: number; metres: number; climb: number; spd: number | null; acc: number | null; quiet: boolean; laps: readonly Lap[]; lap: Lap; step: StepNow | null; /** 0 to 1 */ battery: number | null; held: number;
  /** ms since it was paused */ paused?: number; /** ms: when it stopped being recorded, which nobody asked for. They choose: carry on, or finish */ cut?: number; /** that's more than a day ago, so it can only be finished */ late?: true; /** paused in the iPhone app, which has let go of location and the sensors until it's carried on */ rests?: true; /** the iPhone app has it, indoors: how hard it's been made, and how the trainer stands */ inside?: RideNow['inside'];
}
/** One that's on in another tab: how it was at `at`, for the line at the top. */
export interface Other { id: string; state: Ride['state']; ms: number; metres: number; at: number }
/** Something to say aloud, buzz for, or show in passing: `words` are ready. Only for one this page records: the iPhone app speaks for itself. */
export interface Heard { is: keyof typeof ALOUD | 'found' | 'lap' | 'soon'; words: string }
export type TabNote = { who: string } & ({ t: 'now'; ride: Other } | { t: 'gone'; id: string } | { t: 'ask' });
export interface RunDeps {
  open(): Promise<RideDb>; /** whether there's a store at all, without making one by looking */ any(): Promise<boolean>; key: Key; under: Key; me: ReadonlySignal<{ account: string; zone: string } | null>;
  /** the wall's, and one that only ever goes on. ms, both */ now(): number; ticks(): number; later(go: () => void, ms: number): () => void; every(go: () => void, ms: number): () => void;
  /** what lets go of it, or null when somebody has it */ lock(name: string): Promise<(() => void) | null>; tabs: { post(n: TabNote): void; hear(f: (n: TabNote) => void): void };
  place(d: { now(): number; steady(): number }): Place; sensors(d: { now(): number; heard(): void }): Sensors; /** null for a browser */ phone: PhoneSource | null; /** settles once the app has said what it can do; `sure`: and has been told again who's here */ ready?(sure?: boolean): Promise<unknown>;
  /** keeps the screen on, and gives what stops that; it throws when it's refused, and calls `lost` when it's over */ awake(lost: () => void): Promise<() => void>; power: ReadonlySignal<{ level: number; charging: boolean } | null>; hidden: ReadonlySignal<boolean>; leaving(f: () => void): void; /** bytes left for this page */ left(): Promise<number | null>; lasting(): void;
  id(account: string, started: number): Promise<string>; save(r: SaveRide): Promise<unknown>; call: Call; holding: Signal<string | null>; unit?(): 'km' | 'mi';
}
/** Milliseconds. `CAME`: with no place for so long, a sensor's kept by itself each `ALONE`, and with none only the time each `BARE`, written at once, so that a page that dies never loses more than five seconds. `NEWS`: another tab has said nothing for so long. */
const SILENT = 12_000, CAME = 3000, ALONE = 900, BARE = 4000, NEWS = 5000, /** back within this, it carries on by itself */ BACK = 60_000, LONGEST = 864e5, /** the iPhone app's readings, for the map */ FETCH = 5000, SPARING = 10_000;
const UNIT = { km: 1000, mi: 1609.344 }, sensed = (v: Values) => v.hr !== undefined || v.pwr !== undefined || v.cad !== undefined, no = (words: string, field?: string) => new CallFailed('cannot', words, { field });
const ELSEWHERE = { on: 'It’s recording in another tab. Go back to that one.', finished: 'Your last ride is open in another tab, and isn’t saved yet. Save it there first.' };
/** "180 to 200 watts", or what the workout says of it. */
export const targetOf = ({ watts, cue }: RideStep): string => { if (!watts) return cue ?? ''; const [a, b] = watts.map(Math.round) as [number, number]; return a === b ? `${a} watts` : `${a} to ${b} watts`; };
export function stepAt(steps: readonly RideStep[] | undefined, ms: number): StepNow | null { let left = ms; for (const [n, is] of (steps ?? []).entries()) { if (left < is.seconds * 1000) return { n, of: steps!.length, is, target: targetOf(is), left: is.seconds * 1000 - left, next: steps![n + 1] ?? null }; left -= is.seconds * 1000; } return null; }
/** One with nothing to put in a place loses the comma before it too. */
export const told = (is: keyof typeof ALOUD, parts: Record<string, string> = {}): string => Object.entries(parts).reduce((s, [k, v]) => (v ? s : s.replace(`, {${k}}`, '')).replace(`{${k}}`, v), ALOUD[is] as string);
/** When one was cut off: the page went, or the phone stopped the app, in the middle of it. A gap and a pause at the very same moment say so, as nothing else makes. */
export const cutOf = (marks: readonly Mark[]): number | undefined => { const [a, z] = [marks.at(-2), marks.at(-1)]; return a?.is === 'gap' && z?.is === 'pause' && a.at === z.at ? z.at : undefined; };

export type Recorder = ReturnType<typeof recorderOf>;
/** The ride that's on or over in this page. `m` is what it comes to so far. */
interface Going { ride: Ride; m: Machine; k: Keeper | null; cut?: number; missed?: number }
export function recorderOf(d: RunDeps) {
  const now = signal<Now | null>(null), done = signal<Review | null>(null), other = signal<Other | null>(null), waited = signal<number | null>(null), missed = signal<number | null>(null), sleepy = signal(false), stuck = signal<string | null>(null), sparing = signal(false), held = signal(0), beat = signal(0), hearers = new Set<(h: Heard) => void>();
  let who: string | null = null, going: Going | null = null, free: (() => void) | null = null, clock: (() => void) | null = null, letSleep: (() => void) | null = null, waking = 0, looking: Promise<void> | null = null, acting: Promise<unknown> = Promise.resolve(), owed: string | null = null, watching: (() => void) | null = null, toldAt = 0;
  // when a place last came at all, and one that counted, or it began or carried on; what's been said; and when the page was last seen
  // (`alone`: the last reading with no place in it)
  let came = 0, heard = 0, alone = 0, quiet = false, units = 0, step: number | null = null, low = false, soon = false, drawn = 0, fetched = 0, hid: number | null = null, pausedAt: number | null = null;
  const key = opener(d.key, d.under), unit = () => UNIT[d.unit?.() ?? 'km'];
  /** A clock that only goes on. The wall's may be put back, which would lose readings; the other may stop while a phone's asleep, and then it catches up. */
  let base = d.now() - d.ticks(); const steady = () => { const w = d.now(), t = base + d.ticks(); if (w - t > 2000) { base += w - t; return w; } return t; };
  const place = d.place({ now: d.now, steady }), beats = d.sensors({ now: steady, heard: () => { if (d.hidden.peek()) tick(); } });
  /** One thing at a time: what's pressed twice, or while a page is still finding a ride, waits for the first. */
  const inTurn = <T>(go: () => Promise<T>): Promise<T> => { const p = acting.then(go, go); acting = p.catch(() => {}); return p; };
  const say = (is: Heard['is'], words: string) => { for (const f of hearers) f({ is, words }); }, called = (g: Going) => g.ride.sport === 'run' ? 'run' : g.ride.sport === 'walk' ? 'walk' : 'ride';

  /* ---- how it is ---- */
  const upTo = (g: Going, at: number): Partial<Ride> => ({ seen: Math.round(at), metres: Math.round(g.m.metres), secs: Math.round(g.m.now(at).ms / 1000) });
  function draw(at = steady()): void {
    const g = going; if (!g || done.peek()) { now.value = null; return; } drawn = at; const { ride, m } = g, { id, sport, indoor, name, session, route, where, state } = ride, on = state === 'on', time = m.now(at), app = where === 'phone' ? theirRide(id) : null, level = d.power.peek()?.level ?? null;
    batch(() => {
      beat.value++; const lap = m.lap(at);
      now.value = {
        id, sport: sport as RideSport, indoor, name, ...(session ? { session } : {}), ...(route ? { route } : {}), where, state, ...(app ? { ms: app.ms, moving: app.moving, metres: app.metres, climb: app.climb, spd: on ? app.spd : null, acc: on ? app.acc : null, quiet: on && app.spd === null && !indoor, ...(app.inside ? { inside: app.inside } : {}), battery: app.battery, held: app.unkept ?? 0, hr: app.hr, pwr: app.pwr, cad: app.cad }
          : { ...time, metres: m.metres, climb: m.climb, spd: quiet ? null : m.speed(at), acc: on && !quiet ? m.acc : null, quiet: on && quiet && !indoor, battery: level, held: held.peek(), ...beats.values(at) }),
        laps: m.laps, lap: app ? { ms: Math.max(0, app.ms - m.laps.reduce((n, l) => n + l.ms, 0)), metres: Math.max(0, app.metres - m.laps.reduce((n, l) => n + l.metres, 0)) } : lap, step: stepAt(ride.steps, app?.ms ?? time.ms),
        ...(state === 'paused' ? { paused: Math.max(0, at - (g.cut ?? pausedAt ?? at)) } : {}), ...(g.cut === undefined || state !== 'paused' ? {} : { cut: g.cut, ...(at - g.cut > LONGEST ? { late: true as const } : {}) }), ...(app?.rests && state === 'paused' ? { rests: true as const } : {}),
      };
    }); spread(at);
  }
  const mine = (g: Going, at: number): Other => { const v = now.peek(); return { id: g.ride.id, state: g.ride.state, ms: v?.ms ?? g.m.now(at).ms, metres: v?.metres ?? g.m.metres, at: d.now() }; };
  function spread(at = steady()): void { const g = going; if (g && !done.peek()) d.tabs.post({ t: 'now', who: g.ride.account, ride: mine(g, at) }); }
  const theirRide = (id: string): RideNow | null => { const r = d.phone?.ride.peek(); return r?.id === id ? r : null; };
  function holds(): void { const g = going; d.holding.value = !g || g.ride.where === 'phone' && !done.peek() || g.cut !== undefined ? null : done.peek() ? `Your ${called(g)} isn’t saved yet.` : `Your ${called(g)} is being recorded.`; }

  /* ---- one that this page records ---- */
  const keep = (db: RideDb, ride: Ride, had?: { rows: number; marks: number }) => keeper({ db, later: d.later, may: () => !!d.me.peek(), unkept: (n) => { held.value = n; if (!done.peek()) draw(); }, gone: () => { if (going?.ride.id === ride.id) gone(); } }, ride, had);
  /** It happened, it's on its way to the disk, and the ride is `to` from now on. */
  function mark(g: Going, is: Mark['is'], at: number, to?: Ride['state']): Promise<boolean> { const m = { at: Math.max(at, g.m.last), is }; g.m.mark(m); if (to) g.ride = { ...g.ride, state: to }; Object.assign(g.ride, upTo(g, m.at)); return g.k?.mark(m, { state: g.ride.state, ...upTo(g, m.at) }) ?? Promise.resolve(true); }
  /** A reading, wherever it's from. What's older than the last thing that happened is no use. `sure`: it's written now. */
  function put(r: Reading, sure = false): boolean {
    const g = going; if (!g?.k || g.ride.state !== 'on' || r.ms <= g.m.last) return false; const p = d.power.peek(); g.m.take(r); if (g.m.ended) { void inTurn(end); return false; }
    g.k.is(upTo(g, r.ms)); g.k.add(r, sure || !!p && !p.charging && p.level <= .1); return true;
  }
  function hear(r: Reading): void {
    const g = going, at = steady(); if (!g || g.ride.state !== 'on') return; came = at;
    // (a phone may say where they were a moment late, and what was written down meanwhile, with no place in it, doesn't put that out)
    if (r.ms <= g.m.last && g.m.last === alone) r = { ...r, ms: alone + 1 }; if (!put({ ...r, ...beats.values(at) }) || g.m.found !== r.ms) return; heard = r.ms; if (quiet) { quiet = false; if (g.m.fixes.length > 1) say('found', 'Signal’s back.'); }
    const { lap } = g.ride; if (lap && g.m.lap().metres >= lap) { void mark(g, 'lap', r.ms); say('lap', ''); } const n = Math.floor(g.m.metres / unit()); if (n > units) { units = n; say('far', d.unit?.() === 'mi' ? told('mile', { n: String(n) }).replace(/^1 miles/, '1 mile') : told('far', { n: String(n) })); }
    if (d.hidden.peek()) tick();
  }
  /** Once a second, whether or not a place has come: time goes on without one, and so do sensors. */
  function tick(): void {
    const g = going, at = steady(); if (!g || done.peek()) return; if (g.ride.where === 'phone') { if (at - fetched >= FETCH && !d.hidden.peek()) { fetched = at; void bring(g); } if (g.ride.state !== 'on') draw(at); return; }
    if (g.ride.state === 'on') {
      if (!g.ride.indoor) place.look(); const v = beats.values(at), some = sensed(v); if (at - came >= CAME && at - g.m.last >= (some ? ALONE : BARE) && put({ ms: at, ...v }, !some)) alone = at; if (going !== g || g.m.ended) return;
      if (!quiet && !g.ride.indoor && at - heard > SILENT) { quiet = true; /* (only where there was one to lose) */ if (g.m.fixes.length) { void mark(g, 'gap', at); say('lost', told('lost')); } }
      const s = stepAt(g.ride.steps, g.m.now(at).ms); if ((s?.n ?? null) !== step) { step = s?.n ?? null; if (s) say('step', told('step', { name: s.is.name, target: s.target })); }
      const p = d.power.peek(); if (p && !p.charging) { if (p.level <= .2 && !low) { low = true; void mark(g, 'low', at); say('low', told('low')); } if (p.level <= .05 && !soon) { soon = true; say('soon', held.peek() ? 'Finish soon.' : 'Finish soon. Everything so far is safe.'); } }
    }
    if (!d.hidden.peek() && (!sparing.peek() || at - drawn >= SPARING)) draw(at); else spread(at);
  }
  async function wake(): Promise<void> {
    const n = ++waking, want = () => n === waking && going?.k && going.ride.state === 'on' && !d.hidden.peek(); letSleep?.(); letSleep = null; if (!want()) return;
    try { const off = await d.awake(() => { if (want()) sleepy.value = true; }); if (want()) { letSleep = off; sleepy.value = false; } else off(); } catch { if (want()) sleepy.value = true; }
  }
  /** From here on it's being recorded: from the start, or from where it's carried on. */
  function runs(g: Going, at: number): void { came = heard = at; quiet = false; pausedAt = null; g.cut = undefined; units = Math.floor(g.m.metres / unit()); step = stepAt(g.ride.steps, g.m.now(at).ms)?.n ?? null; hid = d.hidden.peek() ? at : null; clock ??= d.every(tick, 1000); if (!g.ride.indoor) place.start(hear); void wake(); holds(); draw(at); }
  function rests(): void { place.stop(); letSleep?.(); letSleep = null; waking++; sleepy.value = false; quiet = false; }
  /** Nothing of it is in this page any more. It may be on the disk still, for whose it is. */
  function forget(): void { rests(); clock?.(); clock = null; going?.k?.stop(); const g = going; going = null; pausedAt = null; low = soon = false; batch(() => { held.value = 0; sparing.value = false; done.value = null; now.value = null; waited.value = missed.value = null; stuck.value = null; }); holds(); letGo(); if (g) d.tabs.post({ t: 'gone', who: g.ride.account, id: g.ride.id }); }
  /** They've signed out on purpose, or it was handed over, in another tab. */
  function gone(): void { const id = going?.ride.id; forget(); if (id) key.shut(id); }

  /* ---- one the iPhone app records ---- */
  /** What there is of it by now: its laps, and the line behind them. */
  async function bring(g: Going): Promise<void> { try { const { bytes, marks } = await d.phone!.soFar(g.ride.id); if (going !== g || done.peek()) return; g.m = worked(g.ride, readingsOf([bytes.buffer]), marks); /* (a page that's come back to it has only the app's word for when that was) */ const z = marks.at(-1); if (g.ride.state === 'paused' && z?.is === 'pause') pausedAt = Math.min(pausedAt ?? steady(), z.at); draw(); } catch { /* the app says how it is all the same, and it's asked again */ } }
  const ofApp = (n: RideNow): Partial<Ride> => ({ state: n.state, seen: Math.round(steady()), metres: Math.round(n.metres), secs: Math.round(n.ms / 1000) });
  async function follow(n: RideNow, from?: Ride): Promise<void> {
    const db = await d.open(), zone = d.me.peek()?.zone ?? 'Europe/London', started = Number(n.id.split('-')[1]), had = from ?? (await db.rides(n.account)).find((r) => r.id === n.id);
    const ride: Ride = { ...had ?? { id: n.id, account: n.account, sport: n.sport, indoor: !!n.inside, name: rideName(n.sport, started, zone), zone, started, where: 'phone', version: 1, state: n.state, seen: 0, metres: 0, secs: 0 }, ...ofApp(n), ...(n.state === 'finished' ? { state: 'paused' as const } : {}) };
    // (a page with no room, or none at all, still draws it: the app has the ride)
    if (n.account !== who) return; if (!had || from) await db.write([{ in: 'rides', start: ride }]).catch(() => {}); if (n.account !== who) return;
    going = { ride, m: machine({ ...ride, sport: ride.sport as RideSport }), k: null, cut: n.cut, missed: had?.missed }; fetched = 0; if (n.state === 'paused') pausedAt = steady(); key.open(ride.id); clock ??= d.every(tick, 1000); heardFrom(n);
  }
  function heardFrom(n: RideNow | null): void {
    const g = going; if (!n || !g || n.id !== g.ride.id || done.peek()) return; if (n.state === 'finished') { void inTurn(collect); return; }
    // (once for each time, as the app goes on saying it)
    if (n.missed && n.missed !== g.missed) missed.value = g.missed = n.missed;
    const was = g.ride.state; g.ride = { ...g.ride, ...ofApp(n) }; g.cut = n.cut; if (n.state === 'on') pausedAt = null; else if (was === 'on') pausedAt = steady(); if (!d.hidden.peek()) draw();
  }
  /** It's over there: all of it's brought here and looked over, and only then may the app let go of it. */
  async function collect(): Promise<void> {
    const g = going, app = d.phone; if (!g || !app || done.peek()) return; g.ride = { ...g.ride, state: 'finished' }; g.cut = undefined; const { id } = g.ride, db = await d.open();
    try {
      if (!await tookIn(db, id)) { const { bytes, marks } = await app.all(id); if (going !== g) return; const m = worked(g.ride, readingsOf([bytes.buffer]), marks); await takeIn(db, { ...g.ride, state: 'finished', seen: Math.round(m.last), metres: Math.round(m.metres), secs: Math.round(m.now().ms / 1000) }, bytes, marks); }
      if (going !== g) return; owed = id; await app.done(id).then(() => { owed = null; }, () => {}); const ride = (await db.rides(g.ride.account)).find((r) => r.id === id); if (going !== g) return; if (!ride) return gone(); await over(db, ride);
    } catch (e) { if (going === g) { stuck.value = e instanceof CallFailed ? e.message : 'Your ride is safe in the app, but there’s no room for it here yet. Make some room on this iPhone, then try again.'; draw(); } }
  }

  /* ---- finding what's here ---- */
  const lockOf = (account: string) => `inflite:ride:${account}`;
  /** Whether it's this tab's to steer. */
  async function ours(ride: Ride): Promise<boolean> { free ??= await d.lock(lockOf(ride.account)); if (ride.account !== who) { letGo(); return false; } if (free) { other.value = null; return true; } const v = other.peek(); if (v?.id !== ride.id) other.value = { id: ride.id, state: ride.state, ms: ride.secs * 1000, metres: ride.metres, at: ride.seen }; d.tabs.post({ t: 'ask', who: ride.account }); listens(); return false; }
  /** The other tab says how it is every second. Five of nothing and it may have gone with no goodbye, or its lock hadn't when this one looked. */
  function listens(): void { watching?.(); watching = d.later(() => { watching = null; if (going || !other.peek()) return; if (d.hidden.peek() || steady() - toldAt < NEWS) listens(); else void look(); }, NEWS); }
  const letGo = (): void => { free?.(); free = null; };
  /** Nothing of theirs is on the disk. A tab that couldn't write its ride down still says how it is; what one that's gone left behind isn't on any more. */
  async function none(me: string): Promise<void> {
    if (steady() - toldAt < NEWS) return; const id = d.key.get(), mine = !!id && id === await d.id(me, Number(id.split('-')[1])); if (me !== who || !mine && !other.peek()) return;
    const off = await d.lock(lockOf(me)); if (!off) return; if (me === who) { other.value = null; if (mine) key.shut(id); } off();
  }
  /** A finished one, ready to be looked at and saved. */
  async function over(db: RideDb, ride: Ride): Promise<void> { const it = await whole(db, ride); if (ride.account !== who) return letGo(); going = { ride, m: worked(ride, it.readings, it.marks), k: keep(db, ride, it.n) }; rests(); clock?.(); clock = null; key.open(ride.id); batch(() => { stuck.value = null; done.value = reviewOf(ride, going!.m); now.value = null; }); holds(); d.tabs.post({ t: 'gone', who: ride.account, id: ride.id }); }
  async function find(): Promise<void> {
    const me = who; if (going && stuck.peek()) return collect(); if (!me || going) return; let app: RideNow | null | undefined; if (d.phone) { await d.ready?.(); if (d.phone.can()) app = await d.phone.look().catch(() => undefined); if (me !== who || going) return; if (app) return follow(app); }
    if (!await d.any()) return; const db = await d.open(), all = await theirs(db, me); if (me !== who) return;
    // (the app's own, and the app hasn't got it: it was let go of as it was brought here, or taken away with everything else)
    const lost = all.filter((r) => r.where === 'phone' && r.state !== 'finished'); if (app === null && lost.length) {
      // (it only says so for whoever it's been told is here, so it's told again before that's believed)
      await d.ready?.(true); app = await d.phone!.look().catch(() => undefined); if (me !== who || going) return; if (app) return follow(app); if (app === null) for (const r of lost) await drop(db, r.id);
    }
    const known = all.find((r) => !lost.includes(r)); if (!known) return lost.length && app === undefined ? undefined : none(me); if (!await ours(known)) return;
    // (the tab that had it may have done something more before it went)
    const ride = (await db.rides(me)).find((r) => r.id === known.id); if (me !== who || !ride) return letGo();
    if (ride.state === 'finished') return over(db, ride);
    const it = await whole(db, ride); if (me !== who) return letGo(); const m = worked(ride, it.readings, it.marks), k = keep(db, ride, it.n), last = Math.max(lastOf(it), m.last); // (the wall's clock may have been put back since: nothing new comes before what's here)
    if (steady() < last) base += last - steady(); const at = steady(), g: Going = going = { ride, m, k, cut: cutOf(it.marks), }; low = it.marks.some((x) => x.is === 'low'); key.open(ride.id); clock ??= d.every(tick, 1000); pausedAt = it.marks.at(-1)?.at ?? last;
    // (it was still going: the page went in the middle of it. It's paused where its readings end, so that the time since isn't counted)
    if (ride.state === 'on') { void mark(g, 'gap', last); const kept = mark(g, 'pause', last, 'paused'); g.cut = last; if (at - last < BACK && !m.ended) { await kept; if (going === g) await mark(g, 'resume', at, 'on'); if (going === g) runs(g, at); return; } }
    if (m.ended) return end(); holds(); draw(at);
  }
  /** Safe to call at any time, and as often as you like. */
  const look = (): Promise<void> => looking ??= (async () => { let of; do { of = who; await inTurn(find); } while (of !== who); })().finally(() => { looking = null; });

  /* ---- what they press ---- */
  const inAnother = () => no(ELSEWHERE[other.peek()?.state === 'finished' ? 'finished' : 'on'], 'other');
  const the = (what: Ride['state'][]): Going => { const g = going; if (other.peek() && !g) throw inAnother(); if (!g || done.peek() || !what.includes(g.ride.state)) throw no('There’s no ride on.'); return g; };
  /** The app's own answer to a button is how the ride is. */
  const press = async (g: Going, is: 'pause' | 'resume' | 'lap' | 'end') => { const n = await d.phone!.press(g.ride.id, is); if (going !== g) return; if (n.state === 'finished') await collect(); else { heardFrom(n); if (is === 'lap') { fetched = steady(); await bring(g); } } };
  /** Over, and on the disk if there's any room there. */
  async function end(): Promise<void> {
    const g = going; if (!g?.k || done.peek()) return; const at = steady(); if (!g.m.ended) await mark(g, 'end', g.m.on ? at : g.m.last, 'finished'); if (going !== g) return; if (g.ride.state !== 'finished') { g.ride = { ...g.ride, state: 'finished', ...upTo(g, g.m.last) }; g.k.is({ state: 'finished', ...upTo(g, g.m.last) }); await g.k.flush(); if (going !== g) return; }
    rests(); clock?.(); clock = null; g.cut = undefined; batch(() => { done.value = reviewOf(g.ride, g.m); now.value = null; }); holds(); d.tabs.post({ t: 'gone', who: g.ride.account, id: g.ride.id });
  }
  /** The same ride again, from what's kept of it and what couldn't be, with straight lines or without. */
  async function again(g: Going, join: boolean): Promise<Machine> { if (!join) return g.m; const it = await whole(await d.open(), g.ride), { readings, marks } = g.k!.held; return worked(g.ride, [...it.readings, ...readings], [...it.marks, ...marks], { join }); }
  const over_ = (): Going => { if (!going || !done.peek()) throw no('There’s no finished ride here.'); return going; };
  /** It's InFlite's, or nobody's: the next one that's waiting here, if there is one, is found. */
  async function goes(g: Going): Promise<void> { const { id } = g.ride; if (going === g) forget(); key.shut(id); if (owed === id && d.phone) await d.phone.done(id).then(() => { owed = null; }, () => {}); void look(); }

  /* ---- what happens round it ---- */
  // (they've read it: kept with the ride, as the app goes on saying it to whatever page comes next)
  missed.subscribe((ms) => { const g = going; if (ms !== null || !g?.missed || g.ride.missed === g.missed) return; g.ride = { ...g.ride, missed: g.missed }; void inTurn(async () => { if (going === g && g.ride.state !== 'finished') await (await d.open()).write([{ in: 'rides', put: g.ride }]); }).catch(() => {}); });
  d.phone?.ride.subscribe((n) => { if (n && !going && !looking && n.account === who) void look(); else heardFrom(n); });
  d.hidden.subscribe((yes) => {
    const g = going, at = steady(); if (yes) { hid = at; void g?.k?.flush(); return; } if (hid === null) return; hid = null; if (!g) { place.look(true); if (who) void look(); return; } if (done.peek()) return;
    if (g.ride.where === 'phone') { fetched = 0; if (d.phone!.can()) void d.phone!.look().catch(() => {}); return tick(); } if (g.ride.state !== 'on') return draw(at);
    // (a browser's page hears nothing while the phone's locked. Time went on, and nothing's joined across it)
    const last = g.ride.indoor ? g.m.last : Math.max(came, heard); if (at - last > SILENT) { if (!quiet) void mark(g, 'gap', at); quiet = !g.ride.indoor; came = at; waited.value = at - last; if (going !== g || g.m.ended) return void inTurn(end); } if (!g.ride.indoor) place.look(true); void wake(); tick();
  });
  d.leaving(() => { void going?.k?.flush(); });
  d.tabs.hear((n) => { if (n.who !== who || going) { if (n.t === 'ask' && going && !done.peek() && n.who === going.ride.account) spread(); return; } if (n.t === 'now') { toldAt = steady(); other.value = n.ride; if (!watching) listens(); } else if (n.t === 'gone' && other.peek()?.id === n.id) { other.value = null; if (!d.hidden.peek()) void look(); } });
  d.me.subscribe((m) => {
    const to = m?.account ?? null, g = going; if (to === who && to) { if (!g) void look(); return; }
    // (nobody's here: they may have signed out, which takes it away, or a sign-in may only have run out, which doesn't. It goes on until it's known to be gone)
    // (one that never got to the disk can't be looked for there: what it held up was let go of as they went, ../../session.ts)
    if (g && !to && g.k && !g.k.begun) { if (!d.holding.peek()) gone(); return; }
    if (!to) { if (g) void d.open().then((db) => db.rides(g.ride.account)).then((all) => { if (going === g && !d.me.peek() && !all.some((r) => r.id === g.ride.id)) gone(); }, () => {}); return; }
    // (somebody else: it's paused where it is, for whoever's it was, and nothing more is heard of where this device goes)
    if (who && g) { if (g.k && g.ride.state === 'on') void mark(g, 'pause', Math.max(steady(), g.m.last + 1), 'paused'); const k = g.k; void (k?.flush() ?? Promise.resolve()).finally(() => k?.stop()); g.k = null; forget(); } other.value = null; who = to; void look();
  });

  return {
    now: now as ReadonlySignal<Now | null>, done: done as ReadonlySignal<Review | null>, other: other as ReadonlySignal<Other | null>, place: place.signal, sensors: beats,
    /** Every place that was believed, the newest last, for a map and for following a route. */ fixes: computed(() => { void beat.value; void done.value; return going?.m.fixes.slice() ?? []; }),
    /** ms: how long the screen was off for, once they're back. Set it to null once it's been read. */ waited, /** ms: how long the iPhone had stopped its app for, once that's carried on by itself. The same */ missed, /** the phone may turn its screen off: `awake` asks again */ sleepy: sleepy as ReadonlySignal<boolean>, /** why one the iPhone app has couldn't be brought here yet. `look` or `finish` tries again */ stuck: stuck as ReadonlySignal<string | null>,
    /** how many readings of it, on or finished, can't be put on the disk: they're held, tried again each 5 seconds, and `send` takes them all to InFlite */ held: held as ReadonlySignal<number>,
    /** The hills they've come over, the last so many metres of them. */ heights: (metres: number, n: number) => going?.m.heights(metres, n) ?? null,
    /** They want the battery to last: it's drawn every ten seconds rather than each one, and recorded just the same. */ sparing,
    look, steady, awake: () => wake(), /** For sounds and buzzes. Gives what stops it. */ hear(f: (h: Heard) => void): () => void { hearers.add(f); return () => { hearers.delete(f); }; },
    /** The app records a ride indoors, and has a page of its own for it. */ inside: (): boolean => !!d.phone?.inside(),
    /** Finds where they are, before a start, so that there's a signal to begin with. */ ready(): void { if (!going) place.start(); }, unready(): void { if (!going) place.stop(); },
    /** What to say before a start: `forgets`, this window keeps nothing; `full`, there's little room; `old`, the iPhone app can't record until it's updated, and why. */
    async before(): Promise<{ room: 'forgets' | 'full' | null; old: string | null }> { await d.ready?.(); return { room: await roomFor(await d.open(), d.left), old: d.phone && !d.phone.can() ? UPDATE : null }; },
    start: (o: Start): Promise<void> => inTurn(async () => {
      const me = d.me.peek(); if (!me) throw new CallFailed('signed_out'); if (going && !done.peek()) throw no('A ride is on already. Finish that one first.', 'busy'); if (going && held.peek()) throw no('There’s no room on this device for your last ride yet. Send it, or make some room, before you start another.'); await d.ready?.(); const db = await d.open(), account = me.account, started = Math.floor(steady());
      const lap = o.lap === undefined ? o.sport === 'run' ? unit() : undefined : o.lap ?? undefined, id = await d.id(account, started), name = o.name?.trim() || rideName(o.sport, started, me.zone), indoor = !!o.indoor;
      const ride: Ride = { id, account, sport: o.sport, indoor, name, zone: me.zone, started, state: 'on', where: 'page', seen: started, metres: 0, secs: 0, version: 1, ...Object.fromEntries(Object.entries({ session: o.session, route: o.route, gear: o.gear, steps: o.steps?.length ? o.steps : undefined, lap }).filter(([, v]) => v !== undefined)) };
      // (indoors the app has a ride, if it can: a run or a walk there is this page's, as it was)
      const inside = indoor && o.sport === 'ride' && !!d.phone?.inside();
      if (d.phone?.can() && (!indoor || inside)) { const n = await d.phone.start({ id, account, sport: o.sport, steps: o.steps, ...(inside ? { inside: { easier: !!o.easier } } : { line: o.line, lap }), words: wordsFor(o.sport, name, d.unit?.() ?? 'km', !!o.aloud, inside) }).catch((e: unknown) => { if ((e as CallFailed).field === 'busy') void look(); throw e; }); if (who !== account) return; if (going) forget(); place.stop(); return follow(n, { ...ride, where: 'phone' }); }
      // (one that's finished and waiting to be saved is on the disk, and is found again after this)
      if (!free) free = await d.lock(lockOf(account)); if (!free) { void look(); throw inAnother(); } if (who !== account) return letGo();
      const was = free; free = null; if (going) forget(); free = was; d.lasting(); other.value = null; const g: Going = going = { ride, m: machine({ sport: o.sport, indoor, started }), k: keep(db, { ...ride }) }; key.open(id); runs(g, started); await mark(g, 'start', started); if (going === g) draw();
    }),
    pause: (): Promise<void> => inTurn(async () => { const g = the(['on']); if (g.ride.where === 'phone') return press(g, 'pause'); const at = Math.max(steady(), g.m.last + 1); rests(); pausedAt = at; const kept = mark(g, 'pause', at, 'paused'); holds(); draw(at); await kept; }),
    carryOn: (): Promise<void> => inTurn(async () => { const g = the(['paused']), at = steady(), app = g.ride.where === 'phone'; /* (what the app has of it may not all be here yet) */ if (app && at - g.m.last > LONGEST) await bring(g); if (at - g.m.last > LONGEST) throw no('That was more than a day ago, so it can’t be carried on with. Finish it, then start another.'); if (app) return press(g, 'resume'); const kept = mark(g, 'resume', at, 'on'); runs(g, Math.max(at, g.m.last)); await kept; }),
    lap: (): Promise<void> => inTurn(async () => { const g = the(['on']); if (g.ride.where === 'phone') return press(g, 'lap'); const n = g.m.laps.length, kept = mark(g, 'lap', steady()); if (g.m.laps.length > n) say('lap', ''); draw(); await kept; }),
    finish: (): Promise<void> => inTurn(async () => { if (going && stuck.peek()) return collect(); const g = the(['on', 'paused']); return g.ride.where === 'phone' ? press(g, 'end') : end(); }),
    /** Indoors, in the app: a little easier or harder from here on, or the trainer held again once something else has had it. */
    turn: (to: 'easier' | 'harder' | 'take'): Promise<void> => inTurn(async () => { const g = the(['on', 'paused']); if (g.ride.where !== 'phone' || !g.ride.indoor) throw no('There’s no ride on.'); const n = await d.phone!.turn(g.ride.id, to); if (going === g) heardFrom(n); }),
    /** Their watts over the first so many seconds of it, in `n` shares: as much as has been brought here. */ watts: (n: number, secs: number): (number | null)[] => going?.m.watts(n, secs) ?? [],
    /** What's said of it, as it's said, so that it's still there after a reload. */
    async keep(said: Omit<Said, 'join' | 'notes'> & { note?: string }): Promise<void> { const g = over_(), { session, ...rest } = said; g.ride = { ...g.ride, ...rest, ...(session === undefined ? {} : { session: session ?? undefined }) }; done.value = { ...done.peek()!, ride: g.ride }; g.k?.is({ ...rest, ...(session === undefined ? {} : { session: session ?? undefined }) }); await g.k?.flush(); },
    /** How it would come out, joined with straight lines or not: for showing before they choose. */
    result: (join: boolean): Promise<Machine> => again(over_(), join),
    /** Hands it over. It's on this device, whole, from before to after: if this throws, it's all still here. Gives its id. */
    save: (said: Said = {}): Promise<string> => inTurn(async () => { const g = over_(); await g.k?.flush(); const r = toSave({ ride: g.ride, of: await again(g, !!said.join) }, said); try { await d.save(r); } catch (e) { if ((e as Error).message === GONE) { gone(); throw no('That ride isn’t on this device any more. It was saved, or signed out of, in another tab.'); } throw e; } const { id } = g.ride; await goes(g); return id; }),
    /** For good: ask first, with the distance. */
    throwAway: (): Promise<void> => inTurn(async () => { const g = over_(); g.k?.stop(); await drop(await d.open(), g.ride.id); await goes(g); }),
    /** For a device with no room left: everything so far goes straight to InFlite. A ride that's on goes on, and is the same one when it's saved. True once it's there; one that was finished is then let go of here. */
    async send(said: Said = {}): Promise<boolean> {
      const { g, r, ended } = await inTurn(async () => {
        const g = going; if (!g?.k) throw no('There’s no ride here to send.'); if (d.me.peek()?.account !== g.ride.account) throw new CallFailed('signed_out'); const ended = !!done.peek(), at = steady(), m = ended ? await again(g, !!said.join) : worked(g.ride, ...await soFar(g));
        if (!ended && g.ride.state === 'on') m.mark({ at, is: 'end' }); return { g, r: toSave({ ride: g.ride, of: m }, said), ended };
      });
      // (it may take minutes, and nothing that's pressed waits for it)
      if (!await sendNow(d.call, g.ride.id, r)) throw new CallFailed('broken', 'InFlite didn’t get all of it. Try again.');
      if (ended) await inTurn(async () => { if (going === g) g.k?.stop(); await drop(await d.open(), g.ride.id).catch(() => {}); if (going === g) await goes(g); }); return true;
    },
  };
  async function soFar(g: Going): Promise<[Reading[], Mark[]]> { const it = await whole(await d.open(), g.ride).catch(() => ({ readings: [], marks: [] })), { readings, marks } = g.k!.held; return [[...it.readings, ...readings], [...it.marks, ...marks]]; }
}
