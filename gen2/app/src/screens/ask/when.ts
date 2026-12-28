// Days, times, lengths and repeats as someone says them, on their own clocks: "Saturday around seven", "a week on Friday",
// "half past six", "every other Tuesday". What it reads it takes out of the sentence, and what's left is `rest`. Pure.
// (Hive's own reader keeps the device's clocks and doesn't know "seven": this one is told the zone, and knows both.)
import type { ItemData } from '@inflite/contract';
import { HOUR, MIN, addDays, dayAt, instantOn, isDay, timeAt, weekday, weekdayName, dateName } from '../../parts/words.ts';

export interface Clock { now: number; zone: string; today: string }
export type Repeat = NonNullable<ItemData['event']['repeat']>;
export type Part = 'morning' | 'afternoon' | 'evening';
export interface When {
  day?: string; /** the last day, when it's a stretch of them */ to?: string; /** what a stretch was called: "next week" */ name?: string;
  time?: string; until?: string; part?: Part; /** how long, in minutes */ minutes?: number; /** an exact moment: "in 20 minutes" */ at?: string; repeat?: Repeat;
  /** morning or evening wasn't said, so it was worked out */ guessed?: boolean; /** why it can't be: said whole */ wrong?: string; /** something true that's worth saying */ note?: string;
  /** no day was said: it's the next time that hour comes round */ assumed?: boolean;
  rest: string;
}

const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], YEAR = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WD = `(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday|s)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)s?`, MO = `(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
const ONES: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, 'forty five': 45, fifty: 50, sixty: 60, ninety: 90, 'a couple of': 2 };
const N = `(\\d{1,4}(?:\\.\\d+)?|forty[- ]five|a couple of|${Object.keys(ONES).filter((k) => !/\s|-/.test(k)).sort((a, b) => b.length - a.length).join('|')})`, H = `(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)`;
const num = (s: string) => ONES[s.toLowerCase()] ?? Number(s), wd = (s: string) => WEEK.findIndex((d) => d.startsWith(s.toLowerCase().slice(0, 3))) + 1, mo = (s: string) => YEAR.findIndex((m) => m.startsWith(s.toLowerCase().slice(0, 3))) + 1;
const two = (n: number) => String(n).padStart(2, '0'), day3 = (y: number, m: number, d: number) => `${y}-${two(m)}-${two(d)}`;
const EVENING = /\b(?:dinner|supper|drinks?|part(?:y|ies)|film|cinema|theatre|concert|gig|pub|evening|tonight|night)\b/i, MORNING = /\b(?:breakfast|morning|sunrise)\b/i, AFTERNOON = /\b(?:lunch|afternoon|tea)\b/i;
/** A month from a day, or as near as that month has. */
export function addMonths(day: string, n: number): string { const [y, m, d] = day.split('-').map(Number) as [number, number, number], at = y * 12 + m - 1 + n, Y = Math.floor(at / 12), M = at % 12 + 1, last = new Date(Date.UTC(Y, M, 0)).getUTCDate(); return day3(Y, M, Math.min(d, last)); }
export const monthEnd = (day: string) => addDays(`${addMonths(`${day.slice(0, 7)}-01`, 1)}`, -1);
export const weekOf = (day: string) => addDays(day, 1 - weekday(day));

/** `past`: it's about what has happened, so a day without a year or a week is the last one. `asks`: a question, in which "Monday" on a Monday is today. */
export function readWhen(text: string, c: Clock, o: { past?: boolean; asks?: boolean } = {}): When {
  const w: When = { rest: '' }, { today } = c; let s = ` ${text.replace(/[’‘]/g, "'").replace(/\s+/g, ' ')} `;
  const eat = (re: string, then: (m: RegExpExecArray) => boolean | void): boolean => { const m = new RegExp(re, 'i').exec(s); if (!m || then(m) === false) return false; s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`; return true; };
  const span = (day: string, to: string, name: string) => { w.day = day; w.to = to; w.name = name; };
  /** A day of a month with no year: the next one there is, or the last. */
  const dated = (d: number, m: number, y?: number) => {
    if (y !== undefined) { const at = day3(y < 100 ? 2000 + y : y, m, d); if (isDay(at)) { w.day = at; return; } } else for (let i = 0; i < 9; i++) { const at = day3(Number(today.slice(0, 4)) + (o.past ? 1 - i : i - 1), m, d); if (isDay(at) && (o.past ? at <= today : at >= today)) { w.day = at; return; } }
    w.wrong = m >= 1 && m <= 12 ? `There’s no ${d} ${YEAR[m - 1]!.charAt(0).toUpperCase()}${YEAR[m - 1]!.slice(1)}${y === undefined ? '' : ` ${y < 100 ? 2000 + y : y}`}.` : `There’s no month ${m}.`;
  };
  const named = (n: number, how: string, extra: number) => {
    const ahead = (n - weekday(today) + 7) % 7;
    w.day = addDays(today, /^last|^past/.test(how) ? (ahead || 7) - 7 : how === 'next' ? 8 - weekday(today) + n - 1 : o.past && !how ? ahead ? ahead - 7 : 0 : (ahead || (o.asks || how ? 0 : 7)) + extra);
  };

  /* how often */
  const every = (r: Omit<Repeat, 'interval'> & { interval?: number }) => { w.repeat = { interval: 1, ...r } as Repeat; };
  void (eat(`\\b(?:every|each) (other |second |third |${N} )?${WD}(?:(?:,| and|, and) ${WD})?(?:(?: and|, and) ${WD})?(?= |$|[,.?!])`, (m) => { const on = [m[3], m[4], m[5]].filter((x): x is string => !!x).map(wd), n = !m[1] ? 1 : /other|second/i.test(m[1]) ? 2 : /third/i.test(m[1]) ? 3 : num(m[2]!); every({ every: 'week', interval: n, on: [...new Set(on)].sort((a, b) => a - b) }); let at = today; while (!on.includes(weekday(at))) at = addDays(at, 1); w.day = at; })
    || eat('\\b(?:every|each) weekday\\b|\\bon weekdays\\b', () => { every({ every: 'week', on: [1, 2, 3, 4, 5] }); w.day = weekday(today) > 5 ? addDays(today, 8 - weekday(today)) : today; })
    || eat('\\b(?:every|each) (morning|afternoon|evening|night)\\b', (m) => { every({ every: 'day' }); w.part = /night/i.test(m[1]!) ? 'evening' : m[1]!.toLowerCase() as Part; w.day = today; })
    || eat(`\\b(?:every|each) (other |second |${N} )?(day|week|month|year)s?\\b`, (m) => { every({ every: m[3]!.toLowerCase() as Repeat['every'], interval: !m[1] ? 1 : /other|second/i.test(m[1]) ? 2 : num(m[2]!) }); })
    || eat('\\b(daily|weekly|fortnightly|monthly|yearly|annually|every fortnight)\\b', (m) => { const x = m[1]!.toLowerCase(); every(/fortnight/.test(x) ? { every: 'week', interval: 2 } : { every: x === 'daily' ? 'day' : x === 'weekly' ? 'week' : x === 'monthly' ? 'month' : 'year' }); }));

  /* a while from now */
  void (eat('\\bin half an hour\\b', () => { w.at = new Date(c.now + HOUR / 2).toISOString(); })
    || eat(`\\bin (?:about )?${N} (min(?:ute)?|hour|hr)s?(?: and a half)?\\b`, (m) => { const each = /^m/i.test(m[2]!) ? MIN : HOUR; w.at = new Date(c.now + (num(m[1]!) + (/half$/i.test(m[0]) ? .5 : 0)) * each).toISOString(); })
    || eat(`\\b(?:in (?:about )?${N} (day|week|month|year)s?(?:'? time)?|${N} (day|week|month|year)s? from (?:now|today))\\b`, (m) => { const n = num(m[1] ?? m[3]!), of = (m[2] ?? m[4]!).toLowerCase(); w.day = of === 'day' ? addDays(today, Math.round(n)) : of === 'week' ? addDays(today, Math.round(7 * n)) : addMonths(today, Math.round(of === 'month' ? n : 12 * n)); })
    || eat('\\bin a fortnight(?:\'s time)?\\b', () => { w.day = addDays(today, 14); }) || eat(`\\b${N} (day|week|month|year)s? ago\\b`, (m) => { const n = num(m[1]!), of = m[2]!.toLowerCase(); w.day = of === 'day' ? addDays(today, -Math.round(n)) : of === 'week' ? addDays(today, -Math.round(7 * n)) : addMonths(today, -Math.round(of === 'month' ? n : 12 * n)); }));
  if (w.at) { w.day = dayAt(c.zone, w.at); w.time = timeAt(c.zone, w.at); }

  /* how long */
  void (eat('\\b(?:for )?(?:an|one|1) hour and a half\\b', () => { w.minutes = 90; }) || eat('\\b(?:for )?half an hour\\b|\\bhalf[- ]hour\\b', () => { w.minutes = 30; })
    || eat(`\\b(?:for )?${N}(?:[- ]?| and a half )h(?:ou)?rs?(?:,? (?:and )?${N} min(?:ute)?s?| and a half)?\\b`, (m) => { const n = num(m[1]!); if (!n || n > 24) return false; w.minutes = Math.round(n * 60 + (/half/i.test(m[0]) ? 30 : m[2] ? num(m[2]) : 0)); return; })
    || eat(`\\b(?:for )?${N}[- ]?min(?:ute)?s?\\b`, (m) => { const n = num(m[1]!); if (!n || n > 1440) return false; w.minutes = Math.round(n); return; }));

  /* which day */
  if (!w.day || w.repeat) void (eat('\\b(?:on )?(\\d{4})-(\\d\\d)-(\\d\\d)\\b', (m) => dated(Number(m[3]), Number(m[2]), Number(m[1])))
    || eat('\\b(?:on )?(?:the )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d\\d))?(?![\\d/])', (m) => dated(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined))
    || eat(`\\b(?:from )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)? ?(?:-|–|to|until) ?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MO}\\b(?:,? (\\d{4}))?`, (m) => { dated(Number(m[2]), mo(m[3]!), m[4] ? Number(m[4]) : undefined); const last = w.day; if (!last) return; dated(Number(m[1]), mo(m[3]!), Number(last.slice(0, 4))); if (w.day && w.day < last) w.to = last; })
    || eat(`\\b(?:on )?(?:${WD},? )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MO}\\b(?:,? (\\d{4}))?`, (m) => dated(Number(m[2]), mo(m[3]!), m[4] ? Number(m[4]) : undefined))
    || eat(`\\b(?:on )?(?:${WD},? )?${MO} (?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b(?![:.]\\d)(?:,? (\\d{4}))?`, (m) => dated(Number(m[3]), mo(m[2]!), m[4] ? Number(m[4]) : undefined))
    || eat("\\b(?:on |at )?christmas eve\\b", () => dated(24, 12)) || eat("\\b(?:on |at )?boxing day\\b", () => dated(26, 12)) || eat("\\b(?:on |at |for )?(?:christmas day|christmas|xmas)\\b", () => dated(25, 12)) || eat("\\b(?:on |at |for )?new year'?s eve\\b", () => dated(31, 12)) || eat("\\b(?:on |at |for )?new year'?s day\\b", () => dated(1, 1))
    || eat("\\bthe day after tomorrow\\b", () => { w.day = addDays(today, 2); }) || eat('\\bthe day before yesterday\\b', () => { w.day = addDays(today, -2); })
    || eat(`\\b(?:a week|one week|week) (?:on|from|after) (?:${WD}|today|tomorrow)\\b`, (m) => { if (m[1]) named(wd(m[1]), '', 7); else w.day = addDays(today, /tomorrow/i.test(m[0]) ? 8 : 7); })
    || eat(`\\b(?:on )?${WD} (?:week|fortnight)\\b`, (m) => named(wd(m[1]!), '', /fortnight/i.test(m[0]) ? 14 : 7)) || eat(`\\b(?:on )?(?:${WD} (this|next|last) week|(this|next|last) week,? (?:on )?${WD})\\b`, (m) => { const n = wd(m[1] ?? m[4]!), how = (m[2] ?? m[3]!).toLowerCase(); w.day = addDays(weekOf(today), n - 1 + (how === 'next' ? 7 : how === 'last' ? -7 : 0)); })
    || eat('\\b(?:over |at |on |for )?(this |next |last |the )?weekend\\b', (m) => { const how = (m[1] ?? '').trim().toLowerCase(), at = addDays(weekOf(today), 5 + (how === 'next' ? 7 : how === 'last' ? -7 : 0)); span(at, addDays(at, 1), how === 'next' ? 'next weekend' : how === 'last' ? 'last weekend' : 'this weekend'); })
    || eat('\\b(?:in |for |over )?(this|my|next|last|the (?:coming|rest of the)|the past) week\\b', (m) => { const how = m[1]!.toLowerCase(), at = addDays(weekOf(today), /next/.test(how) ? 7 : /last|past/.test(how) ? -7 : 0); span(at, addDays(at, 6), /next/.test(how) ? 'next week' : /last|past/.test(how) ? 'last week' : 'this week'); })
    || eat('\\b(?:by |at |before )?(?:the )?end of (?:the |this )?(week|month|year)\\b', (m) => { w.day = /week/i.test(m[1]!) ? addDays(weekOf(today), 4) : /month/i.test(m[1]!) ? monthEnd(today) : `${today.slice(0, 4)}-12-31`; })
    || eat('\\b(?:in |for )?(this|next|last) (month|year)\\b', (m) => { const how = m[1]!.toLowerCase(), n = how === 'next' ? 1 : how === 'last' ? -1 : 0, year = /year/i.test(m[2]!), at = year ? `${Number(today.slice(0, 4)) + n}-01-01` : addMonths(`${today.slice(0, 7)}-01`, n); span(at, year ? `${at.slice(0, 4)}-12-31` : monthEnd(at), `${how} ${m[2]!.toLowerCase()}`); })
    || eat(`\\b(?:in|during|for|this|next|last) ${MO}(?: (\\d{4}))?\\b(?! \\d)`, (m) => { const n = mo(m[1]!), y = Number(today.slice(0, 4)), here = Number(today.slice(5, 7)), at = day3(m[2] ? Number(m[2]) : o.past ? n <= here ? y : y - 1 : n >= here ? y : y + 1, n, 1); span(at, monthEnd(at), `in ${YEAR[n - 1]!.charAt(0).toUpperCase()}${YEAR[n - 1]!.slice(1)}`); })
    || eat(`\\b(?:(on|for|by|this|this coming|next|last|past) )?${WD}\\b(?!')`, (m) => { const how = (m[1] ?? '').toLowerCase(), word = m[2]!.toLowerCase(); if (/^(?:sat|sun|mon|wed)$/.test(word) && !how && !/^\s*(?:$|\d|at|morning|afternoon|evening|[,?])/i.test(s.slice(m.index + m[0].length))) return false; named(wd(word), /^(?:on|for|by)$/.test(how) ? '' : how, 0); return; })
    || eat('\\b(today|tonight|this (?:morning|afternoon|evening)|tomorrow|yesterday|last night)\\b', (m) => { const x = m[1]!.toLowerCase(); w.day = addDays(today, x === 'tomorrow' ? 1 : x === 'yesterday' || x === 'last night' ? -1 : 0); w.part = x === 'tonight' || x === 'last night' || /evening/.test(x) ? 'evening' : /morning/.test(x) ? 'morning' : /afternoon/.test(x) ? 'afternoon' : w.part; })
    || eat('\\b(?:on )?the (\\d{1,2})(?:st|nd|rd|th)\\b', (m) => { const d = Number(m[1]); if (!d || d > 31) { w.wrong = `There’s no ${m[1]}${/\d(\D+)$/.exec(m[0])?.[1] ?? ''} of any month.`; return; } if (w.repeat?.every === 'month') w.repeat = { ...w.repeat, day: d }; for (let i = 0; i < 4; i++) { const at = `${addMonths(`${today.slice(0, 7)}-01`, o.past ? -i : i).slice(0, 8)}${two(d)}`; if (isDay(at) && (o.past ? at <= today : at >= today)) { w.day = at; return; } } }));
  eat('\\b(?:in the |at |this )?(morning|afternoon|evening|night)\\b', (m) => { w.part ??= /night/i.test(m[1]!) ? 'evening' : m[1]!.toLowerCase() as Part; });

  /* what time */
  const lean = w.part ?? (EVENING.test(text) ? 'evening' : MORNING.test(text) ? 'morning' : AFTERNOON.test(text) ? 'afternoon' : undefined);
  const clock = (h: string, min: string | undefined, ap: string | undefined, like?: string): string | null => {
    let n = num(h); const m = Number(min ?? 0); if (n > 24 || m > 59 || (ap && (n > 12 || !n))) return null; ap = ap?.toLowerCase().replace(/\W/g, '') || like;
    if (ap) n = ap[0] === 'p' ? n % 12 + 12 : n % 12;
    else if (n && n <= 12 && !/^0\d$/.test(h)) { const was = n; n = lean === 'evening' ? n === 12 ? 0 : n + 12 : lean === 'morning' ? n % 12 : lean === 'afternoon' || n < 7 ? n % 12 + 12 : n; if (n >= 24) n -= 12; if (min === undefined || was < 10) w.guessed = true; }
    return `${two(n % 24)}:${two(m)}`;
  };
  const AP = "(a\\.?m\\b\\.?|p\\.?m\\b\\.?)", T = `(?:(\\d{1,2})[:.](\\d\\d)|${H}) ?${AP}?`;
  if (!w.time) {
    const range = (a: string | null, z: string | null) => { if (!a || !z) return false; w.time = a; w.until = z; return; };
    void (eat(`\\b(?:from |between |at )?${T}(?: ?(?:-|–) ?| (?:to|until|till|and) )${T}(?! ?(?:km|k\\b|miles?|people|%|£))`, (m) => { if (!m[2] && !m[4] && !m[6] && !m[8] && !/^\s*(?:from|between)/i.test(m[0])) return false; const end = clock(m[5] ?? m[7]!, m[6], m[8]), like = m[4] ?? m[8]; let a = clock(m[1] ?? m[3]!, m[2], m[4], !m[4] && m[8] ? m[8] : undefined); if (a && end && a > end && !m[4] && like) a = clock(m[1] ?? m[3]!, m[2], 'am'); return range(a, end); })
      || eat(`\\b(?:at |by |from |around |about |before |after |until )?(?:(half|quarter|twenty|ten|five|twenty[- ]five) (past|to)|(half)) ${H}(?: ?${AP})?(?![a-z\\d])`, (m) => { const h = num(m[4]!), n = m[3] ? 30 : { half: 30, quarter: 15, twenty: 20, ten: 10, five: 5 }[m[1]!.toLowerCase()] ?? 25, to = /to/i.test(m[2] ?? ''); const t = clock(String(to ? (h + 10) % 12 + 1 : h), two(to ? 60 - n : n), m[5]); if (!t) return false; w.time = t; if (!m[5]) w.guessed = true; return; })
      || eat('\\b(?:at |by |around |before |after )?(noon|midday|midnight)\\b', (m) => { w.time = /midnight/i.test(m[1]!) ? '00:00' : '12:00'; if (w.time === '00:00' && w.day && !w.to) w.day = addDays(w.day, 1); })
      || eat(`(?<![£$€\\d.])\\b(?:at |by |from |around |about |before |after |for )?(\\d{1,2})[:.](\\d\\d)(?! ?(?:km|k\\b|miles?|%|kg|litres?))(?: ?${AP})?(?!\\d)`, (m) => { const t = clock(m[1]!, m[2], m[3]); if (!t) { w.wrong = `${m[1]}:${m[2]} isn’t a time.`; return; } w.time = t; })
      || eat(`\\b(?:at |by |from |around |about |before |after )?(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) ?${AP}`, (m) => { const t = clock(m[1]!, undefined, m[2]); if (!t) { w.wrong = `There’s no ${m[1]} ${m[2]!.toLowerCase()}.`; return; } w.time = t; })
      || eat(`\\b(?:at |by |from |around |about |before |after )?${H} o'?clock\\b`, (m) => { const t = clock(m[1]!, undefined, undefined); if (t) w.time = t; return !!t; })
      || eat(`\\b(?:at|by|from|around|about|before|after) ${H}\\b(?! ?(?:km|k\\b|miles?|people|%|percent|pounds?|quid|days?|weeks?|months?|nights?|of|\\w+ (?:road|street|lane|avenue|close|drive|way))\\b)`, (m) => { const t = clock(m[1]!, undefined, undefined); if (!t) { w.wrong = `${m[1]} isn’t an hour.`; return; } w.time = t; })
      // ("Friday 3-4": with a day, two hours at the end are from one to the other)
      || (!!w.day && !w.to && eat(`(?<![£$€\\d.])\\b${H} ?(?:-|–|to|until|till) ?${H}(?=\\s*$)`, (m) => range(clock(m[1]!, undefined, undefined), clock(m[2]!, undefined, undefined))))
      || (!!w.day && !w.to && eat(`(?<!\\bfor )\\b${H}(?=\\s*$)`, (m) => { const t = clock(m[1]!, undefined, undefined); if (t) w.time = t; return !!t; })));
  }
  if (w.time && w.until && w.minutes === undefined) { const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); w.minutes = (at(w.until) - at(w.time) + 1440) % 1440; }
  // (an hour nobody said the half of, that has gone already today, is the other one)
  if (w.time && w.guessed && !w.part && !o.past && (w.day ?? today) === today && Date.parse(instantOn(c.zone, today, w.time)) <= c.now && w.time < '12:00') { const later = `${two(Number(w.time.slice(0, 2)) + 12)}${w.time.slice(2)}`; if (Date.parse(instantOn(c.zone, today, later)) > c.now) w.time = later; }
  if (w.time && !w.day && !w.repeat && !o.asks) w.assumed = true, w.day = Date.parse(instantOn(c.zone, today, w.time)) > c.now ? today : addDays(today, 1);
  // (the hour a clock change skips, or gives twice)
  if (w.time && w.day && !w.at && !w.to) { const at = instantOn(c.zone, w.day, w.time), on = `on ${weekdayName(w.day)} ${dateName(w.day, today)}`; if (timeAt(c.zone, at) !== w.time) w.wrong = `The clocks go forward that night, so there’s no ${w.time} ${on}.`; else if (timeAt(c.zone, Date.parse(at) + HOUR) === w.time) w.note = `The clocks go back that night, so ${w.time} comes twice ${on}. This is the first.`; }
  w.rest = tidy(s); return w;
}
/** What's left once the days and times are out: without the little words that led up to them. */
export function tidy(s: string): string {
  let t = s.replace(/\s+/g, ' ').replace(/\s+([,.?!;:])/g, '$1').trim();
  for (let was = ''; was !== t;) { was = t; t = t.replace(/^(?:[,.;:–-]+|and|then)\s+/i, '').replace(/^[,;:–-]+/, '').replace(/[\s,;:–-]+(?:on|at|for|by|from|in|around|about|the|and|then|to|until|this|before|after)$/i, '').replace(/[\s,;:–-]+$/, '').trim(); }
  return t.replace(/\b(on|at|for|by|from|in)\s+(?=(?:on|at|for|by|from|with|and)\b)/gi, '');
}
