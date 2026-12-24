// Whether there's anything in the older InFlite to offer to bring. Whoever joins here is made an account there too, so having one
// says nothing: it's asked, an area at a time, as far as the first that holds something, and what it said is kept beside their
// "Not now" (./all.ts). It's nothing only once every area that may move has said so, and it's asked again another day even then.
import { MoveId, Refused, SignedOut, TryLater, type Actor } from '@inflite/contract';
import { mayMove, moverOf, rowsIn, wasOf, type Hands, type MoveRow } from '../moving.ts';
import { actorOf, backoff, broke } from '../types.ts';
import { AREA, PART, saidNot } from './all.ts';

/** `of`: the areas that held nothing. `in`: where something was found, and then no more were asked. `next`: when it's worth asking again. `fails`: how often it couldn't be told since. */
interface There { of: MoveId[]; in?: MoveId; next: number; fails?: number }
type Rows = readonly MoveRow[]; type Who = Pick<Actor, 'gen1' | 'gen1made'>;
const LOOK = 20e3, DAY = 864e5, thereOf = (all: Rows) => { const r = all.find((x) => x.area === AREA && x.part === PART); return r && wasOf<{ there?: There }>(r).there; };

/** It began by itself, or for them, nothing has come of it, and nothing's asked of them. */
export const idle = (r: MoveRow) => { const { self, needs } = wasOf(r); return !!self && !r.there && !r.here && r.state !== 'stuck' && needs !== 'switch' && needs !== 'answer'; };
/** Areas nothing of which has moved, or is on its way. */
const open = (all: Rows, may: (area: MoveId) => boolean) => MoveId.options.filter((a) => may(a) && all.every((r) => r.area !== a || r.state === 'back'));
/** They've begun, moved or sent back something, or said "Not now": what they're shown is theirs, whatever's there. */
const theirs = (all: Rows) => saidNot(all).size > 0 || all.some((r) => r.area !== AREA && !idle(r));
/** Undefined: it isn't known. */
const holds = (t: There | undefined, areas: readonly MoveId[]) => !t ? undefined : t.in ? areas.includes(t.in) || undefined : areas.every((a) => t.of.includes(a)) ? false : undefined;

/** Nothing's to be offered. Until it's known, somebody who came from there is told what they always were, and somebody whose account there was only made for them is told nothing yet. */
export function nothing(actor: Who, all: Rows, may: (area: MoveId) => boolean): boolean {
  const areas = open(all, may); return !!actor.gen1 && areas.length > 0 && !theirs(all) && !(holds(thereOf(all), areas) ?? !actor.gen1made);
}
/** Whether to ask, now that they're here. (One that couldn't be told is left alone for a while, however often they come) */
export function wondering(actor: Who, all: Rows, may: (area: MoveId) => boolean, now: number): boolean {
  const areas = open(all, may), t = thereOf(all); return !!actor.gen1 && areas.length > 0 && !theirs(all) && (!t || t.next <= now || !t.fails && holds(t, areas) === undefined);
}
/** The timer `move:offer`: asks. When to go on by itself, if it couldn't be told; null when it's done, or it's as well to wait until they're here again. */
export async function seek(h: Hands): Promise<number | null> {
  const actor = await actorOf(h.env, h.account, 'connector'); if (!actor) return null; const may = (a: MoveId) => !!moverOf(h.d, a) && mayMove(h.env, a, actor), all = await rowsIn(h.env, h.account), now = h.d.now(); if (!wondering(actor, all, may, now)) return null;
  const was = thereOf(all), of: MoveId[] = []; let found: MoveId | undefined, wait = 0, out = false, failed = false;
  for (const a of open(all, may)) {
    if (h.d.now() - now > LOOK) { failed = true; break; }
    // (one that can't say how much there is of it counts as something: it's never taken for nothing)
    try { if (await moverOf(h.d, a)!.bare?.(h, actor)) of.push(a); else { found = a; break; } } catch (e) {
      if (h.signal.aborted) return null; failed = true; if (e instanceof TryLater) wait = Math.max(wait, e.seconds); else if (e instanceof Refused) wait = Math.max(wait, e.extra.retry ?? 0); else if (!(e instanceof SignedOut)) broke('move', e, { area: a });
      if (e instanceof SignedOut || e instanceof Refused && e.code === 'source_signed_out') { out = true; break; }
    }
  }
  if (h.signal.aborted) return null; const at = h.d.now(), fails = (was?.fails ?? 0) + 1;
  const t: There = found ? { of, in: found, next: at + 7 * DAY } : failed ? { of: [], ...was, fails, next: at + 1000 * Math.max(wait, backoff(fails, h.d.random(), out ? 3600 : 60)) } : { of, next: at + DAY };
  await h.env.DB.prepare(`INSERT INTO moves (account, area, part, state, step, was, started) VALUES (?1, '${AREA}', '${PART}', 'back', 'done', json_object('there', json(?2)), ?3) ON CONFLICT (account, area, part) DO UPDATE SET was = json_set(was, '$.there', json(?2))`).bind(h.account, JSON.stringify(t), at).run();
  const after = await rowsIn(h.env, h.account); if (nothing(actor, all, may) !== nothing(actor, after, may)) h.news();
  return t.fails && !out && fails < 5 ? t.next : null;
}
