// A device for the recorder's tests: its disk, its clocks, its locks, and any number of tabs, each a page that can go at any moment. Where
// they are, what a sensor says, the battery and the screen are all played here, and so is the iPhone app when one's wanted.
import { setImmediate as turn } from 'node:timers/promises'; import { signal } from '@preact/signals'; import { CallFailed, type Call } from '@inflite/client';
import { RIDE, memoryRides, type RideDb } from '../src/parts/ride/db.ts'; import { pageSource } from '../src/parts/ride/page-source.ts'; import type { PhoneSource } from '../src/parts/ride/phone-source.ts'; import { recorderOf, type Heard, type RunDeps, type TabNote } from '../src/parts/ride/runner.ts'; import { sensors } from '../src/parts/ride/sensors.ts'; import { rideId, type SaveRide } from '../src/parts/rides.ts';
import { DEGREE, START } from './ride-made.ts';

export const settle = async () => { for (let i = 0; i < 4; i++) { await Promise.all([1, 2, 3, 4].map(() => crypto.subtle.digest('SHA-256', new Uint8Array(1)))); for (let n = 0; n < 10; n++) await turn(); } };
interface Page { gone: boolean; hear(n: TabNote): void; leave(): void }
export function device(db: RideDb = memoryRides(), begins = START) {
  const clock = { wall: begins, ticks: 0 }, timers = new Set<{ at: number; go(): void; of: Page; hidden(): boolean; every?: number }>(), locks = new Map<string, Page>(), pages = new Set<Page>(), key = { is: null as string | null, under: null as string | null }, d = { db, asked: [] as string[], saved: [] as SaveRide[] };
  const run = async () => { for (;;) { const next = [...timers].filter((t) => !t.of.gone && !t.hidden() && t.at <= clock.ticks).sort((a, b) => a.at - b.at)[0]; if (!next) break; if (next.every) next.at = clock.ticks + next.every; else timers.delete(next); next.go(); } };
  /** So long goes by, a second at a time. */
  const pass = async (ms: number) => { for (let left = ms; left > 0; left -= 1000) { const by = Math.min(1000, left); clock.wall += by; clock.ticks += by; await run(); await turn(); await turn(); } await settle(); };
  function tab(account: string | null = 'acc_maya', more: Partial<RunDeps> & { phone?: PhoneSource | null; wrap?(db: RideDb): RideDb } = {}) {
    const me = signal(account ? { account, zone: 'Europe/London' } : null), hidden = signal(false), power = signal<{ level: number; charging: boolean } | null>(null), holding = signal<string | null>(null), said: Heard[] = [], watches = new Map<number, [PositionCallback, PositionErrorCallback]>(), leavers: (() => void)[] = [], never = new Promise<never>(() => {}), awake = { on: 0, refused: false };
    const page: Page = { gone: false, hear: () => {}, leave: () => { for (const f of leavers) f(); } }, own = more.wrap ? more.wrap(db) : db; let n = 0, metres = 0; pages.add(page); const { wrap: _, ...rest } = more;
    // (a page that's gone hears no answer, and nothing it had begun goes on)
    const alive = <T extends unknown[], R>(f: (...a: T) => Promise<R>) => (...a: T): Promise<R> => page.gone ? never : f(...a).then((x) => page.gone ? never : x, (e) => { if (page.gone) return never; throw e; }), store = { ...own, rides: alive(own.rides), rows: alive(own.rows), marks: alive(own.marks), write: alive(own.write), sending: alive(own.sending), waiting: alive(own.waiting), one: alive(own.one) } as RideDb;
    const later = (go: () => void, ms: number, every?: number) => { const t = { at: clock.ticks + ms, go, of: page, hidden: () => hidden.peek(), ...(every ? { every } : {}) }; timers.add(t); return () => { timers.delete(t); }; };
    const geo = { watchPosition: (ok: PositionCallback, bad: PositionErrorCallback) => { watches.set(++n, [ok, bad]); d.asked.push('place'); return n; }, clearWatch: (id: number) => { watches.delete(id); } };
    const r = recorderOf({
      open: async () => store, any: async () => true, key: { get: () => key.is, set: (id) => { key.is = id; } }, under: { get: () => key.under, set: (id) => { key.under = id; } }, me, now: () => clock.wall, ticks: () => clock.ticks, later, every: (go, ms) => later(go, ms, ms),
      lock: async (name) => { const has = locks.get(name); if (has && !has.gone) return null; locks.set(name, page); return () => { if (locks.get(name) === page) locks.delete(name); }; },
      tabs: { post: (x) => { for (const p of pages) if (p !== page && !p.gone) queueMicrotask(() => p.hear(structuredClone(x))); }, hear: (f) => { page.hear = f; } },
      place: (x) => pageSource({ ...x, geo: geo as never }), sensors: (x) => sensors({ ...x, later, bluetooth: undefined }), phone: null, awake: async () => { if (awake.refused) throw new Error('no'); awake.on++; return () => { awake.on--; }; }, power, hidden, leaving: (f) => { leavers.push(f); }, left: async () => 1e9, lasting: () => { d.asked.push('lasting'); },
      id: rideId, save: async (x) => { d.saved.push(x); await store.write([{ in: 'rides', drop: await rideId(x.account!, x.start) }]); }, call: (async () => { throw new CallFailed('offline'); }) as unknown as Call, holding, ...rest });
    r.hear((h) => { said.push(h); });
    const t = {
      r, me, hidden, power, holding, said, awake, watching: () => watches.size,
      /** The satellites say they're here. `old`: ms ago. */
      at(speed: number | null, { acc = 5, old = 0, to = metres, ele }: { acc?: number; old?: number; to?: number; ele?: number } = {}) { metres = to; if (!hidden.peek()) for (const [ok] of [...watches.values()]) ok({ timestamp: clock.wall - old, coords: { latitude: 51 + metres / DEGREE, longitude: -.1, accuracy: acc, altitude: ele ?? null, altitudeAccuracy: null, speed, heading: null } } as GeolocationPosition); },
      refuse(code: number) { for (const [, bad] of [...watches.values()]) bad({ code } as GeolocationPositionError); },
      /** So many seconds of it, at so many metres a second. */
      async go(secs: number, speed = 7) { for (let i = 0; i < secs; i++) { clock.wall += 1000; clock.ticks += 1000; t.at(speed, { to: metres + speed }); await run(); await turn(); } await settle(); },
      async hide(ms: number) { hidden.value = true; await settle(); clock.wall += ms; clock.ticks += ms; await turn(); hidden.value = false; await run(); await settle(); },
      /** It's gone, with whatever it was doing. */ die() { page.gone = true; watches.clear(); for (const x of [...timers]) if (x.of === page) timers.delete(x); }, /** closed as pages are meant to be */ async shut() { page.leave(); await settle(); t.die(); },
    };
    return t;
  }
  /** (as the browser's own would be, for ./db.ts) */
  const storage = { getItem: (k: string) => k === RIDE ? key.is : key.under, setItem: (k: string, v: string) => { key[k === RIDE ? 'is' : 'under'] = v; }, removeItem: (k: string) => { key[k === RIDE ? 'is' : 'under'] = null; } };
  return { ...d, clock, key, storage, pass, tab, settle, d };
}
