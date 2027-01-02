// How far back a site can be put. Going back changes code and never what's stored, so once people's things are kept in a way an
// older version would spoil, it can't go back past the first one that knows better. A release that brings such a thing adds a line here.
// tools/release.mjs asks before it goes back, by hand or by itself, and before it sends anything older than what's there.
import { jsonIn, wrangler } from './cloud.mjs';

/** The release that first has Astra's rooms, by its own number ('3.1.1', say). Null until whoever releases it sets it (docs/going-live.md, “The release that makes Astra’s rooms”), and until then nothing with the rooms in it can be sent. Never changed once it's out. */
export const ROOMS = '3.1.1';
/** What holds from then on, for good: Cloudflare itself won't put back a version from before a new kind of object. */
export const roomsFloor = (v) => ({ version: v, why: 'Astra’s rooms, where people ride together, can’t be taken away again: Cloudflare won’t put back a version of live from before it had them, so everything else would go back without it.', once: v });
/** What's wrong with that number for a release called `number`, or null: with none, or one it hasn't reached, nobody would know that it can't be gone back past. */
export const unset = (number, v = ROOMS) => !v ? 'The release that makes Astra’s rooms hasn’t been given its number.' : !exact(v) || order(number, v) < 0 ? `Astra’s rooms are here, and this is ${number}, but they’re said to begin with ${v}.` : null;

/** The oldest release each may be put back to, and why, in words. In force either
 *  `once`: from the time that release, or a later one, is on the site or being sent to it; or
 *  `when`: while a question for one of its databases (`db`: whose) comes to more than none. So it lifts by itself, and staging and live each have their own answer. */
export const FLOORS = [
  { version: '2.1.1', why: 'Someone’s notes, calendar, people or reminders live here now, and an older version would send new ones to the older InFlite. This ends by itself once everyone has gone back, in Settings, under From the older InFlite.', when: { db: 'core', sql: 'SELECT count(*) AS n FROM homes WHERE back IS NULL' } },
  { version: '2.1.1', why: 'Someone’s older InFlite account is going or can’t be found, and an older version would delete everything they have here with it. This ends by itself once that account is known to have gone, or is found again.', when: { db: 'identity', sql: 'SELECT count(*) AS n FROM accounts WHERE gen1 IS NOT NULL AND gen1_shut = 0 AND gone IS NULL AND (gone_seen IS NOT NULL OR gen1_told IS NOT NULL)' } },
  { version: '2.1.1', why: 'Someone follows a calendar by its link in a way an older version can’t read, show or disconnect.', when: { db: 'live', sql: "SELECT count(*) AS n FROM connections WHERE id LIKE '%~%' AND state <> 'off'" } },
  { version: '2.1.1', why: 'Files can share what’s stored now, and an older version would delete some that are still wanted.', once: '2.1.2' },
  { version: '2.2.1', why: 'Chats live here, and an older version would send people to the old Chat. Go back to it first, in Settings.', when: { db: 'chat', sql: "SELECT count(*) AS n FROM facts WHERE k = 'home' AND v = 'here'" } },
  // (one before 2.2.1 keeps only the parts of a thing it knows, so whatever it next changed would lose the rest. 2.2.1 writes none of these, and keeps them all: services/core/test/shapes.test.ts)
  { version: '2.2.1', why: 'Buys, sales, interest, price alerts or uneven shares are written down in Money, and an older version would lose them the next time anything about them was changed.', when: { db: 'core', sql: "SELECT count(*) AS n FROM items WHERE type = 'money' AND (json_extract(data, '$.kind') IN ('watch', 'isa') OR EXISTS (SELECT 1 FROM json_each(items.data) WHERE key IN ('shares', 'pays', 'trades', 'quoted', 'each', 'since', 'held', 'order', 'alerts', 'interest')))" } },
  { version: '2.3.1', why: 'Someone’s investments live here now, and an older version would go by the older InFlite’s again. This ends by itself once everyone has gone back, in Settings, under From the older InFlite.', when: { db: 'core', sql: "SELECT count(*) AS n FROM homes WHERE part = 'gen1-markets' AND back IS NULL" } },
  // (gone back, the domain stays theirs here for as long as anything sent to it may still come)
  { version: '2.3.1', why: 'The first InFlite’s mail lives here now, and an older version would turn away what’s sent to it and show the rest twice. Go back to it first, in Settings.', when: { db: 'mail', sql: "SELECT count(*) AS n FROM crossings WHERE state IN ('switching', 'on', 'going back') OR (state = 'back' AND EXISTS (SELECT 1 FROM domains d WHERE d.account = crossings.account))" } },
  { version: '2.4.1', why: 'Someone’s training lives here now, and an older version would look for it in the older InFlite, and add their rides to neither.', when: { db: 'core', sql: "SELECT count(*) AS n FROM homes WHERE part = 'gen1-fitness' AND back IS NULL" } },
  // (someone new begins here with nothing in the older one, so for them there's no going back that would lift it. 2.4.1 already goes by the same row)
  { version: '2.4.1', why: 'Someone’s Astra lives here now, and an older version would show them the older one, without the garage, the best times or the career they have here.', when: { db: 'core', sql: "SELECT count(*) AS n FROM crossings WHERE area = 'astra' AND state = 'on'" } },
  // (what two services said of one ride has been made one of by then, and only 2.4.1 finishes that, or undoes it. `step`: services/core/src/carry/fit-switch.ts, fit-new.ts and fit-back.ts)
  { version: '2.4.1', why: 'Someone’s training is part of the way here, or back, and an older version would leave it like that, with some rides missing or there twice. It’s soon over: they open Fitness again, and it finishes.', when: { db: 'core', sql: "SELECT count(*) AS n FROM crossings WHERE area = 'fitness' AND state <> 'back' AND json_extract(kept, '$.step') IS NOT NULL" } },
  { version: '2.5.1', why: 'Someone has an earlier key put aside, or what others locked to it, and an older version wouldn’t know of either. This ends by itself the night after the last one’s time is up.', when: { db: 'identity', sql: 'SELECT count(*) AS n FROM (SELECT 1 FROM old_keys UNION ALL SELECT 1 FROM wraps WHERE shut IS NOT NULL)' } },
  { version: '2.8.1', why: 'Somebody has Weather’s notifications on at its own address, and an older version would send that device everything InFlite tells them of. This ends by itself once they’re all turned off.', when: { db: 'live', sql: 'SELECT count(*) AS n FROM devices WHERE only IS NOT NULL' } },
  { version: '3.87.1', why: 'Somebody has said what a payment was for, or which one is their pay, and an older version would lose that the next time anything about it was changed.', when: { db: 'core', sql: "SELECT count(*) AS n FROM items WHERE type = 'money' AND (json_extract(data, '$.sort') IS NOT NULL OR json_extract(data, '$.payday') IS NOT NULL)" } },
  ...ROOMS ? [roomsFloor(ROOMS)] : [],
];

/** What a release that doesn't say its number counts as: none did before 2.1. */
export const FIRST = '2.0.0';
/** A release's number, whole ('2' is 2.0.0), or null if it isn't one. */
export const exact = (v) => /^\d+(\.\d+){0,2}$/.test(v ?? '') ? [...String(v).split('.').map(Number), 0, 0].slice(0, 3).join('.') : null;
/** Which came first, for sorting. */
export const order = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
/** The release a site says it is, or null. */
export async function says(site, { fetch: get = fetch } = {}) { try { const r = await get(`${site.origin}/v2/openapi.json`, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(10_000) }); return r.ok ? exact((await r.json()).info.version) : null; } catch { return null; } }

/** Every floor in force that `to` is below, the highest first. `seen`: the releases known to be on the site, or on their way to it. `unsure`: there may be others. `mine`: the release this copy is. What can't be asked counts, and is marked `unasked`. */
export async function below(site, to, { seen = [], unsure = !seen.length, mine = null, run = wrangler, floors = FLOORS } = {}) {
  const found = [], add = (f, unasked = false) => found.push({ version: f.version, why: f.why, unasked });
  // (the floors here are this copy's own, and one older than the site has never heard of a later release's)
  const top = [...seen].sort(order).at(-1); if (mine && top && order(top, mine) > 0 && order(to, top) < 0) add({ version: top, why: `${top} is there, and this copy of InFlite is only ${mine}, so it can’t know what ${top} changed. Do this from a copy of ${top} or later.` });
  for (const f of floors) {
    if (order(to, f.version) >= 0) continue;
    if (f.once) { if (seen.some((v) => order(v, f.once) >= 0)) add(f); else if (unsure) add(f, true); continue; }
    const name = site.services[f.when.db]?.d1_databases?.[0]?.database_name; if (!name) { add(f, true); continue; }
    const r = await run(site, f.when.db, ['d1', 'execute', name, '--remote', '--json', '--command', f.when.sql]);
    // (no such table or column: no version that would put anything in it has ever been here)
    if (!r.ok && /no such (?:table|column)/i.test(r.out + r.err)) continue;
    const n = r.ok ? Object.values(jsonIn(r.out)?.[0]?.results?.[0] ?? {})[0] : null; if (typeof n !== 'number') add(f, true); else if (n > 0) add(f);
  }
  return found.sort((a, b) => order(b.version, a.version));
}
/** The reasons, one to a line. */
export const reasons = (found) => found.map((f) => `  - ${f.unasked ? 'This couldn’t be checked, so it counts: ' : ''}${f.why}`).join('\n');
