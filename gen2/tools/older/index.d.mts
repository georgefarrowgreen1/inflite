// The stand-in, in types. An area that a test imports by name says so beside itself, in <area>.d.mts:
//   import type { Area } from './index.mjs'; export const answers: Area['answers'], seed: Area['seed'], later: Area['later'];
export interface Person { id: string; /** 'maya', 'tom', 'ada', or the id of someone with nothing there */ who: string; name: string; handle: string; email: string | null; made: boolean; pub: object | null; joined: boolean; authAt: number
  /** once accounts is filled (accounts-stand.mjs): whether they've a password there, whether their address is proved (unless it says no), what only they know of their old Chat key, and how it's locked */
  password?: boolean; proved?: boolean; deleting?: boolean; chat?: JsonWebKey; salt?: string; vault?: string; passkeys?: Passkey[] }
/** as `adopt` gives it, with `vault` the old Chat key locked by it */
export interface Passkey { id: string; publicKey: string; alg: number; count: number; rp: string; label: string; createdAt: number; vault: string | null }
export interface Store { get<T = unknown>(key: string): T | undefined; put(key: string, value: unknown): void; delete(key: string): void; list<T = unknown>(from: string): [string, T][] }
export interface State extends Omit<Store, 'list'> { list<T = unknown>(from?: string): [string, T][]; who(request: Request): Person | null; people(): Person[]; now(): number; wrong(way: string): boolean; note(text: string): void; /** signs a browser in as one of them: its cookie */ sign(who: string): string }
type Words = string | void | Promise<string | void>; export type Holds = Record<string, number | string>;
export interface Area { answers(request: Request, state: State): Response | null | Promise<Response | null>; seed(state: State): Words; later(state: State): Words; holds?(state: State): Holds | Promise<Holds>; ways?: Record<string, string> }
export interface Order { area: string; do: 'fill' | 'late' | 'stop' | 'back' | 'look'; /** one of WAYS, or of the area's own */ as?: string; /** how many it answers well first */ after?: number; /** and how many go wrong: null for all */ times?: number | null }
export interface Said { area: string; did: Order['do']; words: string | null; holds: Holds | null; first: Holds | null; people: Record<string, boolean>; noted: Record<string, number>; /** from 'look' alone: the ids of whoever could be brought */ ids?: string[] }
export interface Older {
  fetch(request: Request | string | URL, init?: RequestInit): Promise<Response>; order(order: Order): Promise<Said>; as(who: string): Promise<{ id: string; cookie: string; bearer: string }>;
  state(area: string): State; noted(): Record<string, number>;
}
export const WAYS: Record<string, string>; export const WITH: Record<string, string>; export const TABLE: string;
export function json(body: unknown, status?: number): Response; export function signedOut(): Response; export function memory(): Store;
export function older(areas: Record<string, Area>, options?: { store?: Store; now?: () => number; key?: string }): Older;
