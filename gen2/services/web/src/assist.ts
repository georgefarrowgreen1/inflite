// What an assistant adds and changes things with. Each tool writes a plan and nothing more, so all of it is checked, told and
// undone the one way. InFlite then does it at once, if it's theirs alone and they've said it may, or it waits for their yes.
import { Asked, Day, Instant, Refused, may, type AnswerOf, type Actor, type Item, type NewItem, type Plan as PlanShape, type Scope } from '@inflite/contract';
import { z } from 'zod';
import { asSystem, perform, send } from './calls.ts';
import type { World } from './env.ts';
import { counted, gate, limitTo } from './guard.ts';
import type { ClientCapabilities } from './mcp-now.ts';
type Plan = z.infer<typeof PlanShape>; type Seen = AnswerOf<'plans.one'>; type Step = Plan['steps'][number]; type Draft = Omit<Step, 'item'> & { item?: NewItem };

export const Outcome = z.object({
  state: z.enum(['done', 'waiting', 'declined', 'undone', 'part-done', 'expired']), change: z.string().describe('its id, for check_change and undo_change'), say: z.string().describe('what happened, to tell them'),
  item: z.string().optional().describe('the thing it added or changed'), open: z.url().optional().describe('where they answer it, in InFlite: give them this'),
  vote: Asked.optional().describe('for a vote you put to people: how many of the others can come to each time. InFlite never says who. `changed`: it isn’t what you wrote any more, and there’s no more to hear of it'),
});
export type Outcome = z.infer<typeof Outcome>;
interface Tool { title: string; say: string; input: z.ZodType; scope: Scope | readonly Scope[]; steps?: (a: Actor, input: never, was?: Item) => Draft[]; destroys: boolean }

/* ---- what each takes ---- */
const title = z.string().trim().min(1).max(500), notes = z.string().max(20000), where = z.string().max(300), id = z.string().min(1).max(120), change = z.string().min(1).max(120).describe('`change`, from the answer when it was asked for'), starts = Instant.describe('with its offset, as 2027-01-05T12:00:00+00:00'), version = z.int().min(1).describe('the `version` it had when you read it');
const space = z.string().trim().min(1).max(80).optional().describe('a shared space, by its name or its id. Leave it out for their own'), due = z.union([Day, Instant]).describe('a day, or a time with its offset');
type AddEvent = { title: string; starts?: string; day?: string; ends?: string; until?: string; where?: string; notes?: string; space?: string };
type AddTask = { title: string; due?: string; notes?: string; space?: string }; type AddNote = { title: string; text: string; space?: string };
type AskPeople = { title: string; times: { start: string; end?: string }[]; who?: string[] };
type Change = { id: string; version: number; title?: string; starts?: string; ends?: string; day?: string; due?: string; where?: string; notes?: string; done?: boolean };

const wrong = (message: string, field: string): never => { throw new Refused('bad_request', message, { field }); };
/** (InFlite writes what each step does. There's nothing here that the app said of it, so nothing's passed on as its words) */
const step = (does: Omit<Draft, 'id' | 'say'>): Draft[] => [{ id: '1', say: '', ...does }];
/** Without what wasn't said, so that the same asked for twice is the same. */
const only = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]: Exclude<T[K], undefined> };

/* ---- a note's words ---- */
const escaped = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Plain writing as a note keeps it, a line to a paragraph. */
export const paper = (text: string) => text.replace(/\r\n?/g, '\n').trim().split('\n').map((l) => l.trim() ? `<p>${escaped(l.trim())}</p>` : '<p><br></p>').join('');
const TAG = /<\/?(?:p|div|br|ul|ol|li|h[1-3]|blockquote|pre|b|strong|i|em|u|s|a|code)\b[^>]*>/i, words = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, k: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': '’' })[k] ?? '').replace(/\s+/g, '');
/** A note with these words in place of its own. Where all it said is still there and first, what's new goes on the end and the rest is left as it was made, which takes nothing away. */
export function rewritten(body: string, text: string): string {
  if (body.includes('<') && text.startsWith(body)) { const more = text.slice(body.length); return !more.trim() ? body : body + (TAG.test(more) ? more : paper(more)); }
  const had = words(body); let at = 0, n = 0; for (; at < text.length && n < had.length; at++) { if (/\s/.test(text[at]!)) continue; if (text[at] !== had[n]) { n = -1; break; } n++; }
  const more = text.slice(at); if (n === had.length && (!more || !had || /^\s/.test(more))) return more.trim() ? body + paper(more) : body;
  return body.includes('<') && TAG.test(text) ? text : paper(text);
}

/* ---- changing ---- */
/** What may be said of each sort of thing here. Everything has a name. */
const HAS: Partial<Record<Item['type'], readonly string[]>> = { event: ['starts', 'ends', 'day', 'where', 'notes'], task: ['due', 'notes', 'done'], document: ['notes'], activity: ['starts', 'notes'], trip: ['notes'], person: ['notes'] };
function changed(_a: Actor, i: Change, was?: Item): Draft[] {
  const { id: target, version, title, ...rest } = i, said = only(rest) as Record<string, unknown>, may = HAS[was!.type] ?? [], not = Object.keys(said).find((k) => !may.includes(k)); if (not) wrong('That isn’t something it has.', not);
  if (title === undefined && !Object.keys(said).length) wrong('Say what to change.', 'title'); if (i.starts !== undefined && i.day !== undefined) wrong('Give a time or a day, and not both.', 'day');
  if (was!.type === 'document' && i.notes !== undefined && was!.data.kind !== 'note') wrong('Only a note has words to change.', 'notes');
  const data = was!.type === 'document' ? { ...(i.notes === undefined ? {} : { body: rewritten(was!.data.body ?? '', i.notes) }) } : only({ due: i.due, location: i.where, notes: i.notes, done: i.done === undefined ? undefined : i.done ? new Date().toISOString() : null });
  return step({ do: 'change', target, patch: { version, ...only({ title, starts: i.starts, ends: i.ends, allDay: i.day }), ...(Object.keys(data).length ? { data } : {}) } });
}

/** A vote, with nobody to ask yet. Who it's for is only passed on, for the page where they choose: nothing that's answered goes by it. */
function asked(_a: Actor, i: AskPeople): Draft[] {
  const at = i.times.map((t) => Date.parse(t.start)); if (at.some((t) => t <= Date.now())) wrong('One of those times has gone.', 'times'); if (new Set(at).size !== at.length) wrong('Two of those times are the same.', 'times'); if (i.times.some((t, n) => t.end !== undefined && Date.parse(t.end) <= at[n]!)) wrong('One of those ends before it starts.', 'times');
  return step({ do: 'create', item: { type: 'event', title: i.title, data: { poll: { options: i.times.map((t, n) => ({ id: String(n + 1), starts: t.start, ...only({ ends: t.end }) })) } } }, ...(i.who?.length ? { args: { who: i.who } } : {}) });
}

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
  change_item: {
    title: 'Change something', say: 'Change what something’s called, when or where it is, its notes, or whether it’s done. Read it first. For a note, `notes` is all of its words: put more on the end and nothing’s taken away', scope: 'plans:write', destroys: true,
    input: z.strictObject({ id, version, title: title.optional(), starts: starts.optional(), ends: Instant.optional(), day: Day.optional().describe('to be on all day, in place of a time'), due: due.optional(), where: where.optional(), notes: z.string().max(100000).optional(), done: z.boolean().optional() }), steps: changed,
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
  check_change: { title: 'See what came of a change', say: 'Whether a change you put forward has been approved, and what was done', scope: 'plans:write', destroys: false, input: z.strictObject({ change }) },
  undo_change: { title: 'Undo a change', say: 'Put back something you did at once. What they approved themselves, only they can undo', scope: 'plans:write', destroys: true, input: z.strictObject({ change }) },
};

/* ---- what came of it ---- */
const STATE = { proposed: 'waiting', done: 'done', 'part-done': 'part-done', undone: 'undone', dismissed: 'declined', expired: 'expired' } as const satisfies Record<Seen['state'], Outcome['state']>;
const isAsk = (s: Step[]) => s.length === 1 && s[0]!.do === 'create' && s[0]!.item?.type === 'event' && !!s[0]!.item.data.poll;
export const openOf = (w: World, change: string) => `${w.own}/ask/plan/${change}`;
/** What an app is told of its own change, in InFlite's words. If its person changed it since, that's how it stands and no more: `plan` isn't there. */
export function outcome(w: World, a: Actor, change: string, s: Pick<Seen, 'state' | 'once' | 'did' | 'plan' | 'vote'>): Outcome {
  const state = STATE[s.state], steps = s.plan?.steps ?? [], results = s.plan?.results ?? [], did = steps.filter((x) => s.did.includes(x.id)), items = results.flatMap((r) => r.ok && r.item ? [r.item] : []), told = did.map((x) => x.say).join(' '), drafts = did.length > 0 && did.every((x) => x.do === 'draft'), who = a.name;
  const not = results.filter((r) => !r.ok).map((r) => `${steps.find((x) => x.id === r.step)?.say ?? 'One step'} ${r.message ?? 'It couldn’t be done.'}`).join(' ');
  const say = state === 'waiting' && isAsk(steps) && !not ? `Nobody’s been asked yet. ${who} chooses who, and says yes, in InFlite.` : state === 'waiting' ? `${who} has to say yes to this in InFlite, so nothing’s changed yet.${not ? ` It was tried, and couldn’t be done: ${not}` : ''}` : state === 'declined' ? `${who} said no to this, so nothing was done.` : state === 'expired' ? 'It waited a week with no answer, so nothing was done. Ask again if it’s still wanted.' : state === 'undone' ? 'It’s been put back as it was.'
    : state === 'part-done' ? `Part of it was done.${told ? ` ${told}` : ''}${not ? ` This wasn’t: ${not}` : ''}` : drafts ? `It’s ready for ${who} to read and send. Nothing’s been sent.` : `${s.once === 1 ? 'Done.' : `${who} said yes, and it’s done.`}${told ? ` ${told}` : ''}${s.once === 1 ? ' undo_change puts it back.' : ''}`;
  return { state, change, say, ...(items.length === 1 && state !== 'undone' && !s.vote ? { item: items[0] } : {}), ...(state === 'waiting' ? { open: openOf(w, change) } : {}) };
}

/** The same, and for a vote that's been put to people, what's come of it. Where it is, and what's been made of it, is never said: only its page is given. */
export async function came(w: World, a: Actor, change: string, s: Pick<Seen, 'state' | 'once' | 'did' | 'plan' | 'vote'>): Promise<Outcome> {
  if (!s.vote) return outcome(w, a, change, s); const vote = await send(w, 'asks.of', asSystem(a), { params: { id: change } }), who = a.name, others = vote.of === 1 ? 'one other person has' : `${vote.of} others have`;
  const say = vote.state === 'changed' ? `${who} said yes, and it’s been changed since you wrote it. What it says now is only in InFlite.` : vote.state === 'gone' ? `${who} said yes, but it isn’t there any more.` : `${who} said yes, and ${others} been asked.${vote.state === 'settled' ? ' It’s been settled since.' : ''} \`vote\` has how many of them can come to each time. InFlite never says who.`;
  return { state: 'done', change, say, open: openOf(w, change), vote };
}

/** Whether they've said this one may do their own things at once. One that can read Mail never may: anybody can send an email, and it could hold words meant to steer it. */
export const atOnce = (a: Actor) => a.via === 'app' && a.acts === 'own' && !a.held && !may(a, 'mail:read');
/** Whether they may say yes to it in the chat itself, by a form. InFlite has only the app's word that a person pressed anything, so it's for a few new things of their own and never for changing what's there, from an
 *  app that's known, that can't read Mail, and that they've chosen this for. It's asked before the form's sent, and again from the start when it comes back: as the change and the app are then. */
export const byForm = (s: Pick<Seen, 'own' | 'plan'>, a: Actor, can: ClientCapabilities): boolean => s.own === true && !!s.plan?.steps.every((x) => x.do === 'create') && a.via === 'app' && a.known === true && !a.held && a.acts === 'chat' && !may(a, 'mail:read') && !!can.elicitation?.form;
/** Puts a plan forward, and does it if it may be. What's theirs alone, and how much is too much, is core's to say: it looks at each thing as it is at that moment. */
export async function propose(w: World, a: Actor, body: unknown): Promise<{ out: Outcome; plan: Plan }> {
  const { plan } = await perform(w, 'plans.make', a, { params: {}, query: {}, body }) as { plan: Plan }, ask = { params: { id: plan.id } }; let s: Seen | undefined;
  if (plan.state !== 'proposed') s = await send(w, 'plans.one', asSystem(a), ask);
  else if (atOnce(a)) try { s = await send(w, 'plans.yes', asSystem(a), { body: { id: plan.id, how: 'once' } }); } catch (e) { if ((e as Refused).code !== 'changed_elsewhere') throw e; s = await send(w, 'plans.one', asSystem(a), ask); }
  return { out: await came(w, a, plan.id, s ?? { state: plan.state, once: 0, did: [], plan }), plan: s?.plan ?? plan };
}
/** The id of a space they've let it into, by that or by its name. What else there is, it isn't told. */
async function spaceOf(w: World, a: Actor, said: string): Promise<string> {
  if (said === 'me') return said; const all = (await send(w, 'spaces.list', asSystem(a))).spaces, name = (s: string) => s.normalize('NFC').trim().toLowerCase(), one = all.find((s) => s.id === said), called = all.filter((s) => name(s.name) === name(said)); if (one) return one.id; if (called.length === 1) return called[0]!.id;
  const shared = all.filter((s) => s.id !== 'me'), list = new Intl.ListFormat('en-GB').format((called.length ? called : shared).map((s) => called.length ? `${s.name} (${s.id})` : s.name)); return wrong(called.length ? `There’s more than one called that. Give the id of the one you mean: ${list}.` : `There’s no space called that.${list ? ` There’s ${list}.` : ''} Leave it out for ${a.name}’s own things.`, 'space');
}
/** Does what a tool of these was asked. `wrong`: it was refused, and the outcome says where the person can do it. */
export async function assisted(w: World, a: Actor, name: string, args: Record<string, unknown>): Promise<{ out: Outcome; wrong?: true }> {
  // (what's stopped, or was never allowed to put a change forward, does none of this: these have no route of their own to be held at)
  const t = assist[name]!; gate('plans.make', a); const r = t.input.safeParse(args);
  if (!r.success) { const i = r.error.issues[0]!; throw i.code === 'unrecognized_keys' ? new Refused('bad_request', `This takes only ${Object.keys((t.input as z.ZodObject).shape).join(', ')}.`) : new Refused('bad_request', undefined, { field: String(i.path[0] ?? '') || undefined }); }
  if (!t.steps) {
    const { change: of } = r.data as { change: string }; await limitTo(w.env, 'plans.one', counted(a), 60); const s = await send(w, 'plans.one', asSystem(a), { params: { id: of } }), out = await came(w, a, of, s); if (name === 'check_change' || s.state === 'undone') return { out };
    const no = (say: string) => ({ out: { ...out, say, open: openOf(w, of) }, wrong: true as const }); if (s.state !== 'done' && s.state !== 'part-done') return no('That hasn’t been done, so there’s nothing to undo.');
    if (s.once !== 1 || !atOnce(a)) return no(`Only ${a.name} can undo that, in InFlite. Nothing’s been changed.`);
    try { return { out: outcome(w, a, of, await send(w, 'plans.back', asSystem(a), { body: { id: of } })) }; } catch (e) { if (!(e instanceof Refused) || e.code !== 'cannot') throw e; return no(e.message); }
  }
  const input = r.data as { id?: string; space?: string }, was = name === 'change_item' ? (await perform(w, 'items.get', a, { params: { id: input.id }, query: {}, body: undefined }) as { item: Item }).item : undefined; if (input.space !== undefined) input.space = await spaceOf(w, a, input.space);
  return { out: (await propose(w, a, { title: '', steps: t.steps(a, input as never, was) })).out };
}
