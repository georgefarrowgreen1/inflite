// What has to come here, whoever they are: `must`, in MOVES. It begins as `all` does, by itself, and goes on to the end by itself: what would have
// waited for a yes is a yes, what was only stopped is tried again, and what won't come is left there and said. It's told once, by a page of the
// app's own (`moves.list` says when, `moves.go` that it's been seen), and nobody sends any of it back, the owner included. The steps are the same machine's.
import { MoveId, type Actor, type AnswerOf } from '@inflite/contract';
import { allows, wasOf, type Hands, type MoveRow, type Was, type Went } from '../moving.ts';
import { inside, type Env } from '../types.ts';
import { AREA, PART } from './all.ts';
import { holds, thereOf } from './nothing.ts';

export type Must = NonNullable<AnswerOf<'moves.list'>['must']>;
const HOUR = 3600, AGAIN = 6 * HOUR;
export const isMust = (env: Pick<Env, 'MOVES'>, area: string) => allows(env, area as MoveId) === 'must';
/** One of theirs that has begun this way. (Whoever hasn't been in since it had to come is as they were) */
export const goes = (env: Pick<Env, 'MOVES'>, r: Pick<MoveRow, 'area' | 'was'>) => isMust(env, r.area) && !!wasOf(r).must;

/** Their account there was only made for them, so whatever it holds they made from here: the diary's things and investments are given to it as they're made, and until chats and training live here, their pages here are its own. It's
 *  moved as anybody's is, so nothing's lost or here twice, but there's no older InFlite that they know of: they're told of none of it, nor asked for anything. */
export const unheard = (env: Pick<Env, 'MOVES'>, actor: Pick<Actor, 'gen1made'>, area: string) => !!actor.gen1made && isMust(env, area);

/* ---- going on by itself ---- */
/** What a step that stopped comes to. What the older one says has gone is kept, and counted; what can't be read there is left there, and the rest comes; and anything else is tried again in a few hours. */
export function onward(env: Env, r: MoveRow, w: Went): Went {
  if (w.state !== 'stuck' || !goes(env, r)) return w; const had = wasOf<Was & { kept?: number }>(r), on = { state: 'moving' as const, note: null, needs: null, again: 0 };
  if (w.needs === 'answer') return { ...w, ...on, step: 'read', held: 0, was: { ...w.was, keep: true, kept: (had.kept ?? 0) + (w.held ?? 0) } };
  // (`left`: core has said what it couldn't bring, by name. Only it can go on without)
  if (w.was?.left && !had.asked?.without) return { ...w, ...on, was: { ...w.was, asked: { without: true } }, ...w.also ? { also: Object.fromEntries(Object.entries(w.also).map(([p, x]) => [p, { ...x, state: 'moving' as const, note: null }])) } : {} };
  return { ...w, again: AGAIN };
}
/** Whether one that has stopped is on a clock of its own. */
export const retried = (env: Env, r: MoveRow) => r.state === 'stuck' && goes(env, r);
/** It's time: on it goes from where it stopped. Since when it has stood still, and that they've been told, stay until it's past that. */
export const revive = (env: Env, r: MoveRow) => env.DB.prepare("UPDATE moves SET state = 'waiting' WHERE account = ?1 AND area = ?2 AND part = ?3 AND state = 'stuck'").bind(r.account, r.area, r.part).run();
/** What they'd begun before it had to come goes on as this does, with what they'd chosen: whatever was waiting for a yes, or had stopped. `stir` is before it's written as well as after: stopped in between, the next look mustn't think that it's waiting for them. Whether there was any. */
export async function enlist(h: Hands, area: MoveId, rows: readonly MoveRow[], stir: () => void): Promise<boolean> {
  if (!rows.some((r) => ['moving', 'waiting', 'stuck'].includes(r.state) && !wasOf(r).must)) return false; stir();
  await h.env.DB.prepare("UPDATE moves SET state = CASE state WHEN 'stuck' THEN 'waiting' ELSE state END, was = json_patch(was, ?3) WHERE account = ?1 AND area = ?2 AND state IN ('moving', 'waiting', 'stuck')").bind(h.account, area, JSON.stringify({ must: true, asked: { all: true, step: null } })).run(); stir(); return true;
}
/** What was kept here though the older one no longer has it, once it's here and there's nothing else to say. */
export const keptSaid = (r: MoveRow, of: string): string | null => { const n = wasOf<Was & { kept?: number }>(r).kept ?? 0; return r.state === 'moved' && n ? `${n === 1 ? `1 the older InFlite no longer has has been kept here.` : `${n} ${of} the older InFlite no longer has have been kept here.`}` : null; };

/* ---- telling them, once ---- */
const told = (all: readonly MoveRow[]): ReadonlySet<string> => { const r = all.find((x) => x.area === AREA && x.part === PART); return new Set(r ? wasOf<{ heard?: string[] }>(r).heard : []); };
/** They've been told of these, on whichever device. (All in one go, as two may say it at once) */
export async function toldOf(h: Hands, areas: readonly MoveId[]): Promise<void> {
  await h.env.DB.prepare(`INSERT INTO moves (account, area, part, state, step, was, started) VALUES (?1, '${AREA}', '${PART}', 'back', 'done', json_object('heard', json(?2)), ?3)
    ON CONFLICT (account, area, part) DO UPDATE SET was = json_set(was, '$.heard', json((SELECT json_group_array(value) FROM (SELECT value FROM json_each(moves.was, '$.heard') UNION SELECT value FROM json_each(?2)))))`).bind(h.account, JSON.stringify([...new Set(areas)]), h.d.now()).run();
}
/** Whether there was anything of it, or they began it themselves. What it hasn't said yet, such as while the older one is away, is no reason to think so. */
function any(rows: readonly MoveRow[]): boolean {
  const bare = rows.map((r) => wasOf(r).bare).find((x) => x !== undefined); if (bare) return false;
  return rows.some((r) => { const w = wasOf<Was & { own?: string[]; link?: object }>(r); return !w.self || (r.part !== 'plan' || bare === false) && !!(r.there || r.here) || w.needs === 'answer' || w.needs === 'notify' && r.area === 'diary' || !!w.own?.length || Object.keys(w.link ?? {}).length > 0; });
}
/** What has to come for them, and whether they're still to be told of any of it: not of what had moved before it had to, nor of nothing. `areas`: those that this version knows how to move, and that may for them. */
export function mustOf(actor: Pick<Actor, 'gen1' | 'gen1gone' | 'gen1made'>, all: readonly MoveRow[], areas: MoveId[]): Must | undefined {
  if (!areas.length || actor.gen1gone || actor.gen1made) return undefined; const seen = told(all), of = (a: MoveId) => all.filter((r) => r.area === a);
  const news = areas.filter((a) => { const rows = of(a); return !seen.has(a) && !(rows.length && rows.every((r) => r.state === 'moved' && !wasOf(r).must)); });
  // (they're told until it's known that there's nothing)
  const none = holds(thereOf(all), areas) === false || areas.every((a) => { const rows = of(a); return rows.length > 0 && (rows.every((r) => r.state === 'moved') || rows.some((r) => wasOf(r).bare === true)); });
  return { areas, show: news.length > 0 && (news.some((a) => any(of(a))) || !none), ...actor.gen1 ? {} : { sign: true as const } };
}
/** Everyone else's next step, now, once chats have moved. (Not their own, whose turn this is) */
export async function others(h: Hands, accounts: readonly string[]): Promise<void> { for (const a of accounts) if (a !== h.account) await inside(h.env, a, 'stir', 'chat').catch(() => {}); }
