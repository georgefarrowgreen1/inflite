// InFlite's own cards, which an assistant shows inside its chat (the MCP Apps standard): which there are, who can be shown one, what the front door
// answers when they're asked for, and what each is told. The cards themselves are in services/web/cards, and `npm run cards` makes them into one file each.
// A card is told no more than the assistant may know, because what it's told goes by way of the assistant. So nothing here says that something
// in a space it can't see is in the way, or who said yes to what; and a field that isn't named here is refused, so that neither can be passed along by mistake.
import { Day, Id, Instant, Zone } from '@inflite/contract';
import { z } from 'zod';
import { html } from './cards-made.ts';

export type Card = 'day' | 'yes' | 'week' | 'times' | 'votes' | 'route';
const NAMED: Record<Card, string> = { day: 'Your day', yes: 'Changes to say yes to', week: 'A week, checked', times: 'Times to ask people about', votes: 'Who can come to each time', route: 'Ways to ride' };
export const CARDS: Partial<Record<Card, { uri: `ui://inflite/${string}`; html: string }>> = Object.fromEntries((Object.keys(NAMED) as Card[]).map((n) => [n, { uri: `ui://inflite/${n}`, html: html[n] }]));

const TYPE = 'text/html;profile=mcp-app';
/** Whether whoever's asking has said that it can show a card: its own capabilities, as they came. */
export const canShow = (caps: unknown): boolean => {
  const types = (caps as { extensions?: Record<string, { mimeTypes?: unknown } | null> | null } | null | undefined)?.extensions?.['io.modelcontextprotocol/ui']?.mimeTypes;
  return Array.isArray(types) && types.includes(TYPE);
};
/** The card a tool's answer is shown on. (A tool has one card whatever it answers, so the one for votes draws an ordinary change as well: check_change is asked about both.) */
const SHOWN = new Map<string, Card>([['read_day', 'day'], ['add_event', 'yes'], ['add_task', 'yes'], ['add_note', 'yes'], ['change_item', 'yes'], ['remove_item', 'yes'], ['draft_message', 'yes'], ['propose_plan', 'yes'], ['settle_vote', 'yes'], ['plan_times', 'week'], ['keep_plan', 'week'], ['ask_people', 'times'], ['check_change', 'votes'], ['plan_route', 'route']]);
export const cardFor = (tool: string): Card | null => SHOWN.get(tool) ?? null;

// ---- resources/list and resources/read, for the cards alone
/** The version from which an answer says that it's whole, and how long it may be kept. */
const NEWER = '2026-07-28', newer = (version: string) => version >= NEWER;
/** The cards are the same for everybody. Five minutes, so that a release's new ones soon take the old ones' place. */
const kept = (version: string) => newer(version) ? { resultType: 'complete' as const, ttlMs: 300_000, cacheScope: 'public' as const } : {};
// (it asks for nothing from anywhere, and draws its own edge)
const META = { ui: { csp: { connectDomains: [], resourceDomains: [], frameDomains: [], baseUriDomains: [] }, prefersBorder: false } };
const each = () => Object.entries(CARDS) as [Card, { uri: string; html: string }][];
/** What `resources/list` answers. */
export const listed = (version: string) => ({ ...kept(version), resources: each().map(([n, c]) => ({ uri: c.uri, name: n, title: NAMED[n], mimeType: TYPE, size: new TextEncoder().encode(c.html).length, _meta: META })) });
/** What `resources/read` answers: the card, or the error that version has for one that isn't there. */
export function readOne(uri: unknown, version: string) {
  const c = typeof uri === 'string' ? each().find(([, x]) => x.uri === uri)?.[1] : undefined;
  if (!c) return { error: { code: newer(version) ? -32602 : -32002, message: 'InFlite has nothing at that address.' } };
  return { result: { ...kept(version), contents: [{ uri: c.uri, mimeType: TYPE, text: c.html, _meta: META }] } };
}

// ---- what a card is told: a tool's `structuredContent`, for an assistant that `canShow`
const words = (most: number) => z.string().max(most), web = z.url({ protocol: /^https?$/ });
/** On all of them. The card opens `open` and nothing else, and only while it's on `origin`: so does the check here, before it's sent. */
const ours = {
  origin: web.describe('InFlite’s own address, with no path: the front door’s `own`, and never one that came with a request. A shape can’t know which that is, so whoever sends a card sees to it'),
  open: web.describe('where its button goes, on that address: the page this is on. The assistant sees it, so it says nothing else: no more than `?day=`, and never a space'),
  zone: Zone.describe('the person’s, from the actor: a card says every time in it'),
};
const own = <T extends { origin: string; open: string }>(x: T) => { try { const u = new URL(x.open); return u.origin === x.origin && !u.username && !u.password && !u.hash && [...u.searchParams.keys()].every((k) => k === 'day'); } catch { return false; } }, OWN = { message: 'isn’t on InFlite’s own address, or says more than where', path: ['open'] };

/** What `read_day` found: `day.get`'s days, as that assistant is given them. */
export const DayCard = z.strictObject({
  card: z.literal('day'), ...ours,
  date: Day.describe('the first day asked for: DayView.date'), to: Day.optional().describe('the last one, if it was more than one day'),
  sky: words(300).optional().describe('DayView.weather.say, for one day. Left out when there’s no weather'),
  things: z.array(z.strictObject({
    title: words(500).describe('Moment.title'), at: Instant.optional().describe('Moment.at, for what’s at a time'), until: Instant.optional().describe('Moment.until'), leave: Instant.optional().describe('Moment.leave'),
    about: words(500).optional().describe('Moment.detail'), todo: z.literal(true).optional().describe('Moment.slot is to-do'), day: Day.optional().describe('the DayView it’s in: only needed with `to`, for what has no time'),
  })).max(5).describe('the first five, in the order the day has them'),
  more: z.int().min(0).describe('how many there are besides these'),
}).refine(own, OWN);
export type DayCard = z.infer<typeof DayCard>;

const STATE = z.enum(['waiting', 'done', 'part-done', 'declined', 'undone', 'expired']).describe('Outcome.state');
/** Of any plan that's still as the assistant wrote it: what `plans.one` says of it, to the app whose plan it is. One the person has changed is a HersCard. */
const plan = {
  ...ours, app: words(80).describe('the assistant’s name, as the person sees it: the plan’s app_name'), change: Id.describe('the plan’s id: the newest by `next`'),
  state: STATE,
  here: z.boolean().describe('whether a yes on the card would be enough: `yours`, worked out now. False: its button opens InFlite'), mail: z.literal(true).optional().describe('it isn’t, because the assistant can read Mail'), long: z.literal(true).optional().describe('it isn’t, because some of what it would do is too long to be shown whole'), already: z.literal(true).optional().describe('it isn’t, because some of it changes what’s there already, and this assistant asks in the chat'),
  undo: z.boolean().describe('whether card_undo would work now: `once` is 1 or 2, `yours` could still be true, and there’s something left that can be put back'),
  kept: z.int().min(0).max(20).describe('how many of its steps were done and still are: plans.one’s `did`, less `back`'), back: z.int().min(1).max(20).optional().describe('how many were done and have been put back since, when some haven’t'), done: Instant.optional().describe('when: Plan.done'),
};
/** Changes that wait for a yes, or that were done: every tool that makes a plan, and card_state, card_yes, card_no and card_undo of one. */
export const YesCard = z.strictObject({
  card: z.literal('yes'), ...plan,
  steps: z.array(z.strictObject({
    id: words(40).describe('Step.id: what card_yes is sent'), title: words(500).describe('the new thing’s own title: Step.item.title; or, for a change to something, what it’s called now'),
    kind: z.enum(['event', 'task', 'note', 'activity', 'change']).describe('what it adds: Step.item.type, a document being a note. `change` for a step that isn’t `create`'),
    at: Instant.optional().describe('when it starts: Step.item.data.start'), until: Instant.optional().describe('when it ends'), day: Day.optional().describe('for something that’s all day'), due: Day.optional().describe('for a task: Step.item.data.due'),
    about: words(1000).optional().describe('InFlite’s own words for the step, Step.say: for a `change`, and for a new thing with anything in it that the card doesn’t draw, such as a repeat, a reminder, notes or a kind of sport. Never the assistant’s (Step.said)'),
  })).min(1).max(20).describe('Plan.steps'),
}).refine(own, OWN);
export type YesCard = z.infer<typeof YesCard>;
/** In place of any card of a plan, once the person has changed it themselves: an assistant is told how it stands and where it is, and never what it was changed to. Anything more is refused. */
export const HersCard = z.strictObject({ card: z.literal('hers'), origin: ours.origin, open: ours.open, state: STATE }).refine(own, OWN);
export type HersCard = z.infer<typeof HersCard>;

const time = { start: Instant.describe('Offer.times[].start'), end: Instant.describe('Offer.times[].end'), leave: Instant.optional().describe('Offer.times[].leave'), sky: words(120).optional().describe('Offer.times[].sky') };
const thing = z.strictObject({
  id: words(40).describe('Step.id; or Offer.key, for one with no time'), title: words(500).describe('Step.item.title, or the wish’s own'),
  start: Instant.optional().describe('the time it has in the plan now: one of `times`. Left out when none was found'), times: z.array(z.strictObject(time)).max(3).describe('Offer.times: what card_move may choose from'),
  about: words(400).optional().describe('what else it has, so that nothing’s kept unseen: that it’s a to-do, or the kind of training, and where it is'),
  moved: z.enum(['busy', 'far', 'wet', 'dark', 'likes']).optional().describe('Offer.moved: why it isn’t when it was first asked for'), none: z.enum(['full', 'wet', 'far', 'dark', 'never']).optional().describe('Offer.none: why it has no time'),
  unchecked: z.array(z.enum(['weather', 'travel', 'dark'])).max(3).optional().describe('Offer.unchecked'),
});
/** What `plan_times` found, and `keep_plan`, card_yes, card_move and the rest of a plan with `wishes`. */
export const WeekCard = z.strictObject({
  card: z.literal('week'), ...plan, title: words(200).describe('Plan.title, such as “Next week”'),
  unseen: z.boolean().describe('plans.wish’s own: it can’t see everything, so the card never says that nothing clashes. The same whether or not something’s there'),
  from: Day.describe('the first day it looked at'), to: Day.describe('the last'), things: z.array(thing).min(1).max(20).describe('each wish, in time order'),
  had: z.array(z.strictObject({
    day: Day.describe('the DayView it’s in: something over several days is here once for each'), at: Instant.optional().describe('Moment.at, for what has a time'), until: Instant.optional().describe('Moment.until'), todo: z.literal(true).optional().describe('Moment.slot is to-do'),
    title: words(500).optional().describe('Moment.title. Left out for something it may only know the time of; and with `unseen`, that’s left out altogether'),
  })).max(500).optional().describe('everything that’s in those days already, from `day.get` as that assistant is given it. All of it or none: a day with nothing here is said to be clear, on “Look closer”, and without this no day is'),
  rest: z.strictObject({ change: Id.describe('the new plan’s id'), things: z.array(thing).min(1).max(20) }).optional().describe('plans.keep’s `rest`, with its `offers`: what didn’t fit any more, with new times'),
}).refine(own, OWN).refine((x) => !x.unseen || (x.had ?? []).every((h) => !!h.title?.trim()), { message: 'has a time with no title, which an assistant that can’t see everything isn’t told of', path: ['had'] });
export type WeekCard = z.infer<typeof WeekCard>;

/** What `ask_people` wrote: a vote that waits to be asked. `open` is where the person chooses who. Once it's been asked, card_state answers with a VotesCard. */
export const TimesCard = z.strictObject({
  card: z.literal('times'), ...plan, title: words(200).describe('the vote’s title, as the assistant wrote it'),
  unseen: z.boolean().describe('it can’t see everything: then no time may say whether it’s free, as a clash with something hidden has to look like any other time'),
  times: z.array(z.strictObject({ id: words(40).describe('Poll’s option id'), start: Instant, end: Instant.optional(), free: z.boolean().optional().describe('whether the day that assistant can see has nothing then. Never with `unseen`') })).min(1).max(8),
}).refine(own, OWN).refine((x) => !x.unseen || x.times.every((t) => t.free === undefined), { message: 'says whether a time is free, to an assistant that can’t see everything', path: ['times'] });
export type TimesCard = z.infer<typeof TimesCard>;

const vote = { card: z.literal('votes'), ...ours, app: plan.app, change: Id.describe('the plan that wrote it'), title: words(200).describe('its title, as the assistant wrote it') };
const votes = z.array(z.strictObject({ id: words(40).describe('asks.of’s `option`'), start: Instant, end: Instant.optional(), yes: z.int().min(0).describe('how many can come') })).min(1).max(8).describe('asks.of’s'), of = z.int().min(0).optional().describe('how many were asked: asks.of’s');
/** How a vote stands: `asks.of`, for the app that wrote it. Counts alone, and never who. One that someone's changed is that word and where it is, and nothing else goes with it. */
export const VotesCard = z.discriminatedUnion('state', [
  z.strictObject({ ...vote, state: z.literal('open'), times: votes, of }), z.strictObject({ ...vote, state: z.literal('settled'), times: votes.optional(), of }),
  z.strictObject({ ...vote, state: z.literal('gone') }), z.strictObject({ card: vote.card, origin: ours.origin, open: ours.open, state: z.literal('changed') }),
]).refine(own, OWN);
export type VotesCard = z.infer<typeof VotesCard>;

/** What `plan_route` found: how each way is, and never where. No place is named on it, and what's drawn is how high it goes and how the wind blows on someone, neither of which says where they are. */
export const RouteCard = z.strictObject({
  card: z.literal('route'), ...ours, starts: Instant.optional().describe('when they’d set off, if that was said'),
  ways: z.array(z.strictObject({
    name: words(100).optional().describe('what it’s like, when there’s more than one'), metres: z.int().min(0), climb: z.int().min(0).describe('metres'), minutes: z.int().min(0), unpaved: z.int().min(0).describe('metres'), main: z.int().min(0).describe('metres on main roads'),
    heights: z.array(z.int()).max(60).describe('metres up, evenly along it'), climbs: z.array(z.strictObject({ from: z.int().min(0), to: z.int().min(0), up: z.int().min(0) })).max(12).describe('metres along, and metres up'),
    wind: z.array(z.strictObject({ to: z.int().min(0).describe('metres along'), is: z.enum(['against', 'across', 'behind']) })).max(300).describe('with `starts`, when there’s a forecast'), sky: words(300).optional().describe('the weather on it then, in InFlite’s own words'),
  })).min(1).max(3),
}).refine(own, OWN);
export type RouteCard = z.infer<typeof RouteCard>;

/** For any card, when the connection it came by has ended: `open` is where someone connects it again. */
export const EndedCard = z.strictObject({ card: z.literal('ended'), origin: ours.origin, open: ours.open }).refine(own, OWN);
export type EndedCard = z.infer<typeof EndedCard>;

/** The tools a card's buttons use, which assistants are asked to hide from their model (`_meta.ui.visibility: ['app']`), and what goes in. Each answers with a card's `structuredContent`,
 *  of the plan as it is afterwards (the newest by `next`, or a HersCard). That they came from a card is only the app's word for it: whoever answers one checks everything again. */
const change = Id.describe('the plan’s id');
export const ASKS = {
  /** How it stands now. Asked each time a card is shown, or looked at again. */
  card_state: z.strictObject({ change }),
  /** Do these, and only these. */
  card_yes: z.strictObject({ change, steps: z.array(words(40)).min(1).max(20) }),
  card_no: z.strictObject({ change }),
  card_undo: z.strictObject({ change }),
  /** `plans.move`: another of the times on offer for one step. */
  card_move: z.strictObject({ change, step: words(40), start: Instant }),
  /** Ask about these times only: makes the vote's plan again without the others, by `instead`. It asks nobody. */
  card_times: z.strictObject({ change, times: z.array(words(40)).min(2).max(8) }),
};
