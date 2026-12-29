// Which trainer and strap are joined by the iPhone app for someone on this device, and Astra's own list of what it joins by itself, held together.
import type { Host } from '@inflite/astra';
import type { Joined, Role } from '../../parts/ride/trainer.ts';
import type { Mine } from './db.ts';

export type Theirs = Partial<Record<Role, Joined>>;
/** `SENSORS` is the engine's own: what it joins by itself, or null once they've said not to. */
const APP = ['app-sensors'], SENSORS = ['sensors'];
export const joinedOf = async (mine: Mine): Promise<Theirs> => await mine.get<Theirs>(APP) ?? {};
/** Undefined: it's not theirs any more. One that's chosen is one to join by itself, whatever was said before. */
export const joins = (mine: Mine, role: Role, one: Joined | undefined): Promise<void> => mine.change([APP, SENSORS], ([had, was]: [Theirs | undefined, unknown]) => { const { [role]: _, ...rest } = had ?? {}; return [[APP, one ? { ...rest, [role]: one } : rest], ...(one && was === null ? [[SENSORS, undefined] as const] : [])]; });
/** The engine's store, where what it joins by itself is what the app knows. What's disconnected or forgotten there is forgotten in the app too. */
export function storeWith(real: Host['store'], mine: Mine, /** the app forgets it too */ drop: (role: Role, id: string) => Promise<void>): Host['store'] {
  const is = (key: readonly string[]) => key[0] === SENSORS[0]; let last: Partial<Record<Role, string>> = {};
  return {
    get: async (key) => { if (!is(key)) return real.get(key); const was = await real.get(key) as object | null | undefined; if (was === null) return null; const { trainer, heart } = await joinedOf(mine); return last = { ...(trainer && { trainer: trainer.id }), ...(heart && { heart: heart.id }) }; },
    put: async (key, v, how) => { if (is(key)) { const now = v as typeof last; for (const role of ['trainer', 'heart'] as const) if (last[role] && !now[role]) await drop(role, last[role]).catch(() => {}); last = { ...now }; } await real.put(key, v, how); },
    del: (key) => is(key) ? real.put(key, null) : real.del(key),
  };
}
