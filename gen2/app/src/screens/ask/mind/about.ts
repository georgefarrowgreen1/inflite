// What a sentence says of one thing in particular, held against the lines that are about that thing. A time, an amount or a day may well
// be somewhere in what was found and still not be this thing's; and "you're free all day", "it'll stay dry" and "Ada said so" have no
// figure in them at all, so they're held against the day, the weather and the letter they're of. Where there's any doubt it says nothing:
// a sentence is only wrong here when what was found says otherwise. Pure.
import { addDays, daysFrom, weekday } from '../../../parts/words.ts';
import type { Clock } from '../when.ts';
import { evened, figuresIn, flat, namesIn, shares, timesIn, wordsOf, type Fig, type When } from './figures.ts';
import { seen, sentences } from './others.ts';

/** A piece of what was found: one of InFlite's own lines, or one sentence of a letter with whose it is. */
export interface Line { text: string; words: Set<string>; /** those that say how something is as well */ all: Set<string>; figs: Fig[]; days: When[]; /** somebody else's words, and whose */ by?: string; /** its two days are the ends of something */ range?: true }
/** Letters come in as `9 January, “Your boiler”. Hollin Plumbing wrote: “…” (“the 15th” there is Friday 15 January)`, and a line of one as `Hollin Plumbing: …`. */
const LETTER = /^(?:.{0,200}?[.,] )?([^.“”]{1,80}?) wrote(?: on [^:“]{3,40})?: “([^”]*)”(.*)$/s, SAID = /^([^:“”\d]{2,60}): (?!“)(.+)$/s, MEANS = /“([^”]+)” there is ([^,)”]+)/g;
const RANGE = /\d ?(?:[–—-]|to|until|till) ?(?:the )?\d/;
const whole = (text: string): Line => { const { figs, days } = figuresIn(text); return { text, words: wordsOf(text), all: wordsOf(text, true), figs, days, ...(days.length === 2 && (/\b(?:to|until|till)\b|[–—-]/.test(text) && RANGE.test(evened(text)) || /\buntil\b/.test(text)) ? { range: true as const } : {}) }; };
function linesFrom(text: string): Line[] {
  const letter = LETTER.exec(text), own = letter ? null : SAID.exec(text); if (!letter && (!own || sentences(own[2]!).length < 2 && !/[.?!]$/.test(own[2]!.trim()))) return [whole(text)];
  const by = (letter ?? own)![1]!.trim(), means = [...text.matchAll(MEANS)], who = wordsOf(by, true); return (letter ?? own)![2]!.split(' / ').flatMap(sentences).map((s) => { const l = whole(s), more = means.filter((m) => s.toLowerCase().includes(m[1]!.toLowerCase())).flatMap((m) => figuresIn(m[2]!).days); return { ...l, by, words: new Set([...l.words, ...who]), all: new Set([...l.all, ...who]), days: [...l.days, ...more] }; });
}
/* (the same few lines are asked about for every word that's written, so each is only read once) */
const had = new Map<string, Line[]>();
export function linesOf(facts: readonly string[]): Line[] { return facts.flatMap((f) => { let l = had.get(f); if (!l) { l = linesFrom(f); if (had.size > 800) had.clear(); had.set(f, l); } return l; }); }

/* ---- which day it is ---- */
/** The day a date with no year is, the nearest to now. */
export const dayOf = (md: string, year: number | undefined, today: string): string => year ? `${year}-${md}` : [-1, 0, 1].map((n) => `${Number(today.slice(0, 4)) + n}-${md}`).sort((a, b) => Math.abs(daysFrom(today, a)) - Math.abs(daysFrom(today, b)))[0]!;
/** The date it is, where it can only be one. */
function dateOf(d: When, today: string): string | undefined {
  if (d.md) return dayOf(d.md, d.year, today); if (d.away !== undefined) return addDays(today, d.away); if (!d.nth) return undefined;
  for (let n = 0; n < 40; n++) for (const x of [addDays(today, n), addDays(today, -n)]) if (Number(x.slice(8)) === d.nth) return x; return undefined;
}
const dayAs = (d: When, today: string) => ({ date: dateOf(d, today), on: d.weekday });
/** Whether one could be the other: a date and a date, or one of them only a day of the week. */
function sameDay(a: When, b: When, today: string): boolean { const x = dayAs(a, today), y = dayAs(b, today); if (x.date && y.date) return x.date === y.date; const w = (z: typeof x) => z.date ? weekday(z.date) : z.on; return !!w(x) && w(x) === w(y); }
const isOn = (l: Line, d: When, today: string): boolean => { if (l.days.some((x) => sameDay(d, x, today))) return true; if (!l.range) return false; const [a, b] = l.days.map((x) => dateOf(x, today)), x = dateOf(d, today); return !!a && !!b && (x ? x >= a && x <= b : !!d.weekday && daysFrom(a, b) < 45 && Array.from({ length: Math.min(7, daysFrom(a, b) + 1) }, (_, n) => weekday(addDays(a, n))).includes(d.weekday)); };
const isDay = (d: When) => d.month === undefined;

/* ---- a time, an amount or a day that's something else's ---- */
/** Something they might do, or ask, which says nothing of when anything is. */
const MIGHT = /\b(?:could|can|might|may|would|should|let[’']s|if|ring|call|ask|tell|write|meet|leave|set off|head|try|move|put|swap|how about|what about|you[’']d|you[’']ll|be (?:out|back|there|in|ready|home))\b|\?\s*$/i;
const WHEN = /\b(?:is|are|was|were|be|starts?|begins?|arrives?|arriving|gets? (?:in|there|here)|comes? in|lands?|opens?|shuts?|closes?|finish(?:es)?|ends?)\b|[’']s (?:at|from|on|in|still|now|until|till)\b|^[^,.;:]{3,44}? (?:at|from)\b/i, COSTS = /\b(?:is|are|was|were|costs?|comes? to|for)\b|[’']s\b/i;
/** A time or an amount that's there, and isn't this thing's: "Yoga is at 19:00", when it's dinner that is. Only where a sentence has one, so that there's no doubt, and says when it is. */
export function crossed(sentence: string, facts: readonly string[]): string | undefined {
  const one = figuresIn(sentence).figs.filter((x) => x.is === 'time' || x.is === 'money'), x = one[0]; if (one.length !== 1 || !x) return undefined; if (x.is === 'time' ? !WHEN.test(sentence) || MIGHT.test(sentence) : !COSTS.test(sentence)) return undefined;
  // (what it's about: whoever's named, or else what's in front of "is at")
  const names = namesIn(sentence).map((n) => flat(n.put)), front = /^(.{3,60}?)(?:[’']s| is| are| was| starts?| begins?| costs?| comes? to| at| from)\b/i.exec(sentence)?.[1], about = names.length ? names : (flat(front ?? '').match(/\p{L}{4,}/gu) ?? []).filter((w) => !/^(?:that|this|there|here|what|which|your|their|everything|nothing|first|last|next|other|only|total|cost|price)$/.test(w)); if (!about.length) return undefined;
  const is = (y: Fig) => x.is === 'time' ? timesIn(y).some((t) => x.at!.includes(t)) : y.n === x.n && y.unit === x.unit, lines = facts.map((f) => { const { figs } = figuresOf(f); return { words: new Set(flat(f).match(/[\p{L}\p{N}]+/gu) ?? []), figs: figs.filter((y) => y.is === x.is), free: /\bfree\b/i.test(f) }; }), its = lines.filter((l) => about.every((n) => l.words.has(n)) && l.figs.length);
  return its.length && !its.some((l) => l.figs.some(is)) && !lines.some((l) => l.free && l.figs.some(is)) && lines.some((l) => l.figs.some(is) && !about.some((n) => l.words.has(n))) ? x.put : undefined;
}
const read = new Map<string, ReturnType<typeof figuresIn>>();
/** The same as figuresIn, for something that's asked about again and again. */
export const figuresOf = (text: string): ReturnType<typeof figuresIn> => { let f = read.get(text); if (!f) { f = figuresIn(text); if (read.size > 800) read.clear(); read.set(text, f); } return f; };
/** "Is on", "until", "for": what's said just before a day when it's this thing's own. */
const ITS_DAY = /(?:\b(?:is|are|was|were|on|until|till|due|for|by|holds?|comes?|this|next|it)|[’']s|,)\s*(?:the )?$/i;
/** What it's about, for the sentence after it: "The dentist is on Friday. It's at two." */
export const subjectOf = (sentence: string): Set<string> => { const { days, figs } = figuresIn(sentence), at = Math.min(...[...days, ...figs].map((x) => x.i), Infinity); return wordsOf(at === Infinity ? sentence : ` ${evened(sentence)} `.slice(0, at)); };
const POINTS = /^\W*(?:it|that|this|they|which)\b/i;
/** A day that's there, and isn't this thing's. `before`: the sentence in front of it, which may be what says what "it" is. */
export function crossedDay(sentence: string, lines: readonly Line[], clock: Clock | undefined, before?: string): string | undefined {
  if (!clock || MIGHT.test(sentence) || /\b(?:not|isn[’']t|wasn[’']t|instead|rather|or|moved?|moving|goes|went)\b/i.test(sentence)) return undefined; const days = figuresIn(sentence).days.filter(isDay), d = days[0]; if (!d || days.some((x) => !sameDay(x, d, clock.today))) return undefined;
  const front = ` ${evened(sentence)} `.slice(0, d.i); if (!ITS_DAY.test(front) && front.trim()) return undefined; let about = wordsOf(front); if (!about.size && POINTS.test(sentence) && before) about = subjectOf(before);
  // (only by the words that were found at all: how it's put is its own)
  const dated = lines.filter((l) => l.days.some(isDay)), some = [...about].filter((w) => lines.some((l) => l.words.has(w))); if (!some.length) return undefined; const its = dated.filter((l) => some.every((w) => l.words.has(w))); return its.length && !its.some((l) => isOn(l, d, clock.today)) ? d.put : undefined;
}

/* ---- what has no figure in it ---- */
const FREE = /\bnothing(?:[’']s| is)?(?: at all)? (?:on|booked|planned|in (?:the|your) diary)\b|(?:\byou[’']re|\bit[’']s|\bday[’']s|\b(?:you|day|it) (?:are|is|looks?)) (?:all |completely |totally |quite |wide |entirely )?(?:free|clear|empty|open)\b|\b(?:free|clear|empty) all day\b|\ball day (?:free|clear)\b|\bno plans\b|\b(?:a|the|your) (?:whole )?day[’']s (?:free|clear|empty)\b/i;
const DRY = /\b(?:dry|no rain|won[’']t rain|not (?:going to )?rain|without (?:any )?rain|rain[- ]free)\b/i, YES_ALL = /^\W*(?:yes|yep|it is|you are)?[, ]*all day\W*$/i;
/** Said of a part of it, or with something set aside: there's no telling whether that's so by the whole day. */
const PART = /\b(?:else|after|before|until|till|from|between|morning|afternoon|evening|tonight|night|except|apart|but|other|hard|new|most|mostly|once|by|then|if|would|could|at first|for|while|when|during|start|early|late|later|yet|about|fixed|important|big|urgent)\b/i;
/** Weather's, or free time, or something that's been taken off: there's nothing on at a time that one of these gives. */
const NOT_ON = /\b(?:free|rain|dry|sun[’']s|sunny|cloudy|clouds?|wind|forecast|showers?|would go|asleep|slept|sleep|heart)\b/i, WET = /\brain(?:s|ing)? (?:from |between |at |after |until |till |for |all |most )|\brain \d|\bthen (?:rain|showers)|\bshowers? (?:from|between|at|after|all)\b/i;
/** The day it's said of: its own, or the one that was asked about, or the only one there is. */
function dayOfIt(sentence: string, asked: string, lines: readonly Line[], today: string): When | undefined {
  const day = (s: string) => { const all = figuresIn(s).days.filter(isDay); return all.length && all.every((x) => sameDay(x, all[0]!, today)) ? all[0] : /\b(?:today|tonight)\b/i.test(s) && !all.length ? { put: 'today', i: 0, md: today.slice(5) } : all.length ? null : undefined; }, own = day(sentence); if (own !== undefined) return own ?? undefined;
  const its = day(asked); if (its !== undefined) return its ?? undefined; const all = lines.flatMap((l) => l.days.filter((d) => d.md)), one = all[0]; return one && all.every((x) => x.md === one.md) ? one : undefined;
}
const WROTE = /^(.{0,40}?)\s+(?:has |have |had )?(?:wrote|written|says?|said|told|tells|mentions?|mentioned|reckons?|reckoned|thinks?|thought|promised|promises)\b(?: (?:to say|in to say|that|you|me|back|to you|to me|of|about))*\s+(.+)$/i;
export interface Asked { asked?: string; clock?: Clock }
/** What's wrong with something that has no figure in it, as it's told to whoever wrote it. */
export function denied(sentence: string, lines: readonly Line[], o: Asked): string | undefined {
  const s = seen(sentence), asked = o.asked ?? '', today = o.clock?.today, yes = YES_ALL.test(s), put = `“${s.slice(0, 80)}”`, times = figuresIn(s).figs.some((f) => f.is === 'time');
  if (today && !times && !PART.test(s.replace(/\b(?:after|for) all\b/gi, ''))) {
    const own = lines.filter((l) => !l.by && l.figs.some((f) => f.is === 'time' && !f.maybe)), on = (l: Line, d: When) => isOn(l, d, today);
    if (FREE.test(s) || yes && /\b(?:free|clear|anything on|busy)\b/i.test(asked)) { const d = dayOfIt(s, asked, own, today), it = d && own.find((l) => !NOT_ON.test(l.text) && on(l, d)); if (it) return `${put} isn’t so: there’s ${it.text.slice(0, 90)}`; }
    if (DRY.test(s) || yes && /\b(?:dry|rain)/i.test(asked)) { const wet = lines.filter((l) => !l.by && WET.test(l.text) && !/^no rain\b/i.test(l.text)), d = dayOfIt(s, asked, wet, today), it = d && wet.find((l) => on(l, d)); if (it) return `${put} isn’t so: ${it.text.slice(0, 90)}`; }
  }
  const m = WROTE.exec(s); if (m && !/\b(?:hasn|haven|didn|doesn|don|not|never)\b/i.test(m[1]!)) {
    // (whoever's named just before it, and what they've really said: their letters, or what's been told of them)
    const who = namesIn(s).filter((n) => n.i < m[1]!.length + 1).map((n) => flat(n.put)).at(-1); if (who && flat(m[1]!).trim().endsWith(who)) { const his = lines.filter((l) => l.by && flat(l.by).split(/[^\p{L}]+/u).includes(who)), said = new Set([...his.flatMap((l) => [...l.all]), ...wordsOf(asked, true)]), says = [...wordsOf(m[2]!, true)].filter((w) => w !== who && w.length > 3 && !/^(?:they|there|that|this|will|with|have|been|would|about|when|what|where|them|then|just|very|really|your|from)$/.test(w)), got = says.filter((w) => said.has(w)).length; if (says.length && (his.length ? says.length > 1 && !got || says.length > 2 && got / says.length < .4 : !got)) return `${put} isn’t what ${m[1]!.trim().split(/\s+/).at(-1)} wrote`; }
  }
  return undefined;
}
/** Whether a reason and what it's said to be from are about one thing: a name, a figure or a main word they both have. */
const KINDS = [/\b(?:rain\w*|dry|wet|showers?|weather|forecast|sunn?y?|wind\w*|cloud\w*|warm|cold|snow\w*|storm\w*|degrees|icy?)\b/i, /\b(?:sle[ep]\w*|night[’']s|in bed|awake|tired)\b/i, /\b(?:costs?|price\w*|bills?|spen[dt]\w*|pays?|paid|money|£)\b/i, /\b(?:free|clear|nothing on|empty|gap|busy|full)\b/i];
export function linked(reason: string, from: readonly string[]): boolean {
  const all = from.join('. '); if (shares(wordsOf(reason), wordsOf(all)) || KINDS.some((k) => k.test(reason) && k.test(all))) return true; const a = figuresIn(reason), b = figuresIn(all);
  return a.figs.some((x) => b.figs.some((y) => x.is === y.is ? x.is === 'time' ? x.at!.some((t) => timesIn(y).includes(t)) : x.n === y.n && x.unit === y.unit : x.is !== 'num' && y.is !== 'num' ? false : x.n === y.n && !x.unit && !y.unit));
}
