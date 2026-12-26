// For tests only: a D1 made of Node's own SQLite, and a caller that stands where the front door does.
import { DatabaseSync } from 'node:sqlite'; import { readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path';
import type { Actor, BodyOf, Call, ParamsOf, QueryOf, Reply, RouteName, Service } from '@inflite/contract';
import { routes } from '@inflite/contract';
import { handle, handleRaw, rawCall, type Handlers } from './handle.ts'; import { newId } from './ids.ts';
// (a Worker's clock is always at UTC, whoever's laptop this is)
process.env.TZ = 'UTC';
type V = string | number | null | Uint8Array;
class Stmt { db: DatabaseSync; sql: string; v: V[]; constructor(db: DatabaseSync, sql: string, v: V[] = []) { this.db = db; this.sql = sql; this.v = v; }
  bind(...v: unknown[]) { if (v.length > 100) throw new Error('D1_ERROR: too many SQL variables'); return new Stmt(this.db, this.sql, v.map((x) => { if (x === undefined) throw new Error("D1_TYPE_ERROR: Type 'undefined' not supported"); return typeof x === 'boolean' ? Number(x) : x instanceof ArrayBuffer ? new Uint8Array(x) : x as V; })); }
  _run() { const s = this.db.prepare(this.sql), named = /\?\d/.test(this.sql), v = named ? [Object.fromEntries(this.v.map((x, i) => [`?${i + 1}`, x]).filter(([k]) => new RegExp(`\\${k}(?!\\d)`).test(this.sql)))] : this.v; const cols = s.columns().length; if (cols) { const results = s.all(...v as []) as Record<string, unknown>[]; return { results: results.map((r) => ({ ...r })), success: true, meta: { changes: Number((this.db.prepare('SELECT changes() c').get() as { c: number }).c), last_row_id: 0 } }; } const r = s.run(...v as []); return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }
  async all() { return this._run(); } async run() { return this._run(); } async first(c?: string) { const r = this._run().results[0] as Record<string, unknown> | undefined; return r === undefined ? null : c ? r[c] : r; } async raw() { return this._run().results.map((r) => Object.values(r)); } }
export function testDb(dir?: string): D1Database {
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON');
  if (dir) for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(dir, f), 'utf8'));
  return { prepare: (s: string) => new Stmt(db, s), async batch(all: Stmt[]) { if (!all.length) throw new Error('D1_ERROR: No SQL statements detected.'); db.exec('BEGIN'); try { const r = all.map((s) => s._run()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }, async exec(s: string) { db.exec(s); return { count: 1, duration: 0 }; }, withSession() { return this; } } as unknown as D1Database;
}
export const testActor = (o: Partial<Actor> = {}): Actor => ({ account: 'acc_test1', name: 'Ada', role: 'member', via: 'session', access: 'ses_1', scopes: '*', fresh: true, zone: 'Europe/London', ...o });
type Args<N extends RouteName> = { params?: ParamsOf<N> | Record<string, unknown>; query?: unknown; body?: unknown; key?: string; raw?: BodyInit; headers?: Record<string, string>; origin?: string; agent?: string; place?: string };
/** Checks input against the contract as the front door does, calls the handler, and checks its answer too. */
export function tester<S extends Service, Env extends object>(name: S, handlers: Handlers<S, Env>, env: Env) {
  const wait: Promise<unknown>[] = [];
  const build = <N extends RouteName>(actor: Actor | null, n: N, a: Args<N>): Call => { const r = routes[n] as { params?: { parse(x: unknown): unknown }; query?: { parse(x: unknown): unknown }; body?: { parse(x: unknown): unknown } }; return { route: n, actor, params: (r.params ? r.params.parse(a.params ?? {}) : {}) as ParamsOf<N>, query: (r.query ? r.query.parse(a.query ?? {}) : {}) as QueryOf<N>, body: (r.body ? r.body.parse(a.body) : undefined) as BodyOf<N>, request: newId('req'), key: a.key, origin: a.origin ?? 'https://2.inflite.ai', agent: a.agent ?? 'Test', place: a.place } as unknown as Call; };
  return {
    env, settled: () => Promise.all(wait),
    async call<N extends RouteName>(actor: Actor | null, n: N, a: Args<N> = {}): Promise<Reply> { const r = await handle(name, handlers, env, build(actor, n, a), (p) => { wait.push(p); }); if (r.ok) (routes[n].output as { parse(x: unknown): unknown }).parse(JSON.parse(JSON.stringify(r.body))); return r; },
    /** the answer, or throws the refusal's code */
    async ok<N extends RouteName>(actor: Actor | null, n: N, a: Args<N> = {}): Promise<import('@inflite/contract').AnswerOf<N>> { const r = await this.call(actor, n, a); if (!r.ok) throw new Error(`${n}: ${r.error.code}: ${r.error.message}`); return r.body as import('@inflite/contract').AnswerOf<N>; },
    raw: <N extends RouteName>(actor: Actor | null, n: N, a: Args<N> = {}) => handleRaw(name, handlers, env, new Request('https://service/', { method: a.raw ? 'POST' : 'GET', body: a.raw, headers: { ...a.headers, 'x-inflite-call': rawCall(build(actor, n, a)) } }), (p) => { wait.push(p); }),
  };
}
