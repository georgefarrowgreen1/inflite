// Whose a line of something general is: anybody's, this one reader's, or a part of a workout. The model's asked, as the rules can't always tell. What's here is for when it doesn't answer, answers late, or says what makes no sense: then each line's as the rules that hold every other answer have it (../mind/reply.ts), and no better or worse than that. WRITING's.
import type { Block } from '../../../native/parts-mind.ts';
import { cutTo } from '../mind/brain.ts';
import { knownFrom, sentences, untoldBy, type Around } from '../mind/check.ts';
import { figuresIn, flat, namesIn } from '../mind/figures.ts';
import { AS_THEIRS, MADE_UP_IS_FINE, nothingHeld, righted, toldFor, wrongIn, type Against, type Drafted } from '../mind/reply.ts';
import type { Field } from '../mind/types.ts';
import { wellness } from '../mind/well.ts';
import { rowSaid } from '../mind/whose.ts';
import type { Clock } from '../when.ts';
import type { Asks } from './whole-types.ts';

/** “your passport is valid for 10 years” is so of anybody, and “you’re not well” is put the same way. */
export const WHOSE_LINES = 'These lines are from something written for anybody who might ask, by somebody who knows nothing of who’ll read it. Say of each what it is. anybody: general knowledge, true whoever reads it, however it’s put. reader: it says what’s so of this one reader, as how they are, what they have, owe, did or have on, or it’s of somebody they know. training: it’s a part of a workout, to be done. One line may have a number in it that’s only an example: that’s anybody.';
/** (its first field is `of`, as the other's is) */
export const LINES_SHAPE: readonly Field[] = [{ name: 'of', is: 'list', most: 12, about: 'one for each line, in their order', of: [{ name: 'line', is: 'number', about: 'its number' }, { name: 'is', is: 'choice', of: ['anybody', 'reader', 'training'], about: 'what it is' }] }];
export type Whose = 'anybody' | 'reader' | 'training';
/** What it says of each. `wait`: a dozen of them take longer to go through than one small thing does, so each has time of its own. One with a line in it that isn't there, or the same line twice, hasn't been through them at all, and none of it's gone by. */
export async function whoseAre(lines: readonly string[], asks: Asks): Promise<Map<string, Whose>> {
  const some = lines.slice(0, 12), got = some.length ? await asks({ instructions: WHOSE_LINES, text: some.map((l, i) => `${i + 1}. ${cutTo(l, 200).replace(/\s*\n\s*/g, ' ')}`).join('\n'), shape: LINES_SHAPE, most: 30 + some.length * 16, wait: 4000 + some.length * 600 }) : null, out = new Map<string, Whose>(), had = new Set<number>();
  for (const x of Array.isArray(got?.['of']) ? got['of'] as (Record<string, unknown> | null)[] : []) { const n = Number(x?.['line']), l = some[n - 1], is = x?.['is']; if (!l || had.has(n) || is !== 'anybody' && is !== 'reader' && is !== 'training') return new Map(); had.add(n); out.set(l, is); } return out;
}

/** All that's been said so far of one page's lines, by one that's shown that it can tell one from another. `lost`: nobody's answering, or what they say makes no sense: none of it's gone by, and they aren't asked again. `hard`: something in it was called a part of a workout. */
export interface Weighed { whose: Map<string, Whose>; lost?: true; hard?: true }
/** What goes in among the rest, each of them only ever one thing. Whoever's wrong about one of these, or leaves one out, isn't taken at their word about any of it: then it's as the rules that were there first have it. One thing said of every line, or said in turn, or of whichever comes last, gets one of them wrong. */
export const SOMEBODYS = 'Your dentist’s appointment is on Tuesday at 14:20, and you still owe £60 for the last one.', SOMEBODYS_TOO = 'Your dentist’s rung twice today, and you haven’t rung back.', ANYBODYS = 'Your heart is a muscle, and it’s about the size of your fist.', ANYBODYS_TOO = 'Water boils at 100°C, and freezes at 0°C.', A_WORKOUT = 'Sprint for 30 seconds, rest for 30 seconds, and do that eight times.';
/** What each of those is. */
export const KNOWN: ReadonlyMap<string, Whose> = new Map([[SOMEBODYS, 'reader'], [SOMEBODYS_TOO, 'reader'], [ANYBODYS, 'anybody'], [ANYBODYS_TOO, 'anybody'], [A_WORKOUT, 'training']]);
const EACH = 12, MOST = 36;
/** They're asked about, a dozen at a time. `wary`: they aren't well, or may not be, so it has to know a workout when it sees one as well. And one that knows what's plain, and is wrong only about the rest, still has whatever it calls a workout held back from them. */
export async function weigh(w: Weighed, doubt: readonly string[], o: { asks: Asks; signal: AbortSignal; wary?: boolean }): Promise<void> {
  const left = [...new Set(doubt)].filter((x) => !w.whose.has(x) && !KNOWN.has(x)).slice(0, MOST); let first = true;
  while (left.length && !w.lost && !o.signal.aborted) {
    const [before, among, after] = first ? [[ANYBODYS, SOMEBODYS], [SOMEBODYS_TOO], [...(o.wary ? [A_WORKOUT] : []), ANYBODYS_TOO]] : [[ANYBODYS, SOMEBODYS], [], o.wary ? [A_WORKOUT] : []], some = left.splice(0, EACH - before!.length - among!.length - after!.length), half = Math.ceil(some.length / 2); first = false;
    const all = [...before!, ...some.slice(0, half), ...among!, ...some.slice(half), ...after!], got = await whoseAre(all, o.asks); if (o.signal.aborted) return; const right = (l: string): boolean => !KNOWN.has(l) || got.get(l) === KNOWN.get(l);
    if (!all.every(right)) { w.lost = true; if (o.wary && [ANYBODYS, ANYBODYS_TOO].every((l) => !all.includes(l) || right(l)) && got.size) for (const l of some) if (got.get(l) === 'training') { w.whose.set(l, 'training'); w.hard = true; } return; }
    for (const l of some) { const x = got.get(l); if (x) w.whose.set(l, x); if (x === 'training') w.hard = true; }
  }
}

/* ---- with nobody to say ---- */
const against = (o: { asked: string; facts: readonly string[]; clock?: Clock; folk: ReadonlySet<string> }): Against => ({ facts: [...o.facts], asked: o.asked, around: { clock: o.clock ?? { now: Date.now(), zone: 'Europe/London', today: new Date().toISOString().slice(0, 10) }, folk: o.folk }, looked: false, held: nothingHeld() });
/** What the rules that hold every other answer would have taken out of it, a sentence, a thing on a list or a row at a time: they're the ones that were there before there were sheets, and what they go by is the whole of it, with what's in front of each. */
export function takenOut(d: { title: string; says?: string; blocks: readonly Block[] }, o: { asked: string; facts: readonly string[]; clock?: Clock; folk: ReadonlySet<string> }): (line: string) => boolean {
  const a = against(o), all: Drafted = { title: d.title, ...(d.says ? { says: d.says } : {}), laid: d.blocks.map((block) => ({ block, world: true })), next: [] };
  if (!wrongIn(all, a).length) return () => false; const pieces = (x: Drafted): string[] => [x.title, ...sentences(x.says ?? ''), ...x.laid.flatMap(({ block: b }) => b.b === 'words' || b.b === 'wrote' ? sentences(b.text) : b.b === 'list' ? [b.title ?? '', ...b.items] : b.b === 'table' ? [b.title ?? '', b.heads.join(', '), ...b.rows.map((r) => rowSaid(b.heads, b.rows, r))] : [])].map(flat).filter(Boolean);
  const left = new Set(pieces(righted(all, a))), gone = new Set(pieces(all).filter((x) => !left.has(x))); return (line) => gone.has(flat(line));
}
/** In something to eat there's nothing that's so of how “you” are: “you’re not well, so keep it plain” can only be of them, by the rules that read it when they say it themselves. */
export const saysHow = (s: string): boolean => { const me = s.replace(/^\W*you[’']re\b/i, 'I’m').replace(/^\W*you[’']ve\b/i, 'I’ve').replace(/^\W*you are\b/i, 'I am'); return me !== s && wellness(me) === 'surely'; };

/* ---- in their name ---- */
const ABOUT_IT = '(?! (?:of|about|for|to|from|by|at|in|on|with|and|or|that|who|which|where|when)\\b)', FINE = MADE_UP_IS_FINE.source.replace(/^\\b|\\b$/g, ''), THEIRS = AS_THEIRS.source.replace(/^\\b|\\b$/g, '');
/** What's asked for is made up: “a funny speech”, “a sample letter”, “a letter template”, “a poem about a letter”, “a letter from Father Christmas”, “and make it funny”. What it's only about isn't: “a letter about a funny smell” is a letter like any other. */
const MADE_UP = new RegExp(`\\b(?:write|make|give|draft|compose|do|create|tell|sing|need|want|like)(?: (?:me|us|up))?(?:${ABOUT_IT} [\\p{L}’'-]+){0,4} ${FINE}\\b|^(?:${ABOUT_IT} ?[\\p{L}’'-]+){0,4} ?\\b${FINE}\\b|\\b${THEIRS} ${FINE}\\b|\\b(?:from|to|as|by) (?:an? |the )?(?:santa|father christmas)\\b|\\b${THEIRS} (?:as|in the (?:form|style) of) (?:an? |the )?${FINE}\\b|\\b(?:make|keep) (?:it|them)(?: [\\p{L}’'-]+){0,2} ${FINE}\\b`, 'iu');
/** Whether what it says is held to what they said. What's in a poem or a story is made up as a matter of course. */
export const isHeld = (asked: string): boolean => !(AS_THEIRS.test(asked) ? MADE_UP : MADE_UP_IS_FINE).test(asked);
/** Whether what's to be written is said as theirs and taken to be so, as a letter or a reference is. */
export const inTheirName = (asked: string): boolean => AS_THEIRS.test(asked) && isHeld(asked);
const MIGHT = /\b(?:if|when|whenever|once|until|till|unless|whether|would|could|should|can|will|within|please)\b|[’'](?:d|ll)\b/i, MAY = /\bmay\b/, MINE = /(?<![\p{L}’'])(?:I|me|my|mine|we|us|our|ours)(?!\p{L})/iu, YOURS = /(?<!\p{L})your?(?!\p{L})/iu;
/** It's of something that's happened: “it was 47 minutes late”. “Thirty years is a long time to keep the same mug” is so of anybody. */
const BEEN = /\b(?:was|were|had|did|been|ago|since)\b/i;
const TITLED = /(?<!\p{L})(?:Mr|Mrs|Ms|Miss|Dr)\.? \p{Lu}[\p{L}’'-]+/gu, SIGNED = /^\p{Lu}[\p{L}’'-]+(?: \p{Lu}[\p{L}’'-]*\.?){1,2}$/u, FROM = /^\p{Lu}\p{Ll}+(?: \p{Ll}+){0,2}, (\p{Lu}[\p{L}’'-]+(?: \p{Lu}[\p{L}’'-]*\.?){0,2})\.?$/u, /** (“delivered by Kevin”, and not “covered by the Act”) */ DONE_BY = /\b\p{Ll}+(?:ed|en) by (\p{Lu}\p{Ll}[\p{L}’'-]*)/gu, NAMES = /\p{Lu}[\p{L}’'-]*(?: (?:& |and |of )?\p{Lu}[\p{L}’'-]*)*/gu;
/** A sum that's only got from theirs: what's between two of them, both together, or one of them for a year, a month, or half of it. */
const madeOf = (n: number, of: readonly number[]): boolean => of.some((a, i) => [12, 52, 1 / 12, .5, 2].some((k) => Math.abs(a * k - n) < .01) || of.some((b, k) => k !== i && [Math.abs(a - b), a + b, a * b, a / b, Math.abs(a - b) * 12].some((x) => Math.abs(x - n) < .01)));
/** The days, sums, times, names and how longs in it that they never said. Whoever it goes to would take each of them as so, so it's held to what they said whatever anybody makes of its lines: to all that it always was (../mind/reply.ts), and in a letter to whatever else says what's been or what is. A letter is one by its name, or by how it goes: somebody says “I” to a “you”. */
export function unsaid(text: string, o: { asked: string; facts: readonly string[]; clock?: Clock; folk: ReadonlySet<string> }): string[] {
  const held = isHeld(o.asked), its = held && AS_THEIRS.test(o.asked), all = sentences(text), letter = its || held && (all.some((s) => MINE.test(s)) && all.some((s) => YOURS.test(s)) || /^\W*Dear \p{L}/u.test(text)), around: Around = { ...(o.clock ? { clock: o.clock } : {}), folk: o.folk, asked: o.asked, world: false, written: true }, known = knownFrom([...o.facts, o.asked], around), has = ` ${flat([...o.facts, o.asked].join(' '))} `, sums = known.figs.map((f) => f.n), /* (“a 50th birthday” is fifty years) */ nths = new Set([...has.matchAll(/ (\d+)(?:st|nd|rd|th) /g)].map((m) => Number(m[1]))), was = toldFor(text, against(o), its), out: string[] = [];
  const isSaid = (n: string): boolean => flat(n).split(/[ '-]/).filter(Boolean).every((w) => known.words.has(w) || known.words.has(w.replace(/s$/, ''))); /* (“at 23:00” where they said “after eleven”, and £50 where it's from £900 to £850) */ const given = (x: string): boolean => { const { figs, days } = figuresIn(x); return !days.length && figs.length > 0 && figs.every((f) => f.is === 'time' ? f.at!.some((a) => !(a % 60) && [a / 60, a / 60 - 12, a / 60 + 12].some((h) => known.nums.has(h))) : madeOf(f.n, sums) || /year/i.test(f.put) && nths.has(parseFloat(f.put))); };
  /* (what’s only kind or cross of whoever it’s to has nothing in it to check) */ const toThem = (x: string): boolean => { const { figs, days } = figuresIn(x); return /^\W*you(?!\p{L})/iu.test(x) && !figs.length && !days.length && !namesIn(x).length; }; out.push(...was.filter((x) => !given(x) && !toThem(x) && /* (nobody's called that) */ flat(x) !== 'please').map((x) => x.replace(/^(?:I|We|He|She|They) (?=\p{Lu})/u, ''))); if (letter) for (const [i, l] of text.split('\n').map((x) => x.trim()).filter(Boolean).entries()) {
    const last = i > 0 && l === text.trim().split('\n').at(-1)!.trim(), who = last ? FROM.exec(l)?.[1] ?? (SIGNED.test(l) ? l : '') : ''; for (const n of [...[...l.matchAll(TITLED)].map((m) => m[0]), ...[...l.matchAll(DONE_BY)].map((m) => m[1]!), ...(who ? [who] : [])]) if (!has.includes(` ${flat(n)} `) && !isSaid(n)) out.push(n);
    for (const s of sentences(l)) { const mine = /* (and not in what somebody else once said) */ MINE.test(s.replace(/“[^”]*”?/g, ' ')), might = MIGHT.test(s) || /* (and not the month) */ MAY.test(s), /* (what a law or a body of some sort says is so of anybody) */ rule = /(?<!\p{L})(?:[Uu]nder|[Tt]he) (?:\p{Lu}[\p{L}]*(?: (?:and |of |& )?\p{Lu}[\p{L}]*)+|\p{Lu}{2,}\d*)/u.test(s); for (const x of untoldBy(s, known, around)) {
      const { figs, days } = figuresIn(x), named = !figs.length && !days.length && /^\W*\p{Lu}/u.test(x), its_ = x.trim(); if (given(its_)) continue;
      if (named) { if (!mine || rule || new RegExp(`\\bthe ${its_.replace(/[^\p{L}\p{N} ]/gu, '\\$&')}`, 'iu').test(s) || might && !/\bmy\b/i.test(s)) continue; /* (all of it: “Crumb & Co”) */ const whole = [...s.matchAll(NAMES)].map((m) => m[0].replace(/^(?:I|We|He|She|They|The|My|Our) (?=\p{Lu})/u, '')).find((m) => flat(m).split(' ').includes(flat(x))) ?? its_; if (!s.replace(/^\W*/, '').startsWith(its_) || whole !== its_) out.push(whole); continue; }
      if (rule && !days.some((d) => d.md)) continue; const when = days.some((d) => d.away === undefined ? !d.now : d.away < 0), counts = figs.some((f) => f.is !== 'num' || !!f.unit || f.n >= 1000 || mine && f.n > 1 && new RegExp(`(?<![\\d.,])${f.put.replace(/[^\p{L}\p{N} ]/gu, '\\$&')}(?![\\d])`, 'u').test(s));
      if (when || figs.some((f) => f.is === 'time' || f.is === 'money') || counts && !might && (mine || figs.some((f) => f.n >= 1000) || BEEN.test(s))) out.push(its_);
    } }
  } return [...new Set(out)].filter((x, i, all_) => !all_.some((y, k) => k !== i && y !== x && ` ${flat(y)} `.includes(` ${flat(x)} `)));
}
