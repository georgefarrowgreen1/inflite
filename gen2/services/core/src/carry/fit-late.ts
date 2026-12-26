// After the switch: a look there each hour, and whenever InFlite opens, for what an old phone sent it late, or somebody did
// there by habit. Rides come, what Garmin and Strava go on giving it too (./fit-wait.ts), a new name comes, and one more route or
// outing does; what's been taken out here stays out, and a plan changed there is only said. Nothing made here goes there.
import { Refused, type AnswerOf } from '@inflite/contract';
import { together } from '@inflite/server';
import { broke } from '../env.ts';
import { arrive, follow, inAlready } from '../fitness/arrive.ts';
import { inTurn, shaOf } from '../fitness/bytes.ts';
import { known, saidOf, save, settle, steadily, type Src } from '../fitness/work.ts';
import { unmade } from '../homes.ts';
import { commit, explain, toItem, type Row, type Write } from '../store.ts';
import { sayChanged } from '../words.ts';
import { count, dayName, weekdayName } from '../views/say.ts';
import { dayAt, daysFrom } from '../views/when.ts';
import { onlyHere } from './fit-back.ts';
import { behindSaid, inside, itsFault, late, nameOf, numbersOf, onlyThis, uncopy, type Go } from './fit-copy.ts';
import { AREA, DAY, HOUR, MIN, blank, drop, hidden, keep, mark, rawOf, rowsOf, type ActMore } from './fit-rows.ts';
import { UNSAID, rowsSaid, staying, restOf, unitsOf, type Kept1 } from './fit-rest.ts';
import { chores } from './fit-switch.ts';
import { fileThere, meThere, reviewThere, type Act, type OldOuting, type OldState } from './fit-there.ts';
import { makeRoom, nightsSince, noteWaiting, takeWaiting } from './fit-wait.ts';
import { hands } from './hands.ts';
import { onto, outingSaid } from './outings.ts';
import type { Carried } from './run.ts';

type Answer = AnswerOf<'carry.run'>;
const WAITS = [10 * MIN, HOUR, 6 * HOUR, 17 * HOUR], OFTEN = 5 * MIN, busy = () => new Refused('busy', undefined, { retry: 5 }), j = JSON.stringify;
/** What the older plan is made from. When they feel something, or change how it looks, that isn't it. */
export const planIn = (d: OldState | null | undefined) => { const { profile, plan, rhythm, swaps, workouts } = d ?? {}; const { ftpLog: _, ...p } = profile ?? {}; return j([p, plan ?? null, rhythm ?? null, swaps ?? {}, workouts ?? []]); };

/** One that's new there: already here by its service's own number, or fetched, with the two of it compared, and taken in as anything is. */
async function late1(g: Go, r: Carried): Promise<Carried> {
  const { c, db, me } = g, a = rawOf<Act>(r), [source, ref] = nameOf(a.id), more: ActMore = { src: [source, ref] }, here = async (id: string, o: Partial<Carried> = {}, m: ActMore = more): Promise<Carried> => ({ ...r, item: id, state: 'here', here: await db.prepare('SELECT version FROM items WHERE id = ?1').bind(id).first<number>('version'), error: null, tries: 0, at: g.now, more: j(m), ...o });
  // (one that was copied, and left behind as it came out differently, is still here where nobody sees it: that's taken out once there's a whole one to take its place)
  const had = await inAlready(c, source, ref), it0 = had && r.state !== 'found' ? (await known(db, [had])).get(had) : undefined, shut = !!it0 && hidden(it0.row); if (had && !shut) return here(had); const bytes = await fileThere(c, a.id), sha = await shaOf(bytes); if (bytes.length !== a.size || await shaOf(await fileThere(c, a.id)) !== sha) throw new Error('differs');
  const { leg, unread, kind, of } = await inTurn(() => inside(c, a, bytes), 2 * MIN), one = of <= 1, review = one ? await reviewThere(c, a.id) : null, secs = (a.sum as { secs?: number } | null)?.secs, s = (a.sum ?? {}) as Record<string, number | undefined>;
  if (shut) await uncopy(g, [{ ...r, item: had }], true); const { came } = await arrive(c, [{ source, ref, recording: { bytes, kind: leg ? 'zip' : kind, ...(a.file ? { name: a.file } : {}) }, ...(one ? { older: { was: a, ...(review?.effort ? { effort: review.effort } : {}), ...(review?.notes ? { notes: review.notes } : {}) } } : {}),
    listed: { type: 'activity', ref, title: a.name?.trim() || 'Ride', starts: new Date(a.start).toISOString(), ...(secs ? { ends: new Date(a.start + secs * 1000).toISOString() } : {}), data: { sport: a.sport, planned: false, done: true, ...(a.indoor ? { indoor: true } : {}), ...(s.dist ? { distance: s.dist } : {}), ...(s.ascent ? { climb: s.ascent } : {}), ...(s.avgPwr ? { power: s.avgPwr } : {}), ...(s.avgHr ? { heart: s.avgHr } : {}) } } as never }], { quiet: true });
  const it = came.find((x) => x.ref === ref) ?? came[0]; if (!it?.id) throw new Error(it?.say ?? 'nothing came of it'); if (it.how === 'removed') return { ...r, item: it.id, state: 'left', error: null, more: j({ ...more, removed: true }) };
  await follow(c, [...new Set(came.flatMap((x) => x.id ?? []))]); return here(it.id, { size: a.size, sha }, { ...more, ...(review ? { review } : {}), ...(unread ? { unread } : {}) });
}
/** Given another name there: taken, unless they've given it one here. */
async function renamed(g: Go, all: { r: Carried; to: string }[]): Promise<void> {
  const { c, db, me } = g; for (const { r, to } of all) await steadily(async () => {
    const k = r.item ? (await known(db, [r.item])).get(r.item) : undefined, [source, ref] = nameOf(r.ref), src = k?.sources.find((s) => s.source === source && s.ref === ref); if (!k?.fit || !src || k.row.deleted !== null) return;
    const now: Src = { ...src, said: j({ ...saidOf(src), title: to }), at: g.now }, s = await settle(c, me, numbersOf(rawOf<Act>(r)), { id: k.row.id, was: k.row, fit: k.fit, sources: k.sources.map((x) => x === src ? now : x) }), why = { by: 'connector' as const, who: 'The older InFlite' };
    await save(c, me, { steps: [{ ...s, ...(s.row.title !== k.row.title ? { entry: explain(c, 'changed', k.row, s.row, sayChanged(toItem(k.row, c.actor), toItem(s.row, c.actor), c.actor.zone, null), why) } : {}) }], sources: [{ now, was: src }], also: unmade(db, [{ was: k.row, now: { ...k.row, version: k.row.version + 1 } as Row }]) });
  }, busy);
}

export async function lookLate(g: Go): Promise<Answer> {
  const { c, db, me, kept } = g; let next = 3600, short = false, there: Set<string> | null = null;
  if (g.now - g.x.looked >= OFTEN || g.x.error) {
    const m = await meThere(c, kept.at! - MIN), had = new Map((await rowsOf(db, me, ['activity'], 'AND ref IN (SELECT value FROM json_each(?3))', j(m.acts.map((a) => a.id)))).map((r) => [r.ref, r])), rows: Carried[] = [], names: { r: Carried; to: string }[] = [];
    there = new Set(m.ids); for (const a of m.acts) { const r = had.get(a.id), raw = j(a); if (!r) { rows.push(blank(c, 'activity', a.id, raw, { there: a.start, state: 'found', more: j({ src: nameOf(a.id) } satisfies ActMore) })); continue; } if (r.raw === raw) continue; const to = a.name?.trim(); if (to && r.state === 'here' && to !== rawOf<Act>(r).name?.trim()) names.push({ r, to }); rows.push({ ...r, raw }); }
    await renamed(g, names); const set = await db.prepare(`SELECT raw FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'settings'`).bind(me).first<string>('raw'), was = set && planIn((JSON.parse(set) as Kept1).data), now = planIn(m.data);
    // (whatever they did last there is what's said, on the day this found it)
    if (was && was !== now && kept.plan?.is !== now) kept.plan = { ver: m.ver, at: g.now, is: now }; else if (was === now) delete kept.plan;
    kept.at = m.at; await together(db, [...keep(db, me, rows), ...await noteWaiting(g, m), mark(db, me, { kept })]); await nightsSince(g, m); await others(g); if (await makeRoom(g, m)) next = OFTEN / 1000;
  }
  // (one began before another out of the same file, so that a file with several in it is read by the first of them)
  const left = await rowsOf(db, me, ['activity', 'waiting'], "AND state = 'found' AND at <= ?3 ORDER BY length(ref), there", g.now); for (const r of left) {
    if (late(g)) { short = true; break; } try { await together(db, keep(db, me, [await (r.kind === 'waiting' ? takeWaiting : late1)(g, r)])); } catch (e) {
      if (e instanceof Refused && e.code !== 'not_found' && e.code !== 'cannot' && !await onlyThis(c, e, g.now)) throw e; if (!(e instanceof Refused) && (e as Error).message !== 'differs') broke('carry.fitness.late', e); const wait = WAITS[r.tries]; await together(db, keep(db, me, [{ ...r, tries: r.tries + 1, state: wait === undefined ? 'stuck' : 'found', error: (e as Error).message.slice(0, 200), at: g.now + (wait ?? 0) }])); }
  }
  if (!short) await behindAgain(g, there); if (!short) await mark(db, me, { looked: g.now, error: null, tries: 0 }).run(); next = Math.min(next, await chores(g)); return { ...await saidLate(g), next: short ? 1 : next };
}
/** What was left behind, or never came, is tried once more a day after it last was, when nothing else is waiting. Until it comes it's as it was, and named; if the older one can't be asked just now, that holds up nothing.
 *  One that isn't in its list (`there`) or anywhere else there any more, a day apart, has nothing left to come, or to say. */
async function behindAgain(g: Go, there: ReadonlySet<string> | null): Promise<void> {
  const { db, me } = g, all = await rowsOf(db, me, ['activity', 'waiting'], "AND state IN ('left', 'stuck') AND error IS NOT NULL AND json_extract(more, '$.removed') IS NULL AND at <= ?3 ORDER BY at, length(ref), ref", g.now - DAY);
  for (const r of all) {
    if (late(g)) return; try { await together(db, keep(db, me, [await (r.kind === 'waiting' ? takeWaiting : late1)(g, r)])); } catch (e) {
      const its = itsFault(e), gone = e instanceof Refused && e.code === 'not_found', off = gone && r.kind === 'activity' && !!there && !there.has(r.ref); if (!(e instanceof Refused) && (e as Error).message !== 'differs') broke('carry.fitness.behind', e); if (off && r.error === AWAY) { await together(db, drop(db, [r])); continue; }
      await db.prepare(`UPDATE carried SET at = ?4, tries = tries + 1, error = ?5 WHERE account = ?1 AND area = '${AREA}' AND ref = ?2 AND part = ?3`).bind(me, r.ref, r.part, g.now, off ? AWAY : r.error).run(); if (its) return;
    }
  }
}
const AWAY = 'isn’t there any more';
/** Another route planned there, and outings said yes to there since. */
async function others(g: Go): Promise<void> {
  const { c, db, me, kept } = g, write = async (b: { writes: Write[]; rows: Carried[] }) => { await commit(db, b.writes, [...unmade(db, b.writes), ...keep(db, me, b.rows)]); for (const w of b.writes) c.touch(w.now.space, 'items', w.now.seq); };
  // (if only this can't be asked, everything else comes all the same)
  try { await steadily(async () => { const had = await rowsOf(db, me, ['route']), b = await hands.route.laterRoute(c, had.filter((r) => r.ref !== UNSAID)); if (b) await write({ writes: b.writes, rows: [b.row] }); if (had.some((r) => r.ref === UNSAID)) await together(db, drop(db, had.filter((r) => r.ref === UNSAID))); }, busy); } catch (e) { if (!(e instanceof Refused && e.code === 'not_found') && !await onlyThis(c, e, g.now)) throw e; }
  const now = await hands.outings.readOutings(c), had = await rowsOf(db, me, ['outing']), fresh = now.flatMap((r) => { const was = had.find((x) => x.ref === r.ref); return was && was.state !== 'left' ? [] : [onto(r, was)]; }); if (fresh.length) await steadily(async () => write(await hands.outings.bringOutings(c, fresh)), busy);
  const off = had.filter((r) => r.state === 'here' && r.there > g.now && !now.some((x) => x.ref === r.ref)).map((r) => r.ref); if (j(off) !== j(kept.off ?? [])) { if (off.length) kept.off = off; else delete kept.off; await mark(db, me, { kept }).run(); }
}
/** Where things stand, for the page. */
async function saidLate(g: Go): Promise<Omit<Answer, 'next'>> {
  const { db, me, kept, zone } = g, today = dayAt(zone, g.now), n = (await db.prepare(`SELECT coalesce(sum(state <> 'left'), 0) AS there, coalesce(sum(state = 'here'), 0) AS here, coalesce(sum(state = 'stuck'), 0) AS stuck FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind IN ('activity', 'waiting')`).bind(me).first<{ there: number; here: number; stuck: number }>())!, r = await restOf(g), out: string[] = [];
  if (kept.plan?.at) { const day = dayAt(zone, kept.plan.at), n = daysFrom(day, today), on = n < 2 ? dayName(day, today) : `on ${n < 7 ? weekdayName(day) : dayName(day, today)}`; out.push(`You changed your plan in the older InFlite ${on}. It isn’t used any more.`); }
  if (n.stuck) out.push(`${count(n.stuck, 'activity', 'activities')} added to the older InFlite since couldn’t be brought.`);
  for (const x of r.outings) { const o = rawOf<OldOuting>(x); if (x.state !== 'here' || o.start < g.now) continue; out.push(kept.off?.includes(x.ref) ? outingSaid(g.c, o, 'isn’t on your list in the older InFlite any more. It’s still in your diary here.') : outingSaid(g.c, o)); }
  // (their units are told each time, since whoever asked may not have heard the first)
  const units = unitsOf(r.set.data); return { state: 'on', ...(units ? { account: { units } } : {}), parts: rowsSaid(g.x.counted, n), stuck: n.stuck, left: [...out, ...await behindSaid(g), ...await onlyHere(g), ...staying(r)].map((x) => x.slice(0, 300)) };
}
