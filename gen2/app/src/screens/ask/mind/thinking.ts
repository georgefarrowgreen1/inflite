// One question, thought through: which look-ups the model's given, what it finds and puts forward, and an answer that's held against what
// was found before anyone sees it. What isn't so is asked for again once, with what was wrong, and then its sentence goes. Everything
// comes in by its arguments, so the app, the tests and the trial all go the same way. Nothing here changes anything, or keeps anything.
import type { Block, Find, MindPicture } from '../../../native/parts-mind.ts';
import { hurtOf, illOf } from '../../fitness/season-words.ts';
import { flat, type Records } from '../records.ts';
import { GONE, argsFor, longFor, asideOf, cutTo, fieldTokens, lookTokens, tokens } from './brain.ts';
import { called, isOurs, private_, remade, wordsIn } from './change.ts';
import { TO_SOMEONE, amiss, backed, mended, sentences, tidied, untold } from './check.ts';
import { CARE, careBlock, careFor, trains, unwell } from './coach-care.ts';
import { dayIn } from './coach-reads.ts';
import { ABOUT, LOOK_IN, choose, everyLook, forThat, likely, lookIn, sameAgain, suited, waitingLook, type Group } from './looks.ts';
import { noting } from './step-from.ts';
import { calledFor, madeFor, TWO, type Made } from './made.ts';
import { fitting } from './once.ts';
import { calledAll, forAThing, notHere, ofMe, ofNobody, ofSomebody, ofTheirOwn, ofWhere, saysWhere, whetherDone } from './whose.ts';
import { onlyToKnow, sitsStill, effortOf, toDo } from './effort.ts';
import { IM_WELL, NOT_BEST, isImWell, notWell, wellnessNow } from './well.ts';
import { isHard } from './can-take.ts';
import { doneThen } from './period.ts';
import { asksNext, chatted, nextUp, talkOf } from './chat.ts';
import { dayish, goesOnOfWorld, ofFacts, worldly } from './kind.ts';
import { LOOK_FIRST, SHAPE, draftOf, onceKept, isLive, linesFor, nothingHeld, piecesOf, replyFrom, UNDONE, hardOne, righted, shownSoFar, soFar, wrongIn, type Against, type Drafted } from './reply.ts';
import { canGoOn, heldAgain, knownAs, type Talk } from './going-on.ts';
import { INSTRUCTIONS, heeded, textFor, waitingSaid, writing, writingText } from './words.ts';
import { figuresIn, shares, wordsOf } from './figures.ts';
import type { Args, Brain, Change, Ctx, Found, Look, Read, Reply, Run, Turned } from './types.ts';

export interface Question {
  asked: string; on: string; r: Records; brain: Brain; read: Read; /** what they've told it to remember */ known: readonly string[]; before: readonly Turned[]; /** what still holds of what they've said in this talk (./talk-limits.ts) */ holds?: readonly string[]; /** all they've asked today */ today?: readonly string[]; /** what's waiting to be kept */ change?: Change; seen?: { words: string; pic: string }; /** the picture itself isn't here to be looked at, only the words on it */ blind?: true; /** it was longer than can be asked, and this is the first of it */ part?: true; /** the conversation this may go on with (./going-on.ts) */ talk?: Talk; signal: AbortSignal;
  /** as much of the answer as there is, all of it checked, and what it would change */ live?(so: Reply, change?: Change): void; /** the same, as it came */ raw?(sofar: string): void; looking?: Run['looking'];
  /** what's been found so far, and what it's doing */ found?(finds: Find[], busy: string | undefined, picture?: MindPicture): void;
}
export interface Thought { reply?: Reply; finds: Find[]; picture?: MindPicture; change?: Change; day?: string; /** what the next question may be answered from as well */ facts?: string[]; /** what it found of other people's words, for when no answer came of it */ letters?: Block[]; /** it was stopped */ stopped?: true; /** what was waiting isn't for somebody who's just said that they aren't well: it's put away */ away?: true; /** what the next question may go on from */ talk?: Talk }

/* ---- what's put forward, joined up ---- */
type WithId = { id?: string };
/** Whether one's the other with something altered: it still has some of the same parts. */
export const same = (was: Change, now: Change): boolean => { const ids = (c: Change) => new Set<unknown>([...c.steps.map((s) => s.id), ...(c.acts ?? []).flatMap((a) => [a, (a as WithId).id]), ...c.blocks.map((b) => b.id)].filter((x) => x !== undefined)), had = ids(was); return [...ids(now)].some((x) => had.has(x)); };
/** Both, to be kept together. Where InFlite draws the day of each, it's drawn once with both in it. */
export async function joined(was: Change, now: Change, c: Ctx): Promise<Change> {
  if (same(was, now)) return now; const steps = [...was.steps, ...now.steps], theirs = (x: Change) => { const mine = new Set(wordsIn(x).map((w) => `act~${w.id}`)); return { blocks: x.blocks.filter((b) => !isOurs(b)), acts: (x.acts ?? []).filter((a) => !mine.has((a as WithId).id ?? '')) }; }, a = theirs(was), b = theirs(now), ours = (x: Change) => !x.steps.length || x.blocks.some(isOurs);
  if (ours(was) && ours(now) && steps.length <= 20) try { const word = new Set(['word', 'noted']), rest = (x: Change) => (x.parts ?? []).filter((p) => !word.has((p as { is?: string } | null)?.is ?? '')); return (await remade(was, { steps, words: [...wordsIn(was), ...wordsIn(now)], parts: [...rest(was), ...rest(now)], notes: [...new Set([...(was.notes ?? []), ...(now.notes ?? [])])], theirs: { blocks: [...a.blocks, ...b.blocks], acts: [...a.acts, ...b.acts] }, ...(now.day ?? was.day ? { day: (now.day ?? was.day)! } : {}), ...(now.go ?? was.go ? { go: (now.go ?? was.go)! } : {}) }, c)).change; } catch { /* they're put one after the other, as they are */ }
  const picture = now.picture ?? was.picture, day = now.day ?? was.day, go = now.go ?? was.go, acts = [...(was.acts ?? []), ...(now.acts ?? [])], notes = [...new Set([...(was.notes ?? []), ...(now.notes ?? [])])], sends = [was, now].some((x) => /\bsend\b/i.test(x.keep));
  return { steps, ...(acts.length ? { acts } : {}), ...(picture ? { picture } : {}), blocks: [...was.blocks, ...now.blocks], keep: sends ? 'Keep and send' : 'Keep it', ...(day ? { day } : {}), ...(notes.length ? { notes } : {}), parts: [...(was.parts ?? []), ...(now.parts ?? [])], ...(go ? { go } : {}) };
}

/* ---- writing something by itself ---- */
/** Something they've asked to have written or explained, where there's more to say and it can be freer with it. */
const WRITES = /\b(?:write|draft|compose|poem|story|limerick|haiku|song|speech|toast|recipe|explain|ideas?|suggest\w*|brainstorm|essay|summar(?:y|ise)|plan (?:me|a|an|my)|letter|joke|translate|list of|table of|how (?:do|does|to)|what (?:is|are) (?:a|an|the)|why (?:do|does|is|are))\b/i;
function writer(q: Question): Ctx['write'] {
  return async (o) => {
    const { brain, signal } = q, most = Math.min(o.most ?? 0, Math.floor(brain.room * .28)) || (brain.size === 'large' ? 700 : 400), to = !!o.loose && TO_SOMEONE.test(`${q.asked} ${o.about}`), whole = (t: string) => /[.!?…”’)\]]\s*$/.test(t) || tokens(t) < most * .8 ? t : (/^[\s\S]*(?:[.!?…](?=\s)|\n)/.exec(t)?.[0].trim() ?? t), facts = [o.from, o.about, q.asked], ask = (wrong?: Parameters<typeof writingText>[2]) => brain.run({ instructions: writing(!!o.loose), text: writingText(o.about, o.from, wrong), ...(o.shape ? { shape: o.shape } : {}), ...(o.loose ? { loose: true as const } : {}), ...(o.most ? { long: true as const } : {}), most, signal });
    const got = await ask(); if (!got) return null; if (o.shape) return got.json === undefined ? null : JSON.stringify(got.json); const said = whole(tidied(got.text)); if (!said) return null; const around = { clock: q.r.clock, world: !!o.loose && !o.amounts, done: true, ...(o.amounts ? { amounts: true } : {}), ...(to ? { to } : {}) }, bad = amiss(said, facts, around); if (!bad.length) return said;
    const again = await ask({ said, why: bad }), next = again && whole(tidied(again.text)), use = next && amiss(next, facts, around).length < bad.length ? next : said; return mended(use, facts, around) || null;
  };
}

/* ---- the question ---- */
const NUMBERS = 'Numbers for “of”: ';
/** What a look-up's look is while it's going on: the sort of thing it's about. */
const SIGNS: [RegExp, string, Find['tone']][] = [[/mail/, 'mail', 'sun'], [/money|work_out/, 'money', 'sun'], [/weather/, 'weather', 'rain'], [/people|person/, 'people', 'heart'], [/training|season|activity|ride|plan$|session|swap|back|life/, 'fitness', 'go'], [/trip|route|pack/, 'trip', 'calm'], [/search|thing$|note|list/, 'search', 'calm'], [/picture|seen|poster/, 'image', 'sun'], [/time/, 'clock', 'calm'], [/message|invite/, 'send', 'sun']];
const signOf = (name: string): Pick<Find, 'glyph' | 'tone'> => { const s = SIGNS.find(([r]) => r.test(name)); return s ? { glyph: s[1], tone: s[2] } : { glyph: 'day', tone: 'calm' }; };
const DAYS = new Set(['read_day', 'weather']);
/** Those that only read, which can go on side by side. The rest are done one after the other, each with what the last one put forward: two at once would each begin from the same place, and one of them be lost. */
const ONLY_READS = new Set(['read_day', 'what_they_did', 'find_time', 'weather', 'search_everything', 'read_thing', 'people', 'read_mail', 'money', 'work_out', 'read_training', 'read_season', 'read_activity']);
/** What came of it, or null when it took too long: whatever comes of it after that is nothing they've been told of, so it's left. */
async function inTime(go: () => Promise<Found>, by: number): Promise<Found | null> { const left = by - Date.now(); if (left <= 0) return null; let t: ReturnType<typeof setTimeout> | undefined; try { return await Promise.race([go(), new Promise<null>((ok) => { t = setTimeout(() => ok(null), left); })]); } finally { clearTimeout(t); } }
/** Which group a question's about, when no rule could say: a few words asked and one back, before the smaller model's given anything. */
async function sorted(q: Question): Promise<Group | undefined> { const all = (Object.keys(ABOUT) as Group[]).filter((g) => g !== 'picture'), got = await q.brain.run({ instructions: `Say which one of these somebody’s question is about. ${all.map((g) => `${g}: ${ABOUT[g]}`).join('. ')}. none: about nothing of theirs, or something to be written.`, text: q.asked.slice(0, 600), shape: [{ name: 'group', about: 'which', is: 'choice', of: [...all, 'none'] }], most: 24, signal: q.signal }).catch(() => null); return all.find((g) => g === (got?.json as { group?: string } | undefined)?.group); }
const PLAIN = 260;
/** The lines worth keeping for whatever's asked next: those the answer was made of first, then the rest while there's room. How their body is isn't kept with them: it's looked up again. */
function useful(facts: readonly string[], reply: Reply, hidden: ReadonlySet<string>): string[] {
  const said = figuresIn(JSON.stringify([reply.title, reply.says, reply.figure, reply.blocks])), words = wordsOf([reply.title, reply.says, reply.figure, ...reply.blocks.flatMap((b) => b.b === 'finds' ? b.items.flatMap((x) => [x.title, x.detail]) : b.b === 'words' ? [b.text] : [])].filter(Boolean).join('. ')), has = new Set(said.figs.map((f) => `${f.is}${f.n}`)); let room = 2600;
  return [...new Set(facts)].filter((f) => f && !hidden.has(f)).map((f, i) => { const its = wordsOf(f); return { f, i, good: figuresIn(f).figs.filter((x) => has.has(`${x.is}${x.n}`)).length * 2 + [...words].filter((w) => its.has(w)).length }; }).sort((a, b) => b.good - a.good || a.f.length - b.f.length || a.i - b.i).slice(0, 18).filter((x) => { room -= x.f.length; return room >= 0; }).sort((a, b) => a.i - b.i).map((x) => x.f);
}

/** How much of its room the look-ups may have. `writing`: it's to write something long, so where there isn't much room they have less of it. */
const forLooks = (room: number, writing = false): number => Math.floor(room * (room < 6000 ? writing ? .16 : .23 : .3));
/** Asked to write a list or a note, in so many words: "Should I make a list?" isn't. */
const TO_WRITE = /^(?:(?:please|ok(?:ay)?|hey|and|then|now|also|can you|could you|would you|will you|i(?:[’']d| would) like you to|i (?:want|need) you to)[, ]+)*(?:write|make|take|keep|save|start|add|put|draft)\b/i;
/** Only a list or a note, with nothing said of what's to be in it: what it's for is asked, and nothing's made up for it. */
const BARE = /^(?:[^,]{0,20}, )?(?:(?:please|can you|could you|would you|will you|i(?:[’']d| would) like you to|i (?:want|need) you to) )*(?:write|make|take|keep|save|start|add|put|draft|create)(?: (?:me|us|down|an?|the|my|new|another|quick|short))* (?:lists?|notes?)(?: (?:for me|please|now))*\W*$/i;
/** A new list or note, or something for one they have. "Make the list shorter" and "Keep my notes tidy" are of what's there already, and want no new one. */
const NEW_ONE = /\b(?:an?|another|new) (?:[\p{L}’'-]+ ){0,3}(?:lists?|notes?)\b|\blist (?:of|for)\b|\bnotes?(?::| (?:that|saying|about|of|on|to|for)\b)|\b(?:add|put|stick|pop) (?!(?:the|that|this|it|them|these|those|every|all)\b)[^.?!]+ (?:on|onto|to|in) (?:the|my|our) (?:[\p{L}’'-]+ ){0,2}lists?\b/iu;
/** What's long when it's written: it needs more of the room to be written in. */
const LENGTHY = /\b(?:write|draft|compose|speech|toast|eulogy|essay|story|letter|recipe|poem|song)\b/i, SLOW = /\b(?:write|draft|compose|speech|toast|eulogy|essay|story|letter|poem|song|note|plan)\b/i;
/** It asks them something back, and waits for that: "What should it say", "Tell me what to put." */
const asksThem = (got: { text: string; json?: unknown }): boolean => { const d = got.json as { title?: unknown; says?: unknown; blocks?: unknown[] } | undefined, says = String(d?.says ?? ''), title = String(d?.title ?? ''); return /\?\W*$/.test(says || title || got.text) || /^\W*(?:which|who|what|when|where)\b.*\?\W*$/i.test(title) || !d?.blocks?.length && (/^\W*(?:tell me|say|let me know|give me)\b/i.test(says || title) || /^\W*(?:what|which|who|whose|where|when)\b/i.test(title)); };
/** What it's to write goes to somebody they know: that's a message, and theirs to send. "A message for a friend who's moving" is only words. */
const TO_SEND = (asked: string): boolean => !/\ban? (?:[\p{L}-]+ ){0,3}(?:message|text|e-?mail|reply|letter)\b/iu.test(asked) || /\bto (?!an?\b|some|say\b|ask\b|thank\b|wish\b|go\b|be\b)\p{L}/iu.test(asked);
/** Where it ran out of room, as much of what it was writing as is whole: up to the last sentence, or the last thing on a list. Undefined when that's too little to be of use. */
function wholeSoFar(s: string): unknown {
  const d = soFar(s) as { blocks?: { text?: string; items?: unknown[] }[] } | undefined, b = d?.blocks?.at(-1); if (!b) return undefined; if (Array.isArray(b.items)) { if (b.items.length < 4) return undefined; b.items = b.items.slice(0, -1); return d; }
  const t = b.text && /^[\s\S]*[.!?…”](?=\s|$)/.exec(b.text)?.[0]; if (!t || t.length <= 200) return undefined; b.text = t; return d;
}
/** What it's told and given for any question at all, where there's room for every look-up. Where there isn't, each question has its own. */
export async function readied(brain: Pick<Brain, 'size' | 'room'>): Promise<{ instructions: string; looks: Pick<Look, 'name' | 'about' | 'takes'>[] } | null> { const { looks, rest } = choose([], await everyLook(), forLooks(brain.room)); return rest.length ? null : { instructions: INSTRUCTIONS[brain.size], looks: looks.map(({ name, about, takes }) => ({ name, about, takes })) }; }

/** How many lines there are of it, to see if any have gone. */
const muchOf = (d: Drafted): number => d.laid.reduce((n, { block: b }) => n + ('items' in b && Array.isArray(b.items) ? b.items.length : b.b === 'table' ? b.rows.length : 1), 0);
/** A title that's an answer by itself, with nothing under it: "Dinner is at 19:00". "A week of dinners" isn't one. */
const SAYS = /\d|^\W*(?:yes|no|not|none|nothing)\b|\b(?:is|are|was|were|has|have|will|can|can[’']t|isn[’']t|aren[’']t|didn[’']t|don[’']t)\b|[’'](?:re|ll|ve)\b/i;
/** The button that says they're well has been pressed: what they'd asked for is asked again, with their word for it beside it. What that made waits no longer, as this takes its place; what was waiting before that is still there to be changed. */
function pressed(q: Question): Question {
  const talk = q.before.filter((b) => !b.old), last = isImWell(q.asked) ? talk.findLast((b) => !isImWell(b.asked)) : undefined; if (!last || wellnessNow(q) !== 'no') return q;
  const at = talk.indexOf(last), { change, talk: _, ...rest } = q; return { ...rest, asked: `${last.asked.replace(/[\s.!?]+$/, '')}. I’m well.`, before: q.before.filter((b) => b !== last), ...(change && (!last.change || talk[at - 1]?.change) ? { change } : {}) };
}
/** Null: nothing good came of it. */
export async function think(asks: Question): Promise<Thought | null> {
  const q = pressed(asks);
  const { brain, signal, r } = q, large = brain.size === 'large', instructions = INSTRUCTIONS[brain.size], shape = SHAPE[brain.size], tight = brain.room < 6000, loose = WRITES.test(q.asked), /* (room for something long is taken from the look-ups only where something long's to be written: "What are the bills due?" wants the look-ups. Of the world there are none to take it from) */ lengthy = loose && (LENGTHY.test(q.asked) || worldly(q.asked)), began = Date.now(), slow = () => Date.now() - began > 20_000, most = Math.min(Math.floor(brain.room * (tight ? .13 : .16)) + (!lengthy ? 0 : tokens(q.asked) > 180 ? tight ? 150 : 500 : tight ? 450 : 700), 2600);
  // (somebody who should get help now is told so, in words that are never the model's, and nothing else is thought about)
  // (unless it's of somebody else, and what they've asked for is a message about it: then it's said over what they asked for)
  const care = careFor(q.asked, q.before.map((b) => b.asked)); if (care && !care.other) return { reply: helped(careBlock(care.say)), finds: [] }; const talk = !care && !q.seen && !q.change && talkOf(q.asked); if (talk) return chatted(q, talk); if (!care && !q.seen && !q.change && asksNext(q.asked)) { const next = await nextUp(q); if (signal.aborted) return { finds: [], stopped: true }; if (next) return next; } const beside = care ? [careBlock(care.say)] : []; const ill = care ? null : unwell(q.asked), minds = ill && (ill.is === 'ill' ? illOf(ill.what, r.clock.today, r.clock.today) : hurtOf(ill.part, ill.bad, r.clock.today, { run: true, swim: true } as never)).care, ran = new Set<string>();
  // (somebody who isn't well, or may not be, is only ever given an easy one, whether a look-up makes it or it's said in the answer. A hard one that's waiting is put away only for somebody who's said so plainly)
  // (a session's for them to do however it's asked for, "make me hard intervals" as much as "make me a hard ride", so how they are counts whichever it was. Asked what threshold is, or for a poem about a run, nobody's going to ride it)
  const well = q.change || notWell(q.asked) && trains(q.asked) || toDo(q.asked, q.before) ? wellnessNow(q) : 'no', poorly = well !== 'no', away = well === 'surely' && !!q.change && hardIn(q.change);
  /** The same, of whatever else they've asked for: "something fun at the pool" gets no sprints either. */
  let how_: typeof well | undefined; const unwellNow = (): typeof well => how_ ??= poorly || q.change || onlyToKnow(q.asked) || sitsStill(q.asked) ? well : wellnessNow(q);
  /** Beside an easy one that's only so because they may not be at their best: a button that says they are, and gets them what they asked for. Never where they've plainly said that they're not. */
  const button = (): Block[] => well === 'maybe' && (/hard/.test(effortOf(q.asked).how) || [...facts, ...(change?.notes ?? [])].some((f) => f.startsWith(NOT_BEST.maybe))) ? [{ id: 'well', b: 'chips', items: [{ id: 'well', label: IM_WELL }] }] : [];
  // (what the last answers were from is still so: a follow-up is about that as often as not, and hasn't to be looked up again)
  // (and only on the day it was looked up: by the next, "tomorrow" is another day and the weather's another's)
  // (what they did in some stretch that's been: whatever's said of it is of those days)
  const world = !q.change && !q.seen && !care && !q.before.some((b) => !b.old) && worldly(q.asked), shows = dayish(q.asked) || q.before.some((b) => !b.old && dayish(b.asked)); const then = doneThen(q.asked, q.before.filter((b) => !b.old), r.clock);
  const facts: string[] = [...new Set(q.before.flatMap((b) => b.old ? [] : b.facts ?? []))], hidden = new Set<string>(), told: string[] = [], finds: Find[] = [], sources: Block[] = [], held = nothingHeld(), /* found by its words, and not by its day or its name */ searched = new Set<string>(), soughtBy: string[] = []; let picture: MindPicture | undefined, change = q.change, made = false, day: string | undefined, looked = false, n = 0; /* the conversation that's gone on with, while it is */ let on: Talk | undefined; const busy = new Map<number, Find>(); let turn = 0;
  const tellFound = (say?: string) => q.found?.([...finds, ...busy.values()], say, made ? change?.picture ?? picture : picture);
  const ctx: Ctx = { r, signal, asked: q.asked, before: [...q.before], ...(q.today ? { today: q.today } : {}), on: q.on, known: [...q.known], ...(q.seen ? { seen: q.seen } : {}), read: q.read, write: writer(q), get change() { return change; }, get facts() { return facts; }, get misses() { return held.misses; }, hidden };
  /** Who they know, by what they're called. It's asked for once and kept, so it's here by the time that anything's to be held to it. With none, only what a line itself says of somebody tells. */
  const folk = calledAll(await (async () => r.people())().catch(() => []));
  const against = (): Against => ({ said: q.before.flatMap((b) => b.old ? [] : [b.asked, ...sentences(b.said), ...(b.change ?? '').split('; ')]).filter(Boolean), facts: [...facts, ...q.known, ...(q.seen ? [q.seen.words] : []), ...(change ? [...waitingSaid(change), ...(change.notes ?? []), ...wordsIn(change).map((w) => w.text)] : [])].filter(Boolean), asked: q.asked, around: { clock: r.clock, folk }, looked: looked || !!on, held, ...(poorly ? { poorly } : unwellNow() !== 'no' ? { wary: true } : {}), ...(goesOnOfWorld(q.asked, q.before) ? { onOfWorld: true } : {}), ...(then ? { then } : {}), ...(made && change ? { change } : {}) });
  /** (what's been written to be kept is on the page already) */
  const drafted = (x: { json?: unknown; text: string }): Drafted | null => { const d = draftOf(x.json, held, x.text); return d && onceKept(d, made ? change : undefined); };
  /** A list or a note of how things are with them ("what I spent", "people I owe"): it's only ever what was found, or what they've told it, and never what it might be. */
  const lists_ = ofFacts(q.asked), own = !q.change && !q.seen && (lists_ || !care && !ill && ofMe(q.asked, folk)), real = () => facts.filter((f) => !held.misses.includes(f)), told_ = () => [...real(), ...q.known, ...q.before.flatMap((b) => b.old ? [] : [b.asked, b.said])];
  /** What's found, and what they've had it remember. */
  const sure_ = () => [...real(), ...q.known];
  /** A title that's from that: by its words, or a figure that's there with nothing else to it ("£3.40 so far"). */
  const isThere = (t: string): boolean => { if (backed(t, sure_(), { clock: r.clock })) return true; const of = wordsOf(q.asked); return /\d/.test(t) && sure_().length > 0 && !untold(t, sure_(), { clock: r.clock }).length && [...wordsOf(t)].every((w) => of.has(w) || /^(?:so|far|about|spent|total|just|cost|paid|altogether|today|yesterday|month|week|year)$/.test(w)); };
  /** Whether what's written there may stand: it was looked up and something was found, every line of it is something they've told it, or it looked and says there's nothing. */
  const stands = (d: Drafted | null): boolean => { if (made || lists_ && looked && real().length) return true; if (!d) return false; if (!lists_ && real().length) return named(d); if (!lists_ && NOT_KNOWN.test([d.title, d.says ?? ''].join('. '))) return true; const its = lists_ ? d.laid.flatMap(({ block: b }) => b.b === 'list' ? b.items : b.b === 'table' ? b.rows.map((x) => x.join(', ')) : piecesOf(b).flatMap(sentences)) : [d.title, ...sentences(d.says ?? ''), ...d.laid.flatMap(({ block: b }) => piecesOf(b).flatMap(sentences))]; return its.length ? its.every((x) => backed(x, told_(), { clock: r.clock })) || !lists_ && /\d/.test(d.title) && isThere(d.title) /* (what's under it is held to that by itself) */ : looked && /^\W*(?:no|not|nothing|none|nobody|you (?:don|haven|didn|aren)[’']t|there (?:is|are|was|were)(?:n[’']t| no\b| nothing))\b/i.test(d.title); };
  /** Asked for a thing, what it names has to have been found or said, and so has whatever a "yes" is to. A figure or a day is held to that by itself (./check.ts), and a page that says it isn't known is so. */
  const named = (d: Drafted): boolean => { const all = [d.title, d.figure ?? '', d.says ?? '', ...d.laid.flatMap((l) => piecesOf(l.block))].filter(Boolean), { figs, days } = figuresIn(all.join('\n')), done = whetherDone(q.asked) && all.flatMap(sentences).some((x) => /^\W*(?:yes\b|you(?:[’']ve| (?!haven|hadn|didn)))/i.test(x)); if (!done && !forAThing(q.asked) || figs.length || days.length || NOT_KNOWN.test(all.slice(0, 2).join('. '))) return true; const has = wordsOf([...told_(), ...held.misses].join('\n'), true), of = wordsOf(q.asked), its = [...wordsOf(all.join('\n'))].filter((w) => !of.has(w)); return !its.length && !(done && of.size) || shares(new Set(its), has) || done && (!of.size || shares(of, has)); };
  const NOT_THERE: Drafted = !lists_ ? { ...notHere(q.asked), laid: [], next: [] } : { title: 'Nothing was found for that', says: /\bnotes?\b/i.test(q.asked) ? 'Nothing here says, so no note has been written. Say what goes in it, and it will be.' : 'Nothing here says, so no list has been made. Say what goes on it, and it will be.', laid: [], next: [] };
  /** It's asked them something, and hasn't told them where it is as well. */
  const asking = (g: { text: string; json?: unknown }): boolean => asksThem(g) && !(ofWhere(q.asked) && (() => { const d = draftOf(g.json, held, g.text); return !!d && [d.title, d.says ?? '', ...d.laid.flatMap((l) => piecesOf(l.block))].flatMap(sentences).some(saysWhere); })());
  /** Everything a look-up gives back is kept here, and numbered for the model so that it can point to where a thing came from. */
  let line: Promise<unknown> = Promise.resolve(); const taking = (l: Look): Look => ({ ...l, run(a, c) { const by = Date.now() + longFor(l.name) - 1000; if (ONLY_READS.has(l.name) || l.name === LOOK_IN) return taken(l, a, c, by); const mine = line.then(() => taken(l, a, c, by)); line = mine.catch(() => {}); return mine; } });
  const taken = async (l: Look, a: Args, c: Ctx, by: number): Promise<Found> => {
    const f = await inTime(() => l.run(a, c), by); if (!f) return { text: GONE, facts: [], no: GONE }; if (l.name === LOOK_IN) return f; looked = true; ran.add(l.name); if (l.name === 'search_everything' && typeof a.words === 'string') soughtBy.push(a.words); for (const x of [...f.facts, ...(f.change?.notes ?? []), ...(f.no ? [f.no] : [])]) { facts.push(x); if (f.private?.includes(x) || private_(x, '').length) hidden.add(x); } if (f.no) held.misses.push(f.no); else if (f.facts.length === 1 && f.facts[0] === f.text && !f.finds?.length && !f.blocks?.length) held.misses.push(f.text); if (DAYS.has(l.name)) day = dayIn(typeof a.day === 'string' ? a.day : '', r.clock) ?? (l.name === 'weather' ? r.clock.today : day);
    const marks: string[] = []; for (const x of f.finds ?? []) { const had = [...held.finds].find(([, y]) => y.id === x.id && y.title === x.title); let k = had?.[0]; if (k === undefined) { k = ++n; held.finds.set(k, x); held.lines.set(k, linesFor(x, f.facts)); if (finds.length < 12) finds.push(x); if (l.name === 'search_everything') searched.add(x.id); } else if (l.name !== 'search_everything') searched.delete(x.id); if (marks.length < 8) marks.push(`[${k}] ${cutTo(called(x.title), 44)}`); }
    for (const b of f.blocks ?? []) { if (sources.some((x) => x.id === b.id)) continue; const k = ++n; sources.push(b); held.blocks.set(k, b); marks.push(`[${k}] ${b.b === 'source' ? `what ${cutTo(called(b.who), 30)} wrote${b.when ? ` ${b.when.toLowerCase()}` : ''}` : `the ${b.b === 'keys' ? 'key' : b.b}`}, to show whole`); }
    if (f.picture && (f.picture.p !== 'day' || shows)) picture = f.picture; if (f.change) { const its = await noting(f.change, r); change = change && !same(change, its) ? await noting(await joined(change, its, c), r) : its; made = true; }
    const text = `${marks.length ? `${NUMBERS}${marks.join(', ')}\n` : ''}${f.text}`; told.push(f.text); return { ...f, text };
  };
  const looking: Run['looking'] = (l, a, f) => { q.looking?.(l, a, f); if (l.name === LOOK_IN) return; if (!f) { const id = ++turn, say = l.busy(a); (a as Args & { [K: symbol]: number })[TURN] = id; busy.set(id, { id: `look-${id}`, ...signOf(l.name), title: say, going: true }); tellFound(say); } else { busy.delete((a as { [K: symbol]: number })[TURN] ?? [...busy.keys()][0]!); tellFound([...busy.values()].at(-1)?.title); } };

  /* which look-ups it has */
  const all = forThat(await everyLook(), q), first = likely({ asked: q.asked, on: q.on, before: q.before, ...(q.change ? { change: q.change } : {}), ...(q.seen ? { seen: q.seen } : {}) }); let groups = first.groups;
  // (what has nothing of theirs in it is asked for in the shape of what it is, and there's nothing to look up for it. Not a time of a train, or anything that InFlite has a rule for: training, or somebody ill or hurt. A list has a look-up of its own, as it's kept)
  const suits = suited(q.asked, q.before), asksNote = /\bnotes?\b(?! (?:to|for|saying)\b)/i.test(q.asked), plainly = q.change || !TO_WRITE.test(q.asked.trim()) || BARE.test(q.asked.trim()) && !q.before.some((b) => !b.old) ? undefined : suits.find((x) => x.name === 'write_list' || x.name === 'write_note' && asksNote)?.name;
  const kind = world && !ill && !poorly && !isLive(q.asked) && !asksNote && !/\blists?\b/i.test(q.asked) && suits.every((x) => x.name === 'write_note' || x.name === 'write_message' && !TO_SEND(q.asked)) ? madeFor(q.asked) : undefined;
  // (it goes on with the last one where that's still so, has what this needs and has room. What's to be written, what a picture's of, and anyone ill or hurt is begun afresh)
  const plain = !loose && !kind && !q.change && !q.seen && !care && !ill && !q.part, onward = textFor({ asked: q.asked, clock: r.clock, on: q.on, known: [], before: [], most: 6000 }), its = plain && q.talk && canGoOn(q.talk, { clock: r.clock, known: q.known, asks: onward, needs: shape.reduce((k, f) => k + fieldTokens(f), 0) + most, room: brain.room }) ? q.talk : undefined, again = its && sameAgain(its.looks, all, { asked: q.asked, on: q.on, before: q.before });
  if (its && again) { on = its; ({ n } = its); Object.assign(held, heldAgain(its.held)); for (const f of its.facts) if (!facts.includes(f)) facts.push(f); }
  const gone = on, begun = facts.length;
  if (!on && !first.sure && !large && !loose && !world) { const g = await sorted(q); if (signal.aborted) return { finds, stopped: true }; if (g) groups = [g, ...groups.filter((x) => x !== g)]; }
  const waiting = q.change ? await waitingLook() : null, /* (something long they've pasted takes its room from the look-ups: there's always one of them, and a way to the rest) */ budget = forLooks(brain.room, lengthy && tokens(q.asked) <= 180) - Math.max(0, tokens(q.asked) - 180), fixed = tokens(instructions) + shape.reduce((k, f) => k + fieldTokens(f), 0) + most;
  let sofar = '', short_ = false; const live = q.live || q.raw ? (s: string) => { sofar = s; q.raw?.(s); if (!q.live || signal.aborted || own && !(looked && real().length)) return; const so = shownSoFar(s, against()); if (so) q.live(beside.length ? { ...so, blocks: [...beside, ...so.blocks] } : so, made ? change : undefined); } : undefined;
  let part = !!q.part; const run = async (looks: Look[], more: { wrong?: { said: string; why: readonly string[] } } = {}, from = signal, talk?: Run['talk']) => {
    const room = Math.max(900, (brain.room - fixed - looks.reduce((k, l) => k + lookTokens(l), 0) - asideOf(brain.room, looks.length)) * 3.3), lines = [...gone?.told ?? [], ...told].slice(-6), found = lines.length ? lines.map((t) => cutTo(t, Math.floor(room * .55 / lines.length))) : undefined;
    const said = await brain.run({ instructions, text: textFor({ asked: q.asked, clock: r.clock, on: q.on, known: world ? heeded(q.known, q.asked) : q.known, before: q.before, ...(q.holds ? { holds: q.holds } : {}), ...(change ? { change } : {}), ...(q.seen ? { seen: q.seen } : {}), ...(r.home ? { home: r.home.label } : {}), ...(found ? { found } : {}), ...more, most: room }), ...(looks.length ? { looks, ctx, looking } : {}), shape, ...(q.seen?.pic && !q.blind ? { pic: q.seen.pic } : {}), ...(loose ? { loose: true as const } : {}), ...(loose && SLOW.test(q.asked) ? { long: true as const } : {}), most, signal: from, ...(talk ? { talk } : {}), ...(live && !more.wrong ? { live } : {}) }); if (said?.cut) part = true; return said;
  };
  let opened: Group | undefined; const offered = new Set<string>();
  let lately: Look[] = []; const given = (g: readonly Group[], open: (g: Group) => void) => { const { looks, rest } = on && again ? again : choose(g, all, budget - (waiting ? lookTokens(waiting) : 0), { asked: q.asked, before: q.before, had: offered, ...(world ? { world } : {}), ...(q.change && q.before.length ? { last: q.before.at(-1)!.asked } : {}), ...(q.change ? { made: (q.change.parts ?? []).flatMap((p) => (p as { look?: string } | null)?.look ?? []) } : {}), ...(opened ? { opened } : {}) }); looks.forEach((l) => offered.add(l.name)); return lately = [...(waiting ? [taking(waiting)] : []), ...looks.map(taking), ...(rest.length ? [lookIn(rest, open)] : [])]; };

  /* asked, and asked again with other look-ups if that's what it wants */
  let got: Awaited<ReturnType<Brain['run']>> = null, id: string | undefined;
  /** What a look-up needs is asked for by itself, and then it's done: what was plainly asked for is never left to whether it thinks to. */
  const doing = async (l: Look, has?: Args): Promise<Found | null> => {
    // ("put that in a list" is of what was said last, so that's said with it)
    const last = q.before.filter((b) => !b.old).at(-1), was = last ? `THEY ASKED BEFORE\n${cutTo(last.asked, 200)}\nTHEY WERE TOLD\n${cutTo(last.said, 600)}\n\n` : '';
    // (of what's only of the world, it's asked for things to go on a list only where they may have named some)
    const named = !world || /[:,]|\bwith\b|\bof\b[^.]*\band\b/i.test(q.asked), takes = l.takes.filter((f) => f.name !== 'items' || named || !!last), a = has ? { json: has } : await brain.run({ instructions: `Somebody has asked for something, and it’s about to be written for them. ${l.about} Fill in what that needs, only from what they said.`, text: `${was}THEY SAY\n${q.asked.slice(0, 600)}`, shape: takes, most: named ? 300 : 160, signal }).catch(() => null); if (signal.aborted || !a && slow()) return null;
    const args = argsFor(l.takes, a?.json); looking(l, args); const f = await inTime(() => l.run(args, ctx), Date.now() + longFor(l.name)).catch(() => null); looking(l, args, f ?? { text: GONE, facts: [], no: GONE }); return f;
  };
  const drawn = async (k: Made, wrong?: { said: string; why: readonly string[] }): Promise<typeof got> => {
    const known = heeded(q.known, q.asked), page = (x: Record<string, unknown> | string) => { const { title, ...p } = k.page(x); /* (what's under it is last, as that's what's still being written) */ return { title: title || calledFor(q.asked), ...p }; }, text = (s: string) => tidied(s).split('\n').filter((l, i) => i || flat(l) !== flat(q.asked)).join('\n').trim();
    // (what's being written is put on the page as it comes, just as any answer is. The word it's in the middle of isn't there yet)
    const coming = live && !wrong ? (s: string) => { const x = k.shape ? soFar(s) as Record<string, unknown> | undefined : text(s); if (!x || typeof x !== 'object' && typeof x !== 'string') return; if (typeof x === 'object') { const at = Object.keys(x).at(-1); if (at && typeof x[at] === 'string') x[at] = (x[at] as string).replace(/\s*\S*$/, ''); } live(JSON.stringify(page(x))); } : undefined;
    const said = await brain.run({ instructions: k.how, text: [known.length ? `THEY’VE TOLD YOU\n${known.join('\n')}` : '', `THEY SAY\n${q.asked}`, wrong ? `LAST TIME YOU WROTE\n${cutTo(wrong.said, 2400)}\n\nWhat was wrong with it:\n${wrong.why.map((w) => `- ${w}`).join('\n')}\nWrite it afresh, without that.` : ''].filter(Boolean).join('\n\n'), ...(k.shape ? { shape: k.shape } : {}), loose: true, ...(SLOW.test(q.asked) ? { long: true as const } : {}), most: Math.max(loose ? most : 0, large ? 1000 : tight && !loose ? 600 : 950), signal, ...(coming ? { live: coming } : {}) }).catch(() => null);
    const x = said && (k.shape ? said.json as Record<string, unknown> | undefined : text(said.text)); if (!x) return null; const json = page(x), d = draftOf(json, held); /* (a shape with nothing in it is no answer) */ return d && (d.says || d.laid.length) ? { text: typeof x === 'string' ? x : JSON.stringify(x), json } : null;
  };
  // (it ran out of room in the middle of what it was writing: what's there is as good as it was, up to its last whole sentence)
  const rescued = (): typeof got => { const d = !signal.aborted && sofar ? wholeSoFar(sofar) : undefined; if (!d) return null; short_ = true; return { text: JSON.stringify(d), json: d }; };
  // (a list of what has nothing of theirs in it is the whole of the page: there's nothing more to be said of it, and a second telling of it only gets it wrong)
  // (no answer came of it. What was found is still theirs to see: ./mind.ts)
  const none = (): Thought => ({ finds, ...(sources.length ? { letters: sources.filter((b) => b.b === 'source').slice(0, 3) } : {}), ...(picture && !made ? { picture } : {}) });
  // (and asked for a recipe with it, there's that to write as well)
  let listed: string | undefined; if (world && plainly === 'write_list' && !TWO.test(q.asked)) { const l = given(groups, () => {}).find((x) => x.name === 'write_list'), f = l && await doing(l), list = f?.change?.blocks.find((b) => b.b === 'list'); if (signal.aborted) return { finds, stopped: true }; busy.clear(); if (change && list?.b === 'list') listed = list.title || 'Your list'; else if (slow()) return none(); }
  let by: Made | undefined; if (kind) { got = await drawn(kind) ?? rescued(); if (got) by = kind; if (signal.aborted) return { finds, stopped: true }; /* (one that's kept them waiting and come to nothing isn't likely to do better asked again) */ if (!got && slow()) return none(); }
  if (!got && !listed) for (let i = 0; i < 4; i++) {
    const inner = new AbortController(), stop = () => inner.abort(); signal.addEventListener('abort', stop, { once: true }); let wants: Group | undefined; id = !plain ? undefined : on?.id ?? `talk-${crypto.randomUUID()}`; try { got = await run(given(groups, (g) => { wants = g; stop(); }), {}, inner.signal, id ? { id, ...(on ? { more: { text: onward, used: on.used } } : {}) } : undefined); } catch { got = null; } finally { signal.removeEventListener('abort', stop); } busy.clear();
    if (signal.aborted) return { finds, stopped: true }; if (!wants) break; const w = opened = wants; groups = [w, ...groups.filter((g) => g !== w)]; got = null; on = undefined;
  }
  if (!got && loose && !told.length) got = rescued();
  // (asked something back about what's waiting, "which Ben?", it's still waiting: it stays on the page, with its button)
  const asksBack = (d: Drafted) => !!q.change && d.laid.every((l) => l.block.b === 'words') && /\?$/.test((d.says || d.title).trim()), out = (d: Drafted, lost = false): Thought => { const own = made ? change : asksBack(d) && !away ? q.change : undefined, reply = replyFrom(remembered(d, q), { ...(own ? { change: own } : {}), held, sources, asked: q.asked }), short = gone || facts.length > begun || !begun ? useful(facts, reply, hidden) : [...facts], pic = own?.picture ?? picture ?? (q.seen?.pic ? { p: 'photo' as const, pic: q.seen.pic, says: 'The picture you took' } : undefined), on = own?.day ?? day;
    // (what InFlite says of being ill or hurt is said whenever they ask about training with it, whether or not the look-up that says it was used)
    const after: Block[] = minds && !ran.has('life_in_the_way') && !JSON.stringify(reply).includes(minds.slice(0, 40)) ? [{ id: 'care-after', b: 'words', text: minds, quiet: true }] : []; after.push(...button()); if (lost) after.push({ id: 'left', b: 'words', text: 'Some of this couldn’t be matched to anything here, so it’s been left out.', quiet: true }); if (short_) after.push({ id: 'short', b: 'words', text: 'There wasn’t room for the end of it. Ask for the rest.', quiet: true }); if (part) after.push({ id: 'part', b: 'words', text: 'That was long, so only part of it was read. Ask about the rest by itself.', quiet: true }); return { reply: beside.length || after.length ? { ...reply, blocks: [...beside, ...reply.blocks, ...after] } : reply, finds: fitting(finds, { asked: q.asked, page: reply, searched, by: soughtBy, world: world || loose && d.laid.length > 0 && d.laid.every((l) => l.world), ...(own ? { change: own } : {}) }), ...(short.length ? { facts: short } : {}), ...(pic ? { picture: pic } : {}), ...(own ? { change: own } : {}), ...(away && !made ? { away } : {}), ...(on ? { day: on } : {}) }; };
  // (one of their own life that it's made up is asked for again with the look-ups that'd say, and where there's still nothing found that's what it says)
  if (own && got && !asking(got) && !stands(draftOf(got.json, held, got.text))) {
    if (!looked && !slow()) { const again_ = await run(lately.filter((l) => l.name !== LOOK_IN), { wrong: { said: got.json === undefined ? got.text : JSON.stringify(got.json), why: [LOOK_FIRST] } }).catch(() => null); if (signal.aborted) return { finds, stopped: true }; busy.clear(); on = id = undefined; got = again_ ?? got; }
    if (!sources.some((b) => b.id === CARE) && !asking(got) && !stands(draftOf(got.json, held, got.text))) return out(NOT_THERE);
  }
  // (a list or a note was plainly asked for, and it answered without writing one: what the look-up needs is asked for by itself, and it's done. Where it's asked them something back, it waits for that)
  const owed = got && (!own || !lists_ || !looked) && !listed && !by && !looked && plainly && NEW_ONE.test(q.asked) && !asksThem(got) ? lately.find((l) => l.name === plainly) : undefined; if (owed) { /* (what's to be on it is in the answer already, where that has a list of its own) */ const d = owed.name === 'write_list' ? draftOf(got!.json, held, got!.text) : undefined, its = d?.laid.map((l) => l.block).find((b) => b.b === 'list' && b.items.length > 1), f = await doing(owed, its?.b === 'list' ? { title: its.title || d!.title, items: its.items } : undefined); if (signal.aborted) return { finds, stopped: true }; busy.clear(); on = id = undefined; if (f?.change) got = await run([]).catch(() => got) ?? got; }
  // (what's gone wrong with one run may be only that one: what was found is still here, and it's asked to answer from that)
  if (!got && !listed && told.length) got = await run([]).catch(() => null) ?? (loose ? rescued() : null); if (signal.aborted) return { finds, stopped: true };
  const urgent = sources.find((b) => b.id === CARE); if (urgent) return { reply: helped(urgent), finds: [] };
  if (listed) return out({ title: listed, laid: [], next: [] });
  let draft = got && drafted(got); if (!draft) return none();
  // (of their own life, nothing's let off as being of the world. One with a figure in it is held against what was found below, and one that has none has to be in it by its words)
  if (own && lists_) { const so = (x: string) => /\d/.test(x) || backed(x, told_(), { clock: r.clock }), laid = draft.laid.map((l) => ({ ...l, world: false, block: l.block.b === 'list' ? { ...l.block, items: l.block.items.filter(so) } : l.block })).filter((l) => l.block.b !== 'list' || l.block.items.length); if (draft.laid.length && !laid.length && !change) return out(NOT_THERE); draft = { ...draft, laid }; }

  // (nothing was found, and it says so: then there's nothing to go on and tell. What's left is that, what they've said themselves, and what they might do about it)
  if (!lists_ && !made && !real().length && !ofNobody(q.asked, folk) && (own ? NOT_KNOWN : NOT_HERE).test([draft.title, draft.says ?? ''].join('. '))) draft = onlyThat(draft, (s) => backed(s, told_(), { clock: r.clock })); if (own && !draft.says && !draft.laid.length && /^\W*nothing here says\W*$/i.test(draft.title)) return out(NOT_THERE);

  /* held against what was found */
  // (what's been said can be gone on from only where the first answer was right, nothing waits to be kept, and nothing in it is of how their body is)
  const keeps = (used?: number): { talk?: Talk } => id && used !== undefined && !part && !made && !hidden.size && (looked || on) ? { talk: { id, used, looks: lately.filter((l) => l.name !== LOOK_IN).map((l) => l.name), today: r.clock.today, zone: r.clock.zone, known: knownAs(q.known), facts: [...facts], told: [...gone?.told ?? [], ...told].slice(-4), held, n, turns: (on?.turns ?? 0) + 1 } } : {};
  const why = wrongIn(draft, against()); if (!why.length) return { ...out(draft), ...keeps(got?.held) };
  // (what's right of the first one stays up while it's put right, and the whole of the second takes its place at once: words that are there and then aren't are worse than words that wait)
  // (and what it says is done, with nothing put forward, needs what would put it forward, which it may not have been given)
  on = undefined; const undone = why.includes(UNDONE), unseen = !looked && (!loose || poorly), sums = lately.filter((l) => l.name === 'work_out' && why.some((w) => /use work_out/.test(w))); tellFound('Checking it over'); const next = by ? await drawn(by, { said: got!.text, why }) : await run(undone ? given([...new Set<Group>(['changes', ...groups])], () => {}).filter((l) => l.name !== LOOK_IN) : unseen ? lately.filter((l) => l.name !== LOOK_IN) : sums, { wrong: { said: got!.json === undefined ? got!.text : JSON.stringify(got!.json), why } }).catch(() => null); if (signal.aborted) return { finds, stopped: true };
  const second = next && drafted(next), left = second ? wrongIn(second, against()) : why; if (second && !left.length) { short_ = false; return out(second); }
  // (whichever has more left of it once what's wrong has gone. With no title of its own, the first thing that's right is one)
  const a = against(), some = [...(second ? [{ d: second, r: righted(second, a) }] : []), { d: draft, r: righted(draft, gone ? { ...a, looked: true } : a) }].map(({ d, r: x }) => ({ d, x: titled(x, change && made ? change : undefined, !!d.title, !change && x.laid.length > 0 && x.laid.every((l) => l.world) && !ofTheirOwn(q.asked, folk) ? poorly ? TAKE_IT_EASY.title : plainly_(q.asked, x.laid) : '') })).filter(({ d, x }) => made || !!x.says || !!x.figure || x.laid.length > 0 || !d.laid.length || SAYS.test(x.title) || !!x.title && x.title === d.title && isThere(x.title)).map(({ d, x }) => ({ ...x, lost: muchOf(x) < muchOf(d) })).filter((d) => d.title && (d.says || d.figure || d.laid.length || made || d.title.length > 3)); /* (of their own life, a title that's only left because it's too short to be held to anything is as made up as what was under it) */ const alone = (x: Drafted): boolean => own && !x.says && !x.figure && !x.laid.length && (!!draft.says || draft.laid.length > 0) && !NOT_KNOWN.test(x.title) && !isThere(x.title), best = some.find((x) => made || !alone(x) && ( !x.lost || x.says || x.figure || x.laid.length > 0 || !HERE_IT_IS.test(x.title) && !(world && NOT_HERE.test(x.title)))); if (!best && (poorly || a.wary && [draft, second].some((d) => d && hardOne(d, a)))) return out({ ...TAKE_IT_EASY, says: `${NOT_BEST[unwellNow() as 'surely' | 'maybe']}, so nothing hard until you are. Ask for an easy one, and it’ll be made.` });
  // (nothing's left of it. Of their own life, it says what isn't here. Of the world it's asked for once more, as it is for anybody, and a page is never left with nothing on it. Where something was found, that's shown: ./mind.ts)
  if (!best) { const near = wordsOf(q.asked), /* (“Found for ‘vet’” only says what was looked for) */ about = real().some((f) => f !== q.asked && !/^Found for “/.test(f) && shares(near, wordsOf(f))); if (own && (!real().length || !about && (ofWhere(q.asked) || ofSomebody(q.asked, folk)))) return out(NOT_THERE); const nobodys = ofNobody(q.asked, folk); if (own || q.change || finds.length && !nobodys) return none(); const last = slow() ? null : await run([], { wrong: { said: JSON.stringify(got!.json ?? got!.text), why: [FOR_ANYBODY] } }).catch(() => null), third = last && drafted(last); if (signal.aborted) return { finds, stopped: true }; if (third && !wrongIn(third, against()).length) return out(third); return nobodys ? out(NOT_SURE) : none(); }
  if (own && !best.says && !best.figure && !best.laid.length && /^\W*nothing here says\W*$/i.test(best.title)) return out(NOT_THERE); const { lost, ...rest } = best; return out(rest, lost);
}
/** Says that it isn't known, which is always so when nothing's been found. */
const NOT_KNOWN = /^\W*(?:no\b|not\b|nothing\b|none\b|nobody\b|you haven[’']t\b|you (?:didn|don)[’']t (?:say|have)\b|(?:InFlite|Ask) (?:can[’']t|doesn[’']t|has no)\b)|\bI (?:can|don[’']t|can[’']t|couldn[’']t|haven[’']t|didn[’']t)\b|\b(?:isn[’']t|aren[’']t) (?:here|kept|known|anything)\b|\bnothing (?:here|was|is)\b/i;
/** Says that InFlite hasn't got it. ("No, never" is an answer.) */
const NOT_HERE = /\bnothing (?:here|says|was found|to say)\b|\b(?:isn[’']t|aren[’']t|not) (?:here|kept|recorded)\b|\bno record\b|\b(?:can[’']t|couldn[’']t|didn[’']t) find\b/i;
/** What they might do about it, or be asked. */
const TO_TRY = /^\W*(?:you (?:could|can|might|may)|try|ask|ring|call|look|check|say|tell|add|if|search|once|when|put|give|send|it (?:may|might|could))\b|\?\W*$/i;
/** It with nothing in it but that it isn't known. */
const onlyThat = (d: Drafted, told: (s: string) => boolean): Drafted => { const ok = (s: string) => NOT_KNOWN.test(s) || TO_TRY.test(s) || told(s), all = (s: string) => sentences(s).filter(ok).join(' '), { says: was, figure: _, ...rest } = d, says = was && all(was); return { ...rest, ...(says ? { says } : {}), laid: d.laid.flatMap((l): Drafted['laid'] => { const b = l.block; if (b.b === 'words') { const text = all(b.text); return text ? [{ ...l, block: { ...b, text } }] : []; } if (b.b === 'list') { const items = b.items.filter(ok); return items.length ? [{ ...l, block: { ...b, items } }] : []; } return []; }) }; };
/** One that would be hard, among what's waiting. */
const hardIn = (c: Change): boolean => c.steps.some((s) => (s.item?.type === 'activity' || s.do === 'move-session') && isHard(s.item?.title ?? s.say)) || /\ba (?:hard|big) one\b/.test(c.picture?.says ?? '');
/** Only says that something's coming, so with nothing under it there's nothing there. */
const HERE_IT_IS = /^\W*(?:here(?:[’']s| (?:it|they) (?:is|are)| you (?:go|are)| (?:is|are))|this is|what (?:he|she|they|the|your|you)|your [\p{L}’'-]+(?: [\p{L}’'-]+)?\W*$)/iu, FOR_ANYBODY = 'it was all about them or people they know, and none of that was found. Answer it as it is for anybody, with nobody’s name in it and nothing that’s said to have happened';
const NOT_SURE: Drafted = { title: 'I couldn’t be sure of an answer', says: 'What came back had things in it that aren’t from anything here, so none of it’s shown. Ask it another way, or say a little more.', laid: [], next: [] };
const TAKE_IT_EASY: Drafted = { title: 'An easy one, or a rest', laid: [], next: ['Make me an easy one'] };
/** What's said to somebody who needs help now, and nothing with it. */
export const helped = (b: Block): Reply => ({ title: 'Get help with this now', blocks: [b], next: [] });
const TURN = Symbol('turn');
/** With a title from the rest of it, where its own had to go. '' when there's nothing short enough to be one. `wrong`: it had one, and that wasn't so. What came after an answer that's wrong isn't the
 *  answer: made one, it reads as though it were. What's put forward has its own words for it, and a figure that's right is one by itself; with neither there's no answer here. */
function titled(d: Drafted, change?: Change, wrong = false, instead = ''): Drafted {
  // (where all that's under it is of the world and right, only its title goes, and a plain one takes its place)
  if (!d.title && instead) { const one = sentences(d.says ?? '')[0]; return one && one.length <= 48 ? titled(d) : { ...d, title: instead }; }
  if (d.title) return d; if (wrong && !change) { const { figure, ...x } = d; return figure ? { ...x, title: figure } : d; } const [one, ...rest] = sentences(d.says ?? ''); if (one && one.length <= 64) { const { says: _, ...x } = d; return { ...x, title: one.replace(/(?<!…)\.$/, ''), ...(rest.length ? { says: rest.join(' ') } : {}) }; }
  if (d.figure) { const { figure, ...x } = d; return { ...x, title: figure }; } const step = change && (change.steps[0]?.say ?? change.acts?.[0]?.say); return step && step.length <= PLAIN ? { ...d, title: sentences(step)[0]!.replace(/\.$/, '').slice(0, 64), ...(d.says ? {} : { says: 'It waits for you to keep it.', waits: true as const }) } : d;
}
/** What a page is called when its own title couldn't stay: what they asked for, by name, or only how many of them there are. */
const plainly_ = (asked: string, laid: Drafted['laid']): string => /^\W*(?:what|which|who|how|why|when|where|is|are|do|does|should|can|could)\b/i.test(asked) ? laid.some(({ block: b }) => (b.b === 'list' || b.b === 'table') && (b.b === 'list' ? b.items : b.rows).length > 1) ? 'Here’s what would do' : 'Here’s one way' : calledFor(asked);
/** Something lasting they've said is only offered, in the words that'd keep it, and only when they said it. */
function remembered(d: Drafted, q: Question): Drafted {
  const { remember, ...rest } = d; if (!remember || untold(remember, [q.asked]).length || q.known.some((k) => flat(k) === flat(remember)) || flat(remember).split(' ').filter((w) => w.length > 3).some((w) => !flat(q.asked).includes(w.slice(0, 5)))) return rest; return { ...rest, next: [`Remember that ${/^I\b/.test(remember) ? remember : remember.charAt(0).toLowerCase() + remember.slice(1)}`, ...rest.next].slice(0, 2) };
}
