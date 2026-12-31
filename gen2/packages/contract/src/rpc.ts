import type { z } from 'zod';
import type { Actor } from './actor.ts';
import type { ErrorCode } from './errors.ts';
import type { NoticeKind, RouteName, Routes } from './routes.ts';
import type { Found } from './connector.ts';
/** What the front door hands a service. Everything in it has been checked against the contract. */
export interface Call<N extends RouteName = RouteName> { route: N; actor: Actor | null; params: ParamsOf<N>; query: QueryOf<N>; body: BodyOf<N>; request: string; key?: string; origin: string; agent?: string; place?: string; raw?: ReadableStream<Uint8Array> | null; /** raw routes: the few of the request's that matter. signin.gen1: `gen1`, the first generation's own sign-in cookie */ headers?: Record<string, string> }
/** Which spaces changed, so that the front door can tell the live stream. 'me' is spelt acc_…: an account's private space. `gone`: something there isn't theirs to see any more that no sync would find, like somebody who's left, or readings that have been deleted, so what a device has copied elsewhere is taken back; it goes with a note of the kind that changed. `soon`: someone's typing in one of theirs, which is told to whoever's looking and written nowhere. */
export interface Touched { space: string; seq?: number; kind?: 'items' | 'mail' | 'connections' | 'account' | 'chat' | 'photos' | 'fitness' | 'astra' | 'gone'; soon?: { chat: string; who: string; typing: boolean } }
/** Something to say to someone's devices. `kind` is what it is; when it may come is live's to say (services/live/src/notices.ts), never its sender's. `urgent`: at any hour. `until`: not worth saying after this. `ttl`: seconds a device that can’t be reached is waited for. `chat`: which one it's from, so that a device that can open it may say the words itself. `place`: where to, when it's time to set off, for a device that can show the way. */
export interface Telling { account: string; title: string; body?: string; url: string; tag?: string; kind: NoticeKind; urgent?: true; until?: string; ttl?: number; chat?: string; place?: string }
export type Reply<T = unknown> = { ok: true; body: T; status?: number; touched?: Touched[]; cookie?: string[]; tell?: Telling[] } | { ok: false; error: { code: ErrorCode; message: string; current?: number; field?: string; retry?: number }; cookie?: string[] };
export interface ServiceBinding { call(c: Call): Promise<Reply>; /** answers that are bytes, and the live stream */ fetch(r: Request): Promise<Response> }
type Spec<N extends RouteName> = Routes[N];
export type ParamsOf<N extends RouteName> = Spec<N> extends { params: infer P extends z.ZodType } ? z.output<P> : Record<string, never>;
export type QueryOf<N extends RouteName> = Spec<N> extends { query: infer P extends z.ZodType } ? z.output<P> : Record<string, never>;
export type BodyOf<N extends RouteName> = Spec<N> extends { body: infer P extends z.ZodType } ? z.output<P> : undefined;
export type OutputOf<N extends RouteName> = Spec<N> extends { output: infer P extends z.ZodType } ? z.input<P> : never;
export type AnswerOf<N extends RouteName> = Spec<N> extends { output: infer P extends z.ZodType } ? z.output<P> : never;
export type SendParams<N extends RouteName> = Spec<N> extends { params: infer P extends z.ZodType } ? z.input<P> : undefined;
export type SendQuery<N extends RouteName> = Spec<N> extends { query: infer P extends z.ZodType } ? z.input<P> : undefined;
export type SendBody<N extends RouteName> = Spec<N> extends { body: infer P extends z.ZodType } ? z.input<P> : undefined;
/** What mail puts on live's queue (its FOUND binding): items it made from a message, for core to keep; threads that just arrived, for webhooks; and what to tell the person's devices. */
export interface FoundJob { do: 'found'; account: string; items: Found[]; gone?: string[]; received?: string[]; touched?: Touched[]; tell?: Telling[] }
/** A message to send through a connected mailbox, on the same queue once it can no longer be taken back: live asks for it with mail.out and answers with mail.sent. */
export interface SendJob { do: 'send'; account: string; mailbox: string; id: string }
/** The rest of what mail asks of live, on the same queue. A connected mailbox has things to be told (mail.marks). */
export interface MarkJob { do: 'mark'; account: string; mailbox: string }
/** A sender's site is to be asked to stop. Its address is never put on the queue: live asks for it (mail.stopping). */
export interface StopJob { do: 'stop'; account: string; id: string }
/** Someone's mailbox has moved here, or gone back, and their Day has to follow. `at` is when, so that every try agrees on what's past. */
export interface CrossJob { do: 'cross'; account: string; way: 'on' | 'back'; at: string }
/** Something people were asked to by email may have changed in somebody's day: live asks core (asked.due) and tells mail (mail.moved). Nobody's in particular. */
export interface AskedJob { do: 'asked' }
/** The kinds that are counted. Items are found by the one sync, and a note about them moves `core` only when it has no `seq`; chats have a sync of their own. */
export type Marked = 'core' | Exclude<NonNullable<Touched['kind']>, 'items' | 'chat'>;
/** How many times each kind has changed for somebody. The numbers only go up, for as long as `born` is the same: with another, they've been counted from the beginning again. */
export type Marks = { born: string } & Record<Marked, number>;
/** What the live stream says. It never carries content, only that something changed and where to look. `marks` and `mark` aren't always there: without them a device asks, as it can't tell what has moved.
 *  `mark` is the new number of the kind the note is about (`core`'s, for a note about items), and isn't on one that counts nothing. */
export type LiveNote = { t: 'hello'; at: string; marks?: Marks } | { t: 'changed'; kind: NonNullable<Touched['kind']>; space?: string; seq?: number; mark?: number } | { t: 'typing'; chat: string; who: string; on: boolean } | { t: 'signed-out' };
