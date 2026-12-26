// Who's met and who's parted, as Chat has them: friends, and who has blocked whom. Core only keeps what it's told, the newest
// by `at`, so that late or twice does no harm. Anything that asks whether two may be together looks both ways: a block counts
// whichever of them made it, and only that one is ever told so.
import { Refused } from '@inflite/contract';
import { together, type Context, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';
import { befriended } from './views/people.ts';

/** Whether either has blocked the other. */
export const apart = async (db: D1Database, a: string, b: string): Promise<boolean> => !!await db.prepare('SELECT 1 FROM ties WHERE blocked = 1 AND (account, other) IN (VALUES (?1, ?2), (?2, ?1)) LIMIT 1').bind(a, b).first();
interface Tie { friends: number; blocked: number; at: number }
type C = Pick<Context<'people.met', Env>, 'env' | 'actor' | 'now' | 'touch'>;
async function tied(c: C, account: string, other: string, is: Tie): Promise<void> {
  const db = c.env.DB, [did] = await together(db, [
    // (both in one millisecond: a block stands, whichever is heard last)
    db.prepare('INSERT INTO ties (account, other, friends, blocked, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (account, other) DO UPDATE SET friends = excluded.friends, blocked = excluded.blocked, at = excluded.at WHERE (excluded.at, excluded.blocked, -excluded.friends) > (ties.at, ties.blocked, -ties.friends) RETURNING account').bind(account, other, is.friends, is.blocked, is.at),
    // (the first generation's list of friends is about to be out of date too)
    db.prepare('DELETE FROM cache WHERE key = ?1').bind(`flock:${account}`),
  ]);
  // (and who may ride together in Astra)
  if (did!.results.length) for (const a of [account, other]) { c.touch(a, 'photos'); c.touch(a, 'astra'); }
}
/** The front door says it as the one it's about. Nobody meets themselves. */
const whose = (c: C, b: { account: string; other: string }) => { if (c.actor.account !== b.account) throw new Refused('bad_request'); return b.account !== b.other; };
export const tieViews: Pick<Handlers<'core', Env>, 'people.met' | 'people.parted' | 'people.apart'> = {
  async 'people.apart'(c) { return { apart: await apart(c.env.DB, c.actor.account, c.params.account) }; },
  async 'people.met'(c) {
    const { account, other, name, at } = c.body; if (!whose(c, c.body)) return { ok: true }; const was = await c.env.DB.prepare('SELECT friends, blocked, at FROM ties WHERE account = ?1 AND other = ?2').bind(account, other).first<Tie>();
    // (the person first: if that doesn't work the tie isn't kept either, so it's told again)
    if (!was || (was.at < at && !was.friends)) await befriended({ ...c, tell: () => {} }, other, name, at, !!was?.blocked); await tied(c, account, other, { friends: 1, blocked: 0, at }); return { ok: true };
  },
  async 'people.parted'(c) { const { account, other, blocked, at } = c.body; if (whose(c, c.body)) await tied(c, account, other, { friends: 0, blocked: +blocked, at }); return { ok: true }; },
};
