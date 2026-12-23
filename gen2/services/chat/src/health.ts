// How chat is, for whoever runs InFlite: numbers and times, and nothing of anyone's.
import { iso } from '@inflite/server';
import { HOUR, MB, type Env, type Views } from './env.ts';
import { dayOf, parsed } from './store.ts';

/** As much as a database here can ever hold, as its limits are known, and how full is time to think about it. */
const HOLDS = 10 * 1024 * MB, HALF = HOLDS / 2;
/** How the clock's last round went: `at` when it was written down, `not` which parts couldn't be done. */
export interface Round { at: number; not: string[] }
/** Kept when it's different, and every ten minutes, so that a clock that's stopped shows. A part that wasn't tried this time (`did` is those that were) is as it was. */
export async function wrote(db: D1Database, now: number, did: string[], failed: string[], due: boolean): Promise<void> {
  const was = await roundOf(db), not = [...new Set([...failed, ...(was?.not ?? []).filter((x) => !did.includes(x))])].sort(); if (due || !was || was.not.join() !== not.join()) await db.prepare("INSERT INTO facts (k, v) VALUES ('clock', ?1) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(JSON.stringify({ at: now, not } satisfies Round)).run();
}
const roundOf = async (db: D1Database) => parsed<Round | null>(await db.prepare("SELECT v FROM facts WHERE k = 'clock'").first<string>('v'), null);

export const healthViews: Views<'chat.health'> = {
  async 'chat.health'(c) {
    const db: Env['DB'] = c.env.DB, now = +c.now, clock = await roundOf(db);
    const r = await db.batch<{ n: number }>([
      db.prepare("SELECT count(*) AS n FROM people WHERE substr(account, 1, 4) <> 'old_'"), db.prepare("SELECT coalesce(sum(n), 0) AS n FROM counts WHERE day = ?1 AND what = 'said'").bind(dayOf(now)), db.prepare('SELECT coalesce(sum(files), 0) AS n FROM room'), db.prepare('SELECT coalesce(max(words + files), 0) AS n FROM room'),
      db.prepare('SELECT count(*) AS n FROM later WHERE stuck IS NULL'), db.prepare('SELECT count(*) AS n FROM later WHERE stuck IS NOT NULL'), db.prepare('SELECT count(*) AS n FROM later WHERE stuck IS NULL AND due < ?1').bind(now - HOUR / 4), db.prepare(`SELECT count(*) AS n FROM ties WHERE told IS NULL AND substr(account, 1, 4) <> 'old_' AND substr(other, 1, 4) <> 'old_' AND "at" < ?1`).bind(now - HOUR),
    ]);
    const n = r.map((x) => x.results[0]?.n ?? 0), [people, today, files, most, waiting, stuck, late, ties] = n as [number, number, number, number, number, number, number, number], size = r[0]!.meta?.size_after ?? 0, mb = (b: number) => Math.ceil(b / MB);
    const full = size > HALF, stopped = !!clock && now - clock.at > HOUR / 2, jobs = [
      ...(clock ? [{ name: 'Chat’s clock', at: iso(clock.at), ok: !stopped && !clock.not.length && !late, ...(stopped ? { say: 'It hasn’t run for half an hour or more.' } : clock.not.length ? { say: `Not done last time: ${clock.not.join(', ')}.` } : late ? { say: 'Messages that were to go later are late.' } : {}) }] : []),
      ...(full ? [{ name: 'Chat’s database', at: iso(now), ok: false, say: `Chat’s database is ${size > HOLDS / 10 * 9 ? 'nearly' : 'half'} full.` }] : []),
    ];
    return { ok: jobs.every((j) => j.ok), numbers: [{ label: 'People', n: people }, { label: 'Messages today', n: today }, { label: 'Database, MB', n: mb(size) }, { label: 'Photos and files, MB', n: mb(files) }, { label: 'The most anyone has, MB', n: mb(most) }, { label: 'Waiting to go later', n: waiting }, { label: 'Didn’t go, and being asked about', n: stuck }, { label: 'Friendships and blocks not passed on for an hour', n: ties }], jobs };
  },
};
