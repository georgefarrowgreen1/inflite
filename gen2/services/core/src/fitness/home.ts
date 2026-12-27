// Where someone's Fitness lives. The first generation's, until they bring it; and then here, with every route below open.
// It's the part 'gen1-fitness' in `homes`, whoever they are: someone who never had an account there has it too.
import { Refused, type Actor } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import type { Row } from '../store.ts';

export const FITNESS = 'gen1-fitness', OLDER = 'Your training is still in the older InFlite.';
/** here: from the switch on. moving: copied, or being copied, with nothing shown yet. older: everything else. */
export async function fitnessHome(db: D1Database, account: string): Promise<'here' | 'moving' | 'older'> {
  const r = await db.prepare("SELECT EXISTS (SELECT 1 FROM homes WHERE account = ?1 AND part = ?2 AND back IS NULL) AS here, EXISTS (SELECT 1 FROM crossings WHERE account = ?1 AND area = 'fitness' AND state IN ('copying', 'checked')) AS moving").bind(account, FITNESS).first<{ here: number; moving: number }>();
  return r!.here ? 'here' : r!.moving ? 'moving' : 'older';
}
type Views = Partial<Handlers<'core', Env>>; type Any = (c: { env: Env; actor: Pick<Actor, 'account' | 'via'>; query?: { space?: string } }) => Promise<unknown>;
/** Asked by somebody, whichever way they came in, and not by InFlite itself: a job opens nothing for anyone. */
const ASKED = new Set<Actor['via']>(['session', 'token', 'app', 'ask']);
/** Every one of these answers only once their Fitness is here, so that no file of it has to remember to ask. One nobody has built yet (`not`) is left as it is. `open`: opens it for someone new, whichever they ask for first; false when it isn't theirs to open.
 *  All but what's been shared with one space, which that space's own page asks for: only looking at who's in it isn't opening Fitness. */
export function onceHere<V extends Views>(views: V, not: unknown, open: (c: Ctx) => Promise<boolean> = () => Promise.resolve(false)): V {
  return Object.fromEntries(Object.entries(views).map(([n, f]) => [n, f === not ? f : async (c: Parameters<Any>[0]) => { if (await fitnessHome(c.env.DB, c.actor.account) !== 'here' && !(ASKED.has(c.actor.via) && !(n === 'share.list' && c.query?.space) && await open(c as unknown as Ctx))) throw new Refused('cannot', OLDER, { field: 'older' }); return (f as unknown as Any)(c); }])) as V;
}
/** The older one said something, after Fitness came here: nothing's written, and the next look there is made now and not within the hour. */
export async function olderSpoke(c: Ctx): Promise<void> { await c.env.DB.prepare("UPDATE crossings SET looked = 0 WHERE account = ?1 AND area = 'fitness' AND state = 'on'").bind(c.actor.account).run(); }
/** One that was joined to another when Fitness came here isn't put back by an old Undo: it would be the same ride twice. Its row in `carried` goes when the two are parted. */
export async function notATwin(c: Ctx, was: Row): Promise<void> {
  if (was.type !== 'activity') return;
  const other = await c.env.DB.prepare("SELECT i.title FROM carried k LEFT JOIN items i ON i.id = k.item WHERE k.account = ?1 AND k.area = 'fitness' AND k.kind = 'twin' AND k.ref = ?2 LIMIT 1").bind(was.owner, was.id).first<{ title: string | null }>();
  if (other) throw new Refused('cannot', other.title ? `It’s the same ride as ${other.title}.` : 'It’s the same ride as another one here.');
}
