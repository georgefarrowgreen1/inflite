// What the tests of the Bin and of folders share: a household, a bucket, and removing things at a time that's chosen.
import type { Actor, AnswerOf, NewItem } from '@inflite/contract'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { find, type Extra } from '../src/store.ts';
import { ada, add, envWith, maya, shared, tom } from './scene.ts';
export const DAY = 864e5, code = async (p: Promise<unknown>) => { try { await p; return 'ok'; } catch (e) { return /^[\w.]+: (\w+):/.exec((e as Error).message)?.[1] ?? (e as Error).message; } };
export type Binned = AnswerOf<'bin.list'>['items'][number];
export function bucket() { const kept = new Map<string, string>(); return { kept, put: async (k: string, v: string) => { kept.set(k, v); }, get: async (k: string) => kept.has(k) ? { text: async () => kept.get(k)! } : null, head: async (k: string) => kept.has(k) ? {} : null, delete: async (k: string | string[]) => { for (const x of [k].flat()) kept.delete(x); } }; }
/** Home is run by Ada; Maya can change it, and Tom can look. */
export async function stage(given?: Env) {
  const env = given ?? envWith({ FILES: bucket() as unknown as R2Bucket }), db = env.DB, core = tester('core', handlers, env); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit'], [tom, 'view']]);
  const all = async <R>(sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<R>()).results;
  const s = {
    env, db, core, all, item: (id: string) => find(db, ada, id, { gone: true }), has: async (key: string) => !!await env.FILES.head(key),
    put: async (item: NewItem, who: Actor = ada, x: Extra = {}) => (await add(env, who, item, x, Date.now() - 40 * DAY)).id,
    note: (title: string, o: { folder?: string; space?: string; who?: Actor; body?: string } = {}) => s.put({ type: 'document', title, space: o.space, data: { kind: 'note', body: `<p>${o.body ?? title}</p>`, ...(o.folder ? { folder: o.folder } : {}) } } as NewItem, o.who),
    folder: (title: string, o: { folder?: string; space?: string; who?: Actor } = {}) => s.put({ type: 'document', title, space: o.space, data: { kind: 'folder', ...(o.folder ? { folder: o.folder } : {}) } } as NewItem, o.who),
    file: async (title: string, key: string, o: { folder?: string; space?: string; who?: Actor } = {}) => { await env.FILES.put(key, `${title}, inside`); return s.put({ type: 'document', title, space: o.space, data: { kind: 'file', file: key, mime: 'text/plain', size: 7, ...(o.folder ? { folder: o.folder } : {}) } } as NewItem, o.who, { file: true }); },
    /** removes it, as if that had been some days ago. (Each time is its own, however quick the machine is) */
    remove: async (id: string, ago = 0, who: Actor = ada) => {
      const { version } = await find(db, who, id), r = await core.ok(who, 'items.remove', { params: { id }, query: { version, all: '1' } }), at = (await s.item(id)).deleted!, then = Math.round(at - ago * DAY) - (ago ? 0 : ++s.ticks);
      await db.batch([db.prepare('UPDATE items SET deleted = ?2 WHERE deleted = ?1 AND updated = ?1').bind(at, then), db.prepare("UPDATE journal SET at = ?2 WHERE id = ?1").bind(r.journal, then)]); return { ...r, at: then };
    }, ticks: 0,
    list: async (query: Record<string, unknown> = {}, who: Actor = ada) => core.ok(who, 'bin.list', { query }), names: async (query: Record<string, unknown> = {}, who: Actor = ada) => (await s.list(query, who)).items.map((i) => i.title),
    back: (id: string, who: Actor = ada) => core.ok(who, 'bin.restore', { params: { id } }), good: (id: string, who: Actor = ada) => core.ok(who, 'bin.remove', { params: { id } }), empty: (before: number | string = Date.now(), who: Actor = ada) => core.ok(who, 'bin.empty', { body: { before: typeof before === 'string' ? before : new Date(before).toISOString() } }),
    shelf: async (query: Record<string, unknown> = {}, who: Actor = ada) => (await core.ok(who, 'library.get', { query })).items.map((i) => i.title).sort(),
  }; return s;
}
export type Stage = Awaited<ReturnType<typeof stage>>;
