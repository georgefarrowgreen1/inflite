// Maps kept on this device, for a route with no connection: the land along it, and the engine that draws it. They show where someone
// rides, so they go when they sign out, and when anyone else signs in. No browser in it but its caches: here.ts gives it the rest.
//
// The land is at https://maps.kept/{z}/{x}/{y}, where engine.ts looks first, with a record for each route at …/route/{id} of the squares it
// needs. Routes near each other share squares, so one only goes when no route needs it. What draws them is under its own address,
// where the service worker looks. The map's own terms are what the limits are: four requests at a time, and 50 MB for one, asked for by hand.
import { batch, computed, signal, type ReadonlySignal } from '@preact/signals';
import type { Line } from '@inflite/fit/route/line.ts';
import { listOf } from '../words.ts';
import { CLOSEST, squaresBy, widerThan } from './tiles.ts';

declare const INFLITE_RADAR: string | undefined;
/** (as in engine.ts, which is what loads them) */
const FROM = typeof INFLITE_RADAR === 'undefined' ? '/gen1/weather/' : INFLITE_RADAR;
const NAME = 'inflite-maps', AT = 'https://maps.kept', WHOSE = `${AT}/whose`, DRAWN = `${AT}/drawn`, ROUTE = `${AT}/route/`;
const DRAWER = `${FROM}vendor/maplibre-gl`, ENGINE = [`${DRAWER}.mjs`, `${DRAWER}-shared.mjs`, `${DRAWER}-worker.mjs`, `${DRAWER}.css`];
/** (Western Europe's. For anything else the device's own letters are drawn) */
const LETTERS = ['Regular', 'Bold', 'Italic'].flatMap((s) => ['0-255', '256-511'].map((r) => `/fonts/Noto%20Sans%20${s}/${r}.pbf`));

/* ---- whose they are ---- */
/** Turned each time they're all let go, so that nothing begun before then is written after. */
let life = 0;
const whoseHere = async () => await caches.has(NAME) ? await (await caches.match(WHOSE, { cacheName: NAME }))?.text() ?? '' : null;
const owned = async (account: string) => { const whose = await whoseHere(); if (whose !== null && whose !== account) await forgetMaps(); };
/** Somewhere to put one, for that account. What anyone else had kept goes first. */
export async function openMaps(account: string): Promise<Cache> { await owned(account); const c = await caches.open(NAME); await c.put(WHOSE, new Response(account)); return c; }
/** For the shell, each time someone's in and there are maps here: what isn't theirs goes, and after an update what draws them is fetched again. */
export async function mapsFor(account: string): Promise<void> { await owned(account); if (await caches.has(NAME)) await renew().catch(() => {}); }
/** Every one of them, off this device. */
export async function forgetMaps(): Promise<void> { life++; await caches.delete(NAME); }
async function renew(): Promise<void> {
  const c = await caches.open(NAME), all = (await c.keys()).map((r) => r.url); if (!all.some((u) => u.startsWith(ROUTE))) return; const had = all.filter((u) => u.includes('/vendor/')), left = ENGINE.filter((f) => !had.some((u) => u.endsWith(f)));
  for (const f of left) await c.put(f, sound(await fetch(f))); for (const u of had) if (!ENGINE.some((f) => u.endsWith(f))) await c.delete(u);
}
/** (a page in place of a file is an address that's gone) */
const sound = (r: Response) => { if (!r.ok || r.headers.get('content-type')?.includes('text/html')) throw Object.assign(new Error('What draws the map didn’t come.'), { status: r.status }); return r; };

/* ---- what one needs ---- */
const MB = 1e6, ALONG = 500, WIDEST = 6, SQUARES = 600, ONE = 50 * MB, ALL = 200 * MB, AT_ONCE = 4, OLD = 90 * 864e5;
/** Roughly what a square takes here, unpacked: a wide one holds far more. */
const weighs = (square: string) => { const z = parseInt(square); return z === CLOSEST ? 4e4 : z === CLOSEST - 1 ? 5e4 : 15e4; };
export interface Plan { /** how close its closest squares are */ to: 13 | 14; /** the widest first, so that half of one is still a map */ tiles: string[]; /** bytes, roughly, with what draws it */ about: number }
/** The squares to keep for a route. Null when it's too long to keep one of, or there's no line. */
export function planOf(line: Line): Plan | null {
  const close = squaresBy(line, ALONG), wider = Array.from({ length: CLOSEST - WIDEST }, (_, i) => widerThan(close, CLOSEST - WIDEST - i)).flat(), whole = wider.length + close.length <= SQUARES, tiles = whole ? [...wider, ...close] : wider;
  return !close.length || tiles.length > SQUARES ? null : { to: whole ? 14 : 13, tiles, about: Math.min(ONE, tiles.reduce((n, t) => n + weighs(t), 0)) };
}
/** What draws them and its letters, once for them all. */
export const DRAWS = 1.8 * MB;

/* ---- keeping them ---- */
export interface KeptMap { id: string; title: string; /** when it was fetched, and last looked at, in ms */ day: number; used: number; to: 13 | 14; /** all of it came */ whole: boolean; size: number; /** each square with its bytes, 0 for one that hasn't come */ tiles: Record<string, number>; /** worked out as it's read: a square that came isn't here now */ short?: boolean }
/** Whether some of what a route goes by isn't in the map that's kept of it: the route was changed, or this device let some of it go. */
export const lacks = (r: KeptMap, plan: Plan): boolean => !!r.short || plan.tiles.some((t) => !(t in r.tiles) && (r.to === CLOSEST || !t.startsWith(`${CLOSEST}/`)));
/** `done` is 0 to 1. Without an `error` it's going. `offline`: the connection went; `down`: the map's own service; `full`: this device. */
export interface GoingMap { title: string; done: number; size: number; error?: 'offline' | 'down' | 'full' | 'large' }
export interface MapsDeps {
  account(): string; now(): number; piece(path: string): Promise<ArrayBuffer>; file(path: string): Promise<Response>; lock<T>(name: string, go: () => Promise<T>): Promise<T>; pause(ms: number): Promise<unknown>;
  say(text: string): void; /** asks the browser not to clear what's here by itself */ persist(): void; /** tells the other pages that something's changed, and which was taken off, in case one of them is fetching it */ told(off?: string): void;
  /** the routes someone wanted a map of here, kept apart from the maps: it's how one that's gone is known */ asked: { get(): Promise<string[]>; set(ids: string[]): Promise<void> };
}
interface Run { over: boolean; line: Line; title: string }
class Over extends Error {}
const isFull = (e: unknown) => (e as Error | null)?.name === 'QuotaExceededError', isLarge = (e: unknown) => !!(e as { large?: true } | null)?.large;

export function mapsHere(d: MapsDeps) {
  /** null while this device is still looking */
  const rows = signal<ReadonlyMap<string, KeptMap> | null>(null), gone = signal<ReadonlySet<string>>(new Set()), going = signal<ReadonlyMap<string, GoingMap>>(new Map()), draws = signal(0), runs = new Map<string, Run>(), lost = new Map<string, Run>(), /** being had afresh: some of its squares are between the old and the new */ afresh = new Set<string>();
  const ready = computed<ReadonlyMap<string, { to: 13 | 14 }>>(() => new Map([...rows.value ?? []].flatMap(([id, r]) => r.whole ? [[id, { to: r.to }] as const] : [])));
  const weigh = (all: Iterable<KeptMap>) => { const once = new Map<string, number>(); for (const r of all) for (const [t, n] of Object.entries(r.tiles)) once.set(t, Math.max(n, once.get(t) ?? 0)); let n = 0; for (const x of once.values()) n += x; return n; }, size = computed(() => weigh((rows.value ?? new Map<string, KeptMap>()).values()) + draws.value);
  const isOld = (r: KeptMap) => d.now() - r.day > OLD, show = (id: string, g: GoingMap | null) => { const all = new Map(going.peek()); if (g) all.set(id, g); else all.delete(id); going.value = all; };
  const put = (c: Cache, { short: _, ...r }: KeptMap) => c.put(ROUTE + encodeURIComponent(r.id), new Response(JSON.stringify(r)));
  /** For the moment it takes to write down what a route needs, or to let go of what none does: at once, each could undo the other. */
  const brief = <T>(go: () => Promise<T>) => d.lock(`${NAME} list`, go);

  async function look(): Promise<void> {
    const mine = life, all = new Map<string, KeptMap>(), asked = await d.asked.get(); let n = 0;
    if (await whoseHere() === d.account()) { const c = await caches.open(NAME), here = new Set((await c.keys()).map((r) => r.url)); for (const url of here) if (url.startsWith(ROUTE)) { const r = await (await c.match(url))?.json().catch(() => null) as KeptMap | null | undefined; if (!r?.id || !r.tiles) continue; if (!afresh.has(r.id) && Object.entries(r.tiles).some(([t, size]) => size && !here.has(`${AT}/${t}`))) r.short = true; all.set(r.id, r); } n = Number(await (await c.match(DRAWN))?.text() ?? 0) || 0; }
    if (mine === life) batch(() => { rows.value = all; draws.value = n; gone.value = new Set(asked.filter((id) => !all.has(id))); });
  }
  const wants = async (id: string, on: boolean) => { const had = await d.asked.get(); if (had.includes(id) !== on) await d.asked.set(on ? [...had, id] : had.filter((x) => x !== id)); };
  /** Of these squares, those no route needs go. `but`: as if that one had gone. */
  async function spare(c: Cache, squares: readonly string[], but?: string) { const rest = [...rows.peek()?.values() ?? []].filter((x) => x.id !== but); for (const t of squares) if (!rest.some((x) => t in x.tiles)) await c.delete(`${AT}/${t}`); }
  /** Its record goes, and every square of its that no other route needs. With the last, so does what draws them. */
  const drop = (c: Cache, id: string, brought: readonly string[] = []) => brief(async () => {
    await look(); const all = rows.peek() ?? new Map<string, KeptMap>(), squares = [...brought, ...Object.keys(all.get(id)?.tiles ?? {})]; if (![...all.keys(), ...runs.keys()].some((x) => x !== id)) { await caches.delete(NAME); return; }
    await c.delete(ROUTE + encodeURIComponent(id)); await spare(c, squares, id);
  });
  /** Which would have to go for `more` bytes to fit, the longest unused first. */
  function toMakeRoom(id: string, more: number): KeptMap[] {
    const all = [...rows.peek()?.values() ?? []], out: KeptMap[] = [], left = () => all.filter((r) => !out.includes(r)), old = all.filter((r) => r.id !== id && !runs.has(r.id)).sort((a, b) => a.used - b.used);
    while (old.length && weigh(left()) + draws.peek() + more > ALL) out.push(old.shift()!); return out;
  }

  /** Fetches the map of a route, or what's left of it, or what it lacks, or all of it afresh when it's here already. True once it's here. It goes on whatever screen's open, and never throws. */
  async function keep(id: string, title: string, line: Line): Promise<boolean> {
    if (runs.has(id)) return false; let mine = life; const plan = planOf(line), run: Run = { over: false, line, title }, sure = () => { if (run.over || mine !== life) throw new Over(); }; if (!plan) { show(id, { title, done: 0, size: 0, error: 'large' }); return false; }
    runs.set(id, run); lost.delete(id); show(id, { title, done: 0, size: 0 });
    let c: Cache | undefined, was: KeptMap | undefined, row: KeptMap | undefined; const begun = d.now();
    try {
      return await d.lock(NAME, async () => { try {
        sure(); const whose = await whoseHere(); if (whose !== null && whose !== d.account()) { sure(); const away = forgetMaps(); mine = life; await away; } await look(); was = rows.peek()?.get(id); /* (another page may have done it while this one waited) */ if (was?.whole && was.day > begun) return true; const first = !rows.peek()?.size, fill = !!was?.whole && lacks(was, plan) && !isOld(was), again = !!was?.whole && !fill, before = Object.keys(was?.tiles ?? {}); if (was?.whole) afresh.add(id);
        const tiles: Record<string, number> = Object.fromEntries(plan.tiles.map((t) => [t, 0])); row = { id, title, day: fill ? was!.day : d.now(), used: d.now(), to: plan.to, whole: false, size: 0, tiles };
        // (written down before any of it's fetched, so that whatever happens it's known what came for it)
        const cache = c = await brief(async () => { const to = await openMaps(d.account()); sure(); if (!was?.whole) { await put(to, row!); rows.value = new Map(rows.peek()).set(id, row!); await spare(to, before); } return to; }); if (!was?.whole) await wants(id, true); if (first) d.persist(); d.told();
        let had = 0, close = true; const n = plan.tiles.length + 1, tell = () => { if (!run.over) show(id, { title, done: Math.min(1, had / n), size: row!.size }); };
        const get = async (path: string): Promise<ArrayBuffer | null> => { for (let i = 0; ; i++) try { return await d.piece(path); } catch (e) { sure(); const { status } = e as { status?: number }; if (status === 404 || status === 410) return null; if (i) throw e; await d.pause(1500); sure(); } };
        await drawn(cache, get, sure); had++; tell();
        const next = plan.tiles.values(), one = async () => {
          for (const t of next) {
            if (!close && t.startsWith(`${CLOSEST}/`)) return; const at = `${AT}/${t}`, here = await cache.match(at); let b: ArrayBuffer | null;
            // (one that's here is only fetched again for a map that's to be had afresh, and is put back if it can't be: piece looks here first)
            if (here && !again) b = await here.arrayBuffer(); else { if (here) await cache.delete(at); try { b = await get(`/${t}`); sure(); } catch (e) { if (here && mine === life) await cache.put(at, here); throw e; } if (b) await cache.put(at, new Response(b)); else if (here) await cache.put(at, here); } sure();
            tiles[t] = b?.byteLength ?? 0; row!.size += tiles[t]!; had++; if (row!.size > ONE) { if (!t.startsWith(`${CLOSEST}/`)) throw Object.assign(new Error('More than one map may be.'), { large: true }); close = false; } tell();
          }
        };
        // (each finishes what it's on before it's said how it went, so nothing's written after)
        const ends = await Promise.allSettled(Array.from({ length: AT_ONCE }, one)), bad = ends.find((e) => e.status === 'rejected'); if (bad) throw bad.reason; sure();
        const cut = close ? [] : plan.tiles.filter((t) => t.startsWith(`${CLOSEST}/`)); if (!close) { for (const t of cut) { row.size -= tiles[t]!; delete tiles[t]; } row.to = 13; }
        row.whole = true; row.used = d.now(); if (!fill) row.day = row.used; const out = await brief(async () => { await look(); sure(); await put(cache, row!); rows.value = new Map(rows.peek()).set(id, row!); await spare(cache, [...before, ...cut]); return toMakeRoom(id, 0); }); for (const r of out) await drop(cache, r.id); sure(); await wants(id, true); await look(); d.say(`The map of “${title}” is on this device${out.length ? `. ${listOf(out.map((r) => `“${r.title}”`))} came off to make room` : ''}`); return true;
      } catch (e) {
        // (before anyone else has a turn, or one that's stopped would take away what was brought for the same one, asked for again)
        afresh.delete(id); if (mine === life && c && row && was?.whole) await brief(async () => { await look(); await spare(c!, plan.tiles); }).catch(() => {});
        else if (mine === life && c && row) { if (run.over || isFull(e) || isLarge(e)) { await wants(id, false).catch(() => {}); await drop(c, id, plan.tiles).catch(() => {}); } else await put(c, row).catch(() => {}); } throw e;
      } });
    } catch (e) {
      if (mine !== life) return false; const error = isFull(e) ? 'full' : isLarge(e) ? 'large' : (e as { status?: number }).status ? 'down' : 'offline'; if (!run.over) { if (error === 'offline') lost.set(id, run); show(id, { title, done: going.peek().get(id)?.done ?? 0, size: row?.size ?? 0, error }); }
      await look().catch(() => {}); return false;
    } finally { afresh.delete(id); if (runs.get(id) === run) { runs.delete(id); if (!run.over && !going.peek().get(id)?.error) show(id, null); } d.told(); }
  }
  /** What draws a map, and its letters, unless they're here. Without letters names are only plainer, so they're never waited for twice. */
  async function drawn(c: Cache, get: (path: string) => Promise<ArrayBuffer | null>, sure: () => void) {
    let n = 0; const add = async (at: string, from: () => Promise<Response | null>) => { let r = await c.match(at) ?? null; if (!r) { r = await from(); sure(); if (!r) return; await c.put(at, r.clone()); } n += (await r.arrayBuffer()).byteLength; };
    for (const f of ENGINE) await add(f, async () => sound(await d.file(f))); for (const f of LETTERS) await add(AT + f, async () => { const b = await get(f).catch((e: unknown) => { sure(); if ((e as { status?: number }).status) return null; throw e; }); return b && new Response(b); });
    await c.put(DRAWN, new Response(String(n))); draws.value = n;
  }
  /** Stops it, and takes back what it had brought. A map that was here before, and was being fetched afresh, stays. */
  function stop(id: string): void { const run = runs.get(id); if (run) { run.over = true; runs.delete(id); } lost.delete(id); show(id, null); }
  async function takeOff(id: string): Promise<void> {
    stop(id); await wants(id, false); if (await whoseHere() === d.account()) await drop(await caches.open(NAME), id); await look(); d.told(id);
  }
  return {
    rows: rows as ReadonlySignal<ReadonlyMap<string, KeptMap> | null>, gone: gone as ReadonlySignal<ReadonlySet<string>>, going: going as ReadonlySignal<ReadonlyMap<string, GoingMap>>, /** what can be drawn with no connection */ ready, /** bytes, with what they share counted once */ size,
    look, keep, stop, takeOff, toMakeRoom,
    /** What went wrong has been read. */ clear: (id: string) => { if (!runs.has(id)) { lost.delete(id); show(id, null); } },
    /** There's a connection again: what lost it goes on. */
    back: async () => { for (const [id, r] of [...lost]) if (!runs.has(id)) await keep(id, r.title, r.line); },
    /** Whether it was fetched so long ago that roads may have changed. It's only ever offered: fetching one is asked for by hand. */
    old: (id: string) => { const r = rows.peek()?.get(id); return !!r?.whole && isOld(r); },
    /** It's being looked at, so it isn't the one to go. */
    async used(id: string): Promise<void> { const r = rows.peek()?.get(id); if (!r?.whole || runs.has(id) || d.now() - r.used < 36e5 || await whoseHere() !== d.account()) return; const now = { ...r, used: d.now() }, mine = life; await brief(async () => { if (mine !== life || runs.has(id) || !await caches.has(NAME)) return; const c = await caches.open(NAME); if (!await c.match(ROUTE + encodeURIComponent(id))) return; await put(c, now); rows.value = new Map(rows.peek()).set(id, now); }); },
  };
}
export type MapsHere = ReturnType<typeof mapsHere>;
