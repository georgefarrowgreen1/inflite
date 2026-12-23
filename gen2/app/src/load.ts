// The one way to load a part of the app: its own file, fetched when it's wanted. data.ts gives it to everything here, and
// tools/lint-walls.mjs holds everything here to it.
//
// Some browsers remember for as long as a page is open that a file didn't come, and never ask for it again; and an update may
// have taken the old one away. So "Try again" alone may never work. What's left is opening the page afresh, which this offers. It's only
// done by itself for a screen that someone's opened (`reopen`), when that would put it right: the file's there and the browser won't ask,
// or InFlite answers that it isn't, as in the minute after a release and for a page from before one. A few times at most, and never with
// something in hand. (The same file under another address would load. But it would be a second copy, with a state of its own.)
import type { ReadonlySignal } from '@preact/signals';
import { CallFailed } from '@inflite/client';

export interface LoadDeps {
  online: ReadonlySignal<boolean>; /** this device keeps the app's own files, so they can be had with no connection */ kept(): boolean;
  /** what isn't on this device's disk yet, and waiting for that */ unwritten: ReadonlySignal<number>; written(): Promise<void>;
  /** what would be lost if the page went now, as a sentence. Whatever can write its own down begins to when it's asked */ inHand(): string | null;
  /** whether InFlite's first page can be had */ there(): Promise<boolean>; reload(): void;
  /** what's become of a part's files: see `look` */ look(from: From<unknown>): Promise<Found>; /** whether InFlite sends a newer page than this one */ newer(): Promise<boolean>;
  /** counts one more time that the page is opened again by itself; false when that's been enough */ again(): boolean;
  say(text: string, go?: () => void, label?: string): void; pause(ms: number): Promise<unknown>;
}
export type From<T> = () => Promise<T>;
export interface Load {
  /** Somebody's waiting for it. When it can't be had it throws a CallFailed, whose message can be shown as it is, and offers to open InFlite again. */
  <T>(from: From<T>): Promise<T>;
  /** The same, offering nothing: for when what asked says so itself, or does without. */
  quietly<T>(from: From<T>): Promise<T>;
  /** Nobody's asked for it yet. It waits for a connection first, so that a file isn't remembered as missing before it's wanted. Don't make anyone wait for this one. */
  later<T>(from: From<T>): Promise<T>;
  /** Once a file can be asked for: there's a connection, or they're kept here. */
  able(): Promise<void>;
  /** For a screen someone's waiting for, with what `quietly` threw: opens the page again by itself if that would put it right. Whether it did. */
  reopen(e: unknown): Promise<boolean>;
}
/** `here`: all of a part's files can be had. `gone`: InFlite answers, and one of them isn't there. `lost`: nothing answers, or it can't be told. */
export type Found = 'here' | 'gone' | 'lost';
/** Asks for a part's file and all it can't run without. (Its address is read from the import itself: only some browsers name it when it fails) */
export async function look(from: From<unknown>, base = import.meta.url, get: (u: string) => Promise<Response> = (u) => fetch(u)): Promise<Found> {
  const at = /\bimport\(\s*["'`]([^"'`$]+\.js)["'`]/.exec(String(from))?.[1], seen = new Set<string>(); let gone = false; if (!at) return 'lost';
  const visit = async (u: string): Promise<void> => { if (seen.has(u)) return; seen.add(u); const r = await get(u); if (!r.ok) { gone = true; return; } await Promise.all([...(await r.text()).matchAll(/\b(?:from|import)\s*["'](\.?\/[^"'\s]+\.js)["']/g)].map((m) => visit(new URL(m[1]!, u).href))); };
  try { await visit(new URL(at, base).href); return gone ? 'gone' : 'here'; } catch { return 'lost'; }
}
const TRIES = 9, SLOW = 1500, AGAIN = 'Open again', NOT_HERE = 'Part of InFlite didn’t arrive. Try again, or close InFlite and open it again.';

interface Loader { load: Load; afresh: () => Promise<boolean> }
export function loader(d: LoadDeps): Loader {
  // (what opening the page again would put right)
  const stale = new WeakSet<object>();
  const quietly = async <T>(from: From<T>): Promise<T> => {
    // (once more for a connection that dropped for a moment, where the browser will ask. Then, while InFlite says it isn't there, for as long as a wait can be)
    let was: unknown, here = false; for (let i = 1; ; i++) try { return await from(); } catch (e) {
      if (!d.online.peek()) throw new CallFailed('offline'); const no = new CallFailed('broken', NOT_HERE);
      // (the same fault twice is from the part itself, which did come)
      if (i > 1) { const is = e === was ? 'lost' : await d.look(from); if (is === 'lost') throw no; if (is === 'here' ? here : i > TRIES || await d.newer()) { stale.add(no); throw no; } here = is === 'here'; }
      was = e; if (!here) await d.pause(i > 1 ? 1000 : 400);
    }
  };
  const able = () => new Promise<void>((ok) => { if (d.kept()) return ok(); let stop = () => {}; stop = d.online.subscribe((on) => { if (on) { ok(); queueMicrotask(() => stop()); } }); });
  // (after whatever asked has said its own piece, which would otherwise take this one's place)
  const load = async <T>(from: From<T>): Promise<T> => { try { return await quietly(from); } catch (e) { if ((e as CallFailed).code !== 'offline') void d.pause(50).then(() => d.say('Part of InFlite didn’t arrive. Opening InFlite again should bring it.', press, AGAIN)); throw e; } };
  let going = false;
  async function afresh(): Promise<boolean> {
    if (going) return false; going = true; const no = (why: string) => { d.say(why, press, AGAIN); return false; }; void d.pause(SLOW).then(() => { if (going) d.say('Opening InFlite again'); });
    try {
      if (!d.online.peek()) return no('You’re offline. Nothing’s lost. Connect, then open InFlite again.'); if (!await d.there()) return no('InFlite can’t be reached just now. Nothing’s lost. Check your connection, then try again.');
      // (what's typed in a sealed note is locked before it's written, which takes a moment. What takes longer isn't waited for: it's said, and can be pressed again)
      let why = d.inHand(); for (let i = 0; i < 5 && (why || d.unwritten.peek()); i++) { await d.pause(150); await Promise.race([d.written(), d.pause(1000)]); why = d.inHand(); }
      if (why) return no(why); d.reload(); return true;
    } finally { going = false; }
  }
  const press = () => { void afresh(); };
  return { load: Object.assign(load, { quietly, able, later: async <T>(from: From<T>) => { await able(); return quietly(from); }, reopen: async (e: unknown) => typeof e === 'object' && !!e && stale.has(e) && !d.inHand() && d.again() && afresh() }), afresh };
}

// The app's own, once data.ts has said what's what. Until then, as in a test with no browser, a part is only loaded. (A file that
// such a test reads takes load from here, as data.ts needs a browser. Everything else has it from data.ts with the rest.)
let own: Loader = { load: Object.assign(<T>(from: From<T>) => from(), { quietly: <T>(from: From<T>) => from(), later: <T>(from: From<T>) => from(), able: async () => {}, reopen: async () => false }), afresh: async () => false };
export function loadWith(d: LoadDeps): void { own = loader(d); }
export const load: Load = Object.assign(<T>(from: From<T>) => own.load(from), { quietly: <T>(from: From<T>) => own.load.quietly(from), later: <T>(from: From<T>) => own.load.later(from), able: () => own.load.able(), reopen: (e: unknown) => own.load.reopen(e) });
/** Opens the page again, for someone who's pressed for it: only when it'll come back, and with nothing lost. */
export const afresh = (): Promise<boolean> => own.afresh();
