// While both InFlites run, someone's garage is the same in each, as Astra for Mac still uses the older one's. `crossings.kept` says how the two stand:
//   { garage: { revision, version, looked } }     the older one's revision, our version that it's the same as, and when we last asked
// So a garage that's changed here has a version past that one, and is owed until the older InFlite has it. An answer lost either way
// is no harm: it's asked again, and what it has is found to be ours. All of this stops by itself when the way there goes.
import { validSetup, type Setup } from '@inflite/astra/rules/identity.js';
import { gen1Fetch, together } from '@inflite/server';
import { broke, type Ctx } from '../env.ts';
import { sorted } from '../store.ts';

interface Stands { revision: number; version: number; looked: number }
interface There { revision: number; setup: Setup | null }
type C = Pick<Ctx, 'env' | 'actor' | 'now'>;
/** How often the older InFlite's asked for what's changed there, and how long anyone waits for it. */
const AGAIN = 10 * 60e3, PATIENCE = 2500;
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const way = (c: C) => !!c.env.GEN1 && !!c.actor.gen1;

async function stands(c: C): Promise<{ at: Stands; version: number; body: Setup | null } | null> {
  const r = await c.env.DB.prepare("SELECT json_extract(x.kept, '$.garage') AS at, k.version, k.body FROM crossings x LEFT JOIN astra_kept k ON k.account = x.account AND k.what = 'garage' WHERE x.account = ?1 AND x.area = 'astra' AND x.state = 'on'").bind(c.actor.account).first<{ at: string | null; version: number | null; body: string | null }>();
  return r && { at: { revision: 0, version: 0, looked: 0, ...(r.at ? JSON.parse(r.at) as Partial<Stands> : {}) }, version: r.version ?? 0, body: r.body === null ? null : JSON.parse(r.body) as Setup };
}
/** (a slower answer about an earlier revision never writes over a later one's) */
const write = (c: C, at: Stands) => c.env.DB.prepare("UPDATE crossings SET kept = json_set(kept, '$.garage', json(?2)) WHERE account = ?1 AND area = 'astra' AND coalesce(json_extract(kept, '$.garage.revision'), 0) <= ?3").bind(c.actor.account, JSON.stringify(at), at.revision);
/** What the older one says, to a question or to a change. Null when it can't say, or says what can't be right. */
async function there(c: C, send?: There): Promise<{ took: boolean; is: There } | null> {
  const r = await gen1Fetch(c.env, c.actor, 'fitness', '/api/fitness/astra-setup', { headers: { 'x-inflite-route-owner': c.actor.gen1!.id }, ...(send ? { method: 'POST', body: JSON.stringify(send) } : {}) }, send ? undefined : PATIENCE);
  if (!r.ok && !(send && r.status === 409)) return null; const is = await r.json().catch(() => null) as There | null;
  return is && Number.isSafeInteger(is.revision) && is.revision >= 0 && validSetup(is.setup ?? null) ? { took: r.ok, is: { revision: is.revision, setup: is.setup ?? null } } : null;
}
/** Gives the older InFlite a garage it hasn't got. Where both have changed, the one here stands: this is where Astra lives now. */
export async function sendOn(c: C): Promise<void> {
  if (!way(c)) return;
  try {
    for (let turn = 0, known: number | undefined; turn < 3; turn++) {
      const s = await stands(c); if (!s || s.version === s.at.version) return;
      const said = await there(c, { revision: known ?? s.at.revision, setup: s.body }); if (!said) return;
      if (said.took || same(said.is.setup, s.body)) { await write(c, { revision: said.is.revision, version: s.version, looked: +c.now }).run(); return; } known = said.is.revision;
    }
  } catch (e) { broke('astra:garage', e); }
}
/** Looks at the older one's now and then, and takes what's changed there if nothing has here. What's owed to it is tried again. */
export async function lookBack(c: Ctx): Promise<void> {
  if (!way(c)) return;
  try {
    const s = await stands(c), me = c.actor.account, now = +c.now; if (!s) return; if (s.version !== s.at.version) { c.later(sendOn(c)); return; } if (now - s.at.looked < AGAIN) return;
    const said = await there(c).catch((e: unknown) => { broke('astra:garage', e); return null; }); if (!said || said.is.revision <= s.at.revision) { await write(c, { ...s.at, looked: now }).run(); return; }
    if (same(said.is.setup, s.body)) { await write(c, { revision: said.is.revision, version: s.version, looked: now }).run(); return; }
    // (only if it's still as it was when we asked: the two statements go by the same version, so it's both or neither)
    const [, did] = await together(c.env.DB, [
      c.env.DB.prepare(`UPDATE crossings SET kept = json_set(kept, '$.garage', json(?2)) WHERE account = ?1 AND area = 'astra' AND coalesce((SELECT version FROM astra_kept WHERE account = ?1 AND what = 'garage'), 0) = ?3`).bind(me, JSON.stringify({ revision: said.is.revision, version: s.version + 1, looked: now }), s.version),
      c.env.DB.prepare(`INSERT INTO astra_kept (account, what, version, body, at) SELECT ?1, 'garage', ?2 + 1, ?3, ?4 WHERE coalesce((SELECT version FROM astra_kept WHERE account = ?1 AND what = 'garage'), 0) = ?2 ON CONFLICT (account, what) DO UPDATE SET version = excluded.version, body = excluded.body, at = excluded.at RETURNING version`).bind(me, s.version, said.is.setup === null ? null : JSON.stringify(said.is.setup), now)]);
    if (did!.results.length) c.touch(me, 'astra');
  } catch (e) { broke('astra:garage', e); }
}
