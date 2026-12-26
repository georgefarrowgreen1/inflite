// How mail is, for whoever runs InFlite: numbers and times, and nobody's name, address or words. It's asked every ten
// minutes, so everything here is a quick look. What's wrong is said as a job that isn't all right, which is where the
// contract has room for words.
import type { AnswerOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import { DAY, HOUR, MIN, broke, type Env } from './env.ts';

type Health = AnswerOf<'mail.health'>;
/** D1 holds 10 GB and then takes nothing more, so there has to be time to do something about it. */
const HALF = 5e9;
export async function healthy(env: Env, now: number): Promise<Health> {
  const db = env.DB, today = iso(now).slice(0, 10), jobs: NonNullable<Health['jobs']> = [], say = (name: string, wrong: string | false, at = iso(now)) => { jobs.push({ name, at, ok: !wrong, ...(wrong ? { say: wrong } : {}) }); };
  const [[going, failed, days], incoming] = await Promise.all([db.batch<Record<string, number | string | null>>([
    // (late: due a while ago, and not handed over; or handed over here and never heard of again. One handed to live has a day)
    db.prepare("SELECT count(*) AS n, coalesce(sum(leaves <= ?1 AND (claimed IS NULL OR (claimed <= ?1 AND mailbox IN ('inflite', 'gen1')))), 0) AS late FROM messages WHERE state = 'sending'").bind(now - 15 * MIN),
    // (each account's by its own index: the sent messages of everyone, looked through for these few, would be most of the table. The index only has what isn't `received`, and has to be told so)
    db.prepare("SELECT count(*) AS n FROM accounts a CROSS JOIN messages m ON m.account = a.account AND m.state <> 'received' AND m.state = 'failed' AND m.at > ?1").bind(now - DAY),
    db.prepare('SELECT max(looked) AS day FROM accounts'),
  ]), env.MAIL.list({ prefix: 'in/' }).then((r) => r.objects.map((o) => +o.uploaded).filter((at) => at < now - 10 * MIN), (e) => { broke('health', e); return null; })]);
  const late = Number(going!.results[0]?.late), day = days!.results[0]?.day as string | null, size = Number(days!.meta.size_after);
  say('Sending mail', late === 1 ? 'A message should have gone by now, and hasn’t.' : late > 1 && `${late} messages should have gone by now, and haven’t.`);
  // (it's the day's first minutes' work, so where it stopped is where the timer did)
  if (day) say('Daily look through mail', day < today && now - Date.parse(today) > HOUR && 'The daily look through mail hasn’t run today.', `${day}T00:00:00.000Z`);
  if (!incoming) say('Keeping mail', 'Where messages are kept isn’t answering.'); else if (incoming.some((at) => at < now - HOUR)) say('Reading in new mail', 'New mail has waited over an hour to be read in.');
  if (size > HALF) say('Room for mail', 'The database for mail is over half full.');
  return { ok: jobs.every((j) => j.ok), jobs, numbers: [
    { label: 'Messages on their way out', n: Number(going!.results[0]?.n) }, { label: 'Messages that couldn’t be sent since yesterday', n: Number(failed!.results[0]?.n) },
    ...(incoming ? [{ label: 'New messages waiting to be read in', n: incoming.length }] : []), ...(size ? [{ label: 'Size of its database, in MB', n: Math.round(size / 1e6) }] : []),
  ] };
}
export const healthViews: Pick<Handlers<'mail', Env>, 'mail.health'> = { 'mail.health': (c) => healthy(c.env, +c.now) };
