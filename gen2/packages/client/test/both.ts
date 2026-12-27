// The real store on the real core, over a network that can go, or lose an answer.
import { envWith } from '../../../services/core/test/scene.ts'; import { handlers } from '../../../services/core/src/handlers.ts';
import { tester } from '@inflite/server/testing.ts'; import type { Actor, Item, RouteName } from '@inflite/contract';
import { CallFailed, type Call } from '../src/call.ts'; import type { Db } from '../src/db.ts'; import type { StoreDeps } from '../src/store.ts'; import { browser, person } from './core.ts';
export { ada, maya, shared } from '../../../services/core/test/scene.ts';
export function world(env = envWith()) {
  const core = tester('core', handlers, env as never);
  /** One person's device. `lose`: how many answers don't come back, though what was asked was done. */
  async function device(who: Actor, db?: Db, more: Partial<StoreDeps> = {}) {
    const net = { up: true, lose: 0 }, call = (async (name: string, a: object = {}) => {
      if (name === 'me.get') return person(who.account, who.name); if (!net.up) throw new CallFailed('offline');
      const r = await core.call(who, name as never, a as never) as { ok: true; body: unknown } | { ok: false; error: { code: never; message: string } };
      if (net.lose && !/get|pull|list/.test(name)) { net.lose--; throw new CallFailed('offline'); }
      if (!r.ok) throw new CallFailed(r.error.code, r.error.message, r.error as never); return JSON.parse(JSON.stringify(r.body)) as unknown;
    }) as unknown as Call, b = browser({ call }, db), tab = () => b.tab({ reachable: () => net.up, ...more }), t = tab();
    await t.signedIn(person(who.account, who.name)); await t.pull(); return Object.assign(t, { net, /** another tab of the same browser */ tab });
  }
  const list = async (who: Actor, space: string) => (await core.ok(who, 'items.list' as RouteName as 'items.list', { query: { space } } as never)).items as Item[];
  return { env, device, list, get: async (who: Actor, id: string) => (await core.ok(who, 'items.get', { params: { id } })).item as Item & { data: Record<string, any> } };
}
/** A day on the calendar, `n` from today. */
export const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
