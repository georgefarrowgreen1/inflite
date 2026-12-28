// InFlite's cards, joined to its tools: who's offered them, what each is told, and what their buttons do. What a card is, and all that it may be told, is ./cards.ts.
// That a press came from a card is only the app's word for it, and an app can show its model what it was asked to hide. So each of these stands up by itself: whoever
// calls it, whether a yes here is enough is worked out again at that moment, from the plan, the things in it and what the app may do as they are then.
import { Refused, allowed, cardMay, may, mayActNow, yours, type Actor, type AnswerOf, type Item } from '@inflite/contract';
import type { z } from 'zod';
import { used } from './apps.ts';
import { came, keepIt, openOf, outcome, type Outcome } from './assist.ts';
import { asItself, asSystem, refused, say as log, send } from './calls.ts';
import { ASKS, CARDS, DayCard, HersCard, RouteCard, WeekCard, YesCard, canShow, cardFor, type Card } from './cards.ts';
import type { World } from './env.ts';
import { withJob } from './jobs.ts';
import { counted, gate, limitTo } from './guard.ts';
import { about } from './lean.ts';
import { schema } from './openapi.ts';
import { drawn, type Answer as WaysAnswer } from './ways.ts';
type Seen = AnswerOf<'plans.one'>; type Plan = NonNullable<Seen['plan']>; type Step = Plan['steps'][number]; type Bag = Record<string, unknown>;

/* ---- who's offered them ---- */
/** What an app that can show cards is told there is here, besides the tools. Any other isn't told, and gets what it always has. */
export const SHOWS = { resources: {}, extensions: { 'io.modelcontextprotocol/ui': {} } };
/** An app that says hello says only then what it can do, and nothing's kept here. So what it said is put in the name of its session, which it brings back each time. It's no secret and lets nobody in: all it says is how answers are to look. */
export const SESSION = 'mcp-session-id', session = () => `cards-${crypto.randomUUID()}`;
export const offered = (a: Actor, caps: unknown) => a.via === 'app' && canShow(caps), brought = (a: Actor, r: Request) => a.via === 'app' && !!r.headers.get(SESSION)?.startsWith('cards-');

/** Those that are joined to a tool. Times comes with ask_people, and Votes with settle_vote: check_change has it then. */
const JOINED = new Set<Card>(['day', 'yes', 'week', 'route']);
const cardOf = (tool: string) => { const c = cardFor(tool); return c && JOINED.has(c) ? c : null; };
const HIDDEN = 'It’s for the buttons on InFlite’s own card, and not for you to use';
const BUTTONS: Record<string, { title: string; description: string; reads?: true }> = {
  card_state: { title: 'How a card stands', description: `How the changes on a card stand now. ${HIDDEN}: check_change says the same.`, reads: true },
  card_yes: { title: 'Keep what’s ticked', description: `Do what the person ticked on a card. ${HIDDEN}: give them the link in \`open\`.` },
  card_no: { title: 'Not these', description: `Turn down what’s on a card. ${HIDDEN}.` },
  card_undo: { title: 'Undo what was kept', description: `Put back what was kept on a card. ${HIDDEN}: undo_change is yours.` },
  card_move: { title: 'Another time', description: `Move one thing on a card to another of the times on it. ${HIDDEN}.` },
  // (card_times goes here with ask_people: what it does is marked in `pressed`)
};
const buttons = Object.entries(BUTTONS).map(([name, { title, description, reads }]) => ({ name, title, description, inputSchema: schema(ASKS[name as keyof typeof ASKS], 'input'), annotations: { readOnlyHint: !!reads, destructiveHint: false, idempotentHint: true, openWorldHint: false }, _meta: { ui: { visibility: ['app'] } } }));
/** The tools, for an app that can show cards: which card each answers on, and those for the cards alone. (One that answers on a card doesn't say what its answer looks like, as that was for what it answers without) */
export const withCards = (a: Actor, all: object[]): object[] => [...all.map((t) => { const c = cardOf((t as { name: string }).name); if (!c) return t; const { outputSchema: _, ...rest } = t as Bag; return { ...rest, _meta: { ui: { resourceUri: CARDS[c]!.uri } } }; }), ...!a.held && allowed(a, 'plans:write') ? buttons : []];

/* ---- whether a yes here is enough ---- */
const enough = (a: Actor, p: Plan, was: Map<string, Item>, trains: boolean, whole: boolean) => mayActNow(a) && yours(p, was, { mail: may(a, 'mail:read'), known: a.known === true, acts: a.acts ?? 'ask', waits: false, trains, whole });
/** The least there could be to say yes to. If this isn't enough for, nothing is, whatever's in it. */
const LEAST = { steps: [{ id: '1', do: 'create', say: '', item: { type: 'task', title: 'x', space: 'me', data: {} } }] } as unknown as Plan, could = (a: Actor) => enough(a, LEAST, new Map(), true, true);
const thing = (w: World, as: Actor, id: string): Promise<Item | null> => send(w, 'items.get', as, { params: { id } }).then((x) => x.item, () => null);
/** Whether a yes on a card is enough for this one, now: each thing it would change is read again, as its person has it. One that can't be read is one that isn't known.
 *  (One that can't see training isn't to know of a plan there. So for that one a session is always InFlite's own to say yes to, with a plan or without) */
async function here(w: World, a: Actor, s: Seen): Promise<boolean> {
  // (what was put to them as a link or a form has been answered there, or will be)
  if (s.state !== 'proposed' || !s.plan || (s.shown ?? 'card') !== 'card' || !could(a)) return false; const ids = [...new Set(s.plan.steps.flatMap((x) => x.target ?? []))]; if (ids.length > 5) return false;
  const all = await Promise.all(ids.map((id) => thing(w, asSystem(a), id))); return enough(a, s.plan, new Map(all.flatMap((i) => i ? [[i.id, i] as const] : [])), !may(a, 'rides:read') || s.trains !== false, s.whole === true);
}
const undoes = (a: Actor, s: Seen) => (s.state === 'done' || s.state === 'part-done') && !!s.plan && s.once > 0 && !s.stuck && could(a) && cardMay(s.plan.steps.filter((x) => s.did.includes(x.id)), a.acts);
/** How much of it there is now: what's been put back since isn't kept. */
const keptOf = (s: Seen) => ({ kept: s.did.length - (s.back?.length ?? 0), ...only({ back: s.back?.length, done: s.done }) });

/* ---- what a card is told ---- */
/** A card as it's sent: only in one of its shapes, and only from this server's own address. One that isn't right isn't sent at all. */
export function fit<T extends z.ZodType<{ card: string; origin: string }>>(w: Pick<World, 'own' | 'request'>, shape: T, x: { card: string } & Bag): z.output<T> | null {
  const r = shape.safeParse(x); if (r.success && r.data.origin === new URL(w.own).origin) return r.data; log('a card wasn’t right', { request: w.request, card: x.card, field: r.success ? 'origin' : r.error.issues[0]?.path.filter((k) => typeof k === 'string').join('.') }); return null;
}
const only = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));
const dayIn = (zone: string, at: string) => at.length === 10 ? at : new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date(at));

function dayCard(w: World, a: Actor, { days }: Pick<AnswerOf<'day.get'>, 'days'>) {
  const [first] = days, last = days.at(-1); if (!first || !last) return null; const several = days.length > 1, all = days.flatMap((d) => d.moments.map((m) => ({ m, day: d.date })));
  return fit(w, DayCard, { card: 'day', origin: w.own, open: `${w.own}/day/${first.date}`, zone: a.zone, date: first.date, ...(several ? { to: last.date } : only({ sky: first.weather?.say })), more: Math.max(0, all.length - 5),
    things: all.slice(0, 5).map(({ m, day }) => ({ title: m.title, ...only({ at: m.at, until: m.until, leave: m.leave, about: m.detail, todo: m.slot === 'to-do' || undefined, day: several ? day : undefined }) })) });
}

/** The ways that were found, as they're drawn: what a card needs besides what's said of them was kept beside the answer. */
function routeCard(w: World, a: Actor, out: z.infer<typeof WaysAnswer>, starts: unknown) {
  const all = drawn.get(out), m = (km: number) => Math.round(km * 1000); if (!all) return null;
  return fit(w, RouteCard, { card: 'route', origin: w.own, open: `${w.own}/fitness/routes`, zone: a.zone, ...(typeof starts === 'string' ? { starts } : {}), ways: out.ways.map((x, i) => ({ ...only({ name: x.like, sky: x.weather && `${x.weather.say.split('. ')[0]}. ${x.weather.wind < 8 ? 'Little wind' : `Wind ${x.weather.wind} km/h`}` }), metres: m(x.km), climb: x.climb, minutes: x.minutes, unpaved: m(x.unpaved), main: m(x.main_roads), heights: all[i]!.heights, climbs: x.climbs.map((c) => ({ from: m(c.from_km), to: m(c.from_km + c.km), up: c.up })), wind: all[i]!.wind.map((b) => ({ to: Math.round(b.to), is: b.is })) })) });
}

const KINDS = { event: 'event', task: 'task', document: 'note', activity: 'activity' } as const;
/** What a card draws of a new thing, besides its name and when it is. Anything else that's in it is said in InFlite's own words: nobody's asked to keep what they haven't been shown. */
const PLAIN = new Set(['due', 'planned']);
function made(s: Step, zone: string) {
  const i = s.item!, kind = KINDS[i.type as keyof typeof KINDS], d = i.data as Bag; if (!kind) return null; const due = typeof d.due === 'string' ? d.due : undefined, rest = Object.entries(d).some(([k, v]) => !PLAIN.has(k) && !(k === 'kind' && v === 'note') && v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length));
  return { id: s.id, title: i.title, kind, ...only({ at: i.starts, until: i.ends, day: i.allDay, due: due && dayIn(zone, due), about: rest || i.allDayUntil || i.links?.length || (due && due.length > 10) || (i.space ?? 'me') !== 'me' ? s.say : undefined }) };
}
/** Why a yes here isn't enough, in the one word a card has for it. */
const because = (a: Actor, s: Seen, yes: boolean) => s.state !== 'proposed' || yes ? {} : may(a, 'mail:read') ? { mail: true } : !could(a) ? {} : s.whole !== true ? { long: true } : a.acts !== 'own' && s.plan?.steps.some((x) => x.do === 'change') ? { already: true } : {};
type Week = AnswerOf<'plans.week'>;
/** The things in a plan whose times InFlite chose, in time order, and then those there's no time for. A card of them draws a name and a time, so what else each has is said beside it. */
function things(p: Plan, { offers }: Week) {
  const what = (key: string) => { const i = p.steps.find((x) => x.id === key)?.item, d = (i?.data ?? {}) as Bag, sport = typeof d.sport === 'string' ? d.sport : ''; return !i ? undefined : [i.type === 'task' ? 'To-do' : '', sport && (sport === 'other' ? 'Training' : sport.charAt(0).toUpperCase() + sport.slice(1)), d.indoor ? 'Indoors' : '', d.location ? `At ${String(d.location)}` : ''].filter(Boolean).join('. '); };
  return offers.map(({ key, title, times, moved, none, unchecked }) => ({ id: key, title, times, ...only({ start: times[0]?.start, about: what(key), moved, none, unchecked }) })).sort((x, y) => (x.times[0] ? Date.parse(x.times[0].start) : 9e15) - (y.times[0] ? Date.parse(y.times[0].start) : 9e15));
}
/** What's in those days already, as this app may read them, or nothing if it can't be had: then no day is said to be clear. It's a look at their day like any other, and counted as one. */
async function had(w: World, a: Actor, from: string, to: string, unseen: boolean) {
  if (!allowed(a, 'day:read')) return undefined; const query = { from, to: new Date(Date.parse(to) + 864e5).toISOString().slice(0, 10) };
  try {
    gate('day.get', a); const got = await send(w, 'day.get', a, { query }); await used(w, a, 'day.get', about('day.get', query, got)); const all = got.days.flatMap((d) => d.moments.map((m) => ({ day: d.date, ...only({ at: m.at, until: m.until, todo: m.slot === 'to-do' || undefined, title: m.title }) })));
    return all.length > 500 || (unseen && all.some((m) => !('title' in m))) ? undefined : all;
  } catch (e) { refused(e, w); return undefined; }
}
/** A card with a yes on it, or without. A yes on one is taken only for what a card was sent for, so that's kept before it goes, and there's none on it if it's been put to them another way at that same moment. */
async function put<T>(w: World, a: Actor, s: Seen, yes: boolean, card: (yes: boolean) => T | null): Promise<T | null> {
  const it = card(yes); if (!it || !yes || s.shown === 'card') return it; const as = asSystem(a), id = s.plan!.id;
  return (await send(w, 'plans.shown', as, { body: { id, how: 'card' } })).first || (await send(w, 'plans.one', as, { params: { id } })).shown === 'card' ? it : card(false);
}
/** A plan whose times InFlite chose. Once some of it's kept, what didn't fit is beside it at new times, and that's what the buttons are for. */
async function weekCard(w: World, a: Actor, change: string, s: Seen & { plan: Plan }, shut?: boolean) {
  const as = asItself(a), week = await send(w, 'plans.week', as, { params: { id: change } }), kept = s.state === 'done' || s.state === 'part-done', then = kept && week.rest ? await send(w, 'plans.one', asSystem(a), { params: { id: week.rest } }) : null;
  const next = then?.plan && then.state === 'proposed' ? { s: then, plan: then.plan, week: await send(w, 'plans.week', as, { params: { id: then.plan.id } }) } : null, now = next?.s ?? s, unseen = week.unseen || !!next?.week.unseen, { from, to } = week;
  const [yes, there] = await Promise.all([shut ? false : here(w, a, now), now.state === 'proposed' ? had(w, a, from, to, unseen) : undefined]);
  return put(w, a, now, yes, (yes) => fit(w, WeekCard, { card: 'week', origin: w.own, open: openOf(w, next?.plan.id ?? change), zone: a.zone, app: a.app?.slice(0, 80) || 'the assistant', change, state: outcome(w, a, change, s).state, here: yes, ...because(a, now, yes), undo: undoes(a, s), ...keptOf(s), title: week.title, unseen, from, to, things: things(s.plan, week), ...(there ? { had: there } : {}), ...(next ? { rest: { change: next.plan.id, things: things(next.plan, next.week) } } : {}) }));
}
/** A plan as it stands, on a card. What a thing is called now is read as the app, so it's told no name that it couldn't have read; without one, InFlite's words for the step are enough. `shut`: a yes was just tried here, and it's InFlite's own to give. */
async function planCard(w: World, a: Actor, change: string, s: Seen, shut?: boolean) {
  const state = outcome(w, a, change, s).state, p = s.plan; if (!p) return fit(w, HersCard, { card: 'hers', origin: w.own, open: openOf(w, change), state });
  if (p.checked) return weekCard(w, a, change, { ...s, plan: p }, shut);
  const reads = allowed(a, ['items:read', 'notes:read']), ids = [...new Set(p.steps.flatMap((x) => x.target ?? []))], [yes, names] = await Promise.all([shut ? false : here(w, a, s), Promise.all(reads ? ids.map((id) => thing(w, a, id)) : [])]);
  const steps = p.steps.map((x) => { const it = x.do === 'create' ? made(x, a.zone) : null; if (it) return it; const name = x.do === 'create' ? x.item!.title : names.find((i) => i?.id === x.target)?.title; return { id: x.id, kind: 'change', ...(name ? { title: name, about: x.say } : { title: x.say.slice(0, 500), ...(x.say.length > 500 ? { about: x.say } : {}) }) }; });
  return put(w, a, s, yes, (yes) => fit(w, YesCard, { card: 'yes', origin: w.own, open: openOf(w, change), zone: a.zone, app: a.app?.slice(0, 80) || 'the assistant', change, state, here: yes, ...because(a, s, yes), undo: undoes(a, s), ...keptOf(s), steps }));
}

/* ---- what its buttons do ---- */
const STALE = 'It’s been changed since that card was shown, so nothing was done.';
/** One press, or the app's own model saying that there was one. What isn't enough here changes nothing, and says where it can be done. */
async function pressed(w: World, a: Actor, name: string, args: unknown) {
  // (what's stopped, or was never allowed to put a change forward, does none of this)
  gate('plans.make', a); const q = ASKS[name as keyof typeof ASKS].safeParse(args ?? {}); if (!q.success) throw new Refused('bad_request', undefined, { field: String(q.error.issues[0]!.path[0] ?? '') || undefined });
  const x = q.data as { change: string; steps: string[]; step: string; start: string }, { change } = x, as = asSystem(a), who = a.name; await limitTo(w.env, 'plans.one', counted(a), 60);
  const read = () => send(w, 'plans.one', as, { params: { id: change } }); let s = await read(), say = '', shut = false, went: Outcome | null = null;
  const no = (what: string) => { say = `Only ${who} can ${what}, in InFlite. Nothing’s been changed.`; }, changed = () => { say = STALE; };
  // (a press is for what was on the card. If there's a newer one, or she's changed it herself, that's shown and nothing's done)
  if (name !== 'card_state' && s.plan?.id !== change) changed();
  else switch (name) {
    case 'card_yes': if (s.state !== 'proposed') break; if (s.shown !== 'card' || !await here(w, a, s)) { shut = true; no('say yes to this'); break; }
      try {
        // (its times are looked at again first. What doesn't fit any more has a plan of its own, at new times, which waits)
        if (s.plan!.checked) { const { rest, offers, ...out } = await keepIt(w, a, change, x.steps, 'card'); if (offers?.length) went = { ...out, open: openOf(w, rest?.id ?? change) }; s = await read(); if (rest && s.state !== 'proposed') await used(w, a, 'plans.make', { ids: [rest.id] }); }
        else s = await send(w, 'plans.yes', as, { body: { id: change, steps: x.steps, how: 'card' } });
      } catch (e) { if ((e as Refused).code !== 'changed_elsewhere') throw e; s = await read(); changed(); break; }
      // (past what an app may do in an hour, none of it was tried)
      if (s.state !== 'proposed') await used(w, a, 'plans.make', { ids: [change] }); else if (!went && !s.plan?.results.length) { shut = true; no('say yes to this'); } break;
    // (the button isn't there when a yes here isn't enough, so that isn't her saying no)
    case 'card_no': if (s.state !== 'proposed') break; if (!await here(w, a, s)) no('answer this'); else s = await send(w, 'plans.no', as, { body: { id: change } }); break;
    case 'card_undo': if (s.state === 'proposed') { say = 'That hasn’t been done, so there’s nothing to undo.'; break; } if (s.state !== 'done' && s.state !== 'part-done') break; if (!undoes(a, { ...s, stuck: undefined })) { no('undo that'); break; }
      try { s = await send(w, 'plans.back', as, { body: { id: change } }); await used(w, a, 'journal.undo', { ids: [change] }); if (s.state !== 'undone') say = 'Some of it couldn’t be put back. Look in InFlite to see how it stands.'; } catch (e) { if (!(e instanceof Refused) || (e.code !== 'cannot' && e.code !== 'not_allowed')) throw e; say = e.message; s = await read(); } break;
    case 'card_move': if (s.state !== 'proposed') break; if (!await here(w, a, s)) { shut = true; no('move this'); break; }
      try { const moved = await send(w, 'plans.move', a, { params: { id: change }, body: { step: x.step, start: x.start } }); if (moved.plan && moved.plan.id !== change) await used(w, a, 'plans.move', { ids: [moved.plan.id] }); s = await read(); } catch (e) { if ((e as Refused).code !== 'changed_elsewhere') throw e; s = await read(); changed(); } break;
    // card_times goes here (the vote's plan again by `instead`, with ask_people). It asks nobody.
  }
  const id = s.plan?.id ?? change, out: Outcome = went ?? await came(w, a, id, s); return { out: say ? { ...out, say: say === STALE ? `${say} ${out.say}` : say, open: openOf(w, id) } : out, card: await planCard(w, a, id, s, shut) };
}
/** Runs a tool for an app that can show cards. The text is what it would have been, for the model; the card is beside it. `use` is every app's own (./mcp.ts), and has no form to show here: a card is asked on, or a form is, and never both. */
export async function onCards(w: World, who: Actor, params: Bag, use: (w: World, a: Actor, params: Bag) => Promise<object | null>): Promise<object | null> {
  // (with whether a job of its is running: then nothing here is a yes)
  const a = who.held ? who : await withJob(w, who);
  const name = String(params.name);
  if (Object.hasOwn(BUTTONS, name)) try { const { out, card } = await pressed(w, a, name, params.arguments); return { content: [{ type: 'text', text: JSON.stringify(out) }], ...(card ? { structuredContent: card } : {}) }; }
    catch (e) { const r = refused(e, w); return { content: [{ type: 'text', text: r.extra.field ? `${r.message} Check “${r.extra.field}”.` : r.message }], isError: true }; }
  const got = await use(w, a, params) as { structuredContent?: Bag; isError?: boolean } | null, on = cardOf(name); if (!got || !on || got.isError || !got.structuredContent) return got;
  // (what was asked for has been done, or is waiting, whatever becomes of the card)
  if (on === 'route') { const card = routeCard(w, a, got.structuredContent as unknown as z.infer<typeof WaysAnswer>, (params.arguments as Bag | undefined)?.starts); return card ? { ...got, structuredContent: card } : got; }
  try { const change = (got.structuredContent.change ?? (got.structuredContent.plan as Bag | undefined)?.id) as string | undefined; if (on !== 'day' && !change) return got; const card = on === 'day' ? dayCard(w, a, got.structuredContent as unknown as AnswerOf<'day.get'>) : await send(w, 'plans.one', asSystem(a), { params: { id: change! } }).then(async (s) => { const id = s.plan?.id ?? change!;
    // (one that asks first, and could have asked here if she'd chosen that: she's told so once she's said yes to it)
    if (a.acts === 'ask' && await here(w, { ...a, acts: 'chat' }, s)) await send(w, 'plans.shown', asSystem(a), { body: { id, chat: true } }); return planCard(w, a, id, s); }); return card ? { ...got, structuredContent: card } : got; } catch (e) { refused(e, w); return got; }
}
