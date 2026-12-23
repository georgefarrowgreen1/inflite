// What the browser needs of the contract, without the library it's written in. This module works it out from the
// contract; tools/build.mjs runs it once and ships only the answer, so the contract's checking code never reaches a phone.
import { CHAT_DAYS, errors, itemTypes, prefixOf, routes, scopes, type ErrorCode, type ItemType, type RouteName, type RouteSpec, type Scope, type Service } from '@inflite/contract';
export interface Fact { method: string; path: string; service: Service; open: boolean; raw?: 'in' | 'out' }
/** Every route a browser may call: "GET /v2/day core", then "open" when it needs no sign-in, and "in" or "out" for bytes. */
export const lines = Object.fromEntries((Object.entries(routes) as [RouteName, RouteSpec][]).filter(([, r]) => r.access !== 'internal' && r.path.startsWith('/v2/'))
  .map(([n, r]) => [n, [r.method, r.path, r.service, r.access === 'public' && 'open', r.raw].filter(Boolean).join(' ')])) as Partial<Record<RouteName, string>>;
/** What each error says when the answer has no words of its own. */
export const messages = Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, v[1]])) as Record<ErrorCode, string>;
/** How long what's said in a chat is kept, in days. */
export const chatDays: number = CHAT_DAYS;
export const scopeWords: Record<Scope, string> = scopes;
export const prefixes = Object.fromEntries(itemTypes.map((t) => [t, prefixOf(t)])) as Record<ItemType, string>;
