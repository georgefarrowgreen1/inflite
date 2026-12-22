// An account key somebody started again without. It's moved aside and never thrown away, for thirty days: what opened it still
// does, so it can be brought back beside the new one, or in its place.
import { iso, notYet, reveal, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const earlier: Pick<Handlers<'identity', Env>, 'keys.earlier' | 'keys.join'> = { 'keys.earlier': notYet, 'keys.join': notYet };

/** (without a recovery key's `proof`, which is how one gets somebody in: it isn't given with the present keys either) */
const read = (s: string): unknown => { try { return JSON.parse(s, (k, v: unknown) => k === 'proof' ? undefined : v); } catch { return null; } };
/** What's kept to one side for someone, for their copy of everything: the locked keys as they are, what apps used, and when a way back was made. Never its code. */
export async function asideOf(env: Env, id: string) {
  const all = async <T>(sql: string) => (await env.DB.prepare(sql).bind(id).all<T>()).results, [olds, uses, backs, was] = await Promise.all([
    all<{ epoch: number; body: string; until: number }>('SELECT epoch, body, until FROM old_keys WHERE account = ? ORDER BY epoch'), all('SELECT day, access, route, n FROM uses WHERE account = ? ORDER BY day, access, route'),
    all<{ by: string; created: number; used: number | null; stopped: number | null }>('SELECT by, created, used, stopped FROM backs WHERE account = ? ORDER BY created'), env.DB.prepare('SELECT handle, pub, kept, at FROM older WHERE account = ?').bind(id).first<{ handle: string | null; pub: string | null; kept: string; at: number }>()]);
  return {
    earlierKeys: olds.map((o) => ({ epoch: o.epoch, until: iso(o.until), ...(read(o.body) as object | null) })), uses,
    waysBack: backs.map((b) => ({ by: b.by, made: iso(b.created), ...(b.used ? { used: iso(b.used) } : {}), ...(b.stopped ? { stopped: iso(b.stopped) } : {}) })),
    older: was ? { name: was.handle, publicKey: was.pub, brought: iso(was.at), locked: read(await reveal(env.KEEP_KEY, 'older', id, was.kept).catch(() => 'null')) } : null,
  };
}
