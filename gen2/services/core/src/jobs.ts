// Jobs: what an assistant does for someone at a time of its own, with nobody there. InFlite starts none of them. It keeps the
// words as the person agreed to them, holds back everything a connection does while it's at one, and gathers what it left.
import { JOBS, JOB_NAME, JOB_NOTE, Refused, type Actor, type Job } from '@inflite/contract';
import { iso, newId, together, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import { unsaid } from './fitness/alone.ts';
import { inJob, undone } from './plans.ts';
import { typesFor, visible } from './spaces.ts';
import { inLines, plainly } from './told.ts';
import { DAYS, count } from './views/say.ts';
import { addDays, dayAt, instantOn, weekday, zoneOr } from './views/when.ts';
type Core = Handlers<'core', Env>;
type Change = Awaited<ReturnType<Core['jobs.start']>>['since'][number];
interface JobRow { id: string; account: string; name: string; mark: string; say: string; days: string; at: string; zone: string; app: string | null; app_name: string | null; known: number | null; client: string | null; state: Job['state']; back: number; wrote: string | null; sure: number | null; mailed: number | null; made: number; next: number | null; missed: number; miss: number | null }
interface RunRow { id: string; job: string; account: string; app: string; app_name: string | null; started: number; ended: number | null; waits: number; note: string | null }

const HOUR = 36e5, DAY = 24 * HOUR, QUIET_FOR = 6 * HOUR;
/** The longest one runs for, how long everything still waits once it's finished, and how long after its time it's been missed. */
const LONGEST = 2 * HOUR, AFTER = HOUR, LATE = 2 * HOUR;
/** Started this long before its time, it's that time's. */
const EARLY = HOUR;
/** How long a run is kept, how long a suggestion waits, and how many one app may have waiting. */
const KEPT = 30 * DAY, WAITS = 7 * DAY, ASKS = 5;
const WEEK = 7 * DAY, MOST = 50, LOT = 200;

const GONE = 'That job isn’t here any more.', FULL = 'You have twelve jobs, which is the most there can be. Stop one first.';
const own = (a: Actor) => { if (a.via !== 'session') throw new Refused('not_allowed', 'Only you can do that, in InFlite.'); };
/** What a job's called, as it's looked for: however an assistant writes it. */
const markOf = (name: string) => name.normalize('NFKC').toLowerCase().replace(/["'‘’“”«»]/g, '').replace(/\s+/g, ' ').trim();
/** What an app's called to its person. One that isn't known only says that's its name. */
const called = (name: string | null, known: unknown) => { const n = plainly(name || 'An app'); return known ? n : `“${n}”`; };
function wordsOf(b: { name: string; say: string; days: number[] }) {
  const name = plainly(b.name, JOB_NAME), say = inLines(b.say); if (!markOf(name)) throw new Refused('bad_request', 'Give it a name.', { field: 'name' }); if (!say) throw new Refused('bad_request', 'Say what to do.', { field: 'say' });
  return { name, mark: markOf(name), say, days: JSON.stringify([...b.days].sort((x, y) => x - y)) };
}
/** When it's next for, after this: the same time by its own clock, whatever the clocks do and wherever they are. */
export function nextAt(j: { days: number[]; at: string; zone: string }, after: number): number {
  const from = addDays(dayAt(j.zone, after), -1);
  for (let i = 0; i < 10; i++) { const day = addDays(from, i); if (!j.days.includes(weekday(day))) continue; const t = instantOn(j.zone, day, j.at); if (t > after) return t; }
  throw new RangeError('a job with no day');
}
/** When to see whether it ran: a while after the next time it's for. */
const look = (r: { days: string; at: string; zone: string }, now: number) => nextAt({ days: JSON.parse(r.days) as number[], at: r.at, zone: r.zone }, now - LATE) + LATE;

const one = async (c: Ctx, id: string) => { const r = await c.env.DB.prepare("SELECT * FROM jobs WHERE id = ?1 AND account = ?2 AND (state <> 'waiting' OR made > ?3)").bind(id, c.actor.account, +c.now - WAITS).first<JobRow>(); if (!r) throw new Refused('not_found', GONE); return r; };
const changed = (c: Ctx) => c.touch(c.actor.account, 'account');
/** How many things a run left and how many were kept, as they are now: what's been made in a plan's place counts, and not what was there before. */
const COUNTED = `(SELECT coalesce(sum(json_array_length(p.steps)), 0) FROM plans p WHERE p.run = r.id AND p.next IS NULL) AS put,
  (SELECT count(*) FROM plans p, json_each(p.results) x WHERE p.run = r.id AND p.next IS NULL AND p.state IN ('done', 'part-done') AND json_extract(x.value, '$.ok') AND NOT ${undone('p')}) AS kept`;
async function shown(c: Ctx, rows: JobRow[]): Promise<Job[]> {
  const { results: runs } = rows.length ? await c.env.DB.prepare(`SELECT r.*, ${COUNTED} FROM (SELECT *, row_number() OVER (PARTITION BY job ORDER BY started DESC, rowid DESC) AS k FROM runs WHERE job IN (SELECT value FROM json_each(?1)) AND started > ?2) r WHERE r.k <= 10 ORDER BY r.started DESC`)
    .bind(JSON.stringify(rows.map((r) => r.id)), +c.now - KEPT).all<RunRow & { put: number; kept: number }>() : { results: [] };
  return rows.map((r) => ({ id: r.id, name: r.name, say: r.say, days: JSON.parse(r.days) as number[], at: r.at, zone: r.zone, made: iso(r.made), state: r.state, back: r.state === 'stopped' && !!r.back,
    app: r.app ? { id: r.app, name: r.app_name ?? '', known: !!r.known } : null, ...(r.wrote === null ? {} : { by: { name: r.wrote, known: !!r.sure, mailed: !!r.mailed } }), ...(r.state === 'on' && r.miss !== null ? { missed: iso(r.miss) } : {}),
    runs: runs.filter((x) => x.job === r.id).map((x) => { const over = x.ended ?? (x.started <= +c.now - LONGEST ? x.started + LONGEST : null); return { id: x.id, started: iso(x.started), ended: over === null ? null : iso(over), put: x.put, kept: x.kept, ...(x.note ? { note: x.note } : {}) }; }) }));
}
const shownOne = async (c: Ctx, r: JobRow) => ({ job: (await shown(c, [r]))[0]! });
/** SQL: they have room for one more, and none that's called this (?`mark`). ?1 is the account, and ?`but` one that doesn't count. */
const room = (mark: number, but: number) => `(SELECT count(*) FROM jobs k WHERE k.account = ?1 AND k.state <> 'waiting' AND k.id <> ?${but}) < ${JOBS} AND NOT EXISTS (SELECT 1 FROM jobs k WHERE k.account = ?1 AND k.state <> 'waiting' AND k.id <> ?${but} AND k.mark = ?${mark})`;
const isFull = async (c: Ctx) => (await c.env.DB.prepare("SELECT count(*) AS n FROM jobs WHERE account = ?1 AND state <> 'waiting'").bind(c.actor.account).first<number>('n') ?? 0) >= JOBS;

/* ---- what one's told as it starts ---- */
/** What was left last time, and how much of it was kept: only the app's own steps, as it put them. What a person made of a plan isn't its to hear. */
async function keptOf(db: D1Database, run: string): Promise<{ of: number; kept: number } | null> {
  const { results: all } = await db.prepare(`SELECT p.id, p.next, p.theirs, (SELECT json_group_array(json_extract(x.value, '$.id')) FROM json_each(p.steps) x) AS ids,
    CASE WHEN p.state IN ('done', 'part-done') AND NOT ${undone('p')} THEN (SELECT json_group_array(json_extract(x.value, '$.step')) FROM json_each(p.results) x WHERE json_extract(x.value, '$.ok')) ELSE '[]' END AS oks FROM plans p WHERE p.run = ?1`).bind(run).all<{ id: string; next: string | null; theirs: number | null; ids: string; oks: string }>();
  let of = 0, kept = 0; const by = new Map(all.map((p) => [p.id, p]));
  for (const p of all) {
    if (p.theirs || (p.next && !by.get(p.next)?.theirs)) continue; let last = p; for (let n; last.next && (n = by.get(last.next)); last = n);
    const ids = JSON.parse(p.ids) as string[], oks = new Set(JSON.parse(last.oks) as string[]); of += ids.length; kept += ids.filter((x) => oks.has(x)).length;
  }
  return of ? { of, kept } : null;
}
/** SQL: a part of an item's `data`, in an entry of the journal's. */
const part = (when: 'before' | 'after', path: string) => `json_extract(json_extract(j.${when}, '$.data'), '${path}')`;
const SAME = ['title', 'space', 'starts', 'ends', 'all_day', 'all_day_until'].map((k) => `json_extract(j.before, '$.${k}') IS json_extract(j.after, '$.${k}')`).join(' AND ');
/** SQL: nothing about it changed but a vote, somebody's own alert, or what it's linked to, which may be something this app isn't given. If what an event became wasn't kept there's no telling, and it isn't said. */
const QUIET = `(j.did = 'changed' AND (j.after IS NULL AND i.type IN ('event', 'money') OR j.after IS NOT NULL AND ${SAME} AND json_remove(json_extract(j.before, '$.data'), '$.poll', '$.alerts') IS json_remove(json_extract(j.after, '$.data'), '$.poll', '$.alerts')))`;
/** What's changed since then in all that this app may see: each thing once, by its name now, and what happened to it. Never who did it, and nothing about a vote. */
async function since(c: Ctx, from: number): Promise<Change[]> {
  const db = c.env.DB, spaces = await visible(db, c.actor), types = typesFor(c.actor); if (!types.length) return [];
  // (a vote that's open is left out whole. What's narrowed is narrowed before anything's counted)
  const { results } = await db.prepare(`SELECT * FROM (SELECT j.rowid AS n, j.at, j.item AS id, j.did, i.title, i.deleted, json_extract(i.data, '$.done') AS isDone, json_extract(j.before, '$.space') AS came, ${QUIET} AS quiet,
      j.did = 'changed' AND i.type IN ('task', 'activity') AND coalesce(${part('after', '$.done')}, 0) <> 0 AND coalesce(${part('before', '$.done')}, 0) = 0 AS done
    FROM journal j JOIN items i ON i.id = j.item WHERE j.space IN (SELECT value FROM json_each(?1)) AND j.at > ?3 AND j.did <> 'said' AND i.space IN (SELECT value FROM json_each(?1)) AND i.type IN (SELECT value FROM json_each(?2)) AND i.sealed = 0 AND i.title <> '' AND (i.type <> 'document' OR json_extract(i.data, '$.kind') IN ('note', 'list'))
      AND NOT (i.type = 'event' AND json_extract(i.data, '$.poll') IS NOT NULL AND json_extract(i.data, '$.poll.settled') IS NULL)${unsaid(c.actor, 'i.id')} ORDER BY j.at DESC, j.rowid DESC LIMIT 500) ORDER BY at, n`)
    .bind(JSON.stringify(spaces), JSON.stringify(types), from).all<{ id: string; did: 'made' | 'changed' | 'removed'; title: string; deleted: number | null; isDone: unknown; came: string | null; quiet: number; done: number }>();
  const all = new Map<string, typeof results>(); for (const r of results) { const had = all.get(r.id); all.delete(r.id); all.set(r.id, had ? [...had, r] : [r]); }
  return [...all.values()].reverse().flatMap((rs): Change[] => {
    const { id, title, deleted, isDone } = rs[0]!, added = rs.some((r) => r.did === 'made' || (r.did === 'changed' && r.came !== null && !spaces.includes(r.came)));
    const what = deleted !== null ? added ? null : 'removed' : isDone && rs.some((r) => r.done) ? 'done' : added ? 'added' : rs.some((r) => !r.quiet) ? 'changed' : null; return what ? [{ id, title, what }] : [];
  }).slice(0, MOST);
}
/** They're told once, if there's anything there: by whatever ended it. */
async function tellOf(c: Ctx, r: RunRow, known: unknown) {
  const n = await c.env.DB.prepare("SELECT coalesce(sum(json_array_length(steps)), 0) AS n FROM plans WHERE run = ?1 AND state = 'proposed' AND next IS NULL").bind(r.id).first<number>('n') ?? 0; c.touch(r.account, 'account');
  // (once in six hours for each job, however often it's done: an app says when it starts and finishes one, so it'd otherwise be the one to say how often they hear from it. One they've since taken off their list has nothing to go by, and can't be started again)
  if (!n || !await c.env.DB.prepare(`UPDATE jobs SET told = ?2 WHERE id = ?1 AND (told IS NULL OR told <= ?2 - ${QUIET_FOR}) RETURNING id`).bind(r.job, +c.now).first() && await c.env.DB.prepare('SELECT id FROM jobs WHERE id = ?1').bind(r.job).first()) return;
  c.tell({ account: r.account, title: `${called(r.app_name, known)} left you ${count(n, 'thing')}`, body: 'Nothing’s changed. Keep what you like.', url: `/ask/left/${r.id}`, tag: `job-${r.job}`, kind: 'account' });
}

export const jobs: Pick<Core, 'jobs.list' | 'jobs.set' | 'jobs.answer' | 'jobs.end' | 'jobs.given' | 'jobs.suggest' | 'jobs.start' | 'jobs.finish' | 'jobs.now' | 'jobs.stop' | 'jobs.back' | 'jobs.due'> = {
  async 'jobs.list'(c) { const { results } = await c.env.DB.prepare("SELECT * FROM jobs WHERE account = ?1 AND (state <> 'waiting' OR made > ?2) ORDER BY made, rowid").bind(c.mine, +c.now - WAITS).all<JobRow>(); return { jobs: await shown(c, results) }; },
  async 'jobs.set'(c) {
    own(c.actor); const db = c.env.DB, { id } = c.params, w = wordsOf(c.body), { at } = c.body, had = await db.prepare('SELECT * FROM jobs WHERE id = ?1').bind(id).first<JobRow>(); if (had && had.account !== c.actor.account) throw new Refused('not_found', GONE); if (!had && !id.startsWith('job_')) throw new Refused('bad_request', undefined, { field: 'id' });
    const zone = had?.zone ?? zoneOr(c.actor.zone), next = look({ days: w.days, at, zone }, +c.now);
    // (when it's for has changed, so what was missed before then was something else)
    const row = had ? await db.prepare(`UPDATE jobs SET name = ?3, mark = ?4, say = ?5, days = ?6, at = ?7, next = ?8, missed = CASE WHEN days = ?6 AND at = ?7 THEN missed ELSE 0 END, miss = CASE WHEN days = ?6 AND at = ?7 THEN miss END WHERE id = ?2 AND account = ?1 AND (state = 'waiting' OR ${room(4, 2)}) RETURNING *`).bind(c.actor.account, id, w.name, w.mark, w.say, w.days, at, next).first<JobRow>()
      : await db.prepare(`INSERT INTO jobs (account, id, name, mark, say, days, at, zone, state, made) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'stopped', ?9 WHERE ${room(4, 2)} RETURNING *`).bind(c.actor.account, id, w.name, w.mark, w.say, w.days, at, zone, +c.now).first<JobRow>();
    if (!row) { if (had) await one(c, id); throw !had && await isFull(c) ? new Refused('cannot', FULL) : new Refused('cannot', 'You have a job called that already.', { field: 'name' }); } changed(c); return shownOne(c, row);
  },
  async 'jobs.answer'(c) {
    own(c.actor); const db = c.env.DB, r = await one(c, c.params.id); if (r.state !== 'waiting') { if (!c.body.yes) throw new Refused('already_done', 'You’ve said yes to that already. You can stop it in Jobs.'); return shownOne(c, r); }
    if (!c.body.yes) { await db.prepare("DELETE FROM jobs WHERE id = ?1 AND state = 'waiting'").bind(r.id).run(); changed(c); return { job: null }; }
    // (what it does from here on is these words, as they were read just now)
    const say = c.body.say === undefined ? r.say : wordsOf({ name: r.name, days: [1], say: c.body.say }).say;
    for (let turn = 0; turn < 3; turn++) {
      const { results } = await db.prepare("SELECT mark FROM jobs WHERE account = ?1 AND state <> 'waiting'").bind(c.actor.account).all<{ mark: string }>(), taken = new Set(results.map((x) => x.mark)); let name = r.name; for (let i = 2; taken.has(markOf(name)); i++) name = `${r.name.slice(0, JOB_NAME - 3)} ${i}`;
      const row = await db.prepare(`UPDATE jobs SET state = 'on', name = ?3, mark = ?4, say = ?5, next = ?6, looked = 0 WHERE id = ?2 AND account = ?1 AND state = 'waiting' AND ${room(4, 2)} RETURNING *`).bind(c.actor.account, r.id, name, markOf(name), say, look(r, +c.now)).first<JobRow>(); if (row) { changed(c); return shownOne(c, row); }
      if (await isFull(c)) throw new Refused('cannot', FULL); const now = await one(c, r.id); if (now.state !== 'waiting') return shownOne(c, now);
    }
    throw new Refused('busy', undefined, { retry: 1 });
  },
  // (its runs stay for now. One that's at it still has everything held back, and what it left is still there to keep)
  async 'jobs.end'(c) { own(c.actor); const r = await one(c, c.params.id); await c.env.DB.prepare('DELETE FROM jobs WHERE id = ?1 AND account = ?2').bind(r.id, c.actor.account).run(); changed(c); return { ok: true }; },
  async 'jobs.given'(c) {
    const b = c.body, r = await one(c, b.id); if (r.state === 'waiting') throw new Refused('cannot', 'Read it and say yes to it first.');
    const row = await c.env.DB.prepare("UPDATE jobs SET app = ?3, app_name = ?4, known = ?5, client = ?6, state = 'on', back = 0, next = ?7, missed = 0, miss = NULL, looked = 0 WHERE id = ?1 AND account = ?2 AND state <> 'waiting' RETURNING *").bind(r.id, c.actor.account, b.access, plainly(b.name), b.known ? 1 : 0, b.client, look(r, +c.now)).first<JobRow>(); if (!row) throw new Refused('not_found', GONE); changed(c); return shownOne(c, row);
  },

  /* ---- an app's, by way of the front door ---- */
  async 'jobs.suggest'(c) {
    const db = c.env.DB, a = c.actor, b = c.body, w = wordsOf(b), since = +c.now - WAITS, same = () => db.prepare("SELECT id FROM jobs WHERE account = ?1 AND app = ?2 AND state = 'waiting' AND made > ?3 AND mark = ?4 AND say = ?5 AND days = ?6 AND at = ?7").bind(a.account, a.access, since, w.mark, w.say, w.days, b.at).first<string>('id'), had = await same(); if (had) return { id: had };
    const id = newId('job'), app = plainly(a.app || 'An app'), known = a.known ? 1 : 0;
    // (how many it has waiting is all that's counted. Anything else that's here isn't for it to know)
    const made = await db.prepare(`INSERT INTO jobs (id, account, name, mark, say, days, at, zone, app, app_name, known, client, state, wrote, sure, mailed, made) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'waiting', ?10, ?11, ?13, ?14
      WHERE (SELECT count(*) FROM jobs WHERE account = ?2 AND app = ?9 AND state = 'waiting' AND made > ?15) < ${ASKS} RETURNING id`).bind(id, a.account, w.name, w.mark, w.say, w.days, b.at, zoneOr(a.zone), a.access, app, known, b.client, b.mailed ? 1 : 0, +c.now, since).first();
    if (!made) { const again = await same(); if (again) return { id: again }; throw new Refused('cannot', `The jobs you’ve suggested already are waiting for ${a.name}. They’ll have to answer those first.`); } changed(c); return { id };
  },
  async 'jobs.start'(c) {
    const db = c.env.DB, a = c.actor, now = +c.now, none = () => new Refused('cannot', `There’s no job called that for you to start. ${a.name} can see their jobs in InFlite, in Settings.`), mark = markOf(plainly(c.body.name, 200));
    const j = await db.prepare("SELECT * FROM jobs WHERE account = ?1 AND app = ?2 AND state = 'on' AND mark = ?3").bind(a.account, a.access, mark).first<JobRow>(); if (!j) throw none();
    // (one statement, so that two at one moment are one run. It's looked at again here, as it may have been stopped since)
    const made = await db.prepare(`INSERT INTO runs (id, job, account, app, app_name, started, waits) SELECT ?1, j.id, j.account, j.app, j.app_name, ?3, ?3 + ${LONGEST} FROM jobs j WHERE j.id = ?2 AND j.app = ?4 AND j.state = 'on' AND NOT EXISTS (SELECT 1 FROM runs r WHERE r.job = j.id AND r.app = j.app AND r.ended IS NULL AND r.started > ?3 - ${LONGEST}) RETURNING *`).bind(newId('run'), j.id, now, a.access).first<RunRow>();
    const run = made ?? await db.prepare(`SELECT * FROM runs WHERE job = ?1 AND app = ?2 AND ended IS NULL AND started > ?3 - ${LONGEST} ORDER BY started DESC LIMIT 1`).bind(j.id, a.access, now).first<RunRow>(); if (!run) throw none();
    if (made) { await db.prepare('UPDATE jobs SET missed = 0, miss = NULL WHERE id = ?1').bind(j.id).run(); changed(c); }
    const last = await db.prepare('SELECT * FROM runs WHERE job = ?1 AND app = ?2 AND started <= ?3 AND id <> ?4 ORDER BY started DESC, rowid DESC LIMIT 1').bind(j.id, a.access, run.started, run.id).first<RunRow>(), as: Ctx = { ...c, actor: { ...a, via: 'app', scopes: c.body.scopes } };
    const [what, kept] = await Promise.all([since(as, Math.max(last?.started ?? run.started - WEEK, now - KEPT)), last ? keptOf(db, last.id) : null]); return { run: run.id, name: j.name, say: j.say, since: what, kept };
  },
  async 'jobs.finish'(c) {
    const db = c.env.DB, a = c.actor, now = +c.now, r = await db.prepare('SELECT * FROM runs WHERE id = ?1 AND account = ?2 AND app = ?3').bind(c.body.run, a.account, a.access).first<RunRow>(); if (!r) throw new Refused('not_found', 'That isn’t a job you’re doing.');
    // (once only. After its two hours it's ended as it is, and the timer says so)
    const over = await db.prepare(`UPDATE runs SET ended = ?2, waits = ?2 + ${AFTER}, note = ?3 WHERE id = ?1 AND ended IS NULL AND started > ?2 - ${LONGEST} RETURNING *`).bind(r.id, now, plainly(c.body.note, JOB_NOTE) || null).first<RunRow>(); if (over) await tellOf(c, over, a.known);
    return { put: await db.prepare('SELECT coalesce(sum(json_array_length(steps)), 0) AS n FROM plans WHERE run = ?1 AND theirs IS NULL AND (next IS NULL OR EXISTS (SELECT 1 FROM plans n WHERE n.id = plans.next AND n.theirs = 1))').bind(r.id).first<number>('n') ?? 0 };
  },
  async 'jobs.now'(c) {
    const r = await c.env.DB.prepare(`SELECT ${inJob('?1', '?2', '?3')} AS waits, (SELECT id FROM runs WHERE app = ?1 AND account = ?2 AND waits > ?3 AND ended IS NULL ORDER BY started DESC LIMIT 1) AS run`).bind(c.body.access, c.actor.account, +c.now).first<{ waits: number; run: string | null }>(); return { waits: !!r!.waits, run: r!.run };
  },

  /* ---- when a connection ends, and the timer ---- */
  async 'jobs.stop'(c) {
    const { access } = c.body, r = await c.env.DB.prepare(`UPDATE jobs SET state = 'stopped', back = 0 WHERE account = ?1 AND (?2 IS NULL OR app = ?2) AND state = 'on' RETURNING id`).bind(c.actor.account, access ?? null).all();
    // (and one that was only offered to a connection isn't, once that's ended as well)
    await c.env.DB.prepare("UPDATE jobs SET back = 0 WHERE account = ?1 AND (?2 IS NULL OR app = ?2) AND back = 1").bind(c.actor.account, access ?? null).run(); if (r.results.length) changed(c); return { stopped: r.results.length };
  },
  async 'jobs.back'(c) {
    const b = c.body, n = (await c.env.DB.prepare("UPDATE jobs SET app = ?3, app_name = ?4, known = ?5, back = 1 WHERE account = ?1 AND client = ?2 AND state = 'stopped' AND back = 0 RETURNING id").bind(c.actor.account, b.client, b.access, plainly(b.name), b.known ? 1 : 0).all()).results.length;
    if (n) { changed(c); c.tell({ account: c.actor.account, title: `Let ${called(b.name, b.known)} carry on with ${count(n, 'job')}?`, body: `${n === 1 ? 'It’s' : 'They’re'} stopped until you say.`, url: '/settings/jobs', tag: 'jobs-back', kind: 'account' }); } return { jobs: n };
  },
  async 'jobs.due'(c) {
    const db = c.env.DB, now = +c.now;
    const { results: over } = await db.prepare(`UPDATE runs SET ended = started + ${LONGEST} WHERE id IN (SELECT id FROM runs WHERE ended IS NULL AND started <= ?1 ORDER BY started LIMIT ${LOT}) AND ended IS NULL RETURNING *, (SELECT known FROM jobs WHERE jobs.id = runs.job) AS known`).bind(now - LONGEST).all<RunRow & { known: number | null }>(); for (const r of over) await tellOf(c, r, r.known);
    // (each goes on to its next time by whichever timer gets there first, so nobody's told twice)
    const { results: due } = await db.prepare(`SELECT id, days, at, zone, next FROM jobs WHERE state = 'on' AND next <= ?1 ORDER BY next LIMIT ${LOT}`).bind(now).all<{ id: string; days: string; at: string; zone: string; next: number }>();
    if (due.length) {
      const ran = `EXISTS (SELECT 1 FROM runs r WHERE r.job = jobs.id AND r.started >= jobs.next - ${LATE + EARLY})`, { results } = await db.prepare(`UPDATE jobs SET missed = CASE WHEN ${ran} THEN 0 ELSE missed + 1 END, miss = CASE WHEN ${ran} THEN NULL ELSE jobs.next - ${LATE} END, next = json_extract(w.value, '$.next') FROM json_each(?1) w
        WHERE jobs.id = json_extract(w.value, '$.id') AND jobs.next = json_extract(w.value, '$.was') AND jobs.state = 'on' RETURNING *`).bind(JSON.stringify(due.map((r) => ({ id: r.id, was: r.next, next: look(r, now) })))).all<JobRow>();
      for (const r of results) { if (r.miss !== null) c.touch(r.account, 'account'); if (r.missed === 2 && r.miss !== null) c.tell({ account: r.account, title: `“${r.name}” hasn’t run`, body: `Nor the time before. It should have run on ${DAYS[weekday(dayAt(r.zone, r.miss)) - 1]!} at ${r.at}. ${called(r.app_name, r.known)} starts it, so InFlite can’t.`, url: `/settings/jobs/${r.id}`, tag: `job-${r.id}`, kind: 'account' }); }
    }
    const [, , looked] = await together(db, [db.prepare(`DELETE FROM runs WHERE started < ?1`).bind(now - KEPT), db.prepare("DELETE FROM jobs WHERE state = 'waiting' AND made <= ?1").bind(now - WAITS),
      db.prepare(`UPDATE jobs SET looked = ?1 WHERE state = 'on' AND looked <= ?2 AND app IN (SELECT app FROM jobs WHERE state = 'on' AND looked <= ?2 GROUP BY app ORDER BY min(looked) LIMIT ${LOT}) RETURNING account, app`).bind(now, now - HOUR)]);
    return { jobs: [...new Map((looked!.results as { account: string; app: string }[]).map((r) => [r.app, { account: r.account, access: r.app }])).values()] };
  },
};

/** All of someone's, for their copy of what's theirs. */
export async function jobsOut(all: <T>(sql: string) => Promise<T[]>) {
  const [rows, runs] = await Promise.all([all<{ id: string; days: string }>('SELECT id, name, say, days, at, zone, state, app_name AS app, wrote, made FROM jobs WHERE account = ?1 ORDER BY made'), all<{ job: string }>('SELECT job, app_name AS app, started, ended, note FROM runs WHERE account = ?1 ORDER BY started')]);
  return rows.map((r) => ({ ...r, days: JSON.parse(r.days) as number[], runs: runs.filter((x) => x.job === r.id).map(({ job: _, ...x }) => x) }));
}
