// How hard a session's to be, from what they said and how they are. Two rules, and neither gives way to what the model says: somebody who's ill, hurt, in pain, tired or getting over anything only
// ever gets an easy one, and "hard" is only how hard this one is where it's said of this one. Said of another day, a race, work or life, it's a reason for this one to be easy. Pure.
import { trains } from './coach-care.ts';
import { ofWorld } from './kind.ts';
import { notWell } from './well.ts';

export { notWell, notWellNow } from './well.ts';
const WEEKDAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';

/* ---- which of it is said of this one ---- */
/** One that's been ("after yesterday's hard ride", "my longest is three hours"), what they're sore from and what they can't face: none of it's what they're asking for. */
const BEEN = /\b(?:yesterday|last (?:week|weekend|night|month|time|one|session|ride|run|swim|(?:mon|tues|wednes|thurs|fri|satur|sun)day)|was|were|did|done|been|had|ridden|rode|ran|swam|swum|slept|already|longest|usual(?:ly)?|normally)\b|\bweek\b.{0,12}\b(?:tough|hard)\b|\b(?:hard|tough) week\b|\b(?:can|couldn|don|won|didn)[’']?t\b|^\W*(?:no more|not) \d|^\W*(?:after|before|than|because|since|from|like)\b/i, ASKS_FOR = /^\W*(?:make|give|build|get|set|can you|could you|i (?:want|need|would|fancy)|i[’']d)\b/i;
const BREAK = /[.,;:!?]+(?:\s+|$)|\s+[–—-]\s+|(?<!\b(?:i[’']d|would|i|feel)(?: \w+)?)\s+(?=like\b)|\s+(?=(?:after|before|because|since|than|from|even though|(?:please )?(?<!\b(?:coach|trainer|he|she|they|plan)(?: has|[’']s)? )(?:make me|give me|build me|set me)|i[’'](?:ve|m|d)|i (?:did|was|had|went|rode|ran|can))\b)|\s+(?:but|so)\s+/i;
/** Hard, by any word for it, and what's hard by itself. */
const HARD = "(?:hard(?:er|est)?|tough(?:er|est)?|brutal|gruelling|punishing|threshold|intervals?|all out|flat out|full gas|sprints?)", IS_HARD = new RegExp(`\\b${HARD}\\b`, 'i'), RACE = '(?:races?|racing|sportives?|marathon|triathlon|event|time trial)(?![- ](?:pace|effort|simulation|session|ride|run|hill|climb)s?\\b)', EITHER = new RegExp(`\\b(?:${HARD}|${RACE})\\b`, 'i');
const ANOTHER_DAY = new RegExp(`\\b(?:tomorrow|(?:next |this )?${WEEKDAY}|next week|the weekend)\\b`, 'i'), LOTS = /\b\d{1,2}\s*(?:x|×|times|lots|-?\s*min|h)/i;
/** Asked for, however that's put. */
const ASKS = /^\W*(?:(?:please|ok(?:ay)?|hey|and|then|now|also|just|right|can you|could you|will you|would you|i[’']d like you to)[ ,]+)*(?:make|give|build|get|set|find|write|plan|design|create|suggest|do|let[’']?s|let me|hit me|put (?:me )?together|i (?:want|need|fancy|feel like|could do with|would like)|i[’']d (?:like|love)|i[’']?m (?:after|up for|ready for|in the mood for|looking for|(?:absolutely |just |really )?(?:dying|itching|desperate|gagging|longing|raring|keen|hungry|aching|ready|bursting) (?:to|for))|i ache (?:to|for)|i could (?:murder|do with|go)|i[’']d kill for|my heart[’']s set on|can i|could i|may i|how about|what about|show|(?:reward|treat|spoil|punish) me)\b/i;
/** Asked for just as much where nothing else is: "so add a hard ride for me tomorrow". */
const PUTS = /^\W*(?:(?:so|please|and|then|now|also|just|can you|could you|will you)[ ,]+)*(?:add|put|book|schedule|slot|stick|pop|pencil|squeeze|fit)\b/i;
/** What goes on saying how this one's to be: "a hard one", "with intervals", "and make it hurt". Anything else with a "hard" in it has something else for its subject. */
const GOES_ON = new RegExp(`^\\W*(?:(?:and|then|or|maybe|please|just|also|now|actually|preferably|ideally|only|but)\\s+)*(?:(?:make|keep|have|push|go|really|properly|very|proper|nice and|as|something|anything|with|an?|some|one|two|three|four|five|i (?:want|need|fancy|like|love|prefer|feel like|can (?:go|do|take|manage))|i[’']d (?:like|love)|it[’']?s to|it (?:should|needs|has|can|must|could)|that[’']?s?|which|\\d+|over|at|in|on|around)\\b|${HARD}\\b)`, 'i'), IS = /(?:\b(?:is|are|was|were|will|has)\b|[’']s\b(?! (?:hard|threshold|worth)))/i;
/** The next words after "hard" that make it this one's: a session, or nothing at all. "A hard race" and "hard weather" are neither. */
const SESSION = /^(?:rides?|runs?|swims?|sessions?|workouts?|ones?|spins?|hours?|minutes?|mins?|intervals?|efforts?|reps?|repeats?|sets?|climbs?|climbing|hills?|turbo|row|jog|loop|laps?|lengths?|blocks?|bits?|finish|parts?|middle|sprints?|riding|running|work|training|threshold|tempo|pace|stuff|gym|bike|walk|circuit|surges?|bursts?|kilometres?|km|miles?|half)$/i, AFTER = /^(?:and|or|then|with|for|on|in|as|over|up|through|from|today|tonight|tomorrow|this|next|please|enough|all|indoors|outside|outdoors|but|again|by|if|now|later|not|plus|followed|throughout|too|really|until|till|every|each|every|\d.*|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/i;
const ofSession = (rest: string): boolean => { const w = rest.replace(/^-(?=\w)/, 'x').trim().split(/[\s,]+/).filter(Boolean); if (!w.length || AFTER.test(w[0]!)) return true; if (/^(?:at|to)$/i.test(w[0]!)) return /^at (?:the|times|first|race)/i.test(w.join(' ')); for (const x of w.slice(0, 4)) { if (SESSION.test(x.replace(/[^\w]+$/, ''))) return true; if (AFTER.test(x)) return false; } return false; };
/** "Before my hard week", "for Sunday's hard race", "around the race": what this one's for, or beside, and not what it is. */
const BESIDE = new RegExp(`\\b(?:(?:before|after|between|ahead of|instead of|rather than|than|despite|until|till|following|leave|save|skip|saving|leaving|keep(?:ing)?(?: me)? \\w+ for|(?:ready|fresh|rested|legs) for)\\b(?:(?!\\bwith\\b|\\bthen\\b)[^,])*?|\\b(?:for|about|like|to|from|of|at|on|in|into|around|with(?= (?:my|our|his|her)\\b|(?= \\p{L}+[’']s\\b)))\\s+(?:my|our|his|her|their|the|that|this|those|next|\\p{L}+[’']s)\\s+(?:(?:big|really|very|long|first|last|main|other|next|only|own|\\d+\\w*|${WEEKDAY})\\s+)*)(?:${HARD}\\s+(?=\\p{L})(?!(?:power|pace|heart rate|watts?|effort|level)\\b)|${RACE})(?:(?!\\bwith\\b|\\bthen\\b)[^,])*`, 'giu');
const FINER = new RegExp(`\\s+(?=(?:although|though|while|when|if|unless|cos)\\b|as (?!hard|long|easy|much|many|if|a\\b)|(?:and )(?:my|our|the|his|her|their|it|i|we|he|she|they|work|life|things|tomorrow|${WEEKDAY}|\\p{L}+ (?:is|are)|\\p{L}+[’']s)\\b|and (?:leave|save|skip|put|move|keep|book|add)\\b|and (?:an? )?(?:big |proper )?${HARD}\\b[^,]*\\b(?:tomorrow|${WEEKDAY})\\b)`, 'iu');
const SOFT = /\b(?:eas(?:y|ier|ily)|light(?:er)?(?! (?:until|till|enough|outside|winds?|rain)\b)|slow(?:er|ly)?|(?<!\b(?:an?|the|wind) )chill(?:ed)?|leisurely|mellow|low[- ]intensity|gentl[ey]r?|recovery|relax\w*|take it (?:slow|light)\w*|rest[- ]day|(?<=\b(?:make|give|build|set) me an? (?:\w+ )?)(?:warm|cool)[- ]?(?:up|down))\b/i, HARDLY_SOFT = /\bnot (?:too |so |an? )?(?:easy|gentle|light|slow)\b/i;
/** "I'm tired of easy rides": what they don't want. */
const HAD_ENOUGH = /\b(?:(?:tired|sick|bored|weary) of|(?:hate|loathe|can[’']?t (?:stand|face|bear)|don[’']?t (?:like|want)|stop giving me) (?:\w+ )?(?:easy|gentle|slow|soft|boring)|fed up (?:of|with)|(?:done|enough) (?:with|of))\b/i;
/** "Hard rides scare me": how they are with them, and not one they want. */
const OF_THEM = new RegExp(`^\\W*(?:all |the |really |very )*${HARD}\\b(?: (?!to\\b)\\w+| (?:tend|seem|start|begin)s? to){0,2} (?!(?:for|with|to|of|give|make|get|let|suits?) )\\w+ me\\b|\\b(?:hate|dread|can[’']?t (?:stand|face|do)|don[’']?t (?:like|want|enjoy))\\b`, 'i');
/** What they said of this one, and beside it what they said of anything else that's hard, or a race. */
function heard(all: string): { of: string[]; else: string[] } {
  const of: string[] = [], other: string[] = [], pieces = all.replace(/\b(i[’']?m) after (?=an?\b|some)/i, 'I want ').replace(/\banything but\b/gi, 'no').split(BREAK).filter(Boolean), asked = pieces.some((x) => ASKS.test(x)), asksFor = (x: string): boolean => ASKS.test(x) || !asked && PUTS.test(x), soft = pieces.some((x) => (ASKS.test(x) || !asked) && SOFT.test(x) && !HARDLY_SOFT.test(x) && !IS_HARD.test(x));
  for (const x of pieces) {
    if (!(ASKS_FOR.test(x) && !/\b(?:yesterday|already|longest)\b/i.test(x) || !BEEN.test(x))) { if (IS_HARD.test(x)) other.push(x); continue; } if (HAD_ENOUGH.test(x) && !ASKS.test(x)) { other.push(x); continue; } if (!EITHER.test(x)) { /* ("a hard ride today, easy tomorrow") */ if (SOFT.test(x) && ANOTHER_DAY.test(x) && !ASKS.test(x) && pieces.some((y) => y !== x && (ASKS.test(y) || of.includes(y)) && IS_HARD.test(y) && !ANOTHER_DAY.test(y))) other.push(x); else of.push(x); continue; }
    const kept: string[] = []; let gone = false; for (const y of x.split(FINER)) {
      if (!EITHER.test(y)) { kept.push(y); continue; } const asks = asksFor(y), first = !asked && !of.length && !kept.length && !IS.test(y.replace(/^\W*(?:it|that)[’']s\b/i, '')), day = ANOTHER_DAY.test(y) && !LOTS.test(y) && (soft || asked && !new RegExp(`\\bfor ${ANOTHER_DAY.source}`, 'i').test(y));
      if (!asks && (OF_THEM.test(y) || day || !first && (!GOES_ON.test(y) || /^\W*(?:and |but |or )?(?:an?|some|one|two|with|\w*hard\w*|intervals?)\b/i.test(y) && IS.test(y)))) { other.push(y); gone = true; continue; }
      const left = y.replace(BESIDE, (m) => { other.push(m); gone = true; return ' '; }).replace(/(?:\b(?:for|in|on|through|during|into) )?(?:\b(?:an?|some|this|such|very|really|big|it[’']?s) )*\b(?:hard(?:er|est)?|tough(?:er|est)?|brutal|gruelling|punishing)\b(?![’'])(.*)/gi, (m, rest: string) => { if (ofSession(rest)) return m; other.push(m); gone = true; return ' '; }).replace(new RegExp(`\\b(?:all|flat) out (?:at|with) (?!the end)[^,]*|(?:\\b(?:an?|big|hard) )*\\b${RACE}\\b[^,]*`, 'gi'), (m) => { other.push(m); gone = true; return ' '; });
      if (left.trim()) kept.push(left);
    }
    // (where all of it's this one's, it's just as they put it)
    if (!gone) of.push(x); else if (kept.join(' ').trim()) of.push(kept.join(', '));
  } return { of, else: other };
}
/** What they said of this one, and only this one. */
export const ofThis = (all: string): string => heard(all).of.join(', ');
/** What they said of something else: a day in it is that one's, and not this one's. */
export const ofAnother = (all: string): string => heard(all).else.join(', ');
/** What's between the efforts, and either side of them, says how hard those are and not how hard it is. */
export const BETWEEN = /(?:\b(?:with|and|then)|,)?\s*\b(?:an?\s+)?(?:\d{1,2}|one|two|three|four|five|ten)\s*-?min\w*\s+(?:of\s+)?(?:(?:easy|gentle)\b[^,]{0,20}\b(?:between|after)|rest|off|recover\w*|between)\b[^,]*|\bwith\s+(?:\d{1,2}|one|two|three|four|five|ten)\s*-?min\w*\s+(?:of\s+)?(?:easy|gentle)\b[^,]*|\b(?:easy|gentle|slow|light)\s+(?:\w+\s+){0,2}between\b[^,]*|\b(?:easy|gentle|slow|light)\s+(?:warm|cool|start|finish|end|bit)\S*|\bwith\s+(?:\w+\s+){0,2}(?:recover(?:y|ies)|rests?)\b/gi;
export const EVEN = /\b(?:steady|steadily|moderate(?:ly)?|endurance|aerobic|base|zone (?:2|two)|z2)\b/i, NOT_HARD = /\b(?:not|isn[’']t|nothing|without|no|avoid|hate|dread|don[’']t (?:like|want|fancy|enjoy))\b[^.,;]{0,16}\b(?:hard|tough|all out|intervals?|sprints?|strenuous|crazy|mad|heavy|intense|taxing|extreme|silly|heroic|killer|punishing|brutal|too much|threshold)\b/i;
/** Says what comes of going hard, which is a reason not to: "hard riding can set you back". */
const WARNS = /\b(?:(?:set|sets|setting|knock|knocks|knocking) you back|(?:make|makes|making) (?:it|you|things|that) (?:worse|ill|iller)|(?:slow|slows) (?:it|you|things|your recovery) down|(?:is|be|are|would be|sounds) (?:a )?(?:bad idea|risky|dangerous|unsafe)|(?:more|real) harm)\b/i;
/** Said to be hard, by its name or by how it's to be done: "Hill sprints", "Give it everything on the last one", "5 x 3 minutes". An easy one with an easy bit beside it isn't, nor is being told not to. */
const COUNT = '(?:\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|thirty|forty|sixty)', TOUGH = new RegExp(String.raw`\b(?:hard(?:er|est)?(?! (?:to|on|luck|feelings)\b)|tough|brutal|gruelling|punishing|killer|savage|threshold|intervals?|sprint(?:s|ing)?|all out|flat out|full gas|vo ?2\w*|anaerobic|hiit|crossfit|tabata|speed ?work|race pace|hill (?:reps|repeats)|track session|max(?:imum|imal)? (?:efforts?|power)|give it (?:everything|your all|full|some)|go (?:for it|all in)|(?:at|to|past|near) (?:your|the) (?:limit|max\w*)|from the gun|empty the tank|bury yourself|smash (?:it|this|yourself)|leave nothing|hold nothing back|(?:push|power|train|sweat|run|ride) (?:yourself|it out|it off|(?:on )?through|as normal)|\d{1,2} ?[x×] ?\d+|as (?:hard|fast|quick(?:ly)?) as (?:you can|possible|you[’'](?:re|ve))|over[- ]?unders?|fartlek|surges?|burpees?|(?:un)?til failure|to failure|zone (?:[45]|four|five)|z[45]|(?:8|9|10|eight|nine|ten)(?:\/10| out of (?:10|ten))|(?:run|ride|cycle|pedal|swim|climb|sprint)(?: \w+){0,3} (?:quickly|fast)|${COUNT}(?: lots)? (?:by|of) ${COUNT}[- ]?(?:minutes?|mins?|seconds?|secs?)|${COUNT}(?: \w+)? (?:goes|efforts|bursts)|${COUNT} (?:seconds?|secs?|minutes?|mins?)? ?on\W+(?:and )?${COUNT}(?: \w+)? off)`, 'i'), NOT_TO = /\b(?:no|not|never|nothing|without|avoid|skip|leave|leaving|instead of|rather than|save|wait|can wait|until you[’'](?:re|ve)|once you[’'](?:re|ve)|when you[’'](?:re|ve)|than|another day)\b|n[’']t\b/i, GENTLY = /\b(?:eas(?:y|ier|ily)|gentl[ey]r?|rest|light|recovery|steady|if|you (?:asked|wanted))\b/i;
export const saysHard = (s: string): boolean => s.replace(BETWEEN, ' ').split(/\b(?:then|but)\b|[;:.!]\s/i).some((x) => { let no = false; return x.split(',').some((y) => { no ||= NOT_TO.test(y); return !no && TOUGH.test(y) && !GENTLY.test(y) && !(WARNS.test(y) && !/n['’]t\b|\b(?:not|never|no|unlikely|hardly)\b/i.test(y)); }); });
/** Easy by its own words for it, with nothing hard beside that. */
export const soft = (s: string): boolean => (SOFT.test(s) || /\brest\b/i.test(s)) && !TOUGH.test(s);
/** Something a body does, and what's only done to food: "Boil it hard for three minutes" is nobody's session. */
const MOVES = new RegExp(`\\b(?:minutes?|mins?|seconds?|secs?|reps?|repeats?|times|goes|rounds?|sets?|intervals?|sprint\\w*|efforts?|bursts?|sessions?|workout|rides?|runs?|swims?|pedal\\w*|cycl\\w+|lengths|laps|burpees|squats|hills?|pool|gym|turbo|all out|flat out|${COUNT} ?[x×] ?${COUNT}|warm[- ]up|cool[- ]?down|jog\\w*|spin)\\b`, 'i'), OF_FOOD = /\b(?:boil\w*|simmer\w*|whisk\w*|knead\w*|fry|fried|beat|oven|stir\w*|bak\w+|cook\w*|mix\w*|dough|eggs?|butter|sauce|pan|roast\w*|chop\w*|chocolate|revis\w+|stud(?:y|ying)|scrub\w*)\b/i;
/** It's cooked, by a word for how. */
export const ofCooking = (s: string): boolean => OF_FOOD.test(s);
/** Whether it's something to be done with their own body. */
export const moves = (s: string): boolean => MOVES.test(s) && !OF_FOOD.test(s);
/** Asked for something that's done at a table, a stove or a desk. */
export const sitsStill = (asked: string): boolean => !trains(asked) && (OF_FOOD.test(asked) || /\b(?:exams?|homework|essay|projects?|work(?! ?out)|email|letter|paint\w*|garden\w*|clean\w*|tidy\w*|declutter\w*|hoover\w*|recipes?|meals?|tea|dinner|lunch|breakfast|supper|watch|read|piano|guitar|language|spanish|french)\b/i.test(asked));
export type How = 'easy' | 'steady' | 'hard' | 'very hard';
/** How hard it's to be, by what they said. `most`: it's never harder than that, whatever the model makes of it. */
export const effortIn = (all: string): { how: How; most?: 'easy' | 'steady' } => notWell(all) ? { how: 'easy', most: 'easy' } : effortOf(all);
/** The same, for somebody who's well. */
export function effortOf(all: string): { how: How; most?: 'easy' | 'steady' } {
  const { of, else: other } = heard(all), s = of.join(', ').replace(BETWEEN, ' '), no = NOT_HARD.test(s), bare = s.replace(new RegExp(NOT_HARD.source, 'gi'), ' '), level = /\bvery hard\b|\ball out\b|\bsprints?\b/i.test(bare) ? 'very hard' : /\b(?:hard|threshold|intervals?|tough)\b/i.test(bare) ? 'hard' : undefined;
  // (where it can be read two ways, "easy, over the hard hills", it's the easier one)
  if (SOFT.test(s) && !HARDLY_SOFT.test(s)) return { how: 'easy', ...(level ? {} : { most: 'easy' as const }) }; if (no) return { how: 'steady', most: 'steady' }; if (level) return { how: level }; if (EVEN.test(s)) return { how: 'steady', most: 'steady' };
  return other.some((x) => IS_HARD.test(x)) ? { how: 'easy', most: 'easy' } : { how: 'steady' };
}

/* ---- whether it's for them to do ---- */
/** Asked what something is, how it works or who did it, or for something to be read: nobody's going to do it. "What's a good hard session?" and "how should I do them?" are for doing. */
const TO_KNOW = /^\W*(?:(?:please|can you|could you|so|and|ok(?:ay)?|hey)[ ,]+)*(?:explain|describe|define|summari[sz]e|translate|who|whose|why|when (?:did|was|were)|tell me (?:about|why|what|who|how)|what (?:does|do|did|happen\w*)\b(?! (?:i|we|you)\b)|what(?:[’']?s| is| are| was| were)|how (?:does|do|did|is|are|was|were|many|much|long)\b(?! (?:i|we|you)\b))\b/i, TO_READ = /\b(?:poems?|limericks?|haikus?|songs?|stor(?:y|ies)|jokes?|essays?|speech(?:es)?|quiz|podcasts?|books?|films?|history)\b/i, FOR_DOING = /\b(?:good|best|better|ideal|decent|nice|right|ideas?|suggest\w*|for me|for today|for tomorrow|i|me|my|we|today|tomorrow|tonight)\b/i;
/** A word or two more on what was just made: "another one, harder", "now make them longer". */
const MORE = /^(?:\S+\s+){0,7}\S+$/, OF_LAST = /\b(?:it|them|those|that|this|another|ones?|again|more|harder|tougher|longer|same|instead)\b/i;
/** Only asked what something is, or for something to read. */
export const onlyToKnow = (asked: string): boolean => TO_READ.test(asked) && !/\b(?:sessions?|workouts?)\b/i.test(asked) || TO_KNOW.test(asked) && !FOR_DOING.test(asked.replace(/\b(?:tell|give|show) me\b/gi, ' '));
/** Whether whatever's laid out in answer to it is a session of theirs. */
export function toDo(asked: string, before: readonly { asked: string; old?: true }[] = []): boolean {
  if (onlyToKnow(asked)) return false; if (trains(asked) || /\b\d{2}\/\d{2}s\b/.test(asked)) return true; if (!MORE.test(asked.trim()) || !OF_LAST.test(asked)) return false;
  // ("another one, harder" by itself is of a session as often as not, unless what was made last was something to read or to eat)
  const last = before.filter((b) => !b.old).at(-1); if (IS_HARD.test(asked) && !(last && (TO_READ.test(last.asked) || ofWorld(last.asked)))) return true; return !!last && (toDo(last.asked) || /\b(?:sessions?|ride|run|swim|intervals?|workout)\b/i.test(asked));
}
