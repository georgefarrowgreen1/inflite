// What the front door is given, and what one request carries through it.
import type { Actor, ParamsOf, QueryOf, BodyOf, RouteName, ServiceBinding } from '@inflite/contract';
import type { Gen1Env } from '@inflite/server';
import type { OAuth } from './apps.ts';
export interface Limiter { limit(o: { key: string }): Promise<{ success: boolean }> }
export interface Files { fetch(r: Request): Promise<Response> }
export interface Env extends Gen1Env {
  IDENTITY: ServiceBinding; CORE: ServiceBinding; MAIL: ServiceBinding; LIVE: ServiceBinding; ROUTES: ServiceBinding; CHAT: ServiceBinding;
  /** the status page's own Worker, by its `Inside`: only to be given the owner's public keys. None until it's been sent, which is by itself */
  STATUS?: ServiceBinding;
  /** and that page's own address, which the app may ask how things are when nothing here answers */
  STATUS_ORIGIN?: string;
  /** the built app, asked for only through here: `run_worker_first` */
  ASSETS: Files;
  /** outside apps' sign-ins (the OAuth library's own store) */
  OAUTH_KV?: KVNamespace;
  /** the address that's always this InFlite's, https://inflite.ai: what a request's Origin is held to */
  ORIGIN?: string;
  /** more addresses it answers at, comma separated. Each is held to itself: see ./old.ts */
  ALSO?: string;
  /** those that are one app by itself, as `https://weather.inflite.ai=weather`, comma separated. Each is in `ALSO` too */
  ALONE?: string;
  /** the address people type, https://inflite.ai, which was the first generation's and may be again. It's in `ALSO` too. What's sent to people leads there for as long as it's this InFlite's: ./old.ts, homeNow */
  HOME?: string;
  /** for how many days `HOME` has been this InFlite's before `ORIGIN` only sends people on to it. Empty: it never does. ./old.ts, movedTo */
  SEND_ON?: string;
  /** until when the owner has let by the quiet month before the first generation can be stopped, as a date. Empty: it's waited for. ./older.ts */
  NO_MONTH?: string;
  /** every request, by address: at least 600 a minute */
  RATE?: Limiter;
  /** a route's own limit, across isolates: the number is the most in a minute each allows */
  RATE_5?: Limiter; RATE_10?: Limiter; RATE_30?: Limiter; RATE_120?: Limiter;
  /** lets Gen 1's apps believe what this says of where someone is */
  HUB_KEY?: string;
  /** '1' in tests and staging: an answer the contract doesn't describe is refused, not just logged */
  STRICT?: string;
  /** the iPhone app, TEAMID.bundle.id, for links that open it and the passkeys it may use. Empty until there is one */
  APPLE_APP?: string;
}
export interface Input { params: unknown; query: unknown; body: unknown }
/** A route the front door does some or all of itself: the services' part is asked for with `send`. */
export type Special = Partial<{ [N in RouteName]: (w: World, actor: Actor, input: { params: ParamsOf<N>; query: QueryOf<N>; body: BodyOf<N> }) => Promise<unknown> }>;
/** The same for a route that's answered in bytes. `go` asks its own service, as whoever it's given, with what the browser said of the copy it has. */
export type SpecialBytes = Partial<{ [N in RouteName]: (w: World, actor: Actor, input: { params: ParamsOf<N>; query: QueryOf<N> }, go: (as: Actor) => Promise<Response>) => Promise<Response> }>;
/** One request: who sent it from where, and what to put on its answer. */
export interface World {
  env: Env; own: string; request: string; ip: string; agent: string; place?: string; key?: string;
  oauth: OAuth | null; special: Special;
  cookies: string[]; status: number;
  /** finish this after answering */
  wait(p: Promise<unknown>): void;
}
