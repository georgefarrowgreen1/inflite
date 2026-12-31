// What holds for as long as the talk does: "not Sunday", said nine turns ago. It's told to the model with every question, looked at in whatever's put forward, and shown on the row it touches. It's only ever read from
// what they've said themselves, and never from a question, nor from what's only so of a day or of somebody else. Naming a day doesn't take it back: saying it's fine does, or asking for that day. Pure.
import type { Block } from '../../../native/parts-mind.ts';
import { MIN, addDays, cap, dateName, dayAt, instantOn, timeAt, weekday, weekdayName } from '../../../parts/words.ts';
import { minutesOf, type Step } from '../records.ts';
import { readWhen, type Clock } from '../when.ts';
import { flat, wordsOf } from './figures.ts';
import { about, putBy as where } from './talk-puts.ts';
import { isAsking, onlyHow, plainly, wanted } from './talk-sort.ts';
import type { Limit } from './talk-types.ts';
import { daySaid, hourSaid } from './talk-words.ts';
import type { Change, Minded } from './types.ts';

type Is = Limit['is'];
const DAYS = '(?:mon|tues|wednes|thurs|fri|satur|sun)days?', MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)', DAY = `(?:(?:this |next |the )?(?:${DAYS}|weekends?)(?: week)?|(?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}|the \\d{1,2}(?:st|nd|rd|th)|today|tomorrow)`, SEVERAL = `${DAY}(?:(?:,| or| and|, or|, and) ${DAY})*`;
/** Several days on end, as somebody away says them. */
const SPAN = `(?:from )?${DAY} (?:to|until|till|through) ${DAY}`, WEEK = '(?:the )?(?:whole of )?(?:this|next) week', DATES = `(?:${SPAN}|${WEEK}|${SEVERAL})`;
const NOT = `(?:not|no|nothing|never|don't (?:do|put|add|have|want|make it)(?: (?:it|anything|that))?|isn't|(?:can't|cannot)(?: (?:do|make)(?: (?:anything|it|that|much))?)?|(?:i'm |i am |we're |we are )?not free)`, END = `(?=\\s*(?:$|[,.;!]|(?:but|and|so|as|because|please|though|then|either|really|thanks|at all|if|for|i|we)\\b))`, NUM = `(?:\\d{1,3}|an?|half an?|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty(?:[- ]five)?|fifty|sixty|ninety)`, LONG = `${NUM}(?: and a half)? ?(?:hours?|hrs?|minutes?|mins?)(?: and a half)?`, HOUR = `(?:\\d{1,2}(?:[:.]\\d\\d)?(?: ?[ap]m)?|(?:half|quarter) (?:past|to) \\w+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midday|midnight)(?: ?o'clock| ?[ap]m)?`;
/** What's said of a day that would do, and of one that won't. The first is a yes unless there's a "not" before it, and then it's the second. */
const GOOD = `(?:good|great|fine|ok(?:ay)?|all ?right|possible|free|on|best|ideal|easy|suitable|convenient|an option|allowed)`, BAD = `(?:out|off|impossible|bad|full|no (?:good|use|go)|a no(?:[- ]go)?|off (?:limits|the table))`, NO = `(?:'s| is| are)(?: (?:really|just|definitely))? (?:not|never)|(?: isn't| aren't)`;
const re = (s: string) => new RegExp(s, 'iu'), ON = re(`\\b${NOT} (?:(?:on|at|for|over|during) )?(?:the |a |any )?(${DATES})${END}`), OUT = re(`(?:^|[\\s,])(${DAY})(?:(?:'s| is| are)(?: (?:really|just|definitely))? ${BAD}|(?:${NO})(?: (?:really|that|very|so|always))? ${GOOD}| (?:doesn't|don't|won't|does not|do not|will not|wouldn't|can't)(?: really)? (?:work|suit|do|happen|be ${GOOD}))\\b`), FREE = re(`\\b(?:(?:keep|leave) (${SEVERAL}) (?:free|clear|empty|out(?: of (?:it|this))?)|need (${SEVERAL}) (?:off|free|clear))\\b`), /* (away or busy then, all but that one, or only something they can't do that day, which isn't the whole of it) */ AWAY = re(`^(?:i|we)(?:'m|'re| am| are|'ll be| will be) (?:away|busy|working|out|at work|booked up|not (?:here|about|around))(?: all day)? (?:on |for |all )?(${SEVERAL})${END}`), GONE = re(`^(?:i|we)(?:'m|'re| am| are|'ll be| will be) (?:away|not (?:here|about|around)) (?:for |all )?(${SPAN}|${WEEK})${END}`), BUT = re(`\\b(?:any(?:thing| ?day| ?time| other day) (?:except|apart from|other than)|avoid|except(?: for)?) (?:on )?(${SEVERAL})${END}`), ONLY = re(`^(?:i|we) (?:can't|cannot|won't|don't want to) (?:ride|run|swim|train|cycle|walk|drive|travel|exercise|cook|play|work|meet|go|eat)\\b.*\\b${DAY}${END}`), /* (it's what somebody else is to hear) */ HEARS = /^(?:tell|let|e-?mail|message|text|write to|reply|say|ask|remind)\b/i;
/** Only some of a day. */
const PART = re(`^(?:i|we)(?:'m|'re| am| are|'ll be| will be) (?:away|busy|booked up|not free|not (?:here|about|around)) (?:on )?${DAY} (?:morning|afternoon|evening|night|lunchtime)s?${END}`);
const EDGE = re(`\\b(?:(?:not|nothing|never|no earlier|no later|not any (?:earlier|later))|(?:can't|cannot|won't|don't want to|rather not)(?: [a-z]+){0,2}) (before|after|past|until|till|than) (${HOUR})${END}`), /* (to be over by then) */ BY = re(`^(?:(?:i|we|it|that|this|everything|it all)\\b ?)?(?:(?:'ll|'ve|'d|will|would|really|just) ?)*(?:need|needs|have|has|got|must|should|want|wants|like)\\b(?: [a-z']+){0,4}? (?:back|home|done|finished|over|finish|end|stop) (?:by|before) (${HOUR})${END}`), LONGER = re(`\\b(?:no|not|nothing) (?:any )?(?:longer|more) than (${LONG})|\\bnot over (${LONG})`), TOPS = re(`\\b(${LONG}) (?:at (?:the )?(?:very )?most|max(?:imum)?|tops)\\b`), UNDER = re(`^(?:(?:it |that |this )?(?:must|has to|needs to|should|can only) (?:only )?be |make (?:it|that) |just |only )?(?:under|less than|at most|up to) (${LONG})${END}|^(?:please )?(?:keep|hold) (?:it|that|this) (?:to|under|down to) (${LONG})${END}`);
const NAME = "\\p{Lu}[\\p{L}'-]*(?: \\p{Lu}[\\p{L}'-]*)?", NO_NAME = new RegExp(`^(?:${DAYS}|I|I'll|I'm|It)$`, 'i'), HEAR = '(?:tell|let|invite|ask|message|e-?mail|text|include|bring|write to|(?:send|mention|show) (?:it|that|this|anything) to|say (?:anything|a word) to)';
/** Somebody who isn't to be there, or to hear. `known`: the first names of who they know, which are names in small letters too. */
const whoOut = (s: string, known: readonly string[]): { said: string; name: string } | null => {
  const its = `(${[NAME, ...known.map((k) => k.toLowerCase().replace(/[^\p{L}'-]/gu, '')).filter((k) => k.length > 1)].join('|')})(?!\\p{L})`, x = [`\\b(?:[Ww]ithout|[Nn]ot with) ${its}`, `\\b[Dd](?:on't|o not) ${HEAR} ${its}(?: know)?`, `\\b[Kk]eep (?:it|that|this) from ${its}`, `\\b[Ll]eave ${its} out(?: of (?:it|this|that))?`, `\\b(?:[Nn]ot a word|[Nn]othing) to ${its}`, `\\b[Nn]o need to (?:tell|ask|invite) ${its}`].map((p) => new RegExp(p, 'u').exec(s)).find((m) => !!m); if (!x || NO_NAME.test(x[1]!.split(' ')[0]!)) return null;
  const [a, b] = x[1]!.split(' '), name = (b && NO_NAME.test(b) ? a! : x[1]!).replace(/'s$/, ''), said = name.charAt(0).toUpperCase() + name.slice(1); return { said: x[0].replace(name, said), name: said };
};
/** Whether somebody they know may be in it by a name with no capital: then who that is has to be known before it can be read. */
export const mayName = (text: string): boolean => /\b(?:without|not with|don['’]t|do not|keep (?:it|that|this) from|leave|not a word to|no need to)\b[^.!?]*?\s\p{Ll}/u.test(text);
/** Said to say no to something, or with nothing in it that could still hold later. */
const EMPTY = /^(?:not|no|nothing|never)(?:$| (?:sure|yet|really|now|bad|at all|that|this|it|quite|so|too|mind|thanks|thank you|problem|worries|worry|rush|idea|need|longer(?! than)|more(?! than)|one|way|else|really|particularly|only|just|again|raining|necessarily|anymore|any more|if|for me|today thanks|wait|to worry)\b)/i;
const even = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“"][^”"]*[”"]/g, ' ').replace(/\s+/g, ' ').trim();
/** Their words, as they'd be on a page: "Not Sunday". */
const tidy = (s: string): string => { let t = s.replace(/^[\s,.;:]+|[\s,.;:!]+$/g, '').replace(/(?:,? (?:please|thanks|though|then|either))+$/i, '').replace(new RegExp(`\\b(?:${DAYS}|${MONTH})\\b`, 'gi'), (x) => x === 'may' ? x : cap(x)).replace(/'/g, '’'); if (t.length > 40) { const c = t.slice(0, 40), i = c.lastIndexOf(' '); t = i > 12 ? c.slice(0, i) : c; } return cap(t); };
const weekdayOf = (t: string): number | undefined => { const wd = new RegExp(`^(?:the |a |on )?(${DAYS})$`).exec(t)?.[1]; return wd ? ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(wd.slice(0, 3)) + 1 : undefined; }, run = (from: string, to: string): string[] => { const out: string[] = []; for (let d = from; d <= to && out.length < 60; d = addDays(d, 1)) out.push(d); return out; };
/** Which day or days some words are. A weekday's any one of them, unless they said which. `once`: they're away then, so it's the next there is and not every one. */
function daysIn(s: string, c: Clock, once = false): Extract<Is, { no: 'day' }>[] {
  const is = (all: (number | string)[]) => all.map((day) => ({ no: 'day' as const, day })), at = (t: string) => readWhen(t, c, { asks: true }), span = /^(?:from )?(.+?) (?:to|until|till|through) (.+)$/i.exec(s.trim().toLowerCase());
  if (span) { const [a, b] = [weekdayOf(span[1]!), weekdayOf(span[2]!)]; if (a && b && !once) return is(Array.from({ length: (b - a + 7) % 7 + 1 }, (_, i) => (a - 1 + i) % 7 + 1)); const from = at(span[1]!).day, last = b && from ? addDays(from, (b - weekday(from) + 7) % 7) : at(span[2]!).day; return from && last && last >= from ? is(run(from, last)) : []; }
  return is(s.split(/,? (?:or|and) |, ?/i).flatMap((x): (number | string)[] => { const t = x.trim().toLowerCase(), wd = weekdayOf(t); if (wd) return [wd]; if (/^(?:the )?weekends?$/.test(t)) return [6, 7]; const w = at(t.replace(/^the (?:whole of )?(?=(?:this|next) week)/, '')); return !w.day || w.wrong ? [] : w.to ? run(w.day, w.to) : [w.day]; }));
}
/** As it was when today began: "not before nine" is nine in the morning, though nine's gone. */
const early = (c: Clock): Clock => ({ ...c, now: Date.parse(instantOn(c.zone, c.today, '00:00')) });
/** An hour by itself. After one, it's the evening's unless they said: nobody rules out everything from nine in the morning on. */
const hourIn = (s: string, c: Clock, late: boolean): number | undefined => { const w = readWhen(`at ${s}`, early(c)); if (!w.time || w.wrong) return undefined; const m = minutesOf(w.time); return late && !/[ap]m|\b(?:noon|midday|midnight)\b/i.test(s) && m < 720 && !/^0\d/.test(s) ? m + 720 : m; };

/** They'd have it so, whatever's before it. And what's before it when it's only so: "there's nothing on Friday", "it was not before nine". */
const MUST = /\b(?:as long as|so long as|provided|make sure|must|should|has to|have to|needs? to|want|rather|prefer|please)\b/i, SO = /(?:\b(?:there|it|that|this|he|she|they|who|which|is|was|are|were|been|am|got|have|has|had|did|does|doing|done)|'(?:s|re|m|ve|d|ll)|n't)(?: (?:really|just|still|only|probably|definitely))*$/i, OURS = /(?:^|\b(?:i|we|i'm|we're|i am|we are|because|as|since|and|but|so)(?: (?:really|just|still|definitely|probably|honestly))*)$/i;
/** Whether it's theirs to have said: what nobody can do is only theirs where it's of them, and "nothing on Friday" is how Friday is after "there's". */
function isTheirs(s: string, x: RegExpExecArray): boolean { const before = s.slice(0, x.index).trim(); return MUST.test(before) || !/^(?:it|that)(?:'s| is| was) /i.test(before) && (/^(?:can't|cannot|won't|(?:i'm |i am |we're |we are )?not free)\b/i.test(x[0]) ? OURS.test(before) : !SO.test(before)); }
/** What they did, which is no word on what they'd have. */
const PAST = /\b(?:didn't|did|went|was|were|had)\b/i;
/** Its sentences, with nothing in them that's somebody else's words. */
const partsOf = (asked: string): string[] => asked.length > 600 ? [] : even(asked).split(/(?<=[.!?;])\s+/).filter(Boolean);
/** What in something they've said is one, if anything is. */
export const limitsIn = (m: Pick<Minded, 'id' | 'asked'>, c: Clock, known: readonly string[] = []): Limit[] => partsOf(m.asked).flatMap((s) => limitsOfOne(m.id, s, c, known));
function limitsOfOne(id: string, sentence: string, c: Clock, known: readonly string[]): Limit[] {
  if (isAsking(sentence)) return []; const out: Limit[] = [], add = (said: string, ...all: Is[]) => { for (const is of all) out.push({ of: id, said: tidy(said.replace(/^isn't\b/i, 'not')), is }); };
  for (const bit of sentence.replace(/\b(any(?:thing| ?day| ?time| other day)) but\b/gi, '$1 except').split(/[.;!]\s+|,\s+(?!(?:or|and)? ?(?:mon|tues|wednes|thurs|fri|satur|sun)day)|\s+(?:but|and)\s+(?=(?:not|no|nothing|never|don't|do not|without|keep)\b)|\s+but\s+/i)) {
    const s = plainly(bit.trim().replace(/^(?:(?:please|just|and|but|so|also|honestly|i said|i mean)[, ]+|no, )+/i, '')).replace(/[.!]+$/, ''); if (!s || isAsking(s)) continue; let x: RegExpExecArray | null; const mine = (y: RegExpExecArray | null) => y && isTheirs(s, y) ? y : null;
    if ((x = mine(LONGER.exec(s)) ?? TOPS.exec(s) ?? UNDER.exec(s))) { const n = readWhen((x[1] ?? x[2])!, c).minutes; if (n) { add(x[0], { no: 'longer', minutes: n }); continue; } }
    if (!HEARS.test(s) && (x = mine(EDGE.exec(s)))) { const late = /after|past/i.test(x[1]!) || /than/i.test(x[1]!) && /later/i.test(x[0]), at = hourIn(x[2]!, c, late); if (at !== undefined) { add(x[0], { no: late ? 'after' : 'before', at }); continue; } }
    if ((x = BY.exec(s))) { const at = hourIn(x[1]!, c, true); if (at !== undefined) { add(x[0], { no: 'after', at, ends: true }); continue; } }
    if (!HEARS.test(s) && (x = GONE.exec(s))) { const all = daysIn(x[1]!, c, true); if (all.length) { add(x[0], ...all); continue; } }
    if (!HEARS.test(s) && (x = mine(ON.exec(s)) ?? FREE.exec(s) ?? OUT.exec(s) ?? AWAY.exec(s) ?? BUT.exec(s))) { const all = daysIn((x[1] ?? x[2])!, c); if (all.length) { add(x[0], ...all); continue; } }
    const who = PAST.test(s) ? null : whoOut(s, known); if (who) { add(who.said, { no: 'who', name: who.name }); continue; }
    // (what rules can't read is still told to the model, in their words)
    if (ONLY.test(s) || PART.test(s) || (/^(?:not|no|nothing|never|without)\b/i.test(s) && !EMPTY.test(s) || /^(?:don't|do not) (?:tell|let|invite|ask|message|e-?mail|text|include|bring|mention|want) (?!me\b|(?:it|that|this|to)$)/i.test(s) || /^leave .+ out of (?:it|this|that)$/i.test(s)) && s.split(' ').length > 1) add(s, { no: 'words' });
  } return out;
}

/* ---- which still hold ---- */
const FINE = new RegExp(`(?:'s| is| are|'re| was| would be|'d be| will be|'ll be)? ${GOOD}(?: (?:after all|again|now|too|then|actually|for me|with me))*\\W*$`, 'i'), /* (with one of these before it, it's said again that it won't do) */ ISNT = /(?:\b(?:not|never|no|hardly|have been)|n't)(?: (?:really|that|very|so|too|be|always))*$/i, FORGET = /\b(?:forget (?:about|what i said about)|never mind (?:about )?|scrap|ignore what i said about)\s+/i, WANTS = /^(?:(?:please|ok(?:ay)?|no|yes|and|so|actually|then|also)[, ]+)*(?:(?:can|could|would|will) you |let's )?(?:add|put|move|book|make|plan|arrange|change|push|bring|schedule|reschedule|shift|swap|invite|tell|let|do|remind|set|ask|write|send|email|message|text|have|go)\b/i, POLITE = /^(?:please )?(?:can|could|would|will) you\b/i;
/** Where something's to go, of all that's said of moving it: "move lunch from Sunday to Tuesday" is only of Tuesday, and "the day before Sunday" isn't Sunday. */
const goesTo = (s: string): string => { const moves = /\b(?:move|change|push|bring|shift|swap|reschedule)\b/i.test(s), to = moves ? /\bto\s+(.*)$/i.exec(s) ?? /\bfor\s+(.*)$/i.exec(s) : null; return (to ? to[1]! : moves && /\b(?:change|swap|reschedule)\b/i.test(s) ? '' : s).replace(new RegExp(`\\b(?:from|before|after|instead of|rather than|not|than|except|but|like|as|last) ${SEVERAL}`, 'giu'), ' '); };
/** Somebody's to be told, asked or brought after all, by name and not only in what they're told: "tell Ben and Ada", and not "ask Ben if Ada's coming". `there`: it was that they weren't to come. */
const toldTo = (s: string, first: string, there: boolean): boolean => new RegExp(`(?<!\\b(?:don't|not|never|i|i'll|i'd|i will|i can|i've) )\\b(?:tell|let|invite|ask|message|e-?mail|text|include|bring|write to|reply to|ring|cc|copy in|(?:send|show|mention)(?: \\S+){0,3}? to${there ? '|with|add|and' : ''}) (?:\\p{L}+(?: \\p{Lu}\\p{L}+)?(?:, and |, | and ))*${first}(?!\\p{L})|(?<!\\p{L})${first} (?:can|should|may) (?:know|hear|come|see)\\b`, 'iu').test(s);
const falls = (day: string, is: Extract<Is, { no: 'day' }>) => typeof is.day === 'number' ? weekday(day) === is.day : day === is.day;
/** Whether something said since takes it back: that it's fine, to forget it, or asking for the very thing. A question about that day doesn't, and nor does naming it. */
function takenBack(l: Limit, said: string, c: Clock): boolean {
  const s = plainly(said), asking = isAsking(s) && !POLITE.test(s), forget = FORGET.exec(s), fine = asking ? null : FINE.exec(s), ok = fine && !ISNT.test(s.slice(0, fine.index)), about = forget ? s.slice(forget.index + forget[0].length) : ok ? s.slice(0, fine.index) : '', { is } = l, how = wanted(s), asks = onlyHow(how, c), wants = asks || !asking && WANTS.test(s), from = about || (wants ? how : ''), first = is.no === 'who' ? is.name.split(' ')[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : ''; /* (“it’s fine to tell Ada” and “you can tell her, Ada can know”: that's of her whatever's round it) */ if (first && !asking && toldTo(s, first, /^(?:without|not with)/i.test(l.said))) return true; if (!from || !about && limitsIn({ id: '', asked: said }, c).length) return false;
  switch (is.no) {
    case 'day': { const put = about || goesTo(from), days = daysIn((new RegExp(DAY, 'giu').exec(put) ?? [''])[0], c), w = readWhen(put, c, { asks: true }); return days.some((d) => typeof d.day === typeof is.day ? d.day === is.day : typeof d.day === 'string' && falls(d.day, is) || typeof d.day === 'number' && typeof is.day === 'string' && weekday(is.day) === d.day) || !!w.day && !w.to && !w.assumed && falls(w.day, is); }
    case 'before': case 'after': { const w = readWhen(from, early(c)), bare = /^\W*(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i.exec(asks || about ? from.replace(/^(?:make it|before|after|at)\s+/i, '') : ''), at = w.time && !w.at ? minutesOf(w.time) : bare ? hourIn(bare[1]!, c, false) : undefined; if (at === undefined || w.minutes && !w.time) return false; return about && /\b(?:before|after)\b/i.test(about) ? at === is.at || at + 720 === is.at : is.no === 'before' ? at < is.at : at > is.at; }
    case 'longer': { const n = readWhen(from, c).minutes; return !!n && (n > is.minutes || !!about && n === is.minutes); }
    case 'who': return !!about && new RegExp(`(?<!\\p{L})${first}(?!\\p{L})`, 'iu').test(about);
    default: { if (!about) return false; const a = wordsOf(l.said, true), b = [...wordsOf(about, true)]; return b.length > 0 && b.every((w) => a.has(w)); }
  }
}
/** Two that are of the same thing: the one said last is how it is now. */
const sameKind = (a: Is, b: Is): boolean => a.no === b.no && (a.no === 'day' ? a.day === (b as typeof a).day : a.no === 'who' ? flat(a.name) === flat((b as typeof a).name) : a.no !== 'words');
/** The clock as it was when something was said: "not tomorrow" is of the day after that one, however long after it's read. */
const then = (at: number | undefined, c: Clock): Clock => !at || dayAt(c.zone, at) === c.today ? c : { ...c, now: at, today: dayAt(c.zone, at) };
/** All that still hold, the oldest first. One that's been taken back or said another way since isn't among them, nor one for a day that's gone. A day that was said by where it was from then is said by its date from the next day on. */
export function limitsOf(all: readonly Minded[], c: Clock, known: readonly string[] = []): Limit[] {
  let out: Limit[] = []; for (const m of all) { if (m.first || !m.asked) continue; const k = then(m.at, c); for (const s of partsOf(m.asked)) { const own = limitsOfOne(m.id, s, k, known).map((l) => k === c || l.is.no !== 'day' || typeof l.is.day !== 'string' || re(MONTH).test(l.said) ? l : { ...l, said: `Not ${dateName(l.is.day, c.today)}` }); out = [...out.filter((l) => !takenBack(l, s, k) && !own.some((o) => sameKind(o.is, l.is) || o.is.no === 'words' && l.is.no === 'words' && flat(o.said) === flat(l.said))), ...own]; } } return out.filter((l) => l.is.no !== 'day' || typeof l.is.day !== 'string' || l.is.day >= c.today);
}
/** Those that something they've just said is held to. "Change my Sunday lunch to one" says itself that it's on a Sunday, so that isn't what's against it, and it's still not Sunday for anything else. `had`: what waits, or was just kept. Where that was let go against one, so is whatever they say next of the same thing. */
export function limitsNow(limits: readonly Limit[], asked: string, c: Clock, had: readonly (Change | undefined)[] = []): Limit[] {
  const s = plainly(asked), named = !isAsking(s) && WANTS.test(s) && !new RegExp(DAY, 'iu').test(goesTo(s)) ? daysIn((new RegExp(DAY, 'iu').exec(s) ?? [''])[0], c) : []; return limits.filter(({ is }) => is.no !== 'day' || !named.some((d) => d.day === is.day || typeof d.day === 'string' && falls(d.day, is) || typeof d.day === 'number' && typeof is.day === 'string' && weekday(is.day) === d.day)).map((l) => {
    const { is } = l; if (is.no !== 'day') return l; const but = had.flatMap((x) => x?.let?.includes(l.of) ? [...where(x, c)].flatMap(([id, p]) => p.day && falls(p.day, is) ? [id] : []) : []); return but.length ? { ...l, but } : l;
  });
}
/** Which of them something goes against, now that it's been let: it's noted with it (`Change.let`). */
export const letBy = (all: readonly Limit[], change: Change, c: Clock): string[] => [...new Set(against(all.map(({ but: _, ...l }) => l), change, c).map((l) => l.of))];

/* ---- what's put forward, against them ---- */
interface Put { /** what's put there */ id: string; days: string[]; from?: number; to?: number; minutes?: number }
/** Where a step puts something, when it does. Taking something away puts nothing anywhere, and nor does giving it another name. */
function putBy(s: Step, x: Change, c: Clock): Put | null {
  if (s.do === 'remove' || s.do === 'restore') return null; const was = (x.from ?? []).find((i) => i.id === s.target), i = (s.item ?? s.patch) as { starts?: string | null; ends?: string | null; allDay?: string | null; allDayUntil?: string | null; data?: { due?: string; minutes?: number } } | undefined, t = s.training as { day?: string; starts?: string } | undefined, a = s.args as { starts?: string; day?: string } | undefined;
  const starts = i?.starts ?? t?.starts ?? (typeof a?.starts === 'string' ? a.starts : undefined), ends = i?.ends ?? undefined, first = i?.allDay ?? t?.day ?? (typeof a?.day === 'string' ? a.day : undefined), due = i?.data?.due, day = starts ? dayAt(c.zone, starts) : first ?? (due ? due.length > 10 ? dayAt(c.zone, due) : due : undefined), days = day ? [day] : []; if (!starts && first && i?.allDayUntil) for (let d = first; d < i.allDayUntil && days.length < 40;) days.push(d = addDays(d, 1));
  const began = starts ?? was?.starts, had = was?.starts && was.ends ? (Date.parse(was.ends) - Date.parse(was.starts)) / MIN : undefined, long = ends && began ? (Date.parse(ends) - Date.parse(began)) / MIN : i?.data?.minutes, minutes = long !== undefined && long !== had ? long : undefined; if (!days.length && minutes === undefined) return null;
  const from = starts ? minutesOf(timeAt(c.zone, starts)) : undefined; return { id: about(s), days, ...(from !== undefined ? { from, ...(ends ? { to: from + (Date.parse(ends) - Date.parse(starts!)) / MIN } : {}) } : {}), ...(minutes !== undefined ? { minutes } : {}) };
}
/** Who'd hear of it, or be in it, by name. */
const whoIn = (x: Change): string[] => [...(x.parts ?? []).flatMap((p) => { const w = p as { is?: string; to?: { name: string }[] } | null; return w?.is === 'word' ? (w.to ?? []).map((t) => t.name) : []; }), ...x.steps.flatMap((s) => s.draft?.to ?? []), ...x.blocks.flatMap((b) => b.b === 'rows' ? b.items.flatMap((r) => r.new && r.face ? [r.face.name] : []) : b.b === 'draft' ? [b.to] : [])];
/** Those that something put forward goes against: it's never offered as it is. */
export function against(limits: readonly Limit[], change: Change, c: Clock): Limit[] {
  const puts = change.steps.flatMap((s) => putBy(s, change, c) ?? []); return limits.filter(({ is, said, but }) => { switch (is.no) {
    case 'day': return puts.some((p) => !but?.includes(p.id) && p.days.some((d) => falls(d, is))); case 'before': return puts.some((p) => p.from !== undefined && p.from < is.at);
    // ("nothing after six" is of how it ends as well, and "not after six" is only of when it is)
    case 'after': return puts.some((p) => p.from !== undefined && (p.from > is.at || (is.ends || /^nothing/i.test(said)) && (p.to ?? p.from) > is.at)); case 'longer': return puts.some((p) => p.minutes !== undefined && p.minutes > is.minutes);
    case 'who': { const n = flat(is.name), first = n.split(' ')[0]!; return whoIn(change).some((w) => flat(w).split(/ and |, /).some((x) => x === n || x.split(' ')[0] === first && (!n.includes(' ') || !x.includes(' ')))); } default: return false;
  } });
}

/* ---- on the page ---- */
const TAIL = ', as you said', lower = (s: string) => /^(?:Not|No|Nothing|Never|Without|Keep|Don[’']t|Can[’']t|Do not|An?|Half)\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
/** The rows with "Not Sunday, as you said" on the one it touches: the thing that was on that day, or else the first that's new. */
export function marked(blocks: readonly Block[], limits: readonly Limit[], c: Clock): Block[] {
  const by = new Map<string, string[]>(), all = blocks.flatMap((b) => b.b === 'rows' ? b.items : []); for (const [i, l] of limits.entries()) {
    /* (nor one that was set aside for what's here: it is on that day) */ if (l.but || l.is.no === 'words' || limits.findIndex((o) => o.said === l.said) !== i) continue; const { is } = l, name = is.no !== 'day' ? '' : typeof is.day === 'number' ? weekdayName(addDays('2027-01-03', is.day)) : `(?:${weekdayName(is.day)}|${dateName(is.day, c.today)})`, was = name ? all.find((r) => (r.new || r.off) && new RegExp(`\\bwas (?:\\w+ )?${name}\\b`, 'i').test(r.detail ?? '')) : undefined, row = was ?? all.find((r) => r.new); if (row) by.set(row.id, [...by.get(row.id) ?? [], l.said].slice(-2));
  }
  if (!by.size) return [...blocks]; return blocks.map((b) => b.b !== 'rows' ? b : { ...b, items: b.items.map((r) => { const said = by.get(r.id); if (!said || r.detail?.endsWith(TAIL)) return r; by.delete(r.id); const [a, ...rest] = said; return { ...r, detail: `${r.detail ? `${r.detail}, ${lower(a!)}` : a!}${rest.map((x) => `, ${lower(x)}`).join('')}${TAIL}` }; }) });
}
/** What's said in place of something that couldn't be done without going against one. */
export function without(l: Limit, c: Clock): string {
  const { is } = l, what = is.no === 'day' ? typeof is.day === 'number' ? weekdayName(addDays('2027-01-03', is.day)) : daySaid(is.day, c.today) : is.no === 'before' ? `it being before ${hourSaid(is.at)}` : is.no === 'after' ? `it going on after ${hourSaid(is.at)}` : is.no === 'longer' ? 'it being longer' : is.no === 'who' ? is.name : 'that'; return `I couldn’t do that without ${what}, and you said ${lower(l.said)}.`;
}
