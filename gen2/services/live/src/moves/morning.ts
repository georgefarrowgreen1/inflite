// The morning summary, brought here from the first generation by a tap: Today's, Weather's and Fitness's go quiet there
// together, since turning off Today's alone starts the other two. Wherever it's stopped, one still comes: ours is on
// before theirs is asked to stop, and theirs is on again before ours goes back. Where the diary has to come (./must.ts)
// it comes by itself (`over`), and the other way about, as there must never be two: theirs is known to be off first.
import { Refused, type Actor } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import { gen1Json } from '@inflite/server';
import { nextAt } from '../clock.ts';
import { morningThere, quietOlder, wakeOlder } from '../hush.ts';
import { lay, rowIn, wasOf, writeRow, type Was } from '../moving.ts';
import { asking, broke, inside, system, type Deps, type Env } from '../types.ts';
import { canTell } from './diary.ts';
import { isMust } from './must.ts';

/** Its row in `moves`, which `moves.list` never shows. */
const AREA = 'notices', PART = 'morning';
interface Theirs { at: string; from: 'today' | 'weather' | 'fitness'; email: boolean }
interface Brought extends Was { /** what came from there, when it was brought */ theirs?: Theirs; /** the time that was set here for it, when there was none */ set?: string; /** when it was last asked to stop there, while it was still on, and the zone its time was in */ tried?: number; zone?: string }
const two = (n: number) => String(n).padStart(2, '0'), clock = (min: number) => `${two(Math.floor(min / 60))}:${two(min % 60)}`;
/** Which one reaches them there now: Today's, or without it Weather's briefing, or without that Fitness's reminder. */
async function theirs(env: Env, actor: Actor): Promise<Theirs | null> {
  const { weather: w, fitness: f, today: t } = await morningThere(env, actor).catch((e) => { throw e instanceof Refused ? e : new Refused('source_down'); }), email = !!(w!.brief && w!.email?.brief);
  if (t!.on && t!.devices) return { at: clock(t!.at ?? 420), from: 'today', email }; if (w!.brief && w!.on) return { at: w!.briefAt ?? '07:00', from: 'weather', email };
  return f!.morning && f!.on && typeof f!.at === 'number' ? { at: clock(f!.at), from: 'fitness', email } : null;
}
const me = async (env: Env, account: string) => (await asking(env.IDENTITY, system(account), 'me.get')).body.morning;
const set = (env: Env, actor: Actor, morning: string | null) => asking(env.IDENTITY, { ...actor, via: 'system' }, 'me.change', { body: { morning } });
const signedIn = (a: Actor) => { if (!a.gen1) throw new Refused('cannot', a.gen1gone ? 'The older InFlite account has gone, so nothing comes from it any more.' : 'Sign in to the older InFlite first.'); };
const DOWN = 'The older InFlite didn’t answer, so nothing has changed.';

/** Brings it, or gives it back: in the account's own object, one press after another (../account.ts, `mornings`), so that the second of two finds what the first has done. */
export async function bring(env: Env, d: Deps, actor: Actor): Promise<string> {
  const key = { account: actor.account, area: AREA, part: PART }, row = await rowIn(env, actor.account, AREA, PART), moved = row?.state === 'moved'; let w = row && (moved || row.state === 'moving') ? wasOf<Brought>(row) : null;
  if (!moved) { signedIn(actor); if (!await canTell(env, actor.account)) throw new Refused('cannot', 'Turn on notifications on this device first.'); }
  // (one that was begun and not finished goes on with what was there the first time)
  const from = w?.theirs ?? await theirs(env, actor).catch(() => { throw new Refused('source_down', DOWN); }); if (!from) throw new Refused('cannot', 'The older InFlite doesn’t send you a morning summary.');
  const had = await me(env, actor.account), ours = had ?? from.at; if (!w) await writeRow(env, d.now(), { ...key, state: 'moving', step: 'hush' }, w = { theirs: from, set: had ? undefined : ours });
  // (theirs may be quiet already, and ours have been turned off since)
  if (!had) { if (w.set !== ours) await lay(env, key, { set: ours }).run(); await set(env, actor, ours); }
  if (moved) return ours; if (await quietOlder(env, d, actor, 'morning')) { await writeRow(env, d.now(), { ...key, state: 'moved' }); return ours; }
  // (ours goes back only if it's sure that theirs still comes. If it isn't, there may be two for now, and never none)
  if (!await theirs(env, actor).catch(() => null)) throw new Refused('source_down', had && !w.set ? 'The older InFlite didn’t answer. Try again in a few minutes.' : 'The older InFlite didn’t answer. Your morning summary comes from here for now, and may come from there as well. Try again in a few minutes.');
  await undo(env, d, actor, ours); throw new Refused('source_down', DOWN);
}

/* ---- where it has to come ---- */
const MIN = 60e3, DAY = 864e5, SOON = 5 * MIN, JUST = 10 * MIN, /** how late the older one may still send a day's, and a little more */ LATE = 185 * MIN;
/** `came`: when theirs last did, or would have before it was stopped. Ours is next after that. Null: it was stopped before that time, so that day's is ours. */
export interface Over { at: string; came: number | null }
export const ABOUT = 'The older InFlite is sending today’s about now. After that, yours comes from here by itself.', AGAIN = 'The older InFlite didn’t answer, so your morning summary isn’t here yet. It’s tried again by itself.';
/** Brings it with nobody pressing (`itself`), or as they press: theirs is off there, and known to be, before ours is on. What couldn't be done is a refusal, and to be tried again. A number is when to, as it's about to go out there, or just has: by then it's known whose that day's is. Null: there's nothing to bring, or they've said already. */
export async function over(env: Env, d: Deps, actor: Actor, itself: boolean): Promise<Over | number | null> {
  const now = d.now(), key = { account: actor.account, area: AREA, part: PART }, row = await rowIn(env, actor.account, AREA, PART), w = row?.state === 'moving' ? wasOf<Brought>(row) : null;
  if (row?.state === 'moved' || itself && row?.state === 'back' || !actor.gen1 && !(actor.gen1gone && w) || !await canTell(env, actor.account)) return null;
  // (begun before, and it may have stopped there without being able to say so)
  const down = (e: unknown): never => { throw e instanceof Refused && e.code !== 'source_down' ? e : new Refused('source_down', AGAIN); }, still = actor.gen1gone ? null : await theirs(env, actor).catch(down), from = still ?? w?.theirs; if (!from) return null; const mine = (await asking(env.IDENTITY, system(actor.account), 'me.get')).body; let zone = w?.zone ?? mine.zone;
  if (still) {
    let sent: unknown; if (still.from === 'today') { const own = await gen1Json<{ tz?: unknown; sentToday?: unknown }>(env, actor, 'account', '/api/account/today/morning').catch(down); if (typeof own.tz === 'string') zone = own.tz; sent = own.sentToday; }
    const next = nextAt(still.at, zone, now)!, last = nextAt(still.at, zone, now - DAY)!; if (next - now <= SOON) return next + JUST; if (now - last < JUST) return last + JUST; if (sent === false && now - last < LATE) return now + JUST;
    await writeRow(env, now, { ...key, state: 'moving', step: 'hush' }, { theirs: still, set: mine.morning ? null : still.at, tried: now, zone });
  }
  if (!await quietOlder(env, d, actor, 'morning')) throw new Refused('source_down', AGAIN);
  const at = mine.morning ?? from.at, off = still ? now : w?.tried ?? now, last = nextAt(from.at, zone, d.now() - DAY)!; if (!mine.morning) await set(env, actor, at);
  await writeRow(env, d.now(), { ...key, state: 'moved' }); return { at, came: last <= off ? last : null };
}
/** Whether it's kept here now, for everyone. */
export const stays = (env: Env) => isMust(env, 'diary');

export async function giveBack(env: Env, d: Deps, actor: Actor): Promise<void> {
  if (stays(env)) throw new Refused('cannot', 'This is kept here now, so it can’t go back to the older InFlite.');
  const row = await rowIn(env, actor.account, AREA, PART); if (!row || row.state === 'back') return;
  signedIn(actor); if (!await wakeOlder(env, d, actor, 'morning')) throw new Refused('source_down', 'The older InFlite didn’t answer, so your morning summary still comes from here. Try again in a few minutes.');
  await undo(env, d, actor);
}

export const morningViews = (): Pick<Handlers<'live', Env>, 'notices.older' | 'morning.bring' | 'morning.leave'> => ({
  'notices.older': async (c) => {
    const row = await rowIn(c.env, c.mine, AREA, PART), was = row ? wasOf<Brought>(row) : {}, self = stays(c.env) && row?.state !== 'back' ? { self: true as const } : {}; if (row?.state === 'moved') return { morning: was.theirs && c.actor.gen1 ? { ...was.theirs, brought: true, ...self } : null };
    if (!c.actor.gen1) return { morning: null }; const now = await theirs(c.env, c.actor); if (now) return { morning: { ...now, brought: false, ...self } };
    // (it was being brought when the answer didn't come, and it had gone quiet all the same)
    if (row?.state === 'moving' && was.theirs && await inside(c.env, c.mine, 'mornings', c.actor, 'bring').catch(() => null)) { c.touch(c.mine, 'account'); return { morning: { ...was.theirs, brought: true, ...self } }; }
    return { morning: null };
  },
  'morning.bring': async (c) => { const at = await inside(c.env, c.mine, 'mornings', c.actor, 'bring'); c.touch(c.mine, 'account'); return { at: at as string }; },
  'morning.leave': async (c) => { await inside(c.env, c.mine, 'mornings', c.actor, 'leave'); c.touch(c.mine, 'account'); return { ok: true as const }; },
});
/** Has our own morning as it was before it was brought, unless they've chosen a time since; and forgets that it was. */
async function undo(env: Env, d: Deps, actor: Actor, at?: string): Promise<void> {
  const key = { account: actor.account, area: AREA, part: PART }, row = await rowIn(env, actor.account, AREA, PART), was = row ? wasOf<Brought>(row) : {};
  if (at !== undefined) await wakeOlder(env, d, actor, 'morning').catch((e) => broke('morning', e));
  if (was.set && await me(env, actor.account) === was.set) await set(env, actor, null);
  await writeRow(env, d.now(), { ...key, state: 'back' }); await lay(env, key, { theirs: null, set: null }).run();
}
