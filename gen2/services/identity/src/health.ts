// How identity is, for whoever runs InFlite: numbers and times, and nobody's name. And their word that older accounts,
// too many at once to believe, really have gone. It's asked every ten minutes, so everything here is a quick look.
import type { AnswerOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import { DAY, HOUR, type Env } from './env.ts';
import { agree, MISSED, unsure } from './sweep.ts';

type Health = AnswerOf<'identity.health'>;
/** D1 holds 10 GB and then takes nothing more, so there has to be time to do something about it. */
const HALF = 5e9, MB = 1e6;
export async function healthy(env: Env, now: number): Promise<Health> {
  const db = env.DB, jobs: NonNullable<Health['jobs']> = [], [r, missing] = await Promise.all([db.prepare(`SELECT (SELECT at FROM ran WHERE what = 'sweep') AS swept, (SELECT at FROM settings WHERE k = 'moved_at') AS moved, COUNT(*) AS accounts, COUNT(leaves) AS leaving, COALESCE(SUM(gone < ?1), 0) AS stuck,
    (SELECT COUNT(*) FROM invites WHERE used IS NULL AND expires > ?2) AS invites, (SELECT COUNT(*) FROM reports WHERE state = 'open') AS reports, (SELECT COUNT(*) FROM owed) AS owed, (SELECT COUNT(*) FROM owed WHERE at < ?3) AS late FROM accounts`).bind(now - 36 * HOUR, now, now - 2 * DAY).all<Record<'accounts' | 'leaving' | 'stuck' | 'invites' | 'reports' | 'owed' | 'late', number> & Record<'swept' | 'moved', number | null>>(), unsure(db)]);
  const n = r.results[0]!, size = Number(r.meta.size_after ?? 0);
  // (until the first night there's nothing to say of it)
  if (n.swept !== null) { const ok = n.swept >= now - MISSED; jobs.push({ name: 'Daily tidy', at: iso(n.swept), ok, ...(ok ? {} : { say: 'The daily tidy has missed a night. Nobody who’s asked to leave goes until it runs.' }) }); }
  if (n.stuck) jobs.push({ name: 'Removing those who’ve left', at: iso(now), ok: false, say: 'Someone whose time was up hasn’t been removed everywhere. It’s tried again each night.' });
  if (size > HALF) jobs.push({ name: 'Room for accounts', at: iso(now), ok: false, say: 'The database for accounts is over half full.' });
  return { ok: jobs.every((j) => j.ok), jobs, unsure: missing, ...(n.moved === null ? {} : { moved: iso(n.moved) }), numbers: [
    { label: 'Accounts', n: n.accounts }, { label: 'Accounts waiting to be deleted', n: n.leaving }, { label: 'Invitations nobody has used yet', n: n.invites }, { label: 'Reports to look at', n: n.reports },
    { label: 'Things the older InFlite is still to be told', n: n.owed }, { label: 'Things it has been waiting over two days to be told', n: n.late }, ...(size ? [{ label: 'Size of its database, in MB', n: Math.round(size / MB) }] : []),
  ] };
}
export const health: Pick<Handlers<'identity', Env>, 'identity.health' | 'older.agree'> = { 'identity.health': (c) => healthy(c.env, c.now.getTime()),
  async 'older.agree'(c) { await agree(c.env, c.body.n, c.now.getTime()); c.touch(c.actor.account, 'account'); return { ok: true as const }; },
};
