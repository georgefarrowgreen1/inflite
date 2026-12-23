// Whose turn it is to ask, and when nobody may. The source is one for everyone, so what people hold goes before what they're only looking at, no
// one person's questions keep another's waiting, and when it turns us away it's left alone.
import { Refused } from '@inflite/contract';
import type { Why } from './index.ts';
import { HOUR, MIN, addDays, dayAt, startOf } from '../views/when.ts';

export const down = () => new Refused('source_down', 'Prices aren’t answering. Try again in a few minutes.');
/** It said to come back later, and perhaps when (in ms). */
export class TurnedAway extends Error { after: number; constructor(after = 0) { super('It turned us away'); this.after = after; } }
/** It answered, and nothing can be made of what it said of this one thing. That's no sign it isn't answering, or whoever writes down a few such would stop everyone's. */
export class Unclear extends Error {}

/* ---- a day's looking ---- */
/** How many questions about what they haven't written down someone may put to it in a London day. */
export const A_DAY = 200;
/** And how many about what they have written down that nothing was known of yet: a hundred things, asked every way there is, come to 600. It's there for
 *  whoever writes down a hundred, takes them out and writes a hundred more, as being turned away would be everyone's loss. */
const NEW = 1000;
const LONDON = 'Europe/London', dayOf = (now: number) => dayAt(LONDON, now), ends = (now: number) => startOf(LONDON, addDays(dayOf(now), 1)), keyOf = (account: string, now: number, what = 'asked') => `${what}:${dayOf(now)}:${account}`;
const enough = (now: number) => new Refused('slow_down', 'That’s as many new names as InFlite can look up in a day. What you have written down is still kept up to date.', { retry: Math.ceil((ends(now) - now) / 1000) });
/** News is counted by itself, as much a day again, so that reading it never uses up what someone may look up. */
const counted = (what: 'asked' | 'new', news: boolean) => news ? `news-${what}` : what;
/** Past it everything's refused, whether or not its answer is kept: what is kept would say what others hold. */
export async function notSpent(db: D1Database, account: string, now: number, news = false): Promise<void> { if ((await db.prepare('SELECT CAST(value AS INTEGER) AS n FROM cache WHERE key = ?1').bind(keyOf(account, now, counted('asked', news))).first<number>('n') ?? 0) >= A_DAY) throw enough(now); }
/** One more has gone to the source. (In one statement, so that it holds however many copies of this are running.) */
export async function spend(db: D1Database, account: string, now: number, why: Why, news = false): Promise<void> {
  const [key, most] = why === 'looking' ? [keyOf(account, now, counted('asked', news)), A_DAY] : [keyOf(account, now, counted('new', news)), NEW];
  const n = await db.prepare("INSERT INTO cache (key, value, until) VALUES (?1, '1', ?2) ON CONFLICT (key) DO UPDATE SET value = CAST(value AS INTEGER) + 1 RETURNING CAST(value AS INTEGER) AS n").bind(key, ends(now)).first<number>('n'); if (n! > most) throw enough(now);
}
/** One of theirs that nobody answered, so it's none of the thousand: or a source that was down all morning would have used up their day. */
export const unspend = (db: D1Database, account: string, now: number, news = false) => db.prepare('UPDATE cache SET value = CAST(value AS INTEGER) - 1 WHERE key = ?1 AND CAST(value AS INTEGER) > 0').bind(keyOf(account, now, counted('new', news))).run();

/* ---- the line ---- */
const AT_ONCE = 6, LOOKING = 2;
/** How many of news, which has a line of its own: a story never has the turn of a price. */
export const NEWS_AT_ONCE = 2;
/** How long someone waits for a turn, and after how long a turn is taken to be over: a call that's cut off never says so. */
const PATIENCE: Record<Why, number> = { held: 20e3, looking: 10e3 }, SLOT = 15e3;
export interface Place { who: string; why: Why; /** nothing was known of it */ first?: boolean; go?: (yes: boolean) => void }
export class Line {
  #now = new Map<Place, number>(); #waiting: Place[] = []; #most: number;
  constructor(most = AT_ONCE) { this.#most = most; }
  /** Lets in whoever's next: what's held first, and then whoever has fewest being asked already. */
  next(): void {
    const t = Date.now(); for (const [p, since] of this.#now) if (t - since > SLOT) this.#now.delete(p);
    while (this.#now.size < this.#most) {
      const busy = [...this.#now.keys()], held = this.#waiting.filter((p) => p.why === 'held'), from = held.length ? held : busy.filter((p) => p.why === 'looking').length < LOOKING ? this.#waiting : []; if (!from.length) return;
      const has = (p: Place) => busy.filter((b) => b.who === p.who).length, first = from.reduce((a, b) => has(b) < has(a) ? b : a);
      this.#waiting.splice(this.#waiting.indexOf(first), 1); this.#now.set(first, t); first.go!(true);
    }
  }
  async turn<T>(p: Place, run: () => Promise<T>): Promise<T> {
    // (looked at again each second: whoever was to let this one in may have been cut off, and what was only looked at may be somebody's by now)
    const since = Date.now(); let again: ReturnType<typeof setInterval>;
    const mine = await new Promise<boolean>((go) => { p.go = go; again = setInterval(() => { if (Date.now() - since >= PATIENCE[p.why]) go(false); else this.next(); }, 1000); this.#waiting.push(p); this.next(); }); clearInterval(again!);
    try { if (!mine) throw down(); return await run(); } finally { this.#now.delete(p); this.#waiting = this.#waiting.filter((x) => x !== p); this.next(); }
  }
}

/* ---- being turned away ---- */
/** A row of `prices` that says how long to leave a source alone. Until `until` nobody asks, and for as long again only for what's held. */
export interface Wait { value: number; until: number }
const LONGEST = HOUR;
export const waitKey = (source: string) => `wait:${source}`;
export const mayAsk = (w: Wait | undefined, why: Why, now: number) => !w || (now >= w.until && (why === 'held' || now >= w.until + w.value));
/** Turned away by a question sent at `sent`. Twice as long as last time, unless it was sent before we were last told: those say the same thing again. */
export async function turnedAway(db: D1Database, source: string, sent: number, now: number, after: number): Promise<Wait> {
  const key = waitKey(source), to = (v: string) => `min(${LONGEST}, max(${v}, ?4))`, again = to('CAST(value AS INTEGER) * 2');
  const w = await db.prepare(`INSERT INTO prices (key, value, at, until, held) VALUES (?1, ${to('?5')}, ?2, ?2 + ${to('?5')}, ?2) ON CONFLICT (key) DO UPDATE SET value = ${again}, at = ?2, until = ?2 + ${again}, held = ?2 WHERE until <= ?3 RETURNING CAST(value AS INTEGER) AS value, until`)
    .bind(key, now, sent, Math.round(after), MIN).first<Wait>();
  return w ?? await db.prepare('SELECT CAST(value AS INTEGER) AS value, until FROM prices WHERE key = ?1').bind(key).first<Wait>() ?? { value: MIN, until: now + MIN };
}
/** A good answer to a question sent at `sent`: it's open to all again. */
export const welcome = (db: D1Database, source: string, sent: number) => db.prepare('DELETE FROM prices WHERE key = ?1 AND until <= ?2').bind(waitKey(source), sent).run();

/* ---- not answering ---- */
/** So many failures one after another, and it's not asked anything for a little: each would be eight seconds of somebody's turn. */
export const FAILS = 6, REST = 30e3;
/** And how long for one thing it answers about in a way nothing can be made of, when nothing was known of it before. */
export const ODD = 10 * MIN;
