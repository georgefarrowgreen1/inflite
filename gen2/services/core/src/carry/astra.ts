// Astra coming across: the garage, a private road and their best times. (What's on a device is brought by the device, when Astra
// first opens there.) Read all of it and keep it beside, count and compare, and only then put it in Astra's own tables, in one batch
// with the switch: until then nothing of it shows, and stopping anywhere loses nothing. `crossings.kept` says how far it's got:
//   id        whose account there it began with. Nothing of another's is ever put beside it
//   so        { asked, me }: the courses asked for since this look began, and who they are on a board there
//   pace      how many questions its boards have been asked lately. It outlasts going back and coming again, as their count of them does
//   garage    step.ts's: how the garages stand, from the switch on          road   the same for the road: { revision, version }
//   none      Astra began here (astra-new.ts), and what's there hasn't been brought. If they ask for it, it's brought as at any switch, with Astra here all the while
//   apart     step.ts's too: when the two garages were last found to be different, with neither known to be the later
// Going back takes nothing away here, so coming again finds it. What's been changed here since stands, and what hasn't is brought up to date.
import { maxRoadBytes, valid } from '@inflite/astra/rules/road.js';
import { astraCourses } from '@inflite/astra/rules/courses.js';
import { validSetup, type Setup } from '@inflite/astra/rules/identity.js';
import { Refused, routes, type AnswerOf } from '@inflite/contract';
import { gen1Fetch, newId, type Context } from '@inflite/server';
import { broke, type Env } from '../env.ts';
import { sendOn } from '../astra/step.ts';
import { whole } from '../astra/times.ts';
import { shaOf } from '../fitness/bytes.ts';
import { Stale, commit, sorted } from '../store.ts';
import { going, letGo } from '../stored.ts';
import { alone, askable, begun, crossed, crossingOf, later, refused, type Crossing } from './ledger.ts';
import type { Carried, Mover } from './run.ts';

type C = Context<'carry.run', Env>; type Answer = AnswerOf<'carry.run'>; type Parts = Answer['parts'];
interface Kept { id?: string; so?: { asked?: string[]; me?: string | null } | null; pace?: { n: number; last: number }; garage?: Stands; road?: Stands; none?: boolean | null; apart?: number | null }
interface Stands { revision: number; version: number; looked?: number }
interface Listed { id: string; seconds: number; made: number; scope: 'friends' | 'public'; mine: number | boolean }
const AREA = 'astra', COURSES = Object.keys(astraCourses), HOUR = 3600, DAY = 86400e3;
/** Questions in one go, how long a go may take, and how many times what can't be read is asked for before it's theirs to say. */
const ASKS = 24, LONG = 20e3, /** (it lets each person ask its boards forty things a minute, and there are more courses than that) */ MINUTE = 61e3, LATELY = 36, TRIES = 3, LISTED = 50, ROAD = 2 * 1024 * 1024, NAMES = { garage: 'Garage', road: 'Your road', times: 'Best times' } as const;
const text = (s: string) => new TextEncoder().encode(s), hash = (v: unknown) => shaOf(text(JSON.stringify(sorted(v)))), num = (n: number) => n.toLocaleString('en-GB');
const keptOf = (x: Crossing) => JSON.parse(x.kept) as Kept;

/* ---- asking there ---- */
/** It's there, and the older InFlite itself can't read it (or, for a road, hasn't anywhere to keep one). An outage is never taken for this: that's said for all of it, and nothing's settled by it. */
class Unread extends Error {}
/** (whose it must be goes with every question: signed in as anybody else, it answers nothing) */
export async function ask<T>(c: C, path: string, body?: object, wait = 20e3): Promise<T | null> {
  const r = await gen1Fetch(c.env, c.actor, 'fitness', `/api/fitness/${path}`, { headers: { 'x-inflite-route-owner': c.actor.gen1!.id }, ...body ? { method: 'POST', body: JSON.stringify(body) } : {} }, wait), said = await r.json().catch(() => null) as (T & { error?: string }) | null;
  if (r.status === 401) throw new Refused('source_signed_out'); if (r.status === 429) throw new Refused('slow_down', undefined, { retry: 60 }); if (r.status === 409) throw new Refused('changed_elsewhere');
  if (r.ok && said && typeof said === 'object') return said; if ((r.status === 403 || r.status === 404) && said?.error) return null;
  if (r.status >= 500 && said?.error) throw new Unread(said.error); throw new Refused('source_down');
}
export const numbered = (r: { revision: number } | null) => { if (!r || !Number.isSafeInteger(r.revision) || r.revision < 0) throw new Refused('source_down'); return r.revision; };

/* ---- keeping it beside ---- */
type Row = Partial<Omit<Carried, 'account' | 'area' | 'ref' | 'part'>> & Pick<Carried, 'kind' | 'state'>;
/** (what was put here before stays written down, so that a time they've taken away here doesn't come back by itself) */
const lay = (c: C, ref: string, r: Row) => c.env.DB.prepare(`INSERT INTO carried (account, area, ref, kind, there, key, size, sha, raw, state, error, tries, at) SELECT ?1, 'astra', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12 WHERE EXISTS (SELECT 1 FROM crossings WHERE account = ?1 AND area = 'astra' AND state <> 'back')
  ON CONFLICT (account, area, ref, part) DO UPDATE SET there = excluded.there, key = excluded.key, size = excluded.size, sha = excluded.sha, raw = excluded.raw, state = excluded.state, error = excluded.error, tries = excluded.tries, at = excluded.at`).bind(c.actor.account, ref, r.kind, r.there ?? 0, r.key ?? null, r.size ?? 0, r.sha ?? null, r.raw ?? '{}', r.state, r.error ?? null, r.tries ?? 0, +c.now);
const drop = (c: C, ref: string) => c.env.DB.prepare("DELETE FROM carried WHERE account = ?1 AND area = 'astra' AND ref = ?2").bind(c.actor.account, ref);
const rowsOf = async (c: C) => new Map((await c.env.DB.prepare("SELECT * FROM carried WHERE account = ?1 AND area = 'astra' ORDER BY ref").bind(c.actor.account).all<Carried>()).results.map((r) => [r.ref, r]));
/** Couldn't be read. It keeps count, and nothing had before is thrown away: it's only not gone by. (Once it's here, what came already is as it was, and is looked at again another day) */
async function unread(c: C, ref: string, kind: string, was: Carried | undefined, counts: boolean): Promise<void> {
  if (was?.state === 'here' && (await crossingOf(c.env.DB, c.actor.account, AREA))?.state === 'on') return;
  await lay(c, ref, { ...was ?? {}, kind, state: c.body.without ? 'left' : 'stuck', error: 'couldn’t be read there', tries: (was?.tries ?? 0) + (counts ? 1 : 0) }).run();
}

async function garage(c: C, was: Carried | undefined, counts: boolean): Promise<void> {
  try {
    const r = await ask<{ revision: number; setup: Setup | null }>(c, 'astra-setup'), revision = numbered(r), setup = r!.setup ?? null; if (!validSetup(setup)) throw new Unread();
    await lay(c, 'garage', { kind: 'garage', state: 'copied', there: revision, size: setup ? 1 : 0, sha: await hash(setup), raw: JSON.stringify(r) }).run();
  } catch (e) { if (!(e instanceof Unread)) throw e; await unread(c, 'garage', 'garage', was, counts); }
}

const packed = async (b: Uint8Array<ArrayBuffer>) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
/** The road's hash as it's kept, read back and unpacked: that is what says that all of it came. */
async function heldAs(env: Env, key: string | null): Promise<string | null> { try { return await holding(env, key); } catch { return null; } }
/** (the same, but that the store couldn't say is no answer: for when what it says is the end of it) */
async function holding(env: Env, key: string | null): Promise<string | null> {
  const o = key ? await env.FILES.get(key) : null; if (!o || !('body' in o)) return null; const z = await new Response(o.body as ReadableStream).arrayBuffer();
  try { return await shaOf(new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())); } catch { return null; }
}
/** (a road can be too big for a row, so its bytes go where a road's bytes are kept. One that never gets its place is tidied like any other that nothing names) */
async function road(c: C, was: Carried | undefined, counts: boolean): Promise<void> {
  try {
    const r = await ask<{ revision: number; road: unknown }>(c, 'astra-road', undefined, 60e3), revision = numbered(r), there = r!.road ?? null, raw = JSON.stringify({ revision });
    if (there === null) { await lay(c, 'road', { kind: 'road', state: 'copied', there: revision, raw }).run(); if (was?.key) await c.env.FILES.delete(was.key).catch((e: unknown) => broke('carry:astra', e)); return; }
    const b = text(JSON.stringify(there)); if (!valid(there as never) || b.length > maxRoadBytes) throw new Unread(); const sha = await shaOf(b); if (was?.sha === sha && was.there === revision && (was.state === 'here' || was.state === 'copied' && await heldAs(c.env, was.key) === sha)) return;
    const z = await packed(b); if (z.length > ROAD) throw new Unread(); const key = newId(`astra/${c.actor.account}/road/older`);
    try { await c.env.FILES.put(key, z); } catch (e) { broke('carry:astra', e); throw new Refused('busy', undefined, { retry: 30 }); } if (await heldAs(c.env, key) !== sha) throw new Refused('busy', undefined, { retry: 30 });
    await lay(c, 'road', { kind: 'road', state: 'copied', there: revision, key, size: z.length, sha, raw }).run(); if (was?.key) await c.env.FILES.delete(was.key).catch((e: unknown) => broke('carry:astra', e));
  } catch (e) { if (!(e instanceof Unread)) throw e; await unread(c, 'road', 'road', was, counts); }
}

/** Their time on one course. A board has only its fastest fifty: on one that's full without them, their own is asked for by who they are there. Null: they aren't in Groups there, so they have none anywhere. */
async function time(c: C, course: string, was: Carried | undefined, me: () => Promise<string | null>, counts: boolean, asking: () => void): Promise<boolean> {
  const ref = `time:${course}`;
  try {
    asking(); const board = await ask<{ times: Listed[] }>(c, 'astra', { op: 'board', course }); if (!board) return false; if (!Array.isArray(board.times)) throw new Refused('source_down');
    const at = board.times.find((t) => t.mine), id = at ? at.id : board.times.length >= LISTED ? await me() : null, ghost = id ? (asking(), await ask<{ trace: [number, number][]; seconds: number }>(c, 'astra', { op: 'ghost', course, id })) : null;
    // (none, or taken away between the two questions)
    if (!ghost) { if (was) await drop(c, ref).run(); return true; }
    const seconds = (ghost.trace?.at(-1)?.[0] ?? NaN) / 10, made = at?.made ?? was?.at ?? +c.now, said = routes['astra.time'].body.safeParse({ seconds: ghost.seconds, trace: ghost.trace }); if (!said.success || !whole(said.data.trace, astraCourses[course]!) || Math.abs(ghost.seconds - seconds) > 1) throw new Unread();
    await lay(c, ref, { kind: 'time', state: 'copied', there: Math.round(seconds * 10), size: ghost.trace.length, sha: await hash(ghost.trace), raw: JSON.stringify({ listed: at ?? { seconds, made, scope: 'public' }, ghost }) }).run(); return true;
  } catch (e) { if (!(e instanceof Unread)) throw e; await unread(c, ref, 'time', was, counts); return true; }
}

/** Asks for what's left to ask for, two at once, until it's had enough for one go, or asked as much as it may for now. The seconds until there's more to ask; null, that was all of it. */
async function times(c: C, x: Crossing, rows: Map<string, Carried>): Promise<number | null> {
  const db = c.env.DB, me = c.actor.account, kept = keptOf(x), so = kept.so ?? {}, asked = new Set(so.asked ?? []), from = Date.now(), at = () => +c.now + Date.now() - from, pace = kept.pace && kept.pace.last + MINUTE > +c.now ? { ...kept.pace } : { n: 0, last: +c.now }; let who = so.me, asks = 0; const asking = () => { asks++; pace.n++; pace.last = at(); };
  const note = async () => { await db.prepare("UPDATE crossings SET kept = json_set(kept, '$.so', json(?2), '$.pace', json(?3)) WHERE account = ?1 AND area = 'astra' AND state <> 'back'").bind(me, JSON.stringify({ asked: [...asked], ...who === undefined ? {} : { me: who } }), JSON.stringify(pace)).run(); };
  // (asked once, though two courses may want it at the same moment)
  let being: Promise<string | null> | null = null; const mine = async () => who !== undefined ? who : who = await (being ??= (asking(), ask<{ me?: { id?: string } | null }>(c, 'social', { op: 'read', owner: c.actor.gen1!.id }).then((r) => r?.me?.id ?? null)));
  // (what couldn't be read is asked for again, once a go, when all the rest has been)
  const first = COURSES.filter((k) => !asked.has(k)), again = !first.length, todo = again ? [...rows.values()].filter((r) => r.kind === 'time' && r.state === 'stuck').map((r) => r.ref.slice(5)) : first;
  while (todo.length && asks < ASKS && pace.n < LATELY && Date.now() - from < LONG) {
    const two = todo.splice(0, 2), did = await Promise.all(two.map((k) => time(c, k, rows.get(`time:${k}`), mine, again, asking)));
    for (const k of two) asked.add(k); if (did.includes(false)) { for (const k of COURSES) asked.add(k); todo.length = 0; /* (what had come before they left stays, and so does what they've taken away) */ if (x.state !== 'on') await db.prepare("DELETE FROM carried WHERE account = ?1 AND area = 'astra' AND kind = 'time'").bind(me).run(); } await note();
  }
  return COURSES.every((k) => asked.has(k)) ? null : pace.n < LATELY ? 0 : Math.max(1, Math.ceil((pace.last + MINUTE - at()) / 1000));
}

/* ---- the switch ---- */
interface Ours { garage: { version: number; body: string | null } | null; road: { version: number; key: string | null; hash: string | null } | null; times: Map<string, number> }
async function oursOf(c: C): Promise<Ours> {
  const db = c.env.DB, me = c.actor.account; const [g, r, t] = await Promise.all([db.prepare("SELECT version, body FROM astra_kept WHERE account = ?1 AND what = 'garage'").bind(me).first<{ version: number; body: string | null }>(), db.prepare('SELECT version, key, hash FROM astra_roads WHERE account = ?1').bind(me).first<NonNullable<Ours['road']>>(), db.prepare('SELECT course, seconds FROM astra_times WHERE account = ?1').bind(me).all<{ course: string; seconds: number }>()]);
  return { garage: g, road: r, times: new Map(t.results.map((x) => [x.course, x.seconds])) };
}
/** Whose stands, of two that differ. Theirs, where there's nothing here or what's here is as it was when the two last agreed; ours, where it's been changed here since. */
const theirs = (version: number, last: Stands | undefined, revision: number) => !version || !!last && last.version === version && revision > last.revision;
/** Puts what's beside in its place and switches, all in one or not at all. Whoever's quicker keeps their time, and each difference left has its reason. Null: something changed meanwhile, so look again. */
async function put(c: C, x: Crossing, rows: Map<string, Carried>, first: boolean): Promise<Answer | null> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, ours = await oursOf(c), kept = keptOf(x), all: D1PreparedStatement[] = [], run = (sql: string, ...v: unknown[]) => { all.push(db.prepare(sql).bind(...v)); }, left: string[] = [], gone: string[] = [];
  const said = (ref: string) => { const r = rows.get(ref); return r?.state === 'copied' || r?.state === 'here' ? r : null; }, stands: Pick<Kept, 'garage' | 'road'> = {};
  run("INSERT INTO guard (ok) SELECT EXISTS (SELECT 1 FROM crossings WHERE account = ?1 AND area = 'astra' AND state = ?2 AND kept = ?3)", me, x.state, x.kept);
  run("INSERT INTO guard (ok) SELECT coalesce((SELECT version FROM astra_kept WHERE account = ?1 AND what = 'garage'), 0) = ?2 AND coalesce((SELECT version FROM astra_roads WHERE account = ?1), 0) = ?3", me, ours.garage?.version ?? 0, ours.road?.version ?? 0);

  // (bytes that have gone, of a road there's nowhere left to read again, are the end of it: that's said, and the rest comes)
  const lone = said('road'); if (lone?.state === 'copied' && lone.sha && !(c.env.GEN1 && c.actor.gen1) && await holding(c.env, lone.key).catch(() => { throw new Refused('busy', undefined, { retry: 30 }); }) !== lone.sha) { const error = 'couldn’t be read there'; rows.set('road', { ...lone, state: 'left', key: null, error }); run("UPDATE carried SET state = 'left', key = NULL, error = ?2 WHERE account = ?1 AND area = 'astra' AND ref = 'road'", me, error); }
  const g = said('garage'), v = ours.garage?.version ?? 0, r = said('road'), w = ours.road?.version ?? 0; let garageHere = ours.garage?.body ? 1 : 0, roadHere = ours.road?.key ? 1 : 0;
  // (once it's on, the garage is step.ts's to keep the same)
  if (first && g) {
    const setup = (JSON.parse(g.raw) as { setup: Setup | null }).setup ?? null, body = setup && JSON.stringify(setup), same = (ours.garage?.body ?? null) === null ? !setup : !!setup && await hash(JSON.parse(ours.garage!.body!)) === g.sha, take = !same && theirs(v, kept.garage, g.there), met = !!kept.garage || !kept.none;
    if (take) { run("INSERT INTO astra_kept (account, what, version, body, at) VALUES (?1, 'garage', ?2, ?3, ?4) ON CONFLICT (account, what) DO UPDATE SET version = excluded.version, body = excluded.body, at = excluded.at", me, v + 1, body, now); garageHere = setup ? 1 : 0; }
    // (a version past the one it's the same as is owed to them: that's how one changed here gets there. One from before anybody knew of theirs isn't: each stays where it is until it's next changed)
    stands.garage = { revision: g.there, version: take ? v + 1 : same || !met ? v : kept.garage && kept.garage.version < v ? kept.garage.version : v - 1, looked: now }; if (!take && !same) left.push(met ? 'You’ve changed your garage here, so this is the one that’s kept.' : 'You have a garage here already, so this is the one that’s kept.');
  } else if (first) stands.garage = { revision: 0, version: 0, looked: now };
  if (r) {
    const same = r.sha === (ours.road?.key ? ours.road.hash : null), take = !same && theirs(w, kept.road, r.there); if (take && r.sha && await heldAs(c.env, r.key) !== r.sha) { await drop(c, 'road').run(); return null; }
    if (take) { run('INSERT INTO astra_roads (account, version, key, size, hash, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (account) DO UPDATE SET version = excluded.version, key = excluded.key, size = excluded.size, hash = excluded.hash, at = excluded.at', me, w + 1, r.key, r.size, r.sha, now); if (ours.road?.key) { all.push(...going(db, [ours.road.key], now)); gone.push(ours.road.key); } roadHere = r.key ? 1 : 0; }
    else if (!same) left.push(ours.road?.key ? 'You’ve changed your road here, so this is the one that’s kept.' : 'You took your road away here, so it stays away.'); if (take || same) stands.road = { revision: r.there, version: take ? w + 1 : w }; if (!take && r.key) gone.push(r.key);
    run("UPDATE carried SET state = 'here', key = NULL WHERE account = ?1 AND area = 'astra' AND ref = 'road'", me);
  }
  let faster = 0, away = 0; const mine = [...rows.values()].filter((t) => t.kind === 'time' && said(t.ref));
  for (const t of mine) {
    const course = t.ref.slice(5), had = ours.times.get(course), { listed, ghost } = JSON.parse(t.raw) as { listed: Listed; ghost: { trace: [number, number][] } }, seconds = t.there / 10;
    if (had === undefined && t.here !== null && t.here <= t.there) { away++; continue; }
    // (it's written down as dealt with, so that if they take theirs away the slower one doesn't come in its place)
    if (had !== undefined && had < seconds) { faster++; run("UPDATE carried SET state = 'here', here = min(coalesce(here, there), there) WHERE account = ?1 AND area = 'astra' AND ref = ?2", me, t.ref); continue; }
    // (whoever could see it there, those aren't the people who'd see it here: friends are a wider circle, and one that anyone could see has none. So each is theirs alone until they say)
    run("INSERT INTO astra_times (account, course, seconds, trace, scope, made) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (account, course) DO UPDATE SET seconds = excluded.seconds, trace = excluded.trace, made = excluded.made WHERE excluded.seconds < astra_times.seconds", me, course, seconds, JSON.stringify(ghost.trace), 'me', Math.round(listed.made));
    run("UPDATE carried SET state = 'here', here = ?3 WHERE account = ?1 AND area = 'astra' AND ref = ?2", me, t.ref, t.there);
  }
  if (faster) left.push(faster === 1 ? 'One of your times is faster here, so that’s the one that’s kept.' : `${num(faster)} of your times are faster here, so those are kept.`); if (away) left.push(away === 1 ? 'One time you took away here stays away.' : `${num(away)} times you took away here stay away.`);
  const out = [...rows.values()].filter((t) => t.state === 'left'), lost = out.filter((t) => t.kind === 'time').length; for (const t of out) if (t.kind !== 'time') left.push(`Your ${t.kind} there couldn’t be read, so it wasn’t brought.`); if (lost) left.push(lost === 1 ? 'One of your times couldn’t be read there, so it wasn’t brought.' : `${num(lost)} of your times couldn’t be read there, so they weren’t brought.`);
  // The last count, in the same batch: every time there is here, or there's one here that's faster, or it's one they took away
  run("INSERT INTO guard (ok) SELECT (SELECT count(*) FROM carried r JOIN astra_times t ON t.account = r.account AND t.course = substr(r.ref, 6) AND CAST(round(t.seconds * 10) AS INTEGER) <= r.there WHERE r.account = ?1 AND r.area = 'astra' AND r.kind = 'time' AND r.state IN ('copied', 'here')) = ?2", me, mine.length - away);
  const parts: Parts = [{ id: 'garage', name: NAMES.garage, there: g?.size || rows.get('garage')?.state === 'left' ? 1 : 0, here: garageHere }, { id: 'road', name: NAMES.road, there: r?.sha || rows.get('road')?.state === 'left' ? 1 : 0, here: roadHere }, { id: 'times', name: NAMES.times, there: mine.length + lost, here: mine.length - away }];
  const now0 = first ? parts : [(JSON.parse(x.counted ?? 'null') as { parts: Parts } | null)?.parts[0] ?? parts[0]!, ...parts.slice(1)];
  run("UPDATE crossings SET state = 'on', switched = coalesce(CASE state WHEN 'on' THEN switched END, ?2), looked = ?2, tries = 0, error = NULL, counted = ?3, kept = json_patch(kept, ?4) WHERE account = ?1 AND area = 'astra'", me, now, JSON.stringify({ parts: now0, left }), JSON.stringify({ ...stands, so: null, ...first && kept.none ? { none: null, apart: null } : {} }));
  try { await commit(db, [], all); } catch (e) { if (e instanceof Stale) return null; throw e; }
  c.touch(me, 'astra'); if (gone.length) await letGo(c.env, gone, now); if (first) c.later(sendOn(c)); return { state: 'on', parts: now0, stuck: 0, left, next: HOUR };
}

/* ---- saying how it stands ---- */
function answer(x: Crossing | null, rows: Map<string, Carried>, next: number | null): Answer {
  if (x?.state === 'on' && x.counted) { const { parts, left } = JSON.parse(x.counted) as { parts: Parts; left: string[] }; return { state: 'on', parts, stuck: 0, left, next }; }
  const all = [...rows.values()], of = (kind: string) => all.filter((r) => r.kind === kind && (r.kind === 'time' || r.state === 'stuck' || r.state === 'left' || r.sha && (r.kind !== 'garage' || r.size))), part = (id: keyof typeof NAMES, kind: string) => ({ id, name: NAMES[id], there: of(kind).length, here: x?.state === 'back' || !x ? 0 : of(kind).filter((r) => r.state === 'copied' || r.state === 'here').length });
  const bad = x && x.state !== 'back' ? all.filter((r) => r.state === 'stuck') : [], torn = bad.filter((r) => r.kind === 'time').length;
  return { state: x?.state ?? 'back', parts: [part('garage', 'garage'), part('road', 'road'), part('times', 'time')], stuck: bad.length, left: [...bad.filter((r) => r.kind !== 'time').map((r) => `Your ${r.kind} couldn’t be read there.`), ...torn ? [torn === 1 ? 'One of your times couldn’t be read there.' : `${num(torn)} of your times couldn’t be read there.`] : []], next };
}

async function across(c: C): Promise<Answer> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, mine = c.actor.gen1!.id; let { x } = await begun(db, me, AREA, now); const k = keptOf(x), began = x.state === 'on' && !!k.none, on = x.state === 'on' && !began, says = (x: Crossing): Crossing => began ? { ...x, state: 'copying', counted: null } : x;
  if (k.id && k.id !== mine) throw new Refused('cannot', 'This was begun from another account in the older InFlite, so nothing of this one’s has been brought.');
  if (!k.id) await db.prepare("UPDATE crossings SET kept = json_set(kept, '$.id', ?2) WHERE account = ?1 AND area = 'astra'").bind(me, mine).run();
  // (once it's here, only what Astra for Mac or the old page has put there since is looked for, and once a day's enough)
  if (on && !k.so && x.looked + DAY > now) return answer(x, new Map(), HOUR);
  try {
    let rows = await rowsOf(c); const done = COURSES.every((q) => k.so?.asked?.includes(q)), wait = await times(c, x, rows), all = wait === null;
    if (!on || all) { if (!on) await garage(c, rows.get('garage'), done); await road(c, rows.get('road'), done); }
    const is = await crossingOf(db, me, AREA); if (!is) throw new Refused('not_found'); x = is; rows = await rowsOf(c);
    if (x.tries) { await crossed(db, me, AREA, { tries: 0, error: null }).run(); x = { ...x, tries: 0, error: null }; }
    if (!all) return answer(says(x), rows, wait);
    const bad = [...rows.values()].filter((r) => r.state === 'stuck'), tries = Math.min(...bad.map((r) => r.tries)); if (bad.length && !on) return answer(says(x), rows, tries < TRIES ? later(tries + 1, 30, HOUR) : null);
    if (c.body.to === 'copy' && !on) { if (x.state !== 'checked' && !began) await crossed(db, me, AREA, { state: 'checked' }).run(); return answer({ ...x, state: 'checked' }, rows, null); }
    return await put(c, x, rows, !on) ?? answer(says(x), rows, 1);
  } catch (e) { if (e instanceof Refused && ['source_down', 'source_signed_out', 'slow_down', 'changed_elsewhere', 'busy'].includes(e.code)) throw await refused(db, x, AREA, e); throw e; }
}

/** Their account there went before it was all here: puts what had come in its place, and that's all there'll be. False: it couldn't just now. */
export async function settled(c: C): Promise<boolean> {
  const db = c.env.DB, me = c.actor.account; return await alone(c.env, me, AREA, +c.now, async () => { const x = await crossingOf(db, me, AREA); if (!x || x.state === 'back') return false; if (x.state !== 'on') return !!await put(c, x, await rowsOf(c), true); const rows = keptOf(x).none ? await rowsOf(c) : null; return !rows?.size || !!await put(c, x, rows, true); }) ?? false;
}
/** Back to how it was. The garage there is made the same as this one first, as far as it lets us; everything else there never changed. */
async function back(c: C): Promise<Answer> {
  const db = c.env.DB, me = c.actor.account, x = await crossingOf(db, me, AREA); if (!x || x.state === 'back') return answer(x, new Map(), null);
  // (it began here and what's there hadn't all come: that's stopped, and this is where Astra is still)
  if (x.state === 'on' && keptOf(x).none) {
    const { results } = await db.prepare("DELETE FROM carried WHERE account = ?1 AND area = 'astra' RETURNING key").bind(me).all<{ key: string | null }>(); await crossed(db, me, AREA, { tries: 0, error: null, kept: JSON.stringify({ ...keptOf(x), so: null }) }).run(); for (const { key } of results) if (key) await c.env.FILES.delete(key).catch((e: unknown) => broke('carry:astra', e)); return answer({ ...x, state: 'back' }, new Map(), null);
  }
  if (x.state === 'on' && c.env.GEN1 && c.actor.gen1) {
    await sendOn(c); const owed = await db.prepare("SELECT 1 FROM crossings x JOIN astra_kept k ON k.account = x.account AND k.what = 'garage' WHERE x.account = ?1 AND x.area = 'astra' AND k.version <> coalesce(json_extract(x.kept, '$.garage.version'), 0)").bind(me).first();
    // (it stays owed, and goes when they come again, if the older InFlite won't have it for a few minutes on end)
    // (looks that failed before this are counted in the same place, and say why: those aren't tries at this)
    const tries = x.error ? 0 : x.tries; if (owed && tries < TRIES) { await crossed(db, me, AREA, { tries: tries + 1, error: null }).run(); return answer(x, new Map(), later(tries + 1, 15, HOUR)); }
  }
  const beside = await db.prepare("SELECT key FROM carried WHERE account = ?1 AND area = 'astra' AND ref = 'road'").bind(me).first<{ key: string | null }>();
  await db.batch([db.prepare("UPDATE crossings SET state = 'back', switched = NULL, tries = 0, error = NULL, counted = NULL, kept = json_patch(kept, '{\"so\":null}') WHERE account = ?1 AND area = 'astra'").bind(me), db.prepare("UPDATE carried SET key = NULL WHERE account = ?1 AND area = 'astra' AND ref = 'road'").bind(me)]);
  if (beside?.key) await c.env.FILES.delete(beside.key).catch((e: unknown) => broke('carry:astra', e)); c.touch(me, 'astra'); return answer({ ...x, state: 'back' }, new Map(), null);
}

export const astra: Mover = async (c) => {
  const db = c.env.DB, me = c.actor.account, home = c.body.to === 'back';
  // (theirs there has gone, and Astra is here: that's the end of it, with whatever had come)
  if (!home && c.actor.gen1gone && (await crossingOf(db, me, AREA))?.state === 'on') { if (!await settled(c)) return answer(await crossingOf(db, me, AREA), new Map(), 5); return answer(await crossingOf(db, me, AREA), new Map(), null); }
  if (!home) askable(c.env, c.actor);
  return await alone(c.env, me, AREA, +c.now, () => home ? back(c) : across(c)) ?? answer(await crossingOf(db, me, AREA), await rowsOf(c), 5);
};
