// The way out: everything this page asks of the world goes through here, a few at a time, and each is given up on by a clock of its own.
/** What `look` and `send` need of the world. A test has one of its own. */
export interface World { get(url: string, init: RequestInit): Promise<Response>; now(): number }
export const world: World = { get: (url, init) => fetch(url, init), now: () => Date.now() };
/** Cloudflare lets six requests at once wait for an answer, and holds the rest back while their clocks run. So nothing's begun until it can
 *  really go: otherwise six that never answer would make everything after them look as if it hadn't either. */
const SIX = 6;
export type Turns = <T>(f: () => Promise<T>) => Promise<T>;
/** Whoever asks for a turn gets one, in the order they asked. */
export function turns(most = SIX): Turns {
  let going = 0; const waiting: (() => void)[] = [];
  return async (f) => { if (going < most) going++; else await new Promise<void>((go) => { waiting.push(go); }); try { return await f(); } finally { const next = waiting.shift(); if (next) next(); else going--; } };
}
/** Not a word in that long. */
export class Silent extends Error { override name = 'Silent'; }
/** Does it, or gives up on it after so long, whether or not it notices. */
export async function within<T>(ms: number, f: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const stop = new AbortController(); let t: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([f(stop.signal), new Promise<never>((_, no) => { t = setTimeout(() => { no(new Silent()); stop.abort(); }, ms); })]); } finally { clearTimeout(t); }
}
