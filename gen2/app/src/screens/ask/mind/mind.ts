// Ask's mind: what somebody asks goes to the model on their phone, with InFlite's own look-ups, and what comes back is shown here as it's
// found and as it's written. Whatever it would change waits for them. Keeping it goes the way every plan of Ask's does, so that it's
// checked, written down and can be put back; dropping it changes nothing. Where there's no model, or it fails, Ask's own rules answer.
import { load } from '../../../load.ts';
import type { Records } from '../records.ts';
import { cutTo, theBrain } from './brain.ts';
import { isOurs, movedSince, renewed, retold, toldBy, wordsIn } from './change.ts';
import type { Block, Find } from '../../../native/parts-mind.ts';
import { dayAt } from '../../../parts/words.ts';
import type { Clock } from '../when.ts';
import { MEMORY, remembering } from './looks-own.ts';
import { readerOver } from './reading.ts';
import { cutShort, replyOfTurn } from './reply.ts';
import { CARE, careBlock, careFor } from './coach-care.ts';
import { at, mine as its, minded, patch, put, trim, waitingIn, whenOut } from './store.ts';
import { TRY_AGAIN, helped, readied, same, think, type Question, type Thought } from './thinking.ts'; import { LASTS, type Talk } from './going-on.ts';
import { afterOf } from './talk-after.ts'; import { onceOf, putAgain, sameThing as sameOne } from './talk-back.ts'; import { freshened, isStale } from './talk-fresh.ts'; import { givenOf, unsaid } from './talk-given.ts'; import { carried, couldnt, heldTo, instead, joinedOn, only, takenOver, type Joined } from './talk-join.ts'; import { bringTalk, dropTalk, goesNow, holdNow, isBrought } from './talk-keep.ts'; import { against, letBy, limitsNow, limitsOf, mayName, without } from './talk-limits.ts';
import { byHand, mender } from './talk-move.ts'; import { isAsking, sortOf } from './talk-sort.ts'; import type { Limit } from './talk-types.ts'; import { noneSending, tenSeconds, willSend, wontSend } from './talk-wait.ts';
import type { Brain, Change, Ctx, Did, Minded, Partly, Read, Reply, Run, Turned } from './types.ts';
import { waitingSaid } from './words.ts';
import { fromBefore, wellnessNow } from './well.ts';
import { onlyAsks } from './asked-for.ts'; import { trains } from './coach-care.ts'; import { toDo } from './effort.ts'; import { noting } from './step-from.ts';
import { hasPassed, mayTrain, throughGate } from '../next/gate.ts'; import { bringHow, held, inFitness } from '../next/how-keep.ts'; import type { Gated, Weighed } from '../next/how-types.ts'; import { NOT_AT_BEST, TELL_HURT, TELL_ILL, TELL_WELL } from '../next/how-words.ts'; import { answered, askNow, fitnessAgain, gladPage, heardCare, howNow, howOn, isUnread, onlyBetter, readsLater, restAfter, restFor, stillCounts, weighed, weighedAfter, type Hearing } from '../next/how-you-are.ts'; import { fitness } from '../next/how-fitness.ts'; import { isUnsorted, mayMove, namesIn, sortNames } from '../next/gate-things.ts'; import { without as sayable } from '../next/how-out.ts'; import { readLetter } from '../next/letter.ts'; import { asksOf, small, writesOnce } from '../next/small.ts'; import { rewritten } from '../next/rewrite.ts'; import { WHOLE } from '../next/whole.ts'; import type { SmallAsk } from '../next/whole-types.ts'; import { toldOf } from './others.ts'; import { weighsAll } from '../next/how-read.ts'; import { allIn } from '../next/gate-sums.ts'; import { careBlocks, lineOf } from '../next/gate-pages.ts'; import { HOW } from '../next/on.ts'; import { FACTS } from '../next/facts-on.ts'; import { byFacts, heldAnswer } from '../next/page.ts'; import { ofFigure } from '../next/sort.ts'; import { redone } from '../next/redone.ts'; import { sayOf } from '../next/lines.ts';

export { minded }; export { mine } from './store.ts';
/** What the trial puts in place of everything that's really theirs: with it nothing's read from InFlite, put on the page, or kept. */
export interface Tried { r: Records; brain: Brain; read: Read; known: string[]; before?: Minded[]; today?: string[]; change?: Change; seen?: Ctx['seen']; signal?: AbortSignal; live?: Run['live']; looking?: Run['looking']; /** how they are, as it was weighed, and whether what comes of it goes through the gate, so that what's marked is what they'd see */ how?: Weighed; gate?: true }
export interface Asking { on: string; /** the one on the page when they asked: an offer of InFlite's own is only gone on from once it's been opened */ of?: string; pic?: string; /** the words read off that picture */ words?: string; /** the figure on that page that they were holding when they said it, by its fact (../next/page.ts) */ fig?: string; trial?: Tried }

/** What's put forward so far goes with it, so that stopping it doesn't leave a change on the page with no way to keep it. */
interface Going { id: string; stop: AbortController; change?: Change; /** what was waiting, which this may be taking in */ from?: string; /** why what's put forward can't be, by what they've said: stopped part of the way, it's held to that as well */ bad?: (c: Change) => Reply | null; /** they only asked something of what waits */ asks?: boolean; /** they've said something more */ over?: boolean; /** the words read off a picture that went with it */ words?: string; /** whether something they said in it is to hold from now on. Undefined: it isn't known yet */ holds?: boolean; /** they're known to be well, so what's put forward needn't be held to that before they see it */ free?: boolean }
let going: Going | null = null;
/** What they'd said that nothing had come of yet when they said something more: the two are asked together, so neither's lost. */
let overtaken: { asked: string; pic?: string; words?: string } | null = null;
/** Both, as one thing said: "Move my ride to ten, and tell Ada". */
const together = (a: string, b: string): string => { const has = (s: string) => s.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim(); return !a || has(a) === has(b) ? b : /^(?:and|but|or|no|not)\b/i.test(b) ? `${a.replace(/[\s,.]+$/, '')}, ${b.charAt(0).toLowerCase()}${b.slice(1)}` : `${/[.!?…]$/.test(a) ? a : `${a}.`} ${b}`; };
/** What's been said that the next question may go on from (./going-on.ts): after which answer, and how InFlite stood when that was asked. Anything they keep, put back or put away is the end of it, and so is going. */
let talk: { after: string; at: number; stirred: number; of: Talk } | null = null, isReadied = false;
/** The second reader's look at something they said, once its page was made: it's let go of as they say more, as the phone does one thing at a time. */
let later: AbortController | null = null;
const data = () => load.quietly(() => import('../../../data.ts')), talking = () => load.quietly(() => import('../talk.ts')), why = async (e: unknown): Promise<string> => { try { return (await data()).failed(e).message; } catch { return 'That couldn’t be done just now. Try again.'; } };
/** Signed out, there's nothing left of it, and nothing that's still being thought about. */
whenOut(() => { going?.stop.abort(); going = null; later?.abort(); later = null; overtaken = null; talk = null; isReadied = false; noneSending(); });
/** What's said long after is hardly ever about what was. */
export const LONG_AGO = 2 * 3600e3;
/** What's been said so far, as the model has it. Of an earlier day, or from hours ago, only what they asked: what was true of "tomorrow" then isn't now. */
export const turnsOf = (all: readonly Minded[], c?: Clock): Turned[] => all.filter((m) => m.reply && m.state !== 'wrong').slice(-5).map((m, i, us) => c && (dayAt(c.zone, m.at) !== c.today || c.now - m.at > LONG_AGO) ? { asked: m.asked || '(a picture)', said: '', old: true } : { asked: m.asked || '(a picture)', said: cutTo([m.reply!.title, m.reply!.figure, m.reply!.says, ...m.reply!.blocks.flatMap((b) => unsaid(b) ? [] : b.b === 'words' ? [b.text] : b.b === 'list' ? [b.items.join(', ')] : b.b === 'finds' ? b.items.map((f) => [f.title, f.detail].filter(Boolean).join(': ')) : [])].filter(Boolean).map((x) => String(x).replace(/[.\s]+$/, '')).join('. '), 640), ...(m.change ? { change: waitingSaid(m.change).join('; ') } : {}), ...(m.facts?.length && i >= us.length - 2 ? { facts: m.facts } : {}), ...(FACTS.on && m.built ? { built: { ask: m.built.ask, title: m.built.title.id } } : {}), ...wroteIn(m) });
/** What its messages were written from, and what was kept out of them. */
const wroteIn = (m: Minded): Pick<Turned, 'wrote'> => { const all = WHOLE.on ? wordsIn(m.change ?? m.once?.change ?? {}).flatMap((w) => w.points ? [{ points: w.points, kept: w.kept ?? [] }] : []) : []; return all.length ? { wrote: all } : {}; };
/** All they've asked lately, answered or not: somebody who said this morning that they've a fever still has one, whatever's been asked since. What they said before today is marked as that, as a broken ankle's still broken and a cold may have gone (./well.ts). */
export const sinceThen = (all: readonly Minded[], c: Clock): string[] => all.flatMap((m) => !m.asked ? [] : dayAt(c.zone, m.at) === c.today || c.now - m.at < 12 * 3600e3 ? [m.asked] : fromBefore(m.asked, (c.now - m.at) / 3600e3));
const blank = (id: string, asked: string, o: Asking): Minded => ({ id, asked, on: o.on, at: Date.now(), state: 'look', busy: o.pic ? 'Looking at your picture' : 'Thinking', finds: [], ...(o.pic ? { pic: o.pic } : {}) });

/** Words enough on a picture to say what it's of by themselves. */
const many = (words: string): boolean => (words.match(/[\p{L}\d]+/gu) ?? []).length >= 12;
const now_ = () => load.quietly(() => import('../../../parts/now.ts'));
/** The first names of who they know, for one that's said in small letters. Only looked for where one might have been. */
const whoKnown = async (all: readonly Minded[]): Promise<string[]> => !all.some((m) => mayName(m.asked)) ? [] : load.quietly(() => import('../reads.ts')).then((x) => x.reads().people()).then((p) => p.filter((x) => x.kind !== 'business').map((x) => x.name.split(' ')[0]!), () => []);
/** Long enough for a talk that was going on to be brought back, before the first thing's asked. It's never waited for past that: it joins what's here when it comes. */
const SOON = 600;
/** Asks it. What's given back is what's on the page once it's finished. It never throws. */
export async function mind(text: string, o: Asking): Promise<Minded> {
  const own = text.trim(), id = crypto.randomUUID(); if (o.trial) return tried(blank(id, own.slice(0, 2000), o), o.trial); if (!isBrought() || HOW.on) { let t: ReturnType<typeof setTimeout>; await Promise.race([Promise.all([isBrought() ? undefined : bringTalk().then(() => otherwise()), bringHow()]), new Promise((ok) => { t = setTimeout(ok, SOON); })]); clearTimeout(t!); }
  const lately = talk; stopMind(true); const cut = overtaken, whole = cut ? together(cut.asked, own) : own, asked = whole.slice(0, 2000), both = whole !== own; overtaken = null; if (cut?.pic && !o.pic) o = { ...o, pic: cut.pic, ...(cut.words ? { words: cut.words } : {}) }; const first = blank(id, asked, o), stop = new AbortController(), { signal } = stop, on = () => !signal.aborted && !!at(id), theirs = minded.peek().filter(its), open = theirs.find((m) => m.first && m.id === o.of), said = theirs.filter((m) => !m.first), was = [...said.filter((m) => !m.heard), ...(open ? [open] : [])], wait_ = waitingIn(was), page = was.find((m) => m.id === o.of && m.reply) ?? was.findLast((m) => m.reply && m.state !== 'look'), mine: Going = going = { id, stop, ...(wait_ ? { from: wait_.id } : {}), ...(o.words ? { words: o.words } : {}) }; put({ ...first, ...(page ? { of: page.id } : {}) }); trim(); /* (their words are noted now: it's as they wait that InFlite's put away) */ void holdNow(); let wait = wait_, owed: (() => void) | undefined;
  try {
    // (whatever else they've asked for, and whether or not there's a model here)
    const care = careFor(asked, said.slice(-5).map((m) => m.asked)); if (care && !care.other) { patch(id, { state: 'made', busy: undefined, sort: page ? 'on' : 'new', reply: helped(careBlock(care.say)) }); /* (and it's kept, or the next thing they asked for would be as hard as they liked) */ if (HOW.on && careFor(asked)) heardCare(asked, (await now_()).nowHere().today); return at(id)!; }
    const clock = (await now_()).nowHere(); let hw: Weighed | null = null, wants_: string | undefined;
    // (a press or a word on one of the pages about how they are needs no thinking about: ../next/how-you-are.ts)
    if (HOW.on && !both && (page?.how || [TELL_ILL, TELL_HURT, TELL_WELL].includes(own))) {
      const from = await data(), read = readerOver(from, signal), a = await answered({ text: own, page, read, clock, ...(WHOLE.on ? { asks: async (o: SmallAsk) => small({ ...o, brain: await theBrain(), signal }) } : {}) }); if (!on()) return ended(id);
      if (a && 'patch' in a) return await pressed(id, a.patch, page, read, clock, on); if (a) { wants_ = a.again; hw = await howNow({ ...await heardOf(clock), read, clock, brain: isUnread() ? await theBrain() : null }); if (!on()) return ended(id); /* (a baby on the way isn't got better from: they've said that it's fine for this one, and it's for no other) */ if (a.but && hw) { const rest = allIn(hw).filter((x) => x.is !== 'expecting'); hw = rest.length ? weighsAll(rest, clock.today) : { how: 'no', is: null }; } if (a.well) for (const x of minded.peek()) if (x.id === page?.id && x.once) patch(x.id, { once: undefined }); }
    }
    /* (what couldn't be for something they'd said is asked for once more by saying that it can: "Sunday is fine after all". And what couldn't be finished is asked for again by trying it again) */ const wants = wants_ ?? (page?.reply?.next[0] === asked && page.asked && (asked === TRY_AGAIN || / after all$/.test(asked)) ? page.asked : asked), rules = sortOf(wants, page, clock), sorted = o.pic ? { sort: page ? 'on' as const : 'new' as const, sure: false } : /* (two things said at once aren't surely either) */ { ...rules, sure: rules.sure && (!both || rules.sort === 'new') }, all = limitsOf([...said, first], clock, await whoKnown([...said, first])), limits = limitsNow(all, wants, clock, [wait?.change, page?.change]); mine.holds = all.some((l) => l.of === id); if (!on()) return ended(id); patch(id, { sort: sorted.sort });
    mine.bad = (c) => { const l = against(limits, c, clock)[0]; return l ? l.of === id ? instead(l) : couldnt(without(l, clock)) : null; }; /* (and a question changes nothing, wherever it's stopped) */ mine.asks = !!wait && sorted.sort === 'ask' && sorted.sure;
    if (wants_ === undefined && await atOnce(own, id, was)) return at(id) ?? first; const seen: Ctx['seen'] = o.pic ? { words: o.words ?? '', pic: o.pic } : undefined, [brain, { reads }, { facts }, from] = await Promise.all([theBrain(), load.quietly(() => import('../reads.ts')), load.quietly(() => import('../memory.ts')), data()]);
    if (!on()) return ended(id); const r = reads(), known = await facts(), read = readerOver(from, signal), given = givenOf({ all: was, ...(page ? { on: page } : {}), limits: limits.filter((l) => l.of !== id), clock, size: brain?.size ?? 'small' }), today = sinceThen(said, r.clock), c: Ctx = { r, signal, asked: wants, before: given.before, on: o.on, known, read, write: WHOLE.on && brain ? writesOnce(brain, signal) : async () => null, today, ...(WHOLE.on && brain ? { small: asksOf(brain, signal), size: brain.size } : {}) };
    if (!on()) return ended(id); const still = new Set(said.filter(stillCounts).map((m) => m.asked)), hear: Hearing = { asked: wants_ === undefined ? wants : '', before: given.before.filter((b) => still.has(b.asked)), today: sinceThen(said.filter(stillCounts), r.clock), known, plain: onlyAsks(wants), trains: trains(wants) || toDo(wants, given.before) || !!wait && mayTrain(wait.change), does: toDo(wants, given.before) || !!wait && (mayTrain(wait.change) || isUnsorted(wait.change)), brain, read, clock, signal };
    if (HOW.on) {
      hw ??= await weighed(hear); if (!on()) return ended(id); if (hw) c.how = hw.how; if (readsLater(hear)) owed = () => { if (readsLater(hear)) after_(id, hw!, hear, clock.today); }; mine.free = hw?.how === 'no' && (hear.trains || !brain) && !(brain && isUnread());
      // (what waits is held to it first, so that whatever they've said of it is said of what it is by now)
      if (wait && hw && hw.how !== 'no' && !hasPassed(wait.change)) { await regate(wait.id); if (!on()) return ended(id); wait = waitingIn(was.flatMap((m) => at(m.id) ?? [])); }
      if (hw?.now && onlyBetter(wants)) { const its = askNow(hw, clock.today); if (its) { patch(id, { state: 'made', busy: undefined, ...its }); return at(id) ?? first; } }
      if (hw?.cleared && onlyBetter(wants)) { const its = await gladPage({ read, clock }); if (!on()) return ended(id); if (its.change) for (const x of minded.peek()) if (x.id !== id && x.reply?.title === its.reply?.title && x.change && x.state === 'made') void letGo(x.id); patch(id, { state: 'made', busy: undefined, ...its }); return at(id) ?? first; }
    }
    /** Held to how they are, and the line that says it: what's put forward, or the page they'd rather have where nothing is. Null: they've stopped it, or said more. */
    const through = async (p: Partial<Minded>): Promise<Partial<Minded> | null> => {
      if (!HOW.on || !hw || p.reply?.blocks.some((b) => b.id === CARE)) return p; const { change: x, reply } = p;
      if (x && reply && !hasPassed(x)) { /* (which of the names in it are theirs to do comes first: nobody's dentist waits for the rest) */ if (brain && isUnsorted(x)) await sortNames(x, brain, signal); if (!on()) return null; if ((mayTrain(x) || namesIn(x).some(mayMove)) && wants_ === undefined) hw = await weighedAfter(hw, hear); if (!on()) return null; const g = await throughGate({ change: x, reply, how: hw, read, clock, wants, brain, signal }); if (!on()) return null; if (g.is !== 'same') p = { ...p, ...gives(g) }; }
      else if (!x) { const rest = await restFor({ how: hw!, asked: wants, read, clock }).catch(() => null); if (!on()) return null; if (rest) p = { ...p, reply: rest.reply, how: rest.how, day: rest.day, picture: undefined, finds: [] }; }
      if (p.how) return p; const how = howOn(hw, { ...(p.reply ? { reply: p.reply } : {}), ...(p.change ? { change: p.change } : {}) }, clock.today); return how ? { ...p, how } : p;
    };
    const settle = async (j: Joined, more: Partial<Minded> = {}): Promise<Minded> => { const x_ = j.patch.change, let_ = x_ && x_ !== wait?.change ? letBy(all, x_, clock) : []; if (let_.length) j.patch.change = { ...x_!, let: let_ }; const p = await through({ ...j.patch, ...more }); if (!p) return ended(id, mine); /* (a title that isn't the one its facts are of holds none of them) */ if (p.built && (p.reply?.title !== sayOf(p.built.title, p.built.facts) || p.how?.rest)) p.built = undefined; if (j.takes && wait && /* (held back by how they are, what waited is still there to be kept) */ !(HOW.on && x_ && !p.change)) void letGo(wait.id); /* (nor is there ever a second gold for one thing) */ if (p.change) for (const x of minded.peek()) if (x.id !== id && !x.first && x.change && x.state === 'made' && sameOne(x.change, p.change)) void letGo(x.id); patch(id, { state: 'made', busy: undefined, ...p }); if (asked) (await talking()).noted(id, asked); return at(id) ?? first; };
    /** What's asked, for whoever's to answer it. */
    const question = (): Omit<Question, 'brain'> => { /* (only where there's something to train by: nobody's cold is anything to do with their dentist) */ const unwell_ = !!hw && hw.how !== 'no' && hear.trains; return { asked: wants, on: o.on, r, read, known, before: given.before, ...(given.holds.length || unwell_ ? { holds: [...given.holds, ...(unwell_ ? [NOT_AT_BEST] : [])] } : {}), today, ...(hw ? { how: hw.how } : {}), ...(whole.length > 2000 ? { part: true as const } : {}), ...(wait ? { change: wait.change } : {}), ...(seen ? { seen } : {}), signal, found: (finds, busy, picture) => { if (on()) patch(id, { finds, busy: busy ?? at(id)?.busy, ...(picture ? { picture } : {}) }); } }; };
    // (only what's to be different: it's worked into what waits, or into what's just been kept, with nothing to wait for)
    const sure = sorted.sort === 'change' && sorted.sure && !o.pic; let hand: Promise<Joined | null> | undefined; const byRules = () => hand ??= byHand(c, { id, ...(page ? { page } : {}), ...(wait ? { wait } : {}), limits }).then((j) => { /* (and whether that's still in time, where that's what the page was about) */ const x = FACTS.on && page?.built && j?.sort === 'change' && j.patch.change && j.patch.reply ? redone(page.built, page.reply, { change: j.patch.change, reply: j.patch.reply }, clock) : null; return x ? { ...j!, patch: { ...j!.patch, ...x } } : j; }).catch(() => null), fits = (j: Joined) => !j.takes || !!wait && at(wait.id)?.change === wait.change;
    // (said of a figure they're holding, and of nothing else: where it's from is on the page already)
    if (FACTS.on && o.fig && page?.built && !both && sorted.sort === 'ask' && sorted.sure && ofFigure(wants, page.built.facts.find((f) => f.id === o.fig), clock)) { const reply = heldAnswer(page.built, o.fig); if (reply) return await finish({ reply, finds: [], ...(wait ? { change: wait.change } : {}) }); }
    // (a sheet or a message that's on the page is changed where it is: ../next/rewrite.ts)
    if (WHOLE.on && brain && page && !o.pic) { const got = await rewritten({ id, said: wants, page, ...(wait ? { wait } : {}), sort: sorted, c, brain, signal, wary: !!hw && hw.how !== 'no', known, limits, byHand: byRules, busy: () => { if (on()) patch(id, { busy: 'Changing it' }); }, live: (reply) => { if (on()) patch(id, { reply, busy: undefined }); } }).catch(() => null); if (!on()) return ended(id); if (got && 'wrong' in got) { patch(id, { state: 'wrong', busy: undefined, reply: undefined, wrong: got.wrong }); return at(id) ?? first; } if (got && fits(got)) return await settle(got); }
    if (sure) { const got = await byRules(); if (!on()) return ended(id); if (got && fits(got)) return await settle(got); }
    if (!brain) { if (o.pic && !asked) { patch(id, { state: 'wrong', busy: undefined, wrong: 'That picture can’t be read just now. Say what it’s about, and it can be put in by hand.' }); return at(id) ?? first; } const made = FACTS.on && !o.pic ? await byFacts({ ...question(), brain: null }) : null; if (!on()) return ended(id); return made?.reply ? await finish({ ...made, reply: made.reply }) : await plainly(id, wants, signal, undefined, through); }
    // (what's written on a picture is somebody else's, so it's read by itself, and only pieces of it go on to whoever can look things up. With hardly a word on it, it's the picture that says what it's of)
    if (WHOLE.on && seen && many(seen.words)) { seen.read = await readLetter({ text: toldOf(seen.words, '\n\n').text, name: 'The picture', asked: wants, asks: c.small, size: brain.size }); if (!on()) return ended(id); }
    const stirred = from.stirred.peek(), last = was.at(-1), goes = lately && last === page && last?.id === lately.after && last.state === 'made' && !last.change && lately.stirred === stirred && Date.now() - lately.at < LASTS ? lately.of : undefined;
    const got = await think({ ...question(), brain, ...(seen?.read ? { blind: true as const } : {}), ...(goes ? { talk: goes } : {}), live: (reply, change) => { if (!on()) return; /* (nothing that's still to be held to how they are is on the page for a moment as something else, nor where another page may take its place) */ if (HOW.on && hw && (change && !hasPassed(change) && !mine.free || hw.how === 'surely' && hw.just)) { patch(id, { busy: change ? 'Making it' : at(id)?.busy }); return; } if (change) mine.change = change; patch(id, { reply, busy: undefined }); } }).catch(() => null);
    if (!on()) return ended(id, mine); if (!got?.reply) return await plainly(id, wants, signal, got ?? undefined, through);
    const short = [...r.short].join(' '); /* (something that came while it was being thought about isn't in it, nor is what couldn't be read) */ if (got.talk && !short && from.stirred.peek() === stirred) talk = { after: id, at: Date.now(), stirred, of: got.talk }; return await finish({ ...got, reply: got.reply }, short);
    /** What came of it, on the page. `short`: what of theirs couldn't be read. */
    async function finish(got: Thought & { reply: Reply }, short = [...r.short].join(' ')): Promise<Minded> {
      // (which it is, and so what's on the page and what becomes of what was waiting: ./talk-join.ts. What's put forward is held to all that they've said in this talk)
      let j = joinedOn({ asked: wants, sort: sorted, ...(page ? { page } : {}), ...(wait ? { wait } : {}), got, clock }); const x = j.patch.change; if (x) { const was_ = wait?.change ?? { steps: [], blocks: [], keep: '' }, ok = await heldTo({ limits, own: id, change: x, reply: j.patch.reply!, clock, mend: mender(c, x, was_, j.patch.reply!.next) }); if (!on()) return ended(id, mine); j = 'no' in ok ? refused(j, ok.no, x, limits, got.reply) : { ...j, patch: { ...j.patch, change: ok.change, reply: ok.reply } }; }
      const { reply } = j.patch; return await settle(j, { ...(short && reply ? { reply: { ...reply, blocks: [...reply.blocks, { id: 'short', b: 'words', text: short, quiet: true }] } } : {}), ...(got.facts ? { facts: got.facts } : {}), ...(got.sheet ? { sheet: got.sheet } : stillOn(page, reply)), ...(got.built && j.patch.change === got.change ? { built: got.built } : {}) });
    }
    /** It can't be done without going against something they've said: it isn't offered, and what waited is as it was, unless that's just what they've ruled out. */
    function refused(k: Joined, no: Reply, x: Change, all: readonly Limit[], said: Reply): Joined { const w_ = wait, stays = w_ && k.takes && x !== w_.change && !against(all, w_.change, clock).length; return { sort: 'ask', takes: !!stays, patch: { sort: 'ask', finds: [], picture: undefined, ...(stays ? takenOver(w_, no) : {}), ...(stays ? { reply: { ...takenOver(w_, no).reply!, next: no.next } } : { reply: w_ && x === w_.change ? only(said, x) : no }) } }; }
  } catch (e) { if (on()) patch(id, { state: 'wrong', busy: undefined, reply: undefined, wrong: await why(e) }); return at(id) ?? { ...first, state: 'wrong' }; } finally { if (going === mine) going = null; if (!going && at(id)) owed?.(); if (wait && at(wait.id)?.wrong === WITH) patch(wait.id, { wrong: undefined }); }
}
/** The sheet they've only asked something about is on the page still, under what it says to that, and is there to be changed as it was. */
const stillOn = (page: Minded | undefined, reply: Reply | undefined): Partial<Minded> => { const was = page?.sheet, has = new Set(reply?.blocks.map((b) => b.id)); return WHOLE.on && was && page.reply && reply && has.has('general') && page.reply.blocks.every((b) => b.b === 'words' && b.id !== 'general' || has.has(b.id)) ? { sheet: was.under ? was : { ...was, title: was.title ?? page.reply.title } } : {}; };
/** The same road, for the trial: everything it reads, and the model, are what it was given. */
async function tried(m: Minded, t: Tried): Promise<Minded> {
  const got = await think({ asked: m.asked, on: m.on, r: t.r, brain: t.brain, read: t.read, known: t.known, before: turnsOf(t.before ?? []), ...(t.today ? { today: t.today } : {}), ...(t.change ? { change: t.change } : {}), ...(t.seen ? { seen: t.seen, blind: true as const } : {}), signal: t.signal ?? new AbortController().signal, ...(t.how ? { how: t.how.how } : {}), ...(t.live ? { raw: t.live } : {}), ...(t.looking ? { looking: t.looking } : {}) }).catch((e: Error) => { void e; return null; }); const { busy: _, ...rest } = m;
  if (t.gate && t.how && got?.reply && got.change) { const g = await throughGate({ change: got.change, reply: got.reply, how: t.how, read: t.read, clock: t.r.clock, wants: m.asked, brain: t.brain }); if (g.is !== 'same') return { ...rest, state: 'made', finds: got.finds, ...gives(g) }; }
  return got?.reply ? { ...rest, state: 'made', finds: got.finds, reply: got.reply, ...(got.picture ? { picture: got.picture } : {}), ...(got.change ? { change: got.change } : {}), ...(got.day ? { day: got.day } : {}), ...(got.facts ? { facts: got.facts } : {}), ...(got.sheet ? { sheet: got.sheet } : {}), ...(got.built ? { built: got.built } : {}) } : { ...rest, state: 'wrong', finds: got?.finds ?? [], wrong: got?.stopped ? 'Stopped.' : 'Nothing good came of that.' };
}
/** Stopped part of the way: as much as was written stays, if there's an answer in it, and otherwise there's nothing to show. What it had put forward is there to be kept or put away, as it was shown. */
function ended(id: string, g?: Going): Minded {
  const change = g?.change && !g.asks && !g.bad?.(g.change) && (!HOW.on || g.free || hasPassed(g.change)) ? g.change : undefined;
  const m = at(id); if (!m) return { id, asked: '', on: '', at: Date.now(), state: 'wrong', finds: [], wrong: 'Stopped.' }; if (m.state !== 'look') return m; const said = m.reply && !m.reply.begun && (m.reply.title || m.reply.figure) ? m.reply : undefined, own = change && m.reply ? change : undefined, title = said?.title || said?.figure || own?.steps[0]?.say.replace(/\.$/, '') || own?.acts?.[0]?.say;
  const now: Minded = { ...m, busy: undefined, finds: m.finds.filter((f) => !f.going), ...(m.reply && title ? { state: 'made', reply: cutShort({ ...m.reply, title }, own), ...(own ? { change: own, ...(own.picture ? { picture: own.picture } : {}), ...(own.day ? { day: own.day } : {}) } : {}) } : { state: 'wrong', wrong: 'Stopped.' }) };
  // (what was waiting before is in this one now, as it is when it's finished)
  if (now.state !== 'made') {
    // (its words stay where something in them is to hold: "not Monday" is still so, whether or not it was ever answered)
    const { reply: _, picture: __, wrong: ___, pic: ____, busy: _____, ...x } = now; if (g?.over && (m.asked || m.pic)) overtaken = { asked: m.asked, ...(m.pic ? { pic: m.pic } : {}), ...(g.words ? { words: g.words } : {}) };
    const stays = !g?.over && !!m.asked && (g?.holds ?? !isAsking(m.asked)); minded.value = minded.peek().flatMap((y) => y.id !== id ? [y] : stays ? [{ ...x, finds: [], heard: true as const }] : []); return now;
  } if (own) for (const x of minded.peek()) if (x.id !== id && x.change && x.state === 'made' && same(x.change, own)) { Object.assign(now, carried(x as typeof x & { change: Change }, own)); void letGo(x.id); } put(now); return now;
}

/* ---- without the model ---- */
/** What it's called once it is. */ const BACK = 'It’s all back as it was';
const says = (title: string, more: Partial<Reply> = {}): Reply => ({ title, blocks: [], next: [], ...more });
const NEVER = /^(?:please )?(?:don[’']?t|do not|stop|no more) (?:(?:ever )?offer(?:ing)?|suggest(?:ing)?)(?: me)?(?: things?| anything| stuff| ideas?)?(?: (?:by yourself|yourself|any ?more|again|to me|on today))*$/i, AGAIN = /^(?:please )?(?:you can |start )?offer(?:ing)?(?: me)? things(?: (?:again|by yourself|yourself|to me))*$/i;
/** What needs no thinking about: opening a page, undoing, forgetting it, or saying no. True: it's been done, and said. */
async function atOnce(asked: string, id: string, was: readonly Minded[]): Promise<boolean> {
  /** Puts away what waits, and says no more than that when something else of theirs has been done since. */ const away = async (w: Minded): Promise<Reply> => { const since = was.slice(was.indexOf(w) + 1).some((m) => m.state === 'done' || m.undo) || was.some((m) => m.state === 'done' && m.undo); await drop(w.id); return since ? says('That’s been put away', { says: 'It hadn’t been kept, so nothing came of it. What you’ve kept is still there.' }) : says(BACK.replace('It’s all back', 'Everything’s'), { says: 'Nothing was changed or sent.' }); };
  const t = asked.replace(/[.!?]+$/, '').trim(); if (!t) return false; const made = (reply: Reply) => { patch(id, { state: 'made', busy: undefined, reply }); return true; };
  if (NEVER.test(t) || AGAIN.test(t)) { const { setFirst } = await load.quietly(() => import('./first.ts')), off = NEVER.test(t); setFirst(!off); return made(off ? says('I won’t offer things any more', { says: 'I’ll wait to be asked. You can turn it back on in Settings.', next: ['Offer things again'] }) : says('I’ll offer things again', { says: 'Once a day at most, on Today, and only when there’s something worth saying.' })); }
  const [{ understand }, { nowHere }] = await Promise.all([load.quietly(() => import('../read.ts')), now_()]), i = understand(asked, nowHere(), {}), last = was.at(-1), waits = waitingIn(was);
  switch (i.kind) {
    case 'no': if (!waits) return false; return made(await away(waits));
    // (what's shown is still what it was called: a button by itself doesn't say what it'd do)
    case 'yes': if (!waits || last !== waits) return false; return made(says(waits.reply?.title || 'Press the gold button for that', { says: 'Press the gold button for that. Nothing’s changed or sent by saying so.', waits: true, blocks: waits.reply?.blocks ?? waits.change.blocks, ...(waits.reply?.keep ? { keep: waits.reply.keep } : {}) })) && take(id, waits);
    // (the last thing they were shown is what they mean: where that was never kept, it's put away, and what was kept before it stays)
    case 'undo': { const done = was.findLast((m) => m.state === 'done' && m.undo); if (waits && (!done || was.indexOf(waits) > was.indexOf(done))) return made(await away(waits)); if (!done) return false; const that = done.asked || done.reply?.title; await undo(done.id); const now = at(done.id); if (now?.undo) return made(says('That couldn’t be put back', { says: now.wrong })); const { title, says: more, next } = now?.reply ?? says(BACK); return made(says(title, { says: [that && title === BACK ? `That was “${cutTo(that, 90)}”.` : '', more].filter(Boolean).join(' ') || undefined, next: title === BACK ? [] : next })); }
    // (these are the older way's own, and open a page or say something that was written for it)
    case 'go': case 'open': case 'memory': await plainly(id, asked, going?.stop.signal ?? new AbortController().signal); return true; default: return false;
  }
}
/** What's waiting under one is kept from another instead. */
function take(id: string, from: Minded & { change: Change }): true { const { change, picture, day } = from, more = { ...carried(from, change), ...(picture ? { picture } : {}), ...(day ? { day } : {}) }; void letGo(from.id); if (isHeld(change)) { patch(id, more); void regate(id, change); return true; } patch(id, { change, ...more }); return true; }
/** By Ask's own rules, and its older way of asking a model (../talk.ts). Its words are set ones. */
async function plainly(id: string, asked: string, signal: AbortSignal, had?: { finds: Find[]; letters?: Block[]; picture?: Minded['picture'] }, through?: (p: Partial<Minded>) => Promise<Partial<Minded> | null>): Promise<Minded> {
  const t = await talking(); if (!asked) { patch(id, { state: 'wrong', busy: undefined, wrong: 'Nothing good came of that. Try saying what you’d like done with it.' }); return at(id)!; } /* (that's done by InFlite's servers, so nothing of how they are goes with it) */ const say = sayable(asked, true); if (!say) { const is = held.peek()?.is ?? null, now = (await now_()).nowHere(); patch(id, { state: 'made', busy: undefined, reply: says('Take it easy, then', { says: 'It’s kept until you say otherwise.', blocks: careBlocks(is, now.today) }), ...(is ? { how: lineOf(is, now.today) } : {}) }); return at(id)!; }
  patch(id, { reply: undefined, picture: undefined, busy: 'Looking' }); const halt = () => t.stop(); signal.addEventListener('abort', halt); try { await t.ask(say, id); } finally { signal.removeEventListener('abort', halt); }
  if (signal.aborted || !at(id)) return ended(id); const turn = t.talk.peek().turns.find((x) => x.id === id); // (they've no answer either, but something was found: it's shown as that, and nothing's said of what it comes to)
  if (had?.finds.length && (!turn || !turn.offer && (turn.answer?.none || !turn.answer))) { const { finds } = had, letters = had.letters ?? [], blocks: Block[] = [{ id: 'found', b: 'finds', items: finds.slice(0, 6) }, ...letters]; const p: Partial<Minded> = { finds, ...(had.picture ? { picture: had.picture } : {}), reply: says('This is what I found', { says: 'I couldn’t put a sure answer together from it.', blocks }) }, its = through ? await through(p) : p; if (!its) return ended(id); patch(id, { state: 'made', busy: undefined, ...its }); return at(id)!; }
  if (!turn || turn.wrong && !turn.answer && !turn.offer) { patch(id, { state: 'wrong', busy: undefined, finds: [], wrong: turn?.wrong ?? 'That couldn’t be answered just now. Try again.' }); return at(id)!; }
  const { reply, change } = replyOfTurn(turn), no = change && going?.id === id ? going.bad?.(change) : null; if (no) { if (turn.offer && !turn.offer.here) void t.drop(turn.id).catch(() => { /* it goes by itself */ }); patch(id, { state: 'made', busy: undefined, finds: [], reply: no }); return at(id)!; } const p: Partial<Minded> = { finds: [], reply, ...(change ? { change, ...(change.day ? { day: change.day } : {}) } : {}) }, its = through ? await through(p) : p;
  // (the plan that it left in InFlite is of what it was: it's put away, or that could still be kept from Changes)
  const same_ = !!its && its.change === change; if (change && !same_ && turn.offer && !turn.offer.here) void t.drop(turn.id).catch(() => { /* it goes by itself */ }); if (!its) return ended(id); if (its.change) for (const x of minded.peek()) if (x.id !== id && !x.first && x.change && x.state === 'made' && sameThing(x.change, its.change)) void letGo(x.id); patch(id, { state: 'made', busy: undefined, ...its, ...(change && same_ && turn.offer && !turn.offer.here ? { plan: turn.offer.id } : {}) }); return at(id)!;
}

/** Whether both are about something that's there already, or add the same thing: the newer is what they want of it. */
const sameThing = (a: Change, b: Change): boolean => { const of = (c: Change) => new Set(c.steps.flatMap((s) => s.target ? [s.target] : s.item ? [`${s.item.type} ${s.item.title.toLowerCase()}`] : [])), had = of(a); return same(a, b) || [...of(b)].some((x) => had.has(x)); };

/* ---- held to how they are ---- */
/** What the gate has given, as it goes on a page. */
const gives = (g: Exclude<Gated, { is: 'same' }>): Partial<Minded> => ({ plan: undefined, ...(g.is === 'easier' ? { change: g.change, reply: g.reply, picture: g.change.picture } : { change: undefined, reply: g.reply, picture: undefined, finds: [], ...(g.how ? { how: g.how } : {}), once: g.once }), ...(g.day ? { day: g.day } : {}) });
/** What they've said that still counts, and what they've had it remember. */
const heardOf = async (clock: Clock): Promise<Pick<Hearing, 'before' | 'today' | 'known'>> => { const said = minded.peek().filter((m) => its(m) && !m.first && m.state !== 'look' && stillCounts(m)); return { before: said.slice(-5).map((m) => ({ asked: m.asked })), today: sinceThen(said, clock), known: await load.quietly(() => import('../memory.ts')).then((x) => x.facts()).catch(() => []) }; };
/** Whether something that hasn't been through waits on that before it has a button. */
const isHeld = (c: Change): boolean => HOW.on && !hasPassed(c) && !!(held.peek()?.is || inFitness.peek());
/** What one would do, through the gate as they are by now. Null: it's as it was. `brain`: nothing else is being thought about, so whatever's still to be read is. */
async function regated(m: Minded, c: Change, brain?: Brain | null): Promise<Partial<Minded> | null> {
  const from = await data(), clock = (await now_()).nowHere(), read = readerOver(from, new AbortController().signal), how = await howNow({ ...await heardOf(clock), read, clock, brain: brain ?? null }), g = await throughGate({ change: c, reply: m.reply ?? says(c.steps[0]?.say ?? c.acts?.[0]?.say ?? 'Your plan', { blocks: c.blocks, keep: c.keep }), how, read, clock, ...(m.how?.wants ?? m.asked ? { wants: m.how?.wants ?? m.asked } : {}), ...(brain !== undefined ? { brain } : {}) }); if (g.is === 'same') return null;
  const p = gives(g); if (p.how) return p; const line = howOn(how, { ...(p.reply ? { reply: p.reply } : {}), ...(p.change ? { change: p.change } : {}) }, clock.today); return line ? { ...p, how: line } : p;
}
/** Holds a page that waits to how they are by now. `change`: what it's to have, where that's been kept off it until it's been through. One that InFlite offered itself just goes. */
async function regate(id: string, change?: Change): Promise<void> {
  const m = at(id), c = change ?? m?.change; if (!m || !c) return; const got = await regated(m, c, change && !going ? await theBrain() : undefined).catch(() => ({ change: undefined })), now = at(id); if (!now || now.state !== 'made' || !change && now.change !== c) return;
  if (got && now.first) { minded.value = minded.peek().filter((x) => x.id !== id); return; } if (got && now.plan) void talking().then((t) => t.drop(id)).catch(() => { /* it goes by itself after a week */ }); if (got || change) patch(id, got ?? { change: c });
}
/** A press or a word on a page about how they are, done: what it's to do is held to that like anything else, and whatever waits over the same session makes way. */
async function pressed(id: string, p: Partial<Minded>, page: Minded | undefined, read: Read, clock: Clock, on: () => boolean): Promise<Minded> {
  let its = p; if (p.change) { const change = await noting(p.change, (await load.quietly(() => import('../reads.ts'))).reads()), g = await throughGate({ change, reply: p.reply!, how: await howNow({ ...await heardOf(clock), read, clock }), read, clock }); its = g.is === 'same' ? { ...p, change } : { ...p, ...gives(g) }; } if (!on()) return ended(id);
  const { rest } = its.how ?? {}; for (const x of minded.peek()) { if (x.id === id) continue; if (x.change && x.state === 'made' && !x.first && (rest && (x.id === page?.id || x.how?.rest?.session === rest.session) || its.change && sameOne(x.change, its.change))) void letGo(x.id); if (x.id === page?.id && x.how?.asks && x.once) patch(x.id, { once: undefined }); }
  patch(id, { state: 'made', busy: undefined, ...its }); return at(id)!;
}
/** The second reader, once the page is made and nothing else is being thought about: what it says is kept, and then the line comes in. */
function after_(id: string, w: Weighed, h: Hearing, today: string): void { const stop = later = new AbortController(); void weighedAfter(w, h, stop.signal).then((now) => { if (later === stop) later = null; const m = at(id); if (stop.signal.aborted || !m || m.how || m.state !== 'made' && m.state !== 'done') return; const how = howOn(now, m, today); if (how) patch(id, { how }); }); }
/** Known to be otherwise, everything that waits is held to it there and then, one after another, and the line's as it is now on every page that has it. */
let line_: Promise<unknown> = Promise.resolve();
const otherwise = (): void => {
  if (!HOW.on || !minded.peek().length) return; const waits = minded.peek().filter((m) => m.state === 'made' && m.change && !hasPassed(m.change)).map((m) => m.id); if (waits.length) line_ = line_.then(async () => { for (const id of waits) await regate(id); }).catch(() => { /* gold holds it to that again */ });
  const lined = minded.peek().some((m) => m.how?.line); if (lined) void now_().then((n) => { const h = held.peek()?.is, is = h && !h.asks ? h : inFitness.peek(), { line } = lineOf(is, n.nowHere().today); minded.value = minded.peek().map((m) => !m.how?.line || m.how.line.says === line?.says ? m : { ...m, how: (({ line: _, ...x }) => ({ ...x, ...(line ? { line } : {}) }))(m.how) }); }).catch(() => {});
};
held.subscribe(otherwise); inFitness.subscribe(otherwise);

/* ---- keeping it, or not ---- */
/** Its answer, without what it would have changed. */
const bare = (m: Minded): Partial<Minded> => ({ change: undefined, plan: undefined, ...(m.reply && m.change ? { reply: (({ keep: _, ...r }) => ({ ...r, blocks: r.blocks.filter((b) => b.id !== 'notes' && !m.change!.blocks.some((x) => x.id === b.id)) }))(m.reply) } : {}), ...(m.picture === m.change?.picture ? { picture: undefined } : {}) });
/** Lets go of what one would change. Where that's a plan in InFlite already, that's put away as well, or it would wait there to be done a second time. */
async function letGo(id: string, left = false): Promise<void> { const m = at(id); if (!m) return; patch(id, { ...bare(m), ...(left ? { once: undefined } : onceOf(m)) }); if (m.plan && m.state !== 'done') await talking().then((t) => t.drop(id)).catch(() => { /* it goes by itself after a week */ }); }
/** Said over one that's being gone on from: kept now, it'd be done again by the next. */
const WITH = 'You’ve just asked for something else to go with this, so keep it from there.', LEFT = 'Some of that couldn’t be put back. What has changed is in Settings, under Changes.';
/** What's been done, the last of it first. What's left is what couldn't be. */
async function backOf(did: readonly Did[]): Promise<Did[]> { const left: Did[] = []; for (const d of [...did].reverse()) try { if (await d.undo() === false) left.unshift(d); } catch { left.unshift(d); } return left; }
/** Its way back. A message that's gone can't come back, and that's all that's left of some: the rest is back then, and it says who's been told. */
const undoing = (id: string, did: readonly Did[]) => async (): Promise<{ told: string[] }> => { const left = await backOf(did), told = left.flatMap((d) => d.to ? [d.to] : []); if (left.some((d) => !d.to)) { patch(id, { undo: undoing(id, left) }); throw new Error(LEFT); } return { told }; };
const has = (names: readonly string[]) => names.length > 1 || / and /.test(names[0] ?? '') ? 'have' : 'has', listed = (names: readonly string[]) => names.join(', ').replace(/, ([^,]*)$/, ' and $1');
const COUNTED = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], names = (all: readonly string[]) => [...new Set(all.flatMap((x) => x.split(/, | and /)))];
/** Who's about to be told, as the page says it: "Ben", "Ben and Ada", "three people". */
const whom = (all: readonly string[]): string => { const n = names(all); return n.length < 3 ? n.join(' and ') : `${COUNTED[n.length] ?? n.length} people`; };
/** A step that tells whoever's in it as it's done: it can't be waited for after. */
const TELLS = new Set(['rsvp', 'settle']);
/** Does it: what's in InFlite first, as one plan, and then what has a way of its own, and last, after ten seconds with Stop, what goes to somebody. If any of it can't be done, what was is put back, but for a message that's gone: that isn't sent twice. One that was stopped before its message went does only that. */
export async function keep(id: string): Promise<void> {
  talk = null; const m = at(id); let c = m?.change; const rest = m?.state === 'done' && !!m.unsent; if (!m || !c || m.state !== 'made' && !rest) return; if (going && going.id !== id && going.from === id) { patch(id, { wrong: WITH }); return; } patch(id, { state: 'busy', wrong: undefined }); /* (noted at once, for if InFlite's shut before there's anything to show for it) */ void holdNow();
  const part: Partly = { ...m.part, went: [...m.part?.went ?? []], told: [...m.part?.told ?? []], left: [...m.part?.left ?? []] }, did: Did[] = [...part.left], had = new Set([...part.went, ...part.left.map((d) => d.what)]), goes = (a: NonNullable<Change['acts']>[number]) => (a as { id?: string }).id ?? a.say; let { plan } = part, doing: string | undefined, waited = false;
  // (from now on what they say can keep it from going, though it isn't being counted yet)
  if (!had.has('steps') && c.steps.some((s) => TELLS.has(s.do)) || (c.acts ?? []).some((a) => !had.has(goes(a)) && toldBy(c!, a as { id?: string }))) willSend(id);
  // (the last gate: whatever's said of how they are since it was put forward counts, and then gold has to be pressed again. If that can't be told, nothing's done, unless there's nothing anywhere to say that they aren't well)
  const fits = async (): Promise<boolean> => {
    if (!HOW.on || rest) return true; /* (Fitness may have been told since, on its own page or another device) */ if (mayTrain(c!)) await data().then((d) => fitness(readerOver(d, new AbortController().signal), true)).catch(() => { /* it goes by what's known */ }); /* (what they're saying as they press it is read first) */ for (let i = 0; going && isUnread() && mayTrain(c!) && i < 80; i++) await new Promise((ok) => { setTimeout(ok, 100); }); const free = !going; if (hasPassed(c!) && !(free && isUnread() && mayTrain(c!))) return true; const got = await (free ? theBrain().catch(() => null) : Promise.resolve(null)).then((b) => regated(m, c!, free ? b : undefined)).catch(() => null); if (!at(id)) return false; if (!got && (hasPassed(c!) || !held.peek()?.is && !inFitness.peek() && wellnessNow({ asked: '', before: minded.peek().filter((x) => its(x) && !x.first && stillCounts(x)).map((x) => ({ asked: x.asked })), known: [] }) === 'no')) return true;
    wontSend(id); if (got && m.plan) void talking().then((t) => t.drop(id)).catch(() => { /* it goes by itself after a week */ }); patch(id, { state: 'made', ...(got ?? { wrong: 'That couldn’t be looked at just now, so nothing’s been done. Press it again.' }) }); return false;
  };
  if (!await fits()) return;
  // (a message says when something is, and that may have moved while it waited: they're told so once, and it's theirs to send)
  if (!m.told && c.parts?.length && c.from?.length) { const all = await data().then((d) => d.items.all()).catch(() => null), by = all && new Map(all.map((i) => [i.id, i])), moved = by && movedSince(c, (x) => by.get(x)); if (moved) { wontSend(id); patch(id, { state: m.state, change: moved.change, told: true, wrong: moved.says }); return; } }
  const change = c, clock = await now_().then((n) => n.nowHere()).catch(() => null), after = (o: { told: string[]; unsent?: string }): Partial<Minded> => { if (!clock) return {}; const its = restAfter(m, clock.today), a = afterOf(change, { clock, did, next: its?.next ?? m.reply?.next ?? [], ...o }); return { after: its ? { ...a, title: its.title } : a }; }, acts = (change.acts ?? []).filter((a) => !had.has(goes(a))), telling = acts.filter((a) => toldBy(change, a as { id?: string })), tells = !had.has('steps') && change.steps.some((s) => TELLS.has(s.do)), to = whom([...(tells ? ['whoever asked you'] : []), ...telling.map((a) => toldBy(change, a as { id?: string })!)]), gone = (): Did[] => part.told.map((x) => ({ what: x, to: x, undo: () => Promise.resolve(false) }));
  /** Where it's got to, for if InFlite's shut: it's on the page already as being done. */ const sofar = (): Partly => { const sent = did.filter((d) => d.to); return { went: [...part.went, ...sent.map((d) => d.what)], told: [...part.told, ...sent.map((d) => d.to!)], left: did.filter((d) => !d.to), ...(plan ? { plan } : {}) }; }, some = () => did.length > 0 || part.told.length > 0 || part.went.length > 0;
  /** The ten seconds. True: it may go. Otherwise it's stayed here, and the page is of what else was done. */
  const ten = async (): Promise<boolean> => {
    waited = true; if (some()) patch(id, { part: sofar() }); const w = tenSeconds(id, to); await holdNow(); const got = await w; if (!at(id)) return false; if (got === 'go') return true; const late = got === 'late', wrong = late ? `InFlite was shut before that went to ${to}, so it wasn’t sent.` : undefined;
    if (!some() || !did.length && !rest) { patch(id, { state: 'made', part: some() ? sofar() : undefined, wrong, unsent: late ? { to, why: 'shut' } : undefined }); return false; }
    patch(id, { state: 'done', part: sofar(), unsent: { to, why: late ? 'shut' : 'stopped' }, wrong, undo: undoing(id, [...did, ...gone()]), ...after({ told: part.told, unsent: to }), ...(plan ? { plan } : {}) }); return false;
  };
  try {
    if (tells && !await ten() || tells && !some() && !await fits()) return;
    if (c.steps.length && !had.has('steps')) {
      const got = await (await talking()).doNow(id, { steps: c.steps, notes: c.notes ?? [], ...(c.day ? { on: c.day } : {}), asked: sayable(m.asked) || 'From Ask', made: m.at, ...(c.from ? { from: c.from } : {}) }); if (!at(id)) return;
      if ('wrong' in got) { const left = got.rest && { what: 'steps', undo: got.rest.undo }, fresh_ = isStale(got.wrong) && !some() ? await freshened(m).catch(() => null) : null, now = fresh_?.change && HOW.on && !hasPassed(fresh_.change) ? { ...fresh_, ...await regated({ ...m, ...fresh_ }, fresh_.change).catch(() => null) } : fresh_; if (!at(id)) return; patch(id, now ? { state: 'made', ...now } : { state: left ? 'done' : 'made', wrong: got.wrong, ...(got.undone ? again(m, c) : {}), ...(left ? { undo: undoing(id, [left]), ...(got.rest!.plan ? { plan: got.rest!.plan } : {}) } : {}) }); return; }
      plan = got.plan; did.push({ what: 'steps', undo: got.undo });
    }
    for (const a of acts) { if (telling.includes(a)) continue; const got = await a.go(); if (got.undo) did.push({ what: goes(a), undo: got.undo }); else if (telling.length) part.went.push(goes(a)); }
    if (telling.length && !waited && !await ten()) return;
    // (noted before each goes and after: shut in between, it isn't known whether it went, and it's never sent again without their looking)
    for (const a of telling) { if (!at(id)) return; const who = toldBy(change, a as { id?: string })!; doing = who; const w = wordsIn(change).find((x) => `act~${x.id}` === goes(a)), chat = w?.to[0]?.chat; await goesNow({ id, act: goes(a), to: who, mail: w?.via === 'mail', ...(chat ? { chat } : {}) }); const got = await a.go(); doing = undefined; did.push({ what: goes(a), undo: got.undo ?? (() => Promise.resolve(false)), to: who }); if (a !== telling.at(-1)) { patch(id, { part: sofar() }); await goesNow(null); } }
    const all = [...did, ...gone()], { reply: r } = m; fitnessAgain(); if (!at(id)) return;
    patch(id, { state: 'done', part: undefined, unsent: undefined, ...after({ told: names([...part.told, ...did.flatMap((d) => d.to ? [d.to] : [])]) }), pressed: at(id)?.pressed ?? r?.keep ?? change.keep, ...(plan ? { plan } : {}), ...(r?.waits ? { reply: (({ waits: _, says: __, ...x }) => x)(r) } : {}), ...(all.length ? { undo: undoing(id, all) } : {}) });
    // (written as done before it's written that nothing's on its way: shut between the two, it'd be offered a second time)
    if (telling.length) await goesNow(null); else void holdNow();
  } catch (e) {
    const said = e instanceof Error && !(e as { code?: string }).code && e.message ? e.message : await why(e), full = said.replace(/[^.?!…]$/, '$&.'); if (!at(id)) return;
    // (what was kept before it was stopped stays kept: it's only the message that hasn't gone)
    if (rest) { const its = sofar(), { told } = its, left = whom(telling.filter((a) => !its.went.includes(goes(a))).map((a) => toldBy(change, a as { id?: string })!)); patch(id, { state: 'done', part: its, unsent: { to: left, why: 'stopped' }, undo: undoing(id, [...did, ...gone()]), ...after({ told: names(told), unsent: left }), wrong: full }); void goesNow(null); return; }
    const left = await backOf(did), sent = left.filter((d) => d.to), stuck = left.filter((d) => !d.to), told = [...part.told, ...sent.map((d) => d.to!)], went = [...part.went, ...sent.map((d) => d.what)], diary = stuck.some((d) => d.what === 'steps');
    // (what it made went back in the Bin with the rest, so the next time it's made afresh)
    const next: Partly | undefined = left.length || went.length ? { went, told, left: stuck, ...(diary && plan ? { plan } : {}) } : undefined, fresh = !diary && did.some((d) => d.what === 'steps');
    patch(id, { state: 'made', part: next, unsent: undefined, ...(fresh ? again(m, c) : {}), wrong: [full, told.length ? `${listed(told)}${has(told) === 'have' ? ' have' : '’s'} been told${doing ? `, but ${doing} ${has([doing]) === 'have' ? 'haven’t' : 'hasn’t'}` : ''}.` : '', stuck.length ? 'Some of the rest was done, and is in Changes.' : did.length && !told.length ? 'Nothing else was changed.' : ''].filter(Boolean).join(' ') }); void goesNow(null);
  } finally { wontSend(id); }
}
/** The same thing to keep, with what it makes by new names. */
function again(m: Minded, c: Change): Partial<Minded> { const { change, more } = renewed(c, m.reply); return { change, reply: more as Reply | undefined }; }
/** Puts away what was waiting. Nothing it would have done has been, so there's nothing to put back. */
export async function drop(id: string): Promise<void> {
  talk = null;  const m = at(id); if (!m || m.state === 'busy' || m.state === 'done') return; if (m.first) { minded.value = minded.peek().filter((x) => x.id !== id); (await load.quietly(() => import('./first.ts'))).notToday(id); return; } await letGo(id, true);
}
/** Whether it's one message that's in both, however it's put in each: it's never there to be sent from two. */
const sameWords = (a: Change, b: Change): boolean => { const its = new Set(wordsIn(a).map((w) => w.id)); return wordsIn(b).some((w) => its.has(w.id)); };
/** Puts forward again what a page did before, on one of its own at the end: whatever else waits over the same thing makes way. Nothing's done by it. False: there was nothing to. */
export function forward(id: string): boolean {
  const m = at(id), p = m && putAgain(m); if (!m || !p) return false; stopMind(); let its: Minded = p; for (const x of minded.peek()) if (x.id !== id && !x.first && x.change && x.state === 'made' && (sameThing(x.change, p.change) || WHOLE.on && sameWords(x.change, p.change))) { its = { ...its, ...carried(x as typeof p, p.change) }; void letGo(x.id); }
  if (m.change) void letGo(id); const o = at(id)?.once; if (o) patch(id, { once: { ...o, change: p.change, ...(p.reply ? { reply: p.reply } : {}) } }); if (isHeld(p.change)) { const { change: _, ...x } = its; put(x as Minded); void regate(p.id, p.change); return true; } put(its); return true;
}
/** Puts back what was kept. */
export async function undo(id: string): Promise<void> {
  talk = null;  const m = at(id); if (!m?.undo || m.state !== 'done') return; patch(id, { state: 'busy' });
  try {
    const { told = [] } = (await m.undo().finally(fitnessAgain) ?? {}) as { told?: string[] }, only = told.length > 0 && !m.change?.steps.length && (m.change?.acts ?? []).every((a) => toldBy(m.change!, a as { id?: string })), who = listed(told);
    patch(id, { state: 'made', change: undefined, plan: undefined, picture: undefined, undo: undefined, wrong: undefined, part: undefined, unsent: undefined, after: undefined, pressed: undefined, finds: [], ...(told.length ? {} : onceOf(m)), reply: told.length ? says(only ? 'That message has gone' : 'The rest is back as it was', { says: `${who} ${has(told)} already had the message, and it can’t be taken back.`, next: [only ? `Tell ${who} to ignore that` : `Tell ${who} it’s back as it was`] }) : says(BACK, m.asked ? { next: [m.asked] } : {}) });
  } catch (e) { patch(id, { state: 'done', wrong: e instanceof Error && !(e as { code?: string }).code ? e.message : await why(e) }); }
}
/** Something it wrote, put right by hand: what's sent or kept is what's there now. Their own words aren't checked. */
export function edit(id: string, block: string, text: string): void {
  const m = at(id), said = text.replace(/\r\n?/g, '\n').trim(); if (!m || !said || m.state !== 'made') return; const { change: c, reply: r } = m, b = c?.blocks.find((x) => x.id === block); let now = c;
  if (c && b) { now = block.startsWith(MEMORY) ? remade(c, block, said) : isOurs(b) || b.b === 'draft' ? retold(c, block, said) : c; if (now === c) return; }
  const is = now?.blocks.find((x) => x.id === block); patch(id, { ...(b?.b === 'draft' ? { told: true as const } : {}), ...(now ? { change: now } : {}), ...(r ? { reply: { ...r, blocks: r.blocks.map((x) => x.id !== block ? x : is ?? (x.b === 'wrote' ? { ...x, text: said } : x)) } } : {}) });
}
/** What they'd have remembered, in the words they've put it in. */
function remade(c: Change, block: string, text: string): Change { const x = remembering(text, block.slice(MEMORY.length)), i = c.blocks.filter((b) => b.id.startsWith(MEMORY)).findIndex((b) => b.id === block), keeps = (c.parts ?? []).filter((p) => (p as { is?: string } | null)?.is === 'memory'), old = keeps[i], acts = (c.acts ?? []).filter((a) => a.say === `Remember “${(old as { text?: string } | undefined)?.text}”`); return { ...c, blocks: c.blocks.map((b) => b.id === block ? x.blocks[0]! : b), acts: (c.acts ?? []).map((a) => a === acts[0] ? x.acts![0]! : a), parts: (c.parts ?? []).map((p) => p === old ? x.parts![0] : p) }; }
/** Stops what it's thinking about. What's been written stays, if it's an answer. `over`: it's only that they've said more, so what they'd said is asked with that. */
export function stopMind(over = false): void { talk = null; later?.abort(); later = null; const g = going; if (!over) overtaken = null; if (!g) return; going = null; g.stop.abort(); if (over) g.over = true; ended(g.id, g); }
/** Begins again, with nothing said before. Whatever InFlite has offered itself is still there. */
export function afresh(): void { stopMind(); void dropTalk(); minded.value = minded.peek().filter((m) => m.state === 'busy' || m.first && m.state === 'made' && !!m.change); void talking().then((t) => t.startAfresh()).catch(() => {}); }
/** What most questions are told and given, for the phone to have read before there's one: only where it's the same for them all, and once. An app that doesn't know of it is as it was. */
export async function readyMind(): Promise<void> {
  await Promise.all([bringTalk(), bringHow()]); otherwise();
  if (isReadied) return; isReadied = true; try { const [brain, { ask }] = await Promise.all([theBrain(), load.quietly(() => import('../../../native.ts'))]), its = brain && await readied(brain); if (its) await ask('mind.ready', its); } catch { /* it's fetched as they ask */ }
}
