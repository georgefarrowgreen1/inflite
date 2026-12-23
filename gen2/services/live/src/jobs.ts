// The queue: work that may fail and is worth another go. Each job is tried by itself, so one that can't be done never
// holds up its neighbours; a try that fails waits longer each time, and after enough of them it's let go.
import { Refused, TryLater, type FoundJob } from '@inflite/contract';
import { apply } from './apply.ts';
import { cross } from './cross.ts';
import * as hooks from './hooks.ts';
import { notify } from './push.ts';
import { stop } from './stop.ts';
import { enqueue, tellAll } from './tell.ts';
import { actorOf, backoff, broke, inside, type Deps, type Env, type Job } from './types.ts';

const TRIES = 8;
interface Letter { body: Job; attempts: number; ack(): void; retry(o?: { delaySeconds?: number }): void }
async function found(env: Env, d: Deps, j: FoundJob) {
  const actor = await actorOf(env, j.account, 'connector'); if (!actor) return;
  const r = await apply(env, { connector: 'mail', actor, items: j.items, gone: j.gone });
  await tellAll(env, [...r.touched, ...j.touched ?? []], j.tell ?? [], { now: d.now(), received: j.received?.length ? { [j.account]: j.received } : undefined });
  if (r.added + r.changed) await inside(env, j.account, 'nudge', 'rules');
}
async function one(env: Env, d: Deps, j: Job, last: boolean) {
  switch (j.do) {
    case 'found': return found(env, d, j);
    case 'send': return inside(env, j.account, 'mailOut', j.mailbox, j.id, last);
    case 'mark': return inside(env, j.account, 'mailMark', j.mailbox, last);
    case 'stop': return stop(env, d, j, last);
    case 'cross': return cross(env, d, j, last);
    case 'hooks': return hooks.look(env, d, j.account, j.received);
    case 'deliver': { const again = await hooks.deliver(env, d, j); if (again !== null) await env.JOBS.send({ ...j, tries: j.tries + 1 }, { delaySeconds: again }); return; }
    case 'push': {
      // (a reminder from yesterday is no use to anyone)
      if (d.now() - j.at > 864e5) return; const tries = (j.tries ?? 0) + 1, { again } = await notify(env, d, j.account, j.note, j.at, j.only);
      if (tries < 5) for (const a of again) await enqueue(env, [{ body: { ...j, tries, only: a.hash }, delaySeconds: Math.max(a.seconds, backoff(tries, d.random(), 30)) }]); return;
    }
    default: broke('job', { name: 'unknown job' });
  }
}
export async function work(batch: { messages: readonly Letter[] }, env: Env, d: Deps): Promise<void> {
  // (many changes at once to one account need looking at once)
  const looked = new Set<string>();
  await Promise.all(batch.messages.map(async (m) => {
    const j = m.body; if (j?.do === 'hooks' && !j.received?.length) { if (looked.has(j.account)) return m.ack(); looked.add(j.account); }
    try { await one(env, d, j, m.attempts >= TRIES); m.ack(); } catch (e) {
      const later = e instanceof TryLater ? e.seconds : e instanceof Refused ? e.extra.retry ?? 0 : 0; if (!(e instanceof Refused) && !(e instanceof TryLater)) broke(`job:${j?.do}`, e);
      if (m.attempts >= TRIES) { broke(`job:${j?.do}`, { name: 'given up' }); m.ack(); } else m.retry({ delaySeconds: Math.min(43200, Math.max(later, backoff(m.attempts, d.random(), 10, 3600))) });
    }
  }));
}
