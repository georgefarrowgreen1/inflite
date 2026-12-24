// What someone wants from Weather: where to be told of rain and warnings, what they like to be outside for, and their solar panels. And being told
// from here in place of the first InFlite, which is one press of theirs: at every step of it they're told by one or the other.
import { Refused, type Actor, type AnswerOf } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import { broke, type Env } from '../env.ts';
import { visible } from '../spaces.ts';
import { listOf } from '../views/say.ts';
import { apart, type Spot } from './forecast.ts';
import { oldNotify, olderOf, type OldNotify, type Older } from './older.ts';
import { homeOf, keyAt } from './places.ts';
import { olderSun, stopOlder, toKm } from './solar.ts';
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
async function put(db: D1Database, account: string, now: number, set: { [K in keyof Kept]: Kept[K] | null }): Promise<void> {
  await db.batch([db.prepare("INSERT INTO weather_choices (account, data, updated) VALUES (?1, json_patch('{}', ?2), ?3) ON CONFLICT (account) DO UPDATE SET data = json_patch(data, ?2), updated = ?3").bind(account, JSON.stringify(set), now),
    ...set.warn ? [db.prepare("DELETE FROM weather_told WHERE account = ?1 AND kind = 'base' AND place NOT IN (SELECT value FROM json_each(?2))").bind(account, JSON.stringify(set.warn))] : []]);
}
/** The answer to all three. The older one not answering says nothing about it, and takes nothing else with it. */
async function answer(env: Env, actor: Actor, now: number, older: Older | Promise<Older> = olderOf(env, actor, now)): Promise<Chosen> {
  const quietly = (e: unknown) => { if (!(e instanceof Refused)) broke('weather:older', e); return null; }, [{ choices, places, unsure, left }, old] = await Promise.all([chosenBy(env, actor, now), Promise.resolve(older).catch(quietly)]), sun = choices.roofs.length ? await olderSun(env, actor, now).catch(quietly) : null;
  return { choices, places: [...unsure ? [{ key: 'home', label: 'Home' }] : [], ...places.map(({ key, label }) => ({ key, label }))], older: old && { ...old, left }, olderSun: sun };
}

/* ---- being told from here ---- */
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
  if (!onAt(there).length && !there.email.warn) return; const [{ choices: was, places, left }, row] = await Promise.all([chosenBy(env, actor, now), db.prepare("SELECT kept FROM crossings WHERE account = ?1 AND area = 'weather'").bind(me).first<{ kept: string }>()]); if (!row) throw new Refused('cannot', NOT_YET);
  const had = (JSON.parse(row.kept) as { notices?: OldNotify }).notices, keep = (n: OldNotify | undefined) => (n ? db.prepare("UPDATE crossings SET kept = json_set(kept, '$.notices', json(?2)) WHERE account = ?1 AND area = 'weather'").bind(me, JSON.stringify(n)) : db.prepare("UPDATE crossings SET kept = json_remove(kept, '$.notices') WHERE account = ?1 AND area = 'weather'").bind(me)).run();
  const write = async (n: OldNotify) => {
    const { rain, warn } = matched(n, places);
    // (what an earlier press brought has been turned off there since, and is still theirs to have back)
    await keep({ ...n, places: [...n.places, ...(had?.places ?? []).filter((p) => !n.places.some((x) => x.name === p.name && apart(x, p) <= NEAR))], email: { ...n.email, warn: n.email.warn || !!had?.email.warn } }); await put(db, me, now, { rain: once([...was.rain, ...rain]).slice(0, MOST), warn: once([...was.warn, ...warn]).slice(0, MOST), left: null });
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
    let older: Older; try { older = await olderOf(c.env, c.actor, now); } catch (e) { if (!(e instanceof Refused)) broke('weather:older', e); throw new Refused('source_down', DOWN); }
    // (pressed twice, or on two devices: it's done already)
    if (older) { if (!older.ready) throw new Refused('cannot', NOT_YET); await bring(c.env, c.actor, now);
      // (what it tells them of their panels comes too: it's the weather, and they've said they want that from here)
      if ((await chosenBy(c.env, c.actor, now)).choices.roofs.length && await olderSun(c.env, c.actor, now).catch(() => null)) { await put(c.env.DB, c.actor.account, now, { sun: true }); await sunFromHere(c.env, c.actor, now); }
      c.touch(c.actor.account, 'account'); } return answer(c.env, c.actor, now);
  },
};
