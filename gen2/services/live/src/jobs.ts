// The queue: work that may fail and is worth another go. Each job is tried by itself, so one that can't be done never
// holds up its neighbours; a try that fails waits longer each time, and after enough of them it's written down as given up on.
import { Refused, TryLater, type FoundJob } from '@inflite/contract';
import { newId } from '@inflite/server';
import { apply } from './apply.ts';
import { cross } from './cross.ts';
import * as hooks from './hooks.ts';
import { stillTheirs } from './may-mail.ts';
import { arrive } from './notices.ts';
import { letGo } from './running.ts';
import { stop } from './stop.ts';
import { tellAll } from './tell.ts';
import { AWAY, actorOf, asking, backoff, broke, inside, isAway, system, type Deps, type Env, type Job } from './types.ts';

const TRIES = 8;
interface Letter { id?: string; body: Job; attempts: number; ack(): void; retry(o?: { delaySeconds?: number }): void }
async function found(env: Env, d: Deps, all: FoundJob) {
  const actor = await actorOf(env, all.account, 'connector'); if (!actor) return; const j = await stillTheirs(env, all);
  const r = await apply(env, { connector: 'mail', actor, items: j.items, gone: j.gone });
  await tellAll(env, [...r.touched, ...j.touched ?? []], j.tell ?? [], { now: d.now(), received: j.received?.length ? { [j.account]: j.received } : undefined });
  if (r.added + r.changed) await inside(env, j.account, 'nudge', 'rules');
}
/** Events that people were asked to by email, and that have changed since: mail tells each of them, as whoever asked would. */
async function asked(env: Env, last: boolean) {
  if (!env.MAIL) return; const { items } = (await asking(env.CORE, system('acc_live'), 'asked.due')).body, by = new Map<string, typeof items>(); for (const i of items) by.set(i.account, [...by.get(i.account) ?? [], i]);
  for (const [account, all] of by) {
    // (one person's that can't be told holds up nobody else's)
    try { const { touched, tell } = await asking(env.MAIL, system(account), 'mail.moved', { body: { items: all.map(({ account: _, due: __, ...i }) => i) } }); await asking(env.CORE, system('acc_live'), 'asked.told', { body: { items: all.map((i) => ({ id: i.id, due: i.due })) } }); await tellAll(env, touched, tell); }
    catch (e) { broke('asked', e); if (last) throw e; }
  }
}
async function one(env: Env, d: Deps, j: Job, last: boolean) {
  switch (j.do) {
    case 'found': return found(env, d, j);
    case 'asked': return asked(env, last);
    case 'send': return inside(env, j.account, 'mailOut', j.mailbox, j.id, last);
    case 'mark': return inside(env, j.account, 'mailMark', j.mailbox, last);
    case 'stop': return stop(env, d, j, last);
    case 'cross': return cross(env, d, j, last);
    case 'hooks': return hooks.look(env, d, j.account, j.received);
    case 'deliver': { const again = await hooks.deliver(env, d, j); if (again !== null) await env.JOBS.send({ ...j, tries: j.tries + 1 }, { delaySeconds: again }); return; }
    case 'push': return arrive(env, d, j);
    // (told or counted twice does no harm: a device looks once more)
    case 'tell': if (j.account && j.notes) await inside(env, j.account, 'tell', j.notes); if (j.touched) await tellAll(env, j.touched, [], { now: d.now(), again: true }); return;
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
      const again = () => m.retry({ delaySeconds: Math.min(43200, Math.max(later, backoff(m.attempts, d.random(), 10, j?.do === 'cross' && isAway(e) ? AWAY : 3600))) }); if (m.attempts < TRIES) return again();
      // (one that can't even be written down goes on, to the queue that's for those: ./running.ts, `buried`)
      try { broke(`job:${j?.do}`, { name: 'given up' }); await letGo(env, d, m.id ?? newId('job'), j, e); m.ack(); } catch (x) { broke('given up', x); again(); }
    }
  }));
}
