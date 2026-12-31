// What something said next is: a change to the page, a question about it, something to add, or something else. InFlite's own rules first, and where they aren't sure what came of asking it says (./talk-join.ts): the model's
// never asked twice. Where it could be a question or a change, it's a question, as that takes nothing away from the page. Pure.
import { readWhen, type Clock } from '../when.ts';
import { namesIn, wordsOf } from './figures.ts';
import type { Plain, Sort } from './talk-types.ts';
import type { Minded } from './types.ts';

const even = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

/** "Eleven thirty" and "half eleven" as a clock has them, which is how the rest of InFlite reads one. */
export const clocked = (text: string): string => { const H = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve', n = (h: string) => H.split('|').indexOf(h.toLowerCase()) + 1 || Number(h), M: Record<string, string> = { fifteen: '15', twenty: '20', thirty: '30', forty: '40', fifty: '50', 'forty five': '45', 'forty-five': '45' }; return text.replace(new RegExp(`\\b(${H}) (forty[- ]five|fifteen|twenty|thirty|forty|fifty)\\b(?! ?(?:min|hour|km|mile|people|pound|quid))`, 'gi'), (_, h: string, m: string) => `${n(h)}:${M[m.toLowerCase()]}`).replace(new RegExp(`\\bhalf (${H}|\\d{1,2})\\b(?! ?(?:min|hour|km|mile|past|to))`, 'gi'), (_, h: string) => `${n(h)}:30`); };

/* ---- what's only on the way to it ---- */
/** The first of these is never what's being said. The second may be ("right after lunch"), so it's only on the way where it stands apart from the rest, or a question comes straight after. */
const WAY = /^(?:and )?(?:so|ok(?:ay)?|oh|ah|um+|er+m?|hm+|actually)\b[\s,.!…-]+(?=[\p{L}\d£$€])/iu, APART = /^(?:right|well|wait|hang on|hold on|sorry|great|thanks|thank you|good|nice|cool|yes|yeah|no)\b(?:[,.!…-]+\s*|\s+(?=(?:who|what|when|where|why|how|which|is|are|was|will|would|can|could|do|does|did|should|shall)\b))(?=[\p{L}\d£$€])/iu;
/** What they've said without it: "hmm, will it be dark" is "will it be dark". */
export const plainly = (text: string): string => { let s = even(text); for (let i = 0, was = ''; i < 5 && was !== s; i++) { was = s; s = s.replace(WAY, '').replace(APART, ''); } return s; };

/* ---- what needs no thinking about ---- */
const ROUND = /^(?:(?:please|ok(?:ay)?|right|oh|um+|er+|well|actually|sorry)[,.!]?\s+)+|(?:[,.!?\s]+(?:please|ok(?:ay)?|right|thanks|thank you|now|then))*[,.!?\s]*$/gi;
/** A word that says no to something, and all that may be said with one of what's going when that's all that's being said: "wait a sec, stop", "don't send it yet", "oh no, leave it". */
const REFUSES = /\b(?:wait|stop|no|nope|not|never|cancel|undo|abort|scrap|(?:hold|hang) (?:on|off|it|fire)|(?:leave|forget|bin|kill) (?:it|that))\b|n't\b|\bdont\b/i, WITH_IT = /\b(?:wait|stop|no(?:pe)?|not|never ?mind|cancel|undo|abort|scrap|leave|forget|bin|kill|(?:hold|hang) (?:on|off|it|fire)|don't|dont|do not|do|send|sending|go|bother|it|that|this|them|the (?:e-?mail|message|note)|yet|just|now|for|an?|one|secs?|seconds?|min(?:ute)?s?|moments?|be|alone|please|sorry|actually|oh|ok(?:ay)?|right|thanks|thank you|i said)\b/gi;
/** They'd have it stopped, and have said nothing else. */
export const onlyStops = (text: string): boolean => { const s = even(text); return REFUSES.test(s) && !/[\p{L}\d]/u.test(s.replace(WITH_IT, ' ')); };
const PLAIN: [Plain, 'sending' | 'kept' | 'waits' | null, RegExp][] = [
  ['putback', 'kept', /^(?:put (?:it|that|them|everything|it all) back(?: (?:as|how|where) (?:it|they) (?:was|were))?|undo(?: (?:it|that))?|change (?:it|that) back)$/i],
  ['leave', 'waits', /^(?:leave (?:it|that|everything)(?: (?:as|how) (?:it|they) (?:is|was|were|are))?|leave it (?:alone|be)|never ?mind(?: that)?|forget (?:it|that)|no|no thanks|no thank you|nope|don't bother|don't worry(?: about (?:it|that))?)$/i],
  ['back', null, /^(?:go back|back|the (?:one|page) before|go back one|undo that change|back one)$/i],
  ['where', null, /^(?:where (?:were|was) we|where (?:had|have|did) we (?:got|get|gotten) to|where did we get(?: up)? to|what (?:have|had) i said(?: so far)?|what did i say)$/i],
];
/** What InFlite does by itself, where that's the whole of what was said. `sending`: something's inside its ten seconds, which is when "wait" means that. `kept`: the page is of something that can be put back. `waits`: something waits for gold. `more`: false when there's no page before this one. Null: it isn't any of them. */
export function plainOf(text: string, o: { sending?: boolean; kept?: boolean; waits?: boolean; more?: boolean } = {}): Plain | null {
  if (o.sending && onlyStops(text)) return 'wait'; const t = even(text).replace(ROUND, '').trim(); return PLAIN.find(([is, when, re]) => (!when || !!o[when]) && !(is === 'back' && o.more === false) && re.test(t))?.[0] ?? null;
}

/* ---- only a time, a day, a length or a number ---- */
const NUM = '(?:\\d+(?:[.,]\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety|half|a couple|a few)';
const LEAD = /^(?:(?:ok(?:ay)?|no|yes|yeah|yep|actually|maybe|perhaps|oh|well|right|sorry|hmm+|but|so|then|just|rather|please|let's (?:say|make it|do|go (?:for|with))|say|(?:and |so )?(?:make|have) (?:it|that|them)(?: be)?|(?:and )?(?:move|push|bring|put|shift|change|keep|start) (?:it|that|them)(?: (?:back|forward|on|out))?(?: (?:to|by|till|until|at|on|for))?|try|go (?:for|with)|i(?:'d| would) (?:rather|prefer|like)|i (?:want|meant?|need)|it (?:should|needs to|has to) be)(?:[,.:]\s*|\s+|$))/i;
const TAIL = /[\s,.!?]*(?:(?:\s|,)(?:please|instead|then|actually|thanks|thank you|though|if (?:you|we|i|it) can|if possible|i think|maybe|perhaps|would be (?:better|good|great|fine|nice)|is (?:better|fine)|works(?: better)?|for me|rather))?[\s,.!?]*$/i;
/** Something a little different, with nothing said of what. */
const LIKE = /^(?:(?:a|an|the|it|something|much|far|even|slightly|rather|somewhat|a (?:little|bit|lot|touch)|bit|be)\s+)*(?:shorter|longer|earlier|later|sooner|warmer|cooler|kinder|friendlier|firmer|funnier|politer|plainer|simpler|cheaper|bigger|smaller|quicker|slower|easier|harder|gentler|(?:less|more) (?:formal|friendly|polite|casual|detail(?:ed)?|serious|fun)|(?:less|more))(?: (?:one|version|than that))?$/i;
/** So many of something, or so much. */
const MANY = new RegExp(`^(?:(?:for|about|around|only|just|up to|at least|at most|under|over|less than|(?:no )?more than)\\s+)*(?:[£$€]\\s?\\d[\\d,.]*|${NUM}(?:\\s?(?:quid|pounds?|people|of (?:us|them)|guests|places|km|k|kilomet(?:re|er)s?|miles?|mi|%|percent|kg|g|grams?|ml|lit(?:re|er)s?|nights?|times|watts?|w|o'?clock|metres?|m|pages?|words?|lines?|sentences?))?)$`, 'i'), SMALL = /\b(?:at|on|to|for|from|by|around|about|till|until|then|it|maybe|later|earlier|sooner|long|the|a|an|of|and|or so|ish|only|just|shorter|longer|less|more|back|forward|before|after|in|any ?time|under|over|at most|than)\b/gi;
export const stripped = (text: string): string => { let s = even(text); for (let i = 0, was = ''; i < 6 && was !== s; i++) { was = s; s = s.replace(LEAD, '').replace(TAIL, '').trim(); } return s; };
/** What's asked for when one of those is asked for as a question: "what about nine?" */
export const wanted = (text: string): string => { const s = even(text), m = ABOUT.exec(s) ?? COULD.exec(s); return m ? s.slice(m[0].length) : s; };
/** A time, a day, a length, an amount or a number and nothing else, or how it should be different: "nine then", "Sunday instead", "a bit shorter". */
export function onlyHow(text: string, c: Clock): boolean {
  const s = stripped(clocked(text)); if (!s || s.length > 60) return false; if (LIKE.test(s) || MANY.test(s)) return true; const w = readWhen(s, c); if (!w.day && !w.time && !w.minutes && !w.part && !w.repeat && !w.at && !w.wrong) return false; const left = w.rest.replace(SMALL, ' ').replace(/[^\p{L}\d]+/gu, ' ').trim();
  // ("Sunday nine", where the hour's a word by itself)
  return !left || new RegExp(`^${NUM}$`, 'i').test(left);
}

/* ---- which it is ---- */
/** It begins something of its own, however short it is. */
const OWN = /^(?:please )?(?:find|look (?:up|for|at)|search|show|open|play|plan|write|draft|draw|make (?:me|us|a|an|my|the)|give (?:me|us)|get|start|begin|tidy|sort out|organi[sz]e|check|read|list|work out|help)\b/i, THEIRS = /\b(?:my|our) \p{L}+/iu;
/** Something short to be different on a page with nothing to keep: "there's six of us", "swap the cream for something lighter". It names no other day, nobody else, and nothing of theirs that isn't there. */
function tweaks(s: string, on: Minded, c: Clock): boolean { if (s.split(' ').length > 12 || OWN.test(s) || namesElse(s, on, c)) return false; const its = THEIRS.exec(s)?.[0], had = wordsOf(readOn(on), true); return !its || [...wordsOf(its, true)].every((w) => had.has(w)); }
const ASKS = /^(?:(?:who|what|when|where|why|how|which|whose|will|is|are|am|was|were|can(?!'t)|could|do(?! not\b)|does|did|should|shall|would|has(?! to\b)|have (?:i|you|we|they)|any (?:chance|idea)|tell me|show me|explain|remind me (?:what|when|where|why|how|who))\b|(?:isn't|aren't|won't|can't|couldn't|doesn't|didn't|wouldn't|shouldn't|don't) (?:i|you|we|they|he|she|it|that|this|there|the|my|our)\b)/i;
/** It's a question, whether or not they've put the mark. */
export const isAsking = (text: string): boolean => { const s = plainly(text); return /\?\s*$/.test(s) || ASKS.test(s) && !/^remind me to\b/i.test(s); };
/** A way of asking for one of those: "what about nine?", "can it be eight?", "could you make it nine?" */
const ABOUT = /^(?:and |so |but |ok(?:ay)?,? )?(?:what|how) about(?: (?:doing|making|having|going) (?:it|that))?\s+/i, COULD = /^(?:and |so |but |ok(?:ay)?,? )?(?:(?:can|could|should|shall|would|will|might) (?:it|that|this|we|you|i|they)|(?:can|could|shall|would|might) (?:the|my|our|his|her|their) (?:[^\s,?]+ ){1,5}?(?=(?:be|start|go|move|have) ))(?: ?(?:just )?(?:be|start|go|do|say|have|go for|make (?:it|that)|move (?:it|that)(?: to)?|push (?:it|that)(?: (?:to|back))?|change (?:it|that)(?: to)?|try|work))?(?:\s+(?:at|on|for|to|by))?\s+/i;
/** A question that asks for it to be otherwise: "can the swim be before work". */
export const asksTo = (text: string): boolean => { const s = plainly(text); return /^(?:can|could|shall)\b/i.test(s) && COULD.test(s) || /^(?:why (?:not|don't we)|any chance)\b/i.test(s); };
/** Politely asked to be done: "could you tell Ada". What comes of that is never thrown away as an answer's own. */
const ASKED = /^(?:(?:please|and|so|also|then),? )*(?:(?:can|could|would|will) you|(?:can|could|shall|should) (?:we|i) (?=(?:also |just )?(?:add|move|push|bring|change|swap|invite|leave|skip|drop|have|put|send|tell|ask|do|book|write)\b))\s*(?:please |also |just |maybe )*/i, EXPLAINS = /^(?:tell|show|remind|explain|say|see|check|find out|look (?:up|at)|work out|think)\b(?! (?:ada|him|her|them)\b)/i;
const TELLS = /^(?:tell (?!me\b)|let [\p{L}' ]{2,40} know\b|message |text |e-?mail |send |write (?:to |back)|reply |invite |ask (?!me\b)|add |remind me\b|book |ring |don't forget |put (?:a|an|the|some|my)?\s?.{2,60}\b(?:in|on|after|before|at)\b|get me |buy )/iu, MORE = /^(?:and|also|plus|as well as)\b[, ]*/i;
const LESS = /^(?:but |and |no,? |just )*(?:not |without |leave (?:out|off) |leave .{1,60} (?:out|off|alone)$|don't |do not |skip |drop |lose |remove |take .{1,60} (?:out|off|away)$|take (?:out|off|away) |(?:i |we )?(?:can't|cannot) (?:do|make|manage) |no need (?:for|to) |nothing (?:on|before|after|later|earlier|at|in)\b|no (?:longer|later|earlier|more) than |never |keep .{1,40} (?:free|clear)$|(?:mon|tues|wednes|thurs|fri|satur|sun)days?(?:'s| is| are) (?:out|off|no good)$)/i, NOT = /^(?:but |and |no,? |just )*(?:not (?:sure|yet|really|now|bad|at all|that i|particularly)\b|don't (?:know|think|mind|worry|you|forget)\b)/i;
/** All that's on a page to be read, for whether something's of it. */
export const readOn = (m: Minded): string => { const { reply: r, change: c } = m, out: string[] = [m.asked, r?.title ?? '', r?.says ?? '', ...m.finds.flatMap((f) => [f.title, f.detail ?? ''])]; for (const b of [...r?.blocks ?? [], ...c?.blocks ?? []]) out.push(b.b === 'words' || b.b === 'wrote' ? `${'title' in b ? b.title ?? '' : ''} ${b.text}` : b.b === 'draft' ? `${b.to} ${b.text}` : b.b === 'rows' ? b.items.map((x) => `${x.title} ${x.detail ?? ''} ${x.face?.name ?? ''}`).join('\n') : b.b === 'finds' ? b.items.map((x) => `${x.title} ${x.detail ?? ''}`).join('\n') : b.b === 'list' ? `${b.title ?? ''} ${b.items.join('\n')}` : b.b === 'table' ? [b.title ?? '', ...b.rows.map((x) => x.join(' '))].join('\n') : b.b === 'figures' ? b.items.map((x) => x.label).join('\n') : ''); return out.join('\n'); };
const DOES = new Set(['find', 'plan', 'write', 'open', 'make', 'show', 'move', 'look', 'like', 'good', 'great', 'nice', 'want', 'need', 'thank', 'thanks', 'that', 'this', 'last', 'next', 'same', 'other', 'sound', 'work', 'please', 'really', 'more', 'tidy']);
const THIS = /\b(?:it|it's|that's)\b|\b(?:that|this)(?:'s)?\b(?=\s*(?:$|[?.,!]|(?:is|was|will|would|be|for|too|take|start|end|go|enough|ok(?:ay)?|then)\b))/i;
/** It names a day, somebody or something that's nowhere on the page. */
export function isAway(text: string, on: Minded, c: Clock): boolean {
  // (said of “it”, with something waiting for them, it's of that: staying on the page takes nothing away)
  const s = plainly(text); if (on.change && on.state === 'made' && THIS.test(s)) return false; const had = wordsOf(readOn(on), true), of = [...wordsOf(s, true)].filter((w) => !DOES.has(w)); return of.length > 0 && of.filter((w) => had.has(w)).length * 2 < of.length || namesElse(s, on, c);
}
/** Another day, or somebody or somewhere that isn't on it. */
function namesElse(s: string, on: Minded, c: Clock): boolean { const had = wordsOf(readOn(on), true), w = readWhen(s, c, { asks: true }), days = new Set([on.day, on.change?.day]); return !!w.day && !w.assumed && !days.has(w.day) || namesIn(s.replace(/^\W*\p{L}+/u, '')).some((n) => ![...wordsOf(n.put, true)].some((x) => had.has(x))); }
const THANKS = /^(?:(?:yes|yeah|yep|ok(?:ay)?|good|great|lovely|perfect|brilliant|nice|cool|fine|thanks|thank you|cheers|please|send (?:it|that)|go (?:on|ahead)|do it)\b[\s,.!]*)+$/i;
/** Whether what's said keeps something from going to somebody, said while it still can. Whatever's said does, as what's gone can't be brought back and one that's stopped is a press from going: all but a yes, a question that asks for nothing to be different, one thing more, or the start of something of its own. And never where there's a no in it. */
export function stopsIt(text: string, on: Minded | undefined, c: Clock): boolean {
  const s = even(text); if (REFUSES.test(s)) return true; const t = plainly(s); if (!t || THANKS.test(t)) return false; const { sort } = sortOf(t, on, c); if (isAsking(t)) return sort === 'change' || asksTo(t); return sort !== 'add' && !(OWN.test(t) && !THIS.test(t));
}
/** `on`: the page it was said on. `sure`: nothing that comes of asking could show it to be another. */
export function sortOf(text: string, on: Minded | undefined, c: Clock): { sort: Sort; sure: boolean } {
  if (!on) return { sort: 'new', sure: true }; const s = plainly(text), waits = !!on.change && on.state === 'made', is = (sort: Sort, sure = true) => ({ sort, sure }); if (!s) return is('ask', false);
  // (somebody else's words are in it, or something they've had written: it's looked at whole)
  if (/"/.test(s)) return is('ask', false); if (onlyHow(s, c) && !/\?\s*$/.test(s)) return is('change');
  const about = ABOUT.exec(s); if (about && onlyHow(s.slice(about[0].length), c)) return is('change'); const could = COULD.exec(s); if (waits && (could && onlyHow(s.slice(could[0].length), c) || /\?\s*$/.test(s) && onlyHow(s, c))) return is('change');
  // (asked for politely, it's asked for: only what it's to tell them is a question)
  const asked = ASKED.exec(s), as = (asked ? s.slice(asked[0].length) : s).trim(), joined = MORE.exec(as), rest = joined ? as.slice(joined[0].length) : as; if (asked && EXPLAINS.test(rest) && !TELLS.test(rest)) return is('ask');
  if (!asked && !NOT.test(s) && (/\?\s*$/.test(s) && !TELLS.test(rest) || ASKS.test(rest) && !/^remind me to\b/i.test(rest))) return is('ask'); if (LESS.test(rest) && !NOT.test(rest)) return is('change', waits); if (joined && !asked || TELLS.test(rest)) return is('add', waits); if (asked) return is('ask', false);
  return is(!waits && tweaks(s, on, c) ? 'change' : isAway(s, on, c) ? 'on' : 'ask', false);
}
