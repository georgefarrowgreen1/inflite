// What the tests of files and the photo coming across share: the stand-in for the first InFlite, a clock that can be moved,
// somebody who's in both, and a look at whether all that's there is here and nothing's kept that nothing names.
import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { Refused, routes, type Actor, type AnswerOf, type BodyOf, type ErrorCode } from '@inflite/contract'; import { background } from '@inflite/server';
import { older, type Older } from '../../../tools/older/index.mjs'; import * as files from '../../../tools/older/files.mjs';
import type { Ctx, Env } from '../src/env.ts'; import { carryViews } from '../src/carry/run.ts'; import { tidy } from '../src/leave.ts'; import { fileName } from '../src/views/files.ts'; import { ctx, ada, maya, tom } from './scene.ts'; import { shelf } from './shelf.ts';

/** workerd's own, which Node hasn't: hashes what's written to it. */
(crypto as { DigestStream?: unknown }).DigestStream ??= class extends WritableStream<Uint8Array> { digest: Promise<ArrayBuffer>; constructor() { let done = (_: ArrayBuffer) => {}, not = (_: unknown) => {}; const sum = createHash('sha256'), p = new Promise<ArrayBuffer>((y, n) => { done = y; not = n; }); super({ write: (b) => { sum.update(b); }, close: () => { done(new Uint8Array(sum.digest()).buffer); }, abort: (e) => { not(e); } }); this.digest = p; } };
export type Answer = AnswerOf<'carry.run'>; type Way = { as: string; after?: number; times?: number | null }; type Who = 'maya' | 'tom' | 'ada';
export const DAY = 864e5, MIN = 60e3, people = { maya, tom, ada };
/** `empty`: nobody has anything there yet. */
export async function crossing(who: Who = 'maya', { empty = false } = {}) {
  const s = await shelf(), clock = { now: s.T }, there: Older = older({ files }, { now: () => clock.now, key: 'k'.repeat(40) }), signed = { on: true, up: true }, asked: string[] = [], real = s.b.put;
  // (R2 takes a stream only if it's told how long it is, and keeps nothing of one that breaks off)
  s.b.put = (async (k: string, v: string | Uint8Array | ReadableStream<Uint8Array<ArrayBuffer>>) => real(k, v instanceof ReadableStream ? new Uint8Array(await new Response(v).arrayBuffer()) : v)) as never;
  // (and lists what begins so, a few at a time here, so that there's a second page)
  s.b.list = (async (o: { prefix?: string; cursor?: string } = {}) => { const all = [...s.b.kept].filter(([k]) => k.startsWith(o.prefix ?? '')).sort(([a], [b]) => a < b ? -1 : 1), from = Number(o.cursor ?? 0), some = all.slice(from, from + 5); return { objects: some.map(([key, v]) => ({ key, size: v.length })), ...from + 5 < all.length ? { truncated: true, cursor: String(from + 5) } : { truncated: false } }; }) as never;
  s.env.GEN1 = { fetch: async (r: Request | string, init?: RequestInit) => { const u = new URL(typeof r === 'string' ? r : r.url), q = u.searchParams; asked.push(`${init?.method ?? 'GET'} ${u.pathname.replace('/api/account/', '').replace('today/files/', '')}${q.get('id') ? ` ${q.get('id')}${q.get('versionId') ? ` ${q.get('versionId')}` : ''}` : ''}`); if (!signed.up) throw new Error('away'); if (!signed.on) return u.pathname.endsWith('/me') ? Response.json({ signedIn: false }) : Response.json({ error: 'Sign in' }, { status: 401 }); return there.fetch(r, init); } } as Env['GEN1'];
  if (!empty) await there.order({ area: 'files', do: 'fill' }); const p = await there.as(who), me: Actor = { ...people[who], gen1: { id: p.id, cookie: p.cookie } }, bare = people[who], state = there.state('files'), hands = files.hands(state, who), id = (word: string) => files.idOf(who, word), item = (word: string) => `itm_${id(word)}`, touched: string[] = [];
  const asks = (actor: Actor, route: 'carry.run', body: BodyOf<'carry.run'>) => { const jobs: Promise<unknown>[] = [], c = { ...ctx(s.env, actor, clock.now), touch: (x: string) => { touched.push(x); }, later: (j: Promise<unknown>) => { jobs.push(j); } } as Ctx; return carryViews[route]({ ...c, body } as never).then(async (a) => { await Promise.all(jobs); return routes['carry.run'].output.parse(a) as Answer; }); };
  const run = (area: 'files' | 'photo', to: 'copy' | 'here' | 'back', o: { without?: boolean; as?: Actor } = {}) => asks(o.as ?? background(me, 'connector'), 'carry.run', { area, to, without: o.without ?? false });
  const t = {
    ...s, sql: s.all, clock, older: there, signed, asked, me, bare, state, hands, id, item, touched, run,
    go: (to: 'copy' | 'here' | 'back' = 'here', o: { without?: boolean; as?: Actor } = {}) => run('files', to, o),
    /** as live does it: again as long as there's more to do at once */
    all: async (to: 'copy' | 'here' = 'here', o: { without?: boolean } = {}) => { for (let i = 0; i < 40; i++) { const a = await t.go(to, o); if (a.next !== 0) return a; } throw new Error('it never ends'); },
    refused: async (code: ErrorCode, area: 'files' | 'photo' = 'files'): Promise<Refused> => { let e: unknown = null; try { await run(area, 'here'); } catch (x) { e = x; } assert.ok(e instanceof Refused, `refused with ${code}, not ${e instanceof Error ? e.stack : 'answered'}`); assert.equal(e.code, code, e.message); return e; },
    wrong: (w: Way) => there.order({ area: 'files', do: 'stop', after: 0, ...w }), stop: () => there.order({ area: 'files', do: 'back' }), pass: (ms: number) => { clock.now += ms; },
    state0: async () => (await s.all<{ state: string }>('SELECT state FROM crossings WHERE account = ?1', me.account))[0]?.state, rows: () => s.all<{ ref: string; part: string; item: string; state: string; key: string | null; here: number | null; out: number | null; tries: number; error: string | null; more: string }>("SELECT * FROM carried WHERE account = ?1 AND area = 'files' ORDER BY ref, part", me.account),
    row: async (word: string) => (await s.all<{ id: string; title: string; version: number; deleted: number | null; data: string; created: number; updated: number; space: string }>('SELECT * FROM items WHERE id = ?1', item(word)))[0], live: () => s.all<{ id: string; title: string }>("SELECT id, title FROM items WHERE type = 'document' AND deleted IS NULL ORDER BY title, id"),
    all0: async (ref: string) => (await s.all<{ created: number; updated: number; space: string; owner: string; source: string; version: number }>('SELECT * FROM items WHERE id = ?1', `itm_${ref}`))[0]!,
    pins: async () => (await s.all<{ title: string }>('SELECT i.title FROM pins p JOIN items i ON i.id = p.item WHERE i.deleted IS NULL ORDER BY i.title')).map((r) => r.title),
    /** a month goes by: what's in the Bin is emptied, and the day after, what nothing names has gone */
    month: async () => { for (const d of [0, 2]) await tidy(s.env, me.account, clock.now + d * DAY); }, strays: () => tidy(s.env, me.account, clock.now + 2 * DAY),
    told: async () => (await s.all<{ say: string }>('SELECT say FROM journal WHERE account = ?1 ORDER BY at, rowid', me.account)).map((j) => j.say),
    /** Everything there is here, under the same ids, and opens as it does there. `but`: words of those that aren't to be. */
    same: async (but: string[] = []) => {
      for (const n of hands.all().filter((x) => !x.trashed && !x.pending && !but.some((w) => id(w) === x.id))) {
        const i = await s.item(bare, `itm_${n.id}`); assert.equal(i.title, fileName(n.name)); assert.ok(i.type === 'document'); assert.equal(i.data.kind, n.kind); assert.equal(i.data.folder, n.parentId ? `itm_${n.parentId}` : undefined, n.name); if (n.kind === 'folder') continue;
        const got = await s.core.raw(bare, 'file.get', { params: { id: i.id } }); assert.equal(got.status, 200, n.name); assert.ok(Buffer.from(await got.arrayBuffer()).equals(files.bytesOf(n.has!)), `${n.name} opens as it does there`); const { versions } = await s.earlier(bare, i.id); assert.equal(versions.length, n.history!.length, `${n.name}’s earlier versions`);
        for (const [k, v] of n.history!.entries()) assert.equal(await s.opens(bare, i.id, versions[k]!.id), new TextDecoder().decode(files.bytesOf(v.has)), `${n.name}, version ${v.version}`);
      }
    },
    /** Nothing's kept that nothing names, and nothing's named that isn't kept. */
    tidied: async () => {
      const named = new Set((await s.all<{ key: string }>("SELECT json_extract(data, '$.file') AS key FROM items WHERE json_extract(data, '$.file') IS NOT NULL UNION SELECT key FROM versions UNION SELECT key FROM carried WHERE key IS NOT NULL AND state = 'copied' AND out IS NULL UNION SELECT key FROM photos WHERE key IS NOT NULL")).map((r) => r.key)), kept = new Set((await s.all<{ key: string }>('SELECT key FROM stored WHERE gone IS NULL UNION SELECT key FROM photos WHERE key IS NOT NULL')).map((r) => r.key));
      assert.deepEqual([...s.b.kept.keys()].sort(), [...named].sort(), 'every byte kept is named, and the other way about'); assert.deepEqual([...kept].sort(), [...named].sort(), 'and known about');
    },
  }; return t;
}
export const part = (a: Answer, id: string) => { const p = a.parts.find((x) => x.id === id)!; return [p.there, p.here]; };
