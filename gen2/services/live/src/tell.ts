// Something changed: who should know, and how each is told. Streams first and straight away, through each account's
// object; webhooks and notifications go on the queue, where a try that fails is tried again.
import type { LiveNote, Touched } from '@inflite/contract';
import { marks, chunks } from '@inflite/server';
import { asking, broke, inside, system, type Env, type Job, type Tell } from './types.ts';

const KINDS = ['items', 'mail', 'connections', 'account', 'chat', 'photos', 'fitness', 'astra'];
export async function enqueue(env: Env, jobs: { body: Job; delaySeconds?: number }[]) { for (const part of chunks(jobs, 50)) await env.JOBS.sendBatch(part); }
/** What each account's streams should say. Who is in a space is asked every time: someone just removed hears nothing. */
export async function notesFor(env: Env, touched: Touched[]): Promise<Map<string, LiveNote[]>> {
  const to = new Map<string, LiveNote[]>();
  await Promise.all(touched.map(async (t) => {
    const kind = (KINDS.includes(t.kind ?? 'items') ? t.kind ?? 'items' : 'items') as NonNullable<Touched['kind']>, shared = t.space.startsWith('spc_'); let all = [t.space];
    if (shared) { try { all = (await asking(env.CORE, system('acc_live'), 'spaces.accounts', { params: { id: t.space } })).body.accounts; } catch (e) { broke('tell:space', e); all = []; } }
    // (someone's typing: nothing has changed, so it's only said to whoever's looking. They know it of themselves)
    const { soon } = t;
    for (const a of all) { if (!a.startsWith('acc_') || a === soon?.who) continue; let had = to.get(a); if (!had) to.set(a, had = []); had.push(soon ? { t: 'typing', chat: soon.chat, who: soon.who, on: soon.typing } : { t: 'changed', kind, space: shared ? t.space : 'me', ...t.seq !== undefined && { seq: t.seq } }); }
  }));
  return to;
}
/** `here` is the account whose own object is asking: it tells its streams itself. */
export async function tellAll(env: Env, touched: Touched[], tell: Tell[] = [], o: { here?: { account: string; send(notes: LiveNote[]): void }; received?: Record<string, string[]>; now?: number } = {}): Promise<void> {
  const to = await notesFor(env, touched), accounts = [...to.keys()];
  await Promise.all(accounts.map((a) => a === o.here?.account ? o.here.send(to.get(a)!) : inside(env, a, 'tell', to.get(a)!).catch((e) => broke('tell', e))));
  const jobs: Job[] = tell.map(({ account, ...note }) => ({ do: 'push', account, note, at: o.now ?? Date.now() }));
  const changed = accounts.filter((a) => to.get(a)!.some((n) => n.t === 'changed' && n.kind === 'items') || o.received?.[a]?.length);
  for (const some of chunks(changed)) { const { results } = await env.DB.prepare(`SELECT DISTINCT account FROM hooks WHERE state != 'off' AND account IN (${marks(some.length)})`).bind(...some).all<{ account: string }>(); for (const r of results) jobs.push({ do: 'hooks', account: r.account, received: o.received?.[r.account] }); }
  await enqueue(env, jobs.map((body) => ({ body })));
}
