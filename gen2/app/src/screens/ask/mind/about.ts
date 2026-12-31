// What a sentence says of one thing in particular, held against the lines that are about that thing. A time, an amount or a day may well
// be somewhere in what was found and still not be this thing's; and "you're free all day", "it'll stay dry" and "Ada said so" have no
// figure in them at all, so they're held against the day, the weather and the letter they're of. Where there's any doubt it says nothing:
// a sentence is only wrong here when what was found says otherwise. Pure.
import { addDays, daysFrom, weekday } from '../../../parts/words.ts';
import type { Clock } from '../when.ts';
import { evened, figuresIn, flat, namesIn, shares, timeFits, timesIn, wordsOf, type Fig, type When } from './figures.ts';
import { seen, sentences } from './others.ts';

/** A piece of what was found: one of InFlite's own lines, or one sentence of a letter with whose it is. */
export interface Line { text: string; words: Set<string>; /** those that say how something is as well */ all: Set<string>; figs: Fig[]; days: When[]; /** somebody else's words, and whose */ by?: string; /** its two days are the ends of something */ range?: true }
/** Letters come in as `9 January, “Your boiler”. Hollin Plumbing wrote: “…” (“the 15th” there is Friday 15 January)`, and a line of one as `Hollin Plumbing: …`. */
const LETTER = /^(?:.{0,200}?[.,] )?([^.“”]{1,80}?) wrote(?: on [^:“]{3,40})?: “([^”]*)”(.*)$/s, SAID = /^([^:“”\d]{2,60}): (?!“)(.+)$/s, MEANS = /“([^”]+)” there is ([^,)”]+)/g;
const RANGE = /\d ?(?:[–—-]|to|until|till) ?(?:the )?\d/;
const whole = (text: string): Line => { const { figs, days } = figuresIn(text); return { text, words: wordsOf(text), all: wordsOf(text, true), figs, days, ...(days.length === 2 && (/\b(?:to|until|till)\b|[–—-]/.test(text) && RANGE.test(evened(text)) || /\buntil\b/.test(text)) ? { range: true as const } : {}) }; };
function linesFrom(text: string): Line[] {
  const letter = LETTER.exec(text), own = letter || /^last night:/i.test(text) /* (that's InFlite's own, and nobody's called it) */ ? null : SAID.exec(text); if (!letter && (!own || sentences(own[2]!).length < 2 && !/[.?!]$/.test(own[2]!.trim()))) return [whole(text)];
  const by = (letter ?? own)![1]!.trim(), means = [...text.matchAll(MEANS)], who = wordsOf(by, true); return (letter ?? own)![2]!.split(' / ').flatMap(sentences).map((s) => { const l = whole(s), more = means.filter((m) => s.toLowerCase().includes(m[1]!.toLowerCase())).flatMap((m) => figuresIn(m[2]!).days); /* (its "today" was the day it was written) */ return { ...l, by, words: new Set([...l.words, ...who]), all: new Set([...l.all, ...who]), days: [...l.days.filter((d) => !d.now).map(({ this: _, ...d }) => d), ...more] }; });
}
/* (the same few lines are asked about for every word that's written, so each is only read once) */
const had = new Map<string, Line[]>();
export function linesOf(facts: readonly string[]): Line[] { return facts.flatMap((f) => { let l = had.get(f); if (!l) { l = linesFrom(f); if (had.size > 800) had.clear(); had.set(f, l); } return l; }); }

/* ---- which day it is ---- */
/** The day a date with no year is, the nearest to now. */
export const dayOf = (md: string, year: number | undefined, today: string): string => year ? `${year}-${md}` : [-1, 0, 1].map((n) => `${Number(today.slice(0, 4)) + n}-${md}`).sort((a, b) => Math.abs(daysFrom(today, a)) - Math.abs(daysFrom(today, b)))[0]!;
/** The date it is, where it can only be one. */
function dateOf(d: When, today: string): string | undefined {
  if (d.md) return dayOf(d.md, d.year, today); if (d.away !== undefined) return addDays(today, d.away); if (d.this && d.weekday) return Array.from({ length: 7 }, (_, n) => addDays(today, n)).find((x) => weekday(x) === d.weekday); if (!d.nth) return undefined;
  for (let n = 0; n < 40; n++) for (const x of [addDays(today, n), addDays(today, -n)]) if (Number(x.slice(8)) === d.nth) return x; return undefined;
}
const dayAs = (d: When, today: string) => ({ date: dateOf(d, today), on: d.weekday });
/** Whether one could be the other: a date and a date, or one of them only a day of the week. */
function sameDay(a: When, b: When, today: string): boolean { const x = dayAs(a, today), y = dayAs(b, today); if (!!a.nth && !a.md !== (!!b.nth && !b.md) && (a.md || b.md) && x.date && y.date) return Number(x.date.slice(8)) === Number(y.date.slice(8)); if (x.date && y.date) return x.date === y.date; const w = (z: typeof x) => z.date ? weekday(z.date) : z.on; return !!w(x) && w(x) === w(y); }
const isOn = (l: Line, d: When, today: string): boolean => { if (l.days.some((x) => sameDay(d, x, today))) return true; if (!l.range) return false; const [a, b] = l.days.map((x) => dateOf(x, today)), x = dateOf(d, today); return !!a && !!b && (x ? x >= a && x <= b : !!d.weekday && daysFrom(a, b) < 45 && Array.from({ length: Math.min(7, daysFrom(a, b) + 1) }, (_, n) => weekday(addDays(a, n))).includes(d.weekday)); };
const isDay = (d: When) => d.month === undefined;

/* ---- a time, an amount or a day that's something else's ---- */
/** Something they might do, or ask, which says nothing of when anything is. */
const MIGHT = /\b(?:could|can|might|may|would|should|let[’']s|if|ring|call|ask|tell|write|meet|leave|set off|head|try|move|put|swap|how about|what about|you[’']d|you[’']ll|be (?:out|back|there|in|ready|home))\b|\?\s*$/i;
const WHEN = /\b(?:is|are|was|were|be|starts?|begins?|arrives?|arriving|gets? (?:in|there|here)|comes? in|lands?|opens?|shuts?|closes?|finish(?:es)?|ends?)\b|[’']s (?:at|from|on|in|still|now|until|till)\b|^[^,.;:]{3,44}? (?:at|from)\b/i, COSTS = /\b(?:is|are|was|were|costs?|comes? to|for)\b|[’']s\b/i;
/** A time or an amount that's there, and isn't this thing's: "Yoga is at 19:00", when it's dinner that is. Only where a sentence has one, so that there's no doubt, and says when it is. */
export function crossed(sentence: string, facts: readonly string[], said?: ReadonlySet<string>): string | undefined {
  const one = figuresIn(sentence).figs.filter((x) => x.is === 'time' || x.is === 'money'), x = one[0]; if (one.length !== 1 || !x) return undefined; if (x.is === 'time' ? !WHEN.test(sentence) || MIGHT.test(sentence) : !COSTS.test(sentence)) return undefined;
  // (what it's about: whoever's named, or else what's in front of "is at")
  const names = namesIn(sentence).map((n) => flat(n.put)), front = /^(.{3,60}?)(?:[’']s| is| are| was| starts?| begins?| costs?| comes? to| at| from)\b/i.exec(sentence)?.[1], about = names.length ? names : (flat(front ?? '').match(/\p{L}{4,}/gu) ?? []).filter((w) => !/^(?:that|this|there|here|what|which|your|their|everything|nothing|first|last|next|other|only|total|cost|price)$/.test(w)); if (!about.length) return undefined;
  const is = (y: Fig) => x.is === 'time' ? timesIn(y).some((t) => timeFits(x, t)) : y.n === x.n && y.unit === x.unit, lines = facts.map((f) => { const { figs } = figuresOf(f); return { words: new Set(flat(f).match(/[\p{L}\p{N}]+/gu) ?? []), figs: figs.filter((y) => y.is === x.is), free: /\bfree\b/i.test(f) }; }), its = lines.filter((l) => about.every((n) => l.words.has(n)) && l.figs.length);
  return its.length && !its.some((l) => l.figs.some(is)) && !lines.some((l) => l.free && l.figs.some(is)) && (lines.some((l) => l.figs.some(is) && !about.some((n) => l.words.has(n))) || [...said ?? []].some((f) => figuresOf(f).figs.some((y) => y.is === x.is && is(y)))) ? x.put : undefined;
}
const read = new Map<string, ReturnType<typeof figuresIn>>();
/** The same as figuresIn, for something that's asked about again and again. */
export const figuresOf = (text: string): ReturnType<typeof figuresIn> => { let f = read.get(text); if (!f) { f = figuresIn(text); if (read.size > 800) read.clear(); read.set(text, f); } return f; };
/** "Is on", "until", "for": what's said just before a day when it's this thing's own. */
const ITS_DAY = /(?:\b(?:is|are|was|were|on|until|till|due|for|by|holds?|comes?|coming|here|starts?|begins?|this|next|it)|[’']s|,)\s*(?:the )?$/i;
/** What it's about, for the sentence after it: "The dentist is on Friday. It's at two." */
export const subjectOf = (sentence: string): Set<string> => { const { days, figs } = figuresIn(sentence), at = Math.min(...[...days, ...figs].map((x) => x.i), Infinity); return wordsOf(at === Infinity ? sentence : ` ${evened(sentence)} `.slice(0, at)); };
const POINTS = /^\W*(?:it|that|this|they|which)\b/i;
/** A day that's there, and isn't this thing's. `before`: the sentence in front of it, which may be what says what "it" is. */
export function crossedDay(sentence: string, lines: readonly Line[], clock: Clock | undefined, before?: string, asked = ''): string | undefined {
  if (!clock || MIGHT.test(sentence) || /\b(?:not|isn[’']t|wasn[’']t|instead|rather|or|moved?|moving|goes|went)\b/i.test(sentence)) return undefined; const days = figuresIn(sentence).days.filter(isDay), d = days[0]; if (!d || days.some((x) => !sameDay(x, d, clock.today))) return undefined;
  const front = ` ${evened(sentence)} `.slice(0, d.i); if (!ITS_DAY.test(front) && front.trim()) return undefined; let about = wordsOf(front); if (!about.size && POINTS.test(sentence) && before) about = subjectOf(before);
  // (only by the words that were found at all: how it's put is its own)
  const dated = lines.filter((l) => l.days.some(isDay)), some = [...about].filter((w) => lines.some((l) => l.words.has(w))); const its = some.length ? dated.filter((l) => some.every((w) => l.words.has(w))) : !about.size && POINTS.test(sentence) && WHENS.test(asked) && !OTHER.test(asked) ? askedOf(asked, dated) : []; return its.length && !its.some((l) => isOn(l, d, clock.today)) ? d.put : undefined;
}

/* ---- what the question was about ---- */
/** Asked when one thing is, what one thing comes to, or whether it's then. What they might do, or could, is another matter. */
const WHENS = /\b(?:when(?:[’']s|[’']re| is| are| does| do| did| was| were)?|what (?:time|day|date)(?:[’']s| is| are| does| do| did| was)?)\b/i, MUCH = /\b(?:how much|what(?:[’']s| is| are| was| were) (?:my|the|our)|what (?:do|did|have|does)\b.*\b(?:spen[dt]|owe|pay|paid|cost|charge\w*))\b/i, IS_IT = /^\W*(?:is|are|was|were|does|do|did|has|have|isn[’']t|aren[’']t)\b/i;
const OTHER = /\b(?:free|leave|leaving|need|best|should|could|can|would|might|set off|good time|how long|how many|before|after|between|left|without|average|each|more|less|cheaper|dearer|difference|instead|next to|biggest|smallest|first|last|busiest|finish by)\b/i;
/** What a question's put with, and not what it's of. */
const PUT = new Set('start begin finish end book spend spent owe cost pay paid charge total price amount gett come arriv happen take run have much said say want quote bill did tell due get in'.split(' '));
const like = (a: string, b: string) => a === b || a.length > 4 && b.length > 4 && a.slice(0, 5) === b.slice(0, 5), hasWord = (l: Line, w: string) => [...l.words].some((x) => like(x, w));
/** The lines of the one thing they asked about, by every word of the question that says what it's of. None, when a word of it was never found: then there's no telling. */
function askedOf(asked: string, lines: readonly Line[]): Line[] {
  const all = [...wordsOf(asked)], here = all.filter((w) => lines.some((l) => hasWord(l, w))), of = here.filter((w) => !PUT.has(w)), found = of.length ? of : here;
  // (called something else than it's written as, it's still the only thing there is with a day to it)
  if (!found.length || all.some((w) => !here.includes(w) && !PUT.has(w))) { const own = lines.filter((l) => l.days.some(isDay) && l.words.size); return own.length === 1 && !own[0]!.by ? own : []; } return lines.filter((l) => found.every((w) => hasWord(l, w)));
}
const ENDS = /\b(?:finish\w*|ends?|over|till|until|shuts?|clos\w+|done|back|out by|last)\b/i, WHOLE = /\b(?:all in|in all|altogether|in total|total|together|all of it|everything|the lot)\b/i;
/** A title or a figure that's of what they asked about, without saying so: "Friday at ten", for the dentist. It's wrong when the lines of that very thing say otherwise. What was only said, by them or by Ask, is never what shows it. */
export function askedAway(piece: string, asked: string, lines: readonly Line[], o: { clock?: Clock; said?: ReadonlySet<string> }): string | undefined {
  const { figs, days } = figuresIn(piece), when = WHENS.test(asked), sure = IS_IT.test(asked), much = MUCH.test(asked), today = o.clock?.today, tell = (put: string, l: Line) => `“${put}” isn’t so: ${l.text.slice(0, 100)}`;
  const range = figs.filter((f) => f.is === 'time'), gap = /\bfree\b|\bgaps?\b|\bslots?\b/i.test(asked) && range.length === 2 && today ? { from: range[0]!.at!, to: range[1]!.at!, day: days.find(isDay) } : undefined;
  // (hours that are free are on one line, with their day)
  if (gap) { const its = lines.filter((l) => !l.by && /\bfree \d/i.test(l.text) && l.figs.filter((f) => f.is === 'time').length === 2 && (!gap.day || isOn(l, gap.day, today!))); if (its.length && !its.some((l) => { const [a, b] = l.figs.filter((f) => f.is === 'time').map((f) => timesIn(f)[0]!); return gap.from.some((x) => x >= a! - 5) && gap.to.some((x) => x <= (b! || 1440) + 5) && gap.from.some((x) => x >= a! - 5 && gap.to.some((y) => y > x && y <= (b! || 1440) + 5)); })) return tell(`${range[0]!.put} to ${range[1]!.put}`, its[0]!); }
  if (!when && !sure && !much || OTHER.test(asked) && !/\bwhat (?:did|have) i spen[dt]\b/i.test(asked) || /\b(?:not|no|isn[’']t|don[’']t|instead|rather|after(?! tomorrow)|before(?! yesterday))\b/i.test(piece) && !figs.some((f) => f.side)) return undefined;
  const its = askedOf(asked, lines); if (!its.length) return undefined; const named = [...wordsOf(piece)].filter((w) => lines.some((l) => hasWord(l, w))), q = [...wordsOf(asked)]; if (named.some((w) => !q.some((x) => like(x, w)))) return undefined;
  if (when && !range.length && figs.length === 1 && figs[0]!.is === 'num' && !figs[0]!.unit && figs[0]!.n > 0 && figs[0]!.n <= 12) range.push({ ...figs[0]!, is: 'time', at: [figs[0]!.n % 12 * 60, figs[0]!.n % 12 * 60 + 720] });
  const own = its.filter((l) => !l.by), said = (is: (f: Fig) => boolean) => [...o.said ?? [], asked].some((f) => figuresOf(f).figs.some(is));
  if (when || sure) {
    const x = range.length === 1 ? range[0]! : undefined, at = x && own.filter((l) => l.figs.some((f) => f.is === 'time')); if (x && at?.length) { const end = ENDS.test(asked) || ENDS.test(piece), on = (l: Line) => l.figs.filter((f) => f.is === 'time').slice(0, end ? 9 : 1).some((f) => timesIn(f).some((t) => timeFits(x, t))); if (!at.some(on) && !its.some((l) => l.by && l.figs.some((f) => f.is === 'time' && timesIn(f).some((t) => timeFits(x, t))))) return tell(x.put, at[0]!); }
    const some = days.filter(isDay), d = some[0], dated = own.filter((l) => l.days.some(isDay)); if (today && d && dated.length && some.every((y) => sameDay(y, d, today)) && !its.some((l) => isOn(l, d, today))) return tell(d.put, dated[0]!);
  }
  const sums = figs.filter((f) => f.is === 'money'), x = sums.length === 1 && figs.length === 1 && !sums[0]!.near ? sums[0]! : undefined; if (!x || !much && !sure) return undefined; const is = (f: Fig) => f.is === 'money' && f.n === x.n && f.unit === x.unit, paid = (own.some((l) => l.figs.some((f) => f.is === 'money')) ? own : its).filter((l) => l.figs.some((f) => f.is === 'money'));
  if (paid.length && !paid.some((l) => l.figs.some(is)) && (lines.some((l) => l.figs.some(is)) || said(is))) return tell(x.put, paid[0]!);
  // (all of it is what several amounts in somebody's letters come to, unless one of them says that it's the whole)
  if (WHOLE.test(asked) || WHOLE.test(piece)) { const by = paid.find((l) => l.by && l.figs.some(is))?.by, all = by ? lines.filter((l) => l.by === by && l.figs.some((f) => f.is === 'money')) : []; if (new Set(all.flatMap((l) => l.figs.filter((f) => f.is === 'money').map((f) => f.n))).size > 1 && !all.some((l) => l.figs.some(is) && WHOLE.test(l.text))) return `“${x.put}” isn’t all of it: ${all.find((l) => !l.figs.some(is))!.text.slice(0, 100)}. Add them up with work_out`; }
  return undefined;
}
/** How long they slept last night, which is a line of its own, and not what they usually do. */
const slept = (s: string, asked: string, lines: readonly Line[]): string | undefined => { if (!/\blast night\b/i.test(s) && !(/\bslept?\b|\bsleep\b/i.test(asked) && /\bslept\b|^[^a-z]*\d/i.test(evened(s))) || /\b(?:usual\w*|normal\w*|average|need|than|most nights)\b/i.test(s)) return undefined; const x = figuresIn(s).figs.filter((f) => f.is === 'long'), l = lines.find((y) => !y.by && /^last night\b/i.test(y.text) && y.figs.some((f) => f.is === 'long')), n = l?.figs.find((f) => f.is === 'long')!.n; return x.length === 1 && x[0]!.n >= 180 && l && Math.abs(x[0]!.n - n!) > (x[0]!.near ? 25 : 8) ? `“${x[0]!.put}” isn’t so: ${l.text.slice(0, 100)}` : undefined; };

/* ---- what has no figure in it ---- */
/** The part of the day it's said of, in minutes: all of it, when it isn't said. */
const partIn = (s: string): [number, number] => /\bmorning\b/i.test(s) ? [300, 720] : /\bafternoon\b/i.test(s) ? [720, 1080] : /\b(?:evening|tonight|night)\b/i.test(s) ? [1080, 1440] : [0, 1440];
/** Whether there's enough of it in that part of the day to matter. */
function within(l: Line, [from, to]: [number, number]): boolean { const t = l.figs.filter((f) => f.is === 'time').map((f) => timesIn(f)[0]!); if (!t.length) return from === 0 && to === 1440; const a = t[0]!, b = t[1] === undefined ? /\bfrom\b/i.test(l.text) ? 1440 : a + 60 : t[1] <= a ? 1440 : t[1], both = Math.min(b, to) - Math.max(a, from); return both > 30 || both * 2 > b - a; }
/** What yes or no would be saying, by what they asked: whether they're free, whether there's anything on, whether it'll rain. */
function meant(s: string, asked: string): 'free' | 'dry' | 'wet' | undefined {
  const m = /^\W*(yes|yep|yeah|no|nope)\b(?=\W*$|[,.:;]\s*(.*)$)/i.exec(s); if (!m || /\b(?:not|but|only|if|unless|mostly|except|apart|just|until|till|before|after|from|isn[’']t|aren[’']t|most)\b/i.test(m[2] ?? '')) return undefined; const yes = /^y/i.test(m[1]!);
  if (/\b(?:busy|anything|something|any plans|much on)\b/i.test(asked)) return /\brain/i.test(asked) ? undefined : yes ? undefined : 'free'; if (/\b(?:free|clear|empty)\b/i.test(asked)) return yes ? 'free' : undefined;
  if (/\b(?:stay|be|is it|keep) (?:\w+ )?dry\b/i.test(asked)) return yes ? 'dry' : 'wet'; return /\b(?:rain\w*|wet|umbrella|showers?)\b/i.test(asked) ? yes ? 'wet' : 'dry' : undefined;
}
const FREE = /\bnothing(?:[’']s| is)?(?: at all)? (?:on|booked|planned|in (?:the|your) diary)\b|(?:\byou[’']re|\bit[’']s|\bday[’']s|\b(?:you|day|it) (?:are|is|looks?)) (?:all |completely |totally |quite |wide |entirely )?(?:free|clear|empty|open)\b|\b(?:free|clear|empty) all day\b|\ball day (?:free|clear)\b|\bno plans\b|\b(?:a|the|your) (?:(?:whole )?day|morning|afternoon|evening)[’']s (?:all )?(?:free|clear|empty|yours)\b/i;
const DRY = /\b(?:dry|no rain|won[’']t rain|not (?:going to )?rain|without (?:any )?rain|rain[- ]free)\b/i, YES_ALL = /^\W*(?:yes|yep|it is|you are)?[, ]*all day\W*$/i;
/** Said of a part of it, or with something set aside: there's no telling whether that's so by the whole day. */
const PART = /\b(?:else|after|before|until|till|from|between|except|apart|but|other|hard|new|most|mostly|once|by|then|if|would|could|at first|for|while|when|during|start|early|late|later|yet|about|fixed|important|big|urgent)\b/i;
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
  const s = seen(sentence), asked = o.asked ?? '', today = o.clock?.today, yes = YES_ALL.test(s), means = meant(s, asked), part = partIn(partIn(s)[0] || partIn(s)[1] < 1440 ? s : means || yes || /^\W*(?:you|it|nothing|no)\b/i.test(s) && !figuresIn(s).days.length ? asked : ''), put = `“${s.slice(0, 80)}”`, times = figuresIn(s).figs.some((f) => f.is === 'time');
  if (today && !times && !PART.test(s.replace(/\b(?:after|for) all\b/gi, ''))) {
    const own = lines.filter((l) => !l.by && l.words.size && l.figs.some((f) => f.is === 'time' && !f.maybe)), on = (l: Line, d: When) => isOn(l, d, today) && within(l, part);
    if (FREE.test(s) || means === 'free' || yes && /\b(?:free|clear|anything on|busy)\b/i.test(asked)) { const d = dayOfIt(s, asked, own, today), it = d && own.find((l) => !NOT_ON.test(l.text) && on(l, d)); if (it) return `${put} isn’t so: there’s ${it.text.slice(0, 90)}`; }
    if (means === 'wet') { const dry = lines.filter((l) => !l.by && /^no rain in any hour\b/i.test(l.text)), d = dayOfIt(s, asked, dry, today), it = d && dry.find((l) => isOn(l, d, today)); if (it) return `${put} isn’t so: ${it.text.slice(0, 90)}`; }
    if (DRY.test(s) || means === 'dry' || yes && /\b(?:dry|rain)/i.test(asked)) { const wet = lines.filter((l) => !l.by && WET.test(l.text) && !/^no rain\b/i.test(l.text)), d = dayOfIt(s, asked, wet, today), it = d && wet.find((l) => on(l, d)); if (it) return `${put} isn’t so: ${it.text.slice(0, 90)}`; }
  }
  if (/\b(?:you[’']re|you are|it[’']s|running) (?:\w+ )?(?:behind|late|off track)\b/i.test(s) && /\b(?:on time|on track|ready|race|train\w*|behind|fit)\b/i.test(asked)) { const it = lines.find((l) => !l.by && /\byou[’']re on (?:time|track)\b/i.test(l.text)); if (it) return `${put} isn’t so: ${it.text.slice(0, 90)}`; } const how = slept(s, asked, lines); if (how) return how;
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
