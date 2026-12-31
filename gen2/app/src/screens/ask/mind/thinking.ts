// One question, thought through: which look-ups the model's given, what it finds and puts forward, and an answer that's held against what
// was found before anyone sees it. What isn't so is asked for again once, with what was wrong, and then its sentence goes. Everything
// comes in by its arguments, so the app, the tests and the trial all go the same way. Nothing here changes anything, or keeps anything.
import type { Block, Find, MindPicture } from '../../../native/parts-mind.ts';
import { hurtOf, illOf } from '../../fitness/season-words.ts';
import { flat, type Records } from '../records.ts';
import { GONE, LOOKING, asideOf, cutTo, fieldTokens, lookTokens, tokens } from './brain.ts';
import { called, isOurs, private_, remade, wordsIn } from './change.ts';
import { amiss, mended, sentences, tidied, untold } from './check.ts';
import { CARE, careBlock, careFor, unwell } from './coach-care.ts';
import { dayIn } from './coach-reads.ts';
import { ABOUT, LOOK_IN, choose, everyLook, likely, lookIn, sameAgain, waitingLook, type Group } from './looks.ts';
import { noting } from './step-from.ts';
import { doneThen } from './period.ts';
import { chatted, talkOf } from './chat.ts';
import { dayish, worldly } from './kind.ts';
import { SHAPE, draftOf, linesFor, nothingHeld, replyFrom, UNDONE, righted, shownSoFar, wrongIn, type Against, type Drafted } from './reply.ts';
import { canGoOn, heldAgain, knownAs, type Talk } from './going-on.ts';
import { INSTRUCTIONS, textFor, waitingSaid, writing, writingText } from './words.ts';
import { figuresIn, wordsOf } from './figures.ts';
import type { Args, Brain, Change, Ctx, Found, Look, Read, Reply, Run, Turned } from './types.ts';

export interface Question {
  asked: string; on: string; r: Records; brain: Brain; read: Read; /** what they've told it to remember */ known: readonly string[]; before: readonly Turned[]; /** what's waiting to be kept */ change?: Change; seen?: { words: string; pic: string }; /** the picture itself isn't here to be looked at, only the words on it */ blind?: true; /** it was longer than can be asked, and this is the first of it */ part?: true; /** the conversation this may go on with (./going-on.ts) */ talk?: Talk; signal: AbortSignal;
  /** as much of the answer as there is, all of it checked, and what it would change */ live?(so: Reply, change?: Change): void; /** the same, as it came */ raw?(sofar: string): void; looking?: Run['looking'];
  /** what's been found so far, and what it's doing */ found?(finds: Find[], busy: string | undefined, picture?: MindPicture): void;
}
export interface Thought { reply?: Reply; finds: Find[]; picture?: MindPicture; change?: Change; day?: string; /** what the next question may be answered from as well */ facts?: string[]; /** what it found of other people's words, for when no answer came of it */ letters?: Block[]; /** it was stopped */ stopped?: true; /** what the next question may go on from */ talk?: Talk }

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
    const { brain, signal } = q, most = brain.size === 'large' ? 700 : 400, facts = [o.from, o.about, q.asked], ask = (wrong?: Parameters<typeof writingText>[2]) => brain.run({ instructions: writing(!!o.loose), text: writingText(o.about, o.from, wrong), ...(o.shape ? { shape: o.shape } : {}), ...(o.loose ? { loose: true as const } : {}), most, signal });
    const got = await ask(); if (!got) return null; if (o.shape) return got.json === undefined ? null : JSON.stringify(got.json); const said = tidied(got.text); if (!said) return null; const around = { clock: q.r.clock, world: !!o.loose, done: true }, bad = amiss(said, facts, around); if (!bad.length) return said;
    const again = await ask({ said, why: bad }), next = again && tidied(again.text), use = next && amiss(next, facts, around).length < bad.length ? next : said; return mended(use, facts, around) || null;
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

/** How much of its room the look-ups may have. */
const forLooks = (room: number): number => Math.floor(room * (room < 6000 ? .23 : .3));
/** What it's told and given for any question at all, where there's room for every look-up. Where there isn't, each question has its own. */
export async function readied(brain: Pick<Brain, 'size' | 'room'>): Promise<{ instructions: string; looks: Pick<Look, 'name' | 'about' | 'takes'>[] } | null> { const { looks, rest } = choose([], await everyLook(), forLooks(brain.room)); return rest.length ? null : { instructions: INSTRUCTIONS[brain.size], looks: looks.map(({ name, about, takes }) => ({ name, about, takes })) }; }

/** Null: nothing good came of it. */
export async function think(q: Question): Promise<Thought | null> {
  const { brain, signal, r } = q, large = brain.size === 'large', instructions = INSTRUCTIONS[brain.size], shape = SHAPE[brain.size], tight = brain.room < 6000, loose = WRITES.test(q.asked), most = Math.min(Math.floor(brain.room * (tight ? .13 : .16)) + (loose ? tight ? 150 : 500 : 0), 2400);
  // (somebody who should get help now is told so, in words that are never the model's, and nothing else is thought about)
  // (unless it's of somebody else, and what they've asked for is a message about it: then it's said over what they asked for)
  const care = careFor(q.asked, q.before.map((b) => b.asked)); if (care && !care.other) return { reply: helped(careBlock(care.say)), finds: [] }; const talk = !care && !q.seen && !q.change && talkOf(q.asked); if (talk) return chatted(q, talk); const beside = care ? [careBlock(care.say)] : []; const ill = care ? null : unwell(q.asked), minds = ill && (ill.is === 'ill' ? illOf(ill.what, r.clock.today, r.clock.today) : hurtOf(ill.part, ill.bad, r.clock.today, { run: true, swim: true } as never)).care, ran = new Set<string>();
  // (what the last answers were from is still so: a follow-up is about that as often as not, and hasn't to be looked up again)
  // (and only on the day it was looked up: by the next, "tomorrow" is another day and the weather's another's)
  // (what they did in some stretch that's been: whatever's said of it is of those days)
  const world = !q.change && !q.seen && !care && !q.before.some((b) => !b.old) && worldly(q.asked), shows = dayish(q.asked) || q.before.some((b) => !b.old && dayish(b.asked)); const then = doneThen(q.asked, q.before.filter((b) => !b.old), r.clock);
  const facts: string[] = [...new Set(q.before.flatMap((b) => b.old ? [] : b.facts ?? []))], hidden = new Set<string>(), told: string[] = [], finds: Find[] = [], sources: Block[] = [], held = nothingHeld(); let picture: MindPicture | undefined, change = q.change, made = false, day: string | undefined, looked = false, n = 0; /* the conversation that's gone on with, while it is */ let on: Talk | undefined; const busy = new Map<number, Find>(); let turn = 0;
  const tellFound = (say?: string) => q.found?.([...finds, ...busy.values()], say, made ? change?.picture ?? picture : picture);
  const ctx: Ctx = { r, signal, asked: q.asked, before: [...q.before], on: q.on, known: [...q.known], ...(q.seen ? { seen: q.seen } : {}), read: q.read, write: writer(q), get change() { return change; }, get facts() { return facts; }, hidden };
  const against = (): Against => ({ said: q.before.flatMap((b) => b.old ? [] : [b.asked, ...sentences(b.said), ...(b.change ?? '').split('; ')]).filter(Boolean), facts: [...facts, ...q.known, ...(q.seen ? [q.seen.words] : []), ...(change ? [...waitingSaid(change), ...(change.notes ?? []), ...wordsIn(change).map((w) => w.text)] : [])].filter(Boolean), asked: q.asked, around: { clock: r.clock }, looked: looked || !!on, held, ...(then ? { then } : {}), ...(made && change ? { change } : {}) });
  /** Everything a look-up gives back is kept here, and numbered for the model so that it can point to where a thing came from. */
  let line: Promise<unknown> = Promise.resolve(); const taking = (l: Look): Look => ({ ...l, run(a, c) { const by = Date.now() + LOOKING - 1000; if (ONLY_READS.has(l.name) || l.name === LOOK_IN) return taken(l, a, c, by); const mine = line.then(() => taken(l, a, c, by)); line = mine.catch(() => {}); return mine; } });
  const taken = async (l: Look, a: Args, c: Ctx, by: number): Promise<Found> => {
    const f = await inTime(() => l.run(a, c), by); if (!f) return { text: GONE, facts: [], no: GONE }; if (l.name === LOOK_IN) return f; looked = true; ran.add(l.name); for (const x of [...f.facts, ...(f.change?.notes ?? []), ...(f.no ? [f.no] : [])]) { facts.push(x); if (f.private?.includes(x) || private_(x, '').length) hidden.add(x); } if (f.no) held.misses.push(f.no); else if (f.facts.length === 1 && f.facts[0] === f.text && !f.finds?.length && !f.blocks?.length) held.misses.push(f.text); if (DAYS.has(l.name)) day = dayIn(typeof a.day === 'string' ? a.day : '', r.clock) ?? (l.name === 'weather' ? r.clock.today : day);
    const marks: string[] = []; for (const x of f.finds ?? []) { const had = [...held.finds].find(([, y]) => y.id === x.id && y.title === x.title); let k = had?.[0]; if (k === undefined) { k = ++n; held.finds.set(k, x); held.lines.set(k, linesFor(x, f.facts)); if (finds.length < 12) finds.push(x); } if (marks.length < 8) marks.push(`[${k}] ${cutTo(called(x.title), 44)}`); }
    for (const b of f.blocks ?? []) { if (sources.some((x) => x.id === b.id)) continue; const k = ++n; sources.push(b); held.blocks.set(k, b); marks.push(`[${k}] ${b.b === 'source' ? `what ${cutTo(called(b.who), 30)} wrote${b.when ? ` ${b.when.toLowerCase()}` : ''}` : `the ${b.b === 'keys' ? 'key' : b.b}`}, to show whole`); }
    if (f.picture && (f.picture.p !== 'day' || shows)) picture = f.picture; if (f.change) { const its = await noting(f.change, r); change = change && !same(change, its) ? await noting(await joined(change, its, c), r) : its; made = true; }
    const text = `${marks.length ? `${NUMBERS}${marks.join(', ')}\n` : ''}${f.text}`; told.push(f.text); return { ...f, text };
  };
  const looking: Run['looking'] = (l, a, f) => { q.looking?.(l, a, f); if (l.name === LOOK_IN) return; if (!f) { const id = ++turn, say = l.busy(a); (a as Args & { [K: symbol]: number })[TURN] = id; busy.set(id, { id: `look-${id}`, ...signOf(l.name), title: say, going: true }); tellFound(say); } else { busy.delete((a as { [K: symbol]: number })[TURN] ?? [...busy.keys()][0]!); tellFound([...busy.values()].at(-1)?.title); } };

  /* which look-ups it has */
  const all = await everyLook(), first = likely({ asked: q.asked, on: q.on, before: q.before, ...(q.change ? { change: q.change } : {}), ...(q.seen ? { seen: q.seen } : {}) }); let groups = first.groups;
  // (it goes on with the last one where that's still so, has what this needs and has room. What's to be written, what a picture's of, and anyone ill or hurt is begun afresh)
  const plain = !loose && !q.change && !q.seen && !care && !ill && !q.part, onward = textFor({ asked: q.asked, clock: r.clock, on: q.on, known: [], before: [], most: 6000 }), its = plain && q.talk && canGoOn(q.talk, { clock: r.clock, known: q.known, asks: onward, needs: shape.reduce((k, f) => k + fieldTokens(f), 0) + most, room: brain.room }) ? q.talk : undefined, again = its && sameAgain(its.looks, all, { asked: q.asked, on: q.on, before: q.before });
  if (its && again) { on = its; ({ n } = its); Object.assign(held, heldAgain(its.held)); for (const f of its.facts) if (!facts.includes(f)) facts.push(f); }
  const gone = on, begun = facts.length;
  if (!on && !first.sure && !large && !loose && !world) { const g = await sorted(q); if (signal.aborted) return { finds, stopped: true }; if (g) groups = [g, ...groups.filter((x) => x !== g)]; }
  const waiting = q.change ? await waitingLook() : null, /* (something long they've pasted takes its room from the look-ups: there's always one of them, and a way to the rest) */ budget = forLooks(brain.room) - Math.max(0, tokens(q.asked) - 180), fixed = tokens(instructions) + shape.reduce((k, f) => k + fieldTokens(f), 0) + most;
  const live = q.live || q.raw ? (s: string) => { q.raw?.(s); if (!q.live || signal.aborted) return; const so = shownSoFar(s, against()); if (so) q.live(beside.length ? { ...so, blocks: [...beside, ...so.blocks] } : so, made ? change : undefined); } : undefined;
  let part = !!q.part; const run = async (looks: Look[], more: { wrong?: { said: string; why: readonly string[] } } = {}, from = signal, talk?: Run['talk']) => {
    const room = Math.max(900, (brain.room - fixed - looks.reduce((k, l) => k + lookTokens(l), 0) - asideOf(brain.room, looks.length)) * 3.3), lines = [...gone?.told ?? [], ...told].slice(-6), found = lines.length ? lines.map((t) => cutTo(t, Math.floor(room * .55 / lines.length))) : undefined;
    const said = await brain.run({ instructions, text: textFor({ asked: q.asked, clock: r.clock, on: q.on, known: q.known, before: q.before, ...(change ? { change } : {}), ...(q.seen ? { seen: q.seen } : {}), ...(r.home ? { home: r.home.label } : {}), ...(found ? { found } : {}), ...more, most: room }), ...(looks.length ? { looks, ctx, looking } : {}), shape, ...(q.seen?.pic && !q.blind ? { pic: q.seen.pic } : {}), ...(loose ? { loose: true as const } : {}), most, signal: from, ...(talk ? { talk } : {}), ...(live && !more.wrong ? { live } : {}) }); if (said?.cut) part = true; return said;
  };
  let opened: Group | undefined; const offered = new Set<string>();
  let lately: Look[] = []; const given = (g: readonly Group[], open: (g: Group) => void) => { const { looks, rest } = on && again ? again : choose(g, all, budget - (waiting ? lookTokens(waiting) : 0), { asked: q.asked, before: q.before, had: offered, ...(world ? { world } : {}), ...(q.change && q.before.length ? { last: q.before.at(-1)!.asked } : {}), ...(opened ? { opened } : {}) }); looks.forEach((l) => offered.add(l.name)); return lately = [...(waiting ? [taking(waiting)] : []), ...looks.map(taking), ...(rest.length ? [lookIn(rest, open)] : [])]; };

  /* asked, and asked again with other look-ups if that's what it wants */
  let got: Awaited<ReturnType<Brain['run']>> = null, id: string | undefined; for (let i = 0; i < 4; i++) {
    const inner = new AbortController(), stop = () => inner.abort(); signal.addEventListener('abort', stop, { once: true }); let wants: Group | undefined; id = !plain ? undefined : on?.id ?? `talk-${crypto.randomUUID()}`; try { got = await run(given(groups, (g) => { wants = g; stop(); }), {}, inner.signal, id ? { id, ...(on ? { more: { text: onward, used: on.used } } : {}) } : undefined); } catch { got = null; } finally { signal.removeEventListener('abort', stop); } busy.clear();
    if (signal.aborted) return { finds, stopped: true }; if (!wants) break; const w = opened = wants; groups = [w, ...groups.filter((g) => g !== w)]; got = null; on = undefined;
  }
  // (what's gone wrong with one run may be only that one: what was found is still here, and it's asked to answer from that)
  if (!got && told.length) got = await run([]).catch(() => null); if (signal.aborted) return { finds, stopped: true };
  const urgent = sources.find((b) => b.id === CARE); if (urgent) return { reply: helped(urgent), finds: [] };
  // (asked something back about what's waiting, "which Ben?", it's still waiting: it stays on the page, with its button)
  const asksBack = (d: Drafted) => !!q.change && d.laid.every((l) => l.block.b === 'words') && /\?$/.test((d.says || d.title).trim()), out = (d: Drafted): Thought => { const own = made ? change : asksBack(d) ? q.change : undefined, reply = replyFrom(remembered(d, q), { ...(own ? { change: own } : {}), held, sources }), short = gone || facts.length > begun || !begun ? useful(facts, reply, hidden) : [...facts], pic = own?.picture ?? picture ?? (q.seen?.pic ? { p: 'photo' as const, pic: q.seen.pic, says: 'The picture you took' } : undefined), on = own?.day ?? day;
    // (what InFlite says of being ill or hurt is said whenever they ask about training with it, whether or not the look-up that says it was used)
    const after: Block[] = minds && !ran.has('life_in_the_way') && !JSON.stringify(reply).includes(minds.slice(0, 40)) ? [{ id: 'care-after', b: 'words', text: minds, quiet: true }] : []; if (part) after.push({ id: 'part', b: 'words', text: 'That was long, so only part of it was read. Ask about the rest by itself.', quiet: true }); return { reply: beside.length || after.length ? { ...reply, blocks: [...beside, ...reply.blocks, ...after] } : reply, finds, ...(short.length ? { facts: short } : {}), ...(pic ? { picture: pic } : {}), ...(own ? { change: own } : {}), ...(on ? { day: on } : {}) }; };
  // (no answer came of it. What was found is still theirs to see: ./mind.ts)
  const none = (): Thought => ({ finds, ...(sources.length ? { letters: sources.filter((b) => b.b === 'source').slice(0, 3) } : {}), ...(picture && !made ? { picture } : {}) }); let draft = got && draftOf(got.json, held, got.text); if (!draft) return none();

  /* held against what was found */
  // (what's been said can be gone on from only where the first answer was right, nothing waits to be kept, and nothing in it is of how their body is)
  const keeps = (used?: number): { talk?: Talk } => id && used !== undefined && !part && !made && !hidden.size && (looked || on) ? { talk: { id, used, looks: lately.filter((l) => l.name !== LOOK_IN).map((l) => l.name), today: r.clock.today, zone: r.clock.zone, known: knownAs(q.known), facts: [...facts], told: [...gone?.told ?? [], ...told].slice(-4), held, n, turns: (on?.turns ?? 0) + 1 } } : {};
  const why = wrongIn(draft, against()); if (!why.length) return { ...out(draft), ...keeps(got?.held) };
  // (what's right of the first one stays up while it's put right, and the whole of the second takes its place at once: words that are there and then aren't are worse than words that wait)
  // (and what it says is done, with nothing put forward, needs what would put it forward, which it may not have been given)
  on = undefined; const undone = why.includes(UNDONE), unseen = !looked && !loose, sums = lately.filter((l) => l.name === 'work_out' && why.some((w) => /use work_out/.test(w))); tellFound('Checking it over'); const next = await run(undone ? given([...new Set<Group>(['changes', ...groups])], () => {}).filter((l) => l.name !== LOOK_IN) : unseen ? lately.filter((l) => l.name !== LOOK_IN) : sums, { wrong: { said: got!.json === undefined ? got!.text : JSON.stringify(got!.json), why } }).catch(() => null); if (signal.aborted) return { finds, stopped: true };
  const second = next && draftOf(next.json, held, next.text), left = second ? wrongIn(second, against()) : why; if (second && !left.length) return out(second);
  // (whichever has more left of it once what's wrong has gone. With no title of its own, the first thing that's right is one)
  const a = against(), some = [...(second ? [righted(second, a)] : []), righted(draft, gone ? { ...a, looked: true } : a)].map((d, i, all) => titled(d, change && made ? change : undefined, !!(i === all.length - 1 ? draft : second)!.title)).filter((d) => d.title && (d.says || d.figure || d.laid.length || made || d.title.length > 3)); draft = some[0] ?? null; return draft ? out(draft) : none();
}
/** What's said to somebody who needs help now, and nothing with it. */
export const helped = (b: Block): Reply => ({ title: 'Get help with this now', blocks: [b], next: [] });
const TURN = Symbol('turn');
/** With a title from the rest of it, where its own had to go. '' when there's nothing short enough to be one. `wrong`: it had one, and that wasn't so. What came after an answer that's wrong isn't the
 *  answer: made one, it reads as though it were. What's put forward has its own words for it, and a figure that's right is one by itself; with neither there's no answer here. */
function titled(d: Drafted, change?: Change, wrong = false): Drafted {
  if (d.title) return d; if (wrong && !change) { const { figure, ...x } = d; return figure ? { ...x, title: figure } : d; } const [one, ...rest] = sentences(d.says ?? ''); if (one && one.length <= 64) { const { says: _, ...x } = d; return { ...x, title: one.replace(/(?<!…)\.$/, ''), ...(rest.length ? { says: rest.join(' ') } : {}) }; }
  if (d.figure) { const { figure, ...x } = d; return { ...x, title: figure }; } const step = change && (change.steps[0]?.say ?? change.acts?.[0]?.say); return step && step.length <= PLAIN ? { ...d, title: sentences(step)[0]!.replace(/\.$/, '').slice(0, 64), ...(d.says ? {} : { says: 'It waits for you to keep it.', waits: true as const }) } : d;
}
/** Something lasting they've said is only offered, in the words that'd keep it, and only when they said it. */
function remembered(d: Drafted, q: Question): Drafted {
  const { remember, ...rest } = d; if (!remember || untold(remember, [q.asked]).length || q.known.some((k) => flat(k) === flat(remember)) || flat(remember).split(' ').filter((w) => w.length > 3).some((w) => !flat(q.asked).includes(w.slice(0, 5)))) return rest; return { ...rest, next: [`Remember that ${/^I\b/.test(remember) ? remember : remember.charAt(0).toLowerCase() + remember.slice(1)}`, ...rest.next].slice(0, 2) };
}
