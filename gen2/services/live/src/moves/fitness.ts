// Fitness is copied, by core (services/core/src/carry/fitness.ts), with a planned route and what's still to come. This only
// asks, says how it's going, and quietens the older one (../hush.ts). All of it moves at one moment, so its first part's steps
// are everyone's: copied and counted, then a wait until they say so (or `MOVES` does), then the switch, then a look each hour.
import { Refused, type Actor, type AnswerOf, type BodyOf } from '@inflite/contract';
import { quietOlder, wakeOlder } from '../hush.ts';
import { allows, rowIn, rowsIn, wasOf, type Hands, type MoveRow, type Mover, type Was, type Went } from '../moving.ts';
import { asking, broke, system, type Deps, type Env } from '../types.ts';
import { stands } from './astra.ts';
import { canTell } from './diary.ts';
import { bareOf, trainingThere } from './look.ts';
import { goes } from './must.ts';

type Told = AnswerOf<'carry.run'>; type Part = Omit<Went, 'again' | 'also'>;
const OLDER = 'gen1-fitness', MIN = 60, HOUR = 60 * MIN;
/** Everything that brings a ride, stopped while they're copied: one that came to both sides meanwhile would be two. */
export const STOPS = [OLDER, 'strava', 'garmin', 'wahoo', 'apple-health'] as const;
/** What the older one goes on telling them unless it's asked not to: today's session, from the plan as it was there. */
export const TOLD = { fitness: { morning: false } } as const;
const PARTS = [{ id: 'activities', name: 'Activities' }, { id: 'files', name: 'Files' }, { id: 'plan', name: 'Plan and numbers' }, { id: 'route', name: 'Planned route' }, { id: 'outings', name: 'Outings' }] as const;
const LOUD = 'Nothing here can tell you about today’s session yet, so the older InFlite goes on doing it. Turn on notifications, and InFlite tells you instead.', num = (n: number) => n.toLocaleString('en-GB');
/** Between the switch beginning and its end, or on the way back: `id` neither reads nor writes meanwhile. (For the connections' own machine, ../account.ts, before it starts one.) */
export async function stopped(env: Env, account: string, id: string): Promise<boolean> { if (!(STOPS as readonly string[]).includes(id)) return false; const r = await rowIn(env, account, 'fitness', PARTS[0].id); return !!r && (r.state === 'returning' || r.state === 'moving' && r.step === 'switch'); }

/** Astra saves its rides here, so it goes back first. One that began here can't, and then what's ridden in it waits on its device: that's said, and it's for them to choose. (While nobody may have Astra, core isn't asked) */
async function under(env: Env, account: string): Promise<{ stays?: string; leaves?: string }> {
  const r = await rowIn(env, account, 'astra', 'garage'), on = !!r && r.state !== 'back'; if (!on && allows(env, 'astra') === null || (await stands(env, account)).astra === 'older') return {}; if (r?.state === 'returning') return { stays: 'Astra is on its way back, and its rides are saved in Fitness. Take this back once it’s there.' };
  return on ? { stays: 'Astra’s rides are saved in Fitness, so take Astra back first.' } : { leaves: 'Astra stays here. Until Fitness is here again, a ride in it is only kept on the device you rode it on.' };
}
const APART = 'Some of it comes out differently here. Look, then use it here.';
/** Every count's the same, and core says there's nothing they should see first. (An answer that doesn't say is one from a core that can't: they're asked) */
const agrees = (a: Told) => a.state === 'checked' && !a.stuck && !!a.differs && !a.differs.length && a.parts.every((p) => p.there === p.here);
/** Enough to go on with where it has to come: every activity and file is the same in both, and whatever else is missing here has been named, as it stays there. */
const squares = (a: Told) => a.parts.every((p, i) => i > 1 || p.there === p.here) && a.parts.reduce((n, p) => n + Math.abs(p.there - p.here), 0) <= (a.differs?.length ?? 0);
const UNEVEN = 'The numbers here and in the older InFlite don’t agree yet, so your training is still kept there.';

export interface Older { quiet(env: Env, d: Deps, actor: Actor, area: 'fitness'): Promise<boolean>; wake(env: Env, d: Deps, actor: Actor, area: 'fitness'): Promise<boolean> }
/** Every part is at the same step. Each has its own numbers; the words are the first's. */
function all(a: Told | null, w: Went): Went {
  const said = new Map((a?.parts ?? []).map((p) => [p.id, p])), of = (id: string): Part => { const p = said.get(id); return p ? { there: p.there, here: p.here } : a ? { there: null, here: null } : {}; }, { again: _, was: __, note, needs: ___, ...same } = w;
  return { ...w, ...of(PARTS[0].id), also: Object.fromEntries(PARTS.slice(1).map((p) => [p.id, { ...same, ...note === undefined ? {} : { note: null }, ...of(p.id) }])) };
}
/** `older`: how the first generation's own notices are turned off and on again (../hush.ts; a test stands in for it). */
export const fitnessWith = (older: Older): Mover => {
  // (one that can't be done now is tried again, and holds nothing up)
  const surely = (did: Promise<boolean>) => did.catch((e: unknown) => { if (!(e instanceof Refused)) broke('hush', e, { area: 'fitness' }); return false; });
  const carry = async (h: Hands, actor: Actor, to: BodyOf<'carry.run'>['to'], without = false, agreed = false): Promise<Told> => { const { body, touched } = await asking(h.env.CORE, { ...actor, via: 'system' }, 'carry.run', { body: { area: 'fitness', to, without, ...agreed ? { agreed } : {} } }); await h.spread(touched); return body; };
  const left = (a: Told) => ({ left: a.left.length ? a.left : null });
  /** Changes made here go there first. How many can't yet. */
  const sent = async (h: Hands, actor: Actor): Promise<number> => { const r = await h.env.DB.prepare("SELECT 1 AS x FROM connections WHERE account = ?1 AND id = ?2 AND state <> 'off'").bind(h.account, OLDER).first(); if (!r) return 0; const { c, api } = await h.open(OLDER, actor); return h.push(c, actor, api); };
  /** What they'd chosen for units there, where they've chosen none here. */
  const units = async (h: Hands, actor: Actor, a: Told) => { const u = a.account?.units; if (!u || (await asking(h.env.IDENTITY, system(h.account), 'me.get')).body.units) return; const { touched } = await asking(h.env.IDENTITY, { ...actor, via: 'system' }, 'me.change', { body: { units: u } }); await h.spread(touched); };
  const bare = bareOf('fitness'), empty = (a: Told) => a.parts.every((p) => p.id === 'plan' || !p.there), known = (none: boolean | undefined) => none === undefined ? {} : { bare: none };
  /** Whether there's nothing of somebody new there, where it began by itself. The counts can't say: a plan and numbers are always one, whether or not they've ever chosen any. Undefined: it couldn't be told, and it's asked again at the next step. */
  const nothing = async (h: Hands, actor: Actor, w: Was, a?: Told): Promise<boolean | undefined> => a && !empty(a) ? false : w.bare ?? (w.self && actor.gen1 && (actor.gen1made || w.must) ? await bare(h, actor).catch((e: unknown) => { h.signal.throwIfAborted(); if (!(e instanceof Refused)) broke('move', e, { area: 'fitness' }); return undefined; }) : undefined);
  /** Here, and looked at again each hour and whenever they open InFlite (../carry.ts). The older one's morning notice goes quiet once something here would tell them. */
  const here = async (h: Hands, actor: Actor, r: MoveRow, a: Told): Promise<Went> => {
    const w = wasOf(r), none = await nothing(h, actor, w, a), quiet = !w.run && !!actor.gen1 && await surely(older.quiet(h.env, h.d, actor, 'fitness')), loud = !quiet && !w.run && !none && !!actor.gen1 && !await canTell(h.env, h.account); if (none !== w.bare) h.news();
    return all(a, { state: 'moved', step: 'look', note: loud ? LOUD : null, needs: loud ? 'notify' : null, was: { ...left(a), ...known(none), asked: null }, again: Math.min(Math.max(a.next ?? HOUR, 1), HOUR) });
  };
  /** Copied, and a yes is wanted: whoever pressed one button for everything hadn't seen how it came out. */
  const asks = (a: Told, agreed: boolean): Went => { const n = a.parts.find((p) => p.id === PARTS[0].id)?.there ?? 0; return all(a, { state: 'waiting', step: 'copy', note: agreed && (a.differs?.length || !a.parts.every((p) => p.there === p.here)) ? APART : n ? n === 1 ? 'It’s here, and matches.' : `All ${num(n)} are here, and match.` : 'All of it is here, and matches.', needs: 'switch', was: left(a), again: Math.min(Math.max(a.next ?? HOUR, MIN), HOUR) }); };
  return {
    parts: PARTS, whole: true, name: 'training', look: trainingThere, bare,
    stays: async (env, account) => (await under(env, account)).stays ?? null,
    async before(env, account): Promise<Record<string, { leaves: string }>> {
      if ((await rowIn(env, account, 'fitness', PARTS[0].id))?.state !== 'moved') return {}; const { stays, leaves = stays } = await under(env, account).catch((e: unknown): Awaited<ReturnType<typeof under>> => { broke('move:before', e); return {}; }); return leaves ? { [PARTS[0].id]: { leaves } } : {};
    },
    async go(h, actor, r) {
      const w = wasOf(r), must = goes(h.env, r), agreed = !must && !!w.asked?.all, without = !!w.asked?.without, may = (a: Told) => must || (agreed ? agrees(a) && !without : allows(h.env, 'fitness') === 'all' || w.asked?.step === 'switch');
      if (r.state === 'moved') return actor.gen1 ? here(h, actor, r, await carry(h, actor, 'here')) : { step: 'look', again: HOUR };
      if (!actor.gen1) return all(null, { state: 'stuck', note: 'The older InFlite account has gone, so there’s nothing more to bring from it. What had come is yours when you open Fitness.', again: null });
      // (written down before it's begun, so that nothing else brings a ride from the first moment of it)
      if (r.step !== 'switch') {
        const a = await carry(h, actor, 'copy', without), so = { ...left(a), ...known(await nothing(h, actor, w, a)) };
        if (a.stuck && a.state === 'checked') return all(a, { state: 'stuck', step: 'copy', note: `${a.left.slice(0, 2).join(' ')} Nothing has changed here yet.`, was: so, again: null });
        if (a.state === 'on') return here(h, actor, r, a); if (a.state !== 'checked') return all(a, { state: 'moving', step: 'copy', note: a.left[0] ?? ((a.next ?? 0) >= 5 * MIN ? 'Something there couldn’t be read. It’s tried again by itself, and nothing changes here until all of it has come.' : null), needs: null, was: so, again: Math.max(a.next ?? MIN, 1) });
        if (must && !squares(a)) return all(a, { state: 'stuck', step: 'copy', note: UNEVEN, was: { asked: { ...w.asked, without: true } }, again: null });
        // (brought for somebody who has nothing there, there's nothing to ask them about)
        if (!may(a) && !(w.self && agrees(a) && empty(a) && await bare(h, actor))) return asks(a, agreed);
        // (what comes out differently and is used here all the same is said from now on, as nothing says it once it's here)
        return all(a, { state: 'moving', step: 'switch', note: null, needs: null, was: { ...so, apart: must && a.differs?.length ? a.differs : null }, again: 0 });
      }
      for (const id of STOPS) await h.halt(id); const waits = await sent(h, actor), a = await carry(h, actor, 'here', without, agreed); await units(h, actor, a);
      if (a.state === 'on') return here(h, actor, r, a); if (a.state === 'checked' && a.stuck) return all(a, { state: 'stuck', step: 'copy', note: `${a.left.slice(0, 2).join(' ')} Nothing has changed here yet.`, was: left(a), again: null });
      // (it was as they'd agreed when it was counted, and isn't now. Nothing has changed here, so it's theirs to say)
      if (agreed && a.state === 'checked' && !agrees(a)) return asks(a, agreed);
      // (something made here hasn't reached the older one: said, and nothing's stopped while it waits)
      const slow = (a.next ?? MIN) >= MIN; return all(a, slow ? { state: 'waiting', step: 'copy', note: a.left[0] ?? null, late: waits, was: left(a), again: MIN } : { state: 'moving', step: 'switch', note: null, late: waits, was: left(a), again: Math.max(a.next ?? 1, 1) });
    },
    async back(h, actor, r) {
      for (const id of STOPS) await h.halt(id); const moved = r.done !== null, a = await carry(h, actor, 'back'); if (a.state !== 'back') return { again: Math.max(a.next ?? 15, 1) };
      // (what was turned off there is on again before this says that it's back, or nobody would tell them)
      const quiet = (await rowsIn(h.env, h.account, 'fitness')).some((x) => { const w = wasOf(x); return (w.older ?? w.hushed ?? null) !== null; });
      if (quiet && actor.gen1 && !await surely(older.wake(h.env, h.d, actor, 'fitness'))) return { again: 5 * MIN };
      // Read whole, each of them, against what's been written down of every ride: what came while it was here is still to be said by the place it's from.
      if (moved) { const { results } = await h.env.DB.prepare("UPDATE connections SET cursor = NULL WHERE account = ?1 AND state <> 'off' AND id IN (SELECT value FROM json_each(?2)) RETURNING id").bind(h.account, JSON.stringify(STOPS.filter((id) => id !== 'apple-health'))).all<{ id: string }>(); for (const { id } of results) h.ring(`sync:${id}`, h.d.now()); }
      return all(null, { state: 'back', step: 'send', there: null, here: null, note: null, needs: null, was: { ...left(a), asked: null }, again: null });
    },
  };
};
export const fitness = fitnessWith({ quiet: (...a) => quietOlder(...a), wake: (...a) => wakeOlder(...a) });
