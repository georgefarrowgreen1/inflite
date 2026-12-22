// A file on its way up, when where it was going isn't theirs to add to any more: nothing of it stays stored.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { ada, envWith, maya, shared } from './scene.ts';

async function stage() {
  const kept = new Map<string, number>(), up = new Set<string>(); let n = 0; const one = (k: string, u: string) => ({ complete: async () => { if (!up.delete(u)) throw new Error('no such upload'); kept.set(k, 5); }, abort: async () => { if (!up.delete(u)) throw new Error('no such upload'); } });
  const FILES = { createMultipartUpload: async () => { up.add(`u${++n}`); return { uploadId: `u${n}` }; }, resumeMultipartUpload: one, head: async (k: string) => kept.has(k) ? { size: kept.get(k) } : null, delete: async (k: string | string[]) => { for (const x of [k].flat()) kept.delete(x); }, put: async (k: string, v: Uint8Array) => { kept.set(k, v.length); } };
  const env = envWith({ FILES: FILES as never }), core = tester('core', handlers, env); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]);
  const start = async (size = 5) => (await core.ok(maya, 'file.start', { body: { name: 'Passport.pdf', size, mime: 'application/pdf', space: 'spc_home' } })).upload, finish = (id: string) => core.call(maya, 'file.finish', { params: { id }, body: { etags: ['e'] } }), left = async () => [kept.size, up.size, await env.DB.prepare('SELECT count(*) AS n FROM uploads').first<number>('n')];
  return { env, core, start, finish, left, kept, lose: () => env.DB.prepare("DELETE FROM members WHERE account = 'acc_maya'").run(), older: () => env.DB.prepare('UPDATE uploads SET at = at - ?1').bind(8 * 864e5).run(), key: (id: string) => env.DB.prepare('SELECT key FROM uploads WHERE id = ?1').bind(id).first<string>('key') };
}
test('a file for a space they can’t add to any more isn’t kept', async () => { for (const size of [5, 0]) { const s = await stage(), id = await s.start(size); await s.lose(); const r = await s.finish(id); assert.ok(!r.ok); assert.match(r.error.message, /can’t add to that space any more/); assert.deepEqual(await s.left(), [0, 0, 0]); } });
test('one that was joined and never became a file goes with the rest, a week on or when they leave; one that did stays', async () => {
  for (const by of ['week', 'leaving'] as const) {
    const s = await stage(), id = await s.start(), done = await s.start(); s.kept.set((await s.key(id))!, 5); const key = (await s.key(done))!, row = (await s.env.DB.prepare('SELECT * FROM uploads WHERE id = ?1').bind(done).first())!; assert.ok((await s.finish(done)).ok);
    // (its last step was never written down)
    await s.env.DB.prepare(`INSERT INTO uploads (${Object.keys(row).join()}) VALUES (${Object.keys(row).map((_, i) => `?${i + 1}`).join()})`).bind(...Object.values(row)).run(); await s.older();
    if (by === 'week') { await s.start(0); for (let i = 0; i < 50 && (await s.left())[2] !== 1; i++) await new Promise((r) => setTimeout(r, 5)); } else await s.core.ok({ ...maya, via: 'system' } as never, 'core.remove', {}); assert.deepEqual([...s.kept.keys()], [key], by); assert.deepEqual(await s.left(), [1, 0, by === 'week' ? 1 : 0]);
  }
});
