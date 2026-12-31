// Something changed: who should know, and how each is told. Streams first and straight away, through each account's
// object; webhooks and notifications go on the queue, where a try that fails is tried again. So does telling a stream,
// when it couldn't be done straight away: what a device goes on showing rests on hearing of every change.
import { TryLater, type LiveNote, type Touched } from '@inflite/contract';
import { marks, chunks } from '@inflite/server';
import { asking, broke, inside, system, type Env, type Job, type Tell } from './types.ts';

const KINDS = ['items', 'mail', 'connections', 'account', 'chat', 'photos', 'fitness', 'astra', 'gone'];
export async function enqueue(env: Env, jobs: { body: Job; delaySeconds?: number }[]) { for (const part of chunks(jobs, 50)) await env.JOBS.sendBatch(part); }
/** What each account's streams should say, and what's still to be told, as nobody could say who's in its space. Who is in one is asked every time: someone just removed hears nothing. */
async function notesFor(env: Env, touched: Touched[]): Promise<{ to: Map<string, LiveNote[]>; missed: Touched[] }> {
  const to = new Map<string, LiveNote[]>(), missed: Touched[] = [];
  await Promise.all(touched.map(async (t) => {
    const kind = (KINDS.includes(t.kind ?? 'items') ? t.kind ?? 'items' : 'items') as NonNullable<Touched['kind']>, shared = t.space.startsWith('spc_'); let all = [t.space];
    if (shared) { try { all = (await asking(env.CORE, system('acc_live'), 'spaces.accounts', { params: { id: t.space } })).body.accounts; } catch (e) { broke('tell:space', e); all = []; if (!t.soon) missed.push(t); } }
    // (someone's typing: nothing has changed, so it's only said to whoever's looking. They know it of themselves)
    const { soon } = t;
    for (const a of all) { if (!a.startsWith('acc_') || a === soon?.who) continue; let had = to.get(a); if (!had) to.set(a, had = []); had.push(soon ? { t: 'typing', chat: soon.chat, who: soon.who, on: soon.typing } : { t: 'changed', kind, space: shared ? t.space : 'me', ...t.seq !== undefined && { seq: t.seq } }); }
  }));
  return { to, missed };
}
/** `here` is the account whose own object is asking: it tells its streams itself. `again`: it's the queue, which waits longer each time by itself, so a space that still can't be asked about is thrown. */
export async function tellAll(env: Env, touched: Touched[], tell: Tell[] = [], o: { here?: { account: string; send(notes: LiveNote[]): void }; received?: Record<string, string[]>; now?: number; again?: boolean } = {}): Promise<void> {
  const { to, missed } = await notesFor(env, touched), accounts = [...to.keys()]; if (o.again && missed.length) throw new TryLater(0, 'who’s in a space couldn’t be asked');
  // (each by itself, so that one that goes on failing holds up no other)
  const later: Job[] = missed.map((t) => ({ do: 'tell', touched: [t] }));
  await Promise.all(accounts.map((a) => a === o.here?.account ? o.here.send(to.get(a)!) : inside(env, a, 'tell', to.get(a)!).catch((e) => {
    // (that someone was typing isn't worth saying late)
    broke('tell', e); const notes = to.get(a)!.filter((n) => n.t === 'changed'); if (notes.length) later.push({ do: 'tell', account: a, notes });
  })));
  // (before anything else is put there: if this can't be, whoever's asking is told, and may ask it all again without anyone being notified twice)
  await enqueue(env, later.map((body) => ({ body })));
  const jobs: Job[] = tell.map(({ account, ...note }) => ({ do: 'push', account, note, at: o.now ?? Date.now() }));
  const changed = accounts.filter((a) => to.get(a)!.some((n) => n.t === 'changed' && n.kind === 'items') || o.received?.[a]?.length);
  for (const some of chunks(changed)) { const { results } = await env.DB.prepare(`SELECT DISTINCT account FROM hooks WHERE state != 'off' AND account IN (${marks(some.length)})`).bind(...some).all<{ account: string }>(); for (const r of results) jobs.push({ do: 'hooks', account: r.account, received: o.received?.[r.account] }); }
  await enqueue(env, jobs.map((body) => ({ body })));
}
