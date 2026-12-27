// What the browser needs of the contract, without the library it's written in. This module works it out from the
// contract; tools/build.mjs runs it once and ships only the answer, so the contract's checking code never reaches a phone.
import { CHAT_DAYS, errors, itemTypes, prefixOf, routes, type ErrorCode, type ItemType, type RouteName, type RouteSpec } from '@inflite/contract';
import { packed } from './table.ts';
/** Every route a browser may call, as table.ts writes them. */
export const table = packed((Object.entries(routes) as [RouteName, RouteSpec][]).filter(([, r]) => r.access !== 'internal' && r.path.startsWith('/v2/'))
  .map(([n, r]) => [n, { method: r.method, path: r.path, service: r.service, open: r.access === 'public', raw: r.raw }]));
/** What each error says when the answer has no words of its own. */
export const messages = Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, v[1]])) as Record<ErrorCode, string>;
/** How long what's said in a chat is kept, in days. */
export const chatDays: number = CHAT_DAYS;
export const prefixes = Object.fromEntries(itemTypes.map((t) => [t, prefixOf(t)])) as Record<ItemType, string>;
