// Whose things live here now, part by part, for whoever asks before anything of the first generation is shut. Only what a
// row says is finished is said: anyone and anything not in the answer is still there (packages/contract/src/older.ts), so
// someone who was never offered a move can't pass for one with nothing left to do.
import type { Part, Standing } from '@inflite/contract';
import type { Env } from './env.ts';

/** The parts that moved by changing where they live, each by the connector it came through; and those that were copied, by their area. A planned route is copied with Fitness, and looked at by itself. */
export const LIVES = { people: 'gen1-people', calendar: 'gen1-calendar', notes: 'gen1-notes', reminders: 'gen1-reminders', rules: 'gen1-rules', markets: 'gen1-markets', fitness: 'gen1-fitness' } as const satisfies Partial<Record<Part, string>>;
export const COPIED = { weather: 'weather', files: 'files', photo: 'photo', astra: 'astra', routes: 'fitness' } as const satisfies Partial<Record<Part, string>>;

const THESE = 'IN (SELECT value FROM json_each(?1))';
// (a file or a ride can come to light there after the switch, from a device that was asleep, and until its row says `here` they can't see it: copied but not yet put in, it never would be once the first one's stopped. Weather's stuck places are ones that are on no map, and are left out of its count)
/** Each a list of what's so of someone. `lives`, `on`: it has moved. `held`: something of theirs is still there all the same. `left`: they went on without some of it. */
const SO = [`SELECT account, 'lives' AS so, part AS what FROM homes WHERE back IS NULL AND account ${THESE}`,
  `SELECT account, 'left' AS so, part AS what FROM homes WHERE back IS NULL AND json_extract(was, '$.closed') = 1 AND account ${THESE}`,
  `SELECT DISTINCT owner AS account, 'held' AS so, source AS what FROM items WHERE source GLOB 'gen1-*' AND deleted IS NULL AND readonly = 0 AND owner ${THESE}`,
  `SELECT DISTINCT account, 'held' AS so, connector AS what FROM outbox WHERE account ${THESE}`,
  `SELECT account, 'on' AS so, area AS what FROM crossings WHERE state = 'on' AND account ${THESE}`,
  `SELECT account, 'held' AS so, 'photo' AS what FROM photos WHERE owed <> 0 AND account ${THESE}`,
  `SELECT DISTINCT account, CASE state WHEN 'left' THEN 'left' ELSE 'held' END AS so, CASE WHEN kind = 'route' THEN 'routes' ELSE area END AS what FROM carried WHERE (state = 'left' OR area IN ('files', 'fitness') AND state <> 'here') AND account ${THESE}`];

export async function standsOf(db: D1Database, accounts: string[]): Promise<Standing[]> {
  const these = JSON.stringify(accounts), all = await db.batch<{ account: string; so: string; what: string }>(SO.map((q) => db.prepare(q).bind(these))), so = new Set(all.flatMap((x) => x.results).map((r) => `${r.account} ${r.so} ${r.what}`)), rows: Standing[] = [];
  for (const account of new Set(accounts)) {
    const is = (what: string, of: string) => so.has(`${account} ${what} ${of}`);
    for (const [part, home] of Object.entries(LIVES) as [Part, string][]) if (is('lives', home) && !is('held', home) && !is('held', part)) rows.push({ account, part, is: 'here', chose: is('left', home) || is('left', part) });
    for (const [part, area] of Object.entries(COPIED) as [Part, string][]) if (is('on', area) && !is('held', part)) rows.push({ account, part, is: 'here', chose: is('left', part) });
  }
  return rows;
}
// (its route is in the contract from 2.4 on, which is where these types are said again)
export const olderViews = { 'core.stands': async (c: { env: Pick<Env, 'DB'>; body: { accounts: string[] } }): Promise<{ rows: Standing[] }> => ({ rows: await standsOf(c.env.DB, c.body.accounts) }) };
