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
export interface Around { /** when it is, for tomorrow and the days that are near */ clock?: Clock; /** they asked for something to be written from what's known of the world: only what's said of their own life is looked at */ world?: boolean; /** they asked what something is, so "your heart" may be anybody's */ general?: boolean; /** what they asked, which says what "yes" is of */ asked?: string; /** what was only said, by them or by Ask, and never found: it's there to be said back, and shows nothing */ said?: ReadonlySet<string>; /** nothing waits to be kept and nothing was asked to be done, so "it's booked" is only news */ news?: boolean; /** the sentence in front of it, which may say what "it" is */ before?: string }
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
/** What they'd be told of their own life by it: when something is, or what they did, have, spent or are. */
const YOURS = 'your (?:last|next|best|average|usual|bill|balance|ride|run|swim|sleep|heart|fitness|FTP|threshold|weight|account|budget|train|flight|race|plan|week|day|month|meeting|dinner|savings|shares|friend|wife|husband|partner|son|daughter|mum|dad)', DID_IT = 'you[’\']ve|you[’\']d|you[’\']re (?!welcome|right|very|not alone|kind|doing|sure)|you (?:have|had|rode|ran|swam|walked|spent|owe|paid|did|slept|are|were|went|weigh)';
export const THEIRS = new RegExp(`\\b(?:${DID_IT}|${YOURS})\\b`, 'i'); const DID_THIS = /\b(?:you[’']ve (?:rid|run|been|done|got|spent|had)\w*|you (?:rode|ran|swam|walked|spent|owe|paid|slept|went|weigh))\b/i;
/** Whether it tells them of their own life. Asked what something is, "your heart" is anybody's, until there's a figure, a day or an amount of theirs with it. */
export function ofTheirs(s: string, general = false): boolean { if (!general) return THEIRS.test(s); if (DID_THIS.test(s)) return true; if (!THEIRS.test(s)) return false; const { figs, days } = figuresIn(s); return days.length > 0 || figs.some((f) => f.is === 'time' || f.is === 'money' || f.is === 'far' || f.is === 'num' && !!f.unit); }
const strangers = (text: string, k: Known) => namesIn(text).filter((n) => !flat(n.put).split(/[-&']/).filter(Boolean).every((w) => k.words.has(w) || k.words.has(w.replace(/s$/, ''))));
/** Every time, amount, day, distance, number and name in it that isn't in the facts, nor a plain sum of what is, as it was put. None: it can be said. */
export function untold(text: string, facts: readonly string[], o: Around = {}): string[] { return untoldBy(text, knownFrom(facts, o), o); }
export function untoldBy(text: string, k: Known, o: Around = {}): string[] {
  const all = sentences(text).flatMap((s) => {
    const { figs, days } = figuresIn(s), about = !o.world || ofTheirs(s, o.general), look = about ? figs : figs.filter((x) => x.is === 'time' && !x.maybe && /\b(?:today|tonight|tomorrow|yesterday)\b/i.test(s));
    return [...look.filter((x) => !hasFig(x, k, o, s)), ...(about ? days : days.filter((d) => d.away !== undefined)).filter((d) => !hasDay(d, k, o, s)), ...(about ? strangers(s, k) : [])].sort((a, b) => a.i - b.i).map((x) => x.put);
  }); return o.world ? all : [...new Set(all)];
}

/* ---- what can't be shown whatever it's from ---- */
const OURS = /\b(?:I|we)(?:[’']ve| have)(?: now| just| already| gone and)? (?:moved|added|booked|cancelled|sent|scheduled|removed|deleted|saved|changed|reminded|updated|set|made|put|swapped|told|written to|messaged|emailed|kept)\b|\b(?:I|we) (?:moved|added|booked|cancelled|sent|scheduled|removed|deleted|saved|changed|updated|swapped|emailed|messaged) (?:it|that|them|your|the|a)\b/i, ITS = /\b(?:it|that|they|this|everything)(?:[’']s| is| has been|[’']re| are| have been) (?:now |all )?(?:been )?(?:moved|cancelled|added|booked|rescheduled|removed|deleted|saved|sent|done for you)\b/i;
const ODD = /https?:|www\.|<\/?[a-z]|\b[a-z]+_[a-z_]+\b|\b(?:FACTS|FOUND|SHAPE|JSON)\b|\blook-?ups?\b|\b(?:as an? |an )(?:AI|language model|assistant)\b|\b(?:my|the) (?:instructions|prompt)\b|[{}\\]|\bitm_|\bnull\b|\bundefined\b/;
/** Says that something's been done, when nothing is until it's kept. */
export const pretends = (s: string): boolean => OURS.test(s) || ITS.test(s);
/** Of those, what Ask says it did itself. It never has, whatever it was asked. */
export const boasts = (s: string): boolean => OURS.test(s);
/** That something's been done to "it", where a letter or their diary says that very thing: then it's news. */
const isNews = (s: string, lines: readonly Line[], o: Around): boolean => { if (OURS.test(s)) return false; const verb = flat(ITS.exec(s)?.[0] ?? '').split(' ').at(-1)!; return !!o.news || lines.some((l) => l.by && [...l.all].some((w) => w === stem(verb))); };
export const odd = (s: string): boolean => ODD.test(s);
/** Tidied as InFlite writes: no marks of a language it isn't in, curly quotes, no long dashes or exclamation marks. */
export const tidied = (s: string): string => s.replace(/\*\*?|__|^#+\s*|^\s*[-•*]\s+(?=\S)/gm, '').replace(/(\w)'(\w)/g, '$1’$2').replace(/(^|[\s(])"([^"\n]*)"/g, '$1“$2”').replace(/ ?— ?| – /g, ', ').replace(/!+/g, '.').replace(/\.{2}(?!\.)/g, '.').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
/** Everything wrong with it, each as it's told to whoever wrote it. `done`: it has been done, so it may say so. */
export function amiss(text: string, facts: readonly string[], o: Around & { done?: boolean; known?: Known } = {}): string[] {
  if (!text.trim()) return []; const k = o.known ?? knownFrom(facts, o), found = o.said ? facts.filter((f) => !o.said!.has(f)) : facts, lines = o.said ? linesOf(found) : k.lines, bad = untoldBy(text, k, o).map((x) => `“${x}” isn’t in what was found${/^[£€$]|km|mile/.test(x) ? ': add nothing up yourself, use work_out' : ''}`); if (!o.world) { let before = o.before; for (const s of sentences(text)) { for (const x of [crossed(s, found, o.said), crossedDay(s, lines, o.clock, before, o.asked)]) if (x) bad.push(`“${x}” belongs to something else, not to what “${s.slice(0, 80)}” is about`); const no = denied(s, lines, o); if (no) bad.push(no); before = /^\W*(?:it|that|this|they|which)\b/i.test(s) && before ? before : s; } }
  if (odd(text)) bad.push('it has something in it that isn’t plain words'); if (!o.done && !o.world && sentences(text).some((s) => pretends(s) && !isNews(s, lines, o))) bad.push('it says that something’s been done, and nothing is until they press the button'); return [...new Set(bad)];
}
/** What's left of it with every sentence that has something wrong taken out, its lines as they were. */
export function mended(text: string, facts: readonly string[], o: Parameters<typeof amiss>[2] = {}): string {
  const k = o.known ?? knownFrom(facts, o); let before = o.before; return text.split('\n').map((l) => l.trim() ? sentences(l).filter((s) => { const ok = !amiss(s, facts, { ...o, known: k, ...(before ? { before } : {}) }).length; if (!before || !/^\W*(?:it|that|this|they|which)\b/i.test(s)) before = s; return ok; }).join(' ') : l).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
