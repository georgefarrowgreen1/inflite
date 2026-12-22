// How InFlite itself is running: work that was given up on, what keeps going wrong, and what the checks found. It's for
// whoever runs InFlite, so it says what and when, and never whose or what they said.
import { keep, notYet, type Handlers } from '@inflite/server';
import { broke, type Deps, type Env, type Job } from './types.ts';

const WHAT: Record<string, string> = { found: 'Adding what was found in a message', send: 'Sending a message from a connected mailbox', hooks: 'Telling someone’s webhooks what changed', deliver: 'Telling a webhook what changed' };
/** Writes down a job nothing more will be tried with, for thirty days (./account.ts tidies). `id` is the job's own, so that the same one is only written once. */
export async function gaveUp(env: Env, d: Deps, id: string, job: Job, why: string): Promise<void> {
  // (a notification is no use by now)
  if (job?.do === 'push') return; const account = (job as { account?: string } | null)?.account ?? null;
  await env.DB.prepare('INSERT INTO given_up (id, account, what, why, job, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (id) DO NOTHING').bind(id, account, WHAT[job?.do] ?? 'Something this version doesn’t know how to do', why, await keep(env.KEEP_KEY, 'job', id, JSON.stringify(job ?? null)), d.now()).run();
}
/** What reached the queue nothing comes back from. One that can't be written down stays there and is tried again, later each time: most are here because of the very database this writes to. */
export async function buried(batch: { messages: readonly { id: string; body: Job; attempts: number; ack(): void; retry(o?: { delaySeconds?: number }): void }[] }, env: Env, d: Deps): Promise<void> {
  for (const m of batch.messages) try { await gaveUp(env, d, m.id, m.body, 'It failed every time it was tried.'); m.ack(); } catch (e) { broke('buried', e); m.retry({ delaySeconds: Math.min(3600, 60 * 2 ** Math.min(m.attempts, 6)) }); }
}
/** Something went wrong: `code` is the kind of thing it is, and one row counts them all. */
export async function trouble(_env: Env, _d: Deps, _what: string, _service: string, _code: string): Promise<void> { /* 2.1's notices */ }

export const runningViews = (_d: Deps): Pick<Handlers<'live', Env>, 'owner.retry' | 'owner.drop' | 'trouble.note' | 'check.note' | 'live.health'> => ({ 'owner.retry': notYet, 'owner.drop': notYet, 'trouble.note': notYet, 'check.note': notYet, 'live.health': notYet });
