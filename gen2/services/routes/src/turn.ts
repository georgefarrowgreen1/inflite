// One search at a time for each account, whichever way it was asked for. A search is up to nine calculations, and the router does two at once, for everyone: this leaves
// one of them to everybody else. A newer search takes the older one's place, as whoever asked again wants the new one.
import { Refused } from '@inflite/contract';

/** `newest`: the search it belongs to. `out`: a calculation that's still being done, and since when. */
interface Place { newest: Search | null; out: Promise<unknown> | null; since: number }
const places = new Map<string, Place>();
/** How often an older search looks for a newer one, how often a newer one looks for its place, and when a calculation must have ended whether or not it said so. */
const LOOK = 1000, AGAIN = 200, ENDED = 30e3;
/** Nobody has anything here once every search has ended. */
export const searching = () => places.size;

export class Search {
  account: string; #later: (p: Promise<unknown>) => void; #place: Place;
  constructor(account: string, later: (p: Promise<unknown>) => void) {
    this.account = account; this.#later = later; const had = places.get(account); this.#place = had ?? { newest: null, out: null, since: 0 }; this.#place.newest = this; places.set(account, this.#place);
  }
  /** Never "ask again": something that did would throw the newer one out in its turn. */
  check(): void { if (this.#place.newest !== this) throw new Refused('cannot', 'A newer search has taken over.'); }
  /** One request can't wake another here, so each looks for itself. */
  async wait(ms: number): Promise<void> { for (let left = ms; left > 0; left -= LOOK) { this.check(); await new Promise((ok) => setTimeout(ok, Math.min(left, LOOK))); } this.check(); }
  /** Until the last calculation for this account has ended, or `end`. */
  async place(end: number): Promise<void> { const p = this.#place; this.check(); while (p.out && Date.now() - p.since < ENDED && Date.now() < end) await this.wait(AGAIN); }
  /** Waits for a calculation, or for a newer search. What's being worked out can't be stopped, so an older search leaves it to finish by itself, and holds this account's place until it has.
   * `later` keeps it going until then: one whose page has gone is stopped, and would never say that its calculation had ended. */
  async hold<T>(call: Promise<T>): Promise<T> {
    const p = this.#place, out: Promise<unknown> = call.catch(() => {}).then(() => { if (p.out === out) p.out = null; this.#tidy(); }); p.out = out; p.since = Date.now(); this.#later(out); let timer: ReturnType<typeof setInterval> | undefined;
    const newer = new Promise<never>((_, no) => { timer = setInterval(() => { try { this.check(); } catch (e) { no(e as Error); } }, LOOK); });
    try { return await Promise.race([call, newer]); } finally { clearInterval(timer); }
  }
  /** It has its answer, or it hasn't one. */
  done(): void { if (this.#place.newest === this) this.#place.newest = null; this.#tidy(); }
  #tidy() { const p = this.#place; if (!p.newest && (!p.out || Date.now() - p.since >= ENDED) && places.get(this.account) === p) places.delete(this.account); }
}
