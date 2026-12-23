// What the first generation left unsent on someone's device: sent on to it as them, and how that went on each device, in
// numbers. And which of our addresses someone is sent back to by a service they've signed in to.
import type { AnswerOf, LeftThing } from '@inflite/contract';
import { gen1Fetch, type Handlers } from '@inflite/server';
import { broke, inside, type Deps, type Env } from './types.ts';

const HERE = 'https://2.inflite.ai';
/** The address they left from, when it's one of ours; otherwise the one there's always been. What asked is only ever compared, never believed. */
export function homeOf(env: Pick<Env, 'ORIGIN' | 'ORIGINS'>, origin: string): string { return (env.ORIGINS ?? '').split(',').some((o) => o.trim() === origin && origin !== '') ? origin : env.ORIGIN ?? HERE; }

type Done = AnswerOf<'left.send'>['done'][number];
const AT = '/api/account/today/';
/** One thing, asked just as the first InFlite's own page would have: it knows a save it has had by what it said, field for field in this order. Nothing in it is read or changed here. */
function askOf(t: LeftThing): [path: string, method: string, body: Record<string, unknown>] {
  if (t.as === 'record') return ['organise/record', 'PUT', { kind: t.kind, id: t.id, version: t.version ?? 0, operationId: t.key, value: t.value, deleted: t.deleted }];
  return t.make ? ['system/actions', 'POST', { ...t.body, operationId: t.key }] : ['system/action', 'PATCH', { ...t.body, id: t.action, version: t.version, operationId: t.key }];
}
/** How long to go on starting new ones (a device stops waiting for its answer after thirty seconds), and how much earlier than now a save was made for it to have been there already. */
const LONG = 15e3, BEFORE = 2000;
type Went = Omit<Done, 'key'> & { /** it isn't answering anyone, so nothing more is asked of it now */ over?: true };
async function sent(env: Env, d: Deps, actor: Parameters<typeof gen1Fetch>[1], t: LeftThing): Promise<Went> {
  const [path, method, body] = askOf(t), from = d.now(); let status: number, b: { error?: unknown; record?: { updatedAt?: number }; action?: { updatedAt?: number } } | null;
  try { const r = await gen1Fetch(env, actor, 'account', AT + path, { method, body: JSON.stringify(body) }); status = r.status; b = await r.json(); } catch { return { state: 'later', over: true }; }
  const made = b?.record ?? b?.action; if (status === 200 && made) return { state: (made.updatedAt ?? from) < from - BEFORE ? 'had' : 'sent' };
  // (one it broke on may be the only one it breaks on. Signed out, told to wait, or an outage page: that's about all of them)
  if (status === 500) return { state: 'later' }; if (typeof b?.error !== 'string' || !b.error || status < 400 || status > 499 || [401, 403, 408, 425, 429].includes(status)) return { state: 'later', over: true };
  if (status === 409 && t.as === 'record') { const same = await already(env, actor, t); if (same !== false) return same ? { state: 'had' } : { state: 'later' }; }
  return { state: status === 409 ? 'clash' : 'refused', say: b.error.slice(0, 300) };
}
/** Whether what's there says the very same: it may have come from here already under another name, when someone goes back to the first InFlite, whose page sends its own, and
 *  comes here again. Null when it doesn't say. */
async function already(env: Env, actor: Parameters<typeof gen1Fetch>[1], t: Extract<LeftThing, { as: 'record' }>): Promise<boolean | null> {
  try {
    const r = await gen1Fetch(env, actor, 'account', `${AT}organise/record?${new URLSearchParams({ kind: t.kind, id: t.id })}`); if (r.status === 404) return t.deleted; if (!r.ok) return r.status > 499 || [401, 403, 408, 425, 429].includes(r.status) ? null : false;
    const { id: _i, kind: _k, version: _v, deleted: _d, createdAt: _c, updatedAt: _u, linkedLabels: _l, ...has } = (await r.json() as { record: Record<string, unknown> }).record; return !t.deleted && plain(has) === plain(t.value);
  } catch { return null; }
}
/** The same however it's written: its fields in any order, no space round its words, and nothing for what's empty. */
const plain = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => typeof x === 'string' ? x.trim() || undefined : Array.isArray(x) ? x.length ? x : undefined : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x ?? undefined) ?? '';
/** Where what was sent is read from, so that it comes here too. */
const readFrom = (t: LeftThing) => `sync:gen1-${t.as === 'record' ? t.kind : 'reminders'}` as const;

export const leftViews = (d: Deps): Pick<Handlers<'live', Env>, 'left.send' | 'left.seen'> => ({
  /** One at a time and in their order, as one may be a change to another, or link to it: whatever names one that has to wait waits with it. */
  'left.send': async (c) => {
    const began = d.now(), done: Done[] = [], waiting: string[] = [], from = new Set<ReturnType<typeof readFrom>>(); let over = !c.actor.gen1;
    for (const t of c.body.things) {
      const whole = JSON.stringify(t); let w: Went = { state: 'later' };
      if (!over && d.now() - began < LONG && !waiting.some((id) => whole.includes(id))) w = await sent(c.env, d, c.actor, t);
      if (w.over) over = true; if (w.state === 'later') { const id = t.as === 'record' ? t.id : t.action; if (id) waiting.push(id); } if (w.state === 'sent' || w.state === 'had') from.add(readFrom(t));
      done.push({ key: t.key, state: w.state, ...w.say ? { say: w.say } : {} });
    }
    // (what's there is there, whatever happens to this: it's read again within the hour)
    for (const name of from) await inside(c.env, c.mine, 'nudge', name).catch((e: unknown) => broke('left', e));
    return { done };
  },
  /** Anything a device found and doesn't account for is still waiting, whatever it says. */
  'left.seen': async (c) => {
    const { found, sent, kept, waiting } = c.body;
    await c.env.DB.prepare(`INSERT INTO left_devices (account, device, found, sent, kept, waiting, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
      ON CONFLICT (account, device) DO UPDATE SET found = excluded.found, sent = excluded.sent, kept = excluded.kept, waiting = excluded.waiting, at = excluded.at`).bind(c.mine, c.params.device, found, sent, kept, Math.max(waiting, found - sent - kept), d.now()).run();
    return { ok: true };
  },
});
