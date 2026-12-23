// The morning summary, brought here from the first generation by a tap and never by itself: Today's, Weather's and
// Fitness's go quiet there together, since turning off Today's alone starts the other two. Wherever it's stopped, one
// still comes: ours is on before theirs is asked to stop, and theirs is on again before ours goes back.
import { Refused, type Actor } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import { morningThere, quietOlder, wakeOlder } from '../hush.ts';
import { lay, rowIn, wasOf, writeRow, type Was } from '../moving.ts';
import { asking, broke, inside, system, type Deps, type Env } from '../types.ts';
import { canTell } from './diary.ts';

/** Its row in `moves`, which `moves.list` never shows. */
const AREA = 'notices', PART = 'morning';
interface Theirs { at: string; from: 'today' | 'weather' | 'fitness'; email: boolean }
interface Brought extends Was { /** what came from there, when it was brought */ theirs?: Theirs; /** the time that was set here for it, when there was none */ set?: string }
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
export async function giveBack(env: Env, d: Deps, actor: Actor): Promise<void> {
  const row = await rowIn(env, actor.account, AREA, PART); if (!row || row.state === 'back') return;
  signedIn(actor); if (!await wakeOlder(env, d, actor, 'morning')) throw new Refused('source_down', 'The older InFlite didn’t answer, so your morning summary still comes from here. Try again in a few minutes.');
  await undo(env, d, actor);
}

export const morningViews = (): Pick<Handlers<'live', Env>, 'notices.older' | 'morning.bring' | 'morning.leave'> => ({
  'notices.older': async (c) => {
    const row = await rowIn(c.env, c.mine, AREA, PART), was = row ? wasOf<Brought>(row) : {}; if (row?.state === 'moved') return { morning: was.theirs && c.actor.gen1 ? { ...was.theirs, brought: true } : null };
    if (!c.actor.gen1) return { morning: null }; const now = await theirs(c.env, c.actor); if (now) return { morning: { ...now, brought: false } };
    // (it was being brought when the answer didn't come, and it had gone quiet all the same)
    if (row?.state === 'moving' && was.theirs && await inside(c.env, c.mine, 'mornings', c.actor, 'bring').catch(() => null)) { c.touch(c.mine, 'account'); return { morning: { ...was.theirs, brought: true } }; }
    return { morning: null };
  },
  'morning.bring': async (c) => { const at = await inside(c.env, c.mine, 'mornings', c.actor, 'bring'); c.touch(c.mine, 'account'); return { at: at! }; },
  'morning.leave': async (c) => { await inside(c.env, c.mine, 'mornings', c.actor, 'leave'); c.touch(c.mine, 'account'); return { ok: true as const }; },
});
/** Has our own morning as it was before it was brought, unless they've chosen a time since; and forgets that it was. */
async function undo(env: Env, d: Deps, actor: Actor, at?: string): Promise<void> {
  const key = { account: actor.account, area: AREA, part: PART }, row = await rowIn(env, actor.account, AREA, PART), was = row ? wasOf<Brought>(row) : {};
  if (at !== undefined) await wakeOlder(env, d, actor, 'morning').catch((e) => broke('morning', e));
  if (was.set && await me(env, actor.account) === was.set) await set(env, actor, null);
  await writeRow(env, d.now(), { ...key, state: 'back' }); await lay(env, key, { theirs: null, set: null }).run();
}
