// A stretch of days, however it was put: "last month", "the past three weeks", "in November", "since March", "2025". InFlite works out which
// days those are, so that neither the model nor whoever reads its answer has to: "last month" is the calendar month before this one, and
// "last week" is from its Monday to its Sunday. Pure.
import { addDays, dateName, daysFrom, daysName, monthName, weekdayName } from '../../../parts/words.ts';
import { addMonths, monthEnd, readWhen, weekOf, type Clock } from '../when.ts';

/** Both ends are in it. */
export interface Stretch { from: string; to: string; /** as it's said: "last month" */ said: string }
const ONES: Record<string, number> = { a: 1, one: 1, two: 2, 'couple of': 2, 'a couple of': 2, three: 3, few: 3, 'a few': 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const N = `(\\d{1,3}|${Object.keys(ONES).sort((a, b) => b.length - a.length).join('|')})`, MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december', num = (s: string) => ONES[s.toLowerCase()] ?? Number(s);
const SEASON: Record<string, [number, number]> = { spring: [3, 5], summer: [6, 8], autumn: [9, 11], winter: [12, 2] };
const day = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}-01`;

/** Which days it is. Null when it isn't a stretch of them: a day by itself is for `dayIn`. `past`: what's been, so "in November" is the last one there was. */
export function stretchIn(text: string, c: Clock, past = false): Stretch | null {
  const t = ` ${text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()} `, { today } = c, y = Number(today.slice(0, 4)), is = (re: string) => new RegExp(re).exec(t), out = (from: string, to: string, said: string): Stretch => ({ from, to: past && to > today && from <= today ? today : to, said }); let m: RegExpExecArray | null;
  const back = (n: number, of: string) => of === 'day' ? addDays(today, 1 - n) : of === 'week' ? addDays(today, 1 - 7 * n) : of === 'fortnight' ? addDays(today, 1 - 14 * n) : addDays(addMonths(today, -(of === 'month' ? n : 12 * n)), 1);
  if ((m = is(`\\b(?:from )?(\\d{4}-\\d\\d-\\d\\d) (?:to|until|till|and|-) (\\d{4}-\\d\\d-\\d\\d)\\b`)) && m[1]! <= m[2]!) return out(m[1]!, m[2]!, daysName(m[1]!, m[2]!, today));
  if ((m = is('(?<![\\d-])(\\d{4})-(\\d\\d)(?!-?\\d)')) && Number(m[2]) >= 1 && Number(m[2]) <= 12) { const at = day(Number(m[1]), Number(m[2])); return out(at, monthEnd(at), `${monthName(at)} ${m[1]}`); }
  if ((m = is(`\\b(?:the |my |these |this )?(?:last|past|previous) ${N} (day|week|month|year)s\\b`)) && num(m[1]!)) return out(back(num(m[1]!), m[2]!), today, `the last ${m[1]!.replace(/^a /, '')} ${m[2]}s`);
  if ((m = is('\\b(?:in |over |during |for )?(?:the|this|these) (?:past|last) (week|month|year|fortnight)\\b'))) return out(back(1, m[1]!), today, `the last ${m[1]}`);
  if ((m = is('\\bthe (week|month|year) before last\\b'))) { const of = m[1]!, at = of === 'week' ? addDays(weekOf(today), -14) : of === 'month' ? addMonths(day(y, Number(today.slice(5, 7))), -2) : day(y - 2, 1); return out(at, of === 'week' ? addDays(at, 6) : of === 'month' ? monthEnd(at) : `${y - 2}-12-31`, `the ${of} before last`); }
  if ((m = is(`\\b${N} (week|month|year)s? ago\\b`)) && num(m[1]!)) { const n = num(m[1]!), of = m[2]!, at = of === 'week' ? weekOf(addDays(today, -7 * n)) : of === 'month' ? addMonths(day(y, Number(today.slice(5, 7))), -n) : weekOf(addMonths(today, -12 * n)); return out(at, of === 'month' ? monthEnd(at) : addDays(at, 6), of === 'year' ? `the week that was ${m[1]} ${of}${n === 1 ? '' : 's'} ago` : `${m[1]} ${of}${n === 1 ? '' : 's'} ago`); }
  if (past && (m = is('\\b(?:lately|recently)\\b'))) return out(back(4, 'week'), today, 'the last four weeks');
  if (is('\\bthis time last year\\b')) { const at = weekOf(addMonths(today, -12)); return out(at, addDays(at, 6), 'this time last year'); }
  if ((m = is('\\b(this|last) (spring|summer|autumn|winter)\\b|\\b(?:in|over|during) the (spring|summer|autumn|winter)\\b'))) {
    const name = m[2] ?? m[3]!, [a, b] = SEASON[name]!, of = (Y: number) => ({ from: day(Y, a), to: monthEnd(day(b < a ? Y + 1 : Y, b)) }); let at = of(y); if (at.from > today) at = of(y - 1); if (m[1] === 'last' && at.to >= today) at = of(Number(at.from.slice(0, 4)) - 1); if (!past && m[1] !== 'last' && at.to < today) at = of(Number(at.from.slice(0, 4)) + 1); return out(at.from, at.to, `${m[1] ?? 'in the'} ${name}`);
  }
  if ((m = is('\\b(?:over|at|during) (?:christmas|new year)\\b')) && past) { const Y = today >= `${y}-12-24` ? y : y - 1; return out(`${Y}-12-24`, `${Y + 1}-01-01`, 'over Christmas'); }
  if ((m = is('\\b(?:in|during|for|over|all of) ((?:19|20)\\d\\d)\\b|^\\s*((?:19|20)\\d\\d)\\s*[?.]?\\s*$'))) { const Y = m[1] ?? m[2]!; return out(`${Y}-01-01`, `${Y}-12-31`, `in ${Y}`); }
  if (past && (m = is(`\\bsince (?:the (?:start|beginning) of (?:the |this )?)?(.{3,30}?)\\s*(?:[?.,]|$)`))) { if (/^(?:week|month|year)$/.test(m[1]!)) return stretchIn(`this ${m[1]}`, c, true); const its = new RegExp(`^(?:${MONTHS})$`).test(m[1]!) ? `in ${m[1]}` : m[1]!, x = stretchIn(its, c, true)?.from ?? readWhen(its, c, { past: true, asks: true }).day; return x && x <= today ? out(x, today, `since ${m[1]!.replace(/^\p{L}/u, (l) => new RegExp(`^(?:${MONTHS}|mon|tue|wed|thu|fri|sat|sun|christmas)`).test(m![1]!) ? l.toUpperCase() : l)}`) : null; }
  if ((m = is('\\b(?:so far )?this (week|month|year)(?: so far)?\\b')) && past) { const at = m[1] === 'week' ? weekOf(today) : m[1] === 'month' ? day(y, Number(today.slice(5, 7))) : day(y, 1); return out(at, today, `this ${m[1]}`); }
  if ((m = is(`^\\s*(${MONTHS})(?: (\\d{4}))?\\s*[?.]?\\s*$`))) return stretchIn(`in ${m[1]}${m[2] ? ` ${m[2]}` : ''}`, c, past);
  // (everything else a day can be: "last week", "at the weekend", "in November", "3 to 9 May")
  const w = readWhen(text, c, { asks: true, ...(past ? { past: true } : {}) }); if (w.wrong || !w.day || !w.to || w.repeat || past && w.day > today) return null; return out(w.day, w.to, w.name ?? daysName(w.day, w.to, today));
}
/** What it was, whole, for whatever's thinking: "last month, which is Sunday 1 to Monday 30 November". */
export function stretchSaid(s: Stretch, today: string): string { const a = s.from.slice(0, 7) === s.to.slice(0, 7) ? `${weekdayName(s.from)} ${Number(s.from.slice(8))}` : `${weekdayName(s.from)} ${dateName(s.from, today)}`; return `${a} to ${weekdayName(s.to)} ${dateName(s.to, today)}`; }
/** The two ends a look-up was asked for. One that's a stretch by itself is both of them: "last month" isn't only its first day. */
export function endsIn(from: string, to: string, c: Clock, past: boolean, dayIn: (said: string, c: Clock, past?: boolean) => string | undefined): { from?: string; to?: string; /** it was said, and isn't a day or days that can be read */ unread?: true } {
  const a = from ? stretchIn(from, c, past) : null, b = to ? stretchIn(to, c, past) : null, x = a?.from ?? (from ? dayIn(from, c, past) : undefined), y = b?.to ?? (to ? dayIn(to, c, past) : a?.to); return { ...(x ? { from: x } : {}), ...(y ? { to: y } : {}), ...(from && !x ? { unread: true as const } : {}) };
}

/* ---- what they asked about ---- */
const WAS = /\b(?:did|didn[’']t|had|was|were|been|went|saw|seen|rode|ran|swam|done|(?:have|has|[’']ve) (?!(?:i|we|you) got\b))\b/i, AHEAD = /\b(?:will|going to|next|tomorrow|coming|should|shall|plan(?:ned|s)?|can|could|would)\b/i, ABOUT = /^\W*(?:(?:and|so|ok(?:ay)?|but) )?(?:what|how) about\b|^\W*and (?:the|last|in|this|over)\b/i;
/** The stretch of the past a question's about, and null when it isn't about one. What's asked straight after goes on from what was asked before it: "What about last week?" */
export function askedPast(asked: string, before: readonly { asked: string }[], c: Clock): Stretch | null {
  asked = asked.replace(/^\W*(?:can|could|would|will) you (?:please )?/i, ''); const last = before.at(-1)?.asked, on = ABOUT.test(asked) && !!last && (WAS.test(last) || DONE_THEN.test(last) || /\b(?:last|ago|spen[dt])\b/i.test(last)) && !AHEAD.test(last); if (AHEAD.test(asked.replace(/\b(?:the )?next\b(?= (?:to|door))/gi, '')) ) return null; const s = stretchIn(asked, c, true); // (one that's over can only be about what's been; one that goes on to today may be about the rest of it)
  return s && s.from <= c.today && daysFrom(s.from, s.to) >= 1 && (on || WAS.test(asked) || DONE_THEN.test(asked) || s.to < c.today && !/\b(?:in|during|for|over) (?!the last|the past|last)/i.test(asked)) ? s : null;
}
const LONG = 'days|weeks?|weekend|months?|years?|fortnight|spring|summer|autumn|winter', PUT = '(?:(?:\\d+|few|couple of|two|three|four|five|six|ten|twelve) )?', DO = 'did|didn[’\']t|was|were|been|went|saw|seen|rode|ridden|ran|swam|done|happened|(?:have|has|[’\']ve) (?:i|we)(?! got)';
/** They want to know what they did over a stretch that's been: "what did I do last month", "how many rides in May", "who did I see last week". What was spent, slept, written, said or agreed then is another look-up's. */
export const DONE_THEN = new RegExp(`^(?!.*\\b(?:my (?:training|fitness|form|plan)|spen[dt]|spending|paid|pay|cost|bills?|bought|owe|slept|sleep|heart|said|say|wrote|written|write|mail|emails?|letters?|agree\\w*|promis\\w+|decid\\w+|book\\w*|arrang\\w+|order\\w*|add(?:ed)?|sen[dt]|will|going to|should|shall|next|tomorrow)\\b)(?:(?=.*\\b(?:${DO}|do|see|rides?|runs?|swims?|times|far|climb(?:ed)?|busy|about|how|recap|sum up|look back|longest|highlights?)\\b).*(?:\\b(?:last|past|previous) ${PUT}(?:${LONG})\\b|\\b(?:week|month|year)s? (?:ago|before last)\\b|\\bthis time last year\\b)|(?=.*\\b(?:${DO})\\b|\\W*(?:(?:and|so) )?how (?:many|far|much|long|often)\\b).*(?:\\bthis (?:${LONG})\\b|\\b(?:in|at|during|over|since|all of|of) (?:the )?(?:${MONTHS}|christmas|spring|summer|autumn|winter|(?:19|20)\\d\\d)\\b|\\bsince (?:the start of |${'mon|tues|wednes|thurs|fri|satur|sun'})|\\bso far this\\b|\\b(?:lately|recently)\\b))`, 'i');
/** The stretch that an answer's days all have to be in: they asked what they did in it, or went on from asking that. */
export const doneThen = (asked: string, before: readonly { asked: string }[], c: Clock): Stretch | null => asksDone(asked, before) ? askedPast(asked, before, c) : null;
/** Whether that's what they want, by the words alone. "What about last week?" is about whatever was asked just before it. */
export function asksDone(asked: string, before: readonly { asked: string }[]): boolean { const last = before.at(-1)?.asked, on = goesOn(asked) && !!last; return on ? DONE_THEN.test(last) && !AHEAD.test(asked) : DONE_THEN.test(asked); }
/** It only makes sense with what was asked before it. */
export const goesOn = (asked: string): boolean => ABOUT.test(asked) && asked.trim().split(/\s+/).length < 9;
/** The words that only say when, taken out: what's left is what they want. */
export const withoutWhen = (s: string): string => s.replace(new RegExp(`\\b(?:(?:in|over|during|for|since|on|at) )?(?:the )?(?:last|past|this|previous|next)(?: ${N})? (?:day|week|weekend|month|year|fortnight|spring|summer|autumn|winter|night)s?\\b|\\b(?:in|over|during|since) (?:${MONTHS}|(?:19|20)\\d\\d|christmas|new year)(?: \\d{4})?\\b|\\b${N} (?:day|week|month|year)s? ago\\b|\\b(?:yesterday|today|recently|lately|so far|week|month|year)\\b`, 'gi'), ' ').replace(/\s+/g, ' ').trim();
