// Moving someone here from the first generation, an area at a time: the one machine every area uses, in their own object,
// and the only writer of `moves`. `MOVES` is the one switch: "diary:owner,files:ask,weather:all" offers an area to the
// owner, to everyone, or to everyone and does it by itself when they next open InFlite. Without it nothing is offered,
// and nothing here does anything. `must` is everyone's too, begun as they come in, and theirs neither to put off nor to send
// back: it goes on to the end by itself (./moves/must.ts).
//
// What a person asks for is only written down, and answered at once. The steps are taken by one timer, `move:<area>`, so
// two of them never cross. A step may be stopped anywhere and done again: what it's about to do elsewhere is written
// down first, and how it went is kept only if nobody has asked for something else meanwhile.
import { MoveId, Refused, SignedOut, TryLater, type Actor, type Api, type AnswerOf, type Connector, type Touched } from '@inflite/contract';
import { iso, notYet, type Handlers } from '@inflite/server';
import type { Row } from './connections.ts';
import { AREA, held, offerOf } from './moves/all.ts';
import { astra } from './moves/astra.ts';
import { chat } from './moves/chat.ts';
import { diary } from './moves/diary.ts';
import { files } from './moves/files.ts';
import { fitness } from './moves/fitness.ts';
import { mail } from './moves/mail.ts';
import { money } from './moves/money.ts';
import { NOTICES, notices, ringNotices } from './moves/notices.ts';
import { nothing, seek, theirs, unsaid, wondering } from './moves/nothing.ts';
import { enlist, goes, isMust, keptSaid, mustOf, onward, retried, revive, toldOf, unheard, type Must } from './moves/must.ts';
import { photo } from './moves/photo.ts';
import { weather } from './moves/weather.ts';
import { tell } from './notices.ts';
import { Stopped } from './runtime.ts';
import { AWAY, actorOf, backoff, broke, inside, isAway, type Deps, type Env } from './types.ts';

export type Move = AnswerOf<'moves.list'>['moves'][number];
export type Offer = NonNullable<AnswerOf<'moves.list'>['offer']>; export type Looked = AnswerOf<'moves.look'>;
type Needs = NonNullable<Move['parts'][number]['needs']>;
/** A row of `moves`. `was` is JSON (`Was`): what's needed to carry on, or to go back. */
export interface MoveRow { account: string; area: string; part: string; state: 'waiting' | 'moving' | 'moved' | 'returning' | 'back' | 'stuck'; step: string; there: number | null; here: number | null; late: number; held: number; left: number; note: string | null; was: string; started: number; done: number | null }
/** What every area keeps in `was`. The rest of it is the area's own. */
export interface Was {
  /** what they chose when they pressed the button */ asked?: Asked;
  /** begun for someone who hasn't been here (`moves.run`), so nothing there may be made quiet until they have */ run?: true;
  /** nobody pressed for it: it began by itself, or for them */ self?: true;
  /** it had to come (`must`), so it goes on by itself */ must?: true;
  /** it stopped because `MOVES` no longer lets it, not because they went back */ off?: true;
  /** the older one held nothing of the whole area, as it says itself, or did: for one whose counts can't say (on any of its parts) */ bare?: boolean;
  needs?: Needs; /** what stays behind, in words */ left?: string[]; /** what came out differently here as it had to come */ apart?: string[] | null; /** stuck, or waiting for an answer, since; and they've been told */ since?: number; told?: true; /** the item they've been asked about, where the question isn't what has gone */ ask?: string | null;
  /** what the first generation told them of, before any of it was turned off (./hush.ts) */ older?: unknown;
  [own: string]: unknown;
}
export const wasOf = <T extends Was = Was>(r: Pick<MoveRow, 'was'>) => JSON.parse(r.was) as T;
/** What the machine has to work with: one account's object, from outside it. */
export interface Hands {
  env: Env; d: Deps; account: string; /** they've gone, or it's being emptied: nothing more may be done */ signal: AbortSignal;
  /** what's too big for a row, kept in the object. Null takes it away */ recall(k: string): string | undefined; remember(k: string, v: string | null): void;
  /** a reminder that needn't ring here: it already has */ rang(alert: string): void; /** one that was due already has only just come: reminders are looked at from then on again, and each still rings once */ late(at: number): void;
  /** rings a timer by then, if it wouldn't sooner */ ring(timer: string, at: number): void;
  /** writes down how a part is getting on (`put`, below) */ put(row: MoveRow, w: Partial<Went>): Promise<boolean>;
  /** stops what a connection is doing */ halt(id: string): Promise<void>;
  /** a connection's way out, as a sync has it */ open(id: string, actor: Actor): Promise<{ c: Connector; row: Row | null; api: Api }>;
  /** takes changes made here to their source, all that will go. How many it asked to have again later */ push(c: Connector, actor: Actor, api: Api): Promise<number>;
  /** finishes a connection that's ending; or ends one, and what it gave stays or goes */ finish(id: string): Promise<void>; leave(id: string, keep: boolean): Promise<void>;
  /** connects a calendar by its address, and says which connection it is */ follow(actor: Actor, url: string, name: string): Promise<string>;
  spread(touched: Touched[]): Promise<void>; /** tells their screens to look again */ news(): void;
  /** the morning summary, brought here with nobody pressing (./moves/morning.ts): when to try again, or null when it's done, or there's nothing to do */ morning(actor: Actor): Promise<number | null>;
}
/** Where a step got to, to be written down, and the seconds until the next: 0 straight away, null not until something asks. `was` is laid over what's there, and null takes a key away. */
export type Went = Partial<Pick<MoveRow, 'state' | 'step' | 'there' | 'here' | 'late' | 'held' | 'left' | 'note'>> & { was?: Record<string, unknown>; needs?: Needs | null; again: number | null; /** the area's other parts, for one whose steps are all of it at once */ also?: Record<string, Omit<Went, 'again' | 'also'>> };
/** One area's own steps. Each may be stopped anywhere, and may be done twice. A part that has moved goes on being asked until its step is `done`. */
export interface Mover {
  /** in the order they move */ parts: readonly { id: string; name: string }[]; /** its first part's steps are the whole area's */ whole?: true; /** as "Your … needs a look" has it: "diary" */ name?: string; /** one that has stopped is said in the app, never sent: it's only a copy, and nothing's late for the want of it */ quiet?: true; /** looked at again each time they open InFlite, what's finished too (./moves/chat.ts) */ fresh?: true;
  go(h: Hands, actor: Actor, row: MoveRow): Promise<Went>; back(h: Hands, actor: Actor, row: MoveRow): Promise<Went>;
  /** once it's here: they've said what to do with those the older one says have gone */ answer?(h: Hands, actor: Actor, row: MoveRow, gone: 'keep' | 'remove'): Promise<Omit<Went, 'again'>>;
  /** somebody whose account there was only made for them has this opened by its own door, never begun by itself. For whoever hasn't come to that door: opens it if there's nothing to bring, and says whether it's here */ opens?(env: Env, actor: Actor): Promise<boolean>;
  /** their account there has gone, which stopped this, and it's here all the same */ over?(env: Env, account: string): Promise<boolean>;
  /** what else here needs it, so that it can't go back yet: a whole sentence */ stays?(env: Env, account: string): Promise<string | null>;
  /** before it's begun: how much of it there is, where one or two asks can say. It writes nothing. What couldn't be told isn't said, and never as nought */ look?(h: Hands, actor: Actor): Promise<Looked>;
  /** before it's begun: whether the older one holds nothing of it at all, and says so. It throws when that can't be told. One without this always counts as something */ bare?(h: Hands, actor: Actor): Promise<boolean>;
  /** before it's begun: anything to know about a part. Null: it began here, so there's nothing to offer */ before?(env: Env, account: string, actor: Actor): Promise<Record<string, { note?: string; /** it's worth saying, and holds nothing up */ fine?: true; needs?: Needs; /** and once it's here, what going back would leave */ leaves?: string }> | null>;
}
export const movers: Partial<Record<MoveId, Mover>> = { diary, files, photo, weather, money, mail, chat, fitness, astra };
/** An area this version knows how to move. (One whose steps aren't built yet, or whose connectors can't do it, is as good as one it has never heard of.) */
export const moverOf = (d: Pick<Deps, 'older'>, area: string): Mover | undefined => { const m = Object.hasOwn(movers, area) ? movers[area as MoveId] : undefined; return m && m.go !== notYet && (m !== diary || d.older) ? m : undefined; };

/** Whom an area may move for. Null: nobody. */
export function allows(env: Pick<Env, 'MOVES'>, area: MoveId): 'owner' | 'ask' | 'all' | 'must' | null {
  for (const one of (env.MOVES ?? '').split(',')) { const [a, who] = one.trim().split(':'); if (a === area) return who === 'owner' || who === 'ask' || who === 'all' || who === 'must' ? who : null; } return null;
}
/** (a guest has chats and nothing else to move; and where everyone's must come, only the owner has a mailbox to) */
export const mayMove = (env: Pick<Env, 'MOVES'>, area: MoveId, actor: Pick<Actor, 'role'>) => { const who = allows(env, area); return who !== null && (who !== 'owner' && !(who === 'must' && area === 'mail') || actor.role === 'owner') && (area === 'chat' || actor.role !== 'guest'); };

/* ---- the rows ---- */
const LOOK = 20e3, STEPS = 500, DAY = 864e5, SCREEN = '/settings/moved';
export const rowsIn = async (env: Env, account: string, area?: string) => (await env.DB.prepare('SELECT * FROM moves WHERE account = ?1 AND (?2 IS NULL OR area = ?2) ORDER BY area, part').bind(account, area ?? null).all<MoveRow>()).results;
export const rowIn = (env: Env, account: string, area: string, part: string) => env.DB.prepare('SELECT * FROM moves WHERE account = ?1 AND area = ?2 AND part = ?3').bind(account, area, part).first<MoveRow>();
/** Between two steps that nothing else may come between: its connection neither reads nor writes. (One that's waiting at the start has nothing half done, and one that's stuck is as it was.) */
export const busy = (r: Pick<MoveRow, 'state' | 'step'> | null | undefined) => !!r && (r.state === 'moving' || r.state === 'returning' || r.state === 'waiting' && r.step !== 'send');
/** They've been asked about those that have gone there, or have said to keep them, and it hasn't moved yet: the ordinary reading takes none away. */
export const keeping = (r: MoveRow | null | undefined) => !!r && (r.state === 'stuck' && wasOf(r).needs === 'answer' || (r.state === 'stuck' || r.state === 'waiting') && !!wasOf(r).keep);
const wanting = (r: MoveRow) => r.state === 'moving' || r.state === 'waiting' || r.state === 'returning' || r.state === 'moved' && r.step !== 'done';
/** Lays `was` over what's written for a part, whatever it's doing. */
export const lay = (env: Env, r: Pick<MoveRow, 'account' | 'area' | 'part'>, was: Record<string, unknown>) => env.DB.prepare('UPDATE moves SET was = json_patch(was, ?4) WHERE account = ?1 AND area = ?2 AND part = ?3').bind(r.account, r.area, r.part, JSON.stringify(was));
/** Writes down how a part is getting on, if it's still at what it was at: someone may have asked for something else meanwhile. */
export async function put(env: Env, now: number, r: MoveRow, w: Partial<Went>): Promise<boolean> {
  const next = { ...r, ...Object.fromEntries((['state', 'step', 'there', 'here', 'late', 'held', 'left', 'note'] as const).flatMap((k) => w[k] === undefined ? [] : [[k, w[k]]])) } as MoveRow, had = wasOf(r), needs = w.needs === undefined ? had.needs : w.needs ?? undefined;
  const asks = next.state === 'stuck' || needs === 'answer', done = next.state === 'moved' ? next.done ?? now : next.state === 'back' || next.state === 'waiting' ? null : next.done;
  const said = { ...w.needs === undefined ? {} : { needs: w.needs }, ...asks ? had.since ? {} : { since: now } : /* (one that's tried again by itself hasn't got past it yet) */ had.must && had.since && next.state !== 'moved' && next.state !== 'back' ? {} : { since: null, told: null } };
  const [, wrote] = await env.DB.batch([lay(env, r, w.was ?? {}), env.DB.prepare('UPDATE moves SET state = ?4, step = ?5, there = ?6, here = ?7, late = ?8, held = ?9, left = ?10, note = ?11, done = ?12, was = json_patch(was, ?13) WHERE account = ?1 AND area = ?2 AND part = ?3 AND state = ?14 AND step = ?15')
    .bind(r.account, r.area, r.part, next.state, next.step, next.there, next.here, next.late, next.held, next.left, next.note === null ? null : clipped(next.note), done, JSON.stringify(said), r.state, r.step)]);
  return !!wrote!.meta.changes;
}
/** What's said fits where it's shown, and ends at the end of a sentence. */
export function clipped(note: string, most = 300) { if (note.length <= most) return note; const cut = note.slice(0, most), end = cut.lastIndexOf('. '); return end > 0 ? cut.slice(0, end + 1) : `${cut.slice(0, most - 1)}…`; }
/** A row that no steps made: the morning, brought by a tap (./moves/morning.ts), and areas that core copies (./carry.ts). */
export async function writeRow(env: Env, now: number, r: Pick<MoveRow, 'account' | 'area' | 'part' | 'state'> & Partial<Pick<MoveRow, 'step' | 'there' | 'here' | 'late' | 'held' | 'left' | 'note'>>, was: Record<string, unknown> = {}): Promise<void> {
  await env.DB.prepare(`INSERT INTO moves (account, area, part, state, step, there, here, late, held, left, note, was, started, done) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, json_patch('{}', ?12), ?13, CASE WHEN ?4 = 'moved' THEN ?13 END)
    ON CONFLICT (account, area, part) DO UPDATE SET state = ?4, step = ?5, there = ?6, here = ?7, late = ?8, held = ?9, left = ?10, note = ?11, was = json_patch(was, ?12), done = CASE WHEN ?4 = 'moved' THEN coalesce(done, ?13) END`)
    .bind(r.account, r.area, r.part, r.state, r.step ?? 'done', r.there ?? null, r.here ?? null, r.late ?? 0, r.held ?? 0, r.left ?? 0, r.note ?? null, JSON.stringify(was), now).run();
}
/** What the first generation told them of, kept before the first of it is turned off and never written over: asked again, it would only be what's left. What's kept is the answer. */
export async function keepOlder<T>(env: Env, r: Pick<MoveRow, 'account' | 'area' | 'part'>, older: T): Promise<T> {
  await env.DB.prepare("UPDATE moves SET was = json_set(was, '$.older', json(?4)) WHERE account = ?1 AND area = ?2 AND part = ?3 AND json_type(was, '$.older') IS NULL").bind(r.account, r.area, r.part, JSON.stringify(older)).run();
  const row = await rowIn(env, r.account, r.area, r.part); return row ? wasOf(row).older as T : older;
}

/* ---- how it looks ---- */
const asSeen = (s: MoveRow['state']): Move['state'] => s === 'back' ? 'offered' : s;
/** Which question is waiting for them. (What has gone comes first, as it's what an answer is taken to be about) */
const askedOf = (r: MoveRow): { about?: string } => { const w = wasOf(r); if (w.needs !== 'answer') return {}; const about = r.held ? 'gone' : w.ask; return about ? { about } : {}; };
type Before = NonNullable<Awaited<ReturnType<NonNullable<Mover['before']>>>>;
function viewOf(id: MoveId, m: Mover, rows: MoveRow[], actor: Pick<Actor, 'gen1' | 'role'>, before: Before = {}, must = false): Move {
  const by = new Map(rows.map((r) => [r.part, r])), left = new Set<string>();
  const parts = m.parts.map(({ id: part, name }): Move['parts'][number] => {
    const r = by.get(part); if (!r || r.state === 'back') { const { fine: _, ...known } = before[part] ?? {}; return { id: part, name, state: 'offered', late: 0, held: 0, ...known }; }
    const w = wasOf(r); for (const l of w.left ?? []) left.add(l); if (r.state === 'moved') for (const l of w.apart ?? []) left.add(`As it came across: ${l}`.slice(0, 300));
    return { id: part, name, state: asSeen(r.state), ...r.there === null ? {} : { there: r.there }, ...r.here === null ? {} : { here: r.here }, late: r.late, ...r.done === null || r.state !== 'moved' ? {} : { at: iso(r.done) }, ...r.note || keptSaid(r, name.toLowerCase()) ? { note: r.note ?? keptSaid(r, name.toLowerCase())! } : {}, held: r.held, ...w.needs ? { needs: w.needs } : {}, ...askedOf(r), ...r.state === 'moved' && before[part]?.leaves ? { leaves: clipped(before[part].leaves, 600) } : {} };
  });
  const has = (s: Move['state']) => parts.some((p) => p.state === s), state = (['returning', 'moving', 'stuck', 'waiting', 'moved'] as const).find(has) ?? 'offered', ends = rows.flatMap((r) => r.state === 'moved' && r.done !== null ? [r.done] : []);
  return { id, state, ...ends.length ? { at: iso(Math.max(...ends)) } : {}, canGoBack: !!actor.gen1 && !must && rows.some((r) => r.state !== 'back' && r.state !== 'returning'), parts, left: [...left] };
}
export async function seen(env: Env, d: Deps, account: string, actor: Actor, area: MoveId): Promise<Move> { const m = moverOf(d, area)!, rows = await rowsIn(env, account, area); return viewOf(area, m, rows, actor, await m.before?.(env, account, actor) ?? {}, isMust(env, area)); }
/** Areas in the order they're shown: those they may move, and those they have. And, for somebody with things there that may move, what one press would bring (./moves/all.ts). Nobody's offered a move of nothing; and somebody whose account there was only made for them isn't told of what was made by itself, unless it's `every` one that's asked for. It's all of it or none: with any of it theirs, they see what anybody does. */
async function listed(env: Env, d: Deps, actor: Actor, every = false): Promise<{ moves: Move[]; offer?: Offer; must?: Must; unsaid?: true }> {
  const all = await rowsIn(env, actor.account), moves: Move[] = [], stopped = new Set<MoveId>(), may = (area: MoveId) => !!moverOf(d, area) && mayMove(env, area, actor), silent = (area: MoveId) => !every && unheard(env, actor, area), told = all.filter((r) => !silent(r.area as MoveId)), open = (area: MoveId) => may(area) && !silent(area), none = nothing(actor, told, open), hush = !every && !!actor.gen1made && !theirs(told);
  for (const area of MoveId.options) {
    const m = moverOf(d, area), rows = all.filter((r) => r.area === area), begun = rows.some((r) => r.state !== 'back'); if (!m || silent(area) || !(begun || actor.gen1 && may(area) && !none) || begun && hush) continue;
    // (it began here, so there's nothing of it to offer, in the list or in the one press)
    const known = m.before ? await m.before(env, actor.account, actor) : {}; if (!known && !begun) { stopped.add(area); continue; }
    const before = known ?? {}; moves.push(viewOf(area, m, rows, actor, before, isMust(env, area))); if (m.parts.every((p) => before[p.id]?.note && !before[p.id]!.fine || rows.some((r) => r.part === p.id && r.state !== 'back'))) stopped.add(area);
  }
  const offer = (none || hush) && !moves.length ? undefined : offerOf(actor, told, moves, stopped, open, (a) => isMust(env, a)), must = mustOf(actor, all, MoveId.options.filter((a) => isMust(env, a) && may(a))); return { moves, ...must ? { must } : {}, ...offer ? { offer: { ...offer, ...none ? { areas: [], show: false } : {}, notYet: offer.notYet.filter((a) => !silent(a)) } } : {}, ...!moves.length && (MoveId.options.some(open) || !MoveId.options.some(may)) && unsaid(actor, told, open) ? { unsaid: true as const } : {} };
}

/* ---- in the account's object ---- */
export interface Asked { /** they pressed the one button for everything, before any of it had been counted: it stands for a second press only where both sides agree */ all?: true; quiet?: true; without?: boolean; step?: 'copy' | 'switch' | 'again' | 'spare'; anyway?: true }
const nextKey = (r: Pick<MoveRow, 'area' | 'part'>) => `next:${r.area}:${r.part}`, failKey = (r: Pick<MoveRow, 'area' | 'part'>) => `fails:${r.area}:${r.part}`;
/** A step of its has been tried this often and won't go. */
export const failing = (recall: (k: string) => string | undefined, r: Pick<MoveRow, 'area' | 'part'>) => Number(recall(failKey(r)) ?? 0) >= 5;
/** Something has been asked for, or has changed: every part of an area is looked at again now. */
export function stir(h: Hands, area: string, parts: readonly { id: string }[]) { ready(h, area, parts); h.ring(`move:${area}`, h.d.now()); }
/** (before what's asked is written down as well: stopped just after that, the next look mustn't think it's waiting for them) */
function ready(h: Hands, area: string, parts: readonly { id: string }[]) { for (const p of parts) { h.remember(nextKey({ area, part: p.id }), null); h.remember(failKey({ area, part: p.id }), null); } }

/** Has parts that have moved, and got to one of `from`, go on from `step` again. (Not one that was disconnected: there's nothing of it.) */
export async function afresh(h: Hands, area: string, parts: readonly string[], step: string, from: readonly string[]) {
  const { results } = await h.env.DB.prepare("UPDATE moves SET step = ?4 WHERE account = ?1 AND area = ?2 AND state = 'moved' AND json_extract(was, '$.closed') IS NULL AND part IN (SELECT value FROM json_each(?3)) AND step IN (SELECT value FROM json_each(?5)) RETURNING area, part").bind(h.account, area, JSON.stringify(parts), step, JSON.stringify(from)).all<Pick<MoveRow, 'area' | 'part'>>(); for (const x of results) h.remember(nextKey(x), null);
}

/** Looks again now at an area someone else has changed, or that's worth it whenever they're here: what had finished too. `stuck`: and what had stopped, since what it stopped at may be over. */
export async function anew(h: Hands, area: string, stuck = false): Promise<void> {
  const m = moverOf(h.d, area); if (!m) return; if (stuck) for (const r of await rowsIn(h.env, h.account, area)) if (r.state === 'stuck') await h.put(r, { state: 'waiting' }); await afresh(h, area, m.parts.map((p) => p.id), 'keep', ['done']); stir(h, area, m.parts);
}

/** An area's rows as it's begun. `over`: what may be begun again. One that was waiting goes on from where it was. That it may move with nothing to tell them (`quiet`) is said once, and holds until they've gone back. */
function begun(h: Hands, area: MoveId, m: Mover, was: Pick<Was, 'asked' | 'run' | 'self'>, over: readonly MoveRow['state'][] = ['back', 'waiting', 'stuck']): D1PreparedStatement[] {
  const must = isMust(h.env, area), on = { run: null, self: null, ...was, ...must ? { asked: { ...was.asked, all: true as const } } : {}, must: must || null, kept: null, bare: null, needs: null, since: null, told: null, off: null }, fresh = JSON.stringify({ ...on, closed: null, keep: null, brake: null }); ready(h, area, m.parts);
  return m.parts.map((p) => h.env.DB.prepare(`INSERT INTO moves (account, area, part, state, step, was, started) VALUES (?1, ?2, ?3, 'moving', 'send', json_patch('{}', ?4), ?5)
    ON CONFLICT (account, area, part) DO UPDATE SET state = 'moving', step = CASE WHEN moves.state = 'waiting' THEN step ELSE 'send' END, note = NULL, was = json_patch(json_patch(json_remove(was, '$.asked'), CASE WHEN moves.state = 'waiting' THEN ?6 ELSE ?4 END), CASE WHEN moves.state <> 'back' AND json_extract(moves.was, '$.asked.quiet') THEN '{"asked":{"quiet":true}}' ELSE '{}' END), there = NULL, here = NULL, held = 0, done = NULL, late = CASE WHEN moves.state = 'back' THEN 0 ELSE late END, left = CASE WHEN moves.state = 'back' THEN 0 ELSE left END, started = CASE WHEN moves.state = 'back' THEN ?5 ELSE started END
    WHERE moves.state IN (SELECT value FROM json_each(?7))`).bind(h.account, area, p.id, fresh, h.d.now(), JSON.stringify(on), JSON.stringify(over)));
}
async function begin(h: Hands, area: MoveId, m: Mover, was: Pick<Was, 'asked' | 'run' | 'self'>) { await h.env.DB.batch(begun(h, area, m, was)); stir(h, area, m.parts); h.news(); }
const sure = (actor: Actor) => { if (!actor.gen1) throw new Refused('cannot', actor.gen1gone ? 'The older InFlite account has gone, so there’s nothing there to move.' : 'Sign in to the older InFlite first, so that InFlite can see what’s there.'); };
/** Asked twice, by two taps or two devices, it's one move: the second is answered with how it's going. */
export async function start(h: Hands, actor: Actor, area: MoveId, asked: Asked): Promise<Move> {
  const m = moverOf(h.d, area); if (!m || !mayMove(h.env, area, actor)) throw new Refused('cannot', 'That can’t be moved here yet.');
  sure(actor); await begin(h, area, m, { asked });
  // (one that has moved is begun again by nothing, but may still be asked for something more: that's its step)
  if (asked.step === 'again' || asked.step === 'spare') { await h.env.DB.prepare("UPDATE moves SET step = ?3 WHERE account = ?1 AND area = ?2 AND state = 'moved'").bind(h.account, area, asked.step).run(); stir(h, area, m.parts); }
  return seen(h.env, h.d, h.account, actor, area);
}
/** One press for all of these. Only what hasn't begun, has gone back or has stopped is begun: whatever's on its way, waiting or here is left as it is, so that pressed twice, or on two devices, it's one move.
 *  All their rows are written at once, so that stopped anywhere it's all of them or none. */
export async function startAll(h: Hands, actor: Actor, areas: readonly MoveId[]): Promise<Move[]> {
  const may = MoveId.options.flatMap((a) => { const m = areas.includes(a) && mayMove(h.env, a, actor) ? moverOf(h.d, a) : undefined; return m ? [[a, m] as const] : []; }); if (!may.length) throw new Refused('cannot', 'That can’t be moved here yet.'); sure(actor);
  const all = await rowsIn(h.env, h.account), go = may.filter(([a, m]) => m.parts.some((p) => { const r = all.find((x) => x.area === a && x.part === p.id); return !r || r.state === 'back' || r.state === 'stuck'; }));
  if (go.length) {
    // (their clocks first: with nobody here to come back, that's all there'd be to go on with rows that were written just before it was stopped)
    for (const [a] of go) h.ring(`move:${a}`, h.d.now() + 60e3); await h.env.DB.batch(go.flatMap(([a, m]) => begun(h, a, m, { asked: { all: true } }, ['back', 'stuck']))); for (const [a, m] of go) stir(h, a, m.parts); h.news();
  }
  return (await listed(h.env, h.d, actor)).moves;
}
/** How much of an area there is, as they look at it. Nothing's begun, or written down. */
export const peek = async (h: Hands, actor: Actor, area: MoveId): Promise<Looked> => { const m = moverOf(h.d, area); return m?.look && actor.gen1 && mayMove(h.env, area, actor) ? m.look(h, actor) : { parts: [] }; };
/** Every area there is, for someone who hasn't come to do it. Nothing there is made quiet: it's still all that tells them anything. */
export async function moveAll(h: Hands): Promise<Move[]> {
  const actor = await actorOf(h.env, h.account, 'system'); if (!actor) return [];
  // (what's waiting or stuck beside what has moved is taken up too: they aren't here to do that either)
  // (somebody new has it here at once. What's there is looked at all the same: until it has been, nothing may say that none is left (core/src/older-left.ts), and the older InFlite could never be stopped)
  if (actor.gen1 || actor.gen1gone) for (const area of MoveId.options) { const m = moverOf(h.d, area); if (!m || !mayMove(h.env, area, actor)) continue; const rows = await rowsIn(h.env, h.account, area); if (!rows.length || rows.some((r) => ['back', 'stuck', 'waiting'].includes(r.state))) { if (!rows.length && actor.gen1made && m.opens) await m.opens(h.env, actor); await begin(h, area, m, { asked: {}, run: true, self: true }); } }
  return (await listed(h.env, h.d, actor, true)).moves;
}
/** What has to come, and they've been told of it: whatever of it hasn't begun, or has stopped, does now. Whether or not anything could, they aren't told again. */
export async function goOn(h: Hands, actor: Actor, areas: readonly MoveId[]): Promise<Move[]> {
  const all = await rowsIn(h.env, h.account), these = MoveId.options.filter((a) => areas.includes(a) && isMust(h.env, a) && mayMove(h.env, a, actor) && moverOf(h.d, a)); await toldOf(h, these);
  if (actor.gen1 && these.length) { for (const a of these) await enlist(h, a, all.filter((r) => r.area === a), () => stir(h, a, moverOf(h.d, a)!.parts)); await startAll(h, actor, these); } h.news(); return (await listed(h.env, h.d, actor)).moves;
}
export async function answer(h: Hands, actor: Actor, area: MoveId, part: string, gone: 'keep' | 'remove', about?: string): Promise<Move> {
  const m = moverOf(h.d, area), r = m && await rowIn(h.env, h.account, area, part); if (!m || !r) throw new Refused('not_found');
  // (said twice, or of a question that something else has answered since: the next one isn't answered with it)
  if (wasOf(r).needs === 'answer' && (about === undefined || about === askedOf(r).about)) {
    // (until it's here, the steps go on with what they said. Once it is, core does it)
    if (r.state !== 'moved') await h.put(r, { state: 'moving', step: 'read', note: null, held: 0, needs: null, was: gone === 'keep' ? { keep: true } : { brake: false } });
    else if (m.answer) await h.put(r, { ...await m.answer(h, actor, r, gone), held: 0, needs: null });
    stir(h, area, m.parts); h.news();
  }
  return seen(h.env, h.d, h.account, actor, area);
}
export async function goBack(h: Hands, actor: Actor, area: MoveId): Promise<Move> {
  const m = moverOf(h.d, area), rows = m ? await rowsIn(h.env, h.account, area) : []; if (!m || !rows.length) throw new Refused('cannot', 'That hasn’t been moved here.');
  if (isMust(h.env, area)) throw new Refused('cannot', 'This is kept here now, so it can’t go back to the older InFlite.');
  if (rows.some((r) => r.state !== 'back' && r.state !== 'returning')) {
    if (!actor.gen1) throw new Refused('cannot', actor.gen1gone ? 'The older InFlite account has gone, so this can’t go back to it.' : 'Sign in to the older InFlite first, so that this can go back to it.'); const stays = await m.stays?.(h.env, h.account); if (stays) throw new Refused('cannot', stays); ready(h, area, m.parts);
    await h.env.DB.prepare("UPDATE moves SET state = 'returning', step = 'back', note = NULL, held = 0, was = json_patch(was, ?3) WHERE account = ?1 AND area = ?2 AND state NOT IN ('back', 'returning')").bind(h.account, area, JSON.stringify({ asked: null, self: null, needs: null, since: null, told: null })).run(); h.news();
  }
  // (some of it may be on its way back already, only because it may no longer move: from now on it's because they said)
  if (rows.some((r) => wasOf(r).off)) await h.env.DB.batch(rows.map((r) => lay(h.env, r, { off: null })));
  if (rows.some((r) => r.state !== 'back')) stir(h, area, m.parts);
  return seen(h.env, h.d, h.account, actor, area);
}
/** They're here. The rule for new mail is looked at again, since they may just have moved it. What's under way goes on, if it had stopped; what was begun for them is finished now that they've come; and an area that moves by itself starts, but never again for someone who went back, unless it has to come. */
export async function visit(h: Hands, actor: Actor): Promise<void> {
  const all = await rowsIn(h.env, h.account); if (!all.length && !h.env.MOVES) return; let any = false;
  for (const area of MoveId.options) {
    const m = moverOf(h.d, area), rows = all.filter((r) => r.area === area); if (!m) continue;
    const ran = rows.filter((r) => wasOf(r).run); for (const r of ran) await h.env.DB.batch([lay(h.env, r, { run: null }), h.env.DB.prepare("UPDATE moves SET step = 'after' WHERE account = ?1 AND area = ?2 AND part = ?3 AND state = 'moved'").bind(h.account, area, r.part)]);
    if (ran.length || rows.some((r) => r.state === 'moved' && r.step === 'rule') || actor.gen1 && rows.some(signedOut) || actor.gen1gone && rows.some((r) => r.step === 'hush')) stir(h, area, m.parts); else if (actor.gen1gone && rows.some((r) => r.state === 'stuck') && await m.over?.(h.env, h.account)) await anew(h, area, true); else if (m.fresh && rows.some((r) => wanting(r) || r.state === 'moved')) await anew(h, area); else if (rows.some((r) => wanting(r) || r.state === 'stuck' && !mayMove(h.env, area, actor))) h.ring(`move:${area}`, h.d.now() + 5000);
    // (or what of it was only stopped when it might no longer move)
    const back = rows.filter((r) => r.state === 'back'), must = isMust(h.env, area); if (must && actor.gen1 && mayMove(h.env, area, actor) && await enlist(h, area, rows, () => stir(h, area, m.parts))) any = true;
    if (actor.gen1 && (must || allows(h.env, area) === 'all') && mayMove(h.env, area, actor) && (!rows.length && !(actor.gen1made && m.opens) || back.length && back.every((r) => must || wasOf(r).off))) { await begin(h, area, m, { asked: {}, self: true }); any = true; }
  }
  ringNotices(h, actor);
  // (whether there's anything there to offer them is asked afterwards, so that nothing they're doing waits for it)
  if (wondering(actor, any ? await rowsIn(h.env, h.account) : all, (a) => !!moverOf(h.d, a) && mayMove(h.env, a, actor), h.d.now())) h.ring(`move:${AREA}`, h.d.now());
}
/** Something a part was waiting for may have come: notifications on a device, a calendar connected by hand, or a connection carried on with. */
export async function perhaps(h: Hands, needs: 'notify' | 'calendars' | 'resume'): Promise<void> {
  for (const r of await rowsIn(h.env, h.account)) if (wasOf(r).needs === needs || needs === 'notify' && r.state === 'moved' && r.step === 'hush') { const m = moverOf(h.d, r.area); if (m) stir(h, r.area, m.parts); }
  if (needs === 'notify') ringNotices(h);
}

const SIGN_IN = 'Sign in to the older InFlite once to carry on.', signedOut = (r: MoveRow) => r.note === SIGN_IN;
/** What a step that couldn't be done means. What has moved stays moved, whatever goes wrong after. */
function trouble(h: Hands, r: MoveRow, e: unknown, fails: number): Went {
  const code = e instanceof Refused ? e.code : null, soon = Math.max(e instanceof TryLater ? e.seconds : e instanceof Refused ? e.extra.retry ?? 0 : 0, backoff(fails, h.d.random(), 60, isAway(e) ? AWAY : 6 * 3600)), past = r.state === 'moved' || r.state === 'returning';
  if (e instanceof SignedOut || code === 'source_signed_out') return past ? { note: r.state === 'moved' ? r.note : SIGN_IN, again: Math.max(soon, 3600) } : { state: 'waiting', note: SIGN_IN, again: Math.max(soon, 3600) };
  // (one that isn't asked again for a while stands still till then, so it's said at once, as carry.ts does)
  if (isAway(e)) return fails < 3 && soon < 240 || r.state === 'moved' ? { again: soon } : { ...past ? {} : { state: 'waiting' as const }, note: 'The older InFlite isn’t answering. This carries on when it does.', again: soon };
  if (!(e instanceof Refused)) broke('move', e, { area: r.area, part: r.part, step: r.step });
  if (r.state === 'moved') return { again: Math.max(soon, 600) };
  if (code === 'cannot' && r.state !== 'returning') return { state: 'stuck', note: (e as Refused).message, again: null };
  if (fails < 5) return { again: soon };
  return r.state === 'returning' ? { note: 'Something went wrong on the way back. InFlite will keep trying.', again: soon } : { state: 'stuck', note: 'Something went wrong here, so this stays in the older InFlite for now.', again: null };
}
/** The timer `move:<area>`: takes steps for a while, writes down where each got to, and says when to look again. One for an area this version doesn't know is let go. */
export async function moveOn(h: Hands, area: string): Promise<number | null> {
  if (area === AREA) return seek(h); if (area === NOTICES) return notices(h); const m = moverOf(h.d, area); if (!m) return null;
  let rows = await rowsIn(h.env, h.account, area); if (!rows.length) return null;
  // (what has to come and has stopped is on a clock of its own)
  for (const r of rows) if (retried(h.env, r)) { const due = h.recall(nextKey(r)); if (due !== 'asked' && !(Number(due) > h.d.now())) { for (const k of [nextKey(r), failKey(r)]) h.remember(k, null); await revive(h.env, r); } }
  const began = h.d.now(), actor = await actorOf(h.env, h.account, 'connector'); if (!actor) return began + DAY;
  // (it may no longer move: what has moved is left as it is, and what hasn't stops where nobody can tell it began)
  if (!mayMove(h.env, area as MoveId, actor)) for (const r of rows) if (r.state === 'moving' || r.state === 'waiting' || r.state === 'stuck') { h.remember(nextKey(r), null); await h.env.DB.prepare("UPDATE moves SET state = 'returning', step = 'back', note = NULL, held = 0, was = json_patch(was, ?4) WHERE account = ?1 AND area = ?2 AND part = ?3 AND state = ?5").bind(h.account, area, r.part, JSON.stringify({ off: true, needs: null, since: null, told: null }), r.state).run(); }
  const parts = m.whole ? m.parts.slice(0, 1) : m.parts; let next = Infinity, steps = 0; const later = (t: number) => { next = Math.min(next, t); };
  for (const { id: part } of parts) for (;;) {
    if (h.signal.aborted) return null; const r = await rowIn(h.env, h.account, area, part); if (!r || !wanting(r)) break;
    const now = h.d.now(), due = h.recall(nextKey(r)); if (due === 'asked' || due && Number(due) > now || now - began > LOOK || steps++ >= STEPS) break;
    let w: Went; const k = failKey(r); h.remember(nextKey(r), 'going');
    try { w = !actor.gen1 && !actor.gen1gone ? { ...r.state === 'moving' || r.state === 'waiting' ? { state: 'waiting' as const } : {}, ...r.state === 'moved' ? {} : { note: SIGN_IN }, again: 3600 } : r.state === 'returning' ? { note: null, ...await m.back(h, actor, r) } : await held(h, actor, r) ?? await m.go(h, actor, r); h.remember(k, null); } catch (e) {
      if (h.signal.aborted || e instanceof Stopped) return h.signal.aborted ? null : h.d.now() + 5000;
      const fails = Number(h.recall(k) ?? 0) + 1; h.remember(k, String(fails)); w = trouble(h, r, e, fails);
    }
    w = onward(h.env, r, w);
    // (what stops one part of an area that goes all at once stops them all; what it said is the first's to say)
    if (m.whole && w.state && !w.also) w.also = Object.fromEntries(m.parts.slice(1).map((p) => [p.id, { state: w.state }]));
    const wrote = await h.put(r, w); for (const [p, x] of Object.entries(w.also ?? {})) { const o = await rowIn(h.env, h.account, area, p); if (o) await h.put(o, x); }
    if (!wrote) continue; if (JSON.stringify([w.state ?? r.state, w.note === undefined ? r.note : w.note, w.here ?? r.here, w.there ?? r.there, w.held ?? r.held]) !== JSON.stringify([r.state, r.note, r.here, r.there, r.held])) h.news();
    // (unless it's been asked for again since)
    if (h.recall(nextKey(r)) === 'going') h.remember(nextKey(r), w.again === 0 ? null : w.again === null ? 'asked' : String(h.d.now() + w.again * 1000));
  }
  // (looked at last, since one part's step may be what another was waiting for)
  rows = await rowsIn(h.env, h.account, area); for (const r of rows) if ((wanting(r) || retried(h.env, r)) && parts.some((p) => p.id === r.part)) { const due = h.recall(nextKey(r)); if (due !== 'asked') later(Number(due) || h.d.now()); }
  // (one that has stood still for a day, wanting them, is worth a notice, or for one that's only copied a line above their files: once, and never for someone who isn't here yet)
  const still = rows.filter((r) => { const w = wasOf(r); return w.since && !w.told && !w.run && !unheard(h.env, actor, area) && (!w.must || r.state === 'stuck'); }), old = still.filter((r) => wasOf(r).since! + DAY <= h.d.now()); for (const r of still) if (!old.includes(r)) later(wasOf(r).since! + DAY);
  if (old.length) { if (!m.quiet) await tell(h.env, h.d, h.account, { title: `Moving your ${m.name ?? 'things'} needs a look`, body: old[0]!.note ?? undefined, url: SCREEN, tag: `move:${area}` }, { kind: 'account' }); await h.env.DB.batch(still.map((r) => lay(h.env, r, { told: true }))); }
  return next === Infinity ? null : Math.max(next, h.d.now());
}

export const moveViews = (d: Deps): Pick<Handlers<'live', Env>, 'moves.list' | 'moves.begin' | 'moves.go' | 'moves.later' | 'moves.look' | 'moves.start' | 'moves.answer' | 'moves.back' | 'moves.run'> => ({
  'moves.list': async (c) => listed(c.env, d, c.actor),
  'moves.begin': async (c) => ({ moves: await inside(c.env, c.mine, 'startAll', c.actor, c.body.areas) }),
  'moves.go': async (c) => ({ moves: await inside(c.env, c.mine, 'goOn', c.actor, c.body.areas) }),
  'moves.later': async (c) => { await inside(c.env, c.mine, 'notNow', c.body.areas); c.touch(c.mine, 'connections'); return { ok: true as const }; },
  'moves.look': async (c) => inside(c.env, c.mine, 'peek', c.actor, c.params.id),
  'moves.start': async (c) => ({ move: await inside(c.env, c.mine, 'move', c.actor, c.params.id, c.body) }),
  'moves.answer': async (c) => ({ move: await inside(c.env, c.mine, 'answer', c.actor, c.params.id, c.params.part, c.body.gone, c.body.about) }),
  'moves.back': async (c) => ({ move: await inside(c.env, c.mine, 'goBack', c.actor, c.params.id) }),
  'moves.run': async (c) => ({ moves: await inside(c.env, c.body.account, 'moveAll') }),
});
