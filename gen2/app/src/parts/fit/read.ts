// Training files and samples, read off the page's own thread. One worker (./work.ts), made when there's something to read and let go of
// a minute after the last of it, so that whoever never opens Fitness never has one.
//
//   for await (const f of readFiles(files)) …       what's in each, a file at a time; a zip gives one for each file in it. Never throws for a bad file
//   await traces(activity, { in: 'compare' })       its samples: from this device when it has them, and otherwise from InFlite, and kept
//   await against(ride, best, { ftp })               where it went, evenly along it, and their best round there beside it
//   await pace.plan(…), .goal(…), .flats(…), .beside(…)   the pacing model
//
// Whatever's asked again in the same place (`in`) while the last is still being worked out takes over from it, and the one before gives
// undefined: only the newest answer is ever drawn. ./bring.ts is the list of files someone's adding.
import type { FitActivity } from '@inflite/contract';
import { CallFailed, failed } from '@inflite/client';
import { load } from '../../load.ts';
import type { TraceStore } from './kept.ts';
import type { Against, Asked, Beside, Found, Jobs, Port, Taken, Told, Traces } from './work.ts';
export type { Against, Beside, Did, Found, Taken, Traces } from './work.ts';

/** What `traces` needs to know of one: a whole FitActivity, or a FitBrief from a list. */
export type Traced = Pick<FitActivity, 'id' | 'sport' | 'indoor' | 'recorded'> & Partial<Pick<FitActivity, 'sources'>>;
/** `n`: which of the files it was given it's from. */
export type FoundIn = Found & { n: number };
export type Chosen = { file: Blob; name: string };
type Worker_ = Port & { terminate(): void };
export interface ReadDeps {
  make(): Worker_; /** gives what calls it off */ later(go: () => void, ms: number): () => void;
  /** packed, as InFlite has them */ fetch(id: string, signal: AbortSignal): Promise<ArrayBuffer>;
  /** a recording of it that's still on this device, waiting to go up */ waiting(id: string, account: string): Promise<ArrayBuffer | null>;
  kept: TraceStore; account(): string | null;
}
export const IDLE = 60e3;
const LOST = 'This device couldn’t finish reading that. Try again.';
/** Which recording InFlite uses for it, so that one that's been joined by a better one is asked for again. */
const markOf = (a: Traced) => a.sources?.filter((s) => s.used).map((s) => `${s.source}:${s.ref}`).join(' ') ?? null;

export function reader(d: ReadDeps) {
  interface At { port: Worker_; waits: Map<number, { ok(m: Told): void; no(e: unknown): void }>; rest(): void } let now: At | null = null, count = 0, jobs = 0;
  function worker(): At {
    if (now) return now; const port = d.make(), at: At = { port, waits: new Map(), rest: () => {} };
    // (it couldn't be fetched, or it ran out of room: whatever comes next has a new one)
    const lost = () => { if (now === at) now = null; at.rest(); port.terminate(); for (const w of at.waits.values()) w.no(new CallFailed('broken', LOST)); at.waits.clear(); };
    port.addEventListener('message', ({ data }: MessageEvent<Told>) => { const w = at.waits.get(data.id); at.waits.delete(data.id); w?.ok(data); }); port.addEventListener('error', lost); port.addEventListener('messageerror', lost); return now = at;
  }
  async function* run<K extends keyof Jobs>(what: K, ask: Jobs[K]['ask'], signal?: AbortSignal): AsyncGenerator<Jobs[K]['got'], Jobs[K]['done']> {
    signal?.throwIfAborted(); const at = worker(), id = ++count; at.rest(); jobs++; let ended = false;
    const step = (m: Asked) => new Promise<Told>((ok, no) => { at.waits.set(id, { ok, no }); at.port.postMessage(m); });
    const stop = () => { at.waits.get(id)?.no(signal!.reason); at.waits.delete(id); }; signal?.addEventListener('abort', stop);
    try {
      let m = await step({ id, do: what, ask } as Asked);
      while ('got' in m) { yield m.got as Jobs[K]['got']; signal?.throwIfAborted(); if (now !== at) throw new CallFailed('broken', LOST); m = await step({ id }); }
      ended = true; if ('error' in m) throw new CallFailed(m.error, m.say); return m.done as Jobs[K]['done'];
    } finally {
      signal?.removeEventListener('abort', stop); jobs--; at.waits.delete(id);
      if (now === at) { if (!ended) at.port.postMessage({ id, stop: true } satisfies Asked); if (!jobs) at.rest = d.later(() => { if (now === at) now = null; at.port.terminate(); }, IDLE); }
    }
  }
  const whole = async <K extends keyof Jobs>(what: K, ask: Jobs[K]['ask'], signal?: AbortSignal): Promise<Jobs[K]['done']> => { const r = await run(what, ask, signal).next(); if (!r.done) throw new Error('it has more to say'); return r.value; };

  const places = new Map<string, AbortController>();
  /** The answer, or undefined when something newer has been asked for there since. */
  async function newest<T>(place: string, go: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> {
    places.get(place)?.abort(); const c = new AbortController(); places.set(place, c);
    try { const r = await go(c.signal); return c.signal.aborted ? undefined : r; } catch (e) { if (c.signal.aborted) return undefined; throw e; } finally { if (places.get(place) === c) places.delete(place); }
  }

  /** Those on their way, by whose they are and which recording: whoever else wants one meanwhile waits for the same. It's called off once nobody does. */
  interface Coming { bytes: Promise<ArrayBuffer>; off: AbortController; waits: number } const coming = new Map<string, Coming>();
  function join(key: string, id: string): { bytes(signal: AbortSignal): Promise<ArrayBuffer>; leave(): void } {
    let it = coming.get(key); if (!it) { const off = new AbortController(), made: Coming = { bytes: d.fetch(id, off.signal), off, waits: 0 }; made.bytes.catch(() => { if (coming.get(key) === made) coming.delete(key); }); coming.set(key, it = made); } const its = it; its.waits++;
    return { bytes: async (signal) => { let gone = () => {}; try { return await Promise.race([its.bytes, new Promise<never>((_, no) => { gone = () => no(signal.reason); signal.addEventListener('abort', gone); })]); } finally { signal.removeEventListener('abort', gone); } }, leave: () => { if (--its.waits) return; if (coming.get(key) === its) coming.delete(key); its.off.abort(); } };
  }
  /** Its samples as they come, tried with `use`. `old`: from before, and InFlite couldn't be asked whether there's a better one. */
  async function samples<T>(a: Traced, signal: AbortSignal, use: (packed: ArrayBuffer) => Promise<T>): Promise<{ got: T; old: boolean } | null> {
    const who = d.account(); if (!who) throw new CallFailed('signed_out'); const fine = async (b: ArrayBuffer) => { try { return { got: await use(b) }; } catch (e) { if (signal.aborted) throw e; return null; } };
    const here = await d.waiting(a.id, who).catch(() => null), ours = here && await fine(here); if (ours) return { ...ours, old: false }; if (!a.recorded) return null;
    const mark = markOf(a), had = await d.kept.get(a.id, who), good = had && (mark === null || had.mark === mark) ? await fine(had.bytes) : null; if (good) return { ...good, old: false }; signal.throwIfAborted();
    // (it's let go of only once it's kept, so whoever comes meanwhile never has it fetched again)
    const it = join(`${who} ${a.id} ${mark ?? ''}`, a.id); try { let bytes: ArrayBuffer; try { bytes = await it.bytes(signal); } catch (e) {
      const { code } = failed(e); if (signal.aborted) throw e; if (code === 'not_found') { await d.kept.drop(a.id); return null; }
      const was = had && await fine(had.bytes); if (was) return { ...was, old: true }; throw e;
    }
    const got = await use(bytes); if (d.account() === who) await d.kept.put({ id: a.id, account: who, mark: mark ?? had?.mark ?? '', bytes }); return { got, old: false }; } finally { it.leave(); }
  }
  type In = { /** which part of the screen it's for: two side by side need one each */ in?: string };
  return {
    /** What's in these, in order. One that can't be read says so in `say`, and the rest go on. */
    async *readFiles(files: readonly Chosen[], { signal }: { signal?: AbortSignal } = {}): AsyncGenerator<FoundIn, void> {
      for (const [n, { file, name }] of files.entries()) try { for await (const f of run('read', { file, name }, signal)) yield { ...f, n }; } catch (e) { if (signal?.aborted) return; yield { n, at: -1, zip: false, name, size: file.size, sum: '', is: 'no', say: failed(e).message }; }
    },
    /** The bytes of some of the files in one, by where they were in it. `sum`: as they were then. */
    takeFiles: ({ file, name }: Chosen, want: { at: number; sum: string }[], { signal }: { signal?: AbortSignal } = {}): AsyncGenerator<Taken, void> => run('take', { file, name, want }, signal),
    /** Null: there's no recording of it. */
    traces: (a: Traced, o: In = {}): Promise<(Traces & { old: boolean }) | null | undefined> => newest(`traces ${o.in ?? ''}`, async (signal) => { const r = await samples(a, signal, (packed) => whole('trace', { packed, sport: a.sport, indoor: a.indoor }, signal)); return r && { ...r.got, old: r.old }; }),
    /** Where one went, and `best` beside it where that's the same way round (`same` says so). Null: it has no recording, or one that doesn't say where. */
    against: (a: Traced, best: Traced | null, by: Jobs['against']['ask']['by'], o: In = {}): Promise<Against | null | undefined> => newest(`against ${o.in ?? ''}`, async (signal) => {
      const theirs = best && await samples(best, signal, async (packed) => packed), r = await samples(a, signal, (packed) => whole('against', { packed, ...(theirs ? { best: theirs.got } : {}), sport: a.sport, by }, signal)); return r?.got ? best && !theirs ? { ...r.got, same: false } : r.got : null;
    }),
    pace: {
      plan: (ask: Jobs['plan']['ask'], o: In = {}) => newest(`plan ${o.in ?? ''}`, (s) => whole('plan', ask, s)),
      /** The threshold they'd need, to do it in `secs`. Null: nobody could. */
      goal: (ask: Jobs['goal']['ask'], o: In = {}) => newest(`goal ${o.in ?? ''}`, (s) => whole('goal', ask, s)),
      flats: (ask: Jobs['flats']['ask'], o: In = {}) => newest(`flats ${o.in ?? ''}`, (s) => whole('flats', ask, s)),
      /** The ride against its plan. Null: there's no recording of it. */
      beside: (a: Traced, plan: Jobs['beside']['ask']['plan'], o: In = {}): Promise<Beside | null | undefined> => newest(`beside ${o.in ?? ''}`, async (s) => {
        const got = (await samples(a, s, (packed) => whole('beside', { plan, packed }, s)))?.got ?? null; if (got && 'why' in got) throw new CallFailed('cannot', got.why); return got;
      }),
    },
  };
}

/* ---- this page's ---- */
declare const INFLITE_FIT_WORK: string; type Reader = ReturnType<typeof reader>; let mine: Promise<Reader> | null = null;
const page = (): Promise<Reader> => mine ??= (async () => {
  const [{ call, me }, { openRides }, { browserTraces }] = await Promise.all([load.quietly(() => import('../../data.ts')), load.quietly(() => import('../ride/db.ts')), load.quietly(() => import('./kept.ts'))]);
  return reader({
    make: () => new Worker(INFLITE_FIT_WORK, { type: 'module' }) as Worker_, later: (go, ms) => { const t = setTimeout(go, ms); return () => clearTimeout(t); }, account: () => me.peek()?.account ?? null, kept: browserTraces(),
    fetch: async (id, signal) => (await call('fitness.streams', { params: { id }, signal })).arrayBuffer().catch((e: unknown) => { throw signal.aborted ? e : new CallFailed('offline'); }),
    // (`waiting` gives them without their files, which may be 25 MB each, and `one` a whole one)
    async waiting(id, account) {
      const db = await openRides(), s = (await db.waiting(account)).find((x) => (x.item ?? x.id) === id); return s ? (await db.one(s.id))?.file ?? null : null;
    },
  });
})().catch((e: unknown) => { mine = null; throw e; });
export const readFiles: Reader['readFiles'] = async function* (files, o) { yield* (await page()).readFiles(files, o); };
export const takeFiles: Reader['takeFiles'] = async function* (from, want, o) { yield* (await page()).takeFiles(from, want, o); };
export const traces: Reader['traces'] = async (a, o) => (await page()).traces(a, o);
export const against: Reader['against'] = async (a, b, by, o) => (await page()).against(a, b, by, o);
export const pace: Reader['pace'] = { plan: async (a, o) => (await page()).pace.plan(a, o), goal: async (a, o) => (await page()).pace.goal(a, o), flats: async (a, o) => (await page()).pace.flats(a, o), beside: async (a, p, o) => (await page()).pace.beside(a, p, o) };
