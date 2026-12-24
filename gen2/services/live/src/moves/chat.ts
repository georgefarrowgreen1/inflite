// Everyone's chats, copied from the older Chat by Chat itself (services/chat/src/move/). A chat has two ends, so nobody's move by
// themselves: each person's are copied, counted and kept in step here, and then all of them change over at once, when the owner says
// or, where they have to come (./must.ts), as soon as everyone's are here: the owner's own step asks for it, as nobody else may.
// Chat says where chats live (`home`), how far each copy has got and when it wants asking again. These are the clock and the words.
import { Refused, type Actor, type AnswerOf, type BodyOf, type RouteName } from '@inflite/contract';
import { background, chunks, type Context, type Handlers } from '@inflite/server';
import { quietOlder, wakeOlder } from '../hush.ts';
import { allows, clipped, lay, mayMove, rowsIn, seen, wasOf, type Hands, type Move, type Mover, type MoveRow, type Went } from '../moving.ts';
import { tellAll } from '../tell.ts';
import { asking, broke, inside, type Deps, type Env } from '../types.ts';
import { canTell } from './diary.ts';
import { chatsBare } from './look.ts';
import { goes, isMust, others } from './must.ts';

type Home = BodyOf<'chat.home'>['home']; type Moving = AnswerOf<'chat.moving'>;
/** All that may be asked of Chat from here (its binding is for this file, and tools/lint-walls.mjs keeps it so). */
export const ASKS = ['chat.moving', 'chat.bring', 'chat.home'] as const;
const ask = <N extends (typeof ASKS)[number] & RouteName>(env: Env, actor: Actor, name: N, body?: BodyOf<N>) => { if (!env.CHAT) throw new Refused('source_down'); return asking(env.CHAT, background(actor, 'system'), name, { ...(body === undefined ? {} : { body }) } as Parameters<typeof asking<N>>[3]); };
const MIN = 60, DAY = 864e5;

/* ---- the words ---- */
const AWAY = 'Chat isn’t answering. Nothing’s lost, and this carries on when it does.', TOGETHER = 'Everyone’s chats move together. Ask whoever runs InFlite.', MINE = 'Your chats are here and ready. ', LOUD = 'Nothing here can tell you about new messages yet, so the older Chat goes on as it was. Turn on notifications, and InFlite tells you instead.';
const ready = (owner: boolean, must = false) => MINE + (must ? 'Everyone’s move at the same moment, by themselves, once everyone’s are here.' : owner ? 'Everyone’s move at the same moment, when you say so.' : 'Everyone’s move at the same moment, when whoever runs InFlite says so.');
const list = (all: string[]) => { const some = all.length > 6 ? [...all.slice(0, 5), `${all.length - 5} more`] : all; return some.length < 2 ? some.join('') : `${some.slice(0, -1).join(', ')} and ${some.at(-1)}`; };
const everyone = ({ ready: n, missing }: NonNullable<Moving['everyone']>, must = false) => missing.length ? `${n} of ${n + missing.length} ${n === 1 ? 'is' : 'are'} ready. Still to come: ${list(missing)}.` : must ? 'Everyone’s chats are here and ready. They all move at the same moment, in a few minutes.' : 'Everyone’s chats are here and ready. They all move at the same moment, when you say so.';
/** Why the two sides' numbers may differ with nothing lost. */
const APART: Record<Moving['apart'][number]['why'], (one: boolean) => string> = {
  air: (o) => `message${o ? ' is' : 's are'} still in the air in the older Chat, and come${o ? 's' : ''} here on landing.`, gone: (o) => `${o ? 'photo or file' : 'photos or files'} had already gone from the older Chat.`, once: (o) => `photo${o ? '' : 's'} to see once stay${o ? 's' : ''} in the older Chat. Open ${o ? 'it' : 'them'} there.`,
  faded: (o) => `message${o ? '' : 's'} here ${o ? 'has' : 'have'} faded in the older Chat.`, held: (o) => `message${o ? '' : 's'} here ${o ? 'is' : 'are'} further back than the older Chat shows.`, outside: (o) => `${o ? 'thing' : 'things'} in the older Chat ${o ? 'is' : 'are'} from someone you’re not in a chat with here.`,
};
const apart = (m: Moving) => m.apart.filter((x) => x.n > 0).map((x) => `${x.n} ${APART[x.why](x.n === 1)}`);

/* ---- the steps ---- */
/** How often, for someone who hasn't been here for a while: less (as account.ts's own `pace`). In seconds. */
const pace = (h: Hands) => { const away = h.d.now() - Number(h.recall('seen') ?? h.d.now()); return away > 60 * DAY ? 1440 * MIN : away > 7 * DAY ? 360 * MIN : 10 * MIN; };
/** Everyone's, at once, with nobody left behind. False: somebody is after all, or Chat isn't answering, and it's asked again later. */
async function together(h: Hands, actor: Actor): Promise<boolean> {
  try { const { body, touched, tell } = await ask(h.env, actor, 'chat.home', { home: 'here', may: 'all' }); await h.spread(touched); if (tell.length) await tellAll(h.env, [], tell, { now: h.d.now() }); await others(h, body.accounts); return true; } catch (e) { if (h.signal.aborted) throw e; if (!(e instanceof Refused)) broke('move', e, { area: 'chat' }); return false; }
}
export interface Older { quiet(env: Env, d: Deps, actor: Actor, area: 'chat'): Promise<boolean>; wake(env: Env, d: Deps, actor: Actor, area: 'chat'): Promise<boolean> }
/** `older`: how the first generation's own notices are turned off and on again (../hush.ts; a test stands in for it). */
export const chatWith = (older: Older): Mover => {
  // (what it can't do now is tried again at the next step: it never holds up a copy)
  const surely = (did: Promise<boolean>) => did.catch((e: unknown) => { if (!(e instanceof Refused)) broke('hush', e, { area: 'chat' }); return false; });
  const hushed = (r: MoveRow) => { const w = wasOf(r); return r.state === 'moved' || w.hushed !== undefined || w.older !== undefined; };
  return {
    parts: [{ id: 'chats', name: 'Chats' }], name: 'chats', fresh: true, bare: chatsBare,
    async go(h, actor, row): Promise<Went> {
      const owner = actor.role === 'owner', stays = row.state === 'moved', must = goes(h.env, row) && !wasOf(row).aside; let said: AnswerOf<'chat.bring'>, m: Moving;
      try {
        const r = await ask(h.env, actor, 'chat.bring'); said = r.body;
        // (told before anything else is asked: it has been brought, and Chat won't say so twice)
        await h.spread(r.touched).catch((e: unknown) => broke('move', e, { area: 'chat' })); if (r.tell.length) await tellAll(h.env, [], r.tell, { now: h.d.now() });
        m = (await ask(h.env, actor, 'chat.moving')).body;
      } catch (e) { if (h.signal.aborted) throw e; if (!(e instanceof Refused)) broke('move', e, { area: 'chat' }); return { ...(stays ? {} : { state: 'waiting', step: 'copy' }), note: AWAY, again: 5 * MIN }; }
      const { home, state, next } = said, wait = next === null ? null : Math.max(0, Math.ceil((Date.parse(next) - h.d.now()) / 1000)), again = wait === null || state === 'copying' ? wait : Math.max(wait, pace(h));
      // (somebody with nobody there, and nothing said, isn't told of what's to become of it. Friends with nothing said yet are something)
      const bare = m.there && !(m.there.friends || m.there.asks || m.there.blocked || m.there.groups || m.there.messages), counts = { needs: null, ...(m.there ? { was: { bare } } : {}), ...(m.there ? { there: m.there.messages } : {}), ...(m.here ? { here: m.here.messages } : {}) }, note = m.trouble ?? null;
      if (home === 'gen1') {
        // Everyone's gone back. What the older Chat told them of is on again before anything else, or nobody would tell them.
        if (hushed(row) && !await surely(older.wake(h.env, h.d, actor, 'chat'))) return { ...counts, note, again: 5 * MIN };
        if (state === 'failed') return { ...counts, state: next === null ? 'stuck' : 'waiting', step: 'copy', note: note ?? AWAY, again };
        // (they have to come, and everyone's are here. Chat looks once more, in the very write that moves them, whether anybody's missing)
        if (must && owner && state === 'checked' && m.everyone && !m.everyone.missing.length && await together(h, actor)) return { ...counts, state: 'moving', step: 'copy', note: null, again: 1 };
        // (gone back, where chats may no longer move: the machine sees to that at once, and not when this would next have been asked)
        return state === 'checked' ? { ...counts, state: 'waiting', step: 'copy', note: ready(owner, must), again: !mayMove(h.env, 'chat', actor) ? 1 : must && owner ? again ?? pace(h) : again } : { ...counts, state: 'moving', step: 'copy', note, again: again ?? 10 * MIN };
      }
      // Chats live here now. The older Chat goes on telling whoever has nothing here that would, until they have.
      const quiet = !wasOf(row).run && await surely(older.quiet(h.env, h.d, actor, 'chat'));
      if (!stays && state !== 'checked') return { ...counts, state: state === 'failed' ? 'waiting' : 'moving', step: 'copy', note: note ?? (state === 'failed' ? AWAY : null), again: again ?? (state === 'failed' ? 1440 : 10) * MIN };
      // (`hush` is looked at again as soon as they've a device: `perhaps`, in ../moving.ts. Until then they're told why the older one goes on)
      const loud = !quiet && !wasOf(row).run && !(bare && actor.gen1made) && !await canTell(h.env, h.account);
      return { ...counts, state: 'moved', step: !quiet ? 'hush' : next === null ? 'done' : 'keep', note: note ?? (loud ? LOUD : null), needs: loud ? 'notify' : null, again };
    },
    /** Only when chats may no longer move for them: everyone else's stay as they are, and nothing more is asked of Chat. */
    async back(h, actor, row) { return hushed(row) && !await surely(older.wake(h.env, h.d, actor, 'chat')) ? { again: 5 * MIN } : { state: 'back', step: 'send', again: null }; },
  };
};
export const chat = chatWith({ quiet: (...a) => quietOlder(...a), wake: (...a) => wakeOlder(...a) });

/* ---- what the page sees and does ---- */
/** Everyone's chats may move, and not only be tried by the owner. */
const open = (env: Env) => allows(env, 'chat') === 'all' || isMust(env, 'chat');
type C = Pick<Context<'moves.list', Env>, 'env' | 'actor' | 'mine' | 'touch' | 'tell' | 'later'>;
/** Chats' own row, with what Chat says now: it's the same for everyone at once, so a row written a few minutes ago may be behind. */
async function now(c: C, v: Move): Promise<Move> {
  const row = isMust(c.env, 'chat') ? (await rowsIn(c.env, c.mine, 'chat'))[0] : undefined, by = !!row && !wasOf(row).aside;
  let m: Moving; const owner = c.actor.role === 'owner', all = { ...v, canGoBack: owner && v.state === 'moved' }, { at: _at, ...bare } = all; try { m = (await ask(c.env, c.actor, 'chat.moving')).body; } catch (e) { if (!(e instanceof Refused)) broke('move', e, { area: 'chat' }); return all; }
  const part = v.parts[0]!, here = m.home === 'here', state = part.state === 'waiting' && here && m.state === 'checked' ? 'moved' : part.state === 'moved' && !here ? 'waiting' : part.state, on = state !== 'offered';
  // (only the owner hears who isn't ready, and only where everyone's may move does the button do anything)
  const may = owner && !here && m.state === 'checked' && on && open(c.env), loud = here && state === 'moved' && part.needs === 'notify', note = !on || !c.actor.gen1 && !c.actor.gen1gone ? part.note : m.trouble ?? (here ? loud ? LOUD : undefined : may && m.everyone ? everyone(m.everyone, by) : m.state === 'checked' ? ready(owner, by) : part.note), { at: own, note: _n, needs: _w, there: _t, here: _h, ...rest } = part, at = m.since ?? own;
  // (it's when everyone's did, whenever theirs came: what's still said in the older one is brought for so long after that)
  return { ...(state === 'moved' ? all : bare), ...(state === 'moved' && at ? { at } : {}), canGoBack: owner && here, state, parts: [{ ...rest, state, ...(on && m.there ? { there: m.there.messages } : {}), ...(on && m.here ? { here: m.here.messages } : {}), ...(state === 'moved' && at ? { at } : {}), ...(note ? { note: clipped(note) } : {}), ...(may ? { needs: 'switch' as const } : loud ? { needs: 'notify' as const } : {}) }], left: on ? apart(m) : [] };
}
/** Whether they've been sent back by hand, so that they stay until it's said again. */
const put = async (c: C, aside: true | null) => { await c.env.DB.batch((await rowsIn(c.env, c.mine, 'chat')).map((r) => lay(c.env, r, { aside }))); };
/** The one switch, for everyone. Each person's next step is taken now, and not in ten minutes: their older Chat goes quiet, or tells them again.
 *  Everyone whose chats were ever brought, and not only whom Chat says it changed for: pressed again after an answer that was lost, it changes nobody, and a clock that had stopped would never hear. */
async function move(c: C, home: Home, anyway?: true): Promise<void> {
  const { touched, tell } = await ask(c.env, c.actor, 'chat.home', { home, may: open(c.env) ? 'all' : 'owner', ...(anyway ? { anyway } : {}) });
  for (const t of touched) c.touch(t.space, t.kind, t.seq); for (const n of tell) c.tell(n);
  const wrong = (e: unknown) => broke('move', e, { area: 'chat' });
  c.later((async () => { const { results } = await c.env.DB.prepare("SELECT DISTINCT account FROM moves WHERE area = 'chat'").all<{ account: string }>(); for (const some of chunks(results, 90)) await Promise.all(some.map((r) => inside(c.env, r.account, 'stir', 'chat').catch(wrong))); })().catch(wrong));
}
type Views = Pick<Handlers<'live', Env>, 'moves.list' | 'moves.begin' | 'moves.go' | 'moves.later' | 'moves.look' | 'moves.start' | 'moves.answer' | 'moves.back' | 'moves.run'>;
/** The machine's answers, but for chats: theirs come from Chat, and the owner's two buttons are for everyone. */
export const withChats = (d: Deps, v: Views): Views => ({
  ...v,
  'moves.list': async (c) => { const { moves, ...rest } = await v['moves.list'](c); return { ...rest, moves: await Promise.all(moves.map((m) => m.id === 'chat' ? now(c, m as Move) : m)) }; },
  'moves.begin': async (c) => { const { moves } = await v['moves.begin'](c); return { moves: await Promise.all(moves.map((m) => m.id === 'chat' ? now(c, m as Move) : m)) }; },
  'moves.go': async (c) => { const { moves } = await v['moves.go'](c); return { moves: await Promise.all(moves.map((m) => m.id === 'chat' ? now(c, m as Move) : m)) }; },
  'moves.start': async (c) => {
    if (c.params.id !== 'chat') return v['moves.start'](c); if (c.body.step !== 'switch') return { move: await now(c, (await v['moves.start'](c)).move as Move) };
    if (c.actor.role !== 'owner') throw new Refused('cannot', TOGETHER); if (!mayMove(c.env, 'chat', c.actor)) throw new Refused('cannot', 'That can’t be moved here yet.');
    await put(c, null); await move(c, 'here', c.body.anyway); return { move: await now(c, await seen(c.env, d, c.mine, c.actor, 'chat')) };
  },
  'moves.back': async (c) => {
    if (c.params.id !== 'chat') return v['moves.back'](c); if (c.actor.role !== 'owner') throw new Refused('cannot', TOGETHER);
    if (!allows(c.env, 'chat') && !(await rowsIn(c.env, c.mine, 'chat')).length) throw new Refused('cannot', 'That hasn’t been moved here.');
    // (first, as what follows would have them move again by themselves)
    if (isMust(c.env, 'chat')) await put(c, true); await move(c, 'gen1'); return { move: await now(c, await seen(c.env, d, c.mine, c.actor, 'chat')) };
  },
});
