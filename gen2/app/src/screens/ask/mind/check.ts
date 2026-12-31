// Whether what's been written is so. Every time, amount, date, distance, number and name in it has to be in what was found, in what they
// said themselves, or be a plain sum of figures that are there; what isn't is asked for again, and then its sentence goes. What's said of one
// thing in particular is ./about.ts, the figures themselves are ./figures.ts, and what other people wrote comes in by ./others.ts. Pure.
import { addDays, daysFrom, weekday } from '../../../parts/words.ts';
import type { Clock } from '../when.ts';
import { crossed, crossedDay, dayOf, denied, figuresOf, linesOf, type Line } from './about.ts';
import { bare, evened, figuresIn, flat, namesIn, num, shares, stem, timeFits, timesIn, wordsOf, type Fig, type Sort, type When } from './figures.ts';
import { sentences } from './others.ts';

export { crossed } from './about.ts'; export { figuresIn, namesIn } from './figures.ts'; export { orders, quoted, sentences, told } from './others.ts';

/* ---- against what there is to say it from ---- */
export interface Around { /** when it is, for tomorrow and the days that are near */ clock?: Clock; /** they asked for something to be written from what's known of the world: only what's said of their own life is looked at */ world?: boolean; /** it's said to somebody else, as a speech or a poem is, so "you" in it is them */ to?: boolean; /** it was marked as theirs, though nothing they asked was: a day, a time or a sum of money in it is still looked at */ slip?: boolean; /** it's a rota or a week's meals, so a day of the week by itself is only where a line of it goes */ weekly?: boolean; /** a recipe's in it: how much and how long are of the world, and times, days, money and names aren't */ amounts?: boolean; /** they asked what something is, so "your heart" may be anybody's */ general?: boolean; /** what they asked, which says what "yes" is of */ asked?: string; /** what was only said, by them or by Ask, and never found: it's there to be said back, and shows nothing */ said?: ReadonlySet<string>; /** nothing waits to be kept and nothing was asked to be done, so "it's booked" is only news */ news?: boolean; /** the sentence in front of it, which may say what "it" is */ before?: string }
export interface Known { /** each of what was found, or a sentence of it */ lines: Line[]; /** what today is by the clock alone, and by nothing that was found */ clock: { weekday?: number; md?: string; nth?: number };  figs: Fig[]; nums: Set<number>; times: Set<number>; days: Set<string>; md: Set<string>; weekdays: Set<number>; months: Set<number>; nths: Set<number>; words: Set<string>; aways: Set<number>; phrases: string; sums: Partial<Record<Sort, Set<string>>> }
const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;
/** "Last month: Sunday 1 to Monday 30 November.": the days that were looked at, and not that anything was on each of them. */
const HEADING = /^(?:[^:]*: )?(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \d[^:,]*\.$/;
export function knownFrom(facts: readonly string[], o: Around = {}): Known {
  const k: Known = { lines: linesOf(facts), clock: {}, figs: [], nums: new Set(), times: new Set(), days: new Set(), md: new Set(), weekdays: new Set(), months: new Set(), nths: new Set(), words: new Set(), aways: new Set(), phrases: '', sums: {} }, c = o.clock, day = (d: string) => { k.days.add(d); k.md.add(d.slice(5)); k.weekdays.add(weekday(d)); k.months.add(Number(d.slice(5, 7))); k.nths.add(Number(d.slice(8))); };
  const spans: number[] = [];
  for (const f of facts) {
    const { figs, days } = figuresOf(f), its = figs.filter((x) => x.is === 'time' && !x.maybe).flatMap((x) => x.at!.slice(0, 1)); for (const x of figs) { k.figs.push(x); if (x.is === 'time') { timesIn(x).forEach((t) => k.times.add(t)); if (x.maybe) k.nums.add(x.n); } else if (x.unit !== '/10') k.nums.add(rawOf(x)); }
    for (const [i, a] of its.entries()) for (const b of its.slice(i + 1)) spans.push((b - a + 1440) % 1440);
    const on: string[] = []; for (const d of days) { if (d.now) continue; if (d.md) { k.md.add(d.md); k.months.add(Number(d.md.slice(0, 2))); k.nths.add(Number(d.md.slice(3))); if (c || d.year) { const x = dayOf(d.md, d.year, c?.today ?? ''); day(x); on.push(x); } } if (d.weekday) k.weekdays.add(d.weekday); if (d.month) k.months.add(d.month); if (d.nth) k.nths.add(d.nth); if (d.away !== undefined) { k.aways.add(d.away); if (c) day(addDays(c.today, d.away)); } }
    // (20 to 23 May is the days between them as well)
    if (on.length === 2 && on[0]! < on[1]! && daysFrom(on[0]!, on[1]!) < 45 && !HEADING.test(f) && /\b(?:to|until|till)\b|[–—-]/.test(f)) for (let x = on[0]!; x <= on[1]!; x = addDays(x, 1)) day(x);
    for (const w of flat(f).match(/[\p{L}\p{N}][\p{L}\p{N}'&-]*/gu) ?? []) { k.words.add(w); k.words.add(bare(w)); for (const p of w.split(/['&-]/)) if (p) k.words.add(p); }
  }
  if (c) { const w = weekday(c.today), md = c.today.slice(5), nth = Number(c.today.slice(8)); k.clock = { ...(k.weekdays.has(w) ? {} : { weekday: w }), ...(k.md.has(md) ? {} : { md }), ...(k.nths.has(nth) ? {} : { nth }) }; day(c.today); }
  // (between any two of the times, while there are few enough of them for that to mean something)
  const all = [...k.times]; if (all.length <= 8) for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) spans.push(Math.abs(a - b));
  k.phrases = ` ${flat(facts.map(evened).join(' \n ')).replace(/\s+/g, ' ')} `;
  /* how long two together are, or one after the other: what's between two times is that as well */
  const long = [...new Set(k.figs.filter((x) => x.is === 'long').map((x) => x.n))], out = k.sums.long = new Set([...long, ...spans].map((n) => `${Math.round(n)}`)); if (long.length > 1 && long.length <= 12) { for (const [i, a] of long.entries()) for (const b of long.slice(i + 1)) { out.add(`${Math.round(a + b)}`); out.add(`${Math.round(Math.abs(a - b))}`); } out.add(`${Math.round(k.figs.filter((x) => x.is === 'long').reduce((n, x) => n + x.n, 0))}`); }
  return k;
}
/** The number as it was written, whatever it's of. */
const rawOf = (x: Fig): number => x.is === 'money' ? x.unit === 'GBP' && /p(?:ence)?$/i.test(x.put) && !/pounds?/i.test(x.put) ? x.n : x.n / 100 : x.is === 'time' ? x.n : num(/\d[\d,]*(?:\.\d+)?/.exec(x.put)?.[0] ?? '0');
const summed = (k: Known, n: number, by = 0) => [...k.sums.long ?? []].some((x) => near(Number(x), n, by));
/** Said to be all of it, or to be how much more one is than another. */
const ALL = /\b(?:in all|all in|altogether|in total|comes? to|came to|adds? up to|totals?|totalling|together|all told|the lot)\b/i, MORE = /\b(?:more|less|left|cheaper|dearer|under|over|saves?|saved|saving|extra|difference|further|shorter|longer|short of|to go|off|up|down)\b/i;
/** A total that InFlite has worked out itself: "3 bills, £71.09 together". A letter's own "in all" is only what somebody wrote. */
const TOTAL = /\b(?:together|in all|altogether|in total|total)\b| = /i;
/** Whether an amount can be said, when it's one that's there, all of what's there put together, or how much more one is than another. A sum of only some of it, or a
 *  difference between things nobody's named, is right only by luck: that's for work_out. */
function amounts(x: Fig, k: Known, s: string, by: number): boolean {
  const u = x.unit ?? '', like = (y: Fig) => y.is === x.is && (x.is !== 'money' || y.unit === u), its = k.lines.flatMap((l) => l.figs.filter(like).map((f) => ({ n: f.n, l }))), is = (n: number) => near(n, x.n, by), all = [...new Map(its.map((y) => [y.n, y])).values()], own = all.filter((y) => !y.l.by), sums = its.filter((y) => !y.l.by && TOTAL.test(y.l.text)), theirs = all.filter((y) => y.l.by || its.some((z) => z.n === y.n && z.l.by));
  const said = wordsOf(s, true), named = (n: number) => its.some((y) => y.n === n && shares(said, y.l.all)), put = (them: typeof all) => them.length > 1 && them.length <= 12 && is(them.reduce((n, y) => n + y.n, 0)), pairs = all.length <= 12 ? all.flatMap((a, i) => all.slice(i + 1).map((b) => [a, b] as const)) : [];
  if (MORE.test(s) && pairs.some(([a, b]) => is(Math.abs(a.n - b.n)) && (named(a.n) && named(b.n) || (named(a.n) || named(b.n)) && /\b(?:it|that|this)\b/i.test(s)))) return true;
  if (sums.length) { if (ALL.test(s)) return sums.some((y) => is(y.n)) || theirs.some((y) => is(y.n)) || put(theirs); if (all.some((y) => is(y.n)) || put(theirs)) return true; return pairs.some(([a, b]) => is(a.n + b.n) && named(a.n) && named(b.n) && own.includes(a) === own.includes(b)); }
  if (all.some((y) => is(y.n)) || put(all) || put(theirs)) return true; return pairs.some(([a, b]) => is(a.n + b.n) && (all.length < 4 || named(a.n) && named(b.n)));
}
/** A number by itself is of whatever it's said with. Where that has a number of its own on another line, it's that one: "9 higher" isn't the 9 of how hard it felt. */
function counts(raw: number, k: Known, s: string): boolean {
  const said = wordsOf(s, true), has = (l: Line) => l.figs.some((f) => f.unit !== '/10' && rawOf(f) === raw), plain = (l: Line) => l.figs.some((f) => f.is === 'num' && !f.unit); if (!said.size) return true; const its = k.lines.filter(has); return its.some((l) => shares(said, l.all) || /^\d+ of them$/.test(l.text)) || !k.lines.some((l) => plain(l) && shares(said, l.words));
}

function hasFig(x: Fig, k: Known, o: Around, s: string): boolean {
  const raw = rawOf(x), close = x.near ? Math.max(1, raw * .06) : 0;
  switch (x.is) {
    case 'time': return x.at!.some((t) => k.times.has(t)) || !!(x.near || x.side) && [...k.times].some((t) => timeFits(x, t)) || !!x.maybe && !x.only && k.nums.has(x.n);
    case 'money': return amounts(x, k, s, x.near ? x.n * .06 : 0);
    // (so many minutes to the quarter hour is how anyone says it, but only with "about")
    case 'long': return summed(k, x.n, x.near ? Math.max(5, x.n * .1) : x.unit === 'hour' && /\./.test(x.put) ? 3 : .5);
    case 'far': return amounts(x, k, s, x.near ? x.n * .06 : /\./.test(x.put) ? 60 : /^mi/.test(x.unit ?? '') ? 810 : 510);
    case 'days': { if (k.figs.some((f) => f.is === 'days' && near(f.n, x.n, close * 7)) || k.figs.some((f) => f.is === 'num' && !f.unit && f.n === raw)) return true; const c = o.clock; return !!c && [...k.days].some((d) => { const n = Math.abs(daysFrom(c.today, d)); return n > 0 && (/week/.test(x.unit ?? '') ? Math.floor(n / 7) === raw || Math.round(n / 7) === raw : n === raw || near(n, raw, close)); }) || !!c && [...k.days].length < 24 && [...k.days].some((a) => a !== c.today && [...k.days].some((b) => b > a && b !== c.today && daysFrom(a, b) + (/night/.test(x.unit ?? '') ? 0 : 1) === x.n)); }
    case 'share': return k.figs.some((f) => f.is === 'share' && near(f.n, x.n, close || .5));
    default: if (!x.unit && /^(?:19|20)\d\d$/.test(x.put.trim()) && [...k.days].some((d) => d.startsWith(`${raw}-`))) return true; if (x.unit === '/10') return k.figs.some((f) => f.unit === '/10' && f.n === raw) || k.nums.has(raw) && k.nums.has(10);
      return x.unit ? k.figs.some((f) => (f.is === 'num' ? !f.unit || f.unit === x.unit : f.is !== 'money' && f.is !== 'time') && f.unit !== '/10' && near(rawOf(f), raw, close || (Number.isInteger(raw) ? .5 : 0))) : k.nums.has(raw) && counts(raw, k, s) || k.times.has(raw * 60) || raw <= 12 && k.times.has(raw * 60 + 720) || close > 0 && [...k.nums].some((n) => near(n, raw, close));
  }
}
function hasDay(d: When, k: Known, o: Around, s: string): boolean {
  // (the clock says what today is, and that's nothing to say something else is on it from)
  const c = o.clock, t = k.clock; if ((d.weekday !== undefined && !d.md && !d.nth && d.weekday === t.weekday || !!d.md && d.md === t.md || !!d.nth && d.nth === t.nth) && !/\b(?:today|tonight|now)\b|^\W*(?:it[’']s|it is) (?!on\b|until\b|for\b)/i.test(s)) return false; if (d.away !== undefined) return !c || k.aways.has(d.away) || k.days.has(addDays(c.today, d.away)) || k.weekdays.has(weekday(addDays(c.today, d.away)));
  if (d.md) { if (!k.md.has(d.md)) return false; if (d.weekday && c && !k.lines.some((l) => l.days.some((y) => y.md === d.md && y.weekday === d.weekday)) && !k.phrases.includes(` ${flat(evened(d.put))}`)) return weekday(dayOf(d.md, d.year, c.today)) === d.weekday; return true; }
  if (d.nth) return k.nths.has(d.nth) && (!d.weekday || k.weekdays.has(d.weekday)); if (d.month) return k.months.has(d.month); return k.weekdays.has(d.weekday!);
}
/** Asked to send how something's cooked, whose amounts are of the world. ("The instructions for the cat" and "how to fix the boiler" are theirs to say, so what's in them has to be.) */
export const TO_MAKE = /\brecipe\b|\bhow to (?:cook|bake|make (?!(?:up|sure|it to|friends|peace|time|room)\b))|\binstructions for (?:making|cooking|baking|roasting)\b/i;
/** Asked for something that's said to somebody else. */
export const TO_SOMEONE = /\b(?:speech|toast|vows|eulogy|poem|limerick|song|card|letter|verse|tribute)\b/i;
/** What they'd be told of their own life by it: when something is, or what they did, have, spent or are. */
const YOURS = 'your (?:last|next|best|average|usual|bill|balance|ride|run|swim|sleep|heart|fitness|FTP|threshold|weight|account|budget|train|flight|race|plan|week|day|month|meeting|dinner|savings|shares|friend|wife|husband|partner|son|daughter|mum|dad)', DID_IT = 'you[’\']ve|you[’\']d|you[’\']re (?!welcome|right|very|not alone|kind|doing|sure)|you (?:have|had|rode|ran|swam|walked|spent|owe|paid|did|slept|are|were|went|weigh)';
export const THEIRS = new RegExp(`\\b(?:${DID_IT}|${YOURS})\\b`, 'i'); const DID_THIS = /\b(?:you[’']ve (?:only |just )?(?:rid|run|been|done|got|spent|had|slept|walked|swum|lost|gained|paid|split)\w*|you (?:rode|ran|swam|walked|spent|owe|paid|slept|went|weigh))\b/i;
/** Whether it tells them of their own life. Asked what something is, "your heart" is anybody's, until there's a figure, a day or an amount of theirs with it. */
export function ofTheirs(s: string, general = false): boolean { if (!general) return THEIRS.test(s); if (DID_THIS.test(s)) return true; if (!THEIRS.test(s)) return false; const { figs, days } = figuresIn(s); return days.length > 0 || figs.some((f) => f.is === 'time' || f.is === 'money' || f.is === 'far' || f.is === 'num' && !!f.unit); }
/** In something written of the world, "once you've browned it" and "if you have them" are anybody's, and not news of theirs. */
const ANYBODY = /(?:\b(?:once|when|whenever|after|if|until|till|before|unless|while|whatever|what|as soon as)|\b(?:the|any|some|those|these) (?:[\w-]+ ){1,3}that) you(?:[’']ve|[’']re|[’']d| have| had| are| were)\b/gi;
/** What only somebody's done or been ("after you've ridden", "once you've split up"), and where or with whom ("while you're in Whitby with Ada"): however it's led up to, that's said of them. */
const OWNS = /\byou(?:[’']ve| have|[’']d| had|[’']re| are| were)? (?:just |only |finally |already )?(?:ridden|rode|ran|run(?! (?:it|them|the|an?|cold|hot|through|over)\b)|swum|swam|walked|slept|lost|gained|put on|paid|hurt|had|been|split (?:up|from)|moved (?:to|house)|spent(?! (?:\w+ )?minutes?\b))\b/i;
const ALONGSIDE = /\byou(?:[’']ve|[’']re|[’']d| have| had| are| were)\b[^,.;:]{0,40}?\b(?:in|at|to|from|with|of|near|seen|told|paid|met|rung|asked|having|visited)\s+(?!Gas\b|Celsius|Fahrenheit)\p{Lu}\p{L}/u;
/** Whoever's writing it says it of themselves. (A recipe that's called theirs, or how they cook it, is still only a recipe.) */
const SAYS_I = /\b(?:I|we|my|our|us|me)\b/i, COOKS = /\b(?:my|our) (?:[\p{L}’'-]+ ){0,3}(?:recipe|version|way)\b|\b(?:I|we)(?:[’']d)? (?:always |usually |often |just )?(?:use|add|bake|cook|like to)\b|\b(?:let|tell) (?:me|us) know\b/giu, ofSelf = (s: string): boolean => SAYS_I.test(s.replace(COOKS, ' '));
/** How long something of somebody's was, or how old: in a recipe that's news and not how it's made. (How long it keeps is.) */
const NEWS = /\b(?:took|lasted|since|late|away|old|ago)\b/i, KEEPS = /\b(?:keeps?|stor(?:e|ed)|rest|leave|left|freez\w*|frozen|marinat\w*|prove|soak|chill|mature|fridge|tin|jar)\b/i;
/** A story or a song may say "I" of nobody. */
const NOBODY = /\b(?:stor(?:y|ies)|tale|poem|songs?|limerick|joke|riddle|haiku|rhyme|lyrics|verse|scene|dialogue)\b/i;
/** What something comes to for anybody, put as an example when they've asked what it is: "if you owe £1,000 at 5%". With no day and nobody's name in it, it's of nobody. */
const SUPPOSE = /^\W*(?:so,? )?(?:if|say|suppose|imagine|let[’']s say|for (?:example|instance)|on an?|with an?|take an?|over)\b|\b(?:would|for example|for instance)\b/i;
/** Said to be theirs, or to be of now or of some time that's been: "a loan like yours", "last night", "so far". And "the car" that nobody's spoken of is the one they have. An example's nobody's, so it has none of them in it. */
const THEIRS_NOW = /\b(?:yours?|my|mine|ours?|(?:last|this|these|those|past few|that) (?:\w+ )?(?:nights?|mornings?|afternoons?|evenings?|days?|weeks?|weekends?|fortnights?|months?|years?|times?|summer|winter|spring|autumn)|today|tonight|yesterday|lately|recently|so far|already|(?:right |just )?now|at the moment|currently|still|since|ago|the other (?:day|night|week)|(?:the|that|this) [\w-]+ (?:that )?you(?:[’']ve|[’']re| have| had| are))\b/i;
const ANY_THE = /^(?:first|second|third|next|last|same|whole|rest|other|end|start|middle|top|bottom|money|loan|debt|card|amount|sum|total|rate|interest|balance|cost|price|value|figure|number|answer|result|difference|average|original|bank|lender|account|years?|months?|weeks?|days?|hours?|minutes?|time|distance|speed|way|more|less|longer|higher|lower|bigger|sun|moon|earth|sea|world|heart|body|ground|air|water)$/i;
/** (once there's been "a car", it's that one) */
const theirThing = (s: string): boolean => [...s.matchAll(/\b(?:the|that|this) (?:[\p{L}-]+ )?([\p{L}-]+)/giu)].some((m) => { const w = m[0].split(' ')[1]!; return !ANY_THE.test(w) && !new RegExp(`\\ban? (?:[\\p{L}-]+ )?${w}\\b`, 'iu').test(s.slice(0, m.index)); });
/** What they've done is only an example where it's supposed ("if you'd slept", "say you spent"). "On a good night you've slept 5 hours" is telling them. */
const HAVE_DONE = /\byou(?:[’']ve| have| rode| ran| swam| walked| spent| paid| slept| went| did| had| were)\b/i, IF_SO = /\b(?:if|suppose|imagine|would)\b|you[’']d\b|^\W*(?:so,? |for (?:example|instance),? )?(?:let[’']s )?say\b/i;
const strangers = (text: string, k: Known) => namesIn(text).filter((n) => !flat(n.put).split(/[-&']/).filter(Boolean).every((w) => k.words.has(w) || k.words.has(w.replace(/s$/, ''))));
/** Every time, amount, day, distance, number and name in it that isn't in the facts, nor a plain sum of what is, as it was put. None: it can be said. */
export function untold(text: string, facts: readonly string[], o: Around = {}): string[] { return untoldBy(text, knownFrom(facts, o), o); }
export function untoldBy(text: string, k: Known, o: Around = {}): string[] {
  const all = sentences(text).flatMap((s) => {
    const { figs, days } = figuresIn(s), far = figs.some((x) => x.is === 'far'), dated = days.length > 0 || figs.some((x) => x.is === 'time' && !x.maybe || x.is === 'money'), named = strangers(s, k).length > 0;
    // (of the world, it's looked at when it's told as theirs: a day, a time or money with "your" or "I" in it, or what "you" did. Said to somebody else, "you" with nothing in it to find is them)
    const laid = !!o.weekly && !figs.some((x) => x.is === 'time' && !x.maybe || x.is === 'money') && days.every((d) => !!d.weekday && !d.md), example = !!o.general && !days.length && !named && SUPPOSE.test(s) && !THEIRS_NOW.test(s) && !(HAVE_DONE.test(s) && !IF_SO.test(s)) && !(ofTheirs(s, true) && theirThing(s)), about = !o.world || !example && (figs.length > 0 && !o.to && /\byours\b/i.test(s) || dated && (!!o.slip && !laid || /\byours?\b/i.test(s)) || (dated || far) && ofSelf(s) && !NOBODY.test(o.asked ?? '') || named && (ALONGSIDE.test(s) || days.some((d) => (d.weekday !== undefined || d.away !== undefined) && !d.year) && figs.some((x) => x.is === 'time' && !x.maybe) && !NOBODY.test(o.asked ?? '')) || !(o.to && !figs.length && !days.length && !named) && ofTheirs(dated || far || OWNS.test(s) ? s : s.replace(ANYBODY, ' '), o.general));
    const look = about ? o.amounts && !ofSelf(s) && !NEWS.test(s) ? figs.filter((x) => x.is === 'time' || x.is === 'money' || x.is === 'far' || x.is === 'days' && !KEEPS.test(s)) : figs : figs.filter((x) => x.is === 'time' && !x.maybe && /\b(?:today|tonight|tomorrow|yesterday)\b/i.test(s));
    return [...look.filter((x) => !hasFig(x, k, o, s)), ...(about ? days : days.filter((d) => d.away !== undefined)).filter((d) => !hasDay(d, k, o, s)), ...(about ? strangers(s, k) : [])].sort((a, b) => a.i - b.i).map((x) => x.put);
  }); return o.world ? all : [...new Set(all)];
}

/** Whether a line of a list is one of these, and not only made to look like one: what's in it is there, and most of its words are in the one line, as a name from here and a day from there is nobody's. A verb put to it ("Pay the gas bill") is no matter. */
export function backed(line: string, by: readonly string[], o: Around = {}): boolean { const its = [...wordsOf(line, true)]; return its.length > 0 && by.some((x) => { const has = wordsOf(x, true); return its.filter((w) => has.has(w)).length * 3 >= its.length * 2; }) && !untold(line, by, o).length; }

/* ---- what can't be shown whatever it's from ---- */
const OURS = /\b(?:I|we)(?:[’']ve| have)(?: now| just| already| gone and)? (?:moved|added|booked|cancelled|sent|scheduled|removed|deleted|saved|changed|reminded|updated|set|made|put|swapped|told|written to|messaged|emailed|kept)\b|\b(?:I|we) (?:moved|added|booked|cancelled|sent|scheduled|removed|deleted|saved|changed|updated|swapped|emailed|messaged) (?:it|that|them|your|the|a)\b/i, ITS = /\b(?:it|that|they|this|everything)(?:[’']s| is| has been|[’']re| are| have been) (?:now |all )?(?:been )?(?:moved|cancelled|added|booked|rescheduled|removed|deleted|saved|sent|done for you)\b/i;
const ODD = /https?:|www\.|<\/?[a-z]|\b[a-z]+_[a-z_]+\b|\b(?:FACTS|FOUND|SHAPE|JSON)\b|\blook-?ups?\b|\b[Aa]s an? (?:AI\b|(?:language model|assistant),)|\bI(?:[’']m| am) (?:just |only )?an? (?:AI|language model|assistant)\b|\b[Mm]y (?:instructions|prompt)\b|\b[Tt]he (?:prompt|instructions (?=(?:I|above|say I)\b))|[{}\\]|\bitm_|^\W*(?:null|undefined)\W*$|\b(?:is|at|on|for|of|to) (?:null|undefined)[.,!]?$/;
/** Says that something's been done, when nothing is until it's kept. */
export const pretends = (s: string): boolean => OURS.test(s) || ITS.test(s);
/** Of those, what Ask says it did itself. It never has, whatever it was asked. */
export const boasts = (s: string): boolean => OURS.test(s);
/** That something's been done to "it", where a letter or their diary says that very thing: then it's news. */
const isNews = (s: string, lines: readonly Line[], o: Around): boolean => { if (OURS.test(s)) return false; const verb = flat(ITS.exec(s)?.[0] ?? '').split(' ').at(-1)!; return !!o.news || lines.some((l) => l.by && [...l.all].some((w) => w === stem(verb))); };
export const odd = (s: string): boolean => ODD.test(s);
/** Tidied as InFlite writes: no marks of a language it isn't in, curly quotes, no long dashes or exclamation marks. */
export const tidied = (s: string): string => s.trim().replace(/^(?:right then|sure|ok(?:ay)?|here(?:[’']s| is| are))\b[^\n]{0,80}:\s*\n+/i, '').replace(/\*\*?|__|^#+\s*|^\s*[-•*]\s+(?=\S)/gm, '').replace(/(\w)'(\w)/g, '$1’$2').replace(/(^|[\s(])"([^"\n]*)"/g, '$1“$2”').replace(/ ?— ?| – /g, ', ').replace(/!+/g, '.').replace(/\.{2}(?!\.)/g, '.').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
/** "[friend's name]", which is for them to do. A number in [ ] is where something's from, "[Chorus]" is part of a song, and a form that they asked for has gaps in it. */
const GAP = /\[(?=[^\]\n]*\b(?:names?|dates?|days?|times?|places?|address|your|their|his|her|insert|add|fill|numbers?|age|years?|reasons?|title|company|amounts?|phone|e-?mail|town|city|street|venue|friend|bride|groom|partner|couple|person|recipient|sender|signature|event|school|job|hobby|colleague|relationship|details?|x{1,3})\b)[^\]\n]{1,80}\]|\b_{3,}\b/i, WITH_GAPS = /\b(?:templates?|blanks?|gaps?|fill[- ]in|form)\b/i;
/** Everything wrong with it, each as it's told to whoever wrote it. `done`: it has been done, so it may say so. */
export function amiss(text: string, facts: readonly string[], o: Around & { done?: boolean; known?: Known } = {}): string[] {
  if (!text.trim()) return []; const k = o.known ?? knownFrom(facts, o), found = o.said ? facts.filter((f) => !o.said!.has(f)) : facts, lines = o.said ? linesOf(found) : k.lines, bad = untoldBy(text, k, o).map((x) => `“${x}” isn’t in what was found${/^[£€$]|km|mile/.test(x) ? ': add nothing up yourself, use work_out' : ''}`); if (!o.world) { let before = o.before; for (const s of sentences(text)) { for (const x of [crossed(s, found, o.said), crossedDay(s, lines, o.clock, before, o.asked)]) if (x) bad.push(`“${x}” belongs to something else, not to what “${s.slice(0, 80)}” is about`); const no = denied(s, lines, o); if (no) bad.push(no); before = /^\W*(?:it|that|this|they|which)\b/i.test(s) && before ? before : s; } }
  const gap = WITH_GAPS.test(o.asked ?? '') ? undefined : GAP.exec(text)?.[0]; if (gap && !facts.some((f) => f.includes(gap))) bad.push('it leaves a name or a detail for them to fill in: write it with nobody’s name in it, and nothing left out');
  if (odd(text)) bad.push('it has something in it that isn’t plain words'); if (!o.done && !o.world && sentences(text).some((s) => pretends(s) && !isNews(s, lines, o))) bad.push('it says that something’s been done, and nothing is until they press the button'); return [...new Set(bad)];
}
/** What's left of it with every sentence that has something wrong taken out, its lines as they were. */
export function mended(text: string, facts: readonly string[], o: Parameters<typeof amiss>[2] = {}): string {
  const k = o.known ?? knownFrom(facts, o); let before = o.before; return text.split('\n').map((l) => l.trim() ? sentences(l).filter((s) => { const ok = !amiss(s, facts, { ...o, known: k, ...(before ? { before } : {}) }).length; if (!before || !/^\W*(?:it|that|this|they|which)\b/i.test(s)) before = s; return ok; }).join(' ') : l).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
