// A stage for the tests of parts that move: one person who has the first generation too, and what they, their phone and its connectors do.
import assert from 'node:assert/strict'; import type { Actor, Found, Item, NewItem } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import type { Row } from '../src/store.ts'; import { ada as someone, envWith } from './scene.ts';

export const ada: Actor = { ...someone, gen1: { id: 'g1', cookie: 'c' } }, live = background(ada, 'connector'), N = 'gen1-notes', C = 'gen1-calendar';
export type Ref = [string, string | null];
/** `DB`: another database than the one in memory. */
export const stage = (DB?: D1Database) => {
  const env = envWith(DB ? { DB } : {}), core = tester('core', handlers, env), db = env.DB;
  const apply = (connector: string, items: unknown[], o: Record<string, unknown> = {}) => core.ok(live, 'item.apply', { body: { connector, items, ...o } }), move = (connector: string, refs: Ref[], o: Record<string, unknown> = {}) => core.ok(live, 'source.move', { body: { connector, refs, ...o } });
  const back = async (connector: string, limit = 200) => { let sent = 0, kept = 0, turns = 0; for (;;) { const r = await core.ok(live, 'source.back', { body: { connector, limit } }); sent += r.sent; kept += r.kept; turns++; if (!r.left) return { sent, kept, turns }; assert.ok(turns < 50, 'it ends'); } };
  const list = async (type?: string) => (await core.ok(ada, 'items.list', { query: { limit: 100, ...(type ? { type } : {}) } })).items, named = async (title: string) => { const all = (await list()).filter((i) => i.title === title); assert.equal(all.length, 1, `one “${title}”`); return all[0]!; };
  const make = async (item: NewItem) => (await core.ok(ada, 'items.make', { body: item })).item, edit = async (i: Item, body: Record<string, unknown>) => (await core.ok(ada, 'items.change', { params: { id: i.id }, body: { version: i.version, ...body } })).item, drop = (i: Item) => core.ok(ada, 'items.remove', { params: { id: i.id }, query: { version: i.version } });
  const take = async (connector: string) => (await core.ok(live, 'outbox.take', { body: { connector, limit: 50 } })).changes, sent = async (connector: string) => { for (const x of await take(connector)) await core.ok(live, 'outbox.done', { body: { id: x.id, ok: true, ref: x.item.ref ?? `new:${x.item.title}`, updated: 'pushed' } }); };
  const row = async (id: string) => (await db.prepare('SELECT * FROM items WHERE id = ?1').bind(id).first<Row>())!, said = async () => (await core.ok(ada, 'journal.list')).entries, n = async (table: string) => (await db.prepare(`SELECT count(*) n FROM ${table}`).first<number>('n'))!;
  /** Something else happens at the very moment a batch is written. */
  const meanwhile = (what: () => Promise<unknown>, when = (_n: number) => true) => { const batch = db.batch.bind(db); let did = false; db.batch = (async (all: D1PreparedStatement[]) => { if (!did && when(all.length)) { did = true; await what(); } return batch(all); }) as typeof db.batch; return () => did; };
  return { env, db, core, apply, move, back, list, named, make, edit, drop, take, sent, row, said, n, meanwhile };
};
export const note = (ref: string, o: Partial<Extract<Found, { type: 'document' }>> = {}): Found => ({ type: 'document', ref, title: `Note ${ref}`, data: { kind: 'note', body: `<p>Words of ${ref}</p>`, checks: [] }, updated: `${ref}.1`, ...o });
export const event = (ref: string, o: Partial<Extract<Found, { type: 'event' }>> = {}): Found => ({ type: 'event', ref, title: `Event ${ref}`, starts: '2026-12-23T09:00:00Z', ends: '2026-12-23T10:00:00Z', data: { location: 'High Street' }, updated: `${ref}.1`, ...o });
export const feed = (ref: string, from: string, o: Partial<Extract<Found, { type: 'event' }>> = {}): Found => ({ ...event(`feed:${ref}`, o), from, readonly: true, updated: undefined, title: o.title ?? `Event ${ref}` } as Found);
export const all = (...refs: string[]): Ref[] => refs.map((r) => [r, `${r}.1`]), here = { moved: true, waiting: 0, differ: [] };
