import type { z } from 'zod';
import type { Scope } from './actor.ts';
/** `web` is the front door itself: the routes it answers alone. `status` has an address of its own, and a table of its own for it (./status.ts). */
export type Service = 'identity' | 'core' | 'mail' | 'live' | 'routes' | 'web' | 'chat' | 'status';
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
/** public: anyone. member: signed in (a guest too unless `guests` is false). fresh: confirmed in the last ten minutes. owner: InFlite's owner. internal: another service; the front door never serves it. */
export type Gate = 'public' | 'member' | 'fresh' | 'owner' | 'internal';
export interface RouteSpec<P extends z.ZodType = z.ZodType, Q extends z.ZodType = z.ZodType, B extends z.ZodType = z.ZodType, O extends z.ZodType = z.ZodType> {
  method: Method; path: string; service: Service; access: Gate; summary: string;
  /** the permission a token or an outside app needs; without one, only a session may call it. A list: any one of them is enough, and the service gives only what those it has are for */
  scope?: Scope | readonly Scope[];
  params?: P; query?: Q; body?: B; output: O;
  /** a body or an answer that is bytes, not JSON */
  raw?: 'in' | 'out';
  /** offered to Ask and over MCP as a tool, under this name */
  tool?: string;
  /** what may be sent and isn't built yet: it's refused, and neither described nor offered to an assistant. Each goes from here in the change that builds it */
  soon?: readonly string[];
  /** false: a guest may not */
  guests?: false;
  /** most calls in a minute from one account (or one address, when signed out) */
  limit?: number;
}
/** Keeps exactly what was written, so that the types of a route's input, output, service and access come from the table. */
export const route = <const R extends RouteSpec>(r: R): R => r;
