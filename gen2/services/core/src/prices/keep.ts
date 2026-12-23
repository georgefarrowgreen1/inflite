// What the source last said, and asking it again when that's too old. One question goes once, however many want its answer; when there's no
// new answer the old one is given and says it's old; and nothing is ever made up in the place of one that isn't known.
import { Refused } from '@inflite/contract';
import { broke, type Ctx } from '../env.ts';
import type { Kept, Why } from './index.ts';
import { DAY } from '../views/when.ts';
import { FAILS, Line, NEWS_AT_ONCE, ODD, REST, TurnedAway, Unclear, down, mayAsk, notSpent, spend, turnedAway, unspend, waitKey, welcome, type Place, type Wait } from './queue.ts';

/** One question: where its answer is kept, how long that will do, and how long it's better than nothing after that. */
export interface Ask<T> { key: string; source: string; until: (value: T, now: number) => number; give: number; get: () => Promise<T | null>; /** an answer that says less than one we had: it never takes that one's place */ poor?: (value: T) => boolean; symbol?: string;
  /** for news: the source of the prices it comes with. It's left alone whenever that is, and has a count, a line and a wait of its own, so that nothing it does keeps anyone from a price */ behind?: string }
type Where = Pick<Ask<unknown>, 'key' | 'source' | 'behind'>;
interface Row { key: string; value: string; at: number; until: number; held: number | null }
interface Had<T> { kept: Kept<T | null>; good: boolean }
/** What this copy of the Worker knows, for as long as it runs: who's asking, what's on its way, and what isn't answering. */
interface Desk { lines: Map<string, Line>; going: Map<string, { place: Place; done: Promise<{ value: unknown; at: number } | null> }>; waits: Map<string, Wait>; sore: Map<string, number>; fails: Map<string, { n: number; until: number }> }
const desks = new WeakMap<D1Database, Desk>();
const deskOf = (db: D1Database): Desk => { let d = desks.get(db); if (!d) desks.set(db, d = { lines: new Map(), going: new Map(), waits: new Map(), sore: new Map(), fails: new Map() }); return d; };
/** Longer than any question can take, in case whoever sent it was cut off and never says. */
const LOST = 32e3;
const orLater = <T, L>(p: Promise<T>, ms: number, late: () => L): Promise<T | L> => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<L>((ok, no) => { t = setTimeout(() => { try { ok(late()); } catch (e) { no(e as Error); } }, ms); })]).finally(() => clearTimeout(t)); };
/** (once ours is too old to give, `had` is null, and one that says less is all there is) */
const poorer = <T>(a: Ask<T>, value: T, had: Had<T> | null) => !!had?.kept.value && !!a.poor?.(value) && !a.poor(had.kept.value);
const slow = (e: unknown) => e instanceof Refused && e.code === 'slow_down';

export class Keeper {
  #c: Pick<Ctx, 'env' | 'actor' | 'now' | 'later'>; #db: D1Database; #desk: Desk; #begun = Date.now();
  constructor(c: Pick<Ctx, 'env' | 'actor' | 'now' | 'later'>) { this.#c = c; this.#db = c.env.DB; this.#desk = deskOf(c.env.DB); }
  /** The time: when the call was made, and as long as it's been since. */
  now(): number { return +this.#c.now + Date.now() - this.#begun; }

  /** What's kept of these, and how long each source is to be left alone. `light`: without the points of a chart. */
  async #read(asks: Where[], light: boolean): Promise<Map<string, Row>> {
    const sources = [...new Set(asks.flatMap((a) => a.behind ? [a.source, a.behind] : [a.source]))], keys = [...asks.map((a) => a.key), ...sources.map(waitKey)];
    const { results } = await this.#db.prepare("SELECT key, CASE WHEN ?2 THEN json_remove(value, '$.points') ELSE value END AS value, at, until, held FROM prices WHERE key IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(keys), light ? 1 : 0).all<Row>(), rows = new Map(results.map((r) => [r.key, r]));
    // (one we've only just been told of may not have been there yet when this was read)
    for (const s of sources) { const w = rows.get(waitKey(s)); if (w) this.#desk.waits.set(s, { value: Number(w.value), until: w.until }); else if ((this.#desk.waits.get(s)?.until ?? 0) <= this.now()) this.#desk.waits.delete(s); }
    return rows;
  }
  #had<T>(a: Ask<T>, r: Row | undefined, now: number): Had<T> | null {
    if (!r) return null; const good = r.until > now; let value: T | null; try { value = JSON.parse(r.value) as T | null; } catch { return null; }
    // (there was no such thing, and nobody's said otherwise since: it's better than nothing for as long as a price is)
    if (value === null) return good || now - r.at <= a.give ? { kept: { value, at: r.at, stale: !good }, good } : null;
    // (nothing's good for more than a day by itself. One that says it is, is what there was before the source said there's no such thing)
    const gone = r.until - r.at > DAY; if (now - r.at > a.give) return gone && good ? { kept: { value: null, at: r.at, stale: false }, good } : null;
    return { kept: { value, at: r.at, stale: gone || !good }, good };
  }
  #want(rows: Iterable<Row>, now: number): void {
    // (once a day is enough to say it's still wanted)
    const keys = [...rows].filter((r) => (r.held ?? 0) < now - DAY).map((r) => r.key); if (keys.length) this.#c.later(this.#db.prepare('UPDATE prices SET held = ?1 WHERE key IN (SELECT value FROM json_each(?2))').bind(now, JSON.stringify(keys)).run().catch((e: unknown) => broke('prices.held', e)));
  }
  /** Whether it's any use asking just now. */
  #open(a: Where, why: Why, now: number): boolean { const d = this.#desk, clear = (source: string, w: Why) => mayAsk(d.waits.get(source), w, now) && now >= (d.fails.get(source)?.until ?? 0); return clear(a.source, why) && (!a.behind || clear(a.behind, 'looking')); }

  /** Sends it, in its turn, and keeps what comes. Null is "there's no such thing". */
  async #send<T>(a: Ask<T>, place: Place, had: Had<T> | null): Promise<{ value: T; at: number } | null> {
    const d = this.#desk, db = this.#db, news = !!a.behind; let line = d.lines.get(a.source); if (!line) d.lines.set(a.source, line = new Line(news ? NEWS_AT_ONCE : undefined));
    return line.turn(place, async () => {
      const sent = this.now(); if (!this.#open(a, place.why, sent)) throw down(); const { who, why, first } = place; if (why === 'looking' || first) await spend(db, who, sent, why, news);
      let value: T | null; try { value = await a.get(); } catch (e) {
        const now = this.now(), odd = e instanceof Unclear; broke('prices.ask', e); if (why === 'held' && first && !odd) this.#c.later(unspend(db, who, sent, news).catch((x: unknown) => broke('prices.unspend', x)));
        if (e instanceof TurnedAway) { d.waits.set(a.source, await turnedAway(db, a.source, sent, now, e.after)); throw down(); }
        if (!odd) { const f = d.fails.get(a.source) ?? { n: 0, until: 0 }; f.n++; if (f.n >= FAILS) { f.until = now + REST; f.n = 0; } d.fails.set(a.source, f); }
        if (d.sore.size > 2000) d.sore.clear(); d.sore.set(a.key, now + (odd && !had ? ODD : REST)); throw down();
      }
      const at = this.now(), held = place.why === 'held' ? at : null; d.fails.delete(a.source); if ((d.waits.get(a.source)?.until ?? Infinity) <= sent) { await welcome(db, a.source, sent); d.waits.delete(a.source); }
      if (value !== null && poorer(a, value, had)) { d.sore.set(a.key, at + REST); return { value, at }; }
      // (what there was stays when it's said to be gone, for a mistake's sake, and is given as old. "No such thing" isn't asked again for a day)
      const kept = value === null ? db.prepare("INSERT INTO prices (key, value, at, until, held) VALUES (?1, 'null', ?2, ?3, ?4) ON CONFLICT (key) DO UPDATE SET at = CASE WHEN value = 'null' THEN ?2 ELSE at END, until = ?3, held = coalesce(?4, held)").bind(a.key, at, at + DAY, held)
        : db.prepare('INSERT INTO prices (key, value, at, until, held) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (key) DO UPDATE SET value = ?2, at = ?3, until = ?4, held = coalesce(?5, held) WHERE at <= ?3').bind(a.key, JSON.stringify(value), at, a.until(value, at), held);
      await kept.run().catch((e: unknown) => broke('prices.keep', e)); return value === null ? null : { value, at };
    });
  }
  /** Asks, or waits for whoever's asking already. */
  async #ask<T>(a: Ask<T>, why: Why, had: Had<T> | null): Promise<{ value: T; at: number } | null> {
    const d = this.#desk, me = this.#c.actor.account;
    for (;;) {
      let g = d.going.get(a.key); const mine = !g;
      if (!g) {
        const place: Place = { who: me, why, first: !had }, done = this.#send(a, place, had).finally(() => { if (d.going.get(a.key)?.place === place) d.going.delete(a.key); }); g = { place, done }; d.going.set(a.key, g); this.#c.later(done.catch(() => {}));
      } else if (why === 'held' && g.place.why === 'looking') { g.place.why = 'held'; g.place.who = me; d.lines.get(a.source)?.next(); }
      // (whoever only waits goes on being there until it's settled, as whoever sent it does)
      const its = g; if (!mine) this.#c.later(its.done.catch(() => {}));
      try { return await orLater(its.done as Promise<{ value: T; at: number } | null>, LOST, () => { if (d.going.get(a.key) === its) d.going.delete(a.key); throw down(); }); }
      // (somebody else's allowance has run out, not this one's)
      catch (e) { if (mine || !slow(e)) throw e; }
    }
  }
  async #answer<T>(a: Ask<T>, why: Why, had: Had<T> | null): Promise<Kept<T | null>> {
    if (had?.good) return had.kept; const old = had && { ...had.kept, stale: true }, now = this.now(); if ((this.#desk.sore.get(a.key) ?? 0) > now || !this.#open(a, why, now)) { if (old) return old; throw down(); }
    let r: { value: T; at: number } | null; try { r = await this.#ask(a, why, had); } catch (e) { if (slow(e) || !old) throw e; return old; }
    if (!r) return old?.value ? old : { value: null, at: this.now(), stale: false }; return old && poorer(a, r.value, had) ? old : { ...r, stale: false };
  }

  async one<T>(a: Ask<T>, why: Why): Promise<Kept<T | null>> {
    const now = this.now(), [rows] = await Promise.all([this.#read([a], false), why === 'looking' ? notSpent(this.#db, this.#c.actor.account, now, !!a.behind) : null]), row = rows.get(a.key); if (why === 'held' && row) this.#want([row], now); return this.#answer(a, why, this.#had(a, row, now));
  }
  /** Several at once, in the order they're given: never refused, and what can't be answered is left out. After `within` it's what's kept that's given, and the asking goes on. */
  async several<T>(asks: Ask<T>[], whyOf: (a: Ask<T>) => Why, within: number, light = false): Promise<Map<Ask<T>, Kept<T> | null>> {
    if (!asks.length) return new Map(); const now = this.now(), spent = asks.some((a) => whyOf(a) === 'looking') && await notSpent(this.#db, this.#c.actor.account, now).then(() => false, (e: unknown) => { if (slow(e)) return true; throw e; });
    const can = asks.filter((a) => !spent || whyOf(a) === 'held'), rows = await this.#read(can, light); this.#want(can.flatMap((a) => whyOf(a) === 'held' ? rows.get(a.key) ?? [] : []), now); const out = new Map<Ask<T>, Kept<T> | null>();
    const all = await Promise.all(can.map(async (a) => { const had = this.#had(a, rows.get(a.key), now), old = had && { ...had.kept, stale: true }; return orLater(this.#answer(a, whyOf(a), had).catch(() => old), within, () => old); }));
    can.forEach((a, i) => { const k = all[i]; if (k) out.set(a, k.value === null ? null : { ...k, value: k.value }); }); return out;
  }
}
