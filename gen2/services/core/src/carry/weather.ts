// Saved places, home, and what someone chose in Weather. Each place there becomes one here, unless it's here already or is
// home. They can be told apart there only by where they are, to two decimals, so that's what a row goes by. What it still
// tells them of is moved by their own press (../weather/older.ts), and goes back with this.
import { Commute, Outing, Refused, UnitsKept, type AnswerOf, type PagePart } from '@inflite/contract';
import { newId, type Context } from '@inflite/server';
import type { Env } from '../env.ts';
import { said, type Together } from '../journal.ts';
import { commit, journalled, laid, Stale, type Write } from '../store.ts';
import { giveBack, saidOf, theirs, type Theirs } from '../weather/older.ts';
import { keyAt, keysHere, spotOf } from '../weather/places.ts';
import { roofsFrom, sunBack, sunOf } from '../weather/solar.ts';
import { count, listOf } from '../views/say.ts';
import type { Mover } from './run.ts';

type C = Context<'carry.run', Env>;
type Said = AnswerOf<'carry.run'>;
interface Crossing { state: 'copying' | 'checked' | 'on' | 'back'; revision: number | null; tries: number; switched: number | null }
/** `kind`: a place to be made here; or `same`, one that's here already; or `home`, which is no item as well, or it would be listed twice. */
type Kind = 'place' | 'same' | 'home';
interface Row { ref: string; kind: Kind; item: string | null; raw: string; more: string; state: 'copied' | 'here' | 'stuck'; /** its item, or the one it's the same as: 1 it's here, 0 it's been removed since, or taken off, null there's none */ live: number | null }
const ME = "account = ?1 AND area = 'weather'", crossing = (db: D1Database, me: string) => db.prepare(`SELECT state, revision, tries, switched FROM crossings WHERE ${ME}`).bind(me).first<Crossing>();
const rowsOf = async (db: D1Database, me: string) => (await db.prepare(`SELECT c.ref, c.kind, c.item, c.raw, c.more, c.state, i.deleted IS NULL AND json_extract(i.data, '$.saved') IS NOT 0 AS live, i.id FROM carried c LEFT JOIN items i ON i.id = coalesce(c.item, json_extract(c.more, '$.item')) WHERE c.account = ?1 AND c.area = 'weather'`).bind(me).all<Row & { id: string | null }>()).results.map(({ id, ...r }): Row => ({ ...r, live: id ? r.live : null }));
const isHere = (r: Row) => r.state === 'here' && (r.kind === 'place' ? r.live === 1 : r.live !== 0);

/* ---- as it is there ---- */
interface Found { ref: string; name: string; lat: number; lon: number; raw: string; /** it says where it is */ ok: boolean }
/** Its places in order, each once, as 1.0 tells them apart. */
function foundIn(list: unknown[]): Found[] {
  const by = new Map<string, Found>();
  list.forEach((p, i) => { const at = spotOf(p as object), name = String((p as { name?: unknown } | null)?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 200), ref = at ? `${at.lat.toFixed(2)},${at.lon.toFixed(2)}` : `?${name || i}`; if (!by.has(ref)) by.set(ref, { ref, name: name || (at ? ref.replace(',', ', ') : ''), lat: at?.lat ?? 0, lon: at?.lon ?? 0, raw: JSON.stringify(p ?? null), ok: !!at }); });
  return [...by.values()];
}
const pick = <T extends string>(v: unknown, of: readonly T[], or: T): T => of.includes(v as T) ? v as T : or;
/** Its units, with its own usual ones for what it doesn't say. It has none for distance, so that goes with the wind's. */
function unitsOf(s: Record<string, unknown>): UnitsKept { const speed = pick(s.wind, UnitsKept.shape.speed.options, 'mph'); return { temp: pick(s.temp, ['c', 'f'], 'c'), speed, rain: pick(s.precip, ['mm', 'in'], 'mm'), distance: speed === 'mph' ? 'mi' : 'km', pressure: pick(s.pressure, UnitsKept.shape.pressure.options, 'hpa') }; }
interface Activity { id?: unknown; name?: unknown; on?: unknown }
const activities = (s: Record<string, unknown> | null): Activity[] => Array.isArray(s?.activities) ? s.activities.filter((a): a is Activity => !!a && typeof a === 'object' && (a as Activity).on !== false) : [], ours = (a: Activity) => Outing.safeParse(a.id === 'cycle' ? 'ride' : a.id).data;
/** Its cards as parts of Weather's page here. One that's always at the top here has none. */
const CARDS: Record<string, PagePart[]> = { solar: ['panels'], hourly: ['strip', 'hours'], 'right-now': ['detail'], daily: ['days'], radar: ['map'], 'insights-card': ['tips'], windows: ['good'], climate: ['usual'] };
/** What came with a later version than places did: their solar panels, when they travel, and how they've arranged the page. Only what they'd set there. */
function later(s: Record<string, unknown> | null): Record<string, unknown> {
  const roofs = roofsFrom(s), way = Commute.safeParse(s?.commute).data, l = s?.layout as { order?: unknown; off?: unknown } | undefined, parts = (v: unknown) => Array.isArray(v) ? [...new Set(v.flatMap((x) => typeof x === 'string' && Object.hasOwn(CARDS, x) ? CARDS[x]! : []))] : [], page = { order: parts(l?.order), off: parts(l?.off) }, usual = Array.isArray(l?.order) && String(l.order) === USUALLY;
  return { ...roofs.length ? { roofs } : {}, ...way?.on ? { commute: way } : {}, ...page.off.length || page.order.length && !usual ? { page: usual ? { order: [], off: page.off } : page } : {} };
}
const USUALLY = 'nowcast,solar,hourly,right-now,daily,radar,insights-card,windows,climate';
/** The outings and extras they had on there; neither, where they never had any to turn off. And what's come since. */
function chosen(s: Record<string, unknown> | null): Record<string, unknown> {
  const extras = s?.extras as Record<string, unknown> | undefined, on = (k: string) => extras![k] !== false;
  return { ...s && Array.isArray(s.activities) ? { outings: [...new Set(activities(s).flatMap((a) => ours(a) ?? []))] } : {}, ...extras && typeof extras === 'object' ? { also: [...on('laundry') ? ['washing'] : [], ...on('stars') ? ['stars'] : [], ...on('sunset') ? ['sunset'] : []] } : {}, ...later(s) };
}

/** Whether they've ever kept anything in Weather there. One that can't be read isn't nothing, so it counts. */
export async function holdsWeather(c: C): Promise<boolean> {
  let t: Theirs; try { t = await theirs(c.env, c.actor); } catch (e) { if (e instanceof Refused && e.code === 'cannot') return true; throw e; }
  const { places, settings, notify: n } = t.data; return places.length > 0 || Object.keys(settings ?? {}).length > 0 || n.places.length > 0 || !!n.brief || n.email.warn || n.email.brief;
}

/* ---- what stays behind, in words ---- */
const names = (all: string[]) => listOf([...all.slice(0, 4).map((n) => `“${n.length > 40 ? `${n.slice(0, 39).trimEnd()}…` : n}”`), ...all.length > 4 ? [`${all.length - 4} more`] : []]);
function leftOf(rows: Row[], there: Theirs | null, must: boolean): string[] {
  const raw = (r: Row) => (JSON.parse(r.raw) as { name?: string } | null)?.name || 'A place with no name', stuck = rows.filter((r) => r.state === 'stuck').map(raw), gone = rows.filter((r) => r.live === 0).length, out: string[] = [];
  const called = rows.flatMap((r) => { const { label } = JSON.parse(r.more) as { label?: string }; return r.kind === 'same' && r.live !== 0 && label && label.toLowerCase() !== raw(r).trim().toLowerCase() ? [[raw(r), label]] : []; });
  if (stuck.length) out.push(`${names(stuck)} ${stuck.length === 1 ? 'doesn’t say where it is, so it stays' : 'don’t say where they are, so they stay'} in the older InFlite.`);
  if (gone) out.push(`${gone} you’ve removed here ${gone === 1 ? 'is' : 'are'} left out.`);
  if (called.length) out.push(`${names(called.map(([n]) => n!))} ${called.length === 1 ? `is here already, as ${names([called[0]![1]!])}.` : 'are here already, by other names.'}`);
  const s = there?.data.settings ?? null, own = activities(s).filter((a) => !ours(a) && typeof a.name === 'string').map((a) => a.name as string), told = there && saidOf(there), sun = !!there && sunOf(there);
  if (own.length) out.push(`${names(own)} ${own.length === 1 ? 'is an activity' : 'are activities'} InFlite hasn’t got, so ${own.length === 1 ? 'it stays' : 'they stay'} in the older Weather.`);
  // (where it has to be here they come by themselves, or have stayed for a reason: which, and what they can do, is said there)
  if (told) out.push(must ? 'The older Weather still tells you of rain and warnings. That’s in Weather here, under Rain and warnings.' : 'The older Weather still tells you of rain and warnings, until you have InFlite do it. That’s in Weather here.');
  if (sun) out.push(`The older Weather still tells you when the sun’s coming out on your solar panels${must ? '' : ', until you have InFlite do it'}. That’s in Weather here, under Solar panels.`);
  return out;
}

/* ---- moving ---- */
const parts = (there: number, here: number): Said['parts'] => [{ id: 'places', name: 'Places', there, here }];
export const weather: Mover = async (c) => {
  const { env, actor, body: { to } } = c, db = env.DB, me = actor.account, now = +c.now, had = await crossing(db, me); if (to === 'back') return back(c, had);
  // (with the account there gone, there's only what was read before)
  if (!actor.gen1 && !actor.gen1gone) throw new Refused('source_signed_out'); const there = actor.gen1 ? await theirs(env, actor) : null, ver = there ? there.ver : had?.revision ?? 0, on = had?.state === 'on', settings = there ? there.data.settings : await db.prepare(`SELECT json_extract(kept, '$.settings') AS s FROM crossings WHERE ${ME}`).bind(me).first<string | null>('s').then((s) => s ? JSON.parse(s) as Record<string, unknown> : null);
  // (one that was made and isn't kept is made again. One they removed still has its item, emptied, and isn't)
  if (had) await db.prepare(`UPDATE carried SET state = 'copied', item = NULL, here = NULL WHERE ${ME} AND kind = 'place' AND state = 'here' AND NOT EXISTS (SELECT 1 FROM items WHERE id = carried.item)`).bind(me).run();
  let rows = await rowsOf(db, me); const by = new Map(rows.map((r) => [r.ref, r])), all = there ? foundIn(there.data.places) : foundIn(rows.map((r) => JSON.parse(r.raw)));

  // Each of its places gets a row. What one is may change until it's been brought, as they save places here or say where home is.
  const here = await keysHere(env, actor), first = all.find((f) => there ? f.ok : by.get(f.ref)?.kind === 'home'), wanted = all.filter((f) => by.get(f.ref)?.state !== 'here').map((f): Omit<Row, 'item' | 'live'> => {
    const near = f.ok ? keyAt(here, f) : undefined, was = by.get(f.ref), home = !had?.switched && f === first && (!actor.home || was?.kind === 'home' && near?.key === 'home');
    return { ref: f.ref, raw: f.raw, state: f.ok ? 'copied' : 'stuck', kind: home ? 'home' : near ? 'same' : 'place', more: JSON.stringify(home || !near ? {} : { label: near.label, ...near.key === 'home' ? { home: true } : { item: near.key } }) };
  });
  const news = wanted.filter((w) => { const was = by.get(w.ref); return !was || (['raw', 'state', 'kind', 'more'] as const).some((k) => was[k] !== w[k]); }), away = rows.filter((r) => r.state !== 'here' && !all.some((f) => f.ref === r.ref)).map((r) => r.ref);
  // (someone who has gone since has no crossing, and mustn't get one again. What another of these has just switched stays so; and so does what went back while this was looking)
  const keep = (state: Crossing['state'], o: { tries?: number; error?: string | null; there: number; here: number }) => db.prepare(`UPDATE crossings SET state = CASE WHEN state = 'on' THEN state ELSE ?2 END, counted = ?3, kept = json_remove(CASE WHEN ?4 IS NULL OR revision IS ?5 AND json_type(kept, '$.settings') IS NOT NULL THEN kept ELSE json_set(kept, '$.settings', json(?4)) END, '$.gave'), revision = ?5, error = ?6, tries = ?7, looked = ?8, switched = coalesce(switched, CASE WHEN ?2 = 'on' THEN ?8 END) WHERE ${ME} AND state <> 'back'`)
    .bind(me, state, JSON.stringify({ there: o.there, here: o.here }), settings && JSON.stringify(settings), ver, o.error ?? null, o.tries ?? 0, now);
  // (what another of these has brought since this one looked is here, and stays so)
  const writes = [
    ...news.length ? [db.prepare(`INSERT INTO carried (account, area, ref, kind, raw, more, state, at) SELECT ?1, 'weather', json_extract(w.value, '$.ref'), json_extract(w.value, '$.kind'), json_extract(w.value, '$.raw'), json_extract(w.value, '$.more'), json_extract(w.value, '$.state'), ?3 FROM json_each(?2) w WHERE true
      ON CONFLICT (account, area, ref, part) DO UPDATE SET kind = excluded.kind, raw = excluded.raw, more = excluded.more, state = excluded.state, item = NULL, here = NULL WHERE carried.state <> 'here'`).bind(me, JSON.stringify(news), now)] : [],
    ...away.length ? [db.prepare(`DELETE FROM carried WHERE ${ME} AND state <> 'here' AND ref IN (SELECT value FROM json_each(?2))`).bind(me, JSON.stringify(away))] : [],
    ...on ? [] : [db.prepare("INSERT INTO crossings (account, area, state, started) VALUES (?1, 'weather', 'copying', ?2) ON CONFLICT (account, area) DO UPDATE SET state = CASE WHEN crossings.state IN ('checked', 'on') THEN crossings.state ELSE 'copying' END, started = CASE WHEN crossings.state = 'back' THEN ?2 ELSE started END").bind(me, now)],
  ]; if (writes.length) await db.batch(writes);
  if (news.length || away.length) rows = await rowsOf(db, me);
  /** Both sides of what can come, less what they've removed here since. `yes`: whether one counts as here. */
  const counted = (yes: (r: Row) => boolean) => { const its = new Map(rows.map((r) => [r.ref, r])), can = all.filter((f) => f.ok && its.get(f.ref)?.live !== 0), n = can.filter((f) => { const r = its.get(f.ref); return r && yes(r); }).length; return { there: can.length, here: n }; };
  // (once they're here, one that has been removed there since is still here, and counts as that)
  const answer = (state: Said['state'], n: { there: number; here: number }, next: number | null, account?: Said['account']): Said => ({ state, parts: parts(n.there, n.here + (state === 'on' ? rows.filter((r) => isHere(r) && !all.some((f) => f.ref === r.ref)).length : 0)), stuck: rows.filter((r) => r.state === 'stuck').length, left: leftOf(all.flatMap((f) => rows.find((r) => r.ref === f.ref) ?? []), there, !!c.body.must), next, ...account ? { account } : {} });

  if (!on) {
    // Home, and units, are the account's, which is live's to change; and home counts only once the account has it.
    const home = !actor.home && rows.some((r) => r.kind === 'home' && r.state !== 'here') ? spotOf(JSON.parse(first!.raw) as object) : null, units = settings && ['temp', 'wind', 'precip', 'pressure'].some((k) => settings[k] !== undefined) && !actor.units && !had?.switched ? unitsOf(settings) : null, tries = had?.state === 'back' ? 0 : had?.tries ?? 0, n = counted((r) => r.kind !== 'home' || r.state === 'here' || !!actor.home);
    if (home || units && tries < 3) { await keep('copying', { ...n, tries: tries + 1 }).run(); return answer('copying', n, tries < 3 ? 0 : 300, { ...home ? { home: { ...home, label: first!.name.slice(0, 100) } } : {}, ...units ? { units } : {} }); }
    // (looked at again before it's switched, and copied again if anything there has changed)
    const same = had?.state === 'checked' && had.revision === ver && !news.length && !away.length; if (to === 'copy' || !same) { const all = n.there === n.here; await keep(all ? 'checked' : 'copying', n).run(); return answer(all ? 'checked' : 'copying', n, to === 'copy' && all ? null : all ? 0 : 60); }
  }
  if (to === 'copy') return answer('on', counted(isHere), null);

  const fresh = rows.filter((r) => r.state === 'copied'); if (fresh.length || !on) await bring(c, fresh, all, on ? null : settings, on);
  // (panels, their commute and how the page is arranged came with later versions than places did, so for someone who moved before them they come now. Once they've any here, or have taken them off, theirs here are what count)
  if (on) for (const [k, v] of Object.entries(later(settings))) if ((await db.prepare(`INSERT INTO weather_choices (account, data, updated) VALUES (?1, json_set('{}', '$.${k}', json(?2)), ?3) ON CONFLICT (account) DO UPDATE SET data = json_set(data, '$.${k}', json(?2)), updated = ?3 WHERE json_type(data, '$.${k}') IS NULL`).bind(me, JSON.stringify(v), now).run()).meta.changes) c.touch(me, 'account');
  rows = await rowsOf(db, me); const n = counted(isHere), done = n.there === n.here;
  await keep(done || on ? 'on' : 'checked', { ...n, error: done ? null : 'short', tries: done ? 0 : (had?.tries ?? 0) + 1 }).run(); return answer(done || on ? 'on' : 'checked', n, done ? null : 60);
};
/** Makes the places that aren't here, and what goes with them, all at once: until then nothing has been seen. */
async function bring(c: C, rows: Row[], all: Found[], settings: Record<string, unknown> | null, before: boolean): Promise<void> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, of = new Map(all.map((f) => [f.ref, f])), made: [string, string][] = [], writes: Write[] = [];
  for (const r of rows) if (r.kind === 'place') { const f = of.get(r.ref)!, item = newId('plc'); writes.push({ was: null, now: laid(c, { type: 'place', title: f.name, data: { lat: f.lat, lon: f.lon, saved: true } }, item, me) }); made.push([r.ref, item]); }
  const picks = chosen(settings), one = writes.length === 1, also = [
    // (two of these at once, and only the first makes anything; and none does once it's gone back)
    db.prepare(`INSERT INTO guard (ok) SELECT (SELECT count(*) FROM carried WHERE ${ME} AND state = 'copied' AND ref IN (SELECT value FROM json_each(?2))) = json_array_length(?2) AND EXISTS (SELECT 1 FROM crossings WHERE ${ME} AND state <> 'back')`).bind(me, JSON.stringify(rows.map((r) => r.ref))),
    db.prepare(`UPDATE carried SET state = 'here', item = (SELECT json_extract(m.value, '$[1]') FROM json_each(?3) m WHERE json_extract(m.value, '$[0]') = carried.ref), here = 1, at = ?4 WHERE ${ME} AND ref IN (SELECT value FROM json_each(?2))`).bind(me, JSON.stringify(rows.map((r) => r.ref)), JSON.stringify(made), now),
    // (what they've chosen here already stays as it is)
    ...Object.keys(picks).length ? [db.prepare('INSERT INTO weather_choices (account, data, updated) VALUES (?1, ?2, ?3) ON CONFLICT (account) DO UPDATE SET data = json_patch(excluded.data, weather_choices.data)').bind(me, JSON.stringify({ rain: [], warn: [], ...picks }), now)] : [],
    // (one entry for them all, that takes them back in one tap)
    ...writes.length ? journalled(db, [{ ...said(c, me, `Brought ${one ? `“${writes[0]!.now.title}”` : count(writes.length, 'place')} from the older InFlite`, before ? 'connector' : 'you', before ? 'The older InFlite' : c.actor.name), before: JSON.stringify({ type: 'place', source: 'inflite' } satisfies Together) }]) : [],
  ];
  try { await commit(db, writes, also); } catch (e) { throw e instanceof Stale ? new Refused('busy') : e; }
  for (const w of writes) c.touch(me, 'items', w.now.seq);
}
/** Theirs are read there again, and what came stays, with how many places are told of there once more: nothing shows twice, since what's near one of these isn't listed. Moved again, none is made twice. */
async function back(c: C, had: Crossing | null): Promise<Said> {
  const db = c.env.DB, me = c.actor.account; await sunBack(c.env, c.actor, +c.now); const told = await giveBack(c.env, c.actor, +c.now);
  if (had && had.state !== 'back') await db.batch([db.prepare(`UPDATE crossings SET state = 'back', error = NULL, tries = 0 WHERE ${ME}`).bind(me), db.prepare(`DELETE FROM carried WHERE ${ME} AND state <> 'here'`).bind(me), db.prepare('DELETE FROM cache WHERE key = ?1').bind(`places1:${me}`)]);
  return { state: 'back', parts: [...parts(0, 0), ...told ? [{ id: 'notices', name: 'Rain and warnings', there: told, here: 0 }] : []], stuck: 0, left: [], next: null };
}
