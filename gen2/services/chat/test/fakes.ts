// What Chat's tests share: an empty Chat where chats live, and people in it. (Invented, all of them.)
import { join } from 'node:path'; import { testActor, testDb } from '@inflite/server/testing.ts';
import type { FoundJob } from '@inflite/contract'; import { newId } from '@inflite/server';
import type { Env } from '../src/env.ts'; import { goHome, put } from '../src/store.ts';

export const MAYA = 'acc_maya', TOM = 'acc_tom', ADA = 'acc_ada', NOW = Date.UTC(2026, 11, 22, 9);
/** An R2 as small as these tests need. */
export function files() {
  const all = new Map<string, Uint8Array>();
  const FILES = { put: async (k: string, v: ArrayBuffer | Uint8Array | ReadableStream | string) => { all.set(k, new Uint8Array(await new Response(v as BodyInit).arrayBuffer())); return { key: k }; }, get: async (k: string) => { const v = all.get(k); return v ? { key: k, size: v.length, body: new Response(v as BodyInit).body, arrayBuffer: async () => v.slice().buffer } : null; }, head: async (k: string) => all.has(k) ? { key: k, size: all.get(k)!.length } : null, delete: async (k: string | string[]) => { for (const x of [k].flat()) all.delete(x); }, list: async (o: { prefix?: string } = {}) => ({ objects: [...all.keys()].filter((k) => k.startsWith(o.prefix ?? '')).sort().map((key) => ({ key })), truncated: false }) } as unknown as R2Bucket;
  return { all, FILES };
}
/** Everything a handler needs. `home: 'gen1'` for before chats have moved. */
export async function world({ home = 'here' as 'here' | 'gen1', people = [MAYA, TOM, ADA], room = {} as Pick<Env, 'ROOM_WORDS' | 'ROOM_FILES'> } = {}) {
  const DB = testDb(join(import.meta.dirname, '../migrations')), jobs: FoundJob[] = [], { all, FILES } = files(), env = { DB, FILES, JOBS: { send: async (j: FoundJob) => { jobs.push(j); } }, ...room } as unknown as Env;
  if (home === 'here') await DB.batch(goHome(DB, 'here')); for (const a of people) await person(DB, a); return { env, DB, jobs, files: all };
}
export const person = (db: D1Database, account: string, o: { gen1?: string } = {}) => db.prepare('INSERT INTO people (account, name, handle, "key", gen1, made) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(account, account.slice(4).replace(/^./, (c) => c.toUpperCase()), account.slice(4), 'K'.repeat(87), o.gen1 ?? null, NOW).run();
export const as = (account: string) => testActor({ account, name: account.slice(4) });
/** Something said, by whoever, for these. */
export async function say(db: D1Database, chat: string, by: string, to: string[], now: number, id = newId('msg')) { await db.batch(put(db, { id, chat, by, now, key: 'E'.repeat(87), body: 'sealed', hash: 'h', wraps: Object.fromEntries([by, ...to].map((a) => [a, `for ${a}`])) })); return id; }
/** A group of these, the first running it. */
export async function group(db: D1Database, people: string[], now = NOW, id = newId('cht')) {
  await db.batch([db.prepare("INSERT INTO chats (id, kind, name, runs, list, made, last) VALUES (?1, 'group', 'Saturday walk', ?2, 1, ?3, ?3)").bind(id, people[0]!, now), ...people.map((a) => db.prepare('INSERT INTO members (chat, account, joined, "read") VALUES (?1, ?2, ?3, ?3)').bind(id, a, now))]); return id;
}
export const all = async <T = Record<string, unknown>>(db: D1Database, sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<T>()).results;
