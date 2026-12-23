// Workouts: the library, their own, and files of them. One that's changed or removed changes no session that has it: a session keeps its own.
import { Refused, type AnswerOf, type Workout } from '@inflite/contract';
import { WORKOUTS, ergFromWorkout, fitFromWorkout, measured, mrcFromWorkout, zwoFromWorkout, type Used } from '@inflite/fit';
import { WORKOUT_FILE, readWorkout } from '@inflite/fit/workout-file.ts';
import type { Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { KEPT } from '../journal.ts';
import { dayAt, zoneOr } from '../views/when.ts';
import { headersFor } from '../views/files.ts';
import { shaOf } from './bytes.ts';
import { known, shapeOf, tooMuch, workoutIn } from './kept.ts';
import { numbersOn } from './plan.ts';
import { sessionNow } from './sessions.ts';
import { numbersFor } from './work.ts';

type Views = Handlers<'core', Env>;
const GONE = 'That workout isn’t here any more.', MOST = 500, now = async (c: Pick<Ctx, 'env' | 'actor' | 'now'>): Promise<Used> => numbersOn(await numbersFor(c, c.actor.account), dayAt(zoneOr(c.actor.zone), +c.now)), kept = (w: Workout, n: Used, mine: boolean): AnswerOf<'workouts.get'>['workout'] => ({ ...w, is: measured(w, n), mine });
/** One of their own, by its id. */
export async function ownWorkout(db: D1Database, account: string, id: string): Promise<Workout | null> { const r = await db.prepare('SELECT sport, workout FROM fit_workouts WHERE id = ?1 AND account = ?2 AND gone IS NULL').bind(id, account).first<{ sport: Workout['sport']; workout: string }>(); return r && { ...workoutIn(r.workout, r.sport), id }; }
/** As the files want one: each step by the time it takes, since a trainer knows nothing of distance. */
const byTime = (w: Workout, n: Used): Workout => { const speed = w.sport === 'run' ? 1000 / (n.run || 260) : w.sport === 'swim' ? 100 / (n.swim || 108) : 9, step = <T extends { secs?: number; metres?: number; from: number }>({ metres, ...s }: T) => ({ ...s, secs: s.secs ?? Math.max(1, Math.round((metres ?? speed * 60) / (speed * Math.max(.4, s.from)))) }); return { ...w, steps: w.steps.map((s) => 'repeat' in s ? { ...s, steps: s.steps.map(step) } : step(s)) }; };
const TYPE = { fit: 'application/vnd.ant.fit', zwo: 'application/xml', erg: 'text/plain; charset=utf-8', mrc: 'text/plain; charset=utf-8' } as const;

export const workoutViews: Pick<Views, 'workouts.list' | 'workouts.get' | 'workouts.set' | 'workouts.remove' | 'workouts.read' | 'workouts.file'> = {
  async 'workouts.list'(c) {
    const { sport, q } = c.query, words = (q ?? '').toLowerCase().split(/\s+/).filter(Boolean), [n, { results }] = await Promise.all([now(c), c.env.DB.prepare('SELECT id, sport, workout FROM fit_workouts WHERE account = ?1 AND gone IS NULL ORDER BY name COLLATE NOCASE, id').bind(c.actor.account).all<{ id: string; sport: Workout['sport']; workout: string }>()]);
    const all = [...results.map((r) => ({ w: { ...workoutIn(r.workout, r.sport), id: r.id }, mine: true })), ...WORKOUTS.map((w) => ({ w: shapeOf(w), mine: false }))]; return { workouts: all.filter(({ w }) => { const say = `${w.name} ${w.kind} ${w.about}`.toLowerCase(); return (!sport || w.sport === sport) && words.every((x) => say.includes(x)); }).map(({ w, mine }) => kept(w, n, mine)) };
  },
  async 'workouts.get'(c) { const n = await now(c), own = await ownWorkout(c.env.DB, c.actor.account, c.params.id), w = own ?? known(c.params.id, n.ftp); if (!w) throw new Refused('not_found', GONE); return { workout: kept(w, n, !!own) }; },
  async 'workouts.set'(c) {
    const db = c.env.DB, me = c.actor.account, { id } = c.params, no = tooMuch(c.body); if (no) throw new Refused('bad_request', no, { field: 'steps' }); if (!c.body.name.trim()) throw new Refused('bad_request', 'Give it a name.', { field: 'name' });
    if (known(id)) throw new Refused('cannot', 'That one’s in the library, so it stays as it is. Keep yours as another.', { field: 'id' }); const w = { ...shapeOf(c.body), id }, had = await db.prepare('SELECT account, gone FROM fit_workouts WHERE id = ?1').bind(id).first<{ account: string; gone: number | null }>(); if (had && had.account !== me) throw new Refused('bad_request', 'That id is taken.', { field: 'id' });
    if ((!had || had.gone !== null) && (await db.prepare('SELECT count(*) AS n FROM fit_workouts WHERE account = ?1 AND gone IS NULL').bind(me).first<number>('n') ?? 0) >= MOST) throw new Refused('cannot', `${MOST} workouts of your own is the most there’s room for. Remove some you don’t use first.`);
    await db.prepare('INSERT INTO fit_workouts (id, account, name, sport, workout, made, updated, gone) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, NULL) ON CONFLICT (id) DO UPDATE SET name = excluded.name, sport = excluded.sport, workout = excluded.workout, updated = excluded.updated, gone = NULL WHERE account = excluded.account').bind(id, me, w.name, w.sport, JSON.stringify(w), +c.now).run();
    c.touch(me, 'fitness'); return { workout: kept(w, await now(c), true) };
  },
  async 'workouts.remove'(c) { const r = await c.env.DB.prepare('UPDATE fit_workouts SET gone = ?3, updated = ?3 WHERE id = ?1 AND account = ?2 AND gone IS NULL RETURNING id').bind(c.params.id, c.actor.account, +c.now).first(); if (!r) throw known(c.params.id) ? new Refused('cannot', 'That one’s in the library, so it stays.') : new Refused('not_found', GONE); 
    // (forgotten with the rest of what's been removed, a month on)
    await c.env.DB.prepare('DELETE FROM fit_workouts WHERE account = ?1 AND gone < ?2').bind(c.actor.account, +c.now - KEPT).run(); c.touch(c.actor.account, 'fitness'); return { ok: true as const }; },
  async 'workouts.read'(c) {
    const parts: Uint8Array[] = [], r = c.raw?.getReader(); let size = 0; while (r) { const { done, value } = await r.read(); if (done) break; size += value.length; if (size > WORKOUT_FILE) { await r.cancel().catch(() => {}); throw new Refused('too_big', 'That’s too big to be a workout.'); } parts.push(value); }
    const b = new Uint8Array(size); let at = 0; for (const p of parts) { b.set(p, at); at += p.length; } const n = await now(c); let w; try { w = readWorkout(c.query.name, b, { ftp: n.ftp }); } catch (e) { throw new Refused('bad_request', (e as Error).message); }
    // (the same file is the same workout, so that keeping it twice keeps one)
    const x = shapeOf(w); return { workout: { ...x, id: `own-${(await shaOf(new TextEncoder().encode(JSON.stringify([c.actor.account, x.name, x.sport, x.steps])))).slice(0, 32)}` } };
  },
  async 'workouts.file'(c) {
    const { id } = c.params, { as } = c.query, n = await now(c), w = await ownWorkout(c.env.DB, c.actor.account, id) ?? known(id, n.ftp) ?? (id.startsWith('itm_') ? (await sessionNow(c, id))?.workout : null); if (!w) throw new Refused('not_found', GONE); if (!w.steps.length) throw new Refused('cannot', 'It says nothing of what to do, so there’s nothing for a file to hold.');
    if (as !== 'fit' && w.sport !== 'ride' && !(as === 'zwo' && w.sport === 'run')) throw new Refused('cannot', as === 'zwo' ? 'A ZWO file is for a ride or a run. Take it as FIT.' : 'That kind of file is only for rides. Take it as FIT.', { field: 'as' });
    const t = byTime(w, n), ftp = n.ftp ?? 200, b = as === 'fit' ? fitFromWorkout(w, { ...(n.run && w.sport === 'run' ? { pace: 1000 / n.run } : n.swim && w.sport === 'swim' ? { pace: 100 / n.swim } : {}), created: +c.now }) : new TextEncoder().encode(as === 'zwo' ? zwoFromWorkout(t) : as === 'erg' ? ergFromWorkout(t, ftp) : mrcFromWorkout(t));
    const h = headersFor(`${w.name.replace(/[/\\]/g, '-')}.${as}`, '', ''); for (const k of ['accept-ranges', 'etag']) h.delete(k); h.set('content-type', TYPE[as]); h.set('content-disposition', h.get('content-disposition')!.replace(/^inline/, 'attachment')); h.set('content-length', String(b.length)); return new Response(b as BodyInit, { headers: h });
  },
};
