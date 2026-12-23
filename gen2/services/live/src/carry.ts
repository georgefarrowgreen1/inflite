// Areas that core copies across for someone (services/core/src/carry): this asks it to go on, and writes down how far it has
// got. The machine in moving.ts takes the steps, as it does for every area. The timer `carry` is only so that what's new
// there comes as soon as InFlite is opened, and not with the next hourly look.
//
// (The areas are made from `copied` as this file and moving.ts load each other, so nothing here is kept outside a function.)
import { Refused, routes, type Actor, type AnswerOf, type BodyOf, type MoveId } from '@inflite/contract';
import { mayMove, moverOf, put, rowsIn, wasOf, type Mover, type Was, type Went } from './moving.ts';
import { tellAll } from './tell.ts';
import { actorOf, asking, broke, type Deps, type Env } from './types.ts';

type Area = BodyOf<'carry.run'>['area']; type Told = AnswerOf<'carry.run'>;
/** `looked`: when core was last asked what's new there. `due`: it hasn't finished with that, and it's this timer's to ask again. */
type Looks = Was & { looked?: number; due?: number };
const ask = (env: Env, actor: Actor, area: Area, to: BodyOf<'carry.run'>['to'], without = false) => asking(env.CORE, actor, 'carry.run', { body: { area, to, without } });

/** What core said, as rows: one for each part, and all of them at the same step, since they're copied and switched together. */
function written(parts: Mover['parts'], a: Told, w: Omit<Went, 'there' | 'here' | 'also'>): Went {
  const said = new Map(a.parts.map((p) => [p.id, p])), of = (id: string) => { const p = said.get(id); return p ? { there: p.there, here: p.here } : {}; }, { again, was: _, note, ...same } = w;
  return { ...w, ...of(parts[0]!.id), also: Object.fromEntries(parts.slice(1).map((p) => [p.id, { ...same, ...note === undefined ? {} : { note: null }, ...of(p.id) }])) };
}
function told(parts: Mover['parts'], a: Told, now: number, past: boolean): Went {
  const was = { left: a.left.length ? a.left : null, looked: now, due: null };
  if (a.state === 'on') return written(parts, a, { state: 'moved', step: 'look', note: null, was, again: Math.min(Math.max(a.next ?? 3600, 1), 3600) });
  // (what has moved stays moved, whatever core is still doing)
  if (past) return { was, again: a.next ?? 3600 };
  if (a.next !== null || !a.stuck) return written(parts, a, { state: 'moving', step: 'copy', note: (a.next ?? 0) >= 300 ? 'Something there couldn’t be read. It’s tried again by itself, and nothing changes here until all of it has come.' : null, was, again: Math.max(a.next ?? 60, 1) });
  const one = a.stuck === 1; return written(parts, a, { state: 'stuck', step: 'copy', note: `${one ? 'One' : a.stuck.toLocaleString('en-GB')} couldn’t be brought, so nothing has changed here yet. Try again, or bring the rest without ${one ? 'it' : 'them'}.`, was, again: null });
}
/** Core couldn't, before anything had moved: said of every part, as they all wait together. It says itself how long to leave it, and that grows. Null: it's for the machine to make something of. */
function couldnt(parts: Mover['parts'], e: unknown): Went | null {
  if (!(e instanceof Refused)) return null; const all = (w: Omit<Went, 'there' | 'here' | 'also'>) => written(parts, { state: 'copying', parts: [], stuck: 0, left: [], next: null }, w), again = Math.max(60, e.extra.retry ?? 0);
  if (e.code === 'source_signed_out') return all({ state: 'waiting', note: 'Sign in to the older InFlite once to carry on.', again: Math.max(again, 3600) }); if (e.code === 'cannot') return all({ state: 'stuck', note: e.message, again: null });
  if (!['source_down', 'busy', 'slow_down', 'changed_elsewhere'].includes(e.code)) return null; return again < 240 ? { again } : all({ state: 'waiting', note: 'The older InFlite isn’t answering. This carries on when it does.', again });
}

/** The steps of an area that core copies. `both`: it goes both ways, so when it may no longer move, core is told to stop; what only comes from there just stops coming. */
export function copied(area: Area, parts: Mover['parts'], o: { name: string; both?: true }): Mover {
  return {
    parts, whole: true, name: o.name, quiet: true,
    async go(h, actor, r) {
      const past = r.state === 'moved';
      if (actor.gen1gone) { if (!past) return couldnt(parts, new Refused('cannot', 'The older InFlite account has gone, so there’s nothing there to bring.'))!; if (o.both) await h.spread((await ask(h.env, actor, area, 'back')).touched); return { step: 'done', was: { due: null }, again: null }; }
      if (past && !mayMove(h.env, area, actor)) return o.both ? { state: 'returning', step: 'back', was: { off: true, due: null }, again: 0 } : { was: { due: null }, again: 3600 };
      let a: Awaited<ReturnType<typeof ask>>; try { a = await ask(h.env, actor, area, 'here', wasOf(r).asked?.without); } catch (e) { const w = past ? null : couldnt(parts, e); if (w) return w; throw e; }
      await h.spread(a.touched); return told(parts, a.body, h.d.now(), past);
    },
    async back(h, actor) {
      const { body, touched } = await ask(h.env, actor, area, 'back'); await h.spread(touched);
      return body.state === 'back' ? written(parts, body, { state: 'back', step: 'send', note: null, needs: null, was: { left: null, looked: null, due: null }, again: null }) : { again: body.next ?? 15 };
    },
  };
}

/** The timer `carry`, started whenever they open InFlite: looks at what's new there, for what has moved, at most once a minute. Says when to go on, or null when it's up to date. What goes wrong is left to the hourly look, which is the one that waits longer each time. */
export async function carry(env: Env, d: Deps, account: string): Promise<number | null> {
  const areas: readonly string[] = routes['carry.run'].body.shape.area.options, rows = (await rowsIn(env, account)).filter((r) => r.state === 'moved' && r.step === 'look' && areas.includes(r.area)), first = rows.filter((r) => moverOf(d, r.area)?.parts[0]!.id === r.part);
  const now = d.now(), wants = first.filter((r) => { const { looked = 0, due } = wasOf<Looks>(r); return looked + 60e3 <= now || !!due && due <= now; }); let next = Infinity; for (const r of first) { const { due } = wasOf<Looks>(r); if (due && due > now) next = Math.min(next, due); }
  const actor = wants.length ? await actorOf(env, account, 'connector') : null;
  if (actor?.gen1) for (const r of wants) {
    const area = r.area as Area & MoveId, m = moverOf(d, area)!; if (!mayMove(env, area, actor)) continue;
    try {
      const { body, touched } = await ask(env, actor, area, 'here'), at = d.now(), due = body.next === null ? null : at + Math.max(body.next, 1) * 1000, w = told(m.parts, body, at, true);
      await tellAll(env, touched, [], { now: at }); if (await put(env, at, r, { ...w, was: { ...w.was, due } })) for (const o of rows) if (o.area === area && w.also?.[o.part]) await put(env, at, o, w.also[o.part]!); if (due) next = Math.min(next, due);
    } catch (e) { if (!(e instanceof Refused)) broke('carry', e, { area }); await put(env, d.now(), r, { was: { looked: d.now(), due: null } }); }
  }
  // (their opening InFlite doesn't start a timer that's waiting, so it never waits more than a minute; and what's to be tried much later is the hourly look's)
  return next > d.now() + 600e3 ? null : Math.min(next, d.now() + 60e3);
}
