// What the tests of what a device keeps and shows of Chat share: a page that follows the real service, with everything a browser does for it in the test's own
// hands: the time, the connection, whether anybody's looking, and what's on its way when something else happens. (Invented people, all of them.)
import assert from 'node:assert/strict'; import { signal } from '@preact/signals';
import type { LiveNote, RouteName } from '@inflite/contract'; import { CallFailed, type Call } from '@inflite/client';
import type { Talking } from '../../services/chat/test/talk.ts';
import type { Home } from '../src/chat/home.ts'; import { memoryChats, type ChatDb, type Write } from '../src/chat/store.ts'; import { wire, type WireDeps } from '../src/chat/wire.ts';

export const turn = () => new Promise<void>((ok) => { setTimeout(ok); });
/** One at a time by name, for every tab of a device. */
export function locks() { const last = new Map<string, Promise<unknown>>(); return <T>(name: string, go: () => Promise<T>): Promise<T> => { const mine = (last.get(name) ?? Promise.resolve()).then(go, go); last.set(name, mine.catch(() => {})); return mine; }; }
/** Waiting that ends when the test says that so long has gone by. */
export function waits(now: () => number) {
  const all = new Set<{ at: number; go(): void }>();
  return { all, pause: (ms: number) => new Promise<void>((ok) => { if (ms <= 0) return void setTimeout(ok); all.add({ at: now() + ms, go: ok }); }), due() { for (const x of [...all].sort((a, b) => a.at - b.at)) if (x.at <= now()) { all.delete(x); x.go(); } } };
}
export interface Way { /** before it's asked */ before?(n: RouteName, ask: Record<string, never>): unknown; /** it's been done, and the answer's on its way */ after?(n: RouteName, ask: Record<string, never>, answer: unknown): unknown }
export type Page = ReturnType<typeof page>;
export function page(w: Talking, me: string, o: { db?: ChatDb; lock?: ReturnType<typeof locks>; off?: true; hidden?: true; sparing?: true; way?: Way; deps?: Partial<WireDeps> } = {}) {
  const db = o.db ?? memoryChats(), locked = o.lock ?? locks(), online = signal(!o.off), seen = signal(!o.hidden), asked: string[] = [], homes: Home[] = [], hears = new Set<(n: LiveNote) => void>(), misses = new Set<() => void>(), way: Way = o.way ?? {}, time = waits(w.now), written: Write[][] = []; let busy = 0, over = false, ended = 0;
  /** (what's being locked or opened isn't done in turns of the page, so whoever has a lock isn't finished) */ const lock = <T>(name: string, go: () => Promise<T>): Promise<T> => { busy++; return locked(name, go).finally(() => { busy--; }); };
  db.heard((x) => { written.push(x); });
  const call = (async (n: RouteName, ask: Record<string, never> = {}) => {
    busy++; try {
      const there = () => { if (!online.peek() || over) throw new CallFailed('offline'); }; there(); asked.push(`${n}${JSON.stringify({ ...ask, params: undefined }).slice(0, 80)}`); await way.before?.(n, ask); there();
      const r = await w.ask(me, n as 'chat.sync', structuredClone(ask) as never), a = r.ok ? structuredClone(r.body) : null; await way.after?.(n, ask, a); there(); if (!r.ok) throw new CallFailed(r.error.code, r.error.message, r.error); return a;
    } finally { busy--; }
  }) as unknown as Call;
  const it = wire({ db, account: me, call, lock, homeIs: (h) => { homes.push(h); }, live: (f) => { hears.add(f); return () => { hears.delete(f); }; }, missed: (f) => { misses.add(f); return () => { misses.delete(f); }; }, online, seen, sparing: () => !!o.sparing, ended: () => { ended++; }, now: w.now, pause: time.pause, ...o.deps });
  const p = {
    me, db, lock, call, wire: it, online, seen, asked, homes, way, time, written, get ended() { return ended; },
    hear: (n: LiveNote) => { for (const f of [...hears]) f(n); }, told: () => { for (const f of [...hears]) f({ t: 'changed', kind: 'chat' }); }, missed: () => { for (const f of [...misses]) f(); },
    /** until nothing's on its way, and nothing more's come of what was */
    async rest() { for (let still = 0, n = 0; still < 6; still = busy ? 0 : still + 1) { await turn(); assert.ok(++n < 4000, 'it never rests'); } },
    /** so long goes by */ async pass(ms: number) { w.pass(ms); time.due(); await p.rest(); },
    /** gone through everything there is to fetch, with its breaths between */ async whole() { for (let i = 0; i < 80; i++) { await p.rest(); if ((await db.all('chats')).length && !it.lookingBack.peek()) return; await p.pass(1000); } throw new Error('it never got to the end'); },
    /** all of it as it is here, to lay beside another's */
    async all() { const some = <T extends object>(a: T[], id: (x: T) => string) => Object.fromEntries(a.map((x) => [id(x), x] as const).sort(([a], [b]) => a < b ? -1 : 1)); return { chats: some(await db.all('chats'), (c) => c.id), said: some(await db.all('said'), (s) => s.id), marks: some(await db.all('marks'), (m) => `${m.msg} ${m.by}`), asks: some(await db.all('asks'), (a) => a.id), later: some(await db.all('later'), (l) => l.id), kept: some((await db.all('kept')).filter((k) => k.box), (k) => k.name) }; },
    async said(chat: string) { return (await db.page(chat, { most: Infinity })).map((s) => s.id); },
    stop() { over = true; it.stop(); },
  };
  return p;
}
