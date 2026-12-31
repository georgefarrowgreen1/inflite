// Where Chat lives: in the older InFlite, through its own client (../chat-gen1.ts), or here (./index.ts). A chat has two ends, so it's one
// answer for everyone, and it can change, either way, while a page is open. This device remembers the last one, so that a chat opens at
// once and with no connection. The shell follows it; whatever's drawn for one or the other reads `home`.
import { effect, signal, type ReadonlySignal } from '@preact/signals';
import type { LiveNote } from '@inflite/contract';

export type Home = 'gen1' | 'here';
const where = signal<Home | null>(null), KEPT = 'chat.home', ASKED = 'chat.asked', isHome = (x: unknown): x is Home => x === 'gen1' || x === 'here';
/** Null while it's being found out, which is a moment, and when nobody's signed in. */
export const home: ReadonlySignal<Home | null> = where;
/** How long a device that's never been told waits for an answer before it goes on as before; how old an answer may be as the page's first
 *  stream opens; how long it is before it asks again when InFlite couldn't say, twice as long each time, up to the second of these; and how long a
 *  device that knows chats are here goes without asking. (Chat's own client hears it with every answer, so it isn't only then that it can change) */
export const WAIT = 4000, GOOD = 60e3, AGAIN = 20e3, SELDOM = 300e3, DAILY = 864e5;

let told: (h: Home) => void = () => {};
/** For Chat's own client here, which hears it with every answer. */
export const homeIs = (h: Home): void => told(h);

/** The older one's screen has something in hand: it's being recorded, made ready or sent. Until that's done it stays, though chats have moved, so that
 *  nobody loses what they were saying; for HOLD at most, which is longer than a recording can be. The shell follows this as it does `home`. */
export const HOLD = 150e3, held: ReadonlySignal<boolean> = signal(false);
export const hold = (on: boolean): void => { (held as { value: boolean }).value = on; };
let limit: ReturnType<typeof setTimeout> | undefined;
effect(() => { clearTimeout(limit); if (held.value && where.value === 'here') limit = setTimeout(hold, HOLD, false); });

export interface HomeDeps {
  /** the account signed in here */ who: ReadonlySignal<string | null>; /** asks InFlite */ ask(): Promise<Home>; heard(f: (n: LiveNote) => void): () => void;
  /** this account's own, on this device */ kept: { get(k: string): Promise<unknown>; set(k: string, v: unknown): Promise<unknown> }; pause(ms: number): Promise<unknown>; now(): number;
}
/** Finds it out for whoever's signed in, and goes on being told. Gives a function that stops. */
export function follow(d: HomeDeps): () => void {
  // (`turn` goes up with each person, so that an answer about the last one is never the next one's)
  let turn = 0, asking: boolean, more: boolean, /** when it was last answered: Infinity until it has been */ last: number, /** the next hello is news */ met: boolean, tries: number, waiting: boolean, kept: unknown;
  const take = (h: Home) => { if (d.who.peek() === null) return; where.value = h; if (h !== kept) void d.kept.set(KEPT, kept = h).catch(() => {}); };
  async function look(): Promise<void> {
    if (asking) { more = true; return; } const mine = turn; asking = true; more = false; const h = await d.ask().catch(() => null); if (mine !== turn) return; asking = false;
    if (isHome(h)) { tries = 0; take(h); void d.kept.set(ASKED, last = d.now()).catch(() => {}); } if (more) return look();
    // (it may have been told of a move, and isn't told twice)
    if (!h && !waiting) { waiting = met = true; void d.pause(Math.min(SELDOM, AGAIN * 2 ** tries++)).then(() => { if (mine !== turn) return; waiting = false; if (where.peek() !== 'here') void look(); }); }
  }
  async function begin(): Promise<void> {
    const mine = turn, had = await d.kept.get(KEPT).catch(() => {}), at = await d.kept.get(ASKED).catch(() => {}); if (mine !== turn) return; if (isHome(had)) where.value = kept = had;
    // (a clock that's been put back a long way is asked by afresh)
    if (kept === 'here' && Math.abs(d.now() - (at as number)) < DAILY) return;
    await Promise.race([look(), d.pause(WAIT)]); if (mine === turn) where.value ??= 'gen1';
  }
  const hush = d.heard((n) => {
    if (d.who.peek() === null) return; const hello = n.t === 'hello', again = met; met ||= hello; if (where.peek() === 'here') return;
    // (the stream says hello each time it opens. While it was shut nothing could be told; but the first is only the page opening, which has just asked, or is about to: unless that failed)
    if (n.t === 'changed' && n.kind === 'chat' || hello && (again || d.now() - last > GOOD)) void look();
  });
  told = take; const off = d.who.subscribe((who) => { turn++; asking = met = waiting = false; tries = 0; last = Infinity; kept = undefined; where.value = null; if (who !== null) void begin(); });
  return () => { off(); hush(); turn++; told = () => {}; where.value = null; };
}
