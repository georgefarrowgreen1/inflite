// The one way to load a part of the app: its own file, fetched when it's wanted. data.ts gives it to everything here, and
// tools/lint-walls.mjs holds everything here to it.
//
// Some browsers remember for as long as a page is open that a file didn't come, and never ask for it again; and an update may
// have taken the old one away. So "Try again" alone may never work. What's left is opening the page afresh, which this offers and
// never does by itself. (The same file under another address would load. But it would be a second copy, with a state of its own.)
import type { ReadonlySignal } from '@preact/signals';
import { CallFailed } from '@inflite/client';

export interface LoadDeps {
  online: ReadonlySignal<boolean>; /** this device keeps the app's own files, so they can be had with no connection */ kept(): boolean;
  /** what isn't on this device's disk yet, and waiting for that */ unwritten: ReadonlySignal<number>; written(): Promise<void>;
  /** what would be lost if the page went now, as a sentence. Whatever can write its own down begins to when it's asked */ inHand(): string | null;
  /** whether InFlite's first page can be had */ there(): Promise<boolean>; reload(): void;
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
}
const SLOW = 1500, AGAIN = 'Open again', NOT_HERE = 'Part of InFlite didn’t arrive. Try again, or close InFlite and open it again.';

interface Loader { load: Load; afresh: () => Promise<void> }
export function loader(d: LoadDeps): Loader {
  const quietly = async <T>(from: From<T>): Promise<T> => {
    // (once more for a connection that dropped for a moment, where the browser will ask)
    for (let i = 0; ; i++) try { return await from(); } catch { if (!d.online.peek()) throw new CallFailed('offline'); if (i) throw new CallFailed('broken', NOT_HERE); await d.pause(400); }
  };
  const able = () => new Promise<void>((ok) => { if (d.kept()) return ok(); let stop = () => {}; stop = d.online.subscribe((on) => { if (on) { ok(); queueMicrotask(() => stop()); } }); });
  // (after whatever asked has said its own piece, which would otherwise take this one's place)
  const load = async <T>(from: From<T>): Promise<T> => { try { return await quietly(from); } catch (e) { if ((e as CallFailed).code !== 'offline') void d.pause(50).then(() => d.say('Part of InFlite didn’t arrive. Opening InFlite again should bring it.', press, AGAIN)); throw e; } };
  let going = false;
  async function afresh(): Promise<void> {
    if (going) return; going = true; const no = (why: string) => d.say(why, press, AGAIN); void d.pause(SLOW).then(() => { if (going) d.say('Opening InFlite again'); });
    try {
      if (!d.online.peek()) return no('You’re offline. Nothing’s lost. Connect, then open InFlite again.'); if (!await d.there()) return no('InFlite can’t be reached just now. Nothing’s lost. Check your connection, then try again.');
      // (what's typed in a sealed note is locked before it's written, which takes a moment. What takes longer isn't waited for: it's said, and can be pressed again)
      let why = d.inHand(); for (let i = 0; i < 5 && (why || d.unwritten.peek()); i++) { await d.pause(150); await Promise.race([d.written(), d.pause(1000)]); why = d.inHand(); }
      if (why) return no(why); d.reload();
    } finally { going = false; }
  }
  const press = () => { void afresh(); };
  return { load: Object.assign(load, { quietly, able, later: async <T>(from: From<T>) => { await able(); return quietly(from); } }), afresh };
}

// The app's own, once data.ts has said what's what. Until then, as in a test with no browser, a part is only loaded. (A file that
// such a test reads takes load from here, as data.ts needs a browser. Everything else has it from data.ts with the rest.)
let own: Loader = { load: Object.assign(<T>(from: From<T>) => from(), { quietly: <T>(from: From<T>) => from(), later: <T>(from: From<T>) => from(), able: async () => {} }), afresh: async () => {} };
export function loadWith(d: LoadDeps): void { own = loader(d); }
export const load: Load = Object.assign(<T>(from: From<T>) => own.load(from), { quietly: <T>(from: From<T>) => own.load.quietly(from), later: <T>(from: From<T>) => own.load.later(from), able: () => own.load.able() });
/** Opens the page again, for someone who's pressed for it: only when it'll come back, and with nothing lost. */
export const afresh = (): Promise<void> => own.afresh();
