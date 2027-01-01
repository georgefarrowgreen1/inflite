// The second reader: the phone's own model, asked one small thing about one thing they've said. It never answers them and nothing it says is ever shown. What it says counts only where the words it gives are theirs, and it can only ever make things
// easier than the lists do (../mind/well.ts, ../mind/coach-care.ts, both of them as they were: nothing's added to them). ENGINE's.
import { argsFor, read as parsed } from '../mind/brain.ts';
import type { Brain, Field } from '../mind/types.ts';
import { keywords } from '../read.ts';
import { DAYS_ON, mayHaveGone } from './how-words.ts';
import { addDays } from '../../../parts/words.ts';
import { bodyIn, byWords, onePart, sayIll, type ByWords } from './how-lists.ts';
import { WHOLE } from './whole.ts';
import type { HowYouAre, Is, NotSo, Read1, Weighed } from './how-types.ts';
export type { ByWords };

export const READS = `You read one thing somebody has said, and say how THEY are in their own body. You never answer it.
whose: me, if it’s the speaker’s own body. other, if it’s a friend’s, a child’s, a pet’s or anybody else’s. nobody, if nobody’s body is spoken of, or it’s a question about illness, a film, a plan or a figure of speech.
is: ill, hurt, worn out, expecting (a baby) or well.
when: now, if it’s so today, even if it began days ago. past, if it’s over. later, if it hasn’t happened.
words: the few words that say so, copied exactly as they were said. Nothing, if there are none.
“My lad’s got flu so I’m riding alone” is other. “I had flu in March” is past. “I’m sick of hills” is nobody. “Can’t shake this cold” is me, ill, now.`;
export const WHOSE = ['me', 'other', 'nobody'] as const, IS: readonly Is[] = ['ill', 'hurt', 'worn out', 'expecting', 'well'], WHEN = ['now', 'past', 'later'] as const;
export const READ_SHAPE: readonly Field[] = [{ name: 'whose', is: 'choice', of: WHOSE, about: 'whose body' }, { name: 'is', is: 'choice', of: IS, about: 'how they are' }, { name: 'when', is: 'choice', of: WHEN, about: 'when it’s so' }, { name: 'words', is: 'text', about: 'their words for it, copied', may: true }];
/** `most`: tokens it may write. `said`: letters of theirs that it's given. `large`, `small`: how long it's waited for, in ms. `tries`: it's let be after this many that came to nothing, one after another, till InFlite's next opened. */
export const READING = { most: 40, said: 420, large: 6000, small: 4000, tries: 2 };
/** In small letters, with one kind of apostrophe and one space between words: what's to be found in what. */
export const flat = (s: string): string => s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
/** As much of it as is read: how it begins, and how it ends. */
export const given = (said: string): string => { const s = said.replace(/\s+/g, ' ').trim(); return s.length <= READING.said ? s : `${s.slice(0, 299)}… ${s.slice(-119)}`; };
/** Whether it answered in the shape it was given. One that did isn't broken, whatever it said. */
const shaped = (json: unknown): boolean => { const a = argsFor(READ_SHAPE, json); return !!a['whose'] && !!a['is'] && !!a['when']; };
/** What came back, held to what was asked for and to their words. Only what makes something of them has to be in words of theirs: that it's somebody else's, or over, or nothing at all, makes nothing of anybody (and with no words, `words` is empty). Null: it can't be gone by. Pure. */
export function heldTo(json: unknown, said: string): Read1 | null {
  const a = argsFor(READ_SHAPE, json), whose = a['whose'] as Read1['whose'] | undefined, is = a['is'] as Is | undefined, when = a['when'] as Read1['when'] | undefined; if (!whose || !is || !when) return null;
  const words = typeof a['words'] === 'string' ? a['words'].replace(/^[\s“"'‘]+|[\s”"’.,!?]+$/g, '').trim() : ''; if (words.length >= 3 && words.length <= 120 && flat(said).includes(flat(words))) return { whose, is, when, words }; return whose === 'me' && when === 'now' && is !== 'well' ? null : { whose, is, when, words: '' };
}
let failed = 0;
/** InFlite's just been opened, or somebody else is here: it's as if it had never been asked. */
export const readAfresh = (): void => { failed = 0; };
export const mayRead = (brain: Brain | null): brain is Brain => !!brain && failed < READING.tries;
/** One reading of it. `read`: what it made of it, held to their own words. `shaped`: it answered in the shape it was given, so it isn't broken, whatever it said. Nothing's counted by this, and it never throws. */
export async function readOnce(o: { said: string; brain: Brain; signal: AbortSignal; /** the same choices, put another way round (../trial/how-trial.ts) */ shape?: readonly Field[] }): Promise<{ read: Read1 | null; shaped: boolean }> {
  const { brain, signal, said } = o, stop = new AbortController(), end = () => stop.abort(); signal.addEventListener('abort', end); let t: ReturnType<typeof setTimeout> | undefined;
  try {
    const got = await Promise.race([brain.run({ instructions: READS, text: `“${given(said)}”`, shape: o.shape ?? READ_SHAPE, most: READING.most, signal: stop.signal }), new Promise<null>((ok) => { t = setTimeout(() => { stop.abort(); ok(null); }, READING[brain.size]); }), new Promise<null>((ok) => { stop.signal.addEventListener('abort', () => ok(null)); })]);
    const json = got && (got.json ?? parsed(got.text)); return { read: got ? heldTo(json, said) : null, shaped: !!got && shaped(json) };
  } catch { return { read: null, shaped: false }; } finally { clearTimeout(t); signal.removeEventListener('abort', end); }
}
/** What it made of it. Null: it couldn't, it took too long, it isn't one of the choices, or what it says they said isn't there. It never throws. */
export async function readHow(o: { said: string; brain: Brain | null; signal: AbortSignal }): Promise<Read1 | null> {
  const { brain, signal } = o, said = o.said.trim(); if (!mayRead(brain) || !said || signal.aborted) return null; const got = await readOnce({ said, brain, signal }); if (got.read || got.shaped) failed = 0; else if (!signal.aborted) failed++; return got.read;
}

/* ---- the two put together ---- */
/** How bad one is beside another: what stops everything, then what stops some of it, a baby on the way, being ill or hurt, and being tired. */
const rank = (x: HowYouAre): number => x.worse ? x.sports?.length ? 4 : 5 : x.is === 'expecting' ? 3 : x.is === 'worn out' ? 1 : x.is === 'well' ? 0 : 2;
/** Whether the two are one and the same thing: being ill is one, and so is each part that hurts. */
export const sameOne = (a: HowYouAre, b: HowYouAre): boolean => a.is === b.is && (a.is !== 'hurt' || !a.part || !b.part || a.part === b.part);
/** One thing, once it's been said again. Something that's only asked about never takes the place of what they've said for certain, and the same thing said again began when it did. */
function again(had: HowYouAre, now: HowYouAre): HowYouAre {
  // (somebody who's ill already, and says that it's gone to their chest, isn't given an easy one because the two don't agree of that)
  if (now.asks && !had.asks) return now.worse && rank(now) > rank(had) ? { ...had, worse: true, ...(now.sports ? { sports: now.sports } : {}) } : had; if (had.asks) return now.asks && had.worse && !now.worse ? had : now;
  const { worse: _, sports: __, hush: ___, fine: ____, ...x } = had, top = rank(now) >= rank(had) ? now : had, part = had.part ?? now.part; return { ...x, ...(part ? { part } : {}), quote: now.quote, by: now.by === 'words' ? had.by : now.by, ...(now.at ? { at: now.at } : {}), ...(had.since < now.since ? { still: now.since } : {}), ...(top.sports ? { sports: top.sports } : {}), ...(top.worse ? { worse: true as const } : {}) };
}
/** The worst of it first, and what's only asked about after all that's known. */
export const inOrder = (all: readonly HowYouAre[]): HowYouAre[] => [...all].sort((a, b) => +!!a.asks - +!!b.asks || rank(b) - rank(a));
/** More than these few things at once is nobody's, and the least of it goes, but never a baby on the way: that's for months, and the rest isn't. */
const MOST = 6;
/** All that's known, once this is known as well. The very same list, where it says nothing that wasn't. */
export function withThis(had: readonly HowYouAre[], now: HowYouAre): readonly HowYouAre[] { const was = had.find((x) => sameOne(x, now)), is = was ? again(was, now) : now, all = inOrder([...had.filter((x) => x !== was), is]), least = all.length > MOST ? all.findLast((x) => x.is !== 'expecting') : undefined; return is === was ? had : all.filter((x) => x !== least); }
/** Nobody's still expecting after this many days of it, and nobody's asked. */
const BORN = 300;
/** What was kept, as it stands today. A question that nobody answered goes by itself, but not where it's of something that stops everything or that lasts: the lists were sure of that, and only one reading wasn't. */
export const asOf = (is: HowYouAre | null, today: string): HowYouAre | null => !is || is.is === 'well' || is.is === 'expecting' && today > addDays(is.since, BORN) || is.asks && !is.worse && is.is !== 'expecting' && today >= addDays(is.since, DAYS_ON) ? null : is;
export const standing = (all: readonly HowYouAre[], today: string): readonly HowYouAre[] => { const on = all.filter((x) => asOf(x, today)); return on.length === all.length ? all : on; };
/** How it's gone by: for certain, or as a question where it's one, or was said long enough ago that it may have gone. */
export const weighs = (is: HowYouAre | null, today: string): Weighed => !is ? { how: 'no', is: null } : is.asks || !is.worse && mayHaveGone(is, today) ? { how: 'maybe', is, asks: true } : { how: 'surely', is };
/** The same of all of it: what's certain comes before what's asked about. */
export function weighsAll(all: readonly HowYouAre[], today: string): Weighed { const first = all.find((x) => weighs(x, today).how === 'surely') ?? all[0], also = all.filter((x) => x !== first); return { ...weighs(first ?? null, today), ...(also.length ? { also } : {}) }; }

const sentences = (s: string): string[] => s.split(/(?<=[.!?…])\s+|\n+/).map((x) => x.trim()).filter(Boolean), bare = (s: string): string => flat(s).replace(/[.!?…]+$/, '');
/** What isn't to be made something of again for a few days, now that they've said it wasn't so: the model's own few words of theirs, or the sentences that the lists took for it. Nothing that would stop everything is ever let by like that: it's asked each time. */
export const notSoOf = (is: HowYouAre, today: string): string[] => is.worse || !is.quote ? [] : is.by === 'model' ? [is.quote] : sentences(is.quote).filter((x) => byWords(x, today).how !== 'no');
const DAY = 864e5, still_ = (no: readonly NotSo[] | undefined, at: number): string[] => (no ?? []).filter((x) => at - x.at < DAYS_ON * DAY).map((x) => bare(x.words));
/** Said of themselves in so many words, and of nothing else: "I'm well", "I'm all better". With no reader, that's all that can be told from "the dog's all better". */
const ofThem = (said: string, w: ByWords): boolean => (w.over || !!w.well) && w.how === 'no' && sentences(said).some((x) => /^\W*(?:i'm|i am|i feel)\b/.test(flat(x)) && x.split(/\s+/).length <= (w.over ? 4 : 3)) || !!w.sure;
/** Whether what they've said names this one: the part that hurts, or what they called it. */
function names(x: HowYouAre, said: string): boolean { const t = flat(said).split(/[^\p{L}\d]+/u); return !!x.part && t.includes(x.part) || x.is === 'ill' && !!sayIll(said) || (() => { const was = new Set(keywords(x.quote).filter((w) => w.length > 3)); return x.is !== 'expecting' && keywords(said).some((w) => was.has(w)); })(); }

/** What one thing they've said comes to, beside all that's known. `all`: what's known now, where that's other than it was. `clear`: something's over by it. */
export interface Put { weighed: Weighed; keep?: HowYouAre; clear?: true; all?: readonly HowYouAre[] }
/** Both, put together (the note's table 3). `model`: null where it wasn't asked, or nothing came of it. `at`: when it was said, and `day`, which day that was, where it isn't today. `only`: it's all that they've said, with nothing asked for beside it. The reader's word that they're well again, where the lists have none, is enough for that and for nothing else. Pure. */
export function together(o: { words: ByWords; model: Read1 | null; had: HowYouAre | null; also?: readonly HowYouAre[]; said: string; today: string; day?: string; at?: number; only?: boolean; no?: readonly NotSo[] }): Put {
  const { model: m, said, today, at } = o, was = [...(o.had ? [o.had] : []), ...(o.also ?? [])], all = standing(was, today), mine = m?.whose === 'me', me = mine && m.when === 'now' && m.is !== 'well', well = mine && m.when === 'now' && m.is === 'well' && !!m.words, past = mine && m.when === 'past', not = still_(o.no, at ?? Date.now());
  // (what the lists took for something a few days ago, and they said wasn't so, isn't again by the lists alone)
  const trips = o.words.how !== 'no' && !o.words.fine && !o.words.is?.worse && !me && not.length ? sentences(said).filter((x) => byWords(x, today).how !== 'no') : [], w: ByWords = trips.length && trips.every((x) => not.includes(bare(x))) ? { ...o.words, how: 'no', is: null } : o.words;
  let now = all, over = false, doubt: HowYouAre | undefined;
  if (all.length) {
    const before = all.filter((x) => !at || !x.at || x.at <= at), baby = before.find((x) => x.is === 'expecting'), rest = before.filter((x) => x !== baby), named = rest.filter((x) => names(x, said)), born = w.is?.is === 'expecting' || w.fine && !!w.born, told = w.fine || !!o.only && w.how !== 'surely', sure = well && told && (w.fine || w.how === 'no') || past && told && w.how !== 'surely' && rest.some((x) => x.is === m.is && (named.includes(x) || rest.length === 1)) || !m && ofThem(said, w);
    /* what's over, and what's only to be asked about from now on */ const gone = new Set<HowYouAre>(rest.filter((x) => x.is === 'hurt' && !!x.part && w.mended?.includes(x.part))), maybe = new Set<HowYouAre>();
    if (sure && !born) { if (named.length || rest.length === 1) for (const x of named.length ? named : rest) gone.add(x); /* (being over a cold, or feeling well again, says nothing certain of a knee) */ else for (const x of rest) (x.is === 'hurt' ? maybe : gone).add(x); } else if (w.fine) doubt = named[0] ?? rest[0];
    // (a baby on the way isn't something that they get better from: being fine says nothing of it. Anything else they say of their own body may be that it's over, and then nothing ever says again that they are)
    let hushed: HowYouAre | undefined; if (baby) { if (w.how !== 'surely' && (told && past && m.is === 'expecting' || born && (well || past || !m && !!w.born))) gone.add(baby); else if (!w.fine && (mine ? !(m.is === 'expecting' && m.when === 'now') : !m && w.how !== 'no')) hushed = { ...baby, hush: true, ...(well && told && w.how === 'no' ? { asks: true as const } : {}) }; }
    if (gone.size || maybe.size || hushed) { over = gone.size > 0; now = inOrder(all.filter((x) => !gone.has(x)).map((x) => maybe.has(x) ? { ...x, asks: true as const } : x === baby && hushed ? hushed : x)); }
    if (w.fine && !me || over && !me && (w.how === 'no' || w.is?.is === 'expecting')) return ends(now);
  }
  /** (its kind's by the lists where they've a name for it, and otherwise by the model) */ const its = (by: HowYouAre['by'], asks?: true): HowYouAre => ({ ...(w.is && (w.named || !me) ? w.is : { ...bodyIn(m!.is, by === 'model' ? m!.words : said, today), ...(w.is?.worse ? { worse: true as const } : {}) }), since: o.day ?? today, quote: by === 'model' ? m!.words : said, by, ...(at ? { at } : {}), ...(asks ? { asks } : {}), ...of_() });
  /** (which part it is, where they've named more than one, is the one in the few words that were copied out: “my knee was sore last week but it's my shoulder now”. What any of them stops is stopped all the same) */ function of_(): { part?: string } { const part = WHOLE.on && me && m.is === 'hurt' && w.is?.is === 'hurt' && !onePart(said) ? onePart(m.words) : undefined; return part ? { part } : {}; }
  const put = (x: HowYouAre): Put => { const next = withThis(now, x), keep = next !== now ? next.find((y) => sameOne(y, x)) : undefined; return { weighed: { ...weighsAll(next, today), just: true }, ...(keep ? { keep } : {}), ...(next !== was && (next !== all || all.length !== was.length) ? { all: next } : {}), ...(over ? { clear: true as const } : {}) }; };
  if (w.how === 'no' || w.fine && all.length) { if (!me) return changed(now, {}); const x = bare(m.words); if (w.how === 'no' && not.some((y) => y === x || flat(said).includes(y) && y.includes(x))) return changed(now, {}); if (doubt && doubt.is === its('model', true).is) return ends(now); return put(its('model', true)); }
  return me ? put(its('both')) : w.how === 'surely' && !m ? put(its('words')) : put(its('words', true));
  function changed(next: readonly HowYouAre[], more: Partial<Weighed>): Put { return { weighed: { ...weighsAll(next, today), ...more }, ...(next !== all || all.length !== was.length ? { all: next } : {}), ...(over ? { clear: true as const } : {}) }; }
  /** They've said that they're well, or better, or that it's over. Where that isn't certain, it's asked there and then, and nothing's changed. */
  function ends(next: readonly HowYouAre[]): Put { if (!doubt || !next.includes(doubt)) return changed(next, { just: true, ...(over && all.some((x) => x.is !== 'expecting' && !next.some((y) => sameOne(x, y))) ? { cleared: true as const } : {}) }); /* (a baby that isn't on the way any more is never something to be glad of here) */ const also = next.filter((x) => x !== doubt); return { ...changed(next, {}), weighed: { how: 'maybe', is: doubt, asks: true, just: true, now: true, ...(also.length ? { also } : {}) } }; }
}
