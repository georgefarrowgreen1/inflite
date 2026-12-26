// The maps kept on this device, outside any screen, so that one goes on being fetched whatever's open: ./kept.ts, joined to this page.
import { computed, effect } from '@preact/signals';
import { say } from '@inflite/ui';
import type { Line } from '@inflite/fit/route/line.ts';
import { kept, lasting, lock, me, online } from '../../data.ts';
import { piece } from './engine.ts';
import { mapsHere } from './kept.ts';

/** False where a browser keeps nothing. */
export const canKeepMaps = 'caches' in globalThis && lasting;
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('inflite-maps') : null, ASKED = 'maps.asked'; interface Told { off?: string }
export const maps = mapsHere({
  account: () => me.peek()?.account ?? '', now: Date.now, piece, file: (path) => fetch(path), lock, say, pause: (ms) => new Promise((ok) => setTimeout(ok, ms)), persist: () => { void navigator.storage?.persist?.().catch(() => false); }, told: (off) => channel?.postMessage({ off } satisfies Told),
  asked: { get: async () => await kept.get<string[]>(ASKED).catch(() => undefined) ?? [], set: async (ids) => { await kept.set(ASKED, ids); } },
});
const look = () => { if (canKeepMaps) void maps.look().catch(() => {}); };
channel?.addEventListener('message', ({ data: { off } }: MessageEvent<Told>) => { if (off) maps.stop(off); look(); });
// (what's going stops with whoever asked for it. The maps themselves have gone by then: session.ts and shell.tsx see to that)
let who: string | undefined; effect(() => { const now = me.value?.account ?? ''; if (now === who) return; const was = who; who = now; if (was) for (const id of maps.going.peek().keys()) maps.stop(id); look(); });
effect(() => { if (online.value) void maps.back(); });

/** The routes whose map is here, for a list of them. */
export const keptMaps = computed<ReadonlySet<string>>(() => new Set(maps.ready.value.keys()));
/** What `MapView` wants for its `kept`, or undefined. Read it while drawing. Looking at a route's map is using it, so it isn't the one that goes. */
export function keptFor(id: string): { to: 13 | 14 } | undefined { const to = maps.ready.value.get(id); if (to) queueMicrotask(() => { void maps.used(id).catch(() => {}); }); return to; }
/** Fetches it, and what's said about it is said wherever they are by then. */
export const keepMap = (id: string, title: string, line: Line): void => { void maps.keep(id, title, line); };
