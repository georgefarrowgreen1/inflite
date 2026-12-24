// What someone wants from Weather: where to be told of rain and warnings, what they like to be outside for, and their solar panels. And being told
// from here in place of the first InFlite, which is one press of theirs: at every step of it they're told by one or the other. Where Weather has
// to be here nobody presses (`itself`), and it's the other way about: there it has stopped, and is known to have, before anything's on here.
import { Refused, type Actor, type AnswerOf } from '@inflite/contract';
import { newId, type Context, type Handlers } from '@inflite/server';
import { broke, type Env } from '../env.ts';
import { said, type Together } from '../journal.ts';
import { visible } from '../spaces.ts';
import { commit, journalled, laid, Stale } from '../store.ts';
import { count, listOf } from '../views/say.ts';
import { apart, type Spot } from './forecast.ts';
import { oldNotify, olderOf, saidOf, theirs, type OldNotify, type Older } from './older.ts';
import { homeOf, keyAt } from './places.ts';
import { olderSun, stopOlder, sunOf, sunThere, toKm } from './solar.ts';
import { USUAL } from './times.ts';

type Chosen = AnswerOf<'weather.choices'>; export type Choices = Chosen['choices'];
/** Somewhere someone can be told about: their home, or a place they've saved. */
export interface Place extends Spot { key: string }
/** As it's kept. `left`: they said to leave the older one as it is. */
type Kept = Partial<Choices> & { left?: true };
const MOST = 12, NEAR = 2;

/** Home, then every place that's saved where they can see it. */
async function theirPlaces(env: Env, actor: Actor, now: number): Promise<Place[]> {
  const [home, spaces] = await Promise.all([homeOf(env, actor, now), visible(env.DB, actor)]), { results } = await env.DB.prepare("SELECT id, title, json_extract(data, '$.lat') lat, json_extract(data, '$.lon') lon FROM items WHERE type = 'place' AND deleted IS NULL AND json_extract(data, '$.saved') = 1 AND space IN (SELECT value FROM json_each(?1)) ORDER BY title COLLATE NOCASE, id LIMIT 200").bind(JSON.stringify(spaces)).all<{ id: string; title: string; lat: number; lon: number }>();
  return [...home ? [{ key: 'home', label: home.label || 'Home', lat: home.lat, lon: home.lon }] : [], ...results.map((r) => ({ key: r.id, label: r.title, lat: r.lat, lon: r.lon }))];
}
const keptOf = async (db: D1Database, account: string): Promise<Kept | null> => { const v = await db.prepare('SELECT data FROM weather_choices WHERE account = ?1').bind(account).first<string>('data'); return v ? JSON.parse(v) as Kept : null; };
/** Whether the home they chose is only known from the first generation, which isn't saying just now. It's still theirs, and nothing's let go of for that. */
const unsureOf = (actor: Actor, had: Kept | null, places: Place[]) => !!actor.gen1 && !actor.home && !places.some((p) => p.key === 'home') && [...had?.rain ?? [], ...had?.warn ?? []].includes('home');
/** What they've chosen, of the places that are still theirs. With nothing chosen, only the places come back. */
export async function chosenBy(env: Env, actor: Actor, now: number): Promise<{ choices: Choices; places: Place[]; unsure: boolean; left: boolean }> {
  const [had, places] = await Promise.all([keptOf(env.DB, actor.account), theirPlaces(env, actor, now)]), unsure = unsureOf(actor, had, places), still = (keys: string[] = []) => keys.filter((k) => places.some((p) => p.key === k) || unsure && k === 'home');
  return { places, unsure, left: !!had?.left, choices: { rain: still(had?.rain), warn: still(had?.warn), outings: had?.outings ?? USUAL, also: had?.also ?? [], roofs: had?.roofs ?? [], sun: !!had?.sun && !!had.roofs?.length, commute: had?.commute ?? null, page: had?.page ?? null } };
}
/** Whether they've ever chosen to be told of anything, which is all that has to be read for someone who hasn't. */
export const choseAny = async (db: D1Database, account: string) => { const had = await keptOf(db, account); return !!(had?.rain?.length || had?.warn?.length || had?.sun && had.roofs?.length); };
/** Puts these in place of what was there, and leaves the rest. It's one statement, so two devices at once can't undo each other. A place that's turned off is begun afresh if it's ever turned on again. */
async function put(db: D1Database, account: string, now: number, set: { [K in keyof Kept]: Kept[K] | null }, also: D1PreparedStatement[] = []): Promise<void> {
  await db.batch([db.prepare("INSERT INTO weather_choices (account, data, updated) VALUES (?1, json_patch('{}', ?2), ?3) ON CONFLICT (account) DO UPDATE SET data = json_patch(data, ?2), updated = ?3").bind(account, JSON.stringify(set), now),
    ...set.warn ? [db.prepare("DELETE FROM weather_told WHERE account = ?1 AND kind = 'base' AND place NOT IN (SELECT value FROM json_each(?2))").bind(account, JSON.stringify(set.warn))] : [], ...also]);
}
/** The answer to all three. The older one not answering says nothing about it, and takes nothing else with it. */
async function answer(env: Env, actor: Actor, now: number, older: Older | Promise<Older> = olderOf(env, actor, now)): Promise<Chosen> {
  const quietly = (e: unknown) => { if (!(e instanceof Refused)) broke('weather:older', e); return null; }, [{ choices, places, unsure, left }, old] = await Promise.all([chosenBy(env, actor, now), Promise.resolve(older).catch(quietly)]), sun = choices.roofs.length ? await olderSun(env, actor, now).catch(quietly) : null, had = old && (await crossedOf(env.DB, actor.account))?.kept;
  return { choices, places: [...unsure ? [{ key: 'home', label: 'Home' }] : [], ...places.map(({ key, label }) => ({ key, label }))], older: old && { ...old, left, ...had?.notices && !had.due && { stays: true as const } }, olderSun: sun };
}

/* ---- being told from here ---- */
/** What a move keeps of theirs, with the rest of what came across. `notices` and `sun`: what the older one told them of before it was stopped there. `due` and `sunDue`: it's being stopped, or has been, and these aren't on here yet. */
interface Crossed { notices?: OldNotify; due?: Pick<Choices, 'rain' | 'warn'>; sun?: boolean; sunDue?: boolean }
const crossedOf = async (db: D1Database, account: string): Promise<{ on: boolean; kept: Crossed } | null> => { const r = await db.prepare("SELECT state, kept FROM crossings WHERE account = ?1 AND area = 'weather'").bind(account).first<{ state: string; kept: string }>(); return r && { on: r.state === 'on', kept: JSON.parse(r.kept) as Crossed }; };
/** Writes those down, or forgets what's undefined. */
function note(db: D1Database, account: string, set: { [K in keyof Crossed]: Crossed[K] | undefined }): D1PreparedStatement {
  const all = Object.entries(set), gone = all.filter(([, v]) => v === undefined), held = all.filter(([, v]) => v !== undefined), left = gone.length ? `json_remove(kept, ${gone.map(([k]) => `'$.${k}'`).join(', ')})` : 'kept';
  return db.prepare(`UPDATE crossings SET kept = json_set(${left}${held.map(([k], i) => `, '$.${k}', json(?${i + 2})`).join('')}) WHERE account = ?1 AND area = 'weather'`).bind(account, ...held.map(([, v]) => JSON.stringify(v)));
}
/** What it was there, with what an earlier time brought, which has been turned off there since and is still theirs to have back. */
const withHad = (n: OldNotify, had?: OldNotify): OldNotify => ({ ...n, places: [...n.places, ...(had?.places ?? []).filter((p) => !n.places.some((x) => x.name === p.name && apart(x, p) <= NEAR))], email: { ...n.email, warn: n.email.warn || !!had?.email.warn } });
const once = <T>(all: T[]) => [...new Set(all)], onAt = (n: OldNotify) => n.places.filter((p) => p.rain || p.warn), DOWN = 'The older InFlite didn’t answer, so nothing has changed.';
/** Which of ours each of theirs is. */
function matched(there: OldNotify, places: Place[]) {
  const pairs = onAt(there).map((p) => ({ p, ours: keyAt(places, p) }));
  const keys = (of: 'rain' | 'warn') => pairs.flatMap((x) => x.ours && x.p[of] ? [x.ours.key] : []);
  return { rain: keys('rain'), warn: keys('warn'), rest: pairs.filter((x) => !x.ours).map((x) => x.p) };
}
/** Theirs is written here first, then turned off there, so that stopped at any point they're told twice at the worst. If it can't be turned off there, it's taken back here. What it was is kept with the rest of what came across, before anything's changed, for putting back. */
async function bring(env: Env, actor: Actor, now: number): Promise<void> {
  const db = env.DB, me = actor.account, look = () => oldNotify(env, actor, () => ({})); let there: OldNotify; try { there = await look(); } catch (e) { if (!(e instanceof Refused)) broke('weather:bring', e); throw new Refused('source_down', DOWN); }
  if (!onAt(there).length && !there.email.warn) return; const [{ choices: was, places, left }, row] = await Promise.all([chosenBy(env, actor, now), crossedOf(db, me)]); if (!row) throw new Refused('cannot', NOT_YET);
  const had = row.kept.notices, keep = (notices: OldNotify | undefined) => note(db, me, { notices }).run();
  const write = async (n: OldNotify) => {
    const { rain, warn } = matched(n, places); await keep(withHad(n, had)); await put(db, me, now, { rain: once([...was.rain, ...rain]).slice(0, MOST), warn: once([...was.warn, ...warn]).slice(0, MOST), left: null });
  };
  const { rain, warn, rest } = matched(there, places), many = rest.length > 1;
  if (rest.length && !rain.length && !warn.length) throw new Refused('cannot', `${listOf(rest.map((p) => p.name || 'One of them'))} ${many ? 'aren’t among' : 'isn’t one of'} your places here. Save ${many ? 'them' : 'it'} first, then try again.`);
  if ([[...was.rain, ...rain], [...was.warn, ...warn]].some((all) => once(all).length > MOST)) throw new Refused('cannot', `That would be more than ${MOST} places. Turn some off here first.`);
  await write(there);
  // (somewhere that isn't a place here stays on there: turned off, nobody would tell them of it. And the briefing isn't Weather's to touch)
  const stop = (n: OldNotify): Partial<OldNotify> => { const { rest } = matched(n, places); return { places: rest, ...rest.some((p) => p.warn) ? {} : { email: { ...n.email, warn: false } } }; }, done = (n: OldNotify) => { const m = matched(n, places); return !m.rain.length && !m.warn.length && (!n.email.warn || m.rest.some((p) => p.warn)); };
  let last: OldNotify; try { last = await oldNotify(env, actor, stop); } catch (e) {
    if (!(e instanceof Refused)) broke('weather:bring', e);
    // (it may have done it and not been able to say so. While that can't be told, being told by both is better than by neither)
    const after = await look().catch(() => null); if (!after || done(after)) return;
    await put(db, me, now, { rain: was.rain, warn: was.warn, ...left && { left } }); await keep(had); throw new Refused('source_down', DOWN);
  }
  // (changed there between being read and being turned off)
  if (JSON.stringify([last.places, last.email]) !== JSON.stringify([there.places, there.email])) await write(last);
}

/* ---- with nobody pressing ---- */
type OldPlace = OldNotify['places'][number]; type Both = Pick<Choices, 'rain' | 'warn'>; const NO = 'The older InFlite didn’t answer.';
/** What theirs come to here, beside what's on already, and what stays with the older one: somewhere they've taken off here, or more than there may be. */
function share(there: OldNotify, places: Place[], on: Both): Both & { stay: OldPlace[] } {
  const got: Both = { rain: [...on.rain], warn: [...on.warn] }, stay: OldPlace[] = [];
  for (const p of onAt(there)) { const ours = keyAt(places, p), left = { ...p }; if (ours) for (const k of ['rain', 'warn'] as const) if (p[k] && (got[k].includes(ours.key) || got[k].length < MOST)) { got[k] = once([...got[k], ours.key]); left[k] = false; } if (left.rain || left.warn) stay.push(left); }
  return { ...got, stay };
}
/** Saves these here, as places of theirs: it tells them of somewhere that isn't among those they'd saved there. */
async function saved(c: Context<'weather.bring', Env>, all: OldPlace[]): Promise<Place[]> {
  const db = c.env.DB, me = c.actor.account, writes = all.map((p) => ({ was: null, now: laid(c, { type: 'place', title: p.name, data: { lat: p.lat, lon: p.lon, saved: true } }, newId('plc'), me) }));
  // (two of these at once, and only the first makes any)
  const guard = db.prepare("INSERT INTO guard (ok) SELECT NOT EXISTS (SELECT 1 FROM items i JOIN json_each(?2) w WHERE i.space = ?1 AND i.type = 'place' AND i.deleted IS NULL AND json_extract(i.data, '$.lat') = json_extract(w.value, '$.lat') AND json_extract(i.data, '$.lon') = json_extract(w.value, '$.lon') AND json_extract(i.data, '$.saved') = 1 AND i.id NOT IN (SELECT value FROM json_each(?3)))").bind(me, JSON.stringify(all), JSON.stringify(writes.map((w) => w.now.id)));
  try { await commit(db, writes, [guard, ...journalled(db, [{ ...said(c, me, `Brought ${all.length === 1 ? `“${all[0]!.name}”` : count(all.length, 'place')} from the older InFlite`, 'connector', 'The older InFlite'), before: JSON.stringify({ type: 'place', source: 'inflite' } satisfies Together) }])]); } catch (e) { throw e instanceof Stale ? new Refused('busy') : e; }
  for (const w of writes) c.touch(me, 'items', w.now.seq); return writes.map(({ now: { id } }, i) => ({ key: id, label: all[i]!.name, lat: all[i]!.lat, lon: all[i]!.lon }));
}
/** Brings all three with nobody pressing: stopped there, and known to have, before they're on here. What's to be on is written down first, so that stopped at any point the next time goes on from it. What they've said already, here, stands. */
async function over(c: Context<'weather.bring', Env>): Promise<void> {
  const { env, actor } = c, db = env.DB, me = actor.account, now = +c.now, row = await crossedOf(db, me); if (!row?.on) throw new Refused('cannot', NOT_YET);
  const { kept } = row, look = () => theirs(env, actor), down = (e: unknown): never => { if (!(e instanceof Refused)) broke('weather:over', e); throw e instanceof Refused && e.code !== 'source_down' ? e : new Refused('source_down', NO); }, there = await look().catch(down), { choices: on, places: ours, left } = await chosenBy(env, actor, now);
  if (kept.due || !left && !kept.notices && saidOf(there)) {
    // (the ones they've taken off here since, or it would all come back)
    const { results } = await db.prepare("SELECT json_extract(c.raw, '$.lat') AS lat, json_extract(c.raw, '$.lon') AS lon FROM carried c JOIN items i ON i.id = coalesce(c.item, json_extract(c.more, '$.item')) WHERE c.account = ?1 AND c.area = 'weather' AND c.state = 'here' AND (i.deleted IS NOT NULL OR json_extract(i.data, '$.saved') IS 0)").bind(me).all<{ lat: number; lon: number }>();
    const n = there.data.notify, fresh = onAt(n).filter((p) => !keyAt(ours, p) && !results.some((g) => apart(g, p) <= NEAR)), places = fresh.length ? [...ours, ...await saved(c, fresh)] : ours;
    const was: Both = { rain: once([...on.rain, ...kept.due?.rain ?? []]), warn: once([...on.warn, ...kept.due?.warn ?? []]) }, dueOf = (x: Both): Both => ({ rain: x.rain.filter((k) => !on.rain.includes(k)), warn: x.warn.filter((k) => !on.warn.includes(k)) });
    /** Theirs, with what comes turned off. (The morning's briefing isn't Weather's to touch) */
    const less = (x: OldNotify): Partial<OldNotify> => { const { stay } = share(x, places, was); return { places: stay, ...stay.some((p) => p.warn) ? {} : { email: { ...x.email, warn: false } } }; }, comes = (x: OldNotify) => JSON.stringify(share(x, places, was).stay) !== JSON.stringify(onAt(x)) || !!less(x).email && x.email.warn;
    let last = n; if (comes(n)) {
      await note(db, me, { notices: withHad(n, kept.notices), due: dueOf(share(n, places, was)) }).run();
      try { last = await oldNotify(env, actor, less); } catch (e) { const after = await look().catch(() => null); /* (known to be going on there: nothing's begun, and what they change there meanwhile is theirs) */ if (after && comes(after.data.notify)) await note(db, me, { notices: kept.notices, due: kept.due }).run(); if (!after || comes(after.data.notify)) down(e); }
    } if (comes(n) || kept.due) {
      const got = share(last, places, was), { choices: at } = await chosenBy(env, actor, now); await put(db, me, now, { rain: once([...at.rain, ...got.rain]).slice(0, MOST), warn: once([...at.warn, ...got.warn]).slice(0, MOST) }, [note(db, me, { ...comes(n) && { notices: withHad(last, kept.notices) }, due: undefined })]); c.touch(me, 'account');
    }
  }
  // the sun on their panels, if they've any here: it's a switch of its own there
  const sun = sunOf(there); if (kept.sunDue || on.roofs.length && sun && (on.sun || !left && !kept.sun)) {
    if (sun) { await note(db, me, { sun: true, sunDue: true }).run(); try { await sunThere(env, actor, false); } catch (e) { const after = await look().catch(() => null); if (after && sunOf(after)) await note(db, me, { sun: kept.sun, sunDue: kept.sunDue }).run(); if (!after || sunOf(after)) down(e); } }
    await put(db, me, now, { sun: true }, [note(db, me, { sunDue: undefined })]); c.touch(me, 'account');
  }
}
/** Told of the sun on their panels from here, it's stopped there. If it can't be just now they're told by both, which the answer says, and turning it on again tries again. */
const sunFromHere = (env: Env, actor: Actor, now: number) => stopOlder(env, actor, now).catch((e) => { if (!(e instanceof Refused)) broke('weather:sun', e); });
const NOT_YET = 'Your places haven’t come across yet. Once they have, you can be told about them from here.';

export const choiceViews: Pick<Handlers<'core', Env>, 'weather.choices' | 'weather.choose' | 'weather.bring'> = {
  'weather.choices': (c) => answer(c.env, c.actor, +c.now),
  async 'weather.choose'(c) {
    const { rain, warn, outings, also, roofs, sun, commute, page } = c.body, now = +c.now, [had, places] = await Promise.all([keptOf(c.env.DB, c.actor.account), theirPlaces(c.env, c.actor, now)]), unsure = unsureOf(c.actor, had, places);
    // (one that was theirs and has gone is let go of. One that never was isn't here, as far as they're told)
    const theirs = (keys: string[], before: string[] = []) => once(keys).filter((k) => { if (places.some((p) => p.key === k)) return true; if (before.includes(k)) return unsure && k === 'home'; throw k === 'home' ? new Refused('cannot', 'Set your home first, then choose what to be told about it.') : new Refused('not_found', 'That place isn’t here any more.'); });
    // (or it would stop there, with nothing here to tell them of)
    if (sun && !(roofs ?? had?.roofs)?.length) throw new Refused('cannot', 'Add your solar panels first, then choose to be told about them.');
    await put(c.env.DB, c.actor.account, now, { ...rain && { rain: theirs(rain, had?.rain) }, ...warn && { warn: theirs(warn, had?.warn) }, ...outings && { outings: once(outings) }, ...also && { also: once(also) }, ...commute !== undefined && { commute }, ...page !== undefined && { page: page && { order: once(page.order), off: once(page.off) } },
      // (with no panels left there's nothing to be told of, and those they add another day are theirs to say so about)
      ...roofs && { roofs: [...new Map(roofs.map((r) => [r.id, toKm(r)])).values()] }, ...(roofs && !roofs.length ? { sun: false } : sun !== undefined ? { sun } : {}) });
    if (sun) await sunFromHere(c.env, c.actor, now);
    // (which rings live's clock for it, and tells their other screens)
    c.touch(c.actor.account, 'account'); return answer(c.env, c.actor, now);
  },
  async 'weather.bring'(c) {
    const now = +c.now; if (!c.body.yes) { await put(c.env.DB, c.actor.account, now, { left: true }); c.touch(c.actor.account, 'account'); return answer(c.env, c.actor, now); }
    if (c.body.itself) { await over(c); return answer(c.env, c.actor, now); }
    let older: Older; try { older = await olderOf(c.env, c.actor, now); } catch (e) { if (!(e instanceof Refused)) broke('weather:older', e); throw new Refused('source_down', DOWN); }
    // (pressed twice, or on two devices: it's done already)
    if (older) { if (!older.ready) throw new Refused('cannot', NOT_YET); await bring(c.env, c.actor, now);
      // (what it tells them of their panels comes too: it's the weather, and they've said they want that from here)
      if ((await chosenBy(c.env, c.actor, now)).choices.roofs.length && await olderSun(c.env, c.actor, now).catch(() => null)) { await put(c.env.DB, c.actor.account, now, { sun: true }); await sunFromHere(c.env, c.actor, now); }
      c.touch(c.actor.account, 'account'); } return answer(c.env, c.actor, now);
  },
};
