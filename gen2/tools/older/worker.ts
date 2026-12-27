// The stand-in for InFlite 1.0, as a Worker of staging's. What it does is all in index.mjs; this keeps it, in one object, and
// does what tools/practice.mjs leaves for it in the database, which is the only way to change what's in it: its addresses have only the pages (pages.mjs), and what each area answers.
import { DurableObject } from 'cloudflare:workers';
import { areas, made } from './dist/areas.mjs';
import { older, type Area, type Order } from './index.mjs';
interface Env { OLDER: DurableObjectNamespace<Older>; DB: D1Database; GEN2_KEY: string }

export class Older extends DurableObject<Env> {
  #kv = this.ctx.storage.kv; #looking: Promise<void> | null = null;
  #it = older(areas as Record<string, Area>, { key: this.env.GEN2_KEY, store: { get: (k) => this.#kv.get(k), put: (k, v) => this.#kv.put(k, v), delete: (k) => { this.#kv.delete(k); }, list: <T>(prefix: string) => [...this.#kv.list<T>({ prefix })] } });
  /** (looked for before each answer, so that what's been asked for is so from the next one) */
  override async fetch(r: Request): Promise<Response> { await this.look(); return this.#it.fetch(r); }
  look(): Promise<void> { return this.#looking ??= this.#look().catch((e: Error) => { if (!/no such table/.test(e.message)) console.error(JSON.stringify({ where: 'older:look', name: e.name })); }).finally(() => { this.#looking = null; }); }
  async #look(): Promise<void> {
    const { results } = await this.env.DB.prepare('SELECT id, what FROM asked WHERE said IS NULL ORDER BY at, rowid LIMIT 20').all<{ id: string; what: string }>();
    for (const { id, what } of results) {
      // (kept here with what it changed, so that one whose answer couldn't be written down isn't done twice)
      let said = this.#kv.get<string>(`said/${id}`); if (said === undefined) { said = JSON.stringify({ made, ...await this.#it.order(JSON.parse(what) as Order).catch((e: Error) => ({ cannot: e.message })) }); this.#kv.put(`said/${id}`, said); }
      await this.env.DB.prepare('UPDATE asked SET said = ? WHERE id = ?').bind(said, id).run(); this.#kv.delete(`said/${id}`);
    }
  }
}
const one = (env: Env) => env.OLDER.getByName('older');
export default { fetch: (r, env) => one(env).fetch(r), async scheduled(_, env) { await one(env).look(); } } satisfies ExportedHandler<Env>;
