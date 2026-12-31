// How InFlite itself is running: work that was given up on, what keeps going wrong, and what the checks found. It's for
// whoever runs InFlite, so it says what and when, and never whose or what they said.
import { Refused, type AnswerOf } from '@inflite/contract';
import { iso, keep, reveal, type Handlers } from '@inflite/server';
import { tell } from './notices.ts';
import { asking, broke, system, type Deps, type Env, type Job } from './types.ts';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, PAGE = '/settings/running', TAG = 'running', EVERY = 'It failed every time it was tried.';
const WHAT: Record<string, string> = { found: 'Adding what was found in a message', send: 'Sending a message from a connected mailbox', hooks: 'Telling someone’s webhooks what changed', deliver: 'Telling a webhook what changed', tell: 'Telling open screens what changed' };
/** The same, as what's wrong while it goes on. */
const WRONG: Record<string, string> = { found: 'What’s found in messages isn’t being added.', send: 'Messages from connected mailboxes aren’t being sent.', hooks: 'Webhooks aren’t being told what changed.', deliver: 'Webhooks aren’t being told what changed.', push: 'Notifications aren’t being sent.', tell: 'Open screens aren’t being told what changed.' };

/* ---- given up ---- */
/** Writes down a job nothing more will be tried with, for thirty days (./account.ts tidies). `id` is the job's own, so that the same one is only written once. */
export async function gaveUp(env: Env, d: Deps, id: string, job: Job, why: string): Promise<void> {
  // (a notification is no use by now)
  if (job?.do === 'push') return; const account = (job as { account?: string } | null)?.account ?? null;
  await env.DB.prepare('INSERT INTO given_up (id, account, what, why, job, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (id) DO NOTHING').bind(id, account, WHAT[job?.do] ?? 'Something this version doesn’t know how to do', why, await keep(env.KEEP_KEY, 'job', id, JSON.stringify(job ?? null)), d.now()).run();
}
/** Why, from the kind of refusal it was: its own words could be about someone. */
const whyOf = (e: unknown) => !(e instanceof Refused) ? EVERY : ['source_down', 'busy', 'slow_down'].includes(e.code) ? 'What it needed wasn’t answering, each time it was tried.' : e.code === 'source_signed_out' ? 'It needs whoever it’s for to sign in to a service again.' : EVERY;
/** A job that has been tried enough: it's kept for whoever runs InFlite, and they're told. */
export async function letGo(env: Env, d: Deps, id: string, job: Job, e?: unknown): Promise<void> { await gaveUp(env, d, id, job, whyOf(e)); await trouble(env, d, WRONG[job?.do] ?? 'InFlite was given something to do that this version doesn’t know.', 'live', `live.${WRONG[job?.do] ? job.do : 'unknown'}`, true).catch((x) => broke('trouble', x)); }
/** What reached the queue nothing comes back from. One that can't be written down stays there and is tried again, later each time: most are here because of the very database this writes to. */
export async function buried(batch: { messages: readonly { id: string; body: Job; attempts: number; ack(): void; retry(o?: { delaySeconds?: number }): void }[] }, env: Env, d: Deps): Promise<void> {
  for (const m of batch.messages) try { await letGo(env, d, m.id, m.body); m.ack(); } catch (e) { broke('buried', e); m.retry({ delaySeconds: Math.min(3600, 60 * 2 ** Math.min(m.attempts, 6)) }); }
}

/* ---- what keeps going wrong ---- */
/** this many, within so long, is something wrong; and it's over once it hasn't happened for an hour. More than this many in an hour are told as one */
const OFTEN = 3, SOON = 10 * MIN, SEVERAL = 5;
/** Tells whoever runs InFlite. Any account knows who that is. */
async function owner(env: Env, d: Deps, title: string, body: string) {
  const any = await env.DB.prepare('SELECT account FROM devices UNION SELECT account FROM connections LIMIT 1').first<string>('account'); if (!any) return;
  const { owner: who } = (await asking(env.IDENTITY, system(any), 'identity.reach')).body; if (who) await tell(env, d, who, { title, body, url: PAGE, tag: TAG }, { kind: 'account' });
}
/** What hasn't happened for an hour is over, and whoever was told of it is told that. */
async function quietened(env: Env, d: Deps) {
  const { results } = await env.DB.prepare("UPDATE troubles SET state = 'over' WHERE state <> 'over' AND last <= ?1 RETURNING what, told").bind(d.now() - HOUR).all<{ what: string; told: number | null }>(), told = results.filter((r) => r.told !== null);
  if (told.length) await owner(env, d, 'That has stopped going wrong', told.length === 1 ? `${told[0]!.what} It hasn’t happened for an hour.` : `${told.length} things haven’t gone wrong for an hour.`).catch((e) => broke('owner', e));
}
/** Something went wrong: `code` is the kind of thing it is, and one row counts them all. `now`: it's worth saying the first time. */
export async function trouble(env: Env, d: Deps, what: string, service: string, code: string, now = false): Promise<void> {
  const at = d.now(); await quietened(env, d);
  const r = (await env.DB.prepare(`INSERT INTO troubles (code, what, service, first, last, times, state) VALUES (?1, ?2, ?3, ?4, ?4, 1, CASE WHEN ?5 THEN 'open' ELSE 'watching' END)
    ON CONFLICT (code) DO UPDATE SET what = ?2, service = ?3, last = ?4, first = CASE WHEN state = 'over' OR state = 'watching' AND first <= ?6 THEN ?4 ELSE first END, times = CASE WHEN state = 'over' OR state = 'watching' AND first <= ?6 THEN 1 ELSE times + 1 END, told = CASE WHEN state = 'over' THEN NULL ELSE told END,
      state = CASE WHEN ?5 OR state = 'open' OR state = 'watching' AND first > ?6 AND times + 1 >= ?7 THEN 'open' ELSE 'watching' END RETURNING state, told`).bind(code, what, service, at, now ? 1 : 0, at - SOON, OFTEN).first<{ state: string; told: number | null }>())!;
  // (only the one that marks it tells: two at once tell once)
  if (r.state !== 'open' || r.told !== null || !(await env.DB.prepare('UPDATE troubles SET told = ?2 WHERE code = ?1 AND told IS NULL').bind(code, at).run()).meta.changes) return;
  const n = (await env.DB.prepare('SELECT count(*) n FROM troubles WHERE told > ?1').bind(at - HOUR).first<number>('n'))!; if (n > SEVERAL + 1) return;
  try { if (n > SEVERAL) await owner(env, d, 'Several things are failing', 'More than five have started in the last hour.'); else await owner(env, d, 'Something is going wrong', what); } catch (e) { await env.DB.prepare('UPDATE troubles SET told = NULL WHERE code = ?1').bind(code).run(); throw e; }
}

/* ---- how live is ---- */
type Health = AnswerOf<'live.health'>;
/** D1 holds 10 GB and then takes nothing more, so there has to be time to do something about it. */
const HALF = 5e9, MB = 1e6;
/** It's asked every ten minutes. What's all right or not is live itself: never what went wrong elsewhere, was given up on, or was found by a check, or one that failed would keep the next from passing. */
async function healthy(env: Env, d: Deps): Promise<Health> {
  const now = d.now(), db = env.DB; await quietened(env, d);
  const [counts, troubles, gave, checks] = await db.batch<Record<string, never>>([
    db.prepare(`SELECT (SELECT count(*) FROM devices) devices, (SELECT count(*) FROM devices WHERE failing IS NOT NULL) failing, (SELECT count(*) FROM lost WHERE at > ?1) lost, (SELECT count(*) FROM missed WHERE waits = 1) waits, (SELECT count(*) FROM connections WHERE state NOT IN ('off', 'ending')) links, (SELECT count(*) FROM connections WHERE state IN ('failing', 'signed-out')) down, (SELECT count(*) FROM hooks WHERE state <> 'off') hooks,
      (SELECT count(*) FROM (SELECT 1 FROM moves WHERE state = 'moved' AND area IN ('money', 'mail', 'chat', 'fitness') GROUP BY account, area HAVING max(coalesce(json_extract(was, '$.hushed'), json_extract(was, '$.bare'), 0)) = 0)) + (SELECT count(*) FROM moves WHERE state = 'moved' AND step = 'hush' AND coalesce(json_extract(was, '$.bare'), 0) = 0) telling`).bind(now - 30 * DAY),
    db.prepare("SELECT code, what, service, first, last, times, state FROM troubles WHERE state <> 'over' OR last > ?1 ORDER BY CASE state WHEN 'open' THEN 0 WHEN 'watching' THEN 1 ELSE 2 END, last DESC LIMIT 50").bind(now - 7 * DAY),
    db.prepare('SELECT id, what, why, at FROM given_up WHERE at > ?1 ORDER BY at DESC LIMIT 50').bind(now - 30 * DAY),
    // (the last day's, and the last release's however long ago)
    db.prepare("SELECT at, by, ok, version, say FROM checks WHERE at > ?1 OR id = (SELECT max(id) FROM checks WHERE by = 'release') ORDER BY at DESC, id DESC LIMIT 200").bind(now - DAY),
  ]) as unknown as [D1Result<Record<'devices' | 'failing' | 'lost' | 'waits' | 'links' | 'down' | 'hooks' | 'telling', number>>, D1Result<Omit<Health['troubles'][number], 'first' | 'last'> & { first: number; last: number }>, D1Result<Omit<Health['gave'][number], 'at'> & { at: number }>, D1Result<{ at: number; by: Health['checks'][number]['by']; ok: number; version: string | null; say: string | null }>];
  const n = counts.results[0]!, size = Number(counts.meta.size_after ?? 0), jobs: NonNullable<Health['jobs']> = size > HALF ? [{ name: 'Room for connections and notifications', at: iso(now), ok: false, say: 'The database for connections and notifications is over half full.' }] : [];
  return {
    ok: !jobs.length, jobs, telling: n.telling, numbers: [
      { label: 'Devices that are notified', n: n.devices }, { label: 'Devices that notifications aren’t getting to', n: n.failing }, { label: 'Devices that stopped by themselves in the last month', n: n.lost }, { label: 'Notifications waiting for quiet hours or a ride to end', n: n.waits },
      { label: 'Connections', n: n.links }, { label: 'Connections that aren’t working', n: n.down }, { label: 'Webhooks', n: n.hooks }, ...(size ? [{ label: 'Size of its database, in MB', n: Math.round(size / MB) }] : []),
    ],
    troubles: troubles.results.map((t) => ({ ...t, first: iso(t.first), last: iso(t.last) })), gave: gave.results.map((g) => ({ ...g, at: iso(g.at) })),
    checks: checks.results.map(({ at, by, ok, version, say }) => ({ at: iso(at), by, ok: !!ok, ...version === null ? {} : { version }, ...say === null ? {} : { say } })),
  };
}
const done = { ok: true } as const;
export const runningViews = (d: Deps): Pick<Handlers<'live', Env>, 'owner.retry' | 'owner.drop' | 'trouble.note' | 'check.note' | 'live.health'> => ({
  'owner.retry': async (c) => {
    const db = c.env.DB, row = await db.prepare('SELECT id, job FROM given_up WHERE id = ?1').bind(c.params.id).first<{ id: string; job: string }>(); if (!row) throw new Refused('not_found', 'That isn’t waiting any more.');
    let job: Job | null = null; try { job = JSON.parse(await reveal(c.env.KEEP_KEY, 'job', row.id, row.job)) as Job | null; } catch (e) { broke('retry', e); }
    if (!job) throw new Refused('cannot', 'What this was can’t be read any more, so it can’t be tried again. Let it go.');
    // (on the queue before it's off the list: pressed twice at once it's done twice, which every job allows, and it's never lost)
    await c.env.JOBS.send(job); await db.prepare('DELETE FROM given_up WHERE id = ?1').bind(row.id).run(); return done;
  },
  'owner.drop': async (c) => { if (!(await c.env.DB.prepare('DELETE FROM given_up WHERE id = ?1').bind(c.params.id).run()).meta.changes) throw new Refused('not_found', 'That isn’t waiting any more.'); return done; },
  'trouble.note': async (c) => { await trouble(c.env, d, c.body.what, c.body.service, c.body.code); return done; },
  'check.note': async (c) => {
    const { ok, say, version } = c.body, now = d.now(), db = c.env.DB;
    await db.batch([db.prepare("INSERT INTO checks (at, by, ok, version, say) VALUES (?1, 'itself', ?2, ?3, ?4)").bind(now, ok ? 1 : 0, version ?? null, say ?? null), db.prepare("DELETE FROM checks WHERE at < ?1 AND by = 'itself'").bind(now - 7 * DAY), db.prepare("DELETE FROM troubles WHERE state = 'over' AND last < ?1").bind(now - 30 * DAY)]);
    if (!ok) await trouble(c.env, d, say ?? 'InFlite looked at itself, and something wasn’t right.', 'web', 'check.failed', true); return done;
  },
  'live.health': (c) => healthy(c.env, d),
});
