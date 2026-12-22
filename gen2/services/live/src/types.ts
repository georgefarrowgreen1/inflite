import type { Actor, Api, Connector, FoundJob, RouteName, SendJob, ServiceBinding, Telling, Touched } from '@inflite/contract';
import { Refused, type AnswerOf, type BodyOf, type ParamsOf, type QueryOf } from '@inflite/contract';
import { faultOf, newId, type Gen1Env } from '@inflite/server';
import type { Account } from './account.ts';

export type Tell = Telling;
export type Note = Omit<Tell, 'account'>;
export type Job = FoundJob | SendJob
  /** something of this account's changed: work out what, and tell its webhooks */
  | { do: 'hooks'; account: string; received?: string[] }
  | { do: 'deliver'; hook: string; id: string; body: string; tries: number }
  | { do: 'push'; account: string; note: Note; at: number; tries?: number; /** one device, on a second try */ only?: string };
/** Objects of ours that are only ever asked by fetch: one for each name. */
export interface Rooms { idFromName(name: string): DurableObjectId; get(id: DurableObjectId): { fetch(r: Request): Promise<Response> } }
export interface Env extends Gen1Env {
  DB: D1Database; KEEP_KEY: string; /** where people reach InFlite: the address services send them back to */ ORIGIN?: string;
  /** the iPhone app, TEAMID.bundle.id; and the owner's Apple push key, its id and its .p8 text. Without all three the app isn't notified */ APPLE_APP?: string; APNS_KEY_ID?: string; APNS_KEY?: string;
  /** what may move here from the first generation, and for whom: see ./moving.ts */ MOVES?: string;
  CORE: ServiceBinding; IDENTITY: ServiceBinding; MAIL?: ServiceBinding;
  /** where people ride together, and where someone's phone meets their ride (./astra.ts). Not there until the release that makes them */
  WORLD?: Rooms; PAIR?: Rooms;
  ACCOUNT: { idFromName(name: string): DurableObjectId; get(id: DurableObjectId): AccountStub };
  JOBS: { send(job: Job, o?: { delaySeconds?: number }): Promise<unknown>; sendBatch(all: { body: Job; delaySeconds?: number }[]): Promise<unknown> };
}
/** What the outside world is to this service, so that tests can stand in for it. */
export interface Deps {
  connectors: Connector[];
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
export type Op = 'tell' | 'end' | 'look' | 'start' | 'back' | 'set' | 'stop' | 'receive' | 'devices' | 'mailOut' | 'nudge' | 'held' | 'move' | 'answer' | 'goBack' | 'remove';
export type Said = { ok: true; v: unknown } | { ok: false; code: Refused['code']; message: string; extra: Refused['extra'] };
export interface AccountStub { run(account: string, op: Op, args: unknown[]): Promise<Said>; fetch(r: Request): Promise<Response> }
/** Asks an account's object to do something. (A refusal crosses as plain data: an error's own fields may not.) */
export async function inside<K extends Op>(env: Env, account: string, op: K, ...args: Parameters<Account[K]>): Promise<Awaited<ReturnType<Account[K]>>> {
  const r = await env.ACCOUNT.get(env.ACCOUNT.idFromName(account)).run(account, op, args);
  if (!r.ok) throw new Refused(r.code, r.message, r.extra);
  return r.v as Awaited<ReturnType<Account[K]>>;
}
/** Asks another service, and keeps what it wants others told. */
export async function asking<N extends RouteName>(to: ServiceBinding, actor: Actor, name: N, a: { params?: ParamsOf<N>; query?: QueryOf<N>; body?: BodyOf<N> } = {}): Promise<{ body: AnswerOf<N>; touched: Touched[]; tell: Tell[] }> {
  const r = await to.call({ route: name, actor, params: a.params ?? {}, query: a.query ?? {}, body: a.body, request: newId('req'), origin: '' } as unknown as Parameters<ServiceBinding['call']>[0]);
  if (!r.ok) throw new Refused(r.error.code, r.error.message, r.error);
  return { body: r.body as AnswerOf<N>, touched: r.touched ?? [], tell: r.tell ?? [] };
}
/** The account behind a background job, or null once it has gone. */
export async function actorOf(env: Env, account: string, via: 'connector' | 'system'): Promise<Actor | null> {
  const { actor } = (await asking(env.IDENTITY, system(account), 'actor.of', { params: { account } })).body;
  return actor && { ...actor, via, fresh: false, scopes: '*' };
}
export const system = (account: string): Actor => ({ account, name: 'InFlite', role: 'member', via: 'system', access: 'live', scopes: '*', fresh: false, zone: 'UTC' });
/** What broke, for the log: never what it said, which could be someone's. */
export const broke = (where: string, e: unknown, more: Record<string, string | number> = {}) => console.error(JSON.stringify({ service: 'live', where, ...faultOf(e), ...more }));
/** How long to wait after so many failures: doubling to a ceiling, and spread out so that everyone doesn't come back at once. */
export const backoff = (fails: number, random: number, first = 60, most = 6 * 3600) => Math.round(Math.min(most, first * 2 ** Math.max(0, Math.min(fails, 30) - 1)) * (0.5 + random / 2));
