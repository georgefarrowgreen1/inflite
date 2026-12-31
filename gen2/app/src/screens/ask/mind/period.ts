// A stretch of days, however it was put: "last month", "the past three weeks", "in November", "the last week of May", "since March", "2025".
// InFlite works out which days those are, so that neither the model nor whoever reads its answer has to: "last month" is the calendar month
// before this one, and "last week" is from its Monday to its Sunday. Every one that's said is found, so a question about two of them
// ("more in November than in October?") is of both. Pure.
import { addDays, dateName, daysFrom, daysName, monthName, weekday, weekdayName } from '../../../parts/words.ts';
import { addMonths, monthEnd, readWhen, weekOf, type Clock } from '../when.ts';

/** Both ends are in it. */
export interface Stretch { from: string; to: string; /** as it's said: "last month" */ said: string; /** it only said where it starts, "since March", so it goes on to today */ open?: true; /** each of them, when more than one was named */ each?: Stretch[] }
/** One that was said, and where in the words. `day`: it's a day by itself. */
interface Said extends Stretch { at: number; end: number; day?: true }
const ONES: Record<string, number> = { a: 1, one: 1, two: 2, 'couple of': 2, 'a couple of': 2, three: 3, few: 3, 'a few': 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const N = `(\\d{1,3}|${Object.keys(ONES).sort((a, b) => b.length - a.length).join('|')})`, num = (s: string) => ONES[s] ?? Number(s);
const NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], M = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)', monthOf = (s: string) => NAMES.findIndex((n) => n.startsWith(s.slice(0, 3))) + 1;
const SEASON: Record<string, [number, number]> = { spring: [3, 5], summer: [6, 8], autumn: [9, 11], winter: [12, 2] }, SEA = '(spring|summer|autumn|winter)', Y = '((?:19|20)\\d\\d)', WD = '(mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?', NTH = '(\\d{1,2})(?:st|nd|rd|th)?', ORD: Record<string, number> = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, last: 0, final: 0 };
const day = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}-01`, year = (d: string) => Number(d.slice(0, 4)), first = (d: string) => `${d.slice(0, 7)}-01`, real = (d: string) => addDays(addDays(d, 1), -1) === d;
/** What comes before a month's name when it's a time and not somebody called June. */
const WHEN = '(?:(?:back )?(?:in|during|over|throughout|for|since|of|from|between|to|than|vs|versus|with|and|or|all|until|till|on)|early|late|mid)(?:-| )';
const cased = (s: string) => s.replace(new RegExp(`\\b(?:${M.slice(1, -1)}|mon|tues|wednes|thurs|fri|satur|sun|christmas|easter)(?:day)?\\b`, 'g'), (w) => w[0]!.toUpperCase() + w.slice(1));

/** The one that starts here, if one does. The longest way of putting it comes first: "the last week of November" isn't "the last week". */
function oneAt(t: string, i: number, c: Clock, past: boolean): Said | null {
  const { today } = c, y = year(today), rest = t.slice(i), is = (re: string) => new RegExp(`^(?:${re})(?![\\w-])`).exec(rest); let m: RegExpExecArray | null;
  const out = (n: number, from: string, to: string, said = rest.slice(0, n), more: Partial<Said> = {}): Said => ({ from, to, said: cased(said.trim()), at: i, end: i + n, ...more }), one = (n: number, d: string) => real(d) ? out(n, d, d, undefined, { day: true }) : null, back = (n: number, of: string) => of === 'day' ? addDays(today, 1 - n) : of === 'week' ? addDays(today, 1 - 7 * n) : of === 'fortnight' ? addDays(today, 1 - 14 * n) : addDays(addMonths(today, -(of === 'month' ? n : 12 * n)), 1), whole = (of: string, d: string): [string, string] => of === 'week' ? [weekOf(d), addDays(weekOf(d), 6)] : of === 'month' ? [first(d), monthEnd(d)] : [`${d.slice(0, 4)}-01-01`, `${d.slice(0, 4)}-12-31`];
  /** The year of something that comes round each year: the one that was said, or else the last there's been, or the next there is. */
  const round = (of: (Y: number) => [string, string], said: string | undefined, last?: boolean): [string, string] => { if (said) return of(/^\d/.test(said) ? Number(said) : /last/.test(said) ? y - 1 : y); if (last) { let Y = y; while (of(Y)[1] >= today) Y--; return of(Y); } let Y = past ? y + 1 : y - 1; if (past) while (of(Y)[0] > today) Y--; else while (of(Y)[1] < today) Y++; return of(Y); };
  const OF = `(?: of)?(?: ,)? (${Y}|this year|last year)`, month = (n: number) => (Y: number): [string, string] => [day(Y, n), monthEnd(day(Y, n))], season = (s: string) => (Y: number): [string, string] => { const [a, b] = SEASON[s]!; return [day(Y, a), monthEnd(day(b < a ? Y + 1 : Y, b))]; }, xmas = (Y: number): [string, string] => [`${Y}-12-24`, `${Y + 1}-01-01`];
  // days, as they're written
  if ((m = is('(\\d{4}-\\d\\d-\\d\\d)'))) return one(m[0].length, m[1]!); if ((m = is('(\\d{4})-(\\d\\d)')) && Number(m[2]) >= 1 && Number(m[2]) <= 12) { const [a, b] = month(Number(m[2]))(Number(m[1])); return out(m[0].length, a, b, `${monthName(a)} ${m[1]}`); }
  const dated = (d: number, mo: number, said?: string) => { const at = (Y: number) => `${day(Y, mo).slice(0, 8)}${String(d).padStart(2, '0')}`; if (said) return at(/^\d/.test(said) ? Number(said) : /last/.test(said) ? y - 1 : y); let Y = past ? y : y; if (past) { while (at(Y) > today || !real(at(Y))) Y--; } else while (at(Y) < today || !real(at(Y))) Y++; return at(Y); };
  if ((m = is(`(?:(?:the )?${WD},? )?(?:the )?${NTH}(?: of)? ${M}(?:${OF})?`)) && Number(m[2]) >= 1 && Number(m[2]) <= 31 && (m[4] || Number(m[2]) <= Number(monthEnd(day(2024, monthOf(m[3]!))).slice(8)))) return one(m[0].length, dated(Number(m[2]), monthOf(m[3]!), m[4])); if ((m = is(`${M} (?:the )?${NTH}(?:${OF})?`)) && Number(m[2]) >= 1 && Number(m[2]) <= Number(monthEnd(day(2024, monthOf(m[1]!))).slice(8))) return one(m[0].length, dated(Number(m[2]), monthOf(m[1]!), m[3]));
  if ((m = is(`(?:the )?${NTH} of (last|this) month`))) return one(m[0].length, `${addMonths(first(today), m[2] === 'last' ? -1 : 0).slice(0, 8)}${m[1]!.padStart(2, '0')}`);
  if ((m = is(`${WD} (?:of )?(last|this) week`)) || (m = is(`(last|this) week,? (?:on )?${WD}`))) { const its = /^(?:last|this)$/.test(m[1]!) ? [m[2]!, m[1]!] : [m[1]!, m[2]!], n = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'].indexOf(its[0]!.slice(0, 2)); return one(m[0].length, addDays(weekOf(today), n - (its[1] === 'last' ? 7 : 0))); }
  if ((m = is('the day before yesterday|yesterday|today'))) return one(m[0].length, addDays(today, m[0] === 'today' ? 0 : m[0] === 'yesterday' ? -1 : -2));
  // part of something longer
  if ((m = new RegExp(`^(?:the )?(?:very )?(first|1st|second|2nd|third|3rd|fourth|4th|last|final|start|beginning|end|middle|rest) ?(few days|days?|weekend|week|month|fortnight|half|couple of weeks)? (?:of|in) `).exec(rest)) && !(m[2] ? /^(?:start|beg|end|mid|rest)/.test(m[1]!) : !/^(?:start|beg|end|mid|rest)/.test(m[1]!))) {
    const its = oneAt(t, i + m[0].length, c, past) ?? (/^(?:the )?(?:week|month|year)\b/.test(t.slice(i + m[0].length)) ? oneAt(t.slice(0, i + m[0].length) + t.slice(i + m[0].length).replace(/^(?:the )?/, 'this '), i + m[0].length, c, past) : null); if (its && !its.day) {
      const long = daysFrom(its.from, its.to) + 1, n = its.end - i, of = m[2]?.replace(/^days$/, 'day') ?? (long > 60 ? 'month' : 'week'), at = m[1]!, k = /^(?:start|beg)/.test(at) ? 1 : at === 'end' ? 0 : ORD[at]; if (at === 'middle') return out(n, addDays(its.from, Math.floor(long / 3)), addDays(its.to, -Math.floor(long / 3))); if (at === 'rest') return out(n, its.from, its.to);
      if (of === 'day') return one(n, k === 0 ? its.to : addDays(its.from, k! - 1)); if (of === 'weekend') { let s = k === 0 ? addDays(its.to, -((weekday(its.to) + 1) % 7)) : addDays(its.from, (6 - weekday(its.from) + 7) % 7); if (k) s = addDays(s, 7 * (k - 1)); return out(n, s, addDays(s, 1)); }
      if (of === 'month') { const a = k === 0 ? first(its.to) : addMonths(first(its.from), k! - 1); return out(n, a, monthEnd(a)); } const size = of === 'fortnight' || of === 'couple of weeks' ? 14 : of === 'few days' ? 4 : of === 'half' ? Math.ceil(long / 2) : 7; return k === 0 ? out(n, addDays(its.to, 1 - size), its.to) : out(n, addDays(its.from, size * (k! - 1)), [addDays(its.from, size * k! - 1), its.to].sort()[0]!);
    }
  }
  // the days right before something, or after it: "the week before Christmas"
  if ((m = is('(?:the |a )?(day|week|weekend|fortnight|month) (before|after)'))) { const of = m[1]!, k = i + m[0].length + 1, its = oneAt(t, k, c, past) ?? (/^the /.test(t.slice(k)) ? oneAt(t, k + 4, c, past) : null); if (its) {
    const n = its.end - i, b = m[2] === 'before', e = b ? addDays(its.from, -1) : addDays(its.to, 1), long = of === 'week' ? 6 : of === 'fortnight' ? 13 : 0; if (of === 'day') return one(n, e); if (of === 'weekend') { const s = b ? addDays(lastWeekend(e), addDays(lastWeekend(e), 1) > e ? -7 : 0) : addDays(e, (6 - weekday(e) + 7) % 7); return out(n, s, addDays(s, 1)); }
    if (of === 'month') { const a = b ? addDays(addMonths(e, -1), 1) : e; return out(n, a, b ? e : addDays(addMonths(e, 1), -1)); } return b ? out(n, addDays(e, -long), e) : out(n, e, addDays(e, long)); } }
  // so many of them
  if ((m = is(`(?:the |my |these |this )?(?:last|past|previous) ${N} (day|week|weekend|month|year)s`)) && num(m[1]!) && !/^ of\b/.test(rest.slice(m[0].length))) return m[2] === 'weekend' ? out(m[0].length, addDays(weekOf(today), 5 - 7 * num(m[1]!)), today) : out(m[0].length, back(num(m[1]!), m[2]!), today, `the last ${m[1]!.replace(/^a /, '')} ${m[2]}s`);
  if ((m = is('(?:the|this|these) (?:past|last) (week|month|year|fortnight)|(?:last|past) (fortnight)')) && !/^ (?:of|in)\b/.test(rest.slice(m[0].length))) return out(m[0].length, back(1, m[1] ?? m[2]!), today, `the last ${m[1] ?? m[2]}`);
  if ((m = is('the (week|month|year|weekend) before last'))) { const of = m[1]!; if (of === 'weekend') { const s = addDays(lastWeekend(today, true), -7); return out(m[0].length, s, addDays(s, 1)); } const [a, b] = whole(of, of === 'week' ? addDays(today, -14) : addMonths(first(today), of === 'month' ? -2 : -24)); return out(m[0].length, a, b); }
  if ((m = is(`${N} (week|fortnight|month|year)s? ago`)) && num(m[1]!)) { const n = num(m[1]!), of = m[2]!, [a, b] = whole(of === 'month' ? 'month' : 'week', of === 'month' ? addMonths(first(today), -n) : of === 'year' ? addMonths(today, -12 * n) : addDays(today, -(of === 'fortnight' ? 14 : 7) * n)); return out(m[0].length, a, b, of === 'year' ? `the week that was ${m[0]}` : m[0]); }
  if (past && (m = is('lately|recently'))) return out(m[0].length, back(4, 'week'), today, 'the last four weeks'); if ((m = is('this time last year'))) { const [a, b] = whole('week', addMonths(today, -12)); return out(m[0].length, a, b); }
  // months, seasons and Christmas, each with its year or without
  if ((m = is(`last year (?:in|over|at|during) (?:the )?(?:${M}|${SEA}|(christmas|new year))`))) { const [a, b] = m[1] ? month(monthOf(m[1]))(y - 1) : m[2] ? season(m[2])(y - 1) : xmas(y - 1); return out(m[0].length, a, b); }
  const known = (n: number) => i === 0 && (!t.slice(n).replace(/[?.! ]/g, '') || new RegExp(`^ (?:and|or|to|until|till|-) ?(?:${NTH} )?${M}\\b`).test(t.slice(n))) || new RegExp(`(?:^|[^\\w])${WHEN}(?:the )?$`).test(t.slice(0, i));
  if ((m = is(`(last |this )?${M}(?:${OF})?`)) && (m[1] || m[3] || known(m[0].length)) && !(/^(?:may|march|mar|jan|sep|dec)$/.test(m[2]!) && !m[1] && !m[3] && /(?:and|or|with|to|for|from) $/.test(t.slice(0, i)) && !new RegExp(`${M} (?:and|or|to) $|(?:between|compared? with|compared? to) (?:${M} and )?$|from $`).test(t.slice(0, i)))) { if (!m[1] && !m[3] && /(?:\bwith|\bfor) $/.test(t.slice(0, i)) && !/compared? with $/.test(t.slice(0, i))) return null; const [a, b] = m[1] === 'this ' && !m[3] ? month(monthOf(m[2]!))(y) : round(month(monthOf(m[2]!)), m[3], m[1] === 'last '); return out(m[0].length, a, b, `${m[1] || m[3] ? '' : 'in '}${m[0]}`); }
  if ((m = is(`(?:the |(last |this ))?${SEA}(?:${OF})?`)) && (m[1] || m[3] || new RegExp(`${WHEN}$|^$`).test(t.slice(0, i)))) { const [a, b] = round(season(m[2]!), m[3], m[1] === 'last '); return out(m[0].length, a, b, `${m[1] || m[3] ? '' : 'in '}${m[0]}`); }
  if ((m = is(`(last |this )?(?:christmas|new year)(?!(?:'?s)? (?:eve|day|party|dinner|lunch|do|tree|card|present|jumper|shopping|market)\\w*)(?:${OF})?`)) && past) { const [a, b] = round(xmas, m[2], m[1] === 'last '); return out(m[0].length, a, b, `over ${m[0]}`); }
  if ((m = is(Y)) && (new RegExp(`${WHEN}$|^$`).test(t.slice(0, i)) && !/(?:with|for) $/.test(t.slice(0, i)))) return out(m[0].length, `${m[1]}-01-01`, `${m[1]}-12-31`, `in ${m[1]}`);
  // this one, and the last
  if (past && (m = is('(?:the |this |last )?weekend')) && !/\b(?:every|each|a|next|per) $/.test(t.slice(0, i)) && !/^ (?:of|before|after)\b/.test(rest.slice(m[0].length)) && (/^(?:the|this|last) /.test(m[0]) || /\b(?:at|over|on|since) $/.test(t.slice(0, i)))) { const s = lastWeekend(today, m[0] === 'last weekend'); return out(m[0].length, s, addDays(s, 1), m[0] === 'last weekend' ? m[0] : 'at the weekend'); }
  if ((m = is('(last|this|previous) (week|month|year)')) && !/^ (?:of|in)\b(?! (?:20|all|total))/.test(rest.slice(m[0].length)) || (m = is('(last) (week|month|year)'))  && !/^ of\b/.test(rest.slice(m[0].length))) { const [a, b] = whole(m[2]!, m[1] === 'this' ? today : m[2] === 'week' ? addDays(today, -7) : addMonths(first(today), m[2] === 'month' ? -1 : -12)); return out(m[0].length, a, b, m[0].replace('previous', 'last')); }
  return null;
}
/** The Saturday of the last weekend that's begun. `over`: it has to have ended, so that on a Sunday "last weekend" is the one before. */
function lastWeekend(today: string, over = false): string { const s = addDays(today, -((weekday(today) + 1) % 7)); return over && addDays(s, 1) >= today ? addDays(s, -7) : s; }

/** Every one in it, in order, with two ends joined where they were put as one: "from 28 October to 3 November", "between March and May". */
function saidIn(text: string, c: Clock, past: boolean): Said[] {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim(), { today } = c, all: Said[] = []; let i = 0;
  while (i < t.length) { if (i && /[\w-]/.test(t[i - 1]!) || !/\w/.test(t[i]!)) { i++; continue; } const x = oneAt(t, i, c, past); if (!x) { i++; continue; } all.push(x); i = x.end; }
  // "3 to 9 May", "from the 3rd to the 9th of May": the first has only its number
  const lone = new RegExp(`(?:${WD} )?(?:the )?${NTH} ?(?:to|until|till|and|-) ?(?:the )?$`); for (const x of all) if (x.day) { const m = lone.exec(t.slice(0, x.at)), d = m && `${x.from.slice(0, 8)}${m[2]!.padStart(2, '0')}`; if (m && d && real(d) && d < x.from) { x.from = d; x.at = m.index; x.said = daysName(d, x.to, today); delete x.day; } }
  // ("before Christmas" isn't Christmas)
  const out: Said[] = []; for (const x of all.filter((x) => !past || x.day || !/\bbefore (?:the )?$/.test(t.slice(0, x.at)))) {
    const l = out.at(-1), gap = l && t.slice(l.end, x.at), between = l && /\b(?:between|from)(?: the)? $/.test(t.slice(0, l.at)); if (l && gap && (/^ ?(?:to|until|till|up to|through(?: to)?|-) ?(?:the )?$/.test(gap) && !/\bcompared?\b/.test(t.slice(0, l.at)) || between && /^ and (?:the )?$/.test(gap))) {
      // (without years they're the last, or the next, there were: the first of them is never after the second)
      let from = l.from; while (from > x.to) from = addMonths(from, -12); const at = !past && x.to < l.from ? { from: l.from, to: addMonths(x.to, 12) } : { from, to: x.to }; out[out.length - 1] = { ...at, said: at.from.endsWith('-01') && at.to === monthEnd(at.to) ? cased(`${t.slice(l.at, l.end)} to ${t.slice(x.at, x.end)}`) : daysName(at.from, at.to, today), at: l.at, end: x.end }; continue;
    } out.push(x);
  }
  // since then: from its first day to today
  return out.map((x) => { const m = /\b(?:ever )?since (?:(?:the )?(?:start|beginning) of |about |around )?(?:the )?$/.exec(t.slice(0, x.at)); return m && past && x.from <= today ? { ...x, day: undefined, to: today, open: true as const, said: `since ${x.said.replace(/^(?:in|over|at) /, '')}`, at: m.index } : x; }).map((x) => past && x.to > today && x.from <= today ? { ...x, to: today } : x).map(({ day: d, ...x }) => d ? { ...x, day: d } : x);
}
const plain = ({ from, to, said, open, each }: Stretch): Stretch => ({ from, to, said, ...(open ? { open } : {}), ...(each ? { each } : {}) });
/** Which days it is. Null when it isn't a stretch of them: a day by itself is for `dayIn`. `past`: what's been, so "in November" is the last one there was. Where two are named, it's from the first of them to the last. */
export function stretchIn(text: string, c: Clock, past = false): Stretch | null {
  if (past && /\bsince (?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(text)) { const d = readWhen(text.replace(/^.*\bsince\b/i, ''), c, { past: true, asks: true }).day; if (d && d < c.today) return { from: d, to: c.today, said: `since ${weekdayName(d)}`, open: true }; }
  if (past && /\bsince (?:the )?(?:start|beginning) of the (?:week|month|year)\b/i.test(text)) { const x = stretchIn(text.replace(/^.*\bsince (?:the )?(?:start|beginning) of the/i, 'this'), c, true); return x && { ...x, open: true }; }
  const all = saidIn(text, c, past), long = all.filter((x) => !x.day); if (all.length) { if (!long.length) return null; if (long.length === 1) return plain(long[0]!); const s = [...long].sort((a, b) => a.from < b.from ? -1 : 1), to = long.map((x) => x.to).sort().at(-1)!; return { from: s[0]!.from, to, said: long.map((x) => x.said).join(' and '), each: long.map(plain) }; }
  // (anything else that a few days can be: "next week", "the weekend")
  const w = readWhen(text, c, { asks: true, ...(past ? { past: true } : {}) }); if (w.wrong || !w.day || !w.to || w.repeat || past && w.day > c.today) return null; return { from: w.day, to: past && w.to > c.today ? c.today : w.to, said: w.name ?? daysName(w.day, w.to, c.today) };
}
/** What it was, whole, for whatever's thinking: "Sunday 1 to Monday 30 November". */
export function stretchSaid(s: Stretch, today: string): string { if (s.from === s.to) return `${weekdayName(s.from)} ${dateName(s.from, today)}`; const a = s.from.slice(0, 7) === s.to.slice(0, 7) ? `${weekdayName(s.from)} ${Number(s.from.slice(8))}` : `${weekdayName(s.from)} ${dateName(s.from, today)}`; return `${a} to ${weekdayName(s.to)} ${dateName(s.to, today)}`; }
type DayIn = (said: string, c: Clock, past?: boolean) => string | undefined;
/** The two ends a look-up was asked for. One that's a stretch by itself is both of them, in either place: "last month" isn't only its first day. */
export function endsIn(from: string, to: string, c: Clock, past: boolean, dayIn: DayIn): { from?: string; to?: string; /** it was said, and isn't a day or days that can be read */ unread?: true } {
  const a = from ? stretchIn(from, c, past) : null, b = to ? stretchIn(to, c, past) : null, x = a?.from ?? (from ? dayIn(from, c, past) : b?.from), y = b?.to ?? (to ? dayIn(to, c, past) : a?.to); return { ...(x ? { from: x } : {}), ...(y ? { to: y } : {}), ...(from && !x ? { unread: true as const } : {}) };
}
/** The days to look at: what the model gave, when that's part of what they asked about, and otherwise what they asked about. It's what they said that's meant, and never a date that it worked out wrong for itself. Null when neither says. */
export function settled(from: string, to: string, theirs: Stretch | null, c: Clock, dayIn: DayIn): Stretch | null {
  const x = endsIn(from, to, c, true, dayIn), a = x.from, b = x.to ?? (from ? a : undefined), own = a && b && a <= b ? { from: a, to: b, said: (to ? null : stretchIn(from, c, true)?.said) ?? '' } : null; if (!theirs) return own; if (!own || own.from < theirs.from || own.to > theirs.to && own.from >= theirs.from || own.to > theirs.to) return theirs;
  const its = [theirs, ...theirs.each ?? []].find((s) => s.from === own.from && s.to === own.to); if (its) return its; const starts = !to && own.from === own.to && theirs.each?.find((s) => s.from === own.from); if (starts) return starts; if (theirs.open && !to && own.from === own.to) return { ...theirs, from: own.from }; return theirs.each ? own : own.from === theirs.from && (theirs.open || own.from === own.to) ? theirs : own;
}

/* ---- what they asked about ---- */
/** Somebody asking to be told isn't somebody planning to: "Can I see what I did last month?" */
const asking = (s: string): string => s.replace(/[’‘]/g, "'").replace(/^\W*(?:(?:hi|hey|ok(?:ay)?|so|and|but|please|sorry|actually|right)\b[\s,]*)+(?=\w+ )/i, (m) => /\b(?:and)\b/i.test(m) ? m : '').replace(/^\W*(?:(?:can|could|would|will) (?:you|i|we)|i(?: can't|'d like to| want to| need to| don't))\b(?: please)?(?: (?:tell|show|give|remind|let|see|know|remember|recall|find out|have a look at|look at|get|hear))+(?: me| us)?(?= (?:what|how|who|where|when|which|if|whether|a|the|my|every|all|about)\b)/i, '').replace(/^\W*(?:do you know|tell me|show me|remind me(?: of)?)\b/i, '').replace(/\b(?:with|and|see|saw|did|for|to) (?:Will|May|April|June)\b/g, 'with someone').replace(/\bas planned\b|\b(?:the )?next (?=to|door)/gi, '').trim();
const VERB = "did|didn't|was|wasn't|were|weren't|had|hadn't|been|went|gone|saw|seen|rode|ridden|ran|swam|swum|walked|cycled|climbed|trained|did i|done|happened|got up to|spent|paid|(?:have|has|'ve) (?!(?:i|we|you) (?:got|any|a|an|on|the|to)\\b)", WAS = new RegExp(`\\b(?:${VERB})(?:\\b|(?<=t))`, 'i');
const AHEAD = /\b(?:going to|gonna|next|tomorrow|coming|should|shall|plan(?:s|ning)?|can|can't|could|would|'ll)\b/i, WILL = /\bwill\b/, NOW = /\b(?:is|are|am|do|does|have (?:i|we) got|'s (?:on|there)|got)\b|\b(?:i|we)'(?:m|re)\b|\bhow's\b|\bwhat's\b/i, ABOUT = /^\W*(?:(?:and|so|ok(?:ay)?|but) )?(?:what|how) about\b|^\W*(?:and|or) (?:the|last|in|this|over|at|for|before|between|since)\b|^\W*(?:the|last) (?:week|month|year|weekend)(?: before)?(?: that| last)?\W*$/i;
const ahead = (s: string) => AHEAD.test(s) || WILL.test(s);
/** It only makes sense with what was asked before it. */
export const goesOn = (asked: string): boolean => ABOUT.test(asked) && asked.trim().split(/\s+/).length < 9;
/** What was spent, slept, written, said or agreed then is another look-up's, and so's what somebody else did, or something of theirs. */
const OTHERS = /\b(?:my (?:training|fitness|form|plan|weight|ftp)|spen[dt]|spending|paid|pay|cost|costs|bills?|bought|owe|earn\w*|slept|sleep|heart|pulse|hrv|weigh\w*|weather|rain\w*|temperature|windy?|sunny|said|say|ask(?:ed)?|told|tell|repl(?:y|ied)|wrote|written|write|mail|emails?|letters?|notes?|messages?|agree\w*|promis\w+|decid\w+|book\w*|arrang\w+|order\w*|cancel\w*|add(?:ed)?|sen[dt]|put (?:in|on|down)|put .{1,20} (?:in|on|down) (?:my|the|our)|draft\w*|mov(?:e|ed))\b/i;
const THEY = /\b(?:did|didn't|was|were|has|have|had) (?!i\b|we\b|my\b|our\b|it\b|that\b|there\b|the (?:last|past|previous|week|month|year|summer|winter|spring|autumn)|last\b|this\b|on\b|in\b|at\b|over\b|a\b|an\b|any|most|more|less|best|longest|not\b|been|done|busy|quiet|happen|january|february|march|april|may|june|july|august|september|october|november|december|christmas)[a-z']+/i, OF_MINE = /\b(?:i|we|my|our|me|us)\b/i;
const WANTS = /\b(?:rides?|riding|runs?|running|swims?|swimming|walks?|sessions?|times|how (?:far|many|much|long|often)|busy|about|recap|sum(?:mary| up)|look(?:ing)? back|longest|highlights?|review)\b/i, SOME: Clock = { today: '2026-07-15', zone: 'Europe/London', now: Date.parse('2026-07-15T11:00:00Z') } as Clock;
/** They're telling it something, and not asking: "I've been ill this week". */
const TOLD = /^\W*(?:remember|i|i've|i'd|i'm|we|we've|we're)\b|^\W*my (?:[\w-]+ ){1,3}(?:hurts?|is|was|has|aches?|felt|feels|came)\b/i;
/** What's still to be done, and what somebody has: neither's been. */
const STILL = /\b(?:to (?:be|get|have)|needs?|want|be|get|getting)\b(?: [\w']+){0,3} done\b|\b(?:not|haven't(?: i| we)?|still)\b(?: [\w']+){0,2} done\b/i, HAVING = /\bha(?:s|ve) (?:got )?(?:an?|any|to)\b|\b(?:has|have) \w+ got\b/i;
/** With no word of having done it, this week is what's on, unless it's plainly to be added up. */
const SOON = /\bthis (?:week|weekend|month|year)\b|\b(?:at|over) the weekend\b/i, SUMS = /^\W*(?:how (?:many|far|much|often)|recap|sum|review|look back|highlights)\b|\bso far\b/i;
/** They want to know what they did over a stretch that's been: "what did I do last month", "how many rides in May", "who did I see last week". */
export function asksDone(asked: string, before: readonly { asked: string }[]): boolean {
  const last = before.at(-1)?.asked; if (last && goesOn(asked)) return !ahead(asking(asked)) && !OTHERS.test(asked) && !/\bthis weekend\b/i.test(asked) && asksDone(last, before.slice(0, -1)); const s = asking(asked); if (TOLD.test(s) || (STILL.test(s) || HAVING.test(s)) && !/\bdid(?:n't)?\b/i.test(s) || ahead(s) || OTHERS.test(s) || THEY.test(s) && !OF_MINE.test(s.replace(THEY, ''))) return false;
  const verb = WAS.test(s);
  // (how long till something is counted from today, and what was planned for this week goes on to the end of it)
  if (!verb && /\b(?:until|till)\b/i.test(s) && !/\b(?:from|between)\b/i.test(s) || /\b(?:planned|supposed|meant|booked)\b/i.test(s) && SOON.test(s)) return false; return (verb || !NOW.test(s) && WANTS.test(s) && (!SOON.test(s) || SUMS.test(s))) && !!stretchIn(s, SOME, true) && (verb || !/^\W*(?:make|write|plan|add|put|book|find|remind|set|move|do|give|build)\b/i.test(s));
}
/** The stretch of the past a question's about, and null when it isn't about one. What's asked straight after goes on from what was asked before it: "What about last week?" */
export function askedPast(asked: string, before: readonly { asked: string }[], c: Clock): Stretch | null {
  const s = asking(asked), last = before.at(-1)?.asked, on = !!last && goesOn(asked) && !ahead(asking(last)); if (ahead(s)) return null;
  // ("and the week before?" is of what was just asked about)
  const m = on && /\bthe (week|month|year|weekend) before(?! last)\b|\bbefore that\b/i.exec(s); if (m) { const of = askedPast(last, before.slice(0, -1), c); return of && earlier(of, m[1]?.toLowerCase()); }
  let x = stretchIn(s, c, true); if (x && !x.open && !x.each && x.to < c.today) {
    // (since something that was then: "since my race in May")
    const after = /\bsince\b(.*)$/i.exec(s)?.[1]; if (after && stretchIn(after, c, true)?.from === x.from) x = { ...x, to: c.today, said: `since ${x.said.replace(/^(?:in|over|at) /, '')}`, open: true };
    // (it's only what now is held against: "more than last month?")
    else if (/\b(?:than|as (?:far|much|many|often|long|well|hard|fast|busy)(?: \w+)? as|compared (?:to|with)|vs|versus|against)(?: (?:i|we|it|that)(?: (?:did|was|were|had|rode|ran))?)?(?: (?:in|over|at|on))?(?: the)? $/i.test(s.slice(0, Math.max(0, s.toLowerCase().indexOf(x.said.toLowerCase().replace(/^(?:in|over|at) /, '')))))) { const next = addDays(x.to, 1), now = ['this week', 'this month', 'this year'].map((w) => stretchIn(w, c, true)!).find((y) => y.from === next) ?? { from: next, to: c.today, said: 'since then' }; x = { from: x.from, to: c.today, said: `${x.said} and ${now.said}`, each: [plain(x), plain(now)] }; }
  }
  if (!x || x.from > c.today || x.from === x.to && x.from !== c.today) return null; return on && (WAS.test(asking(last)) || askedPast(last, before.slice(0, -1), c)) || WAS.test(s) || asksDone(asked, []) || x.to < c.today && !NOW.test(s) && /\b(?:last|past|previous|ago)\b/i.test(s) ? x : null;
}
/** The one just before it, of the same kind: the month before a month. */
export function earlier(s: Stretch, of?: string): Stretch {
  const month = s.from.endsWith('-01') && s.to === monthEnd(s.from), whole = s.from.endsWith('-01-01') && s.to.endsWith('-12-31'), long = daysFrom(s.from, s.to) + 1, kind = of ?? (month ? 'month' : whole ? 'year' : long === 7 ? 'week' : long === 2 && weekday(s.from) === 6 ? 'weekend' : ''), said = kind ? `the ${kind} before that` : `the ${long} days before that`;
  if (kind === 'month') { const a = addMonths(first(s.from), -1); return { from: a, to: monthEnd(a), said }; } if (kind === 'year') { const y = year(s.from) - 1; return { from: `${y}-01-01`, to: `${y}-12-31`, said }; } if (kind === 'weekend' || kind === 'week' && long !== 7) { const a = addDays(kind === 'week' ? weekOf(s.from) : lastWeekend(s.from), -7); return { from: a, to: addDays(a, kind === 'week' ? 6 : 1), said }; } return { from: addDays(s.from, -long), to: addDays(s.from, -1), said };
}
/** The stretch that an answer's days all have to be in: they asked what they did in it, or went on from asking that. */
export const doneThen = (asked: string, before: readonly { asked: string }[], c: Clock): Stretch | null => asksDone(asked, before) ? askedPast(asked, before, c) : null;
/** The words that only say when, taken out: what's left is what they want. */
export const withoutWhen = (s: string): string => s.replace(new RegExp(`\\b(?:(?:in|over|during|for|since|on|at|from|between) )?(?:the )?(?:(?:first|second|third|last) (?:week|weekend|half) of )?(?:last|past|this|previous|next)(?: ${N})? (?:day|week|weekend|month|year|fortnight|spring|summer|autumn|winter|night)s?\\b|\\b(?:in|over|during|since|from|between|last|this) (?:${M}|(?:19|20)\\d\\d|christmas|new year)(?:(?: (?:and|to|until) )${M})?(?: \\d{4}| (?:this|last) year)?\\b|\\b(?:at|over|on) the weekend\\b|\\b${N} (?:day|week|fortnight|month|year)s? ago\\b|\\b(?:yesterday|today|recently|lately|so far|week|month|year)\\b`, 'gi'), ' ').replace(/\s+/g, ' ').trim();
