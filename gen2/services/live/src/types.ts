import type { Actor, Api, AskedJob, Connector, CrossJob, Found, FoundJob, LiveNote, MarkJob, RouteName, SendJob, ServiceBinding, StopJob, Telling, Touched } from '@inflite/contract';
import { Refused, TryLater, type AnswerOf, type BodyOf, type ParamsOf, type QueryOf } from '@inflite/contract';
import { faultOf, newId, type Gen1Env } from '@inflite/server';
import type { Account } from './account.ts';

export type Tell = Telling;
export type Note = Omit<Tell, 'account'>;
export type Job = FoundJob | SendJob | MarkJob | StopJob | CrossJob | AskedJob
  /** something of this account's changed: work out what, and tell its webhooks */
  | { do: 'hooks'; account: string; received?: string[] }
  /** open streams that couldn't be told of a change: which space's, when nobody could say who's in it; or whose, and what to tell them, when their own object didn't answer (./tell.ts) */
  | { do: 'tell'; touched?: Touched[]; account?: string; notes?: LiveNote[] }
  | { do: 'deliver'; hook: string; id: string; body: string; tries: number }
  | { do: 'push'; account: string; note: Note; at: number; tries?: number; /** one device, on a second try */ only?: string; /** and those that wait on it (./push.ts) */ held?: string[] };
/** Objects of ours that are only ever asked by fetch: one for each name. */
export interface Rooms { idFromName(name: string): DurableObjectId; get(id: DurableObjectId): { fetch(r: Request): Promise<Response> } }
export interface Env extends Gen1Env {
  DB: D1Database; KEEP_KEY: string; /** where people reach InFlite: the address services send them back to */ ORIGIN?: string; /** every address of ours, comma separated, `ORIGIN` among them: they’re sent back to the one they left from */ ORIGINS?: string;
  /** the iPhone app, TEAMID.bundle.id; and the owner's Apple push key, its id and its .p8 text. Without all three the app isn't notified */ APPLE_APP?: string; APNS_KEY_ID?: string; APNS_KEY?: string;
  /** what may move here from the first generation, and for whom: see ./moving.ts */ MOVES?: string;
  /** 'on': streams say how many times each kind of thing has changed, so that a device only asks for what has. Anything else, and they don't (./account.ts) */ MARKS?: string;
  CORE: ServiceBinding; IDENTITY: ServiceBinding; MAIL?: ServiceBinding; /** for moving chats across (moves/chat.ts), and whether a notice that waited is still so (still.ts): nothing else asks it */ CHAT?: ServiceBinding;
  /** where people ride together, and where someone's phone meets their ride (./astra.ts). Without them each way in says it can't yet, and that's how to turn them off: the objects themselves are for good */
  WORLD?: Rooms; PAIR?: Rooms;
  ACCOUNT: { idFromName(name: string): DurableObjectId; get(id: DurableObjectId): AccountStub };
  JOBS: { send(job: Job, o?: { delaySeconds?: number }): Promise<unknown>; sendBatch(all: { body: Job; delaySeconds?: number }[]): Promise<unknown> };
}
/** A reminder in the first generation, as far as ringing goes: its version and time of change there, whether it's still to do, whether it rings, and when. */
export interface Bell { ref: string; v: number; updated: string; open: boolean; on: boolean; due: number | null }
export interface Rung { did: 'done' | 'changed' | 'gone' | 'past'; /** as it is there now */ now?: Bell }
/** What moving someone here asks of the first generation's connectors, beyond reading and writing (connectors/index.ts). `part` is a connector's id. */
export interface Older {
  /** every record there with its mark, in one pass; how many it says it has itself; and how many of its links lead to what isn't coming */
  there(api: Api, part: string): Promise<{ refs: [ref: string, updated: string][]; count: number; left?: number; bells?: Bell[] }>;
  /** how many there are, if it can say in one ask. Null: it can't */ few(api: Api, part: string): Promise<number | null>;
  /** stops one ringing there, or starts it again. Each asks once: `changed` means someone else was first */
  hush(api: Api, bell: Pick<Bell, 'ref' | 'v'>): Promise<Rung>; speak(api: Api, bell: Bell): Promise<Rung>;
  /** of all there, those that would still ring, and those that were stopped and are to ring again: the soonest first */
  toHush(all: Bell[]): Bell[]; toWake(all: Bell[], silenced: { has(ref: string): boolean }, now: Date): Bell[];
  /** calendars brought in there from a file, which have no link to follow */
  imported(api: Api): Promise<{ calendars: { id: string; name: string; refs: string[] }[]; items: Found[]; until?: string }>;
  /** the connection an address makes */
  linkId(url: string): string | Promise<string>;
}
/** What the outside world is to this service, so that tests can stand in for it. */
export interface Deps {
  connectors: Connector[]; older?: Older;
  fetch(url: string, init: RequestInit): Promise<Response>;
  /** every address a name has */
  lookup(host: string): Promise<string[]>;
  connect: Api['connect'];
  now(): number;
  /** 0 to 1 */
  random(): number;
}
/** A setting by name, for a connector's `id` and `secret`. */
export const setting = (env: Env, name: string) => { const v = (env as unknown as Record<string, unknown>)[name]; return typeof v === 'string' && v ? v : undefined; };

/* ---- an account's object ---- */
export type Op = 'tell' | 'end' | 'look' | 'start' | 'back' | 'set' | 'stop' | 'receive' | 'rang' | 'give' | 'devices' | 'glances' | 'mailOut' | 'mailMark' | 'quiet' | 'wake' | 'nudge' | 'held' | 'move' | 'moveAll' | 'startAll' | 'goOn' | 'notNow' | 'peek' | 'answer' | 'goBack' | 'stir' | 'mornings' | 'access' | 'depart' | 'remove';
export type Said = { ok: true; v: unknown } | { ok: false; code: Refused['code']; message: string; extra: Refused['extra'] };
export interface AccountStub { run(account: string, op: Op, args: unknown[]): Promise<Said>; fetch(r: Request): Promise<Response> }
/** Asks an account's object to do something. (A refusal crosses as plain data: an error's own fields may not.) */
export async function inside<K extends Op>(env: Env, account: string, op: K, ...args: Parameters<Account[K]>): Promise<Awaited<ReturnType<Account[K]>>> {
  const r = await env.ACCOUNT.get(env.ACCOUNT.idFromName(account)).run(account, op, args);
  if (!r.ok) throw new Refused(r.code, r.message, r.extra);
  return r.v as Awaited<ReturnType<Account[K]>>;
}
/** Asks another service, and keeps what it wants others told. */
export async function asking<N extends RouteName>(to: ServiceBinding, actor: Actor, name: N, a: { params?: ParamsOf<N>; query?: QueryOf<N>; body?: BodyOf<N>; origin?: string } = {}): Promise<{ body: AnswerOf<N>; touched: Touched[]; tell: Tell[] }> {
  const r = await to.call({ route: name, actor, params: a.params ?? {}, query: a.query ?? {}, body: a.body, request: newId('req'), origin: a.origin ?? '' } as unknown as Parameters<ServiceBinding['call']>[0]);
  if (!r.ok) throw new Refused(r.error.code, r.error.message, r.error);
  return { body: r.body as AnswerOf<N>, touched: r.touched ?? [], tell: r.tell ?? [] };
}
/** The account behind a background job, or null once it has gone. */
export async function actorOf(env: Env, account: string, via: 'connector' | 'system'): Promise<Actor | null> {
  const { actor } = (await asking(env.IDENTITY, system(account), 'actor.of', { params: { account } })).body;
  return actor && { ...actor, via, fresh: false, scopes: '*' };
}
/** A stream goes both ways, and stays open after whoever's asking has been looked at: so it's for InFlite's own screens, with someone signed in, and for no app or token whatever it may do. The front door has refused them already. */
export function byScreen(a: Actor): void { if (a.via !== 'session') throw new Refused('not_allowed', 'Only InFlite’s own screens can open this.'); }
export const system = (account: string): Actor => ({ account, name: 'InFlite', role: 'member', via: 'system', access: 'live', scopes: '*', fresh: false, zone: 'UTC' });
/** What broke, for the log: never what it said, which could be someone's. */
export const broke = (where: string, e: unknown, more: Record<string, string | number> = {}) => console.error(JSON.stringify({ service: 'live', where, ...faultOf(e), ...more }));
/** The older InFlite is only away or busy: that passes by itself, so nobody waits longer than this from one try to the next, in seconds, unless it asked for longer itself. */
export const AWAY = 600, isAway = (e: unknown) => e instanceof TryLater || e instanceof Refused && ['source_down', 'busy', 'slow_down', 'changed_elsewhere'].includes(e.code);
/** How long to wait after so many failures: doubling to a ceiling, and spread out so that everyone doesn't come back at once. */
export const backoff = (fails: number, random: number, first = 60, most = 6 * 3600) => Math.round(Math.min(most, first * 2 ** Math.max(0, Math.min(fails, 30) - 1)) * (0.5 + random / 2));
