// What the first generation tells people, turned off as each area moves here and back on if it goes back, so that nobody
// is told twice. What was on is written down once, in `moves.was`, before anything there is changed.
//
// All of it is there in one address, `today/notify`. When it can't read one app's part it answers with the usual values in
// its place and never says so. So an answer that looks like those is asked for again, of the app itself where it can be.
import { Refused, type Actor } from '@inflite/contract';
import { gen1Json } from '@inflite/server';
// (moving.ts and the diary lean on each other, and it has to be the first of the two)
import { keepOlder, lay, rowsIn, wasOf, type Hands, type MoveRow } from './moving.ts';
import { canTell, ringThere } from './moves/diary.ts';
import { placesHere, tellHere, tellThere } from './moves/weather.ts';
import { asking, broke, type Deps, type Env } from './types.ts';

/** An area that has something to quieten. Reminders aren't here: the diary does them one at a time. */
export type Loud = 'weather' | 'money' | 'mail' | 'chat' | 'fitness' | 'morning';
const NOTIFY = '/api/account/today/notify';
/** What it answers, as far as it's read here. `on`: how many devices of that app's are told. */
interface Told {
  weather?: { on?: number; places?: unknown[]; brief?: Spot | null; briefAt?: string; email?: { brief?: boolean } }; fitness?: { on?: number; morning?: boolean; at?: number | null }; today?: { on?: boolean; at?: number; devices?: number };
  markets?: { on?: number; off?: boolean; wrap?: boolean }; mail?: { inflite?: boolean } | null; chat?: { kinds?: Record<string, boolean>; emails?: Record<string, boolean> };
}
interface Spot { name: string; lat: number; lon: number }
/** What each area had on, as `was.older` keeps it. */
export interface Morning { weather: { brief: Spot | null; briefAt: string; email: boolean } | null; fitness: boolean; today: { on: boolean; at: number } }
interface Olders { morning: Morning; money: { alerts: boolean; wrap: boolean; /** how many devices it told */ on?: number }; mail: { inflite: boolean } | null; chat: { kinds: Record<string, boolean>; emails: Record<string, boolean> }; fitness: { morning: boolean } }
type Area = keyof Olders;
/** An answer that can't be gone by. */
class Unsure extends Error {}

/* ---- reading it ---- */
const ask = (env: Env, actor: Actor) => gen1Json<Told>(env, actor, 'account', NOTIFY);
const usual = { weather: (t: Told) => !t.weather?.brief && !t.weather?.places?.length, fitness: (t: Told) => !t.fitness?.on && t.fitness?.morning === true && (t.fitness.at ?? null) === null, today: (t: Told) => t.today?.on === false && t.today.at === 420 };
/** How the morning is there, as sure as it can be. */
export async function morningThere(env: Env, actor: Actor): Promise<Told> {
  const t = await ask(env, actor); if (!t.weather || !t.fitness || !t.today) throw new Unsure('part of it is missing');
  if (usual.fitness(t) && !usual.fitness(await ask(env, actor))) throw new Unsure('fitness');
  // (these two don't answer at all when they can't be read)
  if (usual.weather(t)) { const own = await gen1Json<{ signedIn?: boolean; data?: { notify?: Told['weather'] } }>(env, actor, 'weather', '/api/weather/me'); if (!own.signedIn || !own.data) throw new Unsure('weather'); const { brief, briefAt, email } = own.data.notify ?? {}; t.weather = { ...t.weather, brief, briefAt, email }; }
  if (usual.today(t)) { const own = await gen1Json<{ on?: boolean; at?: number }>(env, actor, 'account', '/api/account/today/morning'); if (typeof own.on !== 'boolean' || typeof own.at !== 'number') throw new Unsure('today'); t.today = { ...t.today, on: own.on, at: own.at }; }
  return t;
}
const as: { [A in Area]: (env: Env, actor: Actor) => Promise<Olders[A]> } = {
  async morning(env, actor) { const { weather: w, fitness: f, today: t } = await morningThere(env, actor); return { weather: w!.brief || w!.email?.brief ? { brief: w!.brief ? { name: w!.brief.name, lat: w!.brief.lat, lon: w!.brief.lon } : null, briefAt: w!.briefAt ?? '07:00', email: !!w!.email?.brief } : null, fitness: !!f!.morning, today: { on: !!t!.on, at: t!.at ?? 420 } }; },
  async money(env, actor) { const { markets: m } = await ask(env, actor); if (typeof m?.wrap !== 'boolean') throw new Unsure('markets'); return { alerts: !m.off, wrap: m.wrap, on: m.on ?? 0 }; },
  // (it's only ever its owner's: for anyone else there's nothing there. For them, null is that it couldn't tell)
  async mail(env, actor) { const { mail: m } = await ask(env, actor); if (!m) { if (actor.role === 'owner') throw new Unsure('mail'); return null; } return { inflite: m.inflite === true }; },
  async chat(env, actor) { const { chat: c } = await ask(env, actor); if (!c?.kinds || !c.emails || !Object.keys(c.kinds).length) throw new Unsure('chat'); return { kinds: c.kinds, emails: c.emails }; },
  async fitness(env, actor) { const { fitness: f } = await morningThere(env, actor); return { morning: !!f!.morning }; },
};

/* ---- changing it ---- */
const none = (o: Record<string, boolean>) => Object.values(o).every((v) => !v);
/** What's sent to turn it off, in turn, and whether an answer says it is; and what's sent to put it back. `also`: the other of Fitness's reminder and the morning is quiet too, so the reminder stays off. */
const ways: { [A in Area]: { quiet(o: Olders[A]): object[]; off(o: Olders[A]): boolean; wake(o: Olders[A], also: boolean): object | null } } = {
  // (Fitness's first and by itself: its usual answer can't be told from a real one, but if it can't be read it can't be
  // changed, and then nothing has been)
  morning: { quiet: (o) => [{ fitness: { morning: false } }, { ...(o.weather ? { weather: { brief: null, email: { brief: false } } } : {}), today: { on: false } }], off: (o) => !o.weather && !o.fitness && !o.today.on, wake: (o, also) => ({ ...(o.weather ? { weather: { brief: o.weather.brief, briefAt: o.weather.briefAt, email: { brief: o.weather.email } } } : {}), ...(also ? {} : { fitness: { morning: o.fitness } }), today: o.today }) },
  money: { quiet: () => [{ markets: { alerts: false, wrap: false } }], off: (o) => !o.alerts && !o.wrap, wake: ({ alerts, wrap }) => ({ markets: { alerts, wrap } }) },
  mail: { quiet: (o) => o ? [{ mail: { inflite: false } }] : [], off: (o) => !o?.inflite, wake: (o) => o && { mail: o } },
  chat: { quiet: (o) => [{ chat: { ...Object.fromEntries(Object.keys(o.kinds).map((k) => [k, false])), email: false } }], off: (o) => none(o.kinds) && none(o.emails), wake: (o) => ({ chat: { ...o.kinds, emails: o.emails } }) },
  fitness: { quiet: () => [{ fitness: { morning: false } }], off: (o) => !o.morning, wake: (o, also) => also ? null : { fitness: o } },
};
/** The row that remembers it: the one that does already, or the area's first. The morning's is ./moves/morning.ts's. */
async function rowFor(env: Env, account: string, area: Area): Promise<MoveRow | undefined> { const rows = await rowsIn(env, account, area === 'morning' ? 'notices' : area); return rows.find((r) => wasOf(r).older !== undefined || wasOf(r).hushed) ?? rows[0]; }
const hushed = async (env: Env, account: string, area: Area) => { const r = await rowFor(env, account, area); return r && wasOf(r).hushed ? r : undefined; };
/** Whether the other of the two that turn off Fitness's reminder has. */
const beside = async (env: Env, account: string, area: Area) => area === 'fitness' ? hushed(env, account, 'morning') : area === 'morning' ? hushed(env, account, 'fitness') : undefined;
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** What couldn't be asked is asked again later. */
const later = (e: unknown) => { if (!(e instanceof Refused) && !(e instanceof Unsure)) broke('hush', e); return undefined; };
const send = (env: Env, actor: Actor, body: object) => gen1Json(env, actor, 'account', NOTIFY, { method: 'PATCH', body: JSON.stringify(body) }).then(() => true, later);

async function quiet<A extends Area>(env: Env, actor: Actor, area: A, row: MoveRow): Promise<boolean> {
  const way = ways[area], read = () => as[area](env, actor).catch(later) as Promise<Olders[A] | undefined>, before = await read(); if (before === undefined) return false;
  const had = wasOf(row).older as Olders[A] | undefined, bodies = way.quiet(before), other = await beside(env, actor.account, area), was = structuredClone(before);
  // (Fitness's reminder may be off only because the other of the two turned it off: what they had is what that found)
  if (other && area === 'fitness') (was as Olders['fitness']).morning ||= !!(wasOf(other).older as Morning | undefined)?.fitness;
  if (other && area === 'morning') (was as Morning).fitness ||= !!(wasOf(other).older as Olders['fitness'] | undefined)?.morning;
  const older = await keepOlder(env, row, was);
  // (its evening summary goes on, from here: before it stops there)
  if (area === 'money' && wasOf(row).evening !== true && (older as Olders['money']).wrap && (older as Olders['money']).on && !await evening(env, actor, row, true)) return false;
  // (asked for even if it says it's off, when it was begun before: it may be what's usual that it says)
  if (bodies.length && (had !== undefined || !way.off(before))) {
    let sent: boolean | undefined = true; for (const b of bodies) if (sent) sent = await send(env, actor, b);
    const after = await read();
    if (!sent || after === undefined || !way.off(after)) {
      // (nothing there has changed, so there's nothing to keep; and if it was only the usual answer, it isn't kept as what they had)
      if (had === undefined && after !== undefined && equal(after, before)) await lay(env, row, { older: null }).run(); return false;
    }
  }
  await lay(env, row, { hushed: true }).run(); return true;
}
/** Has the evening's summary of their investments come from here, or no longer. Remembered first ('asked'), and only if it's this that turned it on: what they chose themselves stays. */
async function evening(env: Env, actor: Actor, row: MoveRow, on: boolean): Promise<boolean> {
  const plan = (body: { evening?: boolean }) => asking(env.CORE, actor, 'money.plan', { body }).then((r) => r.body, later); if (on) { const now = await plan({}); if (!now) return false; if (now.evening && !wasOf(row).evening) return true; await lay(env, row, { evening: 'asked' }).run(); }
  if (!await plan({ evening: on })) return false; await lay(env, row, { evening: on || null }).run(); return true;
}
/** Turns off what's said there about an area. False: it couldn't be done yet, or nothing here would tell them instead, so ask again. (An area's row in `moves` has to be there first) */
export async function quietOlder(env: Env, _d: Deps, actor: Actor, area: Loud): Promise<boolean> {
  // (rain and warnings are turned off by core, as they press for them: services/core/src/weather/older.ts)
  if (area === 'weather') return true; const row = await rowFor(env, actor.account, area); if (!row || wasOf(row).run) return false; if (wasOf(row).hushed) return true;
  if (actor.gen1gone) { await lay(env, row, { hushed: true }).run(); return true; }
  return !!actor.gen1 && await canTell(env, actor.account) && quiet(env, actor, area, row);
}
/** Puts back what was on. False: ask again. */
export async function wakeOlder(env: Env, _d: Deps, actor: Actor, area: Loud): Promise<boolean> {
  if (area === 'weather') return true; const row = await rowFor(env, actor.account, area), older = row && wasOf(row).older as Olders[Area] | null | undefined; if (!row) return true;
  if (older && !actor.gen1gone) {
    if (!actor.gen1) return false; const also = !!await beside(env, actor.account, area), body = (ways[area].wake as (o: unknown, also: boolean) => object | null)(older, also);
    // (what's left for the other of the two isn't looked at)
    if (body) { const sent = await send(env, actor, body), now = await as[area](env, actor).catch(later), of = (o: object) => area === 'morning' && also ? { ...o, fitness: null } : area === 'money' ? { ...o, on: null } : o; if (!sent || !now || !equal(of(now), of(older))) return false; }
  }
  if (wasOf(row).evening && !await evening(env, actor, row, false)) return false;
  await lay(env, row, { older: null, hushed: null }).run(); return true;
}

/* ---- someone who's leaving ---- */
/** Whether anything there is quiet because it's told of, or done, here; or may be, of weather, as only core knows that. */
export const quietThere = async (env: Env, account: string) => !!await env.DB.prepare("SELECT 1 x FROM moves WHERE account = ?1 AND (area = 'weather' AND state IN ('moved', 'returning') OR json_extract(was, '$.older') IS NOT NULL OR json_extract(was, '$.silenced') NOT IN ('{}') OR json_extract(was, '$.rules')) LIMIT 1").bind(account).first();
type Woken = Area | 'diary' | 'rules' | 'weather' | 'places'; const ROUSED = 'roused', roused = (h: Hands) => JSON.parse(h.recall(ROUSED) ?? '[]') as Woken[];
/** Has all of it told of there again: they've asked for this account to go, so nothing here will tell them, and they may be keeping the other. What it woke is remembered, in case they stay. False: ask again. */
export async function rouse(h: Hands, actor: Actor): Promise<boolean> {
  // (remembered before it's asked, and no longer said to be quiet: stopped between the two, it may or may not be)
  let all = true; const mark = (a: Woken) => h.remember(ROUSED, JSON.stringify([...new Set([...roused(h), a])]));
  for (const area of Object.keys(ways) as Area[]) { const row = await rowFor(h.env, h.account, area); if (!row || (wasOf(row).older ?? null) === null) continue; h.signal.throwIfAborted(); mark(area); await lay(h.env, row, { hushed: null }).run(); if (!await wakeOlder(h.env, h.d, actor, area)) all = false; }
  // (core remembers that it was, so if this stops before it's marked here, asking again says so too)
  if ((await rowsIn(h.env, h.account, 'weather')).some((r) => r.state === 'moved' || r.state === 'returning')) try { h.signal.throwIfAborted(); mark(await tellThere(h, actor) ? 'weather' : 'places'); } catch (e) { if (!(e instanceof Refused)) throw e; all = false; }
  const rows = await rowsIn(h.env, h.account, 'diary'); if (rows.some((r) => Object.keys(wasOf(r).silenced ?? {}).length)) { mark('diary'); if (!await ringThere(h, actor)) all = false; }
  // (and its rule that moves a ride does so again: core knows what it was set to)
  if (rows.some((r) => wasOf(r).rules)) { mark('rules'); await h.spread((await asking(h.env.CORE, actor, 'rules.move', { body: { back: true, quiet: true } })).touched); } return all;
}
/** They're staying after all: what was woken is made quiet again, if it still lives here. What can't be yet is looked at when they're next here. */
export async function quietAgain(h: Hands, actor: Actor): Promise<true> {
  const left: Woken[] = []; for (const area of roused(h)) {
    h.signal.throwIfAborted();
    // (the next reading of its reminders stops each that rings)
    if (area === 'diary') { h.ring('sync:gen1-reminders', h.d.now()); continue; }
    if (area === 'rules') { if ((await rowsIn(h.env, h.account, 'diary')).some((r) => r.state === 'moved' && wasOf(r).rules)) try { await h.spread((await asking(h.env.CORE, actor, 'rules.move', { body: { back: false, quiet: true } })).touched); } catch (e) { if (!(e instanceof Refused)) throw e; left.push(area); } continue; }
    if (area === 'weather' || area === 'places') {
      if (!(await rowsIn(h.env, h.account, 'weather')).some((r) => r.state === 'moved')) continue;
      // (one it says no to is somewhere that isn't a place here any more: the older one goes on telling them, and Weather offers to)
      try { if (!await placesHere(h, actor) || area === 'weather' && !await canTell(h.env, h.account, true)) left.push(area); else if (area === 'weather') await tellHere(h, actor); } catch (e) { if (!(e instanceof Refused)) throw e; if (e.code !== 'cannot') left.push(area); } continue;
    }
    if ((await rowFor(h.env, h.account, area))?.state === 'moved' && !await quietOlder(h.env, h.d, actor, area)) left.push(area);
  }
  h.remember(ROUSED, left.length ? JSON.stringify(left) : null); return true;
}
