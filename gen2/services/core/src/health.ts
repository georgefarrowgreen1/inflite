// How core is, for whoever runs InFlite: numbers and times, and nothing of anyone's. It's asked every ten minutes, so
// everything here is a quick look. What's wrong is said as a job that isn't all right, which is where the contract has
// room for words.
import type { AnswerOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import { broke, type Env } from './env.ts';
import { FOR_GOOGLE } from './stored.ts';

type Health = AnswerOf<'core.health'>;
/** D1 holds 10 GB and then takes nothing more, so there has to be time to do something about it. */
const DAY = 864e5, HALF = 5e9, MB = 1e6;
export async function healthy(env: Env, now: number): Promise<Health> {
  const db = env.DB, jobs: NonNullable<Health['jobs']> = [], wrong = (name: string, say: string) => { jobs.push({ name, at: iso(now), ok: false, say }); };
  const [[made, files, cleared, up, out, stuck], store] = await Promise.all([db.batch<Record<string, number | null>>([
    // (the number the next one's after: counting them would read every one there is)
    db.prepare('SELECT max(n) AS n FROM items'),
    db.prepare('SELECT count(*) AS n, sum(CASE WHEN place IS NULL THEN size END) AS size FROM stored WHERE gone IS NULL'),
    // (deleted, and kept for a day in case; anyone's tidying clears them all, so a week means that none of it can)
    db.prepare(`SELECT count(*) AS n FROM stored WHERE gone < ?1 AND NOT ${FOR_GOOGLE}`).bind(now - 7 * DAY),
    db.prepare('SELECT count(*) AS n FROM uploads'),
    db.prepare('SELECT count(*) AS n, sum(at < ?1) AS old FROM outbox').bind(now - DAY),
    db.prepare("SELECT count(*) AS n FROM carried WHERE state = 'stuck'"),
  ]), (async () => env.FILES.head('health'))().then(() => true, (e) => { broke('health', e); return false; })]);
  const n = (r: typeof made, k = 'n') => Number(r!.results[0]?.[k] ?? 0), size = Number(made!.meta.size_after);
  if (!store) wrong('Keeping files', 'Where files are kept isn’t answering.');
  if (n(cleared)) wrong('Clearing deleted files', 'Some deleted files should have been cleared days ago.');
  if (size > HALF) wrong('Room for items', 'The database for items is over half full.');
  return { ok: !jobs.length, jobs, numbers: [
    { label: 'Things added so far', n: n(made) }, { label: 'Files', n: n(files) }, { label: 'Size of the files, in MB', n: Math.round(n(files, 'size') / MB) }, { label: 'Files part way up', n: n(up) },
    { label: 'Changes on their way to where they came from', n: n(out) }, { label: 'Changes that have waited over a day to go there', n: n(out, 'old') }, { label: 'Things that couldn’t be copied from the older InFlite', n: n(stuck) },
    ...(size ? [{ label: 'Size of its database, in MB', n: Math.round(size / MB) }] : []),
  ] };
}
export const healthViews: Pick<Handlers<'core', Env>, 'core.health'> = { 'core.health': (c) => healthy(c.env, +c.now) };
