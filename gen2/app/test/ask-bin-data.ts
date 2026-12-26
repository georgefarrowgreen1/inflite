// Stands in for data.ts while Ask's reading and putting back are tried against the real core and mail: the device's own store as it is,
// for whoever is signed in, and a way to each service that can be cut.
import { CallFailed, type RouteOptions, type Store } from '@inflite/client'; import type { RouteName } from '@inflite/contract'; import { factOf } from '@inflite/client/call.ts';
type Answered = Promise<{ ok: true; body: unknown } | { ok: false; error: { code: string; message: string } }>;
export const at = { role: 'member', down: new Set<string>(), asked: [] as string[], refreshed: [] as string[], shop: null as unknown as Store, send: (_service: string, _name: RouteName, _ask: object): Answered => Promise.reject(new Error('nobody’s there')) };
export async function call(name: RouteName, ask: object = {}): Promise<unknown> { const { service } = factOf(name); at.asked.push(name); if (at.down.has(service)) throw new CallFailed('offline'); const r = await at.send(service, name, ask); if (!r.ok) throw new CallFailed(r.error.code as 'busy', r.error.message); return JSON.parse(JSON.stringify(r.body)); }
export { CallFailed, failed } from '@inflite/client/call.ts';
export const items = { fetch: async () => { at.refreshed.push('items'); await at.shop.pull(); }, remove: ((...a) => at.shop.items.remove(...a)) as Store['items']['remove'], unremove: (id: string) => at.shop.items.unremove(id), all: ((want) => at.shop.items.all(want)) as Store['items']['all'], now: (id: string) => at.shop.item(id).item.peek() };
/** (only a page reads as it changes, and there's none here) */
export const useRoute = () => { throw new Error('there’s no page'); };
export const me = { peek: () => ({ role: at.role }) }, online = { peek: () => !at.down.size }, changes = { peek: () => at.shop.changes.peek() };
export async function answer(name: RouteName, ask: object, o: RouteOptions = {}) { const x = at.shop.route(name, ask as never, o); await x.refresh(); const data = x.data.peek(); if (data === undefined) throw x.error.peek() ?? new CallFailed('broken'); return { data, old: x.stale.peek() }; }
export const refresh = async (which: (name: string, service: string) => boolean) => { for (const s of ['core', 'mail']) if (which('', s)) at.refreshed.push(s); await at.shop.refresh(which); };
