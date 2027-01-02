// What Astra's engine is handed (Host, packages/astra/index.d.ts), and one time it's open, from its first byte to whatever is said at the end. The engine draws over the page
// in a dialog of its own, so once it's open it's the address that says it should be, and not a screen: a sign-in that runs out takes every screen away, and a ride goes on.
import type { Session } from '@inflite/contract';
import type { Asks, BUILD, Handle, Host, Net, Options, Paused, RideEvent, Workout, openAstra } from '@inflite/astra';
import { publicRoute } from '@inflite/astra/rules/identity.js';
import { signal } from '@preact/signals';
import { say } from '@inflite/ui';
import { addressOf, answer, call, CallFailed, failed, items, load, me, online } from '../../data.ts';
import { caller } from '@inflite/client';
import { at, go } from '../../router.ts';
import { holding } from '../../parts/hold.ts';
import { inApp } from '../../parts/in-app.ts';
import { restOf, usedOf } from '../../parts/fit/workout.ts'; import { nowHere } from '../../parts/now.ts';
import { addDays, units } from '../../parts/words.ts';
import type { Came } from '../../parts/rides.ts';
import { onChanged } from './db.ts';
import { drew, hearHeat, heatNow } from './drawn.ts';
import { files, keepFiles, type AstraFiles } from './files.ts';
import { aboutRide, filesHere, freshen, own, theirs } from './here.ts';
import { GARAGE, RIDE, type GarageRow } from './kept.ts';
import { followTv, sharing } from './going.ts';
import { waitsSaid } from './waits.ts';
import { shareRide } from './pair-ride.ts';
import { worldOf } from './world.ts';

/** What the address asks for. */
export interface Want { garage: boolean; /** round the world once, with nothing kept or saved */ look: boolean; session?: string; /** seconds of it done already, in a ride that's saved by itself: what's left is ridden here */ from?: number; event?: string; options: Options & { join?: string; against?: string; tour?: 'grand' | 'skyline' } }
export function wantOf(q: Record<string, string>, garage: boolean): Want {
  if (garage) return { garage, look: false, options: { area: 'Garage' } }; const on = (k: string) => q[k] === 'yes' || q[k] === '1', area = (['Ride', 'Garage', 'Devices', 'Display'] as const).find((a) => a === q.area), route = publicRoute(q.route) ? { id: q.route, dir: q.dir === '-1' ? -1 as const : 1 as const } : undefined;
  return { garage, look: on('look'), ...(q.session && { session: q.session }), ...(q.session && Number(q.from) > 0 && { from: Number(q.from) }), ...(q.event && { event: q.event }), options: { ...(route && { route }), ...(area && { area }), ...(on('quick') && { quick: true }), ...(q.watch && { watch: q.watch }), ...(q.join && { join: q.join }), ...(route && q.against && { against: q.against }), ...((q.tour === 'grand' || q.tour === 'skyline') && { tour: q.tour }) } };
}

/* ---- getting it ---- */
/** `of`: all there is to come, when that's known. */
export type Told = { is: 'getting'; /** bytes */ got: number; of: number | null; /** 0 to 1 */ share: number } | { is: 'building' };
const UPDATED = 'Astra has been updated', NOT_HERE = 'Astra isn’t on this device yet.';
/** What can't be mended by trying the same thing again. `reload`: with a newer InFlite it can. */
export class CantOpen extends Error { why: 'updated' | 'away' | 'elsewhere' | 'other'; constructor(why: CantOpen['why'], words: string) { super(words); this.why = why; } }
/** Each of its files into this browser's own cache, where the engine then finds them, said as they come. */
export async function getAll(of: AstraFiles, tell: (t: Told) => void, signal: AbortSignal, get: typeof fetch = fetch): Promise<void> {
  const each = of.all.map(() => ({ got: 0, size: null as number | null, done: false })), said = () => {
    const got = each.reduce((n, x) => n + x.got, 0), whole = each.every((x) => x.size !== null) ? each.reduce((n, x) => n + x.size!, 0) : null; tell({ is: 'getting', got, of: whole, share: whole ? Math.min(1, got / whole) : each.filter((x) => x.done).length / each.length });
  };
  await Promise.all(of.all.map(async (f, i) => {
    const r = await get(f, { signal }), my = each[i]!; if (r.status === 404 || r.redirected) throw new CantOpen('updated', UPDATED); if (!r.ok) throw new CallFailed('broken', 'Couldn’t get all of Astra. Try again.');
    // (one that's packed says how long it is packed, and what's counted is unpacked)
    const size = Number(r.headers.get('content-length')); my.size = size && !r.headers.get('content-encoding') ? size : null; const from = r.body!.getReader(); for (;;) { const { done, value } = await from.read(); if (done) break; my.got += value.length; said(); } my.size ??= my.got; my.done = true; said();
  }));
}
interface Engine { BUILD: typeof BUILD; openAstra: typeof openAstra }
async function engineOf(tell: (t: Told) => void, signal: AbortSignal): Promise<Engine> {
  if (!files) throw new CantOpen('other', 'Astra isn’t in this copy of InFlite.'); const kept = await filesHere(); if (!kept) { if (!online.peek()) throw new CantOpen('away', NOT_HERE); try { await getAll(files, tell, signal); } catch (e) { if (signal.aborted || e instanceof CantOpen || e instanceof CallFailed) throw e; throw new CantOpen('away', NOT_HERE); } }
  tell({ is: 'building' }); const { entry } = files; let engine: Engine; try { engine = await load.quietly(() => import(entry) as Promise<Engine>); } catch (e) { if (failed(e).code === 'offline') throw e; throw new CantOpen('updated', UPDATED); }
  if (engine.BUILD !== /-(\w+)\.js$/.exec(entry)?.[1]) throw new CantOpen('updated', UPDATED); keepFiles(); return engine;
}

/* ---- what it's handed ---- */
/** What InFlite last said, from this device when it can't be asked, or nothing: a ride doesn't wait for it. */
const soon = <T>(p: Promise<T>, ms = 4000): Promise<T | null> => Promise.race([p.catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), ms))]);
const later = (go: () => void, ms: number) => { const t = setTimeout(go, ms); return () => clearTimeout(t); };
const socket = (path: string) => new WebSocket(location.origin.replace(/^http/, 'ws') + path);

function netOf(account: string): { net: Net; /** the sockets */ close(): void } {
  const as = (async (...a: Parameters<typeof call>) => { if (me.peek()?.account !== account) throw new CallFailed('signed_out'); return call(...a); }) as typeof call;
  // (a start is never judged by this device's clock. The world says InFlite's to the millisecond, and any other answer to the second it was sent)
  let ahead = 0, exact = false; const clock = caller({ fetch: async (u, i) => { if (me.peek()?.account !== account) throw new CallFailed('signed_out'); const from = Date.now(), r = await fetch(u, i), sent = Date.parse(r.headers.get('date') ?? ''); if (sent && !exact) ahead = sent + 500 - (from + Date.now()) / 2; return r; } });
  const world = worldOf({ account, now: Date.now, later, open: (event) => { if (me.peek()?.account !== account) throw new CallFailed('signed_out'); return socket(addressOf('astra.world', { query: event ? { event } : {} })); } });
  const asks: { [Op in keyof Asks]: (about: Asks[Op][0], signal?: AbortSignal) => Promise<Asks[Op][1]> } = {
    board: ({ course, week }, signal) => as('astra.board', { params: { course }, query: { week: week ? '1' : '0' }, signal }), ghost: ({ course, account }, signal) => as('astra.ghost', { params: { course, account }, signal }) as Promise<Asks['ghost'][1]>,
    results: async ({ id }, signal) => { const { rows, plan, slot } = await clock('astra.event', { params: { id }, signal }); return { rows, plan, now: Date.now() + ahead, ...(slot && { slot }) }; },
    bases: async (_, signal) => ({ bases: (await as('astra.events', { query: {}, signal })).bases.map(({ space, name, cafe }) => ({ space, name, cafe })) }), voice: (about, signal) => world.voice(about, signal), signal: (about) => world.signal(about),
  };
  return {
    close: world.close, net: {
      world: { ask: async (op, body, signal) => { const w = await world.ask(op, body, signal); ahead = w.now - Date.now(); exact = true; return w; }, connect: world.connect }, ask: (op, about, signal) => asks[op](about, signal),
      pair: { share: sharing((read, receive, tell) => shareRide({ now: Date.now, later, open: () => { if (me.peek()?.account !== account) throw new CallFailed('signed_out'); return socket(addressOf('astra.pair', { query: { as: 'ride' } })); } }, read, receive, tell)), ready: async () => online.peek() && me.peek()?.account === account },
      weather: async (spot) => ({ hours: (await as('weather.get', { query: spot ?? {} })).hours }),
    },
  };
}
/** Nothing's kept: what's theirs is what it begins with, but for a ride that's waiting, which stays where it is. */
function lookingStore(real: Host['store']): Host['store'] {
  const all = new Map<string, unknown>(), k = JSON.stringify; return { get: async (key) => all.has(k(key)) ? structuredClone(all.get(k(key))) : key[0] === RIDE[0] ? undefined : real.get(key), put: async (key, v) => { all.set(k(key), structuredClone(v)); }, del: async (key) => { all.set(k(key), undefined); } };
}
/** Theirs, and today's or the one that was asked for. */
async function training(want: Want): Promise<{ about: Pick<Host, 'profile' | 'mine' | 'planned'>; /** nobody knows what they weigh, and not only this device */ unsaid: boolean }> {
  const [fit, mine, asked, way] = await Promise.all([soon(answer('fitness.get', {})), soon(answer('workouts.list', { query: {} })), want.session ? soon(answer('session.get', { params: { id: want.session } })) : null, soon(answer('fitness.progress', { query: { sport: 'ride', from: addDays(nowHere().today, -90), to: nowHere().today } }))]), n = fit?.data.numbers, today = fit?.data.today;
  const session = asked?.data.session ?? (!want.look && today?.day === nowHere().today && today.session?.sport === 'ride' && today.session.state === 'planned' ? today.session : null);
  const whole = session?.sport === 'ride' ? session.workout as Workout : null, planned = whole && want.from ? restOf(whole as unknown as Session['workout'], want.from, usedOf(n)) as Workout | null : whole;
  return { unsaid: !!fit && !n?.weight, about: { profile: { weight: n?.weight?.value ?? (want.look ? 72 : null), heightCm: n?.height?.value ?? null, ftp: n?.ftp?.value ?? null, lthr: n?.heart?.value ?? null, best5: way?.data.curve.find((c) => c.at === 300)?.value ?? null }, planned, mine: (mine?.data.workouts ?? []).filter((w) => w.mine && w.sport === 'ride') as unknown as Workout[] } };
}
async function samplesOf(id: string): ReturnType<Host['loadRide']> {
  const [{ fromStreams }, r, { data }] = await Promise.all([load.quietly(() => import('@inflite/fit')), call('fitness.streams', { params: { id } }), answer('fitness.activity', { params: { id } })]), { start, s } = fromStreams(await new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).json());
  return { id, sport: 'ride', guessed: false, indoor: data.indoor, start, name: data.title, device: null, file: null, s, laps: [] };
}
const isRoute = (i: { type: string; data: object }) => i.type === 'document' && (i.data as { kind?: string }).kind === 'route';

/* ---- one time it's open ---- */
interface Open { account: string; path: string; /** null while it's being opened */ handle: Handle | null; signal: AbortSignal; /** it's gone, and all of it */ over: Promise<void> }
let now: Open | null = null;
/** Whose ride is open in this page, for a screen that's drawn again while it is. */
export const openFor = signal<string | null>(null);
const ON = 'Your ride is being recorded.', LOOKED = 'You were only looking round, so nothing’s been saved.', here = () => /^\/astra\/(ride|garage)(?=\?|$)/.test(at.peek().path);
/** Back to where they came from, or to Astra's front page when this was the first thing opened. */
export const leave = (): void => { if (((history.state as { n?: number } | null)?.n ?? 0) > 0) history.back(); else go('/astra', { replace: true }); };

/** Opens it, and settles once it can be seen. Called off by `signal`, which leaves nothing behind. */
export async function open(want: Want, account: string, tell: (t: Told) => void, signal: AbortSignal): Promise<void> {
  // (one that's been called off may still be on its way out)
  while (now?.signal.aborted) await now.over; if (now) throw new CantOpen('elsewhere', 'A ride’s open in another tab.'); signal.throwIfAborted();
  // (the app may have one going indoors, with the trainer: both can't have it)
  if (inApp()) { const n = await load.quietly(() => import('../../native.ts')).catch(() => null), r = await n?.lookForRide().catch(() => null); if (r?.inside && r.state !== 'finished') throw new CantOpen('elsewhere', 'A ride’s on already. Finish that one first.'); signal.throwIfAborted(); if (now) throw new CantOpen('elsewhere', 'A ride’s open in another tab.'); }
  let ended = () => {}; const mine: Open = now = { account, path: at.peek().path, handle: null, signal, over: new Promise((ok) => { ended = ok; }) }; let close = () => {};
  // (only in the app is there anyone to say it, and it's said again and again, so it's listened for from the start and here rather than in native.ts, which every page has)
  const deaf = inApp() ? hearHeat() : null;
  const free = () => { deaf?.(); if (now === mine) { now = null; openFor.value = null; } ended(); };
  try {
    const engine = await engineOf(tell, signal), [{ mine: kept, kept: keeper }, { about, unsaid }, event] = await Promise.all([own(account), training(want), want.event ? eventOf(want.event) : null]); signal.throwIfAborted();
    // (somebody who's said what they weigh has been shown round by Astra's front page, so the engine only does it for one who came another way)
    const app = inApp() ? await Promise.all([load.quietly(() => import('./by-app.tsx')), load.quietly(() => import('../../native.ts'))]).catch(() => null) : null, bluetooth = await app?.[0].bluetoothFor(kept); signal.throwIfAborted();
    const plain = keeper.store(), store = bluetooth ? { ...app![0].storeWith(plain, kept), counts: plain.counts } : plain, { net, close: hangUp } = netOf(account), garage = await kept.get<GarageRow>(GARAGE), likes = await kept.get<{ onboarded?: boolean }>(['astra-preferences']); let shut = false, saved: Saved | null = null, beat: ReturnType<typeof setInterval> | undefined;
    const away = async () => { const h = mine.handle; if (!h || shut) return; if (await h.suspend() || shut || !theirs(account)) return h.leave(); if (await h.suspend()) return h.leave(); if (!here()) { go(mine.path); say('This ride couldn’t be written down, so it’s still open. Finish it, or download it.'); } };
    const offs = [
      at.subscribe(() => { if (!here()) void away(); }), onChanged((a) => { if (a === account) void own(account).catch(() => {}); }),
      // (nothing's updated under a ride, and the page asks before it goes, only while it's being recorded)
      () => { clearInterval(beat); if (holding.peek() === ON) holding.value = null; },
    ];
    close = () => { if (shut) return; shut = true; for (const off of offs) off(); hangUp(); free(); };
    const host: Host = {
      owner: account, current: () => theirs(account), files: files!, store: want.look ? lookingStore(store) : store, net, ...about, metric: units.peek().distance === 'km', ...(bluetooth && { bluetooth }), ...(deaf && { heat: heatNow, drew }), /* (an app that draws setting up itself asks what they weigh there, and a guide of the engine's would be over it) */ first: !want.look && !want.garage && !likes?.onboarded && unsaid && !((app?.[1].hello.peek()?.can.native ?? 0) >= 14), toast: (words) => say(words),
      saveNumbers: ({ weight, heightCm }) => { if (want.look) return; const day = nowHere().today; for (const [what, value] of [['weight', weight], ['height', heightCm]] as const) if (value) void call('fitness.number.set', { params: { what, day }, body: { value } }).catch(() => say(`Your ${what} is kept in Astra, but InFlite couldn’t be told. Change it in Fitness when you’re connected.`)); },
      rides: async () => (await answer('fitness.activities', { query: { sport: 'ride' } })).data.activities.map((a) => ({ id: a.id, start: Date.parse(a.starts), name: a.title, sport: 'ride', indoor: a.indoor, sum: { secs: a.minutes * 60, moving: a.minutes * 60, ...(a.distance !== undefined && { dist: a.distance }), ...(a.climb !== undefined && { ascent: a.climb }) } })), loadRide: samplesOf,
      routes: async () => (await items.all(isRoute)).map((i) => ({ id: i.id, title: i.title, distance: (i.data as { distance?: number }).distance })),
      loadRoute: async (id) => { const [{ wayOf }, [item]] = await Promise.all([load.quietly(() => import('@inflite/fit/route/route.ts')), items.all((i) => i.id === id)]), way = item && wayOf(item); if (!way) throw new CallFailed('not_found', 'That route isn’t here any more.'); return way; },
      async save(ride, fit) {
        if (want.look) return { done: [{ id: '' }] }; const [{ saveRide }, { summarise }] = await Promise.all([load.quietly(() => import('../../parts/rides.ts')), load.quietly(() => import('@inflite/fit'))]), there = await kept.get<Paused>(RIDE), /* (it may be another one, when this couldn't be written down) */ p = there?.ride.start === ride.start ? there : undefined, sum = summarise(ride), planned = about.planned, /* (the first half of it was saved with the session: naming it again would take it away from there) */ id = want.from ? null : want.session ?? null, mark: Saved = saved = { start: ride.start, came: null, hear: () => {} };
        const { item } = await saveRide({ by: 'astra', start: ride.start, name: ride.name, sport: 'ride', indoor: ride.indoor, minutes: Math.max(1, Math.round((ride.s.t.at(-1) ?? 0) / 60)), ...(sum.dist > 0 && { distance: Math.round(sum.dist) }), ...(sum.ascent > 0 && { climb: Math.round(sum.ascent) }), file: fit.buffer, ...(id && planned && p?.workout === planned.id && { session: id }), ...aboutRide(p), account, told: (came) => { mark.came = came; mark.hear(); } });
        store.counts(ride.start); return { done: [{ id: item }] };
      },
      open: ({ id }) => { if (!id) say(LOOKED); else if (saved) void sent(saved, id); },
      done: () => {
        close(); if (here()) leave(); if (want.look) { void host.store.get([RIDE[0]!, account]).then((left) => { if (left) say(LOOKED); }); return; }
        void own(account).then(async (o) => { if (want.garage && (await o.mine.get<GarageRow>(GARAGE))?.at !== garage?.at) say('Saved'); }).catch(() => {}); void freshen(account).catch(() => {});
      },
    };
    const handle = mine.handle = await engine.openAstra(host, { ...want.options, ...(event && { event }) }); if (shut) return; openFor.value = account; if (app) { const [, n] = app; offs.push(followTv({ ask: n.ask, tv: n.tv, can: () => n.hello.peek()?.native === 'on', every: (f, ms) => { const t = setInterval(f, ms); return () => clearInterval(t); } }, handle)); } if (signal.aborted) return handle.leave(); if (!here()) return void away();
    if (!want.look) beat = setInterval(() => { const going = ['countdown', 'recording'].includes(handle.phase()); if (going && !holding.peek()) holding.value = ON; else if (!going && holding.peek() === ON) holding.value = null; }, 500);
  } catch (e) { close(); free(); const { code, message } = e as { code?: string; message: string }; throw code === 'elsewhere' ? new CantOpen('elsewhere', message) : e; }
}
/** One they've joined. Without InFlite there's no race to be in, so nothing's opened: that's said, and any road can still be ridden. */
async function eventOf(id: string): Promise<RideEvent | null> {
  try { const { event: e } = await call('astra.event', { params: { id } }); return { id: e.id, title: e.title, kind: e.kind, course: e.course, starts: e.starts, mine: e.mine, ...(e.series !== undefined && { series: e.series }), ...(e.round !== undefined && { round: e.round }) }; } catch (e) { if (e instanceof CallFailed && e.code === 'not_found') throw new CantOpen('other', 'That event isn’t there any more.'); throw e; }
}

/* ---- what's said once it's saved ---- */
interface Saved { start: number; came: Came | null; hear(): void }
/** It's on this device's disk by now, whatever comes next. How long it's given to get to Fitness before that's what's said. */
const SENT = 5000;
async function sent(s: Saved, id: string): Promise<void> {
  const look = (is: string) => () => go(`/fitness/activities/${is}`); if (!me.peek()) return say('Sign in to save this ride. It’s safe on this device.');
  if (online.peek() && !s.came) await new Promise<void>((ok) => { s.hear = ok; setTimeout(ok, SENT); });
  const c = s.came; if (c?.say) return say(`It’s still only on this device. ${c.say}`, () => go('/fitness/activities'), 'Look'); if (c) return say('Saved to Fitness', look(c.added[0] ?? c.already[0] ?? id), 'Open');
  // (whoever handed it over hears what became of it, and nobody else does)
  s.hear = () => { if (s.came?.say) say(`Your ride’s still only on this device. ${s.came.say}`, () => go('/fitness/activities'), 'Look'); }; const now = await waitsSaid(); if (!s.came) say(now); else if (!s.came.say) say('Saved to Fitness', look(s.came.added[0] ?? s.came.already[0] ?? id), 'Open');
}
