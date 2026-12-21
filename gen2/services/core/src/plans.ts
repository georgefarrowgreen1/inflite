// A plan is steps that wait for a yes. Each is then done the way the person would have done it, so it's checked, told and
// undone the same way; what can't be done says why, and the rest still is.
import { Refused, type Actor, type Item } from '@inflite/contract';
import { iso, newId, spaceOf, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import { undo } from './journal.ts';
import { vote } from './items.ts';
import { canEdit, change, dataOf, find, make, remove, type Why } from './store.ts';
type Core = Handlers<'core', Env>;
type Plan = Awaited<ReturnType<Core['plans.make']>>['plan'];
type Step = Plan['steps'][number]; type Result = NonNullable<Plan['results']>[number];
interface PlanRow { id: string; account: string; title: string; asked: string | null; steps: string; state: Plan['state']; results: string; by: Plan['by']; mark: string | null; created: number; updated: number }
/** How long a plan waits, and how many may. */
const WAITS = 7 * 864e5, MOST = 50;

const TARGETED = new Set(['change', 'remove', 'move-session', 'rsvp']);
async function described(db: D1Database, rows: PlanRow[], now: number): Promise<Plan[]> {
  const { results } = rows.length ? await db.prepare('SELECT id, plan FROM journal WHERE plan IN (SELECT value FROM json_each(?1)) AND undoes IS NULL ORDER BY at, rowid').bind(JSON.stringify(rows.map((r) => r.id))).all<{ id: string; plan: string }>() : { results: [] };
  return rows.map((r) => ({ id: r.id, title: r.title, ...(r.asked ? { asked: r.asked } : {}), steps: JSON.parse(r.steps) as Step[], state: r.state === 'proposed' && r.created < now - WAITS ? 'expired' : r.state, journal: results.flatMap((j) => j.plan === r.id ? [j.id] : []), results: JSON.parse(r.results) as Result[], created: iso(r.created), by: r.by }));
}
const one = async (c: Ctx, id: string) => { const r = await c.env.DB.prepare('SELECT * FROM plans WHERE id = ?1 AND account = ?2').bind(id, c.actor.account).first<PlanRow>(); if (!r) throw new Refused('not_found', 'That plan isn’t here any more.'); return r; };
/** Checks a plan makes sense before anyone is asked to approve it, and notes which version of a thing it's about to remove. */
async function checked(c: Ctx, steps: Step[]): Promise<Step[]> {
  if (new Set(steps.map((s) => s.id)).size !== steps.length) throw new Refused('bad_request', 'Two steps have the same id.', { field: 'steps' });
  const out: Step[] = [];
  for (const [i, s] of steps.entries()) {
    const wrong = (m: string, field: string): never => { throw new Refused('bad_request', m, { field: `steps.${i}.${field}` }); };
    if (s.do === 'create') { if (!s.item) wrong('A step that adds something needs the item.', 'item'); if (!await canEdit(c.env.DB, c.actor, spaceOf(c.actor, s.item!.space ?? 'me'))) wrong('That step adds to a space you can’t change.', 'item.space'); }
    if (s.do === 'draft' && !s.draft) wrong('A step that writes a message needs the draft.', 'draft');
    if (s.do === 'change' && !s.patch) wrong('A step that changes something needs the change.', 'patch');
    if (!TARGETED.has(s.do)) { out.push(s); continue; }
    if (!s.target) wrong('That step needs something to act on.', 'target');
    // (a step may act on something an earlier step makes, which isn't here yet)
    if (steps.slice(0, i).some((b) => b.do === 'create' && b.item?.id === s.target)) { out.push(s); continue; }
    const row = await find(c.env.DB, c.actor, s.target!);
    if (s.do === 'move-session' && (row.type !== 'activity' || typeof s.args?.starts !== 'string' || Number.isNaN(Date.parse(s.args.starts)))) wrong('That step needs a session and a time.', 'args.starts');
    if (s.do === 'rsvp' && typeof s.args?.option !== 'string') wrong('That step needs one of the times.', 'args.option');
    out.push(s.do === 'remove' || s.do === 'move-session' ? { ...s, args: { version: row.version, ...s.args } } : s);
  }
  return out;
}
async function add(c: Ctx, p: { title: string; asked?: string; steps: Step[]; by: Plan['by']; mark?: string }): Promise<Plan | null> {
  const db = c.env.DB, now = +c.now, id = newId('pln');
  const row = await db.prepare('INSERT INTO plans (id, account, title, asked, steps, state, by, mark, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, \'proposed\', ?6, ?7, ?8, ?8) ON CONFLICT DO NOTHING RETURNING *').bind(id, c.actor.account, p.title.slice(0, 200), p.asked ?? null, JSON.stringify(p.steps), p.by, p.mark ?? null, now).first<PlanRow>();
  if (!row) return null; c.touch(c.actor.account); return (await described(db, [row], now))[0]!;
}
/** A rule's idea, offered once: with the same mark again, answered or not, nothing happens. */
export const suggest = (c: Ctx, mark: string, title: string, steps: Step[], by: Plan['by'] = 'rule') => add(c, { title, steps, by, mark: mark.slice(0, 500) });

async function take(c: Ctx, s: Step, plan: PlanRow): Promise<Result> {
  const why: Why = { by: plan.by === 'rule' ? 'rule' : plan.by === 'ask' ? 'ask' : 'token', plan: plan.id, title: plan.title, text: s.say.slice(0, 500) }, done = (item?: Item, message?: string): Result => ({ step: s.id, ok: true, ...(item ? { item: item.id } : {}), ...(message ? { message } : {}) });
  const version = typeof s.args?.version === 'number' ? s.args.version : null;
  switch (s.do) {
    // (what mail found keeps its tie to the message, so that what mail learns next still reaches it)
    case 'create': return done((await make(c, s.item!, plan.by === 'rule' && typeof s.args?.ref === 'string' ? { ...why, source: 'mail', ref: s.args.ref } : why)).item);
    case 'change': return done((await change(c, s.target!, s.patch!, why)).item);
    case 'remove': { const r = await find(c.env.DB, c.actor, s.target!); return done((await remove(c, r.id, version ?? r.version, why)).item); }
    case 'move-session': { const r = await find(c.env.DB, c.actor, s.target!); if (dataOf<'activity'>(r).done) throw new Refused('cannot', 'That session has been done.'); return done((await change(c, r.id, { version: version ?? r.version, starts: String(s.args!.starts) }, why)).item); }
    case 'rsvp': return done((await vote(c, s.target!, String(s.args!.option), s.args?.yes !== false, plan.id)).item);
    // (nothing is ever sent from here: it opens as a draft, and the person sends it)
    case 'draft': return done(undefined, 'Ready for you to read and send.');
  }
}
const own = (a: Actor) => { if (a.via !== 'session') throw new Refused('not_allowed', 'Only you can approve a plan, in InFlite.'); };
const say = (e: unknown) => { if (!(e instanceof Refused) || e.code === 'broken') throw e; return e.code === 'changed_elsewhere' ? 'It’s been changed since this was suggested.' : e.message; };

export const plans: Pick<Core, 'plans.make' | 'plans.list' | 'plans.approve' | 'plans.undo' | 'plans.dismiss'> = {
  async 'plans.make'(c) {
    const db = c.env.DB, waiting = await db.prepare("SELECT count(*) AS n FROM plans WHERE account = ?1 AND state = 'proposed' AND created > ?2").bind(c.mine, +c.now - WAITS).first<number>('n') ?? 0;
    if (waiting >= MOST) throw new Refused('cannot', 'Too many plans are waiting already. Approve or dismiss some first.');
    const plan = await add(c, { title: c.body.title, asked: c.body.asked, steps: await checked(c, c.body.steps), by: c.actor.via === 'token' || c.actor.via === 'app' ? 'app' : 'ask' }); c.status(201); return { plan: plan! };
  },
  async 'plans.list'(c) {
    const { results } = await c.env.DB.prepare("SELECT * FROM (SELECT * FROM plans WHERE account = ?1 AND state = 'proposed' AND created > ?2 ORDER BY created DESC LIMIT 50) UNION ALL SELECT * FROM (SELECT * FROM plans WHERE account = ?1 AND state IN ('done', 'part-done', 'undone') ORDER BY updated DESC LIMIT 10)").bind(c.mine, +c.now - WAITS).all<PlanRow>();
    return { plans: await described(c.env.DB, results, +c.now) };
  },
  async 'plans.approve'(c) {
    own(c.actor); const db = c.env.DB, row = await one(c, c.params.id), steps = JSON.parse(row.steps) as Step[], only = c.body?.steps, chosen = only ? steps.filter((s) => only.includes(s.id)) : steps;
    if (row.state === 'proposed' && row.created < +c.now - WAITS) throw new Refused('cannot', 'That plan is over a week old. Ask again.');
    if (!chosen.length || (only && chosen.length !== new Set(only).size)) throw new Refused('bad_request', 'Choose steps from this plan.', { field: 'steps' });
    // (taken by one approval only, so that two taps or two devices do it once)
    if (!await db.prepare("UPDATE plans SET state = 'part-done', updated = ?2 WHERE id = ?1 AND state = 'proposed' RETURNING id").bind(row.id, +c.now).first()) throw new Refused('already_done', row.state === 'dismissed' ? 'That plan was dismissed.' : 'That plan has been done already.');
    const results: Result[] = [];
    try { for (const s of chosen) { try { results.push(await take(c, s, row)); } catch (e) { results.push({ step: s.id, ok: false, message: say(e) }); } } }
    finally {
      // (if none of it could be done, it's still there to try again)
      const state = results.length && results.every((r) => r.ok) && chosen.length === steps.length ? 'done' : results.some((r) => r.ok) ? 'part-done' : 'proposed';
      await db.prepare('UPDATE plans SET state = ?2, results = ?3, updated = ?4 WHERE id = ?1').bind(row.id, state, JSON.stringify(results), +c.now).run();
    }
    c.touch(c.mine); return { plan: (await described(db, [await one(c, row.id)], +c.now))[0]! };
  },
  async 'plans.undo'(c) {
    own(c.actor); const db = c.env.DB, row = await one(c, c.params.id); if (row.state !== 'done' && row.state !== 'part-done') throw new Refused('cannot', row.state === 'undone' ? 'That’s been undone already.' : 'That plan hasn’t been done.');
    // the last thing done is the first put back
    const { results: entries } = await db.prepare('SELECT id, item FROM journal WHERE plan = ?1 AND account = ?2 AND undone IS NULL AND undoes IS NULL ORDER BY at DESC, rowid DESC').bind(row.id, c.actor.account).all<{ id: string; item: string | null }>();
    const results = JSON.parse(row.results) as Result[]; let left = 0;
    for (const e of entries) { try { await undo(c, e.id); } catch (x) { left++; const message = say(x), r = results.find((k) => k.item === e.item && k.ok); if (r) r.message = `Not put back. ${message}`; } }
    if (entries.length && left === entries.length) throw new Refused('cannot', 'None of it can be put back: it’s all been changed since.');
    await db.prepare('UPDATE plans SET state = ?2, results = ?3, updated = ?4 WHERE id = ?1').bind(row.id, left ? 'part-done' : 'undone', JSON.stringify(results), +c.now).run();
    c.touch(c.mine); return { plan: (await described(db, [await one(c, row.id)], +c.now))[0]! };
  },
  async 'plans.dismiss'(c) { const row = await one(c, c.params.id); await c.env.DB.prepare("UPDATE plans SET state = 'dismissed', updated = ?2 WHERE id = ?1 AND state = 'proposed'").bind(row.id, +c.now).run(); c.touch(c.mine); return { ok: true }; },
};
