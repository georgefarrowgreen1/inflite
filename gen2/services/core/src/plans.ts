// A plan is steps that wait for a yes. Each is then done the way the person would have done it, so it's checked, told and
// undone the same way; what can't be done says why, and the rest still is.
import { Refused, type Actor, type Item } from '@inflite/contract';
import { iso, newId, spaceOf, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import { gone, type Step } from './gone.ts';
import { undo } from './journal.ts';
import { vote } from './items.ts';
import { reaches, within } from './spaces.ts';
import { canEdit, change, dataOf, find, findAll, laid, make, patched, remove, sensible, settled, toItem, type Row, type Why } from './store.ts';
import { changedSaid, draftSaid, madeSaid, plainly, removedSaid, shortSaid, voteSaid, type Place } from './told.ts';
import { count } from './views/say.ts';
type Core = Handlers<'core', Env>;
type Plan = Awaited<ReturnType<Core['plans.make']>>['plan'];
type Result = NonNullable<Plan['results']>[number];
interface PlanRow { id: string; account: string; title: string; asked: string | null; said: string | null; steps: string; state: Plan['state']; results: string; by: Plan['by']; mark: string | null; created: number; updated: number }
/** How long a plan waits, and how many may. */
const WAITS = 7 * 864e5, MOST = 50;

const GONE = 'The time for this has gone since it was suggested. Ask for it again.';
const TARGETED = new Set(['change', 'remove', 'move-session', 'rsvp']);
async function described({ env: { DB: db }, actor: { zone }, now: at }: Ctx, rows: PlanRow[]): Promise<Plan[]> {
  const now = +at;
  const { results } = rows.length ? await db.prepare('SELECT id, plan FROM journal WHERE plan IN (SELECT value FROM json_each(?1)) AND undoes IS NULL ORDER BY at, rowid').bind(JSON.stringify(rows.map((r) => r.id))).all<{ id: string; plan: string }>() : { results: [] };
  // (nobody asked for a rule's idea, so it goes with its day. What someone asked for stays, for them to put right)
  const over = (r: PlanRow) => r.created < now - WAITS || (r.by === 'rule' && (JSON.parse(r.steps) as Step[]).every((s) => gone(s, r.created, now, zone)));
  return rows.map((r) => ({ id: r.id, title: r.title, ...(r.asked ? { asked: r.asked } : {}), ...(r.said ? { said: r.said } : {}), steps: JSON.parse(r.steps) as Step[], state: r.state === 'proposed' && over(r) ? 'expired' : r.state, journal: results.flatMap((j) => j.plan === r.id ? [j.id] : []), results: JSON.parse(r.results) as Result[], created: iso(r.created), by: r.by }));
}
/** The same words in the answer that's kept for a day, in case it was asked for twice. */
const forgotten = (db: D1Database, id: string) => db.prepare("UPDATE once SET reply = json_remove(reply, '$.body.plan.asked') WHERE account = (SELECT account FROM plans WHERE id = ?1) AND json_extract(reply, '$.body.plan.id') = ?1").bind(id);
const one = async (c: Ctx, id: string) => { const r = await c.env.DB.prepare('SELECT * FROM plans WHERE id = ?1 AND account = ?2').bind(id, c.actor.account).first<PlanRow>(); if (!r) throw new Refused('not_found', 'That plan isn’t here any more.'); return r; };
/** Checks a plan makes sense before anyone is asked to approve it, and notes which version of a thing it's about to remove. */
async function checked(c: Ctx, steps: Step[]): Promise<Step[]> {
  if (new Set(steps.map((s) => s.id)).size !== steps.length) throw new Refused('bad_request', 'Two steps have the same id.', { field: 'steps' });
  const out: Step[] = [], ids = steps.flatMap((s) => s.do === 'create' && s.item?.id ? [s.item.id] : []), had = await findAll(c.env.DB, ids), taken = (id: string) => { const r = had.get(id); return !!r && reaches(c.actor, r.space); };
  // (whether there's something with that id in a space an app wasn't given isn't for it to hear: it's as if there were nothing, and the step can't be done when the time comes)
  for (const [i, s] of steps.entries()) {
    const wrong = (m: string, field: string): never => { throw new Refused('bad_request', m, { field: `steps.${i}.${field}` }); };
    if (s.do === 'create') { if (!s.item) wrong('A step that adds something needs the item.', 'item'); if (s.item!.id && (taken(s.item!.id) || ids.filter((x) => x === s.item!.id).length > 1)) wrong('That id is taken.', 'item.id'); if (!await canEdit(c.env.DB, c.actor, spaceOf(c.actor, s.item!.space ?? 'me'))) wrong('That step adds to a space you can’t change.', 'item.space'); }
    if (s.do === 'draft' && !s.draft) wrong('A step that writes a message needs the draft.', 'draft');
    if (s.do === 'change' && !s.patch) wrong('A step that changes something needs the change.', 'patch');
    // (only a person's own device can seal something, and sealing takes away every plan that says what it was)
    if ((s.do === 'create' && (s.item!.sealed || 'sealed' in s.item!.data)) || (s.do === 'change' && s.patch!.data && 'sealed' in s.patch!.data)) throw new Refused('cannot', 'A plan can’t seal anything. Do that yourself, in InFlite.', { field: `steps.${i}` });
    if (!TARGETED.has(s.do)) { out.push(s); continue; }
    if (!s.target) wrong('That step needs something to act on.', 'target');
    // (a step may act on something an earlier step makes, which isn't here yet)
    if (steps.slice(0, i).some((b) => b.do === 'create' && b.item?.id === s.target)) { out.push(s); continue; }
    const row = await find(c.env.DB, c.actor, s.target!);
    if (s.do === 'move-session' && (row.type !== 'activity' || typeof s.args?.starts !== 'string' || Number.isNaN(Date.parse(s.args.starts)))) wrong('That step needs a session and a time.', 'args.starts');
    if (s.do === 'rsvp' && typeof s.args?.option !== 'string') wrong('That step needs one of the times.', 'args.option');
    // (the time they're saying yes to is the one they've been shown)
    const shown = s.do === 'rsvp' && row.type === 'event' ? dataOf<'event'>(row).poll?.options.find((o) => o.id === s.args!.option) : undefined; if (s.do === 'rsvp') { out.push({ ...s, args: { ...s.args, starts: shown?.starts } }); continue; }
    out.push(s.do === 'remove' || s.do === 'move-session' ? { ...s, args: { version: row.version + steps.slice(0, i).filter((b) => b.target === s.target).length, ...s.args } } : s);
  }
  return out;
}
/** A plan from an app or a key, said by InFlite: each step's line and the plan's name are written from what the steps would do, as
 *  each leaves things for the next, and hold nothing they won't do. What the app called them is kept as its own words. */
async function told(c: Ctx, p: { title: string; said?: string; steps: Step[] }): Promise<{ title: string; said: string; steps: Step[] }> {
  const db = c.env.DB, { results: known } = await db.prepare(`SELECT DISTINCT account, name FROM members WHERE space IN (SELECT space FROM members WHERE account = ?1${within(c.actor, 'space')})`).bind(c.actor.account).all<{ account: string; name: string }>(), people = new Map(known.map((m) => [m.account, m.name] as const)).set(c.actor.account, 'you'), clock = { zone: c.actor.zone, year: String(c.now.getUTCFullYear()), who: (a: string) => people.get(a) }, rows = new Map<string, Row | null>(), names = new Map<string, Place>(), short: string[] = [], steps: Step[] = [], item = (r: Row) => toItem(r, c.actor);
  const place = async (space: string): Promise<Place> => { let n = names.get(space); if (!n) names.set(space, n = space === c.actor.account ? { name: '', shared: false } : { name: await db.prepare('SELECT name FROM spaces WHERE id = ?1').bind(space).first<string>('name') ?? 'a shared space', shared: true }); return n; };
  for (const [i, s] of p.steps.entries()) {
    const wrong = (m: string, field: string): never => { throw new Refused('bad_request', m, { field: `steps.${i}.${field}` }); }, base = { id: s.id, do: s.do, said: plainly(s.said ?? s.say, 300) || undefined };
    const put = (say: string, name: string, more: Partial<Step>) => { steps.push({ ...base, say, ...more }); short.push(name); };
    if (s.do === 'draft') { put(draftSaid(s.draft!), shortSaid.draft(s.draft!.to), { when: 'Draft', draft: s.draft }); continue; }
    const whose = (type: string, data?: object) => { if (type === 'person' && data && ('account' in data || 'same' in data)) wrong('Only you can say who someone is here.', s.do === 'create' ? 'item.data' : 'patch.data'); };
    if (s.do === 'create') { whose(s.item!.type, s.item!.data); const r = laid(c, s.item!, s.item!.id ?? 'itm_new', spaceOf(c.actor, s.item!.space ?? 'me')), to = await place(r.space); if (s.item!.id) rows.set(s.item!.id, r); put(madeSaid(item(r), to, clock), shortSaid.made(item(r), to), { item: s.item }); continue; }
    const id = s.target!, was = rows.has(id) ? rows.get(id)! : await find(db, c.actor, id); if (!was) return wrong('An earlier step removes that.', 'target');
    whose(was.type, s.patch?.data); const from = await place(was.space), version = s.do === 'change' ? s.patch!.version : was.version; if (version !== was.version) throw new Refused('changed_elsewhere', undefined, { current: was.version });
    if (s.do === 'remove') { rows.set(id, null); put(removedSaid(item(was), from), shortSaid.removed(item(was)), { target: id, args: { version } }); continue; }
    if (s.do === 'rsvp') { const o = was.type === 'event' ? dataOf<'event'>(was).poll?.options.find((x) => x.id === s.args!.option) : undefined, yes = s.args!.yes !== false; if (!o) return wrong('That time isn’t one of the choices.', 'args.option'); rows.set(id, { ...was, version: was.version + 1 }); put(voteSaid(item(was), o.starts, yes, clock), shortSaid.vote(item(was)), { target: id, args: { option: o.id, yes, starts: o.starts } }); continue; }
    const starts = s.args?.starts as string, now: Row = { ...sensible(c, was, settled(patched(was, s.do === 'change' ? s.patch! : { starts }, c))), version: was.version + 1 }; if (now.space !== was.space && !await canEdit(db, c.actor, now.space)) return wrong('That step moves something to a space you can’t change.', 'patch.space'); const to = await place(now.space); rows.set(id, now);
    put(changedSaid(item(was), item(now), from, to, clock), shortSaid.changed(item(was), item(now), to), { target: id, ...(s.do === 'change' ? { patch: s.patch } : { args: { starts, version } }) });
  }
  return { title: `${short[0]}${short.length > 1 ? ` and ${count(short.length - 1, 'other thing')}` : ''}`, said: plainly(p.said ?? p.title, 200), steps };
}
async function add(c: Ctx, p: { title: string; said?: string; asked?: string; steps: Step[]; by: Plan['by']; mark?: string }): Promise<Plan | null> {
  const db = c.env.DB, now = +c.now, id = newId('pln');
  const row = await db.prepare('INSERT INTO plans (id, account, title, asked, steps, state, by, mark, created, updated, said) VALUES (?1, ?2, ?3, ?4, ?5, \'proposed\', ?6, ?7, ?8, ?8, ?9) ON CONFLICT DO NOTHING RETURNING *').bind(id, c.actor.account, p.title.slice(0, 200), p.asked ?? null, JSON.stringify(p.steps), p.by, p.mark ?? null, now, p.said ?? null).first<PlanRow>();
  if (!row) return null; c.touch(c.actor.account); return (await described(c, [row]))[0]!;
}
/** A rule's idea, offered once: with the same mark again, answered or not, nothing happens. */
export const suggest = (c: Ctx, mark: string, title: string, steps: Step[], by: Plan['by'] = 'rule') => add(c, { title, steps, by, mark: mark.slice(0, 500) });

/** What the steps so far have left something at: `now`, the version it has, and `next`, the one the plan has it at by then, which is
 *  what the step after has to have been written for. One written for what was there before them would put back what they changed. */
interface Left { now: number; next?: number }
async function take(c: Ctx, s: Step, plan: PlanRow, left: Map<string, Left>): Promise<Result> {
  if (gone(s, plan.created, +c.now, c.actor.zone)) throw new Refused('cannot', GONE);
  const on = s.target ? left.get(s.target) : undefined, args = typeof s.args?.version === 'number' ? s.args.version : undefined, written = s.do === 'change' ? s.patch!.version : args, version = on?.now ?? args;
  if (on?.next !== undefined && written !== undefined && written !== on.next) throw new Refused('cannot', 'An earlier step changed it too. Ask for this one again.');
  const why: Why = { by: plan.by === 'rule' ? 'rule' : plan.by === 'ask' ? 'ask' : 'token', plan: plan.id, title: plan.title, text: s.say.slice(0, 500), ...((JSON.parse(plan.steps) as Step[]).length > 1 && { among: true as const }) }, done = (item?: Item, message?: string): Result => { if (item) left.set(item.id, { now: item.version, ...(s.do === 'create' ? {} : { next: (on?.next ?? written ?? item.version - 1) + 1 }) }); return { step: s.id, ok: true, ...(item ? { item: item.id } : {}), ...(message ? { message } : {}) }; };
  switch (s.do) {
    // (what mail found keeps its tie to the message, so that what mail learns next still reaches it)
    case 'create': { const { item } = await make(c, s.item!, { ...why, fresh: true, ...(plan.by === 'rule' && typeof s.args?.ref === 'string' ? { source: 'mail', ref: s.args.ref } : {}) }); return done(item); }
    case 'change': return done((await change(c, s.target!, { ...s.patch!, version: on?.now ?? s.patch!.version }, why)).item);
    case 'remove': { const r = await find(c.env.DB, c.actor, s.target!); return done((await remove(c, r.id, version ?? r.version, why)).item); }
    case 'move-session': { const r = await find(c.env.DB, c.actor, s.target!); if (dataOf<'activity'>(r).done) throw new Refused('cannot', 'That session has been done.'); return done((await change(c, r.id, { version: version ?? r.version, starts: String(s.args!.starts) }, why)).item); }
    case 'rsvp': return done((await vote(c, s.target!, String(s.args!.option), s.args?.yes !== false, plan.id, typeof s.args?.starts === 'string' ? s.args.starts : undefined)).item);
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
    // (one an app put forward is still the app's after someone's changed a part of it, and is said again from what it does now)
    const p = c.body, steps = await checked(c, p.steps), app = c.actor.via === 'token' || c.actor.via === 'app', theirs = app || !!p.said || steps.some((s) => s.said);
    const said = theirs ? await told(c, app ? { title: p.title, steps: steps.map(({ said: _, ...s }) => s) } : { title: p.title, said: p.said, steps }) : { title: p.title, steps };
    const plan = await add(c, { ...said, asked: app && p.asked ? plainly(p.asked, 500) : p.asked, by: theirs ? 'app' : 'ask' }); c.status(201); return { plan: plan! };
  },
  async 'plans.list'(c) {
    const { results } = await c.env.DB.prepare("SELECT * FROM (SELECT * FROM plans WHERE account = ?1 AND state = 'proposed' AND created > ?2 ORDER BY created DESC LIMIT 50) UNION ALL SELECT * FROM (SELECT * FROM plans WHERE account = ?1 AND state IN ('done', 'part-done', 'undone') ORDER BY updated DESC LIMIT 10)").bind(c.mine, +c.now - WAITS).all<PlanRow>();
    return { plans: (await described(c, results)).filter((p) => p.state !== 'expired') };
  },
  async 'plans.approve'(c) {
    own(c.actor); const db = c.env.DB, row = await one(c, c.params.id), steps = JSON.parse(row.steps) as Step[], only = c.body?.steps, chosen = only ? steps.filter((s) => only.includes(s.id)) : steps;
    if (row.state === 'proposed' && row.created < +c.now - WAITS) throw new Refused('cannot', 'That plan is over a week old. Ask again.');
    if (!chosen.length || (only && chosen.length !== new Set(only).size)) throw new Refused('bad_request', 'Choose steps from this plan.', { field: 'steps' });
    // (taken by one approval only, so that two taps or two devices do it once)
    if (!await db.prepare("UPDATE plans SET state = 'part-done', updated = ?2 WHERE id = ?1 AND state = 'proposed' RETURNING id").bind(row.id, +c.now).first()) throw new Refused('already_done', row.state === 'dismissed' ? 'That plan was dismissed.' : 'That plan has been done already.');
    const results: Result[] = [], left = new Map<string, Left>(), off = new Map<string, string>();
    // (a step on something an earlier one didn't add or change, or that was left out, was put forward for what isn't there)
    // (one day of a repeat is moved by adding it where it goes and taking it off where it was. It's taken off first, so that it's never there twice)
    const from = (s: Step) => s.do === 'create' ? chosen.find((x) => x.do === 'change' && x.target === (s.item!.data as { series?: string }).series && x.patch?.data && 'except' in x.patch.data && steps.indexOf(x) > steps.indexOf(s)) : undefined, moved = new Map(chosen.flatMap((s) => { const x = from(s); return x ? [[s, x] as const] : []; }));
    const inOrder = steps.filter((s) => !moved.has(s)).flatMap((s) => [s, ...[...moved].flatMap(([to, x]) => x === s ? [to] : [])]);
    try { for (const s of inOrder) {
      const on = s.do === 'create' ? s.item?.id : s.target, skip = (why = 'An earlier step on it wasn’t done.') => { if (on && !off.has(on)) off.set(on, s.do === 'create' ? 'What it’s for wasn’t added.' : why); }; if (!chosen.includes(s)) { skip('It follows on from a step that was left out. Make the plan again without that one.'); continue; }
      try {
        const pair = moved.get(s), not = pair && results.find((r) => r.step === pair.id && !r.ok), to = [...moved].find(([, x]) => x === s)?.[0]; if (not) throw new Refused('cannot', not.message);
        // (nor is it taken off for a day that's gone)
        if (to && gone(to, row.created, +c.now, c.actor.zone)) throw new Refused('cannot', GONE);
        if (on && off.has(on)) throw new Refused('cannot', off.get(on)); results.push(await take(c, s, row, left)); } catch (e) { skip(); results.push({ step: s.id, ok: false, message: say(e) }); }
    } }
    finally {
      results.sort((a, b) => steps.findIndex((s) => s.id === a.step) - steps.findIndex((s) => s.id === b.step));
      // (if none of it could be done, it's still there to try again)
      const state = results.length && results.every((r) => r.ok) && chosen.length === steps.length ? 'done' : results.some((r) => r.ok) ? 'part-done' : 'proposed';
      // (what they typed was for the plan to be read against. Once it's done, or turned down, it's done with)
      await db.prepare("UPDATE plans SET state = ?2, results = ?3, updated = ?4, asked = CASE ?2 WHEN 'proposed' THEN asked END WHERE id = ?1").bind(row.id, state, JSON.stringify(results), +c.now).run();
      if (state !== 'proposed') await forgotten(db, row.id).run();
    }
    c.touch(c.mine); return { plan: (await described(c, [await one(c, row.id)]))[0]! };
  },
  async 'plans.undo'(c) {
    own(c.actor); const db = c.env.DB, row = await one(c, c.params.id); if (row.state !== 'done' && row.state !== 'part-done') throw new Refused('cannot', row.state === 'undone' ? 'That’s been undone already.' : 'That plan hasn’t been done.');
    // the last thing done is the first put back
    const { results: entries } = await db.prepare('SELECT id, item FROM journal WHERE plan = ?1 AND account = ?2 AND undone IS NULL AND undoes IS NULL ORDER BY at DESC, rowid DESC').bind(row.id, c.actor.account).all<{ id: string; item: string | null }>();
    const results = JSON.parse(row.results) as Result[]; let left = 0;
    for (const e of entries) { try { await undo(c, e.id); } catch (x) { left++; const message = say(x), r = results.find((k) => k.item === e.item && k.ok); if (r) r.message = `Not put back. ${message}`; } }
    if (entries.length && left === entries.length) throw new Refused('cannot', 'None of it can be put back: it’s all been changed since.');
    await db.prepare('UPDATE plans SET state = ?2, results = ?3, updated = ?4 WHERE id = ?1').bind(row.id, left ? 'part-done' : 'undone', JSON.stringify(results), +c.now).run();
    c.touch(c.mine); return { plan: (await described(c, [await one(c, row.id)]))[0]! };
  },
  async 'plans.dismiss'(c) { const row = await one(c, c.params.id); await c.env.DB.prepare("UPDATE plans SET state = 'dismissed', asked = NULL, updated = ?2 WHERE id = ?1 AND state = 'proposed'").bind(row.id, +c.now).run(); await forgotten(c.env.DB, row.id).run(); c.touch(c.mine); return { ok: true }; },
};
