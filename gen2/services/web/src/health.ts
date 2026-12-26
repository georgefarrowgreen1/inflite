// One public question: is each part of InFlite working? States and a version, where people should be, and nothing of anyone's. The status page asks it.
import { routes, type AnswerOf } from '@inflite/contract';
import { iso } from '@inflite/server';
import { callOf, itself, serviceOf, within } from './calls.ts';
import type { Env, Special, World } from './env.ts';
import { movedTo } from './old.ts';
import { RELEASE } from './openapi.ts';

type Health = AnswerOf<'health'>; type Id = Health['parts'][number]['id'];
/** How long each has, asked all at once; past what it's slow; and how long one answer does for everybody, so that asking can't lean on the databases. */
const MOST = 4000, SLOW = 1500, KEPT = 20e3, MIN = 60e3;
const PARTS = [['signin', 'identity.health'], ['day', 'core.health'], ['mail', 'mail.health'], ['chat', 'chat.health'], ['live', 'live.health'], ['routes', 'routes.health']] as const satisfies readonly [Exclude<Id, 'jobs'>, string][];
/** What a service says of itself that means it isn't working for people: what it stands on isn't answering. The rest of what it says is for
 *  the owner's page: that something's nearly full, or that one message is late, which with few people here would be about somebody. */
export const STOPS: ReadonlySet<string> = new Set(['Keeping files', 'Keeping mail', 'Planning routes']);
/** A job that isn't well and last ran this long ago has missed its time. (Each service knows its own: what's wrong just now is dated now) */
const MISSED = 15 * MIN;

/** One part, and its jobs, if it could say. */
async function part(w: World, id: Exclude<Id, 'jobs'>, n: typeof PARTS[number][1]): Promise<{ id: Id; state: 'ok' | 'slow' | 'down'; late: boolean | null; /** when inflite.ai came here, as identity has it */ moved?: string }> {
  const from = Date.now();
  try {
    const { service, output } = routes[n], r = await within(serviceOf(w.env, service).call(callOf(w, n, itself('acc_inflite'), {})), MOST), h = r.ok ? output.safeParse(r.body) : null; if (!h?.success) return { id, state: 'down', late: null };
    const bad = (h.data.jobs ?? []).filter((j) => !j.ok), now = Date.now(); return { id, state: bad.some((j) => STOPS.has(j.name)) ? 'down' : now - from > SLOW ? 'slow' : 'ok', late: bad.some((j) => now - Date.parse(j.at) > MISSED), ...('moved' in h.data && typeof h.data.moved === 'string' ? { moved: h.data.moved } : {}) };
  } catch { return { id, state: 'down', late: null }; }
}
async function look(w: World): Promise<Health> {
  const all = await Promise.all(PARTS.map(([id, n]) => part(w, id, n))), lives = await movedTo(w.env, all[0]!.moved);
  // (none that could say is no better than one that's late)
  return { at: iso(Date.now()), version: RELEASE, parts: [...all.map(({ id, state }) => ({ id, state })), { id: 'jobs', state: all.some((p) => p.late) || all.every((p) => p.late === null) ? 'down' : 'ok' }], lives };
}
const kept = new WeakMap<Env, { till: number; is: Promise<Health> }>();
/** However many ask, the services are asked once. Whoever's asking for the rest finishes though they've gone; and if theirs still never comes, this one asks for itself. */
async function now(w: World): Promise<Health> {
  const had = kept.get(w.env); if (had && Date.now() < had.till) return within(had.is, MOST + 1000).catch(() => look(w));
  const mine = { till: Date.now() + KEPT, is: look(w) }; kept.set(w.env, mine); w.wait(mine.is); return mine.is;
}
export const health: Special = { health: now };
