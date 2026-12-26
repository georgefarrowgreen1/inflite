// Someone with nothing in the older Astra, or whose account there was only made for them and holds nothing: Astra is here from the first
// time they open it, as Fitness is (fit-new.ts), and by the same signs. Nothing's copied: what's on a device is brought by the device, as
// after any switch. Who may have it so is live's to say (services/live/src/astra.ts), and nothing but Astra's own door asks for it.
import { Refused, type AnswerOf } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import { validSetup, type Setup } from '@inflite/astra/rules/identity.js';
import { astraHome } from '../astra/index.ts';
import { broke, type Ctx, type Env } from '../env.ts';
import { fitnessHome } from '../fitness/home.ts';
import { ask, numbered, settled } from './astra.ts';
import { newHere, trace } from './fit-new.ts';
import type { C } from './fit-there.ts';

/** How long opening Astra waits for the older one, and how long what it said is gone by. */
const PATIENCE = 2500, DAY = 864e5, MIN = 60e3;
/** (their times, their events and what they've entered are only ever there for someone who's joined Groups, and go when they leave: so that one answer is as good as asking all of its boards, which it wouldn't let anyone do at once. `wait`: how long it's given, where somebody's waiting for it) */
export async function holdsAstra(c: C, wait?: number): Promise<boolean> {
  const [g, r, s] = await Promise.all([ask<{ revision: number; setup?: Setup | null }>(c, 'astra-setup', undefined, wait), ask<{ revision: number; road?: unknown }>(c, 'astra-road', undefined, wait), ask<{ me?: unknown }>(c, 'social', { op: 'read', owner: c.actor.gen1!.id }, wait)]);
  // (each has to have said so itself: an answer without the word for it isn't "none")
  numbered(g); numbered(r); if (!s || s.me === undefined || g!.setup === undefined || !validSetup(g!.setup) || r!.road === undefined) throw new Refused('source_down'); return !!g!.setup || !!r!.road || !!s.me;
}
/** True only when it has said there's nothing. Once it's known to hold something it's left alone for a day, and for a minute when it couldn't say. */
async function nothingThere(c: Ctx): Promise<boolean> {
  const db = c.env.DB, now = +c.now, key = `astra-there:${c.actor.account}`; if (!c.env.GEN1 || !c.actor.gen1) return false;
  if (await db.prepare('SELECT 1 AS x FROM cache WHERE key = ?1 AND until > ?2').bind(key, now).first()) return false;
  // (what it says in words that it can't read is there all the same: it's asked again in a minute, and says the same)
  const has = await holdsAstra(c as unknown as C, PATIENCE).catch((e: unknown) => { if (!(e instanceof Refused) && (e as Error).name === 'TypeError') broke('carry.astra.empty', e); return null; }); if (has === false) return true;
  await db.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = excluded.value, until = excluded.until').bind(key, has ? 'holds' : 'unsaid', now + (has ? DAY : MIN)).run(); return false;
}
/** Their Astra has been brought before, or was on its way: whatever's there now, they've used it. */
const known = async (db: D1Database, me: string) => !!await db.prepare("SELECT 1 AS x WHERE EXISTS (SELECT 1 FROM crossings WHERE account = ?1 AND area = 'astra') OR EXISTS (SELECT 1 FROM carried WHERE account = ?1 AND area = 'astra')").bind(me).first('x');

/** Opens it for someone new, and says where it is for anybody else. Safe to ask twice, and from two devices at once. */
export async function newAstra(c: Ctx): Promise<'here' | 'moving' | 'older'> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, { home } = await astraHome(db, me); if (home === 'here') return home; const gone = !!c.actor.gen1gone, made = !!c.actor.gen1made && !gone;
  // (one of their own there may hold a garage, a road and times that nothing here has seen: it's theirs to bring, and they needn't be signed in to it to have it)
  if (c.actor.gen1own || c.actor.gen1 && !made || !gone && (await known(db, me) || !made && await trace(db, me, false))) return home;
  if (made && !await nothingThere(c)) return (await astraHome(db, me)).home;
  // (a ride is saved in Fitness, so that has to be here as well. Whoever has training there brings that first, and Astra after it)
  if (!await newHere(c)) return home;
  // (their account there went while it was being copied: what had come is all there is of it now, and is theirs)
  if (home === 'moving') { if (!await settled(c as unknown as C)) throw new Refused('busy', undefined, { retry: 5 }); return 'here'; }
  // (`looked`: never, so that if they ask for what's been kept there since, it's looked for then and not a day later. It has nobody's `id`, and says `none`: that it began here, until what's there has been brought, if it ever is)
  const did = await db.prepare("INSERT INTO crossings (account, area, state, kept, started, switched, looked) VALUES (?1, 'astra', 'on', '{\"none\":true}', ?2, ?2, 0) ON CONFLICT (account, area) DO UPDATE SET state = 'on', switched = ?2, tries = 0, error = NULL WHERE crossings.state = 'back' AND ?3 RETURNING state").bind(me, now, Number(gone)).first();
  if (did) c.touch(me, 'astra'); return (await astraHome(db, me)).home;
}
export const astraNewViews: Pick<Handlers<'core', Env>, 'astra.new'> = {
  async 'astra.new'(c): Promise<AnswerOf<'astra.new'>> { const db = c.env.DB, me = c.actor.account, astra = c.body.open ? await newAstra(c as unknown as Ctx) : (await astraHome(db, me)).home; return { astra, fitness: await fitnessHome(db, me) }; },
};
