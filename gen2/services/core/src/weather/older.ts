// The Weather in the first InFlite: what it still tells someone of, and changing that. Nothing else there is ever changed.
// Being told from here in its place is ./choices.ts. Going back, theirs are on again before ours go, so that somebody
// always tells them.
import { Refused, type Actor, type AnswerOf } from '@inflite/contract';
import { gen1Json } from '@inflite/server';
import type { Env } from '../env.ts';
import { HOUR, MIN } from '../views/when.ts';
import { apart, kept } from './forecast.ts';
import { cameHere, keysHere, spotOf } from './places.ts';

type Spot = { name: string; lat: number; lon: number };
/** What it tells someone of, and where, as it keeps it. */
export interface OldNotify { places: (Spot & { rain: boolean; warn: boolean })[]; brief: Spot | null; briefAt: string; email: { warn: boolean; brief: boolean } }
type OldPlace = OldNotify['places'][number];
/** (whether they said to leave it so is kept here, by choices.ts) */
export type Older = Omit<NonNullable<AnswerOf<'weather.choices'>['older']>, 'left'> | null;
/** All that Weather keeps for them there. `ver` is 0 until they've ever used it. */
export interface Theirs { ver: number; data: { places: unknown[]; settings: Record<string, unknown> | null; notify: OldNotify } & Record<string, unknown>; /** how many devices are told */ devices: number }

const ME = '/api/weather/me', record = (v: unknown): Record<string, unknown> | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
function notifyOf(v: unknown): OldNotify {
  const n = record(v) ?? {}, email = record(n.email), brief = record(n.brief);
  return { places: (Array.isArray(n.places) ? n.places : []).flatMap((p) => { const at = spotOf(p); return at && (p.rain || p.warn) ? [{ ...p, name: at.label, lat: at.lat, lon: at.lon, rain: !!p.rain, warn: !!p.warn }] : []; }), brief: brief as Spot | null, briefAt: typeof n.briefAt === 'string' ? n.briefAt : '07:00', email: { warn: !!email?.warn, brief: !!email?.brief } };
}
/** What it has now. An answer that isn't theirs, or isn't one at all, is a refusal, and never taken for "nothing". */
export async function theirs(env: Env, actor: Actor): Promise<Theirs> {
  if (!actor.gen1) throw new Refused('source_signed_out');
  const a = await gen1Json<Record<string, unknown>>(env, actor, 'weather', ME), data = record(a?.data), ver = a?.ver ?? 0;
  if (a?.signedIn === false || typeof a?.id === 'string' && a.id !== actor.gen1.id) throw new Refused('source_signed_out');
  if (a?.signedIn !== true || !data || !Array.isArray(data.places) || typeof ver !== 'number') throw new Refused('source_down');
  // (what it answers when what it keeps can't be read: written over with an empty list, it would be gone)
  if (ver > 0 && !record(data.settings) && !data.places.length) throw new Refused('cannot', 'What the older InFlite keeps for Weather couldn’t be read, so it stays there for now.');
  return { ver, data: { ...data, places: data.places, settings: record(data.settings), notify: notifyOf(data.notify) }, devices: Array.isArray(a.devices) ? a.devices.length : 0 };
}

/* ---- what it still tells them ---- */
/** What really reaches them: rain on their devices, warnings there and by email. */
const reaching = ({ devices, data: { notify: n } }: Theirs) => n.places.map((p) => ({ ...p, rain: p.rain && devices > 0, warn: p.warn && (devices > 0 || n.email.warn) })).filter((p) => p.rain || p.warn);
/** The same, in words; null when that's nothing. */
export function saidOf(t: Theirs): Omit<NonNullable<Older>, 'ready'> | null {
  const all = reaching(t), names = (k: 'rain' | 'warn') => [...new Set(all.filter((p) => p[k]).map((p) => p.name))], warn = names('warn'); return all.length ? { rain: names('rain'), warn, emails: warn.length > 0 && t.data.notify.email.warn } : null;
}
const cached = (account: string) => `older1:${account}`, forget = (db: D1Database, account: string) => db.prepare('DELETE FROM cache WHERE key = ?1').bind(cached(account));
/** What it still tells them of rain and warnings, in words to show; null when that's nothing, or it's told from here now. Refused when it isn't known. */
export async function olderOf(env: Env, actor: Actor, now: number): Promise<Older> {
  if (!actor.gen1) return null; const [said, ready] = await Promise.all([kept(env.DB, cached(actor.account), now, 10 * MIN, 24 * HOUR, async () => saidOf(await theirs(env, actor))), cameHere(env.DB, actor.account)]);
  return said && { ...said, ready };
}

/* ---- changing it ---- */
const at = (p: { lat: number; lon: number }) => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`, spot = (p: Spot | null) => p && at(p);
/** Two of them that come to the same, however each was written down. */
const alike = (a: OldNotify, b: OldNotify) => { const key = (n: OldNotify) => JSON.stringify([n.places.map((p) => [at(p), p.rain, p.warn].join()).sort(), spot(n.brief), n.briefAt, n.email.warn, n.email.brief]); return key(a) === key(b); };
/** Changes what it tells them, and gives what that was, for putting back. `change` is given it as it is now, perhaps more than once, and answers with only what's to be different. It's read again after, so what comes back is so. A refusal may still have changed it, if it couldn't be. */
export async function oldNotify(env: Env, actor: Actor, change: (now: OldNotify) => Partial<OldNotify>): Promise<OldNotify> {
  for (let turn = 0; ; turn++) {
    const { ver, data } = await theirs(env, actor), was = data.notify, next = { ...was, ...change(was) }; if (alike(was, next)) return was;
    let wrong: unknown; try { await gen1Json(env, actor, 'weather', ME, { method: 'PUT', body: JSON.stringify({ base: ver, owner: actor.gen1!.id, data: { ...data, notify: next } }) }); } catch (e) { if (!turn && e instanceof Refused && e.code === 'changed_elsewhere') continue; wrong = e; }
    await forget(env.DB, actor.account).run(); if (alike((await theirs(env, actor)).data.notify, next)) return was;
    throw wrong ?? new Refused('source_down');
  }
}

/* ---- and put back ---- */
/** What it told them of before that was turned off there (./choices.ts), in `crossings.kept`. */
const offOf = async (db: D1Database, account: string) => { const v = await db.prepare("SELECT json_extract(kept, '$.notices') AS v FROM crossings WHERE account = ?1 AND area = 'weather'").bind(account).first<string | null>('v'); return v ? notifyOf(JSON.parse(v)) : null; };
/** Both, a place once, with whatever either has on. Twelve is the most it takes. */
const both = (a: OldPlace[], b: OldPlace[]) => { const all = new Map(a.map((p) => [at(p), p])); for (const p of b) { const had = all.get(at(p)); all.set(at(p), had ? { ...had, rain: had.rain || p.rain, warn: had.warn || p.warn } : p); } return [...all.values()].slice(0, 12); };
/** Has it tell them again, of what it told them before that was turned off, and takes what it tells of now from here: for going back, and for leaving. Nothing here changes unless it does, and what it won't tell of stays. How many of those places it tells of, or did the last time, until they've moved again. */
export async function giveBack(env: Env, actor: Actor, now: number): Promise<number> {
  const db = env.DB, me = actor.account, off = await offOf(db, me); if (!off) return await db.prepare("SELECT json_extract(kept, '$.gave') AS n FROM crossings WHERE account = ?1 AND area = 'weather'").bind(me).first<number | null>('n') ?? 0;
  let there: OldPlace[] = []; await oldNotify(env, actor, (n) => ({ places: there = both(n.places, off.places), email: { ...n.email, warn: n.email.warn || off.email.warn } }));
  // (all that are near enough to be one of them, or it might be told of from both)
  const all = await keysHere(env, actor), keys = (k: 'rain' | 'warn') => JSON.stringify(all.filter((h) => there.some((p) => p[k] && apart(h, p) <= 2)).map((h) => h.key)), rain = keys('rain'), warn = keys('warn'), n = off.places.filter((p) => there.some((t) => at(t) === at(p))).length;
  const without = (k: 'rain' | 'warn', i: number) => `'$.${k}', json((SELECT json_group_array(value) FROM json_each(data, '$.${k}') WHERE value NOT IN (SELECT value FROM json_each(?${i}))))`;
  await db.batch([db.prepare(`UPDATE weather_choices SET data = json_set(data, ${without('rain', 2)}, ${without('warn', 3)}), updated = ?4 WHERE account = ?1`).bind(me, rain, warn, now), db.prepare("DELETE FROM weather_told WHERE account = ?1 AND place IN (SELECT value FROM json_each(CASE kind WHEN 'rain' THEN ?2 ELSE ?3 END))").bind(me, rain, warn), db.prepare("UPDATE crossings SET kept = json_set(json_remove(kept, '$.notices', '$.due'), '$.gave', ?2) WHERE account = ?1 AND area = 'weather'").bind(me, n), forget(db, me)]);
  return n;
}
