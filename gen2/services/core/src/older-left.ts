// Whose things live here now, part by part, for whoever asks before anything of the first generation is shut. Only what a
// row says is finished is said: anyone and anything not in the answer is still there (packages/contract/src/older.ts), so
// someone who was never offered a move can't pass for one with nothing left to do.
import type { Part, Standing } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from './env.ts';

/** The parts that moved by changing where they live, each by the connector it came through; and those that were copied, by their area. A planned route is copied with Fitness, and looked at by itself. */
export const LIVES = { people: 'gen1-people', calendar: 'gen1-calendar', notes: 'gen1-notes', reminders: 'gen1-reminders', rules: 'gen1-rules', markets: 'gen1-markets', fitness: 'gen1-fitness' } as const satisfies Partial<Record<Part, string>>;
export const COPIED = { weather: 'weather', files: 'files', photo: 'photo', astra: 'astra', routes: 'fitness' } as const satisfies Partial<Record<Part, string>>;

const THESE = 'IN (SELECT value FROM json_each(?1))', WHAT = "CASE WHEN kind = 'route' THEN 'routes' ELSE area END";
// (a file or a ride can come to light there after the switch, from a device that was asleep, and until its row says `here` they can't see it: copied but not yet put in, it never would be once the first one's stopped. Weather's stuck places are ones that are on no map, and are left out of its count.
// `left` in `carried` isn't always a choice to go without: one they'd put in the Bin here, a route that's the same way round as one that came, and an outing that's over or was called off there are all of them finished with.
// What has gone from there since is nowhere to be left: a file they've deleted, and a route they've planned over, as it has one at a time.
// Fitness that began here, with nobody signed in there, has a home and a crossing that say so (and Astra a crossing), and nobody's `id`: signed in to since, none of what's there has been looked at. Astra's still says `none` until all of it has come)
const OVER = "coalesce(json_extract(more, '$.gone'), 0) OR kind = 'route' AND EXISTS (SELECT 1 FROM carried n WHERE n.account = carried.account AND n.area = carried.area AND n.kind = 'route' AND n.at > carried.at)";
/** Each a list of what's so of someone. `lives`, `on`: it has moved. `held`: something of theirs is still there all the same. `left`: they went on without some of it. */
const SO = [`SELECT account, 'lives' AS so, part AS what FROM homes WHERE back IS NULL AND account ${THESE}`,
  `SELECT account, 'left' AS so, part AS what FROM homes WHERE back IS NULL AND json_extract(was, '$.closed') = 1 AND account ${THESE}`,
  `SELECT DISTINCT owner AS account, 'held' AS so, source AS what FROM items WHERE source GLOB 'gen1-*' AND deleted IS NULL AND readonly = 0 AND owner ${THESE}`,
  `SELECT DISTINCT account, 'held' AS so, connector AS what FROM outbox WHERE account ${THESE}`,
  `SELECT account, 'on' AS so, area AS what FROM crossings WHERE state = 'on' AND (area NOT IN ('fitness', 'astra') OR json_extract(kept, '$.id') IS NOT NULL AND json_extract(kept, '$.none') IS NULL) AND account ${THESE}`,
  `SELECT account, 'held' AS so, 'photo' AS what FROM photos WHERE owed <> 0 AND account ${THESE}`,
  `SELECT DISTINCT account, 'held' AS so, ${WHAT} AS what FROM carried WHERE area IN ('files', 'fitness') AND state NOT IN ('here', 'left') AND NOT (${OVER}) AND account ${THESE}`,
  `SELECT DISTINCT account, 'left' AS so, ${WHAT} AS what FROM carried WHERE state = 'left' AND NOT (coalesce(json_extract(more, '$.gone'), 0) OR kind = 'outing' OR kind = 'route' AND error IS NULL OR coalesce(json_extract(more, '$.removed'), 0)) AND account ${THESE}`];

export async function standsOf(db: D1Database, accounts: string[]): Promise<Standing[]> {
  const these = JSON.stringify(accounts), all = await db.batch<{ account: string; so: string; what: string }>(SO.map((q) => db.prepare(q).bind(these))), so = new Set(all.flatMap((x) => x.results).map((r) => `${r.account} ${r.so} ${r.what}`)), rows: Standing[] = [];
  for (const account of new Set(accounts)) {
    const is = (what: string, of: string) => so.has(`${account} ${what} ${of}`);
    for (const [part, home] of Object.entries(LIVES) as [Part, string][]) if (is('lives', home) && (part !== 'fitness' || is('on', 'fitness')) && !is('held', home) && !is('held', part)) rows.push({ account, part, is: 'here', chose: is('left', home) || is('left', part) });
    for (const [part, area] of Object.entries(COPIED) as [Part, string][]) if (is('on', area) && !is('held', part)) rows.push({ account, part, is: 'here', chose: is('left', part) });
  }
  return rows;
}
export const olderViews: Pick<Handlers<'core', Env>, 'core.stands'> = { 'core.stands': async (c) => ({ rows: await standsOf(c.env.DB, c.body.accounts) }) };
