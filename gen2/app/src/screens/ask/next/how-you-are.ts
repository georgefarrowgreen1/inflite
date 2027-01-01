// What a page has of how they are, and what its buttons do: the line, the question, the rest or the easy one, and a word to Fitness. How it's weighed is ./how-hear.ts, and the one gate is ./gate.ts. ENGINE's.
import type { Session } from '@inflite/contract';
import { addDays } from '../../../parts/words.ts';
import { trains } from '../mind/coach-care.ts';
import { named, soon } from '../mind/coach-reads.ts';
import { doesSomething, onlyAsks } from '../mind/asked-for.ts';
import { onlyToKnow, toDo } from '../mind/effort.ts';
import { suited } from '../mind/looks.ts';
import { minded } from '../mind/store.ts';
import type { Change, Minded, Once, Read, Reply } from '../mind/types.ts';
import { readWhen, type Clock } from '../when.ts';
import { easyDrawn, asksPage, careBlocks, lineOf, restPage, waitPage } from './gate-pages.ts';
import { EASY as MOST, easyOne, holds, isGentle, sizeOf, stops } from './gate-sums.ts';
import { heldBy, mayTrain, seenFor } from './gate.ts';
import { fitness, fitnessAgain, offNow } from './how-fitness.ts';
import { heardCare, howNow, isUnread, onlyBetter, readsLater, stillCounts, weighed, weighedAfter, type Hearing } from './how-hear.ts';
import { allOf, held, inFitness, setHow, weighedAlready } from './how-keep.ts';
import { byWords } from './how-lists.ts';
import { flat, inOrder, notSoOf, sameOne, standing, together, weighsAll } from './how-read.ts';
import type { HowOn, HowYouAre, Resting, Weighed } from './how-types.ts';
import { AS_YOU_LIKE, EASY, FINE, GLAD, GLAD_OF, JUST_REST, NOT_CHANGED, PLENTY, PUT_BACK, SHORTER, STILL_EASY, TELL_HURT, TELL_ILL, TELL_WELL, THIS_WEEK, YES, easySaid, easyTitle, notWhile, onDay, restSaid, saidFine, saidNo, saidYes, told_ } from './how-words.ts';
import { HOW } from './on.ts';
import { tellBetter, tellFitness } from './tell-fitness.ts';
import { whichWay } from './how-answer.ts';
import type { Asks } from './whole-types.ts';
import { WHOLE } from './whole.ts';

export { fitnessAgain, heardCare, howNow, isUnread, onlyBetter, readsLater, stillCounts, weighed, weighedAfter, type Hearing };
/** All that's known of them by what they've said, as it stands today. */
const known = (today: string): readonly HowYouAre[] => standing(allOf(held.peek()), today);

/* ---- what a page has of it ---- */
/** Whether any of it goes to somebody, so that nobody thinks that how they are goes with it. */
const goesOut = (m: Pick<Minded, 'reply' | 'change'>): boolean => [...m.change?.blocks ?? [], ...m.reply?.blocks ?? []].some((b) => b.b === 'draft') || !!m.change?.acts?.some((a) => (a as { id?: string }).id?.startsWith('act~')) || !!m.change?.steps.some((s) => s.do === 'rsvp' || s.do === 'settle' || s.do === 'draft');
const isCare = (m: Pick<Minded, 'reply'>): boolean => !!m.reply?.blocks.some((b) => b.id === 'care-now');
/** What a page has of it: the line, but never beside something that goes to somebody, and that they're expecting only where there's something to train by: nobody has to read that on every page there is. */
export function howOn(w: Weighed | null, m: Pick<Minded, 'reply' | 'change'>, today: string): HowOn | undefined { if (!HOW.on || !w?.is || w.how !== 'surely' || w.asks || w.owed || goesOut(m) || isCare(m)) return undefined; const of = [w.is, ...(w.also ?? [])].find((x) => told_(x) && (x.is !== 'expecting' || !!m.change && mayTrain(m.change))) ?? null, x = lineOf(of, today); return x.line ? x : undefined; }
/** The question by itself. Its answer is asked for by its two buttons, or in their own words. */
export const question = (w: Weighed, wants: string, today: string, easy?: Reply['blocks']): { reply: Reply; how: HowOn } | null => asksPage(w, wants, today, easy);
/** “I'm better now”, where that isn't certain: it's asked there and then. */
export const askNow = (w: Weighed, today: string): { reply: Reply; how: HowOn } | null => w.now ? asksPage(w, '', today, undefined, { still: true }) : null;

/** They've said how they are, or asked about a session of theirs, and there's one in their plan that isn't for somebody who's like that: a rest, or an easy one. Null: there's none that it could be. */
export async function restFor(o: { how: Weighed; asked: string; read: Read; clock: Clock }): Promise<{ reply: Reply; how: HowOn; day: string } | null> {
  const { how, asked, read, clock: c } = o; if (how.how !== 'surely' || how.owed || onlyToKnow(asked) || /* (what's to be said to somebody isn't asked of their own plan) */ suited(asked)[0]?.name === 'write_message' || !how.just && (onlyAsks(asked) || !trains(asked))) return null; const on = readWhen(asked, c, { asks: true }), about = trains(asked), { day } = on; if (!about && (how.is && !told_(how.is) || !day || doesSomething(asked))) return null;
  const s = await seenFor({ how, read, clock: c }), last = day ?? addDays(c.today, 3), all = [...s.sessions.values()].filter((x) => x.state === 'planned' && x.day >= (day ?? c.today) && x.day <= last && holds(how, x.sport)).sort((a, b) => a.day < b.day ? -1 : 1), it = all.find((x) => stops(how, x.sport) || !isGentle(sizeOf(x.workout, s.numbers), x.sport)); if (!it) return null;
  return restPage({ how, session: it, numbers: s.numbers, today: c.today, wants: asked });
}
/** “Glad you’re better”, and the one thing that might be left to do about it. */
export async function gladPage(o: { read: Read; clock: Clock }): Promise<Partial<Minded>> {
  const { today } = o.clock, left = known(today).filter((x) => !x.hush), title = left.length ? GLAD_OF : GLAD, has = held.peek()?.is ?? null; if (left.length) return { reply: { title, says: PLENTY, blocks: [], next: [THIS_WEEK] }, how: lineOf(left.find((x) => told_(x) && x.is !== 'expecting') ?? null, today) };
  await fitness(o.read, true); const off = offNow(), it = off && inFitness.peek() && !has ? await tellBetter(off, o).catch(() => null) : null; if (it) return { change: it.change, day: undefined, reply: { title: GLAD, says: `Fitness still has you as ${off!.kind === 'hurt' ? 'hurt' : 'not well'}, so your plan’s going round it.`, blocks: [], keep: TELL_WELL, next: [] } };
  const back = minded.peek().some((m) => m.state === 'done' && m.undo && m.how?.rest); return { reply: { title, says: 'Nothing in your plan has changed.', blocks: [], next: [THIS_WEEK, ...(back ? [PUT_BACK] : [])] } };
}

/* ---- the buttons, and what's said on one of its pages ---- */
/** What a press or a word on one of these pages comes to, with nothing thought about: an answer to the question, one of the two equal ways, an easier one still, or a word to Fitness. Null: it's none of those. `again`: what's to be asked now, as they'd asked it before the question; `well`: they've said that they are. */
export type Answered = { patch: Partial<Minded> } | { again: string; well?: true; /** just this once, as what it was asked of isn't something that they get better from */ but?: HowYouAre };
const bare = (t: string): string => flat(t).replace(/[.!?]+$/, '').replace(/^(?:ok|okay|no|please|then)[ ,]+/, '').replace(/ (?:please|then|instead)$/, ''), LADDER = [60, 45, 30, 20];
const HARDER = /^(?:make (?:it|that) |a bit |much )?hard(?:er)?$|^i(?:'d| would)?(?: still)? (?:want|rather|like) (?:to (?:do|ride|run|swim|have) )?(?:the|my|it|that)\b/, SHORT = /^(?:make (?:it|that) )?(?:even |a bit |much )?(?:shorter|less)$/, REST = /^(?:can i |could i |i'll |i will )?(?:just )?rest\b/, EASIER = /^(?:make (?:it|that) )?(?:an? )?(?:easy|easier|gentle)(?: one)?$|^go gently$/;
/** The one that they're to rest from or to take easy, as it is now. */
async function itsSession(r: Resting, read: Read): Promise<Session | null> { const got = await soon(read('session.get', { params: { id: r.session } })); return got && (got.session.state === 'planned' || got.session.state === 'missed') ? got.session : null; }
/** What a question has put by, without whatever else was in it that they've gone back and kept since: it isn't done twice. */
function leftOf(o: Once): Once { const did = new Set(minded.peek().flatMap((m) => m.state === 'done' && m.undo ? m.change?.steps.map((s) => s.id) ?? [] : [])), steps = o.change.steps.filter((s) => !did.has(s.id)); if (steps.length === o.change.steps.length) return o; const left = (all: Change['blocks']) => all.map((b) => b.b === 'rows' ? { ...b, items: b.items.filter((x) => !did.has(x.id.replace(/^step~/, ''))) } : b); return { ...o, change: { ...o.change, steps, blocks: left(o.change.blocks) }, ...(o.reply ? { reply: { ...o.reply, blocks: left(o.reply.blocks) } } : {}) }; }
/** `asks`: for an answer in words of their own, “A bit”, “No I haven't”, which the model's asked about with the question in hand (./how-answer.ts). The buttons, and a plain yes or no, never wait for that. */
export async function answered(o: { text: string; page: Minded | undefined; read: Read; clock: Clock; asks?: Asks }): Promise<Answered | null> {
  const got = await byRule(o), { page, asks } = o, text = o.text.trim(), on = page?.how, ways = page?.reply?.next ?? []; if (got || !HOW.on || !WHOLE.on || !asks || !page?.reply || page.state !== 'made' || !on?.asks && !on?.rest || ways.length !== 2 || isButton(text, page) || trains(text) || toDo(text, []) || doesSomething(text)) return got;
  const two = [ways[0]!, ways[1]!] as const, way = await whichWay({ question: [page.reply.title, page.reply.says].filter(Boolean).join(' '), ways: two, said: text, asks }); if (!way) return null;
  // (it can only ever make things easier by itself. That they're fine has to be in their own words as well, as the lists hear nothing at all in “A bit”: a plain no first, where that's what was asked, or that they're well. Anything else, and it's taken as whatever they say next is)
  if (way === FINE || on.asks && way === ways[1]) { const its = byWords(text, o.clock.today), no = !!on.asks && saidNo(text.split(/[\s,.;:!–—-]+/)[0] ?? ''); if (on.asks?.is.worse || on.rest && known(o.clock.today).some((x) => x.worse) || its.how !== 'no' || !no && !its.fine && !its.well) { if (its.how !== 'no') return null; /* (said too loosely to be taken for that, as “not really” is: it's asked once more, with what they wanted still there, and nothing's let go of) */ return { patch: { reply: { ...page.reply, says: PRESS_ONE }, how: on, ...(page.once ? { once: page.once } : {}) } }; } } return byRule({ ...o, text: way, typed: o.text });
}
/** Said where what they've said might be that they're well, and might not. */
export const PRESS_ONE = 'So that it’s certain, press the one that’s so.';
/** One of the page's own buttons, to the letter. */
const isButton = (text: string, page: Minded): boolean => !!page.reply?.next.includes(text);
/** `typed`: what they really said, where `text` is the button that it comes to. */
async function byRule(o: { text: string; page: Minded | undefined; read: Read; clock: Clock; typed?: string }): Promise<Answered | null> {
  if (!HOW.on) return null; const said_ = o.typed ?? o.text, weighedBy = () => { weighedAlready.add(o.text); weighedAlready.add(said_); }, pressed = WHOLE.on && !!o.page && isButton(o.text.trim(), o.page); const { page, read, clock: c } = o, { today } = c, text = o.text.trim(), t = bare(text), on = page?.how, all = known(today), now = all[0] ?? null, line = (is: HowYouAre | null) => lineOf(is, today);
  if (text === TELL_ILL || text === TELL_HURT) { const is = all.find((x) => !x.asks && x.is === (text === TELL_ILL ? 'ill' : 'hurt')) ?? null, it = is && await tellFitness(is, { read, clock: c }).catch(() => null); if (it) return { patch: { change: it.change, reply: it.reply, how: line(is), ...(it.day ? { day: it.day } : {}) } }; await fitness(read, true); return { patch: { reply: { title: inFitness.peek() ? 'Fitness has that already' : 'Fitness couldn’t be told just now', says: inFitness.peek() ? 'Your plan’s going round it.' : 'Nothing’s been changed. Try again in a while.', blocks: [], next: [] }, how: line(is) } }; }
  if (text === TELL_WELL) { await fitness(read, true); const off = offNow(), it = off && await tellBetter(off, { read, clock: c }).catch(() => null); return { patch: it ? { change: it.change, reply: it.reply, ...(it.day ? { day: it.day } : {}) } : { reply: { title: 'Fitness has you as well', says: 'Nothing’s been changed.', blocks: [], next: [THIS_WEEK] } } }; }
  if (!on || page.state !== 'made' && page.state !== 'done') return null; const fine = pressed ? text === FINE || !!on.asks && text === page.reply?.next[1] : saidFine(text), no = !pressed && saidNo(text), { asks, rest } = on;
  if (asks && page.state === 'made') {
    if (pressed ? !fine && (text === YES || text === page.reply?.next[0]) : saidYes(text) || text === YES) {
      const its = all.find((y) => sameOne(y, asks.is)) ?? asks.is, { asks: _, fine: __, ...x } = its, is: HowYouAre = { ...x, by: 'them', still: today }; weighedBy(); void setHow(inOrder([is, ...all.filter((y) => y !== its)])); const by = page.once && leftOf(page.once); if (by) return { patch: { change: by.change, reply: by.reply ?? { title: easyTitle(MOST.minutes, by.day, today), blocks: by.change.blocks, next: [] }, ...(by.picture ? { picture: by.picture } : {}), ...(by.day ? { day: by.day } : {}), how: line(is) } };
      if (!asks.opened && asks.wants) return { again: asks.wants }; await fitness(read, true); return { patch: { reply: { title: 'Take it easy, then', says: 'It’s kept until you say otherwise.', blocks: careBlocks(is, today), next: inFitness.peek() ? [] : tells(is) }, how: line(is) } };
    }
    // (a baby on the way is never over by their being fine: they have it as they'd asked for it, this once, and it's only let go of when they've said so again on another day)
    if (fine || no) { const but = asks.is.is === 'expecting' ? all.find((y) => y.is === 'expecting') : undefined; if (but) { weighedBy(); void setHow(but.fine && but.fine < today ? all.filter((y) => y !== but) : all.map((y) => y === but ? { ...but, asks: true as const, fine: today } : y)); return asks.wants ? { again: asks.wants, well: true, but } : { patch: { reply: { title: AS_YOU_LIKE, says: NOT_CHANGED, blocks: [], next: [THIS_WEEK] } } }; }
      await cleared(said_, c, asks.is); return asks.wants && !asks.opened ? { again: asks.wants, well: true } : { patch: await gladPage(o) }; } return null;
  }
  const waits = !rest && !!on.wants && page.state === 'made' && !page.change; if (!waits && !rest || page.state !== 'made') return null;
  // (“no” here is to what's offered, and is no word of how they are. What's been put forward is put away by it, as anywhere: ../mind/mind.ts, `atOnce`)
  if (no) return page.change ? null : { patch: { reply: { title: AS_YOU_LIKE, says: NOT_CHANGED, blocks: [], next: page.reply?.next ?? [] }, how: on } };
  if (fine) { const baby = all.some((x) => x.is === 'expecting' && !x.hush); await cleared(said_, c); if (baby && !known(today).some((x) => x.is !== 'expecting')) return { patch: { reply: { title: STILL_EASY, says: PLENTY, blocks: [], next: rest ? page.reply?.next ?? [] : [THIS_WEEK] }, how: on } }; return waits ? { again: on.wants!, well: true } : { patch: await gladPage(o) }; }
  if (!rest) return null; const w = heldBy(weighsAll(all, today))!, { is } = w, isRest = REST.test(t) || t === bare(JUST_REST), shorter = SHORT.test(t) || t === bare(SHORTER), easier = text === EASY || EASIER.test(t), harder = HARDER.test(t); if (!isRest && !shorter && !easier && !harder) return null;
  const what = `“${rest.name}”`, none = stops(w, rest.sport), two = [restSaid(rest, today), ...(none ? [] : [EASY])], kept: HowOn = { ...line(is), rest };
  if (harder) { const q = w.asks ? asksPage(w, `Make “${rest.name}” harder`, today) : null; if (q) return { patch: { reply: { ...q.reply }, how: { asks: { ...q.how.asks!, wants: '' } } } }; return { patch: { reply: { title: notWhile(told_(is)), says: none ? 'A rest is plenty.' : 'An easy hour, or a rest, is plenty.', blocks: careBlocks(is, today), next: two }, how: kept, day: rest.day } }; }
  const s = await itsSession(rest, read); if (!s) return { patch: { ...waitPage({ how: w, today, blind: true }) } };
  const steps = (add: Change['steps'], more: Partial<Change>): Change => ({ steps: add, blocks: [], keep: 'Keep it', day: rest.day, parts: [], ...more }), gone: Change['steps'][number] = { id: `rest-${s.id}`.slice(0, 40), do: 'remove', target: s.id, say: `${what.slice(0, 60)} comes out of your plan.`, args: { version: s.version } };
  if (isRest || none) { const title = restSaid(rest, today); return { patch: { change: steps([gone], { keep: title }), reply: { title, says: `${what} comes out of your plan.`, blocks: [], keep: title, next: [] }, how: kept, day: rest.day } }; }
  const minutes = !shorter ? rest.minutes : LADDER.find((m) => m < rest.minutes); if (!minutes) return { patch: { reply: { title: 'That’s as short as it’s worth', says: 'Rest instead?', blocks: [], next: [restSaid(rest, today)] }, how: kept, day: rest.day } };
  const seen = await seenFor({ how: w, read, clock: c }), work = easyOne(rest.sport, minutes); if (!work) return { patch: { ...waitPage({ how: w, today }) } }; const long = sizeOf(work, seen.numbers)?.minutes ?? minutes, d = easyDrawn('easy', work, seen.numbers), keep = `${easySaid(rest, today).charAt(0).toUpperCase()}${easySaid(rest, today).slice(1)}`, starts = s.starts && rest.day === s.day ? s.starts : undefined;
  const it: Change['steps'][number] = { id: `easy-${s.id}`.slice(0, 40), do: 'training', say: `${easyTitle(long, rest.day, today)}, in place of ${named(rest.name)}.`, training: { what: 'session', day: rest.day, ...(starts ? { starts } : {}), workout: work } as NonNullable<Change['steps'][number]['training']> };
  return { patch: { change: steps(rest.day === s.day ? [it] : [gone, it], { blocks: d.blocks, picture: d.picture, keep }), picture: d.picture, reply: { title: easyTitle(long, rest.day, today), says: `In place of ${what}.`, blocks: [...d.blocks, ...careBlocks(is, today)], keep, next: [...(LADDER.some((m) => m < minutes) ? [SHORTER] : []), JUST_REST] }, how: { ...kept, rest: { ...rest, minutes } }, day: rest.day } };
}
/** They've said that they're fine. `of`: it was only asked of this one. Otherwise it's as if they'd said so by itself: a cold's gone by that, and a knee that's one thing of several is only asked about. What was made of words of theirs that weren't so isn't made of them again. */
async function cleared(said: string, c: Clock, of?: HowYouAre): Promise<void> {
  const { today } = c, all = known(today), got = of ? all.filter((x) => !sameOne(x, of)) : together({ words: byWords(FINE, today), model: null, had: all[0] ?? null, also: all.slice(1), said: FINE, today }).all ?? all, gone = all.filter((x) => !got.some((y) => sameOne(x, y)));
  weighedAlready.add(said); for (const m of minded.peek()) if (m.asked) weighedAlready.add(m.asked); await setHow(got, { well: Date.now(), not: gone.flatMap((x) => x.asks || x.by === 'model' ? notSoOf(x, today) : []) });
}
/** What could be said next to have Fitness go round it. */
const tells = (is: HowYouAre | null): string[] => is?.is === 'ill' ? [TELL_ILL] : is?.is === 'hurt' ? [TELL_HURT] : [];
/** What a page says once a rest or an easy one's been kept (../mind/talk-after.ts has the rest). */
export function restAfter(m: Pick<Minded, 'how' | 'change'>, today: string): { title: string; next: string[] } | undefined { const r = m.how?.rest, c = m.change; if (!HOW.on || !r || !c) return undefined; const is = known(today)[0] ?? null, day = onDay(r.day, today).replace(/^on /, ''), title = `${day.charAt(0).toUpperCase()}${day.slice(1)}’s ${c.steps.some((s) => s.do === 'training') ? 'an easy one' : 'a rest day'}`; return { title, next: inFitness.peek() || is?.asks ? [] : tells(is) }; }
