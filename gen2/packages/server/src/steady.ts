// A database that asks again. D1 is one queue, and now and then it's full, or has just been moved: that passes in a moment, so a
// question that only reads is asked again before anyone's told it went wrong. Nothing that writes ever is: it may have been done.
import { lostOf, type Lost } from './fault.ts';

/** How long to wait before asking again, ms, for each time it may be: from, and up to how much more, so that those that failed together don't all come back together.
 *  One that's full is asked only once more, and later, since asking is what fills it. (D1 has already asked again by itself by the time it says any of these) */
const SOON = [[60, 120], [250, 350]] as const, FULL = [[400, 600]] as const;
const AGAIN: Partial<Record<Lost, readonly (readonly [number, number])[]>> = { lost: SOON, reset: SOON, updated: SOON, starting: SOON, unreached: SOON, replica: SOON, overloaded: FULL, 'timed out': FULL };
/** Once this long has gone since it was first asked, it isn't asked again: whoever wanted it has waited enough. */
const ENOUGH = 5000;
/** The most that wait to ask again at once, in one copy of a Worker. When everything's failing, more would only keep it down. */
const MOST = 20;
let waiting = 0;
/** Only what can't change anything: a WITH may end in a write, so nothing with a word for one in it is a read, even where it's only a name. */
export const reads = (sql: string) => /^\s*(SELECT|WITH|EXPLAIN)\b/i.test(sql) && !/\b(INSERT|UPDATE|DELETE|REPLACE\s+INTO)\b/i.test(sql);
async function again<T>(ask: () => Promise<T>): Promise<T> {
  const begun = Date.now(); let first: Lost | undefined;
  for (let n = 0; ; n++) try { const r = await ask(); if (first) console.warn(JSON.stringify({ where: 'database', d1: first, again: n })); return r; } catch (e) {
    const d1 = lostOf(e), wait = d1 && AGAIN[d1]?.[n]; first ??= d1; if (!wait || waiting >= MOST || Date.now() - begun > ENOUGH) throw e;
    waiting++; try { await new Promise((ok) => setTimeout(ok, wait[0] + Math.random() * wait[1])); } finally { waiting--; }
  }
}
/** A question, for as long as it only reads. */
class Question {
  is: D1PreparedStatement; constructor(is: D1PreparedStatement) { this.is = is; }
  bind(...v: unknown[]) { return new Question(this.is.bind(...v)); }
  first(k?: string) { return again(() => k === undefined ? this.is.first() : this.is.first(k)); }
  all() { return again(() => this.is.all()); }
  run() { return again(() => this.is.run()); }
  raw(o?: { columnNames?: false }) { return again(() => o ? this.is.raw(o) : this.is.raw()); }
}
const known = new WeakMap<D1Database, D1Database>();
/** The same database, asking again. Always the same one for the same one, since what's kept in memory is kept by it. */
export function steady(db: D1Database): D1Database {
  let s = known.get(db); if (s) return s; const plain = (q: unknown) => (q instanceof Question ? q.is : q) as D1PreparedStatement;
  s = {
    prepare: (sql: string) => { const q = db.prepare(sql); return reads(sql) ? new Question(q) : q; },
    // (it refuses none at all, and having nothing to change isn't a fault)
    batch: (all: unknown[]) => { if (!all.length) return Promise.resolve([]); const go = () => db.batch(all.map(plain)); return all.every((q) => q instanceof Question) ? again(go) : go(); },
    exec: (sql: string) => db.exec(sql), dump: () => db.dump(), withSession: (at?: string) => db.withSession(at),
  } as unknown as D1Database; known.set(db, s); known.set(s, s); return s;
}
const envs = new WeakMap<object, object>();
/** What a service is given, with its database asking again: the same one each time too. */
export function steadied<Env extends object>(env: Env): Env {
  const db = (env as { DB?: D1Database }).DB; if (!db) return env; let e = envs.get(env); if (!e) { envs.set(env, e = { ...env, DB: steady(db) }); } return e as Env;
}
