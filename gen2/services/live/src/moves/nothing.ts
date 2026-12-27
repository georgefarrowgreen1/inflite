// Whether there's anything in the older InFlite to offer to bring. Whoever joins here is made an account there too, so having one
// says nothing: it's asked, an area at a time, as far as the first that holds something, and what it said is kept beside their
// "Not now" (./all.ts). It's nothing only once every area that may move has said so, and it's asked again another day even then.
import { MoveId, Refused, TryLater, type Actor } from '@inflite/contract';
import { mayMove, moverOf, rowsIn, wasOf, type Hands, type MoveRow, type Was } from '../moving.ts';
import { actorOf, backoff, broke } from '../types.ts';
import { AREA, HELD, PART, saidNot } from './all.ts';
import { signedOut } from './look.ts';

/** `of`: the areas that held nothing. `in`: where something was found, and then no more were asked. `next`: when it's worth asking again. `fails`: how often it couldn't be told since. `had`: of a look that ran out of time, when each said that it held nothing, which is good for an hour; and `from`, where the next goes on. */
interface There { of: MoveId[]; in?: MoveId; next: number; fails?: number; had?: Partial<Record<MoveId, number>>; from?: MoveId }
type Rows = readonly MoveRow[]; type Who = Pick<Actor, 'gen1' | 'gen1made'>;
const LOOK = 20e3, HOUR = 36e5, DAY = 24 * HOUR; export const thereOf = (all: Rows) => { const r = all.find((x) => x.area === AREA && x.part === PART); return r && wasOf<{ there?: There }>(r).there; };

type Came = { /** calendars followed here now, and those that came from a file (./diary.ts) */ link?: object; own?: string[] };
/** An area that began by itself, or for them, and that nothing has come of: nothing's asked of them, and there's nothing to tell them, such as why it waits. Where the older one has said there's nothing of it (`bare`), how many it counts and what else would tell them of it are nothing to them either. */
export function idle(rows: Rows): boolean {
  const bare = rows.map((r) => wasOf(r).bare).find((x) => x !== undefined);
  return bare !== false && rows.every((r) => { const { self, needs, link, own } = wasOf<Was & Came>(r); return !!self && r.state !== 'stuck' && (bare ? !needs || needs === 'notify' : !needs && (!r.note || r.note === HELD) && !r.there && !r.here && !own?.length && !Object.keys(link ?? {}).length); });
}
/** Areas nothing of which has moved, or is on its way. */
const open = (all: Rows, may: (area: MoveId) => boolean) => MoveId.options.filter((a) => may(a) && all.every((r) => r.area !== a || r.state === 'back'));
/** They've begun, moved or sent back something, or said "Not now", or some of what began by itself is theirs to know of: they're shown all of it, whatever's there. (Having their morning summary from here isn't a move) */
export const theirs = (all: Rows) => saidNot(all).size > 0 || MoveId.options.some((a) => { const rows = all.filter((r) => r.area === a); return rows.length > 0 && !idle(rows); });
/** Undefined: it isn't known. */
export const holds = (t: There | undefined, areas: readonly MoveId[]) => !t ? undefined : t.in ? areas.includes(t.in) || undefined : areas.every((a) => t.of.includes(a)) ? false : undefined;

/** Nothing's to be offered. Until it's known, somebody who came from there is told what they always were, and somebody whose account there was only made for them is told nothing yet. */
export function nothing(actor: Who, all: Rows, may: (area: MoveId) => boolean): boolean {
  const areas = open(all, may); return !!actor.gen1 && areas.length > 0 && !theirs(all) && !(holds(thereOf(all), areas) ?? !actor.gen1made);
}
/** Somebody whose account there was only made for them, with nothing in their list: it isn't known that there is nothing. Nobody has asked, it couldn't be told, or some of it's still on its way. */
export function unsaid(actor: Who, all: Rows, may: (area: MoveId) => boolean): boolean {
  const areas = open(all, may), t = thereOf(all), rows = all.filter((r) => (MoveId.options as readonly string[]).includes(r.area)); if (!actor.gen1 || !actor.gen1made) return false;
  return rows.some((r) => r.state !== 'moved' && r.state !== 'back') || (areas.length ? holds(t, areas) !== false || !!t?.fails : !rows.length);
}
/** Whether to ask, now that they're here. (One that couldn't be told is left alone for a while, however often they come) */
export function wondering(actor: Who, all: Rows, may: (area: MoveId) => boolean, now: number): boolean {
  const areas = open(all, may), t = thereOf(all); return !!actor.gen1 && areas.length > 0 && !theirs(all) && (!t || t.next <= now || !t.fails && holds(t, areas) === undefined);
}
/** The timer `move:offer`: asks. When to go on by itself, if it couldn't be told; null when it's done, or it's as well to wait until they're here again. */
export async function seek(h: Hands): Promise<number | null> {
  const actor = await actorOf(h.env, h.account, 'connector'); if (!actor) return null; const may = (a: MoveId) => !!moverOf(h.d, a) && mayMove(h.env, a, actor), all = await rowsIn(h.env, h.account), now = h.d.now(); if (!wondering(actor, all, may, now)) return null;
  const was = thereOf(all), areas = open(all, may), had = Object.fromEntries(Object.entries(was?.had ?? {}).filter(([, at]) => now - at < HOUR)) as NonNullable<There['had']>; let found: MoveId | undefined, from: MoveId | undefined, wait = 0, out = false, failed = false;
  // (on from where the last look stopped, and then round: one that's slow, or never answers, keeps nobody from what's after it)
  const first = Math.max(0, areas.indexOf(was?.from as MoveId)); for (const a of [...areas.slice(first), ...areas.slice(0, first)]) {
    if (had[a] !== undefined) continue; if (h.d.now() - now > LOOK) { from = a; break; }
    // (one that can't say how much there is of it counts as something: it's never taken for nothing)
    try { if (await moverOf(h.d, a)!.bare?.(h, actor)) had[a] = h.d.now(); else { found = a; break; } } catch (e) {
      if (h.signal.aborted) return null; failed = true; if (e instanceof TryLater) wait = Math.max(wait, e.seconds); else if (e instanceof Refused) wait = Math.max(wait, e.extra.retry ?? 0); else if (!signedOut(e)) broke('move', e, { area: a });
      if (signedOut(e)) { from = a; out = true; break; }
    }
  }
  if (h.signal.aborted) return null; const at = h.d.now(), fails = (was?.fails ?? 0) + (failed ? 1 : 0), of = areas.filter((a) => had[a] !== undefined);
  // (it only counts once all of it has been said. A look that only ran out of time goes on in a minute; one that something didn't answer asks all of it again)
  const t: There = found ? { of, in: found, next: at + 7 * DAY } : failed || from ? { of: [], ...was, had: failed ? undefined : had, from, ...fails ? { fails } : {}, next: at + 1000 * (failed ? Math.max(wait, backoff(fails, h.d.random(), out ? 3600 : 60)) : 60) } : { of, next: at + DAY };
  await h.env.DB.prepare(`INSERT INTO moves (account, area, part, state, step, was, started) VALUES (?1, '${AREA}', '${PART}', 'back', 'done', json_object('there', json(?2)), ?3) ON CONFLICT (account, area, part) DO UPDATE SET was = json_set(was, '$.there', json(?2))`).bind(h.account, JSON.stringify(t), at).run();
  const after = await rowsIn(h.env, h.account); if (nothing(actor, all, may) !== nothing(actor, after, may) || unsaid(actor, all, may) !== unsaid(actor, after, may)) h.news();
  return failed ? !out && fails < 5 ? t.next : null : from ? t.next : null;
}
