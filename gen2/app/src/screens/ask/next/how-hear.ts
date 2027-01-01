// How they are, from what they've just said, what's kept, and what Fitness has been told. mind.ts asks it once for each thing said, before anything's thought about, and everything after goes by what it gives. What the second reader hasn't read yet
// waits here, and is read before any session goes by: a thing said in a turn of its own counts as much as one said beside what's asked for. ENGINE's.
import { careFor, trains } from '../mind/coach-care.ts';
import { doesSomething, onlyAsks } from '../mind/asked-for.ts';
import type { Brain, Minded, Read } from '../mind/types.ts';
import { sortOf_, wellnessNow, type Wellness } from '../mind/well.ts';
import { readWhen, type Clock } from '../when.ts';
import { fitness } from './how-fitness.ts';
import { allOf, held, inFitness, onDrop, setHow, weighedAlready } from './how-keep.ts';
import { byWords } from './how-lists.ts';
import { flat, inOrder, mayRead, readHow, sameOne, standing, together, weighs, weighsAll, type ByWords, type Put } from './how-read.ts';
import type { HowYouAre, Read1, Weighed } from './how-types.ts';
import { HOW } from './on.ts';

/** `asked`: what they've just said. `before`, `today`: what they've said lately that still counts and hasn't been weighed by itself (`stillCounts`). `trains`: there's something to train by in it, or waiting. `does`: a session's really asked for, or one waits, so that it's all read first. */
export interface Hearing { asked: string; before: readonly { asked: string; old?: true }[]; today: readonly string[]; known: readonly string[]; plain: boolean; trains: boolean; does?: boolean; brain: Brain | null; read: Read; clock: Clock; signal: AbortSignal }
/** One thing they've said: when, what was known of them before it, what the lists make of it, and what the second reader does, once it's read it. `got`, `made`: what came of it, and all that was known once it had. Only in memory. */
interface Said { said: string; at: number; /** the day that was, for one that's only read on the next */ day: string; was: readonly HowYouAre[]; words: ByWords; only: boolean; read: boolean; model: Read1 | null; got?: Put; made?: string }
let sayings: readonly Said[] = [], /** which time round this is: what's still being read as they go, or have it all forgotten, is nobody's */ life = 0; onDrop.add(() => { sayings = []; life++; });
/** No more than these wait to be read: each is as soon as its page is made, so what waits is only what they've said over that. */
const MOST = 6, recs = new WeakMap<Hearing, Said>(), worst = (a: Wellness, b: Wellness): Wellness => a === 'surely' || b === 'surely' ? 'surely' : a === 'maybe' || b === 'maybe' ? 'maybe' : 'no';
/** Whether something they said earlier is still to be read by the lists: it isn't once it's been weighed by itself, as what came of that is what's kept, and nothing they said before they said that they're well counts. (what's said of a chest that hurts always does, for the day: ../mind/coach-care.ts) */
export const stillCounts = (m: Pick<Minded, 'asked' | 'at'>): boolean => { const h = held.peek(); if (!HOW.on || !h && !weighedAlready.size) return true; if (h?.well && m.at <= h.well) return !!careFor(m.asked); return !weighedAlready.has(m.asked) && !(h && m.at < h.at) || !!careFor(m.asked); };
/** They've said that they're better, and nothing else. */
export const onlyBetter = (asked: string): boolean => !trains(asked) && !onlyAsks(asked) && (asked.trim().split(/\s+/).length <= 4 || !doesSomething(asked));

/* ---- one thing they've said ---- */
const key = (all: readonly HowYouAre[]): string => JSON.stringify(all), known = (today: string): readonly HowYouAre[] => standing(allOf(held.peek()), today);
function heard(said: string, words: ByWords, was: readonly HowYouAre[], only: boolean, day: string): Said { let at = Date.now(); while (sayings.some((x) => x.at === at)) at += .001; const s: Said = { said, at, day, was, words, only, read: false, model: null }; /* (said again with more to it, it's the one thing) */ sayings = [...sayings.filter((x) => !x.read && !flat(said).includes(flat(x.said).replace(/[\s,.!?…]+$/, ''))).slice(1 - MOST), s]; return s; }
const unread = (): Said[] => { const well = held.peek()?.well ?? 0; return sayings.filter((x) => !x.read && x.at > well); };
/** Whether there's anything of theirs that's still to be read before a session may go by. */
export const isUnread = (): boolean => HOW.on && unread().length > 0;
/** Keeps what comes of it. Read after something else was said, it's put where it was among them: what the lists alone had made of it goes, and what was known before comes back. */
function weigh(s: Said, today: string): void {
  const h = held.peek(), now = known(today); let base = now; if (s.got) { if (h?.well && h.well > s.at) return; const its = (x: HowYouAre) => x.at === s.at && x.by !== 'them', stays = now.filter((x) => !its(x)); base = key(now) === s.made ? s.was : inOrder([...stays, ...s.was.filter((x) => now.some((y) => its(y) && sameOne(x, y)) && !stays.some((y) => sameOne(x, y)))]); }
  const [had, ...also] = base, got = together({ words: s.words, model: s.model, had: had ?? null, also, said: s.said, today, day: s.day, at: s.at, only: s.only, ...(h?.no ? { no: h.no } : {}) }), next = got.all ?? base; s.got = got; weighedAlready.add(s.said);
  if (key(next) !== key(allOf(h))) void setHow(next, got.clear && !next.some((x) => x.is !== 'expecting') ? { well: s.at } : {}); s.made = key(known(today));
}
/** The second reader reads it. False: that was stopped. */
async function look(s: Said, h: Hearing, signal: AbortSignal): Promise<boolean> { const mine = life, model = await readHow({ said: s.said, brain: h.brain, signal }); if (signal.aborted || mine !== life) return false; s.model = model; s.read = true; weigh(s, h.clock.today); return true; }
/** All that's waiting to be read, the first said first. */
async function lookAll(h: Hearing, signal: AbortSignal): Promise<boolean> { for (const s of unread()) { if (!mayRead(h.brain)) break; if (!await look(s, h, signal)) return false; } return true; }
/** They've said something of a chest that hurts, or the like, and have the page that says to get help (../mind/coach-care.ts). Nothing's made hard after it either, until they say that they're fine. */
export function heardCare(asked: string, today: string): void { if (!HOW.on) return; weigh(heard(asked, { how: 'surely', is: { is: 'ill', worse: true, since: today, quote: asked, by: 'words' }, fine: false, named: true }, known(today), false, today), today); }

/* ---- all of it ---- */
/** Whether what Fitness has is of what they've asked for: where it names the sports it stops, it's only of those, and the gate looks at each session by itself. */
const ofIt = (f: HowYouAre, asked: string): boolean => { if (!f.sports?.length) return true; const t = flat(asked), s = /\b(?:run|runs|running|jog\w*|parkrun)\b/.test(t) ? 'run' : /\bswim\w*/.test(t) ? 'swim' : /\b(?:rid(?:e|es|ing)|bike|spin|turbo|cycl\w+)\b/.test(t) ? 'ride' : undefined; return !!s && f.sports.includes(s); };
/** All there is, put together: what's kept by now, what they said before that, what they've had it remember, and what Fitness has. */
function outOf(h: Hearing, s: Said | undefined): Weighed {
  const { today } = h.clock, now = known(today), got = s?.got?.weighed; let w: Weighed = got && s.made === key(now) ? got : { ...weighsAll(now, today), ...(got?.just ? { just: true as const } : {}), ...(got?.cleared ? { cleared: true as const } : {}) };
  const more = h.before.length || h.today.length || h.known.length ? wellnessNow({ asked: s?.words.fine ? h.asked : '', before: h.before, today: h.today, known: h.known }) : 'no'; if (more !== 'no' && worst(w.how, more) !== w.how) { const baby = [...h.today, ...h.known].some((x) => sortOf_(x) === 'expecting'), all = [...(w.is ? [w.is] : []), ...(w.also ?? [])]; w = { how: more, is: w.is && !w.asks ? w.is : baby ? { is: 'expecting', since: today, quote: '', by: 'words' } : null, ...(all.length && (w.asks || all.length > 1) ? { also: w.asks ? all : all.slice(1) } : {}), ...(w.just ? { just: true as const } : {}), ...(w.cleared ? { cleared: true as const } : {}) }; }
  const f = h.trains ? inFitness.peek() : null; if (f && ofIt(f, h.asked) && (w.how !== 'surely' || f.worse && !f.sports?.length && !w.is?.worse)) { const { asks: _, now: __, ...x } = w, also = [...(w.is ? [w.is] : []), ...(w.also ?? [])]; w = { ...x, how: 'surely', is: f, ...(also.length ? { also } : {}) }; } else if (f && w.how !== 'no') w = { ...w, also: [...(w.also ?? []), f] };
  return s && !s.read && s.words.how !== 'no' && mayRead(h.brain) ? { ...w, owed: true } : w;
}
const byLists = (h: Hearing): Weighed => { const how = wellnessNow({ asked: h.asked, before: h.before, today: h.today, known: h.known }), k = weighs(known(h.clock.today)[0] ?? null, h.clock.today); return worst(how, k.how) === k.how && k.how !== 'no' ? k : { how, is: null }; };
/** A question's own answer isn't held up by this for longer than it's likely to take: whatever's put forward is held to it all the same (./gate.ts). */
const SOON = 250;
/** Whether the page that they'd get would be another by what the lists hear in it: it asks something, or it's of something to train by or a day. */
const turnsOn = (h: Hearing): boolean => h.plain || h.trains || !doesSomething(h.asked) && !!readWhen(h.asked, h.clock, { asks: true }).day;
/** Null: this is off, and all's as it was before it was here. */
export async function weighed(h: Hearing): Promise<Weighed | null> {
  if (!HOW.on) return null; try {
    const { today } = h.clock, was = known(today), words = h.asked ? byWords(h.asked, today, was.find((x) => x.is === 'ill') ?? was[0] ?? null) : undefined, s = words && heard(h.asked, words, was, !h.plain && onlyBetter(h.asked) && (words.fine || !doesSomething(h.asked)), today), says = !!words && words.how !== 'no'; if (s) recs.set(h, s);
    // (it's read first only where the page depends on it: a session's asked for, the lists hear something in a question, or they may be saying that what's kept is over)
    const first = mayRead(h.brain) && (h.does && !h.plain || says && turnsOn(h) || !!s?.only && was.length > 0); /* (and whatever's still to be read goes first where a session's in play, or where they may be saying that something's over) */ if (first && !await (h.does && !h.plain || s?.only ? lookAll(h, h.signal) : look(s!, h, h.signal))) return byLists(h); if (s && !s.read) weigh(s, today);
    if (h.trains && !h.signal.aborted) { const its = fitness(h.read); await (h.plain && !says ? Promise.race([its, new Promise((ok) => { setTimeout(ok, SOON); })]) : its); } return outOf(h, s);
  } catch { return byLists(h); }
}
/** Whether anything's to be read by itself once the page is made. Everything they say is, sooner or later, a plain question as well: otherwise what they'd said in one would count for nothing, or hold up the next session they asked for. */
export const readsLater = (h: Hearing): boolean => isUnread() && mayRead(h.brain);
/** The same, once something to train by has turned up that wasn't expected: whatever hasn't been read is now. `later`: nothing has, and the page is made: it's read by itself, until that's stopped. */
export async function weighedAfter(w: Weighed | null, h: Hearing, later?: AbortSignal): Promise<Weighed | null> {
  if (!HOW.on || !w) return w; const s = recs.get(h); try {
    if (later) return await lookAll(h, later) ? outOf(h, s) : w;
    const all = mayRead(h.brain) && unread().length > 0; if (!all && h.trains) return w; if (all && !await lookAll(h, h.signal)) return w; const h_ = h.trains ? h : { ...h, trains: true }; if (h_ !== h) await fitness(h.read); return outOf(h_, s);
  } catch { return w; }
}
/** How they are just now, with nothing said: for something that's to be held to it again. `brain`: nothing else is being thought about, so what's still to be read is. */
export const howNow = (o: Pick<Hearing, 'before' | 'today' | 'known' | 'read' | 'clock'> & { brain?: Brain | null }): Promise<Weighed | null> => weighed({ ...o, asked: '', plain: false, trains: true, does: true, brain: o.brain ?? null, signal: new AbortController().signal });
