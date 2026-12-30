// A plan is steps that wait for a yes. Each is then done the way the person would have done it, so it's checked, told and
// undone the same way; what can't be done says why, and the rest still is.
import { Refused, cardMay, mine, parted, prefixOf, unmade, yours, type Actor, type Item } from '@inflite/contract';
import { hashText, iso, newId, spaceOf, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import { ASKS, asking, isVote, namesOf, past, toSettle, voteOf } from './asks.ts';
import { fitnessHome } from './fitness/home.ts';
import { routeCalled } from './fitness/routes.ts'; import { settingsOf } from './fitness/settings.ts';
import { gone, type Step } from './gone.ts';
import { standing, undo } from './journal.ts';
import { settle, vote } from './items.ts';
import { KEEP_CLEAR, inKeptClear, likesOf } from './likes.ts';
import { mayHave, reaches, within, visible } from './spaces.ts';
import { canEdit, change, dataOf, find, findAll, laid, make, patched, remove, sensible, settled, toItem, type Row, type Why } from './store.ts';
import { askSaid, changedSaid, clearly, draftSaid, madeSaid, onlyVotes, plainly, removedSaid, settleSaid, shortSaid, voteSaid, wholly, type Place } from './told.ts';
import { roundThem, saidOf, stale, train, trains } from './training.ts';
import { count } from './views/say.ts';
import { dayAt, zoneOr } from './views/when.ts';
type Core = Handlers<'core', Env>;
type Plan = Awaited<ReturnType<Core['plans.make']>>['plan'];
type Seen = Awaited<ReturnType<Core['plans.one']>>;
type Result = NonNullable<Plan['results']>[number];
interface PlanRow { id: string; account: string; title: string; asked: string | null; said: string | null; steps: string; state: Plan['state']; results: string; by: Plan['by']; mark: string | null; created: number; updated: number;
  /** the app or key that put it forward, by its access, and the app's name */ app: string | null; app_name: string | null; same: string | null; once: 1 | 2 | null; own: number | null; shown: 'form' | 'link' | 'card' | null; done: number | null; /** the one made in its place */ next: string | null; /** a person has changed it */ theirs: number | null; /** they could have been asked in the app itself */ chat: number | null; /** every step was said whole */ whole: number | null; /** the run of a job it was left by */ run: string | null;
  /** what was asked for and the times found, when InFlite chose them: see ./wishes.ts */ wishes: string | null; /** the app took it back itself, before it was answered */ withdrawn: number | null }
/** How long a plan waits, and how many may: for each app, and for them. */
const WAITS = 7 * 864e5, MOST = 50;
/** The same asked for within this long is the same change. And how many steps an app may do in an hour without their yes in InFlite. */
const AGAIN = 10 * 60e3, HOUR = 36e5, FORTY = 40;

const VOTES = 'A vote has a title and its times, and nothing else. It’s put to people by itself, and not by changing something.';
const GONE_PLAN = 'That plan isn’t here any more.', GONE = 'The time for this has gone since it was suggested. Ask for it again.';
const TARGETED = new Set(['change', 'remove', 'move-session', 'rsvp', 'settle']);
/** A step may settle a vote by the change that made it, as an app isn't told where that is. */
const isPlan = (id?: string) => !!id?.startsWith('pln_');
/** What settling one goes by, besides its time: what it's called, who's in it and when it would end. All of it has to be the same at their yes. */
const asIs = (c: Ctx, r: Row, option: unknown) => { const ends = r.type === 'event' ? dataOf<'event'>(r).poll?.options.find((o) => o.id === option)?.ends : undefined; return { title: r.title, space: r.space === c.actor.account ? 'me' : r.space, ...(ends ? { ends } : {}) }; };
/** What people are asked by a vote: its times, and whether it's settled. Null when there's none. */
const askedOf = (r: Row) => { const v = r.type === 'event' ? dataOf<'event'>(r).poll : undefined; return v ? JSON.stringify([v.options.map((o) => [o.id, Date.parse(o.starts), o.ends ? Date.parse(o.ends) : null]), v.settled ?? null]) : null; };
/** What's put to other people, or settled for them: only ever by a yes in InFlite. */
const asksOthers = (s: Step) => s.do === 'settle' || !!(s.do === 'create' ? s.item : s.patch)?.data && 'poll' in (s.do === 'create' ? s.item! : s.patch!).data!;
/** The same, and moving something with a vote on it to where others are, which asks them. */
const anyAsked = async (c: Ctx, steps: Step[]): Promise<boolean> => { if (steps.some(asksOthers)) return true; const moved = steps.flatMap((s) => s.target && s.patch?.space !== undefined ? [s.target] : []); return moved.length > 0 && [...(await findAll(c.env.DB, moved)).values()].some((r) => askedOf(r) !== null); };
async function described({ env: { DB: db }, actor: { zone }, now: at }: Ctx, rows: PlanRow[]): Promise<Plan[]> {
  const now = +at;
  const { results } = rows.length ? await db.prepare('SELECT id, plan FROM journal WHERE plan IN (SELECT value FROM json_each(?1)) AND undoes IS NULL ORDER BY at, rowid').bind(JSON.stringify(rows.map((r) => r.id))).all<{ id: string; plan: string }>() : { results: [] };
  const { results: before } = rows.length ? await db.prepare('WITH RECURSIVE w (top, id, n) AS (SELECT next, id, 1 FROM plans WHERE next IN (SELECT value FROM json_each(?1)) UNION ALL SELECT w.top, p.id, w.n + 1 FROM w JOIN plans p ON p.next = w.id) SELECT top, id FROM w ORDER BY top, n').bind(JSON.stringify(rows.map((r) => r.id))).all<{ top: string; id: string }>() : { results: [] };
  // (nobody asked for a rule's idea, so it goes with its day. What someone asked for stays, for them to put right)
  const over = (r: PlanRow) => r.created < now - WAITS || (r.by === 'rule' && (JSON.parse(r.steps) as Step[]).every((s) => gone(s, r.created, now, zone)));
  return Promise.all(rows.map(async (r) => ({ id: r.id, mark: await markOf(r), title: r.title, ...(r.asked ? { asked: r.asked } : {}), ...(r.said ? { said: r.said } : {}), steps: JSON.parse(r.steps) as Step[], state: r.state === 'proposed' && over(r) ? 'expired' : r.state, journal: results.flatMap((j) => j.plan === r.id ? [j.id] : []), results: JSON.parse(r.results) as Result[], created: iso(r.created), by: r.by, ...(r.app && r.app_name ? { from: { id: r.app, name: r.app_name } } : {}), ...(r.done === null ? {} : { done: iso(r.done) }), ...(r.run ? { run: r.run } : {}), was: before.flatMap((b) => b.top === r.id ? [b.id] : []), ...(r.wishes ? { checked: true as const } : {}) })));
}
/** A mark of all a plan says, so that a yes can say what it was to. */
const markOf = (r: PlanRow) => hashText(JSON.stringify([r.id, r.title, r.said, r.steps]));
/** The same words in the answer that's kept for a day, in case it was asked for twice. */
const forgotten = (db: D1Database, id: string) => db.prepare("UPDATE once SET reply = json_remove(reply, '$.body.plan.asked') WHERE account = (SELECT account FROM plans WHERE id = ?1) AND json_extract(reply, '$.body.plan.id') = ?1").bind(id);
const one = async (c: Ctx, id: string) => { const r = await c.env.DB.prepare('SELECT * FROM plans WHERE id = ?1 AND account = ?2').bind(id, c.actor.account).first<PlanRow>(); if (!r) throw new Refused('not_found', GONE_PLAN); return r; };
/** An app never says what a new thing's id is: told that one's taken, it would know there's something there. Each has a new one, and what a later step says of it by the id it came with, it says of the new one. `was`: the steps these take the place of, where a thing has its id already. */
function numbered(steps: Step[], was: Step[]): Step[] {
  const ids = new Map<string, string>(), put = (v: unknown): unknown => typeof v === 'string' ? ids.get(v) ?? v : Array.isArray(v) ? v.map(put) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x)])) : v;
  return steps.map((step) => {
    const s = put(step) as Step; if (s.do !== 'create' || !s.item) return s; const { type } = s.item, said = step.item!.id, had = was.find((x) => x.id === s.id && x.do === 'create' && x.item?.type === type)?.item?.id;
    const id = had ?? newId(prefixOf(type)); if (said) ids.set(said, id); return { ...s, item: { ...s.item, id } };
  });
}
/** Checks a plan makes sense before anyone is asked to approve it, and notes which version of a thing it's about to remove. */
async function checked(c: Ctx, steps: Step[]): Promise<Step[]> {
  if (new Set(steps.map((s) => s.id)).size !== steps.length) throw new Refused('bad_request', 'Two steps have the same id.', { field: 'steps' });
  const out: Step[] = [], ids = steps.flatMap((s) => s.do === 'create' && s.item?.id ? [s.item.id] : []), had = isApp(c.actor) ? null : await findAll(c.env.DB, ids), taken = (id: string) => { const r = had?.get(id); return !!r && reaches(c.actor, r.space) && mayHave(c.actor, r); };
  // (an app isn't told that an id is taken, and it doesn't matter: the thing has another. Nor is a person's own screen that was given only some spaces, of what's in the rest)
  for (const [i, s] of steps.entries()) {
    const wrong = (m: string, field: string): never => { throw new Refused('bad_request', m, { field: `steps.${i}.${field}` }); };
    if (s.do === 'create') { if (!s.item) wrong('A step that adds something needs the item.', 'item'); if (s.item!.id && (taken(s.item!.id) || ids.filter((x) => x === s.item!.id).length > 1)) wrong('That id is taken.', 'item.id'); if (!await canEdit(c.env.DB, c.actor, spaceOf(c.actor, s.item!.space ?? 'me'))) wrong('That step adds to a space you can’t change.', 'item.space'); }
    if (s.do === 'draft' && !s.draft) wrong('A step that writes a message needs the draft.', 'draft');
    if (s.do === 'change' && !s.patch) wrong('A step that changes something needs the change.', 'patch');
    // (only a person's own device can seal something, and sealing takes away every plan that says what it was)
    if ((s.do === 'create' && (s.item!.sealed || 'sealed' in s.item!.data)) || (s.do === 'change' && s.patch!.data && 'sealed' in s.patch!.data)) throw new Refused('cannot', 'A plan can’t seal anything. Do that yourself, in InFlite.', { field: `steps.${i}` });
    if (s.do === 'training') { out.push(await trains(c, s, out).catch((e) => { throw e instanceof Refused && e.code === 'bad_request' && e.extra.field ? new Refused(e.code, e.message, { ...e.extra, field: `steps.${i}.training.${e.extra.field}` }) : e; })); continue; }
    if (!TARGETED.has(s.do)) { out.push(s); continue; }
    if (!s.target) wrong('That step needs something to act on.', 'target');
    // (a step may act on something an earlier step makes, which isn't here yet)
    if (steps.slice(0, i).some((b) => b.do === 'create' && b.item?.id === s.target)) { out.push(s); continue; }
    if (s.do === 'settle' && isPlan(s.target)) { out.push({ ...s, args: { option: s.args?.option, starts: (await toSettle(c, s.target!, s.args?.option)).starts } }); continue; }
    const row = await find(c.env.DB, c.actor, s.target!);
    if (s.do === 'move-session' && (row.type !== 'activity' || typeof s.args?.starts !== 'string' || Number.isNaN(Date.parse(s.args.starts)))) wrong('That step needs a session and a time.', 'args.starts');
    if ((s.do === 'rsvp' || s.do === 'settle') && typeof s.args?.option !== 'string') wrong('That step needs one of the times.', 'args.option');
    // (the time they're saying yes to is the one they've been shown)
    const shown = (s.do === 'rsvp' || s.do === 'settle') && row.type === 'event' ? dataOf<'event'>(row).poll?.options.find((o) => o.id === s.args!.option) : undefined; if (s.do === 'settle' && !shown) wrong('That time isn’t one of the choices.', 'args.option'); if (s.do === 'rsvp' || s.do === 'settle') { out.push({ ...s, args: { ...s.args, starts: shown?.starts, ...(s.do === 'settle' ? asIs(c, row, s.args!.option) : {}) } }); continue; }
    out.push(s.do === 'remove' || s.do === 'move-session' ? { ...s, args: { version: row.version + steps.slice(0, i).filter((b) => b.target === s.target).length, ...s.args } } : s);
  }
  return out;
}
/** A plan from an app or a key, said by InFlite: each step's line and the plan's name are written from what the steps would do, as
 *  each leaves things for the next, and hold nothing they won't do. What the app called them is kept as its own words. */
async function told(c: Ctx, p: { title: string; said?: string; steps: Step[] }): Promise<{ title: string; said: string; steps: Step[]; whole: boolean }> {
  const db = c.env.DB, { results: known } = await db.prepare(`SELECT DISTINCT account, name FROM members WHERE space IN (SELECT space FROM members WHERE account = ?1${within(c.actor, 'space')})`).bind(c.actor.account).all<{ account: string; name: string }>(), people = new Map(known.map((m) => [m.account, m.name] as const)).set(c.actor.account, 'you'), rows = new Map<string, Row | null>(), clock = { zone: c.actor.zone, year: dayAt(zoneOr(c.actor.zone), +c.now).slice(0, 4), who: (a: string) => people.get(a), called: (id: string) => rows.get(id)?.title ?? ways.get(id) }, /** routes that are there already, by name: only those whoever's asking may be told of */ ways = new Map<string, string>(), names = new Map<string, Place>(), short: string[] = [], steps: Step[] = [], item = (r: Row) => toItem(r, c.actor);
  const place = async (space: string): Promise<Place> => { let n = names.get(space); if (!n) names.set(space, n = space === c.actor.account ? { name: '', shared: false } : { name: await db.prepare('SELECT name FROM spaces WHERE id = ?1').bind(space).first<string>('name') ?? 'a shared space', shared: true }); return n; };
  let whole = true; for (const [i, s] of p.steps.entries()) {
    const wrong = (m: string, field: string): never => { throw new Refused('bad_request', m, { field: `steps.${i}.${field}` }); }, base = { id: s.id, do: s.do, said: plainly(s.said ?? s.say, 300) || undefined };
    const put = (line: () => string, name: string, more: Partial<Step>) => { const [say, all] = wholly(line); whole &&= all; steps.push({ ...base, say, ...more }); short.push(name); };
    if (s.do === 'draft') { put(() => draftSaid(s.draft!), shortSaid.draft(s.draft!.to), { when: 'Draft', draft: s.draft }); continue; }
    if (s.do === 'training') { put(() => saidOf(s, clock, dayAt(zoneOr(c.actor.zone), +c.now)), shortSaid.training(s.training!, s.args ?? {}), { target: s.target, training: s.training, args: s.args }); continue; }
    const whose = (type: string, data?: object) => { if (type === 'person' && data && ('account' in data || 'same' in data)) wrong('Only you can say who someone is here.', s.do === 'create' ? 'item.data' : 'patch.data'); };
    if (s.do === 'create') { whose(s.item!.type, s.item!.data); const r = laid(c, s.item!, s.item!.id ?? 'itm_new', spaceOf(c.actor, s.item!.space ?? 'me')), to = await place(r.space); if (s.item!.id) rows.set(s.item!.id, r); const i = item(r);
      // (what's put to other people is all on the page where she chooses who, so there's no more to it than that page has)
      if (i.type === 'event' && i.data.poll && isApp(c.actor) && p.steps.length > 1) return wrong('Put a vote forward by itself, with nothing else in the plan.', 'item');
      if (i.type === 'event' && i.data.poll && isApp(c.actor) && !(onlyVotes(i) && clearly(s.item!.title))) return wrong(VOTES, 'item'); if (i.type === 'event' && i.data.poll && isApp(c.actor) && past(i.data.poll.options, c.now)) return wrong('One of those times has gone. Put forward only times that are still to come.', 'item.data.poll'); if (isVote(p.steps)) { put(() => onlyVotes(i) ? askSaid(i, to, clock) : madeSaid(i, to, clock), shortSaid.ask(i), { item: s.item, ...namesOf(s) }); continue; } put(() => madeSaid(i, to, clock), shortSaid.made(i, to), { item: s.item }); continue; }
    if (s.do === 'settle' && isPlan(s.target)) { const v = await toSettle(c, s.target!, s.args!.option); put(() => settleSaid(v.title, v.starts, clock), shortSaid.settle(v.title), { target: s.target, args: { option: s.args!.option, starts: v.starts } }); continue; }
    const id = s.target!, was = rows.has(id) ? rows.get(id)! : await find(db, c.actor, id); if (!was) return wrong('An earlier step removes that.', 'target');
    whose(was.type, s.patch?.data); const from = await place(was.space), version = s.do === 'change' ? s.patch!.version : isApp(c.actor) && typeof s.args?.version === 'number' ? s.args.version : was.version; if (version !== was.version) throw new Refused('changed_elsewhere', undefined, { current: was.version });
    if (s.do === 'remove') { rows.set(id, null); put(() => removedSaid(item(was), from, was.owner === c.actor.account), shortSaid.removed(item(was)), { target: id, args: { version } }); continue; }
    if (s.do === 'rsvp') { const o = was.type === 'event' ? dataOf<'event'>(was).poll?.options.find((x) => x.id === s.args!.option) : undefined, yes = s.args!.yes !== false; if (!o) return wrong('That time isn’t one of the choices.', 'args.option'); rows.set(id, { ...was, version: was.version + 1 }); put(() => voteSaid(item(was), o.starts, yes, clock), shortSaid.vote(item(was)), { target: id, args: { option: o.id, yes, starts: o.starts } }); continue; }
    if (s.do === 'settle') { const o = was.type === 'event' ? dataOf<'event'>(was).poll?.options.find((x) => x.id === s.args!.option) : undefined; if (!o) return wrong('That time isn’t one of the choices.', 'args.option'); rows.set(id, { ...was, version: was.version + 1 }); put(() => settleSaid(was.title, o.starts, clock), shortSaid.settle(was.title), { target: id, args: { option: o.id, starts: o.starts, ...asIs(c, was, o.id) } }); continue; }
    // (what they've been asked stays what they were asked: a line could cut what's changed. Only its person changes it)
    if (isApp(c.actor) && was.space !== c.actor.account && askedOf(was) !== null) return wrong(`People have been asked about that, so only ${c.actor.name} can change it, in InFlite.`, 'target');
    const starts = s.args?.starts as string, now: Row = { ...sensible(c, was, settled(patched(was, s.do === 'change' ? s.patch! : { starts }, c))), version: was.version + 1 }; if (now.space !== was.space && !await canEdit(db, c.actor, now.space)) return wrong('That step moves something to a space you can’t change.', 'patch.space');
      // (nor does an app put a vote to anyone by a change: what else is on it, or was cut from its line, would be theirs to read and never said to her)
      if (isApp(c.actor) && askedOf(now) !== null && (askedOf(now) !== askedOf(was) || now.space !== was.space || p.steps.slice(0, i).some((x) => x.do === 'create' && x.item?.id === id))) return wrong(VOTES, 'patch');
    // (what an app can't see of a thing it can't say it's changing, so nobody would be told)
    if (isApp(c.actor)) { const seen = item(now).data as object, raw = dataOf(now) as object; for (const k of Object.keys(s.patch?.data ?? {})) if (k in raw && !(k in seen)) return wrong('You can’t see that part of it, so you can’t change it.', `patch.data.${k}`); }
    const way = s.patch?.data && 'route' in s.patch.data ? s.patch.data.route : undefined; if (typeof way === 'string' && !rows.has(way)) { const name = await routeCalled(c, way); if (name !== null) ways.set(way, name); else if (isApp(c.actor)) return wrong('That isn’t one of their routes. list_routes has them.', 'patch.data.route'); }
    const to = await place(now.space); rows.set(id, now);
    put(() => changedSaid(item(was), item(now), from, to, clock, was.owner === c.actor.account), shortSaid.changed(item(was), item(now), to), { target: id, ...(s.do === 'change' ? { patch: s.patch } : { args: { starts, version } }) });
  }
  return { title: `${short[0]}${short.length > 1 ? ` and ${count(short.length - 1, 'other thing')}` : ''}`, said: plainly(p.said ?? p.title, 200), steps, whole };
}
interface New { title: string; said?: string; asked?: string; steps: Step[]; by: Plan['by']; mark?: string; app?: string | null; app_name?: string | null; same?: string | null; theirs?: boolean; whole?: boolean; run?: string | null; wishes?: string }
const COLUMNS = ['id', 'account', 'title', 'asked', 'steps', 'state', 'by', 'mark', 'created', 'updated', 'said', 'app', 'app_name', 'same', 'theirs', 'whole', 'run', 'wishes'], /** the first number free for what `where` needs */ FREE = COLUMNS.length + 1, put = (c: Ctx, id: string, p: New, where: string, ...more: (string | number)[]) => c.env.DB.prepare(`INSERT INTO plans (${COLUMNS.join(', ')}) SELECT ${COLUMNS.map((_, i) => `?${i + 1}`).join(', ')} WHERE ${where} ON CONFLICT DO NOTHING RETURNING *`)
  .bind(id, c.actor.account, p.title.slice(0, 200), p.asked ?? null, JSON.stringify(p.steps), 'proposed', p.by, p.mark ?? null, +c.now, +c.now, p.said ?? null, p.app ?? null, p.app_name ?? null, p.same ?? null, p.theirs ? 1 : null, p.whole === undefined ? null : +p.whole, p.run ?? null, p.wishes ?? null, ...more);
/** The run a plan goes with: what's made or changed in a job is left by it. Once it's finished, an app doesn't change what it left: that's for its person to keep or not, as it was when they were told. It's looked up here, so that no way in can leave it out. */
export async function runOf(c: Ctx, old: Pick<PlanRow, 'run'> | null): Promise<string | null> {
  const app = isApp(c.actor), job = app ? c.actor.job ?? await c.env.DB.prepare('SELECT id FROM runs WHERE app = ?1 AND account = ?2 AND waits > ?3 AND ended IS NULL ORDER BY started DESC LIMIT 1').bind(c.actor.access, c.actor.account, +c.now).first<string>('id') : null; if (app && old?.run && old.run !== job) throw new Refused('cannot', `You left that for ${c.actor.name} in a job that’s finished, so only they can change it now, in InFlite. Put forward a new one.`); return old?.run ?? job;
}
/** Whether a connection has a job running, or had one so lately that what it does still waits: nobody may be there to see it. */
export const inJob = (app: string, account: string, now: string) => `EXISTS (SELECT 1 FROM runs r WHERE r.app = ${app} AND r.account = ${account} AND r.waits > ${now})`;
/** All of it has been put back, by the plan's own Undo or by each thing's. */
export function undone(p: string): string { return `(${p}.state = 'undone' OR ${p}.state IN ('done', 'part-done') AND EXISTS (SELECT 1 FROM journal j WHERE j.plan = ${p}.id AND j.undoes IS NULL) AND NOT EXISTS (SELECT 1 FROM journal j WHERE j.plan = ${p}.id AND j.undoes IS NULL AND j.undone IS NULL))`; }
/** Nothing it added is there any more. */
const emptied = (p: string) => `(EXISTS (SELECT 1 FROM journal j WHERE j.plan = ${p}.id AND j.did = 'made' AND j.undoes IS NULL) AND NOT EXISTS (SELECT 1 FROM journal j JOIN items i ON i.id = j.item WHERE j.plan = ${p}.id AND j.did = 'made' AND j.undoes IS NULL AND i.deleted IS NULL))`;
/** The last this app put forward that was the same, if it was lately, hasn't been changed for another or taken back, and what it did hasn't been undone or removed since. Each takes the account, the app, what's the same and since when. */
const lately = (n: number) => `SELECT p.id FROM (SELECT * FROM plans WHERE account = ?${n} AND app = ?${n + 1} AND same = ?${n + 2} AND created > ?${n + 3} AND next IS NULL ORDER BY rowid DESC LIMIT 1) p WHERE p.withdrawn IS NULL AND NOT ${undone('p')} AND NOT ${emptied('p')}`;
/** Null when there's one like it already: the same mark, or the same from the same app within ten minutes. It's one statement, so two at one moment make one. */
async function add(c: Ctx, p: New): Promise<PlanRow | null> {
  const id = newId('pln'), row = await (p.app && p.same ? put(c, id, p, `NOT EXISTS (${lately(FREE)})`, c.actor.account, p.app, p.same, +c.now - AGAIN) : put(c, id, p, 'true')).first<PlanRow>(); if (row) c.touch(c.actor.account); return row;
}
/** A new plan in the place of one that waits. Null if that's been answered or changed by now: only one of those can happen to it. */
async function replace(c: Ctx, old: PlanRow, p: New): Promise<PlanRow | null> {
  const db = c.env.DB, id = newId('pln'), [made] = await db.batch<PlanRow>([put(c, id, p, `EXISTS (SELECT 1 FROM plans WHERE id = ?${FREE} AND state = 'proposed' AND next IS NULL)`, old.id),
    db.prepare("UPDATE plans SET state = 'dismissed', next = ?2, asked = NULL, updated = ?3 WHERE id = ?1 AND state = 'proposed' AND EXISTS (SELECT 1 FROM plans WHERE id = ?2)").bind(old.id, id, +c.now)]);
  const row = made!.results[0]; if (!row) return null; await forgotten(db, old.id).run(); c.touch(c.actor.account); return row;
}
/** A rule's idea, offered once: with the same mark again, answered or not, nothing happens. */
export const suggest = (c: Ctx, mark: string, title: string, steps: Step[], by: Plan['by'] = 'rule') => add(c, { title, steps, by, mark: mark.slice(0, 500) }).then(async (r) => r && (await described(c, [r]))[0]!);

/** What the steps so far have left something at: `now`, the version it has, and `next`, the one the plan has it at by then, which is
 *  what the step after has to have been written for. One written for what was there before them would put back what they changed. */
interface Left { now: number; next?: number }
async function take(c: Ctx, s: Step, plan: PlanRow, left: Map<string, Left>): Promise<Result> {
  if (gone(s, plan.created, +c.now, c.actor.zone)) throw new Refused('cannot', GONE);
  const on = s.target ? left.get(s.target) : undefined, args = typeof s.args?.version === 'number' ? s.args.version : undefined, written = s.do === 'change' ? s.patch!.version : args, version = on?.now ?? args;
  if (on?.next !== undefined && written !== undefined && written !== on.next) throw new Refused('cannot', 'An earlier step changed it too. Ask for this one again.');
  const why: Why = { by: plan.by === 'rule' ? 'rule' : plan.by === 'ask' ? 'ask' : 'token', plan: plan.id, title: plan.title, text: s.say.slice(0, 500), ...(plan.app_name ? { app: plan.app_name } : {}), ...((JSON.parse(plan.steps) as Step[]).length > 1 && { among: true as const }) }, done = (item?: Item, message?: string): Result => { if (item) left.set(item.id, { now: item.version, ...(s.do === 'create' ? {} : { next: (on?.next ?? written ?? item.version - 1) + 1 }) }); return { step: s.id, ok: true, ...(item ? { item: item.id } : {}), ...(message ? { message } : {}) }; };
  switch (s.do) {
    // (what mail found keeps its tie to the message, so that what mail learns next still reaches it)
    case 'create': { const own = plan.app && isVote(JSON.parse(plan.steps) as Step[]) ? await itsWords(c, plan) : null, ask = own && asking(c, s.item!, plan.app!, own); const { item } = await make(c, ask?.item ?? s.item!, { ...(ask && { also: ask.also }), ...why, fresh: true, ...(plan.by === 'rule' && typeof s.args?.ref === 'string' ? { source: 'mail', ref: s.args.ref } : {}) }); return done(item); }
    case 'change': return done((await change(c, s.target!, { ...s.patch!, version: on?.now ?? s.patch!.version }, why)).item);
    case 'remove': { const r = await find(c.env.DB, c.actor, s.target!); return done((await remove(c, r.id, version ?? r.version, why)).item); }
    case 'move-session': { const r = await find(c.env.DB, c.actor, s.target!); if (dataOf<'activity'>(r).done) throw new Refused('cannot', 'That session has been done.'); return done((await change(c, r.id, { version: version ?? r.version, starts: String(s.args!.starts) }, why)).item); }
    case 'rsvp': return done((await vote(c, s.target!, String(s.args!.option), s.args?.yes !== false, plan.id, typeof s.args?.starts === 'string' ? s.args.starts : undefined)).item);
    // (whatever's been answered since: only the time has to be when it was. Which vote that is isn't said, as the app was only ever told what it asked)
    case 'settle': { const by = isPlan(s.target) ? await voteOf(c, s.target!) : null, id = by ? by.row?.id : s.target!, { option, starts, title, space, ends } = s.args!; if (!id) throw new Refused('not_found', 'That isn’t here any more.'); const { item } = await settle(c, id, String(option), { starts: String(starts), still: by?.still ?? ((r) => JSON.stringify(asIs(c, r, option)) === JSON.stringify({ title, space, ...(ends ? { ends } : {}) })) }, why); return by ? done() : done(item); }
    case 'training': { const item = await train(c, s, why); return { step: s.id, ok: true, ...(item ? { item } : {}) }; }
    // (nothing is ever sent from here: it opens as a draft, and the person sends it)
    case 'draft': return done(undefined, 'Ready for you to read and send.');
  }
}
/** A vote as the app last had it, whatever's been made of the plan since. Null: it never asked for one. */
async function itsWords(c: Ctx, plan: PlanRow): Promise<Step | null> {
  const steps = plan.theirs ? await c.env.DB.prepare('WITH RECURSIVE w (id, steps, theirs, n) AS (SELECT id, steps, theirs, 0 FROM plans WHERE id = ?1 UNION ALL SELECT p.id, p.steps, p.theirs, w.n + 1 FROM w JOIN plans p ON p.next = w.id) SELECT steps FROM w WHERE theirs IS NULL ORDER BY n LIMIT 1').bind(plan.id).first<string>('steps') : plan.steps;
  const own = steps ? JSON.parse(steps) as Step[] : []; return isVote(own) ? own[0]! : null;
}
const session = (a: Actor) => { if (a.via !== 'session') throw new Refused('not_allowed', 'Only you can approve a plan, in InFlite.'); };
const say = (e: unknown) => { if (!(e instanceof Refused) || e.code === 'broken') throw e; return e.code === 'changed_elsewhere' ? 'It’s been changed since this was suggested.' : e.message; };

const CHANGED = 'It’s been changed since that was put forward. Read it as it is now.', UNADDED = 'What it’s for wasn’t added.';
/** Does it, as whoever `c` is for. `once` is a yes that wasn't given in InFlite, and those are counted: false, and nothing done, when it would go past what an app may do in an hour. */
async function carry(c: Ctx, row: PlanRow, only: string[] | undefined, once: 1 | 2 | null): Promise<boolean> {
  const db = c.env.DB, steps = JSON.parse(row.steps) as Step[], chosen = only ? steps.filter((s) => only.includes(s.id)) : steps;
  if (row.next) throw new Refused('changed_elsewhere', CHANGED); if (row.state === 'proposed' && row.created < +c.now - WAITS) throw new Refused('cannot', 'That plan is over a week old. Ask again.');
  if (!chosen.length || (only && chosen.length !== new Set(only).size)) throw new Refused('bad_request', 'Choose steps from this plan.', { field: 'steps' });
  // (taken by one approval only, so that two taps or two devices do it once. What an app has done in the hour is counted in the same statement, as it may ask for twenty at one moment. While one's being done all its steps count)
  const room = once === null ? '' : ` AND ?4 + (SELECT coalesce(sum(json_array_length(CASE p.results WHEN '[]' THEN p.steps ELSE p.results END)), 0) FROM plans p WHERE p.app = plans.app AND p.account = plans.account AND p.once IS NOT NULL AND p.done > ?2 - ${HOUR}) <= ${FORTY} AND run IS NULL AND NOT ${inJob('plans.app', 'plans.account', '?2')}`;
  // (nor does anything go by without that yes while a job is at work: it's looked at in the same statement, as the job may be starting at that moment. And what a job left is only ever kept by its person, in InFlite)
  // (whether it's all theirs alone goes by each thing as it was, so it's looked at before any of it's done)
  const own = row.app && await allOwn(c, chosen) ? 1 : null;
  if (!await db.prepare(`UPDATE plans SET state = 'part-done', results = '[]', updated = ?2, done = ?2, once = ?3, own = ${own ? 1 : 'NULL'} WHERE id = ?1 AND state = 'proposed'${room} RETURNING id`).bind(row.id, +c.now, once, ...(once === null ? [] : [chosen.length])).first()) {
    const now = await one(c, row.id); if (now.next) throw new Refused('changed_elsewhere', CHANGED); if (now.state === 'proposed' && once !== null) return false; throw new Refused('already_done', now.state === 'dismissed' ? 'That plan was dismissed.' : 'That plan has been done already.');
  }
  const results: Result[] = [], left = new Map<string, Left>(), off = new Map<string, string>();
  // (a step on something an earlier one didn't add or change, or that was left out, was put forward for what isn't there)
  // (one day of a repeat is moved by adding it where it goes and taking it off where it was. It's taken off first, so that it's never there twice)
  const from = (s: Step) => s.do === 'create' ? chosen.find((x) => x.do === 'change' && x.target === (s.item!.data as { series?: string }).series && x.patch?.data && 'except' in x.patch.data && steps.indexOf(x) > steps.indexOf(s)) : undefined, moved = new Map(chosen.flatMap((s) => { const x = from(s); return x ? [[s, x] as const] : []; }));
  const inOrder = steps.filter((s) => !moved.has(s)).flatMap((s) => [s, ...[...moved].flatMap(([to, x]) => x === s ? [to] : [])]);
  // (what's done without something that was left out has nothing pointing at it. With something that was wanted and couldn't be added, it isn't what they said yes to)
  const old = await stale(c, chosen), lost = unmade(steps, steps.flatMap((s) => chosen.includes(s) ? [] : [s.id]));
  try { for (const s of inOrder) {
    const on = s.do === 'create' ? s.item?.id : s.target, skip = (why = 'An earlier step on it wasn’t done.') => { if (on && !off.has(on)) off.set(on, s.do === 'create' ? UNADDED : why); }; if (!chosen.includes(s)) { skip('It follows on from a step that was left out. Make the plan again without that one.'); continue; }
    try {
      const pair = moved.get(s), not = pair && results.find((r) => r.step === pair.id && !r.ok), to = [...moved].find(([, x]) => x === s)?.[0]; if (not) throw new Refused('cannot', not.message);
      // (nor is it taken off for a day that's gone)
      if (to && gone(to, row.created, +c.now, c.actor.zone)) throw new Refused('cannot', GONE);
      if (on && off.has(on)) throw new Refused('cannot', off.get(on)); if (old.has(s.id)) throw new Refused('changed_elsewhere'); const as = parted(s, lost); if (parted(as, [...off].flatMap(([id, x]) => x === UNADDED && !lost.includes(id) ? [id] : [])) !== as) throw new Refused('cannot', UNADDED); results.push(await take(c, as, row, left)); } catch (e) { skip(); results.push({ step: s.id, ok: false, message: say(e) }); }
  } }
  finally {
    await roundThem(c, chosen.filter((s) => results.some((r) => r.step === s.id && r.ok))).catch(() => {});
    results.sort((a, b) => steps.findIndex((s) => s.id === a.step) - steps.findIndex((s) => s.id === b.step));
    // (if none of it could be done, it's still there to try again)
    // (one that stopped on the way has no word of the rest of it, so it isn't done)
    const state = results.length === steps.length && results.every((r) => r.ok) ? 'done' : results.some((r) => r.ok) ? 'part-done' : 'proposed';
    // (what they typed was for the plan to be read against. Once it's done, or turned down, it's done with)
    await db.prepare("UPDATE plans SET state = ?2, results = ?3, updated = ?4, asked = CASE ?2 WHEN 'proposed' THEN asked END, done = CASE ?2 WHEN 'proposed' THEN NULL ELSE done END, once = CASE ?2 WHEN 'proposed' THEN NULL ELSE once END, own = CASE ?2 WHEN 'proposed' THEN NULL ELSE own END WHERE id = ?1").bind(row.id, state, JSON.stringify(results), +c.now).run();
    if (state !== 'proposed') await forgotten(db, row.id).run();
  }
  c.touch(c.actor.account); return true;
}
async function dismissed(c: Ctx, id: string, withdrawn = false): Promise<void> { await c.env.DB.prepare("UPDATE plans SET state = 'dismissed', asked = NULL, updated = ?2, withdrawn = ?3 WHERE id = ?1 AND state = 'proposed'").bind(id, +c.now, withdrawn ? 1 : null).run(); await forgotten(c.env.DB, id).run(); c.touch(c.actor.account); }
/** It's being done this moment. (One that stopped half way isn't, after a while) */
const underWay = (p: PlanRow) => p.state === 'part-done' && p.results === '[]' && Date.now() - p.updated < 30e3, STILL = () => new Refused('busy', 'That’s still being done.', { retry: 2 });
/** Puts back all of it that can be. */
async function unwind(c: Ctx, row: PlanRow, why: Why = {}): Promise<void> {
  const db = c.env.DB; if (row.state !== 'done' && row.state !== 'part-done') throw new Refused('cannot', row.state === 'undone' ? 'That’s been undone already.' : 'That plan hasn’t been done.');
  if (underWay(row)) throw STILL();
  // the last thing done is the first put back
  const { results: entries } = await db.prepare('SELECT id, item FROM journal WHERE plan = ?1 AND account = ?2 AND undone IS NULL AND undoes IS NULL ORDER BY at DESC, rowid DESC').bind(row.id, c.actor.account).all<{ id: string; item: string | null }>();
  const results = JSON.parse(row.results) as Result[]; let left = 0;
  // (somebody else may be putting it back at the same moment, and then it has been)
  const already = (id: string, item: string | null) => db.prepare('SELECT 1 AS x FROM journal WHERE item = ?2 AND undoes = ?1 UNION ALL SELECT 1 FROM journal WHERE id = ?1 AND undone IS NOT NULL').bind(id, item).first();
  for (const e of entries) { try { await undo(c, e.id, why); } catch (x) { if (await already(e.id, e.item)) continue; left++; const message = say(x), r = results.find((k) => k.item === e.item && k.ok); if (r) r.message = `Not put back. ${message}`; } }
  if (entries.length && left === entries.length) throw new Refused('cannot', 'None of it can be put back: it’s all been changed since.');
  await db.prepare('UPDATE plans SET state = ?2, results = ?3, updated = ?4 WHERE id = ?1').bind(row.id, left ? 'part-done' : 'undone', JSON.stringify(results), +c.now).run();
  c.touch(c.actor.account);
}

/* ---- for the app that put it forward ---- */
const isApp = (a: Actor) => a.via === 'token' || a.via === 'app';
/** A plan, and each one made in its place since: the newest is last. */
async function line(c: Ctx, row: PlanRow): Promise<PlanRow[]> {
  const all = [row]; for (let at = row; at.next;) { const n = await c.env.DB.prepare('SELECT * FROM plans WHERE id = ?1 AND account = ?2').bind(at.next, row.account).first<PlanRow>(); if (!n) throw new Refused('not_found', GONE_PLAN); all.push(at = n); } return all;
}
/** One this app put forward, as it put it. Anyone else's, and one its person has changed, are as if they weren't there. */
async function itsOwn(c: Ctx, id: string): Promise<PlanRow> { const r = await c.env.DB.prepare('SELECT * FROM plans WHERE id = ?1 AND account = ?2 AND app = ?3 AND theirs IS NULL').bind(id, c.actor.account, c.actor.access).first<PlanRow>(); if (!r) throw new Refused('not_found', GONE_PLAN); return r; }
/** Whether everything a plan names is something it's still given, and somewhere it is. */
async function inSight(c: Ctx, row: PlanRow): Promise<boolean> {
  const steps = JSON.parse(row.steps) as Step[], had = await findAll(c.env.DB, steps.flatMap((s) => s.target ?? [])), fine = (space?: string) => space === undefined || reaches(c.actor, spaceOf(c.actor, space)), its = (r?: Row) => !r || fine(r.space) && mayHave(c.actor, r);
  return steps.every((s) => fine(s.item?.space) && fine(s.patch?.space) && (!s.target || its(had.get(s.target))));
}
interface Heard { /** the last that's in the app's own words */ own: PlanRow; now: PlanRow; state: Plan['state']; did: string[]; /** which of those have been put back since */ back: string[] }
/** How one stands, to the app: as the newest made in its place has it, and of what a person changed only that. */
async function heard(c: Ctx, id: string): Promise<Heard> {
  const db = c.env.DB, first = await itsOwn(c, id); let all = await line(c, first);
  // (one that's being done this moment, by the same thing asked for twice, is as it'll be in a moment)
  for (let i = 0; underWay(all.at(-1)!); i++) { if (i === 50) throw STILL(); await new Promise((ok) => { setTimeout(ok, 100); }); all = await line(c, await itsOwn(c, id)); }
  const now = all.at(-1)!, own = all.filter((r) => !r.theirs).at(-1)!, ids = (JSON.parse(own.steps) as Step[]).map((s) => s.id), oks = new Set((JSON.parse(now.results) as Result[]).flatMap((r) => r.ok ? [r.step] : [])), did = ids.filter((s) => oks.has(s));
  const said = (await described(c, [now]))[0]!.state, back = (said === 'done' || said === 'part-done') && !!await db.prepare(`SELECT 1 AS x FROM plans p WHERE p.id = ?1 AND ${undone('p')}`).bind(now.id).first();
  const { results: kept } = await db.prepare('SELECT DISTINCT item FROM journal WHERE plan = ?1 AND undoes IS NULL AND undone IS NULL').bind(now.id).all<{ item: string | null }>(), there = new Set(kept.map((k) => k.item)), undoneIn = (JSON.parse(now.results) as Result[]).flatMap((r) => r.ok && r.item && !there.has(r.item) ? [r.step] : []);
  return { own, now, back: did.filter((s) => undoneIn.includes(s)), state: back ? 'undone' : now.theirs && said === 'done' && did.length < ids.length ? 'part-done' : said, did };
}
/** Its own plan, for it to read: never what a person made of it. Why a step couldn't be done can say something's elsewhere, so that's only for one that was given everything. */
async function forApp(c: Ctx, { own, now, state, did }: Heard): Promise<Plan> {
  const p = (await described(c, [own]))[0]!, { done: _, from: _from, run: _run, mark: _mark, ...rest } = p, all = c.actor.spaces === undefined;
  return { ...rest, state, journal: [], was: [], results: now.theirs ? did.map((step) => ({ step, ok: true })) : (p.results ?? []).map(({ message, ...r }) => ({ ...r, ...(all && message ? { message } : {}) })), ...(now.done === null ? {} : { done: iso(now.done) }) };
}
/** Which of the steps that were done have been put back since, by an undo that couldn't do all of it or by the person, one at a time; and whether undoing it now would do nothing. */
async function sinceOf(c: Ctx, { now, state, did }: Heard): Promise<Pick<Seen, 'back' | 'stuck'>> {
  if (state !== 'done' && state !== 'part-done') return {}; const left = await standing(c, asPerson(c).actor, now.id), items = new Map((JSON.parse(now.results) as Result[]).flatMap((r) => r.ok && r.item ? [[r.step, r.item] as const] : []));
  // (two steps can be of one thing, and are in the same order there)
  const back = did.filter((s) => { const item = items.get(s), i = left.findIndex((e) => item !== undefined && e.item === item); return i >= 0 && left.splice(i, 1, { ...left[i]!, item: null })[0]!.back; });
  return { ...(back.length ? { back } : {}), ...(left.length && !left.some((e) => e.can && !e.back) ? { stuck: true as const } : {}) };
}
/** What's said when something these add, or give another time, is at a time they like to keep clear. It's done all the same. (The front door tells only an app that may read what they like) */
async function heed(c: Ctx, steps: Step[]): Promise<{ heed?: string }> {
  const moved = steps.filter((s) => s.do === 'create' ? s.item!.starts : s.do === 'change' ? s.patch!.starts ?? s.patch!.ends : s.do === 'move-session' || s.training?.what === 'session' && s.args?.starts); if (!moved.length) return {};
  const likes = await likesOf(c.env.DB, c.actor.account), had = await findAll(c.env.DB, moved.flatMap((s) => s.target ?? [])), at = (x: unknown) => typeof x === 'string' ? Date.parse(x) : null;
  // (moved, it's as long as it was)
  return moved.some((s) => { const r = had.get(s.target ?? ''), to = s.do === 'create' ? s.item! : s.do === 'change' ? s.patch! : { starts: s.args!.starts, ends: undefined }, starts = at(to.starts) ?? r?.starts ?? null, ends = at(to.ends) ?? (starts !== null && r?.starts != null && r.ends !== null ? starts + r.ends - r.starts : null); return starts !== null && inKeptClear(likes, c.actor.zone, starts, ends); }) ? { heed: KEEP_CLEAR } : {};
}
async function seen(c: Ctx, id: string): Promise<Seen> {
  const h = await heard(c, id), { now, state, did, back } = h, shown = now.shown ?? h.own.shown, all = JSON.parse(now.steps) as Step[], steps = state === 'proposed' ? all : [], /** whether it can still be put back turns on whether anybody's answered */ asked = all.some(asksOthers), stands = state === 'done' || state === 'part-done' ? all.filter((s) => did.includes(s.id) && !back.includes(s.id)) : steps;
  return { state, ...(now.withdrawn ? { withdrawn: true as const } : {}), ...(now.done === null ? {} : { done: iso(now.done) }), once: now.once ?? 0, ...(shown ? { shown } : {}), ...(state === 'proposed' && !now.theirs ? { own: await allOwn(c, JSON.parse(now.steps) as Step[]) } : {}), did, ...(back.length && state !== 'undone' ? { back } : {}), ...(state === 'done' || state === 'part-done' ? isVote(all) && isVote(JSON.parse(h.own.steps) as Step[]) && { vote: true as const } : {}), ...(!now.theirs && await inSight(c, now) ? { plan: await forApp(c, h), ...(asked ? {} : await sinceOf(c, h)), ...await heed(c, stands) } : {}), ...(state === 'proposed' ? { whole: saidWhole(now) } : {}), ...(adds(steps) ? { trains: await makesWay(c, steps) } : {}) };
}
/** As the person whose app it is. What the app isn't given is still out of reach, so nothing's done with what it couldn't have put forward. */
const asPerson = (c: Ctx): Ctx => ({ ...c, actor: { ...c.actor, via: 'session', fresh: false, scopes: '*' } });
/** Whether these steps are what an app may do by itself, going by how each thing is now. (Whether it can read Mail is the front door's to know, and it asks nothing of the kind for one that can.) */
const allOwn = async (c: Ctx, steps: Step[]): Promise<boolean> => mine({ steps } as unknown as Parameters<typeof mine>[0], await asItIs(c, steps), { mail: false });
/** What these steps are for, each as it is now and as its person has it. */
const asItIs = async (c: Ctx, steps: Step[]) => new Map([...await findAll(c.env.DB, steps.flatMap((s) => s.target ?? []))].map(([id, r]) => [id, toItem(r, { ...c.actor, spaces: undefined })]));
const adds = (steps: Step[]) => steps.some((s) => s.do === 'create' && s.item?.type === 'activity');
/** Whether a training plan of theirs would make way for a session these add. It's made round whatever they've put in the diary themselves, so enough of those would leave none of it. (While Fitness is in the older InFlite, whether one's running there can't be told from here: so it may be) */
export async function makesWay(c: Ctx, steps: Step[]): Promise<boolean> {
  if (!adds(steps)) return false; const db = c.env.DB, me = c.actor.account; return (await settingsOf(db, me)).settings.plan.is !== 'none' || (!!c.actor.gen1 && await fitnessHome(db, me) !== 'here');
}
/** Whether all of what it would do has been said, with nothing cut. A yes that's given anywhere but on InFlite's own page, on a card or a form, is only for a plan like that, whichever of its steps it's for. */
export const saidWhole = (r: Pick<PlanRow, 'whole'>): boolean => r.whole === 1;
/** Whether a yes on a card won't do for these steps: it wasn't put to them on one, or it's more than such a yes is enough for. It's worked out here from the start, whatever the front door made of it. (Whether the app can read Mail, is the front door's to know; whether it's on a job is asked in `carry`) */
export async function notByCard(c: Ctx, row: PlanRow, steps: Step[]): Promise<boolean> {
  const { held, known, acts } = c.actor; if (row.shown !== 'card' || held || known !== true || !acts || !saidWhole(row) || await anyAsked(c, steps)) return true;
  return !yours({ steps } as unknown as Parameters<typeof yours>[0], await asItIs(c, steps), { mail: false, known, acts, waits: false, trains: await makesWay(c, steps), whole: true });
}
/** InFlite's own tick, from change_item, has the time it was made in it, and ticking something off is the same thing a minute later. A time an app gives is one it means. */
const timeless = (c: Ctx, s: Omit<Step, 'id'>, title: string) => { const d = s.patch?.data as { done?: unknown } | undefined; return title || s.say || s.do !== 'change' || typeof d?.done !== 'string' || Math.abs(Date.parse(d.done) - +c.now) > 60e3 ? s : { ...s, patch: { ...s.patch, data: { ...d, done: true } } }; };
const sorted = (v: unknown): unknown => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => [k, sorted(x)])) : v;
/** What a step does, whatever it's called. */
const does = (s: Step) => JSON.stringify(sorted([s.do, s.item, s.target, s.patch, s.draft, s.args, ...(s.training ? [s.training] : [])]));
/** A step that's as it was keeps its id, and any other has a new one: an app is told which of its steps were done by their ids, and one that somebody changed isn't one of those. */
const renamed = (was: Step[], now: Step[], theirs: boolean) => now.map((s) => { const o = was.find((x) => x.id === s.id); return o ? does(o) === does(s) ? s : { ...s, id: newId('stp') } : theirs ? { ...s, id: newId('stp') } : s; });

/** Whether all it does is add things. A yes in the app itself is for nothing else: what's there already is changed by a yes in InFlite. */
const isNew = (row: { steps: string }) => (JSON.parse(row.steps) as Step[]).every((s) => s.do === 'create');

export const plans: Pick<Core, 'titles' | 'plans.make' | 'plans.list' | 'plans.approve' | 'plans.undo' | 'plans.dismiss' | 'plans.one' | 'plans.yes' | 'plans.shown' | 'plans.no' | 'plans.waiting' | 'plans.back'> = {
  async 'plans.make'(c) {
    const db = c.env.DB, p = c.body, app = isApp(c.actor), old = p.instead ? app ? await itsOwn(c, p.instead) : await one(c, p.instead) : null;
    /** The newest that took its place, for the app whose it is. */
    const newest = async (from: PlanRow): Promise<{ plan: Plan }> => { const h = await heard(c, from.id); if (h.now.theirs) throw new Refused('changed_elsewhere', `${c.actor.name} has changed that one in InFlite, so it’s theirs to answer now.`); return { plan: await forApp(c, h) }; };
    const answered = (r: PlanRow) => { throw r.state === 'proposed' ? new Refused('cannot', 'That plan is over a week old. Ask again.') : new Refused('already_done', r.state === 'dismissed' ? 'That plan was dismissed.' : 'That plan has been done already.'); };
    if (app && old?.next) return newest(old); if (old && !old.next && (old.state !== 'proposed' || old.created < +c.now - WAITS)) answered(old);
    // (an app asks again when a connection drops. What it asked for may have been done by then, so this comes before anything's checked. What a person made of it is still what the app asked for)
    const same = app ? await hashText(JSON.stringify([p.title, p.steps.map(({ id: _, ...s }) => timeless(c, s, p.title))])) : old?.same ?? null, again = app && !old ? await db.prepare(lately(1)).bind(c.actor.account, c.actor.access, same, +c.now - AGAIN).first<string>('id') : null;
    const had = async (id: string) => { const r = await db.prepare('SELECT * FROM plans WHERE id = ?1').bind(id).first<PlanRow>(), first = r!.theirs ? await db.prepare('SELECT * FROM plans WHERE account = ?1 AND app = ?2 AND same = ?3 AND theirs IS NULL ORDER BY rowid DESC LIMIT 1').bind(r!.account, r!.app, r!.same).first<PlanRow>() : r; return first && await inSight(c, first) ? { plan: await forApp(c, await heard(c, first.id)) } : null; };
    const before = again ? await had(again) : null; if (before) return before;
    if (!old && (await db.prepare("SELECT count(*) AS n FROM plans WHERE account = ?1 AND app IS ?3 AND state = 'proposed' AND created > ?2").bind(c.mine, +c.now - WAITS, app ? c.actor.access : null).first<number>('n') ?? 0) >= MOST) throw new Refused('cannot', 'Too many plans are waiting already. Approve or dismiss some first.');
    // (one an app put forward is still the app's after someone's changed a part of it, and is said again from what it does now)
    const fine = await checked(c, p.steps), steps = app ? numbered(fine, old ? JSON.parse(old.steps) as Step[] : []) : fine, its = app || !!p.said || steps.some((s) => s.said) || old?.by === 'app', called = p.said ?? old?.said ?? undefined;
    const said = its ? await told(c, app ? { title: p.title, steps: steps.map(({ said: _, ...s }) => s) } : { title: p.title, said: called, steps }) : { title: p.title, steps };
    const next: New = { ...said, asked: app && p.asked ? plainly(p.asked, 500) : p.asked, by: its ? 'app' : 'ask', app: old ? old.app : app ? c.actor.access : null, app_name: old ? old.app_name : app ? c.actor.app?.slice(0, 80) : null, same, theirs: !!old && !app, run: await runOf(c, old) };
    // (to a person it's never answered with something else that took its place: only with the same from them, sent again because its answer was lost)
    const hers = async (from: PlanRow): Promise<{ plan: Plan }> => { const r = (await line(c, from)).at(-1)!, what = (title: string, called: string | null | undefined, all: Step[]) => JSON.stringify([title.slice(0, 200), called ?? null, all.map((s) => [s.say, does(s)])]); if (!r.theirs || what(r.title, r.said, JSON.parse(r.steps) as Step[]) !== what(next.title, next.said, next.steps)) throw new Refused('changed_elsewhere', CHANGED); return { plan: (await described(c, [r]))[0]! }; };
    if (old?.next) return hers(old);
    if (old) { const row = await replace(c, old, { ...next, steps: renamed(JSON.parse(old.steps) as Step[], next.steps, !app) }); if (!row) { const r = await one(c, old.id); if (r.next) return app ? newest(r) : hers(r); answered(r); } c.status(201); return app ? newest(row!) : { plan: (await described(c, [row!]))[0]! }; }
    const row = await add(c, next); if (row) { c.status(201); const { from: _, run: _run, mark, ...plan } = (await described(c, [row]))[0]!; return { plan: app ? plan : { ...plan, mark } }; }
    const id = await db.prepare(lately(1)).bind(c.actor.account, c.actor.access, same, +c.now - AGAIN).first<string>('id'), other = id ? await had(id) : null; if (!other) throw new Refused('busy', undefined, { retry: 1 }); return other;
  },
  async 'plans.list'(c) {
    const { results } = await c.env.DB.prepare(`SELECT * FROM (SELECT * FROM plans WHERE id IN (SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY app ORDER BY created DESC) AS nth FROM plans WHERE account = ?1 AND state = 'proposed' AND created > ?2) WHERE nth <= ${MOST}) ORDER BY created DESC) UNION ALL SELECT * FROM (SELECT * FROM plans WHERE account = ?1 AND state IN ('done', 'part-done', 'undone') ORDER BY updated DESC LIMIT 10)`).bind(c.mine, +c.now - WAITS).all<PlanRow>();
    // (and every vote that was put to people lately, as the app's own link to one is to here)
    const { results: votes } = await c.env.DB.prepare("SELECT * FROM plans WHERE account = ?1 AND state = 'done' AND app IS NOT NULL AND json_extract(results, '$[0].item') IN (SELECT item FROM asks WHERE account = ?1 AND at > ?2) ORDER BY updated DESC").bind(c.mine, +c.now - ASKS).all<PlanRow>(); results.push(...votes.filter((v) => !results.some((r) => r.id === v.id)));
    return { plans: (await described(c, results)).filter((p) => p.state !== 'expired') };
  },
  async 'plans.approve'(c) {
    session(c.actor); const row = await one(c, c.params.id), mark = c.body?.mark; if (mark !== undefined && mark !== await markOf(row)) throw new Refused('changed_elsewhere', CHANGED); await carry(c, row, c.body?.steps, null); const now = await one(c, row.id);
    // (each of these makes it one more, so any number is only ever said once)
    const yeses = now.own ? await c.env.DB.prepare('SELECT count(*) AS n FROM plans WHERE account = ?1 AND app = ?2 AND own = 1 AND once IS NULL').bind(now.account, now.app).first<number>('n') : null; 
    const chat = now.own && now.chat && await c.env.DB.prepare('SELECT count(*) AS n FROM plans WHERE account = ?1 AND app = ?2 AND own = 1 AND chat = 1 AND once IS NULL').bind(now.account, now.app).first<number>('n') === 1; return { plan: (await described(c, [now]))[0]!, ...(yeses ? { yeses } : {}), ...(chat ? { chat: true as const } : {}) };
  },
  async 'plans.undo'(c) { session(c.actor); const row = await one(c, c.params.id); await unwind(c, row); return { plan: (await described(c, [await one(c, row.id)]))[0]! }; },
  async 'plans.dismiss'(c) { const row = await one(c, c.params.id); await dismissed(c, row.id); return { ok: true }; },
  /** For someone looking back over what an app has done: a thing that's gone, or isn't theirs to see, isn't in the answer. */
  async 'titles'(c) {
    const db = c.env.DB, me = c.actor.account, spaces = await visible(db, c.actor), its = JSON.stringify(spaces), { results: items } = await db.prepare('SELECT id, title, sealed FROM items WHERE id IN (SELECT value FROM json_each(?1)) AND deleted IS NULL AND space IN (SELECT value FROM json_each(?2)) UNION ALL SELECT account, min(name), 0 FROM members WHERE account IN (SELECT value FROM json_each(?1)) AND space IN (SELECT value FROM json_each(?2)) GROUP BY account').bind(JSON.stringify(c.body.items), its).all<{ id: string; title: string; sealed: number }>();
    const { results: all } = await db.prepare(`WITH RECURSIVE w (top, id) AS (SELECT id, id FROM plans WHERE account = ?2 AND id IN (SELECT value FROM json_each(?1)) UNION ALL SELECT w.top, p.next FROM w JOIN plans p ON p.id = w.id WHERE p.next IS NOT NULL) SELECT w.top, p.id, p.title, p.steps, p.state, p.withdrawn, p.created, ${undone('p')} AS back FROM w JOIN plans p ON p.id = w.id AND p.next IS NULL AND p.account = ?2`).bind(JSON.stringify(c.body.plans), me).all<Pick<PlanRow, 'id' | 'title' | 'steps' | 'state' | 'created' | 'withdrawn'> & { top: string; back: number }>();
    // (what a change is called has the names of things in it, as they were. Where one of those is somewhere they've left, or isn't to be found, it isn't said)
    const steps = new Map(all.map((p) => [p.id, JSON.parse(p.steps) as Step[]])), had = await findAll(db, [...steps.values()].flat().flatMap((s) => s.target ?? [])), theirs = (space?: string) => space === undefined || spaces.includes(spaceOf(c.actor, space));
    const open = (of: Step[]) => of.every((s) => theirs(s.item?.space) && theirs(s.patch?.space) && (!s.target || of.some((x) => x.item?.id === s.target) || had.has(s.target) && theirs(had.get(s.target)!.space)));
    return { items: items.map((i) => ({ id: i.id, title: i.sealed ? 'a sealed note' : i.title || 'Untitled' })), plans: all.map((p) => ({ id: p.top, now: p.id, title: open(steps.get(p.id)!) ? p.title : '', state: p.back ? 'undone' : p.state === 'proposed' && p.created < +c.now - WAITS ? 'expired' : p.state, ...(p.withdrawn ? { withdrawn: true as const } : {}) })) };
  },
  async 'plans.one'(c) { return seen(c, c.params.id); },
  async 'plans.yes'(c) {
    const { id, steps, how } = c.body, row = await itsOwn(c, id); if (row.next) throw new Refused('changed_elsewhere', CHANGED);
    // (the front door looks at this first, and at whether it can read Mail, which isn't known here)
    if (how === 'once' && (c.actor.acts !== 'own' || c.actor.held)) throw new Refused('not_allowed', `${c.actor.name} hasn’t said it may do anything at once.`);
    if (row.state === 'proposed' && row.created >= +c.now - WAITS) {
      const all = JSON.parse(row.steps) as Step[], chosen = all.filter((s) => !steps || steps.includes(s.id));
      // (what's put to other people is only ever for a yes in InFlite. A form or a card counts only where that's how it was put to them. When none of it was chosen, `carry` says so and does nothing)
      const may = await anyAsked(c, all) ? false : how === 'card' ? row.shown === 'card' && (!chosen.length || !await notByCard(c, row, chosen)) : (how !== 'form' || c.actor.acts === 'chat' && c.actor.known === true && !c.actor.held && row.shown === 'form' && isNew(row) && saidWhole(row)) && await allOwn(c, all);
      if (may) try { await carry(asPerson(c), row, steps, how === 'once' ? 1 : 2); } catch (e) { if (!(e instanceof Refused) || e.code !== 'already_done') throw e; }
    }
    return seen(c, id);
  },
  /** One statement keeps it, so that the same asked for twice at one moment is put to them once. */
  async 'plans.shown'(c) {
    const { id, how, chat } = c.body, row = await itsOwn(c, id); if (chat && isNew(row)) await c.env.DB.prepare("UPDATE plans SET chat = 1 WHERE id = ?1 AND state = 'proposed'").bind(row.id).run();
    if (!how) return { first: false }; return { first: !!await c.env.DB.prepare("UPDATE plans SET shown = ?2 WHERE id = ?1 AND shown IS NULL AND state = 'proposed' AND next IS NULL AND created > ?3 RETURNING id").bind(row.id, how, +c.now - WAITS).first() };
  },
  async 'plans.no'(c) {
    const row = await itsOwn(c, c.body.id); if (!c.body.withdraw) { await dismissed(c, row.id); return seen(c, row.id); }
    // (the newest in its place, so that nothing it's taken back is still there to be said yes to. One its person has changed is theirs by now, and what a finished job left is theirs to keep or not)
    const { now } = await heard(c, row.id); if (now.theirs) throw new Refused('changed_elsewhere', `${c.actor.name} has changed that one in InFlite, so it’s theirs to answer now.`); if (now.state === 'proposed') { await runOf(c, now); await dismissed(c, now.id, true); } return seen(c, row.id);
  },
  async 'plans.waiting'(c) {
    const { results } = await c.env.DB.prepare(`SELECT * FROM plans WHERE account = ?1 AND app = ?2 AND state = 'proposed' AND next IS NULL AND theirs IS NULL AND created > ?3 ORDER BY created DESC, rowid DESC LIMIT ${MOST}`).bind(c.actor.account, c.actor.access, +c.now - WAITS).all<PlanRow>(), can = await Promise.all(results.map((r) => inSight(c, r)));
    return { changes: results.filter((_, i) => can[i]).map((r) => ({ id: r.id, title: r.title, steps: (JSON.parse(r.steps) as Step[]).map((s) => s.say), asked: iso(r.created) })) };
  },
  async 'plans.back'(c) {
    const h = await heard(c, (await itsOwn(c, c.body.id)).id), { now } = h; if (h.state === 'undone') return seen(c, c.body.id);
    if (!now.once) throw new Refused('not_allowed', `${c.actor.name} said yes to that in InFlite, so only they can undo it, there.`);
    // (what it could do unasked when it did this, it may not be let do now: then it takes back only what it added)
    if (!cardMay((JSON.parse(now.steps) as Step[]).filter((s) => h.did.includes(s.id)), c.actor.acts)) throw new Refused('not_allowed', `Only ${c.actor.name} can undo that, in InFlite.`);
    if (await c.env.DB.prepare(`SELECT ${inJob('?1', '?2', '?3')} AS x`).bind(c.actor.access, c.actor.account, +c.now).first<number>('x')) throw new Refused('cannot', `You’re doing a job, or have only just finished one, so nothing’s changed. ${c.actor.name} can undo it in InFlite.`);
    await unwind(asPerson(c), now, { by: 'token', ...(now.app_name ? { app: now.app_name } : {}) }); return seen(c, c.body.id);
  },
};

/* ---- for a plan whose times InFlite chose (./wishes.ts) ---- */
export { AGAIN, CHANGED, MOST, WAITS, add, allOwn, asPerson, carry, described, forApp, heard, isApp, itsOwn, lately, line, one, renamed, replace, seen, told, type New, type PlanRow };
