// What an assistant adds and changes things with. Each tool writes a plan and nothing more, so all of it is checked, told and
// undone the one way. InFlite then does it at once, if it's theirs alone and they've said it may, or it waits for their yes.
import { Asked, Day, Instant, Plan as PlanOut, Refused, TimeOffer, may, mayActNow, type AnswerOf, type Actor, type Item, type NewItem, type Scope } from '@inflite/contract';
import { z } from 'zod';
import { asItself, asSystem, perform, send } from './calls.ts';
import type { World } from './env.ts';
import { counted, gate, limitTo } from './guard.ts';
import type { ClientCapabilities } from './mcp-now.ts';
import { withJob } from './jobs.ts';
import { GoalAsked, RaceAsked, goal, race } from './aims.ts';
import { Ground, HowItWent, Sessions, ground, howItWent, sessions } from './trains.ts';
import { Keep, kept, onto } from './ways.ts';
type Plan = z.infer<typeof PlanOut>; type Seen = AnswerOf<'plans.one'>; type Step = Plan['steps'][number]; type Draft = Omit<Step, 'item'> & { item?: NewItem };

export const Outcome = z.object({
  state: z.enum(['done', 'waiting', 'declined', 'undone', 'part-done', 'expired']), change: z.string().describe('its id, for check_change and undo_change'), say: z.string().describe('what happened, to tell them'),
  item: z.string().optional().describe('the thing it added or changed'), page: z.url().optional().describe('where the route it kept is, with its GPX file: give them this'), open: z.url().optional().describe('where they answer it, in InFlite: give them this'),
  vote: Asked.optional().describe('for a vote you put to people: how many of the others can come to each time. InFlite never says who. `changed`: it isn’t what you wrote any more, and there’s no more to hear of it'),
});
export type Outcome = z.infer<typeof Outcome>;
/** And of a plan whose times InFlite chose, which are checked again as it's kept. */
const Kept = Outcome.extend({ rest: PlanOut.optional().describe('a new plan of what didn’t fit any more, at new times. It waits'), offers: z.array(TimeOffer).optional().describe('what didn’t fit any more, and the times it could have') });
interface Tool { title: string; say: string; input: z.ZodType; scope: Scope | readonly Scope[]; /** and this one as well */ too?: Scope; steps?: (a: Actor, input: never, was: Item | undefined, w: World) => Draft[] | Promise<Draft[]>; destroys: boolean; /** what it answers with, when that's more than an outcome */ output?: z.ZodType }

/* ---- what each takes ---- */
const title = z.string().trim().min(1).max(500), notes = z.string().max(20000), where = z.string().max(300), id = z.string().min(1).max(120), change = z.string().min(1).max(120).describe('`change`, from the answer when it was asked for'), starts = Instant.describe('with its offset, as 2027-01-05T12:00:00+00:00'), version = z.int().min(1).describe('the `version` it had when you read it');
const space = z.string().trim().min(1).max(80).optional().describe('a shared space, by its name or its id. Leave it out for their own'), due = z.union([Day, Instant]).describe('a day, or a time with its offset');
type AddEvent = { title: string; starts?: string; day?: string; ends?: string; until?: string; where?: string; notes?: string; space?: string };
type AddTask = { title: string; due?: string; notes?: string; space?: string }; type AddNote = { title: string; text: string; space?: string };
type AskPeople = { title: string; times: { start: string; end?: string }[]; who?: string[] };
type Change = { id: string; version: number; title?: string; starts?: string; ends?: string; day?: string; due?: string; where?: string; notes?: string; done?: boolean; route?: string };

const wrong = (message: string, field: string): never => { throw new Refused('bad_request', message, { field }); };
/** (InFlite writes what each step does. There's nothing here that the app said of it, so nothing's passed on as its words) */
const step = (does: Omit<Draft, 'id' | 'say'>): Draft[] => [{ id: '1', say: '', ...does }];
/** Without what wasn't said, so that the same asked for twice is the same. */
const only = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]: Exclude<T[K], undefined> };

/* ---- a note's words ---- */
const escaped = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Plain writing as a note keeps it, a line to a paragraph. */
export const paper = (text: string) => text.replace(/\r\n?/g, '\n').trim().split('\n').map((l) => l.trim() ? `<p>${escaped(l.trim())}</p>` : '<p><br></p>').join('');
const TAG = /<\/?(?:p|div|br|ul|ol|li|h[1-3]|blockquote|pre|b|strong|i|em|u|s|a|code)\b[^>]*>/i, words = (html: string) => html.replace(/<\/?(?:p|div|br|ul|ol|li|h[1-3]|blockquote|pre)\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, k: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': '’' })[k] ?? '').replace(/\s+/g, ' ').trim();
/** A note with these words in place of its own. Where all it said is still there and first, what's new goes on the end and the rest is left as it was made, which takes nothing away. */
export function rewritten(body: string, text: string): string {
  if (body.includes('<') && text.startsWith(body)) { const more = text.slice(body.length); return !more.trim() ? body : body + (TAG.test(more) ? more : paper(more)); }
  // (how much space there is between two words is nothing, and whether there is any isn't)
  const had = words(body), first = new RegExp(`^\\s*${had.split(' ').map((w) => w.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).join('\\s+')}`).exec(text), more = text.slice(first?.[0].length ?? 0); if (first && (!more || !had || /^\s/.test(more))) return more.trim() ? body + paper(more) : body;
  return body.includes('<') && TAG.test(text) ? text : paper(text);
}

/* ---- changing ---- */
/** What may be said of each sort of thing here. Everything has a name. */
const HAS: Partial<Record<Item['type'], readonly string[]>> = { event: ['starts', 'ends', 'day', 'where', 'notes'], task: ['due', 'notes', 'done'], document: ['notes'], activity: ['starts', 'notes', 'route'], trip: ['notes'], person: ['notes'] };
async function changed(a: Actor, i: Change, was: Item | undefined, w: World): Promise<Draft[]> {
  const { id: target, version, title, ...rest } = i, said = only(rest) as Record<string, unknown>, may = HAS[was!.type] ?? [], not = Object.keys(said).find((k) => !may.includes(k)); if (not) wrong('That isn’t something it has.', not);
  if (title === undefined && !Object.keys(said).length) wrong('Say what to change.', 'title'); if (i.starts !== undefined && i.day !== undefined) wrong('Give a time or a day, and not both.', 'day');
  if (was!.type === 'document' && i.notes !== undefined && was!.data.kind !== 'note') wrong('Only a note has words to change.', 'notes');
  // (a session with only a day is as long as it's meant to be, once it has a time)
  const first = was!.type === 'activity' && i.starts && !was!.starts && was!.data.minutes ? new Date(Date.parse(i.starts) + was!.data.minutes * 60e3).toISOString() : undefined;
  // (whether it's one of theirs is for core to say: a route's never read from here, as it says where they go)
  const on = i.route === undefined ? null : (await onto(w, a, was!.id, i.route, 'route', was)).patch!;
  const data = was!.type === 'document' ? { ...(i.notes === undefined ? {} : { body: rewritten(was!.data.body ?? '', i.notes) }) } : only({ due: i.due, location: i.where, notes: i.notes, done: i.done === undefined ? undefined : i.done ? new Date().toISOString() : null, route: i.route });
  return step({ do: 'change', target, patch: { version, ...only({ title, starts: i.starts, ends: i.ends ?? first, allDay: i.day, links: on?.links }), ...(Object.keys(data).length ? { data } : {}) } });
}

/** A vote, with nobody to ask yet. Who it's for is only passed on, for the page where they choose: nothing that's answered goes by it. */
function asked(_a: Actor, i: AskPeople): Draft[] {
  const at = i.times.map((t) => Date.parse(t.start)); if (at.some((t) => t <= Date.now())) wrong('One of those times has gone.', 'times'); if (new Set(at).size !== at.length) wrong('Two of those times are the same.', 'times'); if (i.times.some((t, n) => t.end !== undefined && Date.parse(t.end) <= at[n]!)) wrong('One of those ends before it starts.', 'times');
  return step({ do: 'create', item: { type: 'event', title: i.title, data: { poll: { options: i.times.map((t, n) => ({ id: String(n + 1), starts: t.start, ...only({ ends: t.end }) })) } } }, ...(i.who?.length ? { args: { who: i.who } } : {}) });
}

const Waiting = z.object({ changes: z.array(z.object({ change: z.string().describe('its id, for check_change, withdraw_change and `instead`'), title: z.string(), steps: z.array(z.string()).describe('what it would do'), asked: z.string().describe('when you put it forward. One waits a week'), open: z.url().describe('where they answer it, in InFlite') })) });

export const assist: Record<string, Tool> = {
  add_event: {
    title: 'Add an event', say: 'Add something to their calendar: at a time, or all day', scope: 'plans:write', destroys: false,
    input: z.strictObject({ title, starts: starts.optional(), day: Day.optional().describe('for something that’s on all day, in place of `starts`'), ends: Instant.optional(), until: Day.optional().describe('with `day`: the last day of it'), where: where.optional(), notes: notes.optional(), space }),
    steps: (_a, i: AddEvent) => {
      if ((i.starts === undefined) === (i.day === undefined)) wrong('Give the time it starts, or the day it’s on, and not both.', 'starts'); if (i.ends !== undefined && !i.starts) wrong('Something that’s on all day has `until`, and no time it ends.', 'ends'); if (i.until !== undefined && !i.day) wrong('`until` is the last day of something that’s on all day.', 'until');
      return step({ do: 'create', item: { type: 'event', title: i.title, ...only({ space: i.space, starts: i.starts, ends: i.ends, allDay: i.day, allDayUntil: i.until }), data: only({ location: i.where, notes: i.notes }) } });
    },
  },
  add_task: {
    title: 'Add a to-do', say: 'Add something for them to do', scope: 'plans:write', destroys: false, input: z.strictObject({ title, due: due.optional(), notes: notes.optional(), space }),
    steps: (_a, i: AddTask) => step({ do: 'create', item: { type: 'task', title: i.title, ...only({ space: i.space }), data: only({ due: i.due, notes: i.notes }) } }),
  },
  add_note: {
    title: 'Write a note', say: 'Write them a note, in plain text', scope: 'plans:write', destroys: false, input: z.strictObject({ title, text: z.string().max(100000), space }),
    steps: (_a, i: AddNote) => step({ do: 'create', item: { type: 'document', title: i.title, ...only({ space: i.space }), data: { kind: 'note', body: paper(i.text) } } }),
  },
  add_route: {
    title: 'Keep a route', say: 'Keep one of the ways plan_route found, asked for the same way, and plan a ride on it if they’ve said when, or put it on a ride that’s planned already. Once they say yes it’s in their routes, with a GPX file to send to a bike computer', scope: 'plans:write', too: 'rides:read', destroys: false, input: Keep,
    steps: async (a, i: z.infer<typeof Keep>, _was, w) => (await kept(w, a, i)).map((s) => ({ ...s, say: '' })),
  },
  set_sessions: {
    title: 'Set training sessions', say: 'Put sessions in their training plan: one InFlite has, or one you’ve written, with its intervals and how hard each is. One session takes the place of another of that sport that’s still to do that day, so this is how to replace or change one. Send all of a week’s together. It always waits for them to say yes', scope: 'plans:write', too: 'rides:read', destroys: false, input: Sessions,
    steps: (_a, i: z.infer<typeof Sessions>) => sessions(i),
  },
  how_it_went: { title: 'Say how a session went', say: 'Say how a session of theirs went, from what they’ve told you: done, cut short or skipped, why, and how hard it felt. Their plan goes by it. It always waits for them to say yes', scope: 'plans:write', too: 'rides:read', destroys: false, input: HowItWent, steps: (_a, i: z.infer<typeof HowItWent>) => howItWent(i) },
  change_training: { title: 'Change what training goes by', say: 'Change their FTP, weight or heart rates from today, or what their plan goes by: how long they have on each day, what it leans towards and how much they train. Read what they are first, with read_fitness. It always waits for them to say yes', scope: 'plans:write', too: 'rides:read', destroys: false, input: Ground, steps: (a, i: z.infer<typeof Ground>, _was, w) => ground(w, a, i) },
  change_goal: { title: 'Set or change a goal', say: 'Set something for them to work towards, change it, or let it go: how far, how long, how often or how much climbing in a week, month or year or by a day, or an FTP to reach. read_fitness has their goals and how each is going. Never choose one for them: ask. It always waits for them to say yes', scope: 'plans:write', too: 'rides:read', destroys: true, input: GoalAsked, steps: (a, i: z.infer<typeof GoalAsked>, _was, w) => goal(w, a, i) },
  change_race: { title: 'Add or change a race', say: 'Put a race or an event in their races and their diary, change it, or take it away. Their training plan is made again round it. list_races has the ones that are there. It always waits for them to say yes', scope: 'plans:write', too: 'rides:read', destroys: true, input: RaceAsked, steps: (a, i: z.infer<typeof RaceAsked>, _was, w) => race(w, a, i) },
  change_item: {
    title: 'Change something', say: 'Change what something’s called, when or where it is, its notes, whether it’s done, or a planned ride’s route. Read it first. For a note, `notes` is all of its words: put more on the end and nothing’s taken away', scope: 'plans:write', destroys: true,
    input: z.strictObject({ id, version, title: title.optional(), starts: starts.optional(), ends: Instant.optional(), day: Day.optional().describe('to be on all day, in place of a time'), due: due.optional(), where: where.optional(), notes: z.string().max(100000).optional(), done: z.boolean().optional(), route: id.optional().describe('for a ride that’s planned: the route to go by, from list_routes') }), steps: changed,
  },
  remove_item: { title: 'Remove something', say: 'Remove one thing. It always waits for them to say yes', scope: 'plans:write', destroys: true, input: z.strictObject({ id, version }), steps: (_a, i: { id: string; version: number }) => step({ do: 'remove', target: i.id, args: { version: i.version } }) },
  draft_message: {
    title: 'Draft a message', say: 'Write an email or a chat message for them. It waits in InFlite as a draft, and only they can send it', scope: 'plans:write', destroys: false,
    input: z.strictObject({ to: z.array(z.string().trim().min(1).max(320)).min(1).max(20), subject: z.string().max(500).optional(), text: z.string().min(1).max(20000), via: z.enum(['mail', 'chat']) }), steps: (_a, i: { to: string[]; subject?: string; text: string; via: 'mail' | 'chat' }) => step({ do: 'draft', draft: { to: i.to, ...only({ subject: i.subject }), text: i.text, via: i.via } }),
  },
  ask_people: {
    title: 'Ask people which times suit', say: 'Put a vote on two to eight times to people they share a space with. It always waits: they choose who’s asked, in InFlite, and nobody’s asked until then. check_change has how many can come to each, and never who', scope: 'plans:write', destroys: false,
    input: z.strictObject({ title, times: z.array(z.strictObject({ start: starts, end: Instant.optional() })).min(2).max(8), who: z.array(z.string().trim().min(1).max(80)).max(20).optional().describe('the names of whoever it’s for, so that they’re quicker to choose. You won’t be told whether InFlite knows them') }), steps: asked,
  },
  settle_vote: {
    title: 'Settle a vote', say: 'Settle a vote you put to people on one of its times, which puts it in everyone’s day. It always waits for them to say yes', scope: 'plans:write', destroys: false,
    input: z.strictObject({ change, option: z.string().min(1).max(40).describe('`option`, from `vote.times`') }), steps: (_a, i: { change: string; option: string }) => { if (!i.change.startsWith('pln_')) throw new Refused('not_found', 'That plan isn’t here any more.'); return step({ do: 'settle', target: i.change, args: { option: i.option } }); },
  },
  keep_plan: {
    title: 'Keep a plan', say: 'Do a plan from plan_times, or some of its steps, once they’ve said yes to you. Its times are checked again first: what still fits is done, and the rest comes back as a new plan', scope: 'plans:write', destroys: false, output: Kept,
    input: z.strictObject({ plan: z.string().min(1).max(120).describe('its id'), steps: z.array(z.string().min(1).max(40)).min(1).max(20).optional().describe('only these') }),
  },
  check_change: { title: 'See what came of a change', say: 'Whether a change you put forward has been approved, and what was done', scope: 'plans:write', destroys: false, input: z.strictObject({ change }) },
  list_changes: { title: 'See what’s waiting', say: 'Every change you put forward that still waits for their yes, newest first. One they’ve changed themselves is theirs by then, and isn’t here', scope: 'plans:write', destroys: false, input: z.strictObject({}), output: Waiting },
  withdraw_change: { title: 'Take back a change', say: 'Take back a change you put forward that’s still waiting, when it’s wrong or isn’t wanted any more. To put another in its place, give the new one `instead` and don’t take it back first', scope: 'plans:write', destroys: false, input: z.strictObject({ change }) },
  undo_change: { title: 'Undo a change', say: 'Put back something you did at once. What they approved themselves, only they can undo', scope: 'plans:write', destroys: true, input: z.strictObject({ change }) },
};

// (any of them can take the place of one that's waiting, so that there are never two to choose from when only one's meant)
for (const t of Object.values(assist)) if (t.steps) t.input = (t.input as z.ZodObject).extend({ instead: change.optional().describe('a change of yours that’s waiting, for this to take the place of') });

/* ---- what came of it ---- */
const STATE = { proposed: 'waiting', done: 'done', 'part-done': 'part-done', undone: 'undone', dismissed: 'declined', expired: 'expired' } as const satisfies Record<Seen['state'], Outcome['state']>;
const isAsk = (s: Step[]) => s.length === 1 && s[0]!.do === 'create' && s[0]!.item?.type === 'event' && !!s[0]!.item.data.poll;
export const openOf = (w: World, change: string) => `${w.own}/ask/plan/${change}`;
/** What an app is told of its own change, in InFlite's words. If its person changed it since, that's how it stands and no more: `plan` isn't there. */
export function outcome(w: World, a: Actor, change: string, s: Pick<Seen, 'state' | 'withdrawn' | 'once' | 'did' | 'back' | 'heed' | 'plan' | 'vote'>): Outcome {
  const back = s.back ?? [], state = back.length && s.state === 'done' ? 'part-done' : STATE[s.state], steps = s.plan?.steps ?? [], results = s.plan?.results ?? [], did = steps.filter((x) => s.did.includes(x.id)), items = results.flatMap((r) => r.ok && r.item && !back.includes(r.step) ? [r.item] : []), told = did.map((x) => x.say).join(' '), drafts = did.length > 0 && did.every((x) => x.do === 'draft'), who = a.name, way = results.find((r) => r.ok && r.item && !back.includes(r.step) && steps.some((x) => x.id === r.step && x.do === 'create' && x.item?.type === 'document' && x.item.data.kind === 'route'))?.item;
  const not = results.filter((r) => !r.ok).map((r) => `${steps.find((x) => x.id === r.step)?.say ?? 'One step'} ${r.message ?? 'It couldn’t be done.'}`).join(' ');
  // (once some of it's been put back: which, and what of the rest wasn't, and why)
  const left = did.filter((x) => !back.includes(x.id) && x.do !== 'draft').map((x) => `${x.say} ${/^Not put back\. (.*)$/s.exec(results.find((r) => r.step === x.id)?.message ?? '')?.[1] ?? ''}`.trim()).join(' '), were = did.filter((x) => back.includes(x.id)).map((x) => x.say).join(' ');
  const say = back.length ? `Part of it has been put back.${were ? ` This has: ${were}` : ''}${left ? ` This hasn’t: ${left}` : ''}${not ? ` This was never done: ${not}` : ''}` : state === 'waiting' && isAsk(steps) && !not ? `Nobody’s been asked yet. ${who} chooses who, and says yes, in InFlite.` : state === 'waiting' ? `${who} has to say yes to this in InFlite, so nothing’s changed yet.${not ? ` It was tried, and couldn’t be done: ${not}` : ''}` : s.withdrawn ? 'You took this back, so nothing was done.' : state === 'declined' ? `${who} said no to this, so nothing was done.` : state === 'expired' ? 'It waited a week with no answer, so nothing was done. Ask again if it’s still wanted.' : state === 'undone' ? 'It’s been put back as it was.'
    : state === 'part-done' ? `Part of it was done.${told ? ` ${told}` : ''}${not ? ` This wasn’t: ${not}` : ''}` : drafts ? `It’s ready for ${who} to read and send. Nothing’s been sent.` : `${s.once === 1 ? 'Done.' : `${who} said yes, and it’s done.`}${told ? ` ${told}` : ''}${s.once === 1 ? ' undo_change puts it back.' : ''}`;
  return { state, change, say: s.heed && may(a, 'day:read') ? `${say} ${s.heed}` : say, ...(items.length === 1 && state !== 'undone' && !s.vote ? { item: items[0] } : {}), ...(state !== 'undone' && way ? { page: `${w.own}/fitness/routes/${encodeURIComponent(way)}` } : {}), ...(state === 'waiting' ? { open: openOf(w, change) } : {}) };
}

/** The same, and for a vote that's been put to people, what's come of it. Where it is, and what's been made of it, is never said: only its page is given. */
export async function came(w: World, a: Actor, change: string, s: Pick<Seen, 'state' | 'withdrawn' | 'once' | 'did' | 'back' | 'heed' | 'plan' | 'vote'>): Promise<Outcome> {
  if (!s.vote) return outcome(w, a, change, s); const vote = await send(w, 'asks.of', asSystem(a), { params: { id: change } }), who = a.name, others = vote.of === 1 ? 'one other person has' : `${vote.of} others have`;
  const say = vote.state === 'changed' ? `${who} said yes, and it’s been changed since you wrote it. What it says now is only in InFlite.` : vote.state === 'gone' ? `${who} said yes, but it isn’t there any more.` : `${who} said yes, and ${others} been asked.${vote.state === 'settled' ? ' It’s been settled since.' : ''} \`vote\` has how many of them can come to each time. InFlite never says who.`;
  return { state: 'done', change, say, open: openOf(w, change), vote };
}

/** Whether they've said this one may do their own things at once, and it may just now (`mayActNow`): so whoever's asking has been through `withJob`. */
export const atOnce = (a: Actor) => mayActNow(a) && a.acts === 'own';
/** Whether they may say yes to it in the chat itself, by a form. InFlite has only the app's word that a person pressed anything, so it's for a few new things of their own and never for changing what's there, from an
 *  app that's known, that `mayActNow` lets, and that they've chosen this for. It's asked before the form's sent, and again from the start when it comes back: as the change and the app are then. */
export const byForm = (s: Pick<Seen, 'own' | 'whole' | 'plan'>, a: Actor, can: ClientCapabilities): boolean => s.own === true && s.whole === true && !!s.plan?.steps.every((x) => x.do === 'create') && mayActNow(a) && a.known === true && a.acts === 'chat' && !!can.elicitation?.form;
/** Puts a plan forward, and does it if it may be. What's theirs alone, and how much is too much, is core's to say: it looks at each thing as it is at that moment. */
export async function propose(w: World, who: Actor, body: unknown): Promise<{ out: Outcome; plan: Plan }> {
  // (a job it's doing makes this wait, and is what the plan's put with)
  const a = await withJob(w, who);
  const { plan } = await perform(w, 'plans.make', a, { params: {}, query: {}, body }) as { plan: Plan }, ask = { params: { id: plan.id } }; let s: Seen | undefined;
  if (plan.state !== 'proposed') s = await send(w, 'plans.one', asSystem(a), ask);
  else if (atOnce(a)) try { s = await send(w, 'plans.yes', asSystem(a), { body: { id: plan.id, how: 'once' } }); } catch (e) { if ((e as Refused).code !== 'changed_elsewhere') throw e; s = await send(w, 'plans.one', asSystem(a), ask); }
  // (whether it's at a time they keep clear is for core to say)
  else if (plan.steps.some((x) => x.item?.starts ?? x.patch?.starts ?? x.patch?.ends ?? x.args?.starts)) s = await send(w, 'plans.one', asSystem(a), ask);
  return { out: await came(w, a, plan.id, s ?? { state: plan.state, once: 0, did: [], plan }), plan: s?.plan ?? plan };
}
/** Keeps a plan InFlite found the times for. By itself an app does only what it may do at once. Anything else waits, as it would have. */
async function keep(w: World, a: Actor, { plan, steps }: { plan: string; steps?: string[] }): Promise<z.infer<typeof Kept>> {
  await limitTo(w.env, 'plans.make', counted(a), 30); if (!atOnce(a)) return outcome(w, a, plan, await send(w, 'plans.one', asSystem(a), { params: { id: plan } }));
  return keepIt(w, a, plan, steps, 'once');
}
/** `how`: whoever asks has seen to it that this may be done now, that way. Core sees to it as well. */
export async function keepIt(w: World, a: Actor, plan: string, steps: string[] | undefined, how: 'once' | 'card'): Promise<z.infer<typeof Kept>> {
  const { rest, offers, ...s } = await send(w, 'plans.keep', asItself(a), { body: { id: plan, ...(steps ? { steps } : {}), how } }), out = outcome(w, a, plan, s); if (!offers?.length) return out;
  const n = s.did.length, all = n + offers.length, whenOf = (o: { key: string }) => { const i = s.plan?.steps.find((x) => x.id === o.key)?.item; return i?.starts ?? (i?.data as { due?: string } | undefined)?.due; }, still = offers.filter((o) => o.times[0] && whenOf(o) === o.times[0].start).length, gone = offers.length - still, none = offers.filter((o) => !o.times.length).map((o) => `“${o.title}”`), more = rest ? ' `rest` has times for what’s left, and waits for a yes.' : '';
  const say = `${n ? `${n + still} of the ${all} fit, and ${still ? `${n} ${n === 1 ? 'is' : 'are'}` : n === 1 ? 'it’s' : 'they’re'} done.${still ? ` ${still === 1 ? 'One' : still} couldn’t be added just now.` : ''}${gone ? ` ${gone === 1 ? 'One doesn’t' : `${gone} don’t`} fit any more.` : ''}` : 'None of it fits any more, so nothing’s been added.'}${more}${none.length ? ` There’s no time now for ${new Intl.ListFormat('en-GB').format(none)}.` : ''}${n ? ' undo_change puts back what was done.' : ''}`;
  return { ...out, say, offers, ...(rest ? { rest, open: openOf(w, rest.id) } : {}) };
}
/** The id of a space they've let it into, by that or by its name. What else there is, it isn't told. */
async function spaceOf(w: World, a: Actor, said: string): Promise<string> {
  if (said === 'me') return said; const all = (await send(w, 'spaces.list', asSystem(a))).spaces, name = (s: string) => s.normalize('NFC').trim().toLowerCase(), one = all.find((s) => s.id === said), called = all.filter((s) => name(s.name) === name(said)); if (one) return one.id; if (called.length === 1) return called[0]!.id;
  const shared = all.filter((s) => s.id !== 'me'), list = new Intl.ListFormat('en-GB').format((called.length ? called : shared).map((s) => called.length ? `${s.name} (${s.id})` : s.name)); return wrong(called.length ? `There’s more than one called that. Give the id of the one you mean: ${list}.` : `There’s no space called that.${list ? ` There’s ${list}.` : ''} Leave it out for ${a.name}’s own things.`, 'space');
}
type Issue = z.core.$ZodIssue;
/** Where one of several ways of saying a thing was meant, what's wrong with that one: the way it's the right sort of thing for, and nearest to. */
function sharpest(i: Issue): Issue {
  if (i.code !== 'invalid_union') return i; const inside = i.errors.filter((all) => all.length && !(all[0]!.code === 'invalid_type' && !all[0]!.path.length)).sort((x, y) => x.length - y.length)[0]; if (!inside) return i;
  const x = sharpest(inside[0]!); return { ...x, path: [...i.path, ...x.path] } as Issue;
}
/** What a tool was given, or a refusal that says which part of it is wrong, and never what it held. */
export function taken(input: z.ZodType, args: Record<string, unknown>): unknown {
  const r = input.safeParse(args); if (r.success) return r.data; const i = sharpest(r.error.issues[0]!);
  throw i.code === 'unrecognized_keys' && !i.path.length ? new Refused('bad_request', `This takes only ${Object.keys((input as z.ZodObject).shape).join(', ')}.`) : new Refused('bad_request', i.code === 'custom' && !i.message.startsWith('Invalid') ? i.message : undefined, { field: i.path.map(String).join('.').slice(0, 100) || undefined });
}
/** Does what a tool of these was asked. `wrong`: it was refused, and the outcome says where the person can do it. */
export async function assisted(w: World, a: Actor, name: string, args: Record<string, unknown>): Promise<{ out: Outcome; wrong?: true } | { waiting: z.infer<typeof Waiting> }> {
  // (what's stopped, or was never allowed to put a change forward, does none of this: these have no route of their own to be held at)
  const t = assist[name]!; gate('plans.make', a); if (t.too && !may(a, t.too)) throw new Refused('not_allowed'); const said = taken(t.input, args);
  if (name === 'keep_plan') return { out: await keep(w, await withJob(w, a), said as { plan: string; steps?: string[] }) };
  if (name === 'list_changes') { await limitTo(w.env, 'plans.one', counted(a), 60); const { changes } = await send(w, 'plans.waiting', asSystem(a)); return { waiting: { changes: changes.map(({ id: of, ...c }) => ({ change: of, ...c, open: openOf(w, of) })) } }; }
  if (!t.steps) {
    const { change: of } = said as { change: string }; await limitTo(w.env, 'plans.one', counted(a), 60); let s = await send(w, 'plans.one', asSystem(a), { params: { id: of } }); const out = await came(w, a, of, s); if (name === 'check_change' || s.state === 'undone') return { out };
    const no = (say: string) => ({ out: { ...out, say, open: openOf(w, of) }, wrong: true as const });
    // (what's been answered since is only said)
    if (name === 'withdraw_change') { if (s.state === 'proposed') s = await send(w, 'plans.no', asSystem(a), { body: { id: of, withdraw: true } }); return { out: await came(w, a, of, s), ...(s.withdrawn ? {} : { wrong: true as const }) }; }
    if (s.state !== 'done' && s.state !== 'part-done') return no('That hasn’t been done, so there’s nothing to undo.');
    if (s.once !== 1 || !atOnce(await withJob(w, a))) return no(`Only ${a.name} can undo that, in InFlite. Nothing’s been changed.`);
    try { return { out: outcome(w, a, of, await send(w, 'plans.back', asSystem(a), { body: { id: of } })) }; } catch (e) { if (!(e instanceof Refused) || e.code !== 'cannot') throw e; return no(e.message); }
  }
  const { instead, ...input } = said as { id?: string; space?: string; instead?: string }, was = name === 'change_item' ? (await perform(w, 'items.get', a, { params: { id: input.id }, query: {}, body: undefined }) as { item: Item }).item : undefined; if (input.space !== undefined) input.space = await spaceOf(w, a, input.space);
  return { out: (await propose(w, a, { title: '', ...only({ instead }), steps: await t.steps(a, input as never, was, w) })).out };
}
