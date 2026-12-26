// What the tests of files share: a bucket that holds bytes, a household, and a way to put a file up as a person's device does.
import type { Actor, AnswerOf } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { tidy } from '../src/leave.ts';
import { ada, envWith, maya, shared, tom } from './scene.ts';

(globalThis as { FixedLengthStream?: unknown }).FixedLengthStream ??= class extends TransformStream<Uint8Array, Uint8Array> { constructor(n: number) { let had = 0; super({ transform(b, c) { had += b.length; if (had > n) throw new Error('FixedLengthStream: too long'); c.enqueue(b); }, flush() { if (had < n) throw new Error('FixedLengthStream: too short'); } }); } };
const DAY = 864e5, T = Date.now(), bytesOf = (v: string | Uint8Array) => typeof v === 'string' ? new TextEncoder().encode(v) : v;
/** R2, as far as core uses it. `down`: it's away, for reading or for deleting. `begun`: uploads nobody has finished or stopped. */
export function bucket() {
  const kept = new Map<string, Uint8Array>(), begun = new Map<string, Map<number, Uint8Array>>(); let n = 0;
  const b = { kept, begun, down: false as boolean, put: async (k: string, v: string | Uint8Array) => { kept.set(k, bytesOf(v)); }, head: async (k: string) => { const v = kept.get(k); return v ? { size: v.length, etag: k, httpEtag: `"${k}"` } : null; }, list: async () => ({ objects: [...kept.keys()].sort().map((key) => ({ key })) }),
    get: async (k: string, o: { range?: { offset: number; length: number } } = {}) => { if (b.down) throw new Error('R2 is away'); const v = kept.get(k), some = v && o.range ? v.slice(o.range.offset, o.range.offset + o.range.length) : v; return some ? { size: v!.length, body: new Response(some as Uint8Array<ArrayBuffer>).body! } : null; },
    delete: async (k: string | string[]) => { if (b.down) throw new Error('R2 is away'); for (const x of [k].flat()) kept.delete(x); },
    createMultipartUpload: async (key: string): Promise<{ uploadId: string }> => { const uploadId = `u${++n} ${key}`; begun.set(uploadId, new Map()); return { ...b.resumeMultipartUpload(key, uploadId), uploadId }; },
    resumeMultipartUpload: (key: string, id: string) => { const parts = () => { const p = begun.get(id); if (!p) throw new Error('no such upload'); return p; }; return {
      uploadPart: async (at: number, s: ReadableStream<Uint8Array>) => { parts().set(at, new Uint8Array(await new Response(s as ReadableStream<Uint8Array<ArrayBuffer>>).arrayBuffer())); return { etag: `p${at}` }; }, abort: async () => { parts(); begun.delete(id); },
      complete: async (): Promise<void> => { kept.set(key, new Uint8Array(await new Blob([...parts()].sort(([x], [y]) => x - y).map(([, v]) => v as Uint8Array<ArrayBuffer>)).arrayBuffer())); begun.delete(id); } }; } };
  return b;
}
export type To = { space?: string; folder?: string; replaces?: string; mime?: string };
/** Home is Ada's to run; Maya may change it and Tom only look. */
export async function shelf(o: Partial<Env> = {}) {
  const b = bucket(), env = envWith({ FILES: b as unknown as R2Bucket, ...o }), db = env.DB, core = tester('core', handlers, env); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit'], [tom, 'view']]);
  const all = async <R = Record<string, unknown>>(sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<R>()).results, text = async (r: Response) => { if (r.status !== 200) throw new Error(`${r.status} ${await r.text()}`); return r.text(); };
  const s = {
    b, env, db, core, all, T,
    start: (who: Actor, name: string, size: number, { mime = 'text/plain', ...to }: To = {}) => core.ok(who, 'file.start', { body: { name, size, mime, ...to } }),
    part: (who: Actor, id: string, v: string) => core.raw(who, 'file.part', { params: { id, n: 1 }, raw: v }),
    finish: (who: Actor, id: string) => core.ok(who, 'file.finish', { params: { id }, body: { etags: ['p1'] } }),
    /** all of it: begun, sent and finished */
    up: async (who: Actor, name: string, v: string | Uint8Array, to: To = {}) => { const size = bytesOf(v).length, { upload } = await s.start(who, name, size, to); if (size) { const r = await core.raw(who, 'file.part', { params: { id: upload, n: 1 }, raw: v as BodyInit }); if (!r.ok) throw new Error(await r.text()); } const done = await s.finish(who, upload); await s.settled(); return { ...done, id: done.item.id }; },
    /** everything that was to be done after answering, and what that began */
    settled: async () => { for (let i = 0; i < 3; i++) await core.settled(); },
    open: async (who: Actor, id: string) => text(await core.raw(who, 'file.get', { params: { id } })), opens: async (who: Actor, id: string, version: string) => text(await core.raw(who, 'file.version', { params: { id, version } })),
    earlier: async (who: Actor, id: string): Promise<AnswerOf<'file.versions'>> => core.ok(who, 'file.versions', { params: { id } }), back: (who: Actor, id: string, version: string) => core.ok(who, 'file.back', { params: { id, version } }), copy: (who: Actor, id: string, body: object = {}) => core.ok(who, 'file.copy', { params: { id }, body }),
    item: async (who: Actor, id: string) => (await core.ok(who, 'items.get', { params: { id } })).item, make: async (who: Actor, body: object) => (await core.ok(who, 'items.make', { body } as never)).item, folder: async (who: Actor, title: string, o: { space?: string; folder?: string } = {}) => (await s.make(who, { type: 'document', title, ...(o.space ? { space: o.space } : {}), data: { kind: 'folder', ...(o.folder ? { folder: o.folder } : {}) } })).id,
    alter: async (who: Actor, id: string, patch: object) => core.ok(who, 'items.change', { params: { id }, body: { version: (await s.item(who, id)).version, ...patch } } as never), remove: async (who: Actor, id: string) => core.ok(who, 'items.remove', { params: { id }, query: { version: (await s.item(who, id)).version } }),
    inside: async (who: Actor, folder: string) => (await all<{ id: string; title: string }>("SELECT id, title FROM items WHERE type = 'document' AND deleted IS NULL AND json_extract(data, '$.folder') = ?1 ORDER BY title", folder)).map((r) => (void who, r.title)),
    found: async (who: Actor, q: string) => (await core.ok(who, 'search', { query: { q } })).results.map((r) => r.title), room: (who: Actor) => core.ok(who, 'files.room'), undo: (who: Actor, id: string) => core.ok(who, 'journal.undo', { params: { id } }),
    tidy: (days: number, who: Actor = ada) => tidy(env, who.account, T + days * DAY), gone: (who: Actor) => core.ok(background(who, 'system'), 'core.remove'), kept: () => [...b.kept.keys()].length,
  }; return s;
}
