// What isn't of their own things, on a sheet of its own: a recipe, an explanation, advice, a comparison, how something's done. It's written free by a model that's told nothing of them and knows nobody they know, held to one test, and shown whole. WRITING's.
import type { Block } from '../../../native/parts-mind.ts';
import type { Clock } from '../when.ts';
import { cutTo, fieldTokens, tokens } from '../mind/brain.ts';
import { ANYBODY, GAP, OWNS, WITH_GAPS, ofTheirs, sentences, tidied } from '../mind/check.ts';
import { trains } from '../mind/coach-care.ts';
import { saysHard, toDo } from '../mind/effort.ts';
import { figuresIn, flat, namesIn, wordsOf } from '../mind/figures.ts';
import { worldly } from '../mind/kind.ts';
import { likely } from '../mind/looks.ts';
import { calledFor, madeAs, madeFor, ofBody, SLOW, sortOfMade, TWO, type Made } from '../mind/made.ts';
import { seen } from '../mind/others.ts';
import { draftOf, isLive, nothingHeld, soFar } from '../mind/reply.ts';
import { isAsking } from '../mind/talk-sort.ts';
import { engaged, namedIn, rowSaid } from '../mind/whose.ts';
import type { Brain, Field, Look, Reply } from '../mind/types.ts';
import { hardByFigures } from './gate-words.ts';
import type { Asks, SheetKind, SheetOn } from './whole-types.ts';

const VOICE = 'Plain, warm British English, with British spelling and measures. Real things by name, never “some” or “various”. No exclamation marks and no emoji. Never make up anything about them or people they know.';
/** What a plain question's told, and its shape. Every other sort has its own in ../mind/made.ts, as it was. */
export const ANSWERS = `Somebody has asked something that anybody might ask. Answer it as a friend who knows it well would: the answer first, then what makes the difference, with real numbers. Where it depends on something, say on what. You’re not a doctor: where it’s of anybody’s health, be kind, and say when to get it looked at. ${VOICE}`;
export const ANSWER_SHAPE: readonly Field[] = [{ name: 'title', is: 'text', about: 'the answer itself, in under 7 words' }, { name: 'short', is: 'text', about: 'the answer in one or two sentences' }, { name: 'parts', is: 'list', most: 3, may: true, about: 'up to three short paragraphs, only where there’s more worth knowing' }];
/** Said after any sort's own, where there's one already. */
export const AGAIN = ' You’ve written it once already. Give the whole of it again, changed only as they now say, with the rest just as it was.';
/** `read`, `most`: tokens it's given and may write. `long`: how much it may write of something long, as a speech or a story. `was`: letters of the sheet before, when it's written again. `first`: how long its first words are waited for, in ms; once they've come it has as long as any writing has. */
export const SHEET = { large: { read: 700, most: 1500, long: 1800, was: 4200 }, small: { read: 500, most: 700, long: 900, was: 1400 }, first: 20_000 } as const;
/** Over one, so that nobody takes it for theirs. */
const MARK: Record<SheetKind, string> = { recipe: 'This recipe is', table: 'This table is', ideas: 'These ideas are', plan: 'This plan is', explain: 'This is', answer: 'This is', written: 'This is' };
export const markOf = (is: SheetKind): Block => ({ id: 'general', b: 'words', text: `${MARK[is]} general, and not from your things.`, quiet: true });
/** Whose it is, asked only where an answer came with nothing looked up and didn't hold. */
export const WHOSE_IS = 'Somebody has asked something. Say whether answering it needs anything that’s only known of them: their days, money, mail, body, plans or people. them: it does. anybody: it doesn’t, and the answer would be the same for anyone who asked.';
export const WHOSE_SHAPE: readonly Field[] = [{ name: 'of', is: 'choice', of: ['them', 'anybody'], about: 'whose it is' }];

/** Whose the lines are that the rules can't tell of: “your passport is valid for 10 years” is so of anybody, and “you’re not well” is put the same way. */
export const WHOSE_LINES = 'These lines are from something written for anybody who might ask, by somebody who knows nothing of who’ll read it. Say of each what it is. anybody: general knowledge, true whoever reads it, however it’s put. reader: it says what’s so of this one reader, as how they are, what they have, owe, did or have on, or it’s of somebody they know. training: it’s a part of a workout, to be done. One line may have a number in it that’s only an example: that’s anybody.';
/** (its first field is `of`, as the other's is) */
export const LINES_SHAPE: readonly Field[] = [{ name: 'of', is: 'list', most: 12, about: 'one for each line, in their order', of: [{ name: 'line', is: 'number', about: 'its number' }, { name: 'is', is: 'choice', of: ['anybody', 'reader', 'training'], about: 'what it is' }] }];
type Whose = 'anybody' | 'reader' | 'training';
/** `wait`: a dozen of them take longer to go through than one small thing does, so each has time of its own. */
export async function whoseAre(lines: readonly string[], asks: Asks): Promise<Map<string, Whose>> { const some = lines.slice(0, 12), got = some.length ? await asks({ instructions: WHOSE_LINES, text: some.map((l, i) => `${i + 1}. ${cutTo(l, 200)}`).join('\n'), shape: LINES_SHAPE, most: 30 + some.length * 16, wait: 4000 + some.length * 600 }) : null, out = new Map<string, Whose>(); for (const x of Array.isArray(got?.['of']) ? got['of'] as (Record<string, unknown> | null)[] : []) { const l = some[Number(x?.['line']) - 1], is = x?.['is']; if (l && !out.has(l) && (is === 'anybody' || is === 'reader' || is === 'training')) out.set(l, is); } return out; }

export interface Drawn { title: string; says?: string; blocks: Block[]; sheet: SheetOn; /** lines of it that spoke of them or of somebody they know, and have gone */ left?: number; /** it ran out of room, and this is as far as its last whole line */ cut?: true }
export interface Drawing {
  sheet: SheetOn; /** what matters of what they've told it (`heeded`), with nobody's name in it */ known: readonly string[]; folk: ReadonlySet<string>; brain: Brain; signal: AbortSignal; /** who says whose a line is, where the rules can't */ asks?: Asks; /** they aren't well, or may not be */ wary?: boolean; /** as much of it as there is, with nothing in it that the test would stop */ live?(so: Omit<Drawn, 'sheet'>): void; /** it's about to be written once more */ again?(): void;
  /** the one on the page, and what they've said of it */ was?: { text: string; now: string };
}
/** None of it may be shown. `hard`: there was a session in it. Otherwise it spoke of them, or of somebody they know, in its title or in more than could be left out. */
export interface Stopped { hard: boolean }

/* ---- nobody's name ---- */
const AFTER = /^(?:['’]s)?(?: (?:\p{Lu}|sponge\b|sandwich))/u, AND = /^(?:, ?| and |, and | & )$/;
const all_ = new WeakMap<ReadonlySet<string>, RegExp | null>(), plain = (s: string) => seen(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'");
/** Everybody's whole name, to be looked for wherever it is. */
function wholly(folk: ReadonlySet<string>): RegExp | null { let r = all_.get(folk); if (r === undefined) { const names = [...folk].filter((n) => n.includes(' ')).sort((a, b) => b.length - a.length).map((n) => n.replace(/[^\p{L}\p{N} ]/gu, '\\$&')); r = names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.join('|')})(?:-\\p{L}+)?(?![\\p{L}\\p{N}])`, 'giu') : null; all_.set(folk, r); } return r; }
const inFull = (s: string, folk: ReadonlySet<string>): { i: number; n: number }[] => { const r = wholly(folk); return r ? [...s.matchAll(r)].filter((m) => /^\p{Lu}/u.test(m[0])).map((m) => ({ i: m.index, n: m[0].length })) : []; };
/** What only goes after something that's done, so that a word in front of it at the start of a sentence isn't somebody: “Will it keep?”, “Mark the wood”, “Jack up the car”. */
const DONE_TO = /^ (?:an?|the|its?|this|that|these|those|i|we|you|they|he|she|me|us|them|him|her|my|your|our|their|his|all|up|down|off|out)(?![\p{L}’'])/iu;
/** What somebody does, has, is or owns comes after them: “Ada hates fish”, “Ben doesn’t”, “Ada: no nuts”, “Ada’s supper”, “Ben left his wife”. */
const DOES_SO = /^(?:[’']s?(?![\p{L}])|[’'](?:ll|d|s)\b|\s*[,;:()–—]|[.!?]*\s*$|\s(?:[\p{L}]+(?:s|n[’']t)|is|has|can|will|would|could|should|may|might|must|did|had|and|or|&)(?![\p{L}’'])|\s\p{L}+ (?:his|her|their|an?|the|my|our|your|its?|me|us|him|them)(?!\p{L}))/iu, TITLED = /(?<![\p{L}])(?:mr|mrs|ms|miss|dr)\.? $/iu;
/** Everybody they know who's in it by their first name, or by their last with a title, wherever there's a capital to tell by. In the middle of a sentence that's enough, unless what's beside it has one too and isn't theirs (“Big Ben”, “Ada Lovelace”), or it's “the Victoria line”. Where a sentence begins, and where it's all in capitals or has none, it takes what somebody does to tell. */
function peopleIn(s: string, folk: ReadonlySet<string>, /** begins a sentence, and nothing says which it is: “Rose goes in last”, “Jo lost weight” */ maybe?: (w: string) => void): { i: number; n: number }[] {
  const lasts = new Set([...folk].flatMap((n) => n.includes(' ') ? [n.slice(n.lastIndexOf(' ') + 1)] : [])), loud = !/\p{Ll}/u.test(s), out: { i: number; n: number }[] = [];
  for (const m of s.matchAll(/(?<![\p{L}\p{N}’'-])\p{L}[\p{L}-]*/gu)) {
    const w = m[0], i = m.index, k = flat(w), before = s.slice(0, i), after = s.slice(i + w.length), up = /^\p{Lu}/u.test(w), its = (): void => { out.push({ i, n: w.length }); }; const title = !up || loud ? undefined : lasts.has(k) ? TITLED.exec(before)?.[0] : /s$/.test(k) && lasts.has(k.slice(0, -1)) ? /\bthe $/i.exec(before)?.[0] : undefined; if (title) { out.push({ i: i - title.length, n: w.length + title.length }); continue; } if (!folk.has(k) || w.length < 2 || /\b(?:an?|the) $/i.test(before)) continue;
    /* (with no capital, only where it's plainly of somebody: "for ada’s birthday", "for ada and ben on Friday", and where a sentence begins, as a capital there would say nothing more: "jo’s coming") */ if (!up) { if (/(?:^|[.!?:\n“"(]\s*)$/.test(before) && DOES_SO.test(after) && !DONE_TO.test(after) || /\b(?:for|with) $/i.test(before) && (/^(?:[’']s| (?:on|at|who|when))(?!\p{L})/iu.test(after) || folk.has(flat(/^ (?:and|&) (\p{L}+)/u.exec(after)?.[1] ?? '-'))) || /\b(?:and|&) $/i.test(before) && out.some((x) => s.slice(x.i + x.n, i).trim().length < 4)) its(); continue; }
    const next = loud ? undefined : /^ (\p{Lu}[\p{L}-]*)/u.exec(after)?.[1]; if (next !== undefined && next !== 'I' && !folk.has(`${k} ${flat(next)}`) && !folk.has(flat(next))) continue; if (/^ & \p{Lu}/u.test(after) && !folk.has(flat(/^ & (\p{L}+)/u.exec(after)?.[1] ?? ''))) continue; /* (“Ben & Jerry’s”) */ const begins = loud || /(?:^|[.!?:\n“"(]\s*|[-•*]\s+)$/.test(before); if (begins && !DONE_TO.test(after) && !DOES_SO.test(after)) maybe?.(w); if (begins ? DOES_SO.test(after) && !DONE_TO.test(after) : !/[^\s.!?:]\s+\p{Lu}[\p{L}’'-]* $/u.test(before)) its();
  } return out;
}
/** With everybody they know as "a friend". A name that's a thing's as well ("a Victoria sponge") is the thing, and one in small letters is left. */
export const unnamed = (asked: string, folk: ReadonlySet<string>): string => {
  const s = seen(asked), at = [...inFull(s, folk)], some = new Set([...namesIn(s).map((n) => n.put), ...namedIn(s, folk)].map(flat));
  const free = (x: { i: number }) => !at.some((y) => x.i >= y.i && x.i < y.i + y.n); at.push(...peopleIn(s, folk).filter(free)); for (const m of s.matchAll(/(?<![\p{L}\p{N}’'-])\p{Lu}[\p{L}-]+/gu)) { const k = flat(m[0]), i = m.index; if (folk.has(k) && some.has(k) && !at.some((x) => i >= x.i && i < x.i + x.n) && !AFTER.test(s.slice(i + m[0].length))) at.push({ i, n: m[0].length }); }
  if (!at.length) return asked; at.sort((a, b) => a.i - b.i); let out = '', from = 0;
  for (let k = 0; k < at.length;) { const first = at[k]!; let end = first.i + first.n, many = false; k++; while (k < at.length && AND.test(s.slice(end, at[k]!.i))) { end = at[k]!.i + at[k]!.n; many = true; k++; } const its = /^['’]s?(?![\p{L}\p{N}])/u.exec(s.slice(end))?.[0]; if (its) end += its.length; const begins = /(?:^|[.!?\n]\s*)$/.test(s.slice(0, first.i)), put = many ? its ? 'friends’' : 'friends' : its ? 'a friend’s' : 'a friend'; out += s.slice(from, first.i) + (begins ? put.charAt(0).toUpperCase() + put.slice(1) : put); from = end; }
  return out + s.slice(from);
};
/** Somebody who's only there with them: "supper with Ada and Ben" is supper with friends, whoever they are. "Ada's recipe" and "a card for Ada" are of Ada. */
const ALONG = /\bwith (?:a friend|friends)(?![’'\p{L}])/u;
/** What only stands for something else, by its grammar: what that is was said before, and whoever writes a sheet hasn't seen what was. */
const STANDS_FOR = /\b(?:it|its|this|that|these|those|they|them|their|he|she|him|his|her|hers|ones?|there|more|another|others?|else|same|again|instead)\b/i;
/** Whether it makes sense with nothing said before it. `talk`: something has been, so "how much salt?" is of that. */
export const byItself = (asked: string, is: SheetKind, talk: boolean): boolean => { const stands = STANDS_FOR.test(asked); if (talk) return !stands && wordsOf(asked).size > 0 && (!isAsking(asked) || asked.trim().split(/\s+/).length > 4); return is !== 'answer' || wordsOf(asked).size > (stands ? 1 : 0); };
/** The sheet that answers it, where the whole of it is general by InFlite's own rules (../mind/kind.ts, ../mind/made.ts). Undefined: it isn't, or it can't be told. `talk`: they're in the middle of one. */
export const sheetFor = (o: { asked: string; folk: ReadonlySet<string>; clock: Clock; talk?: boolean }): SheetOn | undefined => {
  const { asked } = o, asks = unnamed(asked, o.folk), m = madeFor(asked), is: SheetKind = m ? sortOfMade(m) : 'answer', among = asks !== asked && (is === 'ideas' || is === 'recipe') && ALONG.test(asks); if (!worldly(among ? asks : asked) || isLive(asked) || trains(asked) || toDo(asked, []) || ofBody(asked) || !byItself(asked, is, !!o.talk)) return undefined;
  // (a plain question is looked up where there's any rule that says which look-up it's for: "what's the weather like?" has nothing of theirs in it, and it's InFlite that knows)
  return is === 'answer' && (TWO.test(asked) || figuresIn(asked).figs.length > 1 || likely({ asked, on: '', before: [] }).sure) ? undefined : { is, asks: [asks] };
};

/* ---- the one test ---- */
/** "Your resting heart rate is 48": whatever's theirs, said to be so much. Told by how it's put: "once your oven is at 200°" supposes it, and "your oven should be" has no such verb. */
const JOINS = '(?:if|when|whenever|once|until|till|unless|while|whether|before|after|and|but|so|as|than|because)', IT_IS = new RegExp(`(?<!\\b${JOINS} )\\byour (?:(?!\\b${JOINS}\\b)[^.,;:!?()\\n])*?\\b(?:is|are|was|were)\\b(?:(?!\\b${JOINS}\\b)[^.,;:!?()\\n])*\\d`, 'iu');
/** (what "once you've" and "if you have" lead up to is anybody's, as ../mind/check.ts has it, unless there's a day, a time or a sum of money in it) */
const ofThem = (s: string, o: { asked?: string; to?: boolean }): boolean => {
  if (IT_IS.test(s)) return true; const { figs, days } = figuresIn(s); if (engaged(s, o.asked ?? '', figs.some((f) => f.is === 'time'), () => false).length) return true; /* (in a toast "you've been the best friend" is whoever it's said to, till there's a day or a figure in it) */ if (o.to && !days.length && !/\d/.test(s) && figs.every((f) => f.is === 'num' && !f.unit)) return false;
  return ofTheirs(days.length || OWNS.test(s) || figs.some((f) => f.is === 'time' || f.is === 'money' || f.is === 'far') ? s : s.replace(ANYBODY, ' '), true);
};
/** Somebody they know who's only been named ("Ask Ada to help", "Ring Ada"): it's them where nothing that it could be the name of comes after it, as it does in "Charlotte potatoes" or "the Victoria line". */
const spoken = (s: string, folk: ReadonlySet<string>): string[] => namesIn(s).map((n) => n.put).filter((n) => folk.has(flat(n)) && new RegExp(`(?<![\\p{L}\\p{N}’'-])(?<!\\b(?:an?|the) )${n.replace(/[^\p{L}\p{N} ]/gu, '\\$&')}(?:$|[.,;:!?)”]| (?:to|and|or|if|when|before|after|at|on|in|by|for|with|from|about|round|over)\\b)`, 'iu').test(s));
/** What's said of “you”, or what's owed by a day: it's put as it would be of anybody, so the rules can't tell, and it's asked about. `said`: only what says how they are or what they have, which doesn't go by with nobody to say that it isn't of them. */
const MAY_BE = (s: string, said = false): boolean => { if ((said ? /(?:^|[.;:,!?] ?|\b(?:since|as|because|that|so|and|but) )(?:you(?:[’']re|[’']ve| are| have| were| had)(?!\p{L})|your \p{L}+)/iu : /(?:^|[.;:,!?] ?|\b(?:since|as|because|that|so|and|but) )your?(?!\p{L})/iu).test(s)) return true; const { figs, days } = figuresIn(s); return figs.some((f) => f.is === 'money') && (days.length > 0 || /\b(?:this|last|next) (?:week|month|year)\b/i.test(s)); };
/** A day, a time or a sum of money that they didn’t ask about, where that isn’t what it’s laid out by: it may be as true of anybody (“it keeps till Wednesday”) as of them (“the dentist’s on Thursday”), so it’s asked about, and it stands where nobody can say. */
const DATED = (s: string, asked: string): boolean => { const { figs, days } = figuresIn(s), of = figuresIn(asked); return days.length > 0 && !of.days.length || figs.some((f) => f.is === 'money' || f.is === 'time') && !of.figs.length; };
interface Held { folk: ReadonlySet<string>; small?: ReadonlySet<string>; asked?: string; to?: boolean; /** whose some of its lines are, by the model's own choice */ whose?: ReadonlyMap<string, Whose>; /** the lines that it's to choose for go here */ doubt?: Set<string>; /** what might be said of them, and that nobody's said isn't, doesn't go by */ sure?: true; /** it goes by days, or by times, as a plan does */ dated?: true }
/** The one test on it: what's wrong with a line. Nobody they know, nothing said of their day, their money, their mail or their body, and no session to train by. Empty: nothing is. `small`: the words that are in the sheet in small letters too, as "a handful of basil" says that Basil's the herb. `asked`: what it's an answer to. `to`: it's to be said to somebody else. */
export const wrongOn = (line: string, o: Held): ('name' | 'theirs' | 'session')[] => {
  let who = false; const may = /* (said to somebody else, “you” is them) */ !o.to && MAY_BE(line), put = seen(line), full = inFull(plain(line), o.folk).length > 0, figs = hardByFigures(line), all = [...(full || [...namedIn(line, o.folk), ...spoken(put, o.folk), ...peopleIn(put, o.folk, (w) => { who ||= !o.small?.has(flat(w)); }).map((x) => put.slice(x.i, x.i + x.n))].some((n) => !o.small?.has(flat(n))) ? ['name' as const] : []), ...(ofThem(line, o) || o.sure && may && !o.whose?.has(line) && MAY_BE(line, true) ? ['theirs' as const] : []), ...(figs || saysHard(line) && trains(line) ? ['session' as const] : [])];
  // (somebody's whole name, and a session by its figures, are never anybody's to let by)
  const whose = o.whose?.get(line), sure = [...(full ? ['name' as const] : []), ...(figs ? ['session' as const] : [])]; if (o.doubt && !sure.length && (all.length || may || who || !o.to && !o.dated && DATED(line, o.asked ?? ''))) o.doubt.add(line); if (who && o.sure && whose === undefined && !all.includes('name')) all.push('name'); return whose === 'anybody' ? sure : whose === 'reader' || whose === 'training' ? [...new Set([...all, whose === 'reader' ? 'theirs' as const : 'session' as const])] : all;
};
const WRONG = { name: 'it names somebody: nobody’s name is in it', theirs: 'it says something of their own day, money, mail or body, which you can’t know', session: 'it has training in it, which isn’t for here', gap: 'it leaves a name or a detail for them to fill in: write it with nobody’s name in it, and nothing left out' } as const; type Wrong = keyof typeof WRONG;
type Whole = Pick<Drawn, 'title' | 'says' | 'blocks'>;
/** What's right of it, a line at a time: a sentence, a thing on a list, a step, a row. `upTo`: as far as the first that isn't, for what's still being written. */
function sifted(d: Whole, o: Held, upTo = false): Whole & { gone: number; hard: number; why: Set<Wrong>; named: boolean } {
  const why = new Set<Wrong>(), small = new Set(JSON.stringify(d).match(/(?<![\p{L}’'-])\p{Ll}[\p{L}-]+/gu)?.map(flat)); let gone = 0, hard = 0, over = false; const ok = (...s: string[]): boolean => { if (over) return false; const w = s.flatMap((x) => wrongOn(x, { ...o, small })); if (!w.length) return true; w.forEach((x) => why.add(x)); gone++; hard += !w.includes('session') ? 0 : s.some((x) => hardByFigures(x)) ? 3 : 1; over = upTo; return false; };
  const told = (s: string): string => s.split('\n').flatMap((l) => { if (!l.trim()) return over ? [] : [l]; const all = sentences(l), left = all.filter((x) => ok(x)); return left.length === all.length ? [l] : left.length ? [left.join(' ')] : []; }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const title = ok(d.title) ? d.title : '', named = !title, says = d.says && told(d.says), blocks = d.blocks.flatMap((b): Block[] => {
    if (over) return []; const head = 'title' in b && typeof b.title === 'string' ? b.title : ''; if (head && !ok(head)) { if (over) return []; delete (b = { ...b } as { title?: string } & Block).title; }
    if (b.b === 'words' || b.b === 'wrote') { const text = told(b.text); return text ? [{ ...b, text }] : []; } if (b.b === 'list') { const items = b.items.filter((x) => ok(x)); return items.length ? [{ ...b, items }] : []; }
    if (b.b === 'table') { const { heads } = b; if (!ok(heads.join(', '), ...heads)) { gone += b.rows.length; return []; } const rows = b.rows.filter((r) => ok(rowSaid(heads, b.rows, r), ...r)); return rows.length ? [{ ...b, rows }] : []; } return [b];
  }); return { title, ...(says ? { says } : {}), blocks, gone, hard, why, named };
}

/* ---- written ---- */
const madeOf = (is: SheetKind, asked: string): Made => is === 'answer' ? { how: ANSWERS, shape: ANSWER_SHAPE, page: madeAs('explain').page } : madeAs(is, asked);
/** What's been read of them all in, by which model it is: with the last one there as well it's read more (stage 1d's note, 5). */
const READ = { large: 2000, small: 1000 } as const, ENOUGH = 200;
/** Whether it stops in the middle of something in quotes. */
const inWords = (s: string): boolean => { let on = false; for (let i = 0; i < s.length; i++) if (s[i] === '\\') i++; else if (s[i] === '"') on = !on; return on; };
const upTo = (t: string): string => /^[\s\S]*(?:[.!?…”](?=\s)|\n)/.exec(t)?.[0].trim() ?? '';
/** What's whole of it so far: nothing that's in the middle of being written. */
function wholeOf(s: string, k: Made, tidy: (s: string) => string): Record<string, unknown> | string | undefined {
  if (!k.shape) return upTo(tidy(s)) || undefined; try { return JSON.parse(s) as Record<string, unknown>; } catch { /* it's half of one */ } const x = soFar(s) as Record<string, unknown> | null | undefined, at = x && typeof x === 'object' ? Object.keys(x).at(-1) : undefined; if (!x || !at) return undefined;
  const v = x[at], open = inWords(s), last = Array.isArray(v) ? v.at(-1) as unknown : undefined; if (typeof v === 'string') { if (open) x[at] = at === 'title' ? '' : upTo(v); }
  else if (!Array.isArray(v)) { if (!/\}\s*,?\s*$/.test(s) || open) x[at] = {}; } else if (typeof last === 'string') { if (open) x[at] = [...v.slice(0, -1), upTo(last)].filter(Boolean); } else if (open || !/\}\s*,?\s*$/.test(s)) x[at] = v.slice(0, -1); return x;
}
/** Written, and written once more where the test stopped something. `hard`: there was a session in it both times, and none of it may be shown. Null: nothing came. */
export async function drawSheet(o: Drawing): Promise<Drawn | Stopped | null> {
  const { brain, signal, folk } = o, { is } = o.sheet, to = SHEET[brain.size], first = o.sheet.asks[0] ?? '', k = madeOf(is, first), now = o.was && unnamed(o.was.now, folk), then = o.sheet.asks.slice(1), changes = now && then.at(-1) !== now ? [...then, now] : then, whose = new Map<string, Whose>(), with_: Held = { folk, asked: first, whose, sure: true, ...(is === 'written' ? { to: true } : {}), ...(is === 'plan' || is === 'table' ? { dated: true } : {}) }, gaps = (d: Whole) => is === 'written' && !WITH_GAPS.test([first, ...changes].join(' ')) && GAP.test(textOn(d.blocks));
  const how = k.how + (o.was ? AGAIN : ''), room = (o.was ? READ[brain.size] : to.read) - tokens(how) - (k.shape ?? []).reduce((n, f) => n + fieldTokens(f), 0), tidy = (s: string) => tidied(s).split('\n').filter((l, i) => i || flat(l) !== flat(first)).join('\n').trim();
  // (what won't go in goes: first what they've told it, and then the end of what's there to be changed, and of what they typed)
  const parts = (known: readonly string[], page: number, said: number) => [known.length ? `THEY’VE TOLD YOU\n${known.join('\n')}` : '', `THEY SAY\n${cutTo(first, said)}`, o.sheet.given?.length ? `ALSO SO\n${o.sheet.given.join('\n')}` : '', o.was ? `IT’S THIS NOW\n${cutTo(o.was.text, page)}` : '', changes.length ? `CHANGE IT LIKE THIS\n${changes.map((c) => cutTo(c, 300)).join('\n')}` : ''].filter(Boolean).join('\n\n');
  let known = o.known.map((x) => unnamed(x, folk)), page: number = to.was, said = 2000, text = parts(known, page, said); while (tokens(text) > room && (known.length || page > 400 && o.was || said > 120)) { if (known.length) known = known.slice(0, -1); else if (page > 400 && o.was) page = Math.max(400, page - 100); else said -= 60; text = parts(known, page, said); }
  const laid = (x: Record<string, unknown> | string): Whole | null => { const { title, ...p } = k.page(x), d = draftOf({ title: title || calledFor(first), ...p }, nothingHeld()); return d && (d.says || d.laid.length) ? { title: d.title, ...(d.says ? { says: d.says } : {}), blocks: d.laid.map((l) => l.block) } : null; };
  let shown = ''; const write = async (wrong?: { said: string; why: ReadonlySet<Wrong> }): Promise<(Whole & { raw: string; cut?: true }) | null> => {
    const stop = new AbortController(), end = () => stop.abort(); signal.addEventListener('abort', end, { once: true }); let sofar = '', late: ReturnType<typeof setTimeout> | undefined = setTimeout(end, SHEET.first); const live = (s: string) => {
      clearTimeout(late); if (signal.aborted) return; sofar = s; /* (somebody who isn’t well has it once it’s been asked about) */ if (!o.live || wrong || o.wary) return; const x = wholeOf(s, k, tidy), d = x === undefined ? null : laid(x); if (!d) return; const { gone: _, hard: ___, why: __, named, ...so } = sifted(d, with_, true), has = JSON.stringify(so); if (!named && has !== shown && (so.says || so.blocks.length)) { shown = has; o.live(so); } };
    try {
      const got = signal.aborted ? null : await Promise.race([brain.run({ instructions: how, text: wrong ? `${text}\n\nLAST TIME YOU WROTE\n${cutTo(wrong.said, 2400)}\n\nWhat was wrong with it:\n${[...wrong.why].map((w) => `- ${WRONG[w]}`).join('\n')}\nWrite it afresh, without that.` : text, ...(k.shape ? { shape: k.shape } : {}), loose: true, ...(SLOW.test(first) ? { long: true as const } : {}), most: SLOW.test(first) ? to.long : to.most, signal: stop.signal, live }).catch(() => null), new Promise<null>((ok) => { stop.signal.addEventListener('abort', () => ok(null)); })]); if (signal.aborted) return null;
      const x = got && (k.shape ? got.json as Record<string, unknown> | undefined : tidy(got.text)), d = x ? laid(x) : null; if (d) return { ...d, raw: typeof x === 'string' ? x : JSON.stringify(x) };
      // (it ran out of room in the middle: what's there is as good as it was, as far as its last whole line)
      const half = sofar ? wholeOf(sofar, k, tidy) : undefined, so = half === undefined ? null : laid(half); return so && so.blocks.some((b) => b.b === 'list' ? b.items.length > 2 : b.b === 'table' ? b.rows.length > 2 : (b.b === 'words' || b.b === 'wrote') && b.text.length > ENOUGH) ? { ...so, raw: JSON.stringify(half), cut: true } : null;
    } finally { clearTimeout(late); late = undefined; signal.removeEventListener('abort', end); }
  };
  /** What the rules can't tell of it is asked about, a line at a time, and none of it twice. With nobody to say, it's as the rules have it, and what might be said of them doesn't go by. */
  const weigh = async (d: Whole): Promise<void> => { const doubt = new Set<string>(); sifted(d, { ...with_, doubt }); /* (for somebody who isn’t well, what’s to be done is asked about whatever it says, as a workout can be put in words that no rule knows, and be called a recipe) */ if (o.wary) { const all = d.blocks.flatMap((b) => b.b === 'list' ? [b] : []), steps = all.filter((b) => b.numbered); for (const x of (steps.length ? steps : all).flatMap((b) => b.items).slice(0, 12)) doubt.add(x); } const some = [...doubt].filter((x) => !whose.has(x)); if (!o.asks || !some.length || signal.aborted) return; for (let i = 0; i < Math.min(some.length, 36) && !signal.aborted; i += 12) for (const [l, x] of await whoseAre(some.slice(i, i + 12), o.asks)) /* (whoever isn't well has nothing let by that may be hard) */ if (!(o.wary && x === 'anybody' && saysHard(l))) whose.set(l, x); };
  const one = await write(); if (!one) return null; await weigh(one); if (signal.aborted) return null; const a = { from: one, ...sifted(one, with_), gap: gaps(one) }, good = (x: typeof a): Drawn => ({ title: x.title, ...(x.says ? { says: x.says } : {}), blocks: x.blocks, sheet: o.sheet, ...(x.gone ? { left: x.gone } : {}), ...(x.from.cut ? { cut: true as const } : {}) }); if (!a.gone && !a.gap) return good(a);
  o.again?.(); const two = await write({ said: one.raw, why: a.gap ? new Set([...a.why, 'gap' as const]) : a.why }); if (two) await weigh(two); if (signal.aborted) return null; const b = two && { from: two, ...sifted(two, with_), gap: gaps(two) };
  // (one with a session in it is never shown, however little of it that is: what's round it is only the rest of the session. For somebody who's well, one line that only sounds hard, in what isn't a plan, is only a line of it, and so are two of something to eat: “press it hard”)
  const both = [...(b ? [b] : []), a], may = both.filter((x) => (!x.hard || !o.wary && is !== 'plan' && is !== 'table' && !trains(first) && x.hard <= (is === 'recipe' ? 2 : 1)) && !x.named && x.gone <= 2 && (x.says || x.blocks.length)).sort((x, y) => x.gone - y.gone || +x.gap - +y.gap); return may[0] ? good(may[0]) : { hard: (b ?? a).hard > 0 };
}

/* ---- on the page ---- */
const LEFT = ['', 'One line’s been left out, as InFlite couldn’t be sure of it.', 'Two lines have been left out, as InFlite couldn’t be sure of them.'], under = (d: Pick<Drawn, 'left' | 'cut'>, id = ''): Block[] => [...(d.left ? [{ id: `${id}left`, b: 'words' as const, text: LEFT[Math.min(d.left, 2)]!, quiet: true as const }] : []), ...(d.cut ? [{ id: `${id}short`, b: 'words' as const, text: 'There wasn’t room for the end of it. Ask for the rest.', quiet: true as const }] : [])];
/** A page that's only the sheet. */
export const pageOf = (d: Drawn): Reply => ({ title: d.title, ...(d.says ? { says: d.says } : {}), blocks: [...d.blocks, ...under(d), markOf(d.sheet.is)], next: [] });
const OVER = 'sheet~', isOn = (b: Block) => b.id.startsWith(OVER) || b.id === 'general';
/** The same, under an answer that's theirs: what says it's general is over it. */
export const underAnswer = (d: Drawn, title: string): Block[] => [markOf(d.sheet.is), ...(flat(d.title) === flat(title) ? [] : [{ id: `${OVER}title`, b: 'words' as const, text: d.title, large: true as const }]), ...(d.says ? [{ id: `${OVER}says`, b: 'words' as const, text: d.says }] : []), ...d.blocks.map((b) => ({ ...b, id: OVER + b.id })), ...under(d, OVER)];
/** What there is of it on a page, and what's above it. */
export const sheetOf = (r: Reply, on: SheetOn): { own: Block[]; sheet: string } => on.under ? { own: r.blocks.filter((b) => !isOn(b)), sheet: textOn(r.blocks.filter(isOn)) } : { own: [], sheet: [...(on.title ? [on.title] : [r.title, r.says]), textOn(r.blocks)].filter(Boolean).join('\n') };
/** Where there's an answer, and its sheet couldn't be written just then. */
export const GENERAL_PART = 'Write the general part', lacking = (b: Block): boolean => b.b === 'chips' && b.id === `${OVER}again`, toWrite: Block = { id: `${OVER}again`, b: 'chips', items: [{ id: 'again', label: GENERAL_PART }] };
/** What's so of the day it's for, by InFlite's own forecast, and how many it's for, as they said: all that it's told. */
export function givenFor(asked: string, sky?: { high: number; wet: boolean; day: string } | null): string[] { const n = /\bfor (?:\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twelve)\b(?: (?:people|adults|children|kids|of us))?(?! (?:\p{L}+)?(?:minutes?|mins?|hours?|days?|weeks?|months?|years?|nights?)\b)/iu.exec(asked)?.[0]; return [...(n ? [n.toLowerCase()] : []), ...(sky ? [`${Math.round(sky.high)}° and ${sky.wet ? 'wet' : 'dry'}, on ${sky.day}`] : [])]; }

export const SHEET_LOOK = 'write_sheet';
/** For the model that's looking things up, to have the general part of an answer written for it. Inside a look-up, so it's a run of its own that's never seen what was found. */
export const sheetLook = (make: (is: SheetKind, day?: string) => Promise<Drawn | 'there' | null>): Look => ({
  name: SHEET_LOOK, about: 'Writes what isn’t about their own things, as a recipe, ideas or how something’s done, and puts it on the page under your answer. Use it when they ask what to cook, buy or try. Never for training or health.',
  takes: [{ name: 'kind', is: 'choice', of: ['recipe', 'ideas', 'table', 'plan', 'explain'], about: 'what it is' }, { name: 'day', is: 'text', may: true, about: 'the day it’s for, where there is one' }], busy: () => 'Writing it out',
  async run(a) { const d = await make(a['kind'] as SheetKind, typeof a['day'] === 'string' ? a['day'] : undefined); return d === 'there' ? { text: 'That’s on the page already.', facts: [] } : d ? { text: 'That’s written, and it’s on the page under your answer. Say only what’s theirs: the day, the time, who’s coming.', facts: [] } : { text: 'That couldn’t be written. Say what you found, and that the rest can be asked for by itself.', facts: [] }; },
});
/** Whether it's anybody's, by the model's own choice. Null: it couldn't say. */
export async function isAnybodys(asked: string, asks: Asks): Promise<boolean | null> { const got = await asks({ instructions: WHOSE_IS, text: `THEY SAY\n${cutTo(asked, 300)}`, shape: WHOSE_SHAPE, most: 16 }), of = got?.['of']; return of === 'anybody' ? true : of === 'them' ? false : null; }
/** What's on a page's sheet as plain lines, for it to be written again from. What InFlite says of it, and its chips, aren't of it. */
export const textOn = (blocks: readonly Block[]): string => blocks.flatMap((b): string[] => b.b === 'words' ? b.quiet ? [] : [b.text] : b.b === 'wrote' ? [b.title ?? '', b.text] : b.b === 'list' ? [b.title ?? '', ...b.items.map((x, i) => b.numbered ? `${i + 1}. ${x}` : `- ${x}`)] : b.b === 'table' ? [b.title ?? '', b.heads.join(' | '), ...b.rows.map((r) => r.join(' | '))] : []).filter(Boolean).join('\n');
