// The figures, days and names in something somebody's written, however it's put: "half seven", "a hundred and twenty pounds", "20 to 23 May".
// Pure. ./check.ts holds them against what was found.
import { seen } from './others.ts';

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const UNIT = '(?:hours?|hrs?|minutes?|mins?|seconds?|secs?|days?|nights?|weeks?|months?|years?|km|kilometres?|miles?|metres?|pounds?|quid|per ?cent|percent|%|o[’\']clock|[ap]\\.?m\\b)';
/** "Twenty-five" as 25, "a hundred and twenty" as 120. "One" is mostly somebody or something, so it's only a number where it could be nothing else. */
function figured(s: string): string {
  const one = '(?:' + [...WORDS.slice(2), ...TENS.flatMap((t) => [`${t}[- ](?:${WORDS.slice(1, 10).join('|')})`, t])].sort((a, b) => b.length - a.length).join('|') + ')', of = (w: string) => { const [a, b] = w.toLowerCase().split(/[- ]/), n = WORDS.indexOf(a!); return n >= 0 ? n : (TENS.indexOf(a!) + 2) * 10 + (b ? WORDS.indexOf(b) : 0); };
  return s
    .replace(new RegExp(`(?<!-)\\bone(?=[- ](?:and a half )?${UNIT}| o[’']clock)`, 'gi'), '1').replace(/\b(at|by|until|till|before|after|from|past|to) one(?=[,.?!;]|$| (?:and|or|but|on|to|today|tomorrow|this)\b)/gi, '$1 1')
    .replace(new RegExp(`\\b(?:a|one|(${one})) hundred(?: and (${one}|one)\\b)?`, 'gi'), (_, h?: string, r?: string) => String((h ? of(h) : 1) * 100 + (r ? r.toLowerCase() === 'one' ? 1 : of(r) : 0))).replace(new RegExp(`\\b(?:a|one|(${one})) thousand\\b`, 'gi'), (_, h?: string) => String((h ? of(h) : 1) * 1000)).replace(/\ba dozen\b/gi, '12')
    .replace(new RegExp(`\\b${one}\\b`, 'gi'), (w) => String(of(w)))
    .replace(/\b(\d+) and a half(?= )/gi, '$1.5').replace(/\b(?:three|3) quarters of an hour\b/gi, '45 minutes').replace(/\b(?:a )?quarter of an hour\b/gi, '15 minutes').replace(/\b(?:an|1) hour and a half\b/gi, '90 minutes').replace(/\b(?:an|1) hour and a quarter\b/gi, '75 minutes').replace(/\bhalf an hour\b/gi, '30 minutes').replace(/\ban hour\b/gi, '1 hour');
}
export const evened = (s: string) => figured(seen(s).replace(/(\d)½/g, '$1.5').replace(/½/g, '0.5').replace(/[’‘]/g, "'").replace(/\u2212/g, '-').replace(/(\d)\s?[–—]\s?(?=\d)/g, '$1 to ').replace(/\u00a0/g, ' '));

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], MONTH = '(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)', DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], WEEKDAY = '(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tues?|Wed|Thurs?|Fri|Sat|Sun)';
const monthOf = (w: string) => MONTHS.indexOf(w.slice(0, 3).toLowerCase()) + 1, two = (n: number) => String(n).padStart(2, '0'); export const num = (s: string) => Number(s.replace(/,(?=\d{3})/g, '').replace(/,$/, ''));
export type Sort = 'time' | 'money' | 'long' | 'far' | 'days' | 'share' | 'num';
/** A figure: when it is, in minutes after midnight (either, where it doesn't say which half of the day), or how much, in pence, minutes, metres or days. */
export interface Fig { is: Sort; n: number; /** a time's, all it could be */ at?: number[]; unit?: string; put: string; i: number; /** "about", "nearly" */ near?: boolean; /** a time's: "just after" it, or "just before" */ side?: 1 | -1; /** a bare number after "at": it may only be a number */ maybe?: boolean; /** and after "at", "by", "from" or "until", with nothing counted after it, it's a time and nothing else */ only?: boolean; /** written as InFlite writes a time, which is by the whole day: its first is what it is, and the other half of the day is only how somebody might mean it */ whole?: boolean }
export interface When { put: string; i: number; /** MM-DD */ md?: string; year?: number; weekday?: number; month?: number; nth?: number; away?: number; /** "today", "tonight", "this evening": it's now, by the clock and by nothing that was found */ now?: true; /** "this Tuesday" is the next there is, and no other */ this?: true }
const NEAR = /\b(?:about|around|nearly|almost|roughly|over|under|just over|just under|more than|less than|some|up to|at least|close to|getting on for)\s*$/i;
const JUST = /\b(?:just|soon|shortly|not long|a bit|a little) (after|past|gone|before)\s*$/i;
/** Whether something that's at `t` could be said so: to the minute, or near it where that's how it's put, and on the side of it that's said. */
export const timeFits = (x: Fig, t: number): boolean => x.at!.some((a) => { const on = (((t - a) % 1440) + 1440) % 1440, by = Math.min(on, 1440 - on); return by === 0 || !!x.near && by <= 10 || x.side === 1 && on <= 10 || x.side === -1 && 1440 - on <= 10; });
const COUNTED: Record<string, [Sort, number, string?]> = { hour: ['long', 60], hr: ['long', 60], h: ['long', 60], minute: ['long', 1], min: ['long', 1], day: ['days', 1], night: ['days', 1], week: ['days', 7], km: ['far', 1000], kilometre: ['far', 1000], mile: ['far', 1609.344], mi: ['far', 1609.344] };

/** Every figure and every day in it. What one pattern has taken is blanked, so that nothing's read twice: 16 May isn't a 16 as well. */
export function figuresIn(text: string): { figs: Fig[]; days: When[]; rest: string } {
  let s = ` ${evened(text)} `; const figs: Fig[] = [], days: When[] = [];
  const take = (r: RegExp, go: (m: RegExpMatchArray & { index: number }) => boolean | void) => { for (const m of [...s.matchAll(r)] as (RegExpMatchArray & { index: number })[]) if (go(m) !== false) s = s.slice(0, m.index) + '\u0001'.repeat(m[0].length) + s.slice(m.index + m[0].length); };
  const fig = (is: Sort, n: number, m: { index: number; 0: string }, more: Partial<Fig> = {}) => { figs.push({ is, n, put: m[0].trim().replace(/[.,]+$/, ''), i: m.index, ...(NEAR.test(s.slice(Math.max(0, m.index - 24), m.index)) ? { near: true } : {}), ...more }); }, time = (at: number[], m: { index: number; 0: string }, more: Partial<Fig> = {}) => { const just = JUST.exec(`${s.slice(Math.max(0, m.index - 24), m.index)}${/^(?:after|before|past|gone)(?= )/i.exec(m[0])?.[0] ?? ''}`)?.[1]?.toLowerCase(); fig('time', at[0]!, m, { at, ...(just ? { side: just === 'before' ? -1 as const : 1 as const } : {}), ...more }); };
  /* days */
  take(/\b(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d)[\d:.]*(?:Z|[+-]\d\d:?\d\d)?)?/g, (m) => { days.push({ put: m[0], i: m.index, md: `${m[2]}-${m[3]}`, year: Number(m[1]) }); if (m[4]) time([Number(m[4]) * 60 + Number(m[5])], m); });
  take(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d\d)\b/g, (m) => { days.push({ put: m[0], i: m.index, md: `${two(Number(m[2]))}-${two(Number(m[1]))}`, year: Number(m[3]!.length === 2 ? `20${m[3]}` : m[3]) }); });
  take(/\b(?:New Year's (Eve|Day)|Christmas (Eve|Day)|(Boxing) Day)\b/g, (m) => { days.push({ put: m[0], i: m.index, md: m[1] ? m[1] === 'Eve' ? '12-31' : '01-01' : m[3] ? '12-26' : m[2] === 'Eve' ? '12-24' : '12-25' }); });
  const NTH = '(?<!\\d[:.])(\\d{1,2})(?:st|nd|rd|th)?', LEAD = `(?:\\b${WEEKDAY},? (?:the )?)?`;
  take(new RegExp(`${LEAD}\\b${NTH} (?:to|and|or|until|till) ${LEAD}${NTH}(?: of)? ${MONTH}\\b(?:,? (\\d{4}))?`, 'gi'), (m) => { const mo = monthOf(m[5]!); if (!m[5]!.match(/^\p{Lu}/u)) return false; for (const [w, d] of [[m[1], m[2]], [m[3], m[4]]]) days.push({ put: `${d} ${m[5]}`, i: m.index, md: `${two(mo)}-${two(Number(d))}`, ...(m[6] ? { year: Number(m[6]) } : {}), ...(w ? { weekday: DAYS.indexOf(w.slice(0, 3).toLowerCase()) + 1 } : {}) }); });
  take(new RegExp(`${LEAD}\\b${NTH}(?: of)? ${MONTH}\\b(?:,? (\\d{4}))?`, 'gi'), (m) => { if (!/^\p{Lu}/u.test(m[3]!) || Number(m[2]) > 31) return false; days.push({ put: m[0].trim(), i: m.index, md: `${two(monthOf(m[3]!))}-${two(Number(m[2]))}`, ...(m[4] ? { year: Number(m[4]) } : {}), ...(m[1] ? { weekday: DAYS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1 } : {}) }); });
  take(new RegExp(`${LEAD}\\b${MONTH} (?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:|\\.\\d| ?(?:am|pm|%))(?:,? (\\d{4}))?`, 'g'), (m) => { if (Number(m[3]) > 31) return false; days.push({ put: m[0].trim(), i: m.index, md: `${two(monthOf(m[2]!))}-${two(Number(m[3]))}`, ...(m[4] ? { year: Number(m[4]) } : {}), ...(m[1] ? { weekday: DAYS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1 } : {}) }); });
  take(new RegExp(`(?:\\b${WEEKDAY},? )?\\bthe (\\d{1,2})(?:st|nd|rd|th)\\b(?! (?:time|of\\b|one\\b|email|letter|week|day\\b))`, 'gi'), (m) => { days.push({ put: m[0].trim(), i: m.index, nth: Number(m[2]), ...(m[1] ? { weekday: DAYS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1 } : {}) }); });
  take(new RegExp(`\\b${WEEKDAY}(?:s|(?='))?\\b`, 'g'), (m) => { if (/^(?:Sun|Sat|Wed|Mon|Fri)$/.test(m[1]!) && /^(?:\s+[a-z])/.test(s.slice(m.index + m[0].length)) && m[1] === 'Sun') return false; days.push({ put: m[0], i: m.index, weekday: DAYS.indexOf(m[1]!.slice(0, 3).toLowerCase()) + 1, ...(/\bthis $/i.test(s.slice(0, m.index)) ? { this: true as const } : {}) }); });
  take(/\b(?:a|1) (week|fortnight) (?:from )?today\b/gi, (m) => { days.push({ put: m[0], i: m.index, away: /^w/i.test(m[1]!) ? 7 : 14 }); });
  take(/\b(?:the day after tomorrow|the day before yesterday|tomorrow|yesterday)\b/gi, (m) => { days.push({ put: m[0], i: m.index, away: /after/i.test(m[0]) ? 2 : /before/i.test(m[0]) ? -2 : /^t/i.test(m[0]) ? 1 : -1 }); });
  take(new RegExp(`\\b(?:(?:in|by|until|till|for|of|to|from|since|before|after|through|early|late|mid|this|next|last|and) )?${MONTH}\\b`, 'g'), (m) => { if (/^(?:May|Mar|March|Dec|Jan|Jun|Jul|Aug|Oct|Nov|Sep|Sept|Feb|Apr)$/.test(m[0]) && /^(?:May|March|Mar)$/.test(m[0])) return false; days.push({ put: m[1]!, i: m.index, month: monthOf(m[1]!) }); });
  /* times */
  const half = (h: number, m: number) => { const t = (h % 12) * 60 + m; return [t, t + 720]; };
  take(/\b(\d{1,2})(?:[:.](\d\d))? ?([ap])\.?m\b\.?/gi, (m) => { const h = Number(m[1]); if (h > 23) return false; time([(h % 12 + (m[3]!.toLowerCase() === 'p' ? 12 : 0)) * 60 + Number(m[2] ?? 0)], m); });
  // (7:30 may be of an evening, unless it's 07:30. And 7.30 is a time after "at", and a number anywhere else)
  const clock = (h: string, mins: string, m: { index: number; 0: string }, more: Partial<Fig> = {}) => { const n = Number(h) % 24, t = n * 60 + Number(mins); time(n >= 1 && n <= 12 && !h.startsWith('0') ? [t, (t + 720) % 1440] : [t], m, { ...(h.length > 1 ? { whole: true } : {}), ...more }); }, OF = '(?! ?(?:km|kilomet|mi|m\\b|metre|kg|g\\b|h\\b|hours?|hrs?|min|sec|s\\b|%|per|days?|weeks?|litres?|l\\b|W\\b|watts?|of\\b|times\\b|pounds?|euros?|each\\b))';
  take(/\b([01]?\d|2[0-4]):([0-5]\d)\b(?!:\d)/g, (m) => { clock(m[1]!, m[2]!, m); });
  take(new RegExp(`\\b(at|by|from|until|till|before|after|since|(?<=\\bjust )(?:past|gone)) (\\d{1,2})\\.([0-5]\\d)\\b(?!\\.\\d)${OF}`, 'gi'), (m) => { if (Number(m[2]) > 23) return false; clock(m[2]!, m[3]!, m, { put: `${m[2]}.${m[3]}` }); });
  take(new RegExp(`(?<=\\u0001 (?:to|until|till|and|or) )(\\d{1,2})\\.([0-5]\\d)\\b(?!\\.\\d)${OF}`, 'gi'), (m) => { if (Number(m[1]) > 23) return false; clock(m[1]!, m[2]!, m); });
  take(/\b(half|(?:a )?quarter|\d{1,2}(?: minutes)?) past (\d{1,2})\b/gi, (m) => { const n = /half/i.test(m[1]!) ? 30 : /quarter/i.test(m[1]!) ? 15 : parseInt(m[1]!, 10); time(half(Number(m[2]), n), m); });
  take(/\b((?:a )?quarter|\d{1,2} minutes) to (\d{1,2})\b(?! ?(?:km|miles|minutes|hours|%))/gi, (m) => { const n = /quarter/i.test(m[1]!) ? 15 : parseInt(m[1]!, 10); time(half(Number(m[2]) + 11, 60 - n), m); });
  take(/\bhalf (\d{1,2})\b(?! ?(?:km|miles|minutes|hours|%))/gi, (m) => { time(half(Number(m[1]), 30), m); }); take(/\b(\d{1,2}) ?o'?clock\b/gi, (m) => { time(half(Number(m[1]), 0), m); });
  take(/\b(?:noon|midday)\b/gi, (m) => { time([720], m); }); take(/\bmidnight\b/gi, (m) => { time([0, 1440], m); });
  /* amounts */
  take(/(?:([£€$])|\b(GBP|EUR|USD) ?)(\d[\d,]*(?:\.\d{1,2})?)(?: ?(k|m|bn|thousand|million|billion)\b)?/gi, (m) => { const by = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 }[(m[4] ?? '').toLowerCase()] ?? 1; fig('money', Math.round(num(m[3]!) * by * 100), m, { unit: ({ '£': 'GBP', '€': 'EUR', $: 'USD' } as Record<string, string>)[m[1] ?? ''] ?? m[2]!.toUpperCase() }); });
  take(/\b(\d[\d,]*) ?(?:pounds?|quid)(?:,?(?: and)? (\d{1,2}) ?(?:pence|p)\b| (\d{2})(?=\s*(?:[,.;?!)]|$)))/gi, (m) => { fig('money', num(m[1]!) * 100 + Number(m[2] ?? m[3]), m, { unit: 'GBP' }); });
  take(/\b(\d[\d,]*(?:\.\d{1,2})?) ?(pounds?|quid|euros?|dollars?|pence|p)\b/gi, (m) => { const u = m[2]!.toLowerCase(); fig('money', Math.round(num(m[1]!) * (/^p(?:ence)?$/.test(u) ? 1 : 100)), m, { unit: /^eu/.test(u) ? 'EUR' : /^do/.test(u) ? 'USD' : 'GBP' }); });
  take(/\b(\d[\d,.]*) ?(?:%|per ?cent\b|percent\b)/gi, (m) => { fig('share', num(m[1]!), m); });
  /* how long, how far */
  take(/\b(\d{1,3}) ?h(?:ours?|rs?)?,? ?(?:and )?(\d{1,2})(?: ?m(?:in(?:ute)?s?)?)?\b/gi, (m) => { fig('long', Number(m[1]) * 60 + Number(m[2]), m); });
  take(/\b(\d[\d,]*(?:\.\d+)?)[ -]?(hours?|hrs?|h|minutes?|mins?|days?|nights?|weeks?|km|kilometres?|miles?|mi)\b(?!\/h)/gi, (m) => { const [is, by] = COUNTED[m[2]!.toLowerCase().replace(/(?<=..)s$/, '')]!; fig(is, num(m[1]!) * by, m, { unit: m[2]!.toLowerCase().replace(/(?<=..)s$/, '') }); });
  take(/\b(\d[\d,]*(?:\.\d+)?) ?(km\/h|kph|mph|watts?|W|bpm|kg|g|grams?|metres?|m|ft|feet|mm|cm|ml|litres?|l|°C?|degrees|kcal|kJ|seconds?|secs?|months?|years?)(?![\p{L}])/gu, (m) => { fig('num', num(m[1]!), m, { unit: ({ watt: 'w', metre: 'm', gram: 'g', litre: 'l', feet: 'ft', degree: '°', '°c': '°', kph: 'km/h', sec: 's', second: 's' } as Record<string, string>)[m[2]!.toLowerCase().replace(/(?<=..)s$/, '')] ?? m[2]!.toLowerCase().replace(/(?<=..)s$/, '') }); });
  // (how hard it felt is out of ten, and isn't so many of anything)
  take(/\b(\d{1,2})(?: out)? of 10\b(?! (?!and|but|for|with|in|on|at|so|as|to|when|after|before|by|it|you|that)[a-z])/gi, (m) => { if (Number(m[1]) > 10) return false; fig('num', Number(m[1]), m, { unit: '/10' }); });
  /* the rest: after "at" it may be a time, and before what's counted it's how many */
  take(/\b(at|by|until|till|from|before|after|since|to) (\d{1,2})(?=\s*(?:[,.;?!)]|$|\u0001|(?:and|or|but|on|to|today|this|if|so|for|with|then|when|instead|in the)\b))/gi, (m) => {
    const n = Number(m[2]), lead = m[1]!.toLowerCase(), was = s.slice(0, m.index), then = s.slice(m.index + m[0].length); if (n > 24) return false;
    const only = /^(?:at|by|from|until|till)$/.test(lead) && !/^\s*(?:to|and|or) \d[\d,.]* ?(?!(?:and|or|but|on|to|today|this|if|so|for|with|then|when)\b)[a-z%]/i.test(then) && !(lead === 'by' && /\b(?:up|down|more|less|higher|lower|better|worse|risen|rose|fallen|fell|dropped|grown|grew|cut|off|over|under|longer|shorter|faster|slower|later|earlier|multiply|divided?|times|it|them)\s*$/i.test(was)) && !(lead === 'at' && /\b(?:look(?:ing|ed)?|good|better|best|start\w*|stop\w*|only|stands?|stays?|sits?)\s*$/i.test(was) && !/\b(?:starts?|starting|stops?|stopping)\s*$/i.test(was));
    time(n > 12 ? [n * 60 % 1440] : half(n, 0), m, { put: m[2]!, n, maybe: true, ...(only ? { only: true } : {}) });
  });
  // (and "Six at the Crown", "seven tomorrow" may be one too)
  take(/(?<![\p{L}\d])(\d{1,2})(?= (?:at (?:the |\p{Lu})|tomorrow\b|tonight\b|sharp\b))/gu, (m) => { const n = Number(m[1]); if (!n || n > 12) return false; time(half(n, 0), m, { n, maybe: true }); });
  take(/(?<![\p{L}\d])\d[\d,]*(?:\.\d+)?(?:st|nd|rd|th)?/gu, (m) => { const n = num(m[0].replace(/[a-z]+$/i, '')); if (/(?:st|nd|rd|th)$/.test(m[0])) return; fig('num', n, m); });
  // (last of all, as what's before it has to be able to see it: "at seven today")
  take(/\b(?:today|tonight|this (?:morning|afternoon|evening))\b/gi, (m) => { days.push({ put: m[0], i: m.index, away: 0, now: true }); });
  return { figs: figs.sort((a, b) => a.i - b.i), days: days.sort((a, b) => a.i - b.i), rest: s };
}

/* ---- names ---- */
/** What begins a sentence with a capital, or is written with one, and is nobody's name. */
const PLAIN = new Set(`i i'm i'll i've i'd the a an and or but so if it it's its this that that's these those there there's here here's he she they they're they've we you you're you've you'll you'd your yours my our their his her what what's when where which who why how yes no not nothing everything something anything nobody everyone everybody someone all both each every some any most more much many few none one ones
 on in at to for from with without by of off up down out over under after before until till since while as about around into through between during again still just only even also too then than now soon later today tonight tomorrow yesterday morning afternoon evening night noon midday midnight weekend week month year day days hours minutes hour minute time
 is are was were be been being am has have had do does did done can could would should will won't can't don't doesn't didn't isn't aren't wasn't shall may might must let let's make take keep move add put leave go get give bring tell ask call send write read try start stop finish rest ride run swim walk easy hard long short light wet dry warm cold hot windy sunny rain rain's wind snow sun sky
 dinner lunch breakfast supper tea coffee drinks work home house school train trains bus car bike flight station road bed sleep food water weather training fitness plan plans session sessions meeting party birthday wedding holiday trip appointment letter email emails message note list bill price total cost boiler milk bread eggs best good great better worse less least first second third last next other another same enough plenty nearly almost
 well sure sorry thanks thank please hello hi hey dear love cheers bye ok okay right fine maybe perhaps either neither instead otherwise because though although unless whether whenever wherever once twice half quarter whole part back front left bit lot pack book check tick swap say said see look looks looking feel feels felt think know hope want need needs meet meeting pay paid owe due
 nice clear free busy quiet early late earlier longer shorter lighter heavier slow slower fast faster big small new old full empty open closed two three four five six seven eight nine ten
 english british french spanish german italian european christmas easter boxing new halloween bank inflite ask astra library mail money people chat today's day's fell's god lord earth moon internet`.split(/\s+/));
const HOUSE = /^(?:OK|TV|UK|EU|US|GPS|BBQ|PE|GP|DIY|PDF|PS|RSVP|AM|PM|QR|PIN|ID|FAQ|CV|MOT|VAT|A&E|BST|GMT|GMT|I)$/, DAYISH = new RegExp(`^(?:${WEEKDAY}|${MONTH})$`, 'i');
export const bare = (w: string) => w.replace(/['’]s$|s['’]$/, ''); export const flat = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘]/g, "'");
/** The names in it: whatever has a capital in the middle of a sentence, and at the start of one when what's after it says it's somebody. */
export function namesIn(text: string): { put: string; i: number }[] {
  // (a day with a name of its own is nobody's)
  const s = seen(text).replace(/\b(?:New Year[’']s (?:Eve|Day)|Christmas (?:Eve|Day)|Boxing Day)\b/g, (x) => x.toLowerCase()), out: { put: string; i: number }[] = [], re = /[\p{L}\p{N}][\p{L}\p{N}’'&-]*/gu; let last = -1, name = -1;
  for (const m of s.matchAll(re)) {
    const w = m[0], i = m.index, gap = last < 0 ? '' : s.slice(last, i), first = last < 0 || /[.!?…:;\n“"‘(•–—]\s*$/.test(gap) || /[.!?…:;\n“"(•–—]/.test(gap); last = i + w.length; const after = s.slice(last, last + 24);
    if (!/^\p{Lu}/u.test(w) || w.length === 1 || HOUSE.test(bare(w)) || DAYISH.test(bare(w)) || PLAIN.has(flat(w)) && first || PLAIN.has(flat(bare(w))) && first) { name = -1; continue; }
    // (at the start, "Priya's coming" and "Priya Shah" are somebody, and so is what's written with a capital again further on)
    if (first && name < 0) { const b = bare(w), some = /['’]s$/.test(w) || /^ \p{Lu}\p{Ll}/u.test(after) && !DAYISH.test(/^ ([\p{L}]+)/u.exec(after)?.[1] ?? '') && !HOUSE.test(/^ ([\p{L}]+)/u.exec(after)?.[1] ?? '') || /^ (?:is|was|has|wants|wanted|said|says|wrote|asked|asks|arrives|gets|will|can|could|might|and I|and you|sent|needs|comes|would)\b/.test(after) || /^,? (?:who)\b/.test(after) || new RegExp(`(?<=[\\p{Ll},] )${b.replace(/[^\p{L}\p{N}]/gu, '.')}\\b`, 'u').test(s); if (!some || /(?:ing|ed|ly|tion|ness|ment|ity)$/.test(b) && !/['’]s$/.test(w)) continue; }
    else if (PLAIN.has(flat(bare(w)))) { name = -1; continue; }
    out.push({ put: bare(w), i }); name = i;
  }
  return out;
}

/** The other times a figure in something found might be. InFlite writes by the whole day, so 10:30 there is only the morning's, and 7:30 in a letter may be either. */
export const timesIn = (x: Fig): number[] => x.whole ? x.at!.slice(0, 1) : x.at!;
/** A word without its endings, near enough to see that riding is what a ride is. */
export const stem = (w: string): string => { const b = bare(flat(w)); const s = b.length > 5 ? b.replace(/(?:ings?|ed|es|s)$/, '') : b.length > 3 ? b.replace(/s$/, '') : b; return s.length > 3 ? s.replace(/e$/, '').replace(/([^aeiouls])\1$/, '$1') : s; };
/** Words that say how something is, or hold a sentence together, and not what it's of. */
const LITTLE = new Set(`that this there here what which when where who your yours their theirs they them then than with from into over about after before until till while since just only even also still again very more most less least some each every both either neither would could should will might must have been being does done doing were wasn isn aren don doesn didn won can cannot let make made take taken keep kept going goes gone come comes came want need know think look looks looking feel feels felt good great fine nice best better worse worst well sure okay right really quite rather pretty much many same other another next last first second third early late earlier later longer shorter today tonight tomorrow yesterday morning afternoon evening night midday noon midnight
 day days week weeks month months year years hour hours minute minutes time times everything nothing something anything everyone nobody somebody free clear busy empty open closed easy hard light heavy long short quick slow fast slower faster dry wet rain warm cold sunny windy cloudy total cost costs because though instead however maybe perhaps half quarter around near nearly almost already ready back away down please thanks between without within whole part thing things stuff yes one two three four five six seven eight nine ten monday tuesday wednesday thursday friday saturday sunday`.split(/\s+/).map(stem));
/** What a piece of writing is of: its own words, each without its endings. `all`: with those that say how something is. */
export const wordsOf = (text: string, all = false): Set<string> => new Set((flat(seen(text)).match(/\p{L}[\p{L}']*/gu) ?? []).map(stem).filter((w) => w.length > 2 && !(/^(?:the|and|for|you|are|was|not|but|its|it's|his|her|she|our|out|all|any|has|had|how|why|got|get|may|now|too|off|own|see|say|put|let|yet|ago|per|i'm|i'll|i've)$/.test(w)) && (all || !LITTLE.has(w))));
/** Whether two words are one, near enough. */
export const shares = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => [...a].some((w) => b.has(w));
