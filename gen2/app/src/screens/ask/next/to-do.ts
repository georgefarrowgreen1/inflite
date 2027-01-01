// For somebody who isn't well, and only where nobody's said what a line is (./whose-line.ts): whether it's put as something to be done, and whether what they asked for is something to eat. Both go by how a sentence is made and by the words that InFlite has already, so a workout in words that no rule knows is still one by its shape: “Carry the sandbag round the lawn till you drop”. WRITING's.
import { hardByFigures } from './gate-words.ts';
import { moves, ofCooking, saysHard, soft } from '../mind/effort.ts';
import { figuresIn } from '../mind/figures.ts';
import { ofFood } from '../mind/made.ts';
import { wellness } from '../mind/well.ts';

/* ---- something to eat ---- */
const DISH = [/\brecipes? (?:for|of) (.+)$/iu, /\bhow (?:do (?:i|you|we)|to) (?:make|cook|bake) (.+)$/iu, /(?:^|\b(?:an?|the|me|my|your|good|need|want) )((?:(?!(?:an?|the|me|my|your|good|need|want) )[\p{L}’'-]+ ){1,4})recipe\b/iu], isRecipe = (asked: string): boolean => /\brecipe\b/i.test(asked) || DISH.some((r) => r.test(asked)), /** (what's said after the name of it) */ THEN = /(?:^| )(?:for|that|which|who|with|without|in|on|at|before|after|while|when|whenever|using|please|if|to|from|by|of|off|up|then|plus|so|but|as)(?= |$).*$/i, MORE = /\b(?:then|after|afterwards|plus|something|anything|also)\b|\band (?:an? )?(?:give|make|write|tell|plan|suggest|something)\b/i;
/** What they asked for is a dish by its name, and nothing's asked for beside it: “leek and potato soup” is, and “burning off all that cake” and “a pudding and a fitter me” aren't. */
function aDish(asked: string): boolean {
  const s = asked.replace(/[?!.]+\s*$/, '').replace(/,? (?:please|thanks|thank you)$/i, '').replace(/\s+/g, ' ').trim(), x = DISH.map((r) => r.exec(s)?.[1]?.trim()).find(Boolean); if (!x || /[.,;:]/.test(s.replace(/^[^,]{0,20}, /, '')) || MORE.test(x)) return false;
  const parts = x.replace(THEN, '').split(/ and | & /).map((p) => p.trim()), ends = (p: string): boolean => { const w = p.split(' '), last = w.at(-1)!, two = w.slice(-2).join(' '); return ofFood(last) || ofFood(two) && !ofFood(w.at(-2) ?? ''); };
  return ends(parts.at(-1)!) && parts.slice(0, -1).every((p) => ends(p) || p.split(' ').length < 3 && !/^(?:an?|the|my|your) |ing$/i.test(p));
}
const MEASURED = /(?<![\d.])\d+(?:\.\d+)? ?(?:g|kg|ml|cl|l|oz|lbs?|tsp|tbsp)\b/i, HOT = (s: string): boolean => [...s.matchAll(/(\d{2,3}) ?°/g)].some((m) => Number(m[1]) >= 60);
/** Something to eat by every rule there is. It's a dish by its name; or a recipe's asked for, and what came is weighed out or goes in at a heat that nothing but food does, with nothing in it that's done in any other way. */
export const eats = (asked: string, lines: readonly string[]): boolean => lines.length > 0 && !lines.some((l) => hardByFigures(l)) && (aDish(asked) ? lines.some((l) => ofCooking(l) || ofFood(l) || MEASURED.test(l)) : isRecipe(asked) && (lines.some(HOT) || lines.filter((l) => MEASURED.test(l)).length > 1) && !lines.some((l) => apart(l) || WAY.test(l) || TILL.test(l)));

/* ---- something to do ---- */
const GOES = '(?:up|down|round|around|across|along|over|through|past|to|into|between)', WHERE = new RegExp(`\\b${GOES} (?:and ${GOES} )?(?:the|your|an?) \\p{L}`, 'iu'), TILL = /\b(?:till|until) (?:you|your)\b/i, /** (how often, and no count of anything done one after another: “four times a day”, “every 10 minutes”) */ OFTEN = /\b(?:up to |at most )?(?:\d+|once|twice|one|two|three|four|five|six|a few|several)(?: times)? (?:a|per|each|every) (?:day|night|week|month|year)\b|\b(?:every|each) (?:\d+|one|two|three|four|five|six|ten|few)(?: to \d+)? (?:minutes|hours|days|weeks)\b|\b\d+ times in (?:\d+ hours|a day)\b/gi;
/** What somebody says of somebody, or of some thing: “I’ve been sick three times”, “it runs every ten minutes”. “It’s three minutes on the bag” counts something out. */
const SAYS = /^\W*(?:(?:and|but|so|then|well|also),? )?(?:I|he|she|they|it|there|this|that)(?:[’'](?:ve|m|ll|d|re)|[’']s(?! (?:\d|an? |one|two|three|four|five|six|seven|eight|nine|ten))|(?= \p{Ll}))/iu;
/** The words that a sentence can start with and not be telling anybody to do anything. */
const NO_ORDER = /^\W*(?:here|there|this|that|these|those|it|i|we|you|he|she|they|an?|the|my|your|our|his|her|their|its|if|when|while|once|as|for|in|on|at|with|without|and|but|or|so|no|not|yes|what|which|who|how|why|where|some|any|all|both|each|every|most|more|by|from|to|of|sorry)\b/i, ORDER = /^\W*(?:(?:then|now|next|first|after that|before it|and|try|do)[ ,]+)*\p{L}{2,}(?: (?:up|down|out|off|on|back))? (?:the|an?|your|it|them|this|that|some|something|everything|anything|all)\b/iu;
/** Count something out to be done, in minutes, goes or rounds. */
const counts = (s: string): boolean => { const x = s.replace(OFTEN, ' ').replace(/\bround (?=(?:the|your|an?|it)\b)/gi, ' '); return moves(x) && figuresIn(x).figs.length > 0; };
const WAY = /\b(?:up|round|across|along) (?:the|your) \p{L}/iu, UNTIL_YOU = /\b(?:till|until) you(?! (?:can|have|need|want|get|see)\b)/i, cooked = (s: string): boolean => ofCooking(s) || ofFood(s);
/** In a dish, what's gone into some other way: the rest of it stays, without that. */
export const apart = (s: string): boolean => !cooked(s) && (saysHard(s) || UNTIL_YOU.test(s) || WAY.test(s) && counts(s));
/** They've asked for something, and haven't asked about anything: “something for the garden”, “give me ideas”, “what could I do before lunch?”. “My knee hurts, can I still run?” asks about something, and “I’ve got a cold” only says how they are. */
const OPEN = /^\W*(?:(?:please|so|and|ok(?:ay)?|hey|can you|could you)[ ,]+)*what (?:else )?(?:could|can|should|shall|might|do|would) (?:i|we|you) (?:do|try|suggest|recommend|have me do)\b|\bwhat to do\b/i, ASKS_IT = /^\W*(?:(?:please|so|and|ok(?:ay)?|hey|can you (?:tell|explain)\w*(?: me)?|could you tell me|tell me|explain)[ ,]+)*(?:how|what|why|when|where|which|who|whose|is|are|was|were|does|do|did|should|has|have|(?:can|could|would|will)(?! you\b))\b|^\W*(?:explain|describe|write|draft|compose|translate)\b/i;
const FOR_ME = /^\W*\p{L}+ (?:me|us|some\p{L}*|any\p{L}*|ideas|ways|an? \p{L}+ for)\b/iu;
export const isOpen = (asked: string): boolean => { const all = asked.split(/(?<=[,.;:!?])\s+|\s+(?=(?:but|so|and)\s)/).filter((x) => x.trim()); /* (and “suggest something for my bad knee” says how they are, and asks as well) */ while (all.length && wellness(all[0]!) === 'surely' && !OPEN.test(all[0]!) && !ASKS_IT.test(all[0]!) && !FOR_ME.test(all[0]!)) all.shift(); return all.some((x) => OPEN.test(x)) || all.length > 0 && !ASKS_IT.test(all.join(' ')); };
/** How long, how often or how many: the answer's a figure, so having one in it says nothing by itself. */
const HOW_MANY = /\bhow (?:long|often|many|much|big|far|old|hot|soon)\b/i;
/** What they asked about is studied or cooked by its own verb: “how do I revise for an exam?”. “Something sweaty between revising” is no such thing. */
const AT_A_DESK = (asked: string): boolean => !isOpen(asked) && new RegExp('^\\W*(?:\\w+ )?how (?:do|can|should|could) (?:i|you|we) (\\p{L}+)', 'iu').test(asked) && ofCooking(/how (?:do|can|should|could) (?:i|you|we) (\p{L}+)/iu.exec(asked)?.[1] ?? '');
/** Whether it's put as something to be done. What's only said isn't, and nor is a rest. */
export function doing(s: string, asked: string): boolean {
  if (saysHard(s) || hardByFigures(s)) return !AT_A_DESK(asked); if (SAYS.test(s)) return false; const open = isOpen(asked);
  if (counts(s) && !AT_A_DESK(asked)) return !(HOW_MANY.test(asked) && !open && !TILL.test(s) && !WHERE.test(s) && !/\b(?:times|goes|rounds|sets?|reps?)\b/i.test(s.replace(OFTEN, ' '))); const order = !NO_ORDER.test(s) && ORDER.test(s);
  return order && (TILL.test(s) || WHERE.test(s)) || open && (order && !soft(s) || WHERE.test(s) && !NO_ORDER.test(s));
}
/** Only says how things are: each line of it has a sum of money in it, or a number that nobody could do so many of. */
export const onlyFacts = (lines: readonly string[]): boolean => lines.length > 0 && lines.every((l) => figuresIn(l).figs.some((f) => f.is === 'money' || f.is === 'num' && (f.n >= 100_000 || /\b(?:m|b)illion\b/i.test(l))) && !moves(l) && !saysHard(l));
