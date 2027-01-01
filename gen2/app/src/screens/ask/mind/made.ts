// What's asked to be written that has nothing of their own life in it: a recipe, a poem, a table, how something's done. Each sort has a shape of its own
// with only what that sort of thing has in it, as a model fills in whatever it's given a place for: asked for a page that could hold anything, it puts a
// recipe under the title and a reason where there's none. Something to be read as it is (a letter, a poem) isn't put in a shape at all. Pure.
import { cap } from '../../../parts/words.ts';
import type { SheetKind } from '../next/whole-types.ts';
import type { Field } from './types.ts';

const VOICE = 'Plain, warm British English, with British spelling and measures. Real things by name, never “some” or “various”. No exclamation marks and no emoji. Never make up anything about them or people they know.';
type Raw = Record<string, unknown>;
export interface Made { /** the whole of what it's told */ how: string; /** none: it's written as it is */ shape?: readonly Field[]; /** as the page it'd have been, had it been laid out by hand */ page(got: Raw | string): Raw }
const title = (about: string): Field => ({ name: 'title', is: 'text', about });
const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [], pairs = (v: unknown, a: string, b: string) => Array.isArray(v) ? v.flatMap((x) => { const r = x as Raw | null; return r?.[a] ? [{ a: r[a], b: r[b] }] : []; }) : [];
const block = (b: Raw) => ({ about: 'world', ...b });
const COLS = (what: string): Field[] => [{ name: 'first', is: 'text', about: `the first ${what}: the name of the thing` }, { name: 'second', is: 'text', about: `the second ${what}` }, { name: 'third', is: 'text', about: `the third ${what}` }, { name: 'fourth', is: 'text', may: true, about: `a fourth ${what}, only where there’s more to say of each` }, { name: 'fifth', is: 'text', may: true, about: `a fifth ${what}, only where they asked for one` }];
const ANY = /\b(?:write|draft|compose)\b/i;
const LONG: readonly (readonly [RegExp, string])[] = [
  [/\blimerick\b/i, 'It’s five lines: the first, second and fifth rhyme, and so do the third and fourth.'], [/\bhaiku\b/i, 'It’s three lines, of five, seven and five syllables.'],
  [/\b(?:poem|verse|sonnet|song|lyrics)\b/i, 'It’s three verses of four lines each.'], [/\b(?:speech|eulogy|vows|story|essay)\b/i, 'It’s five or six short paragraphs, with a beginning and an end.'],
  [/\b(?:letter|toast|e-?mail|invitation)\b/i, 'It’s two or three short paragraphs.'], [/(?<!\b(?:debit|credit|bank|sim|sd|memory|red|yellow|id|loyalty|library|playing|business|graphics) )\b(?:message|card|caption|reply|joke|text|note)\b/i, 'It’s three or four sentences.'], [ANY, 'It’s as short as it can be and still be whole.'],
];
/** What's cooked. "How do I make a complaint?" and "How do I make a paper aeroplane?" want telling how, and not what goes in and at what heat. */
const FOOD = /\b(?:bread|loaf|rolls?|buns?|cakes?|cupcakes?|muffins?|brownies?|flapjacks?|biscuits?|cookies?|scones?|crumble|tart|quiche|pies?|pastry|pancakes?|crepes?|waffles?|pudding|custard|trifle|cheesecake|meringues?|pavlova|ice cream|sorbet|fudge|toffee|caramel|jam|marmalade|chutney|pickles?|sauce|gravy|stock|soup|broth|stew|casserole|curry|dal|chilli|tagine|risotto|paella|pilaf|rice|pasta|spaghetti|lasagne|bolognese|carbonara|macaroni|noodles?|pizza|dough|batter|dumplings?|dressing|vinaigrette|mayonnaise|pesto|hummus|guacamole|salsa|dip|salad|coleslaw|sandwich\w*|toasties?|omelettes?|eggs?|porridge|granola|yoghurt|cheese|butter|burgers?|meatballs?|sausages?|roast\w*|chicken|beef|lamb|pork|fish|salmon|tofu|falafel|kebabs?|potatoes|mash|chips|wedges|vegetables|smoothie|lemonade|cordial|punch|cocktails?|mulled wine|hot chocolate|dinner|supper|dessert|starter)\b/i;
/** Something to eat's named in it. */
export const ofFood = (asked: string): boolean => FOOD.test(asked);
/** What each is asked for by. A table to sit at, a card to pay with and the plan of a floor have the word in them and want none. */
const RECIPE = /\brecipe\b|\bhow (?:do (?:i|you|we)|to) (?:make|cook|bake)\b/i, TABLE = /(?<!\b(?:dining|kitchen|coffee|chess|pool|dressing|bedside|side|picnic|turn|time|the) )\btable\b(?! (?:tennis|top|cloth|mat|manners|lamp|leg|salt|football)\b)|\bcompar(?:e|ing|ison)\b/i, IDEAS = /\bideas?\b|\bsuggest\w*|\bthings to\b/i, PLAN = /(?<!\b(?:floor|pension|phone|payment|data|insurance|seating) )\bplan\b|\bschedule\b|\broutine\b|\btimetable\b/i;
const HOWS: readonly (readonly [RegExp, Made])[] = [
  [RECIPE, { how: `Somebody has asked for a recipe. Write one that works, for four people unless they said how many. ${VOICE}`, shape: [title('what the dish is called'), { name: 'items', is: 'list', most: 16, about: 'everything that goes in it, one at a time', of: [{ name: 'thing', is: 'text', about: 'one thing that goes in, by name' }, { name: 'amount', is: 'text', about: 'how much of it: in g, ml, spoonfuls or how many, never cups or pounds' }] }, { name: 'steps', is: 'list', most: 10, about: 'what to do, in order', of: [{ name: 'do', is: 'text', about: 'one step: what to do, how hot and for how long' }] }],
    page: (g) => { const r = g as Raw; return { title: r.title, blocks: [block({ kind: 'list', title: 'What you need', items: pairs(r.items, 'thing', 'amount') }), block({ kind: 'steps', title: 'What to do', items: pairs(r.steps, 'do', '') })] }; } }],
  [TABLE, { how: `Somebody has asked for a table. Choose the headings that would be of most use to them, and fill in every cell with a few exact words or a number. ${VOICE}`, shape: [{ name: 'heads', is: 'thing', about: 'the headings of the columns, one or two words each', of: COLS('heading') }, { name: 'rows', is: 'list', most: 14, about: 'a row for each thing that’s in the table', of: COLS('column') }],
    page: (g) => { const r = g as Raw, all = Array.isArray(r.rows) ? r.rows : [], at = (x: unknown, k: string) => String((x as Raw | null)?.[k] ?? '').trim(), /* (a column with nothing down it isn't one, whatever's at the top of it) */ cols = ['first', 'second', 'third', 'fourth', 'fifth'].filter((k, i) => i < 2 || all.some((x) => at(x, k))), cells = (x: unknown) => cols.map((k) => at(x, k)); return { blocks: [block({ kind: 'table', heads: cells(r.heads), rows: all.map(cells) })] }; } }],
  [IDEAS, { how: `Somebody has asked for ideas. Think of eight that are nothing like each other, each a real thing they could go and do or get today. ${VOICE}`, shape: [{ name: 'ideas', is: 'list', most: 8, about: 'the ideas, the best first', of: [{ name: 'idea', is: 'text', about: 'the thing itself, in a few exact words' }, { name: 'why', is: 'text', about: 'one short sentence on it: what makes it good, or how to go about it' }] }],
    page: (g) => { const r = g as Raw; return { blocks: [block({ kind: 'list', items: pairs(r.ideas, 'idea', 'why') })] }; } }],
  [PLAN, { how: `Somebody has asked for a plan. Cover the whole of the time they said, from the first week or day to the last, each building on the one before. ${VOICE}`, shape: [{ name: 'parts', is: 'list', most: 12, about: 'the plan, in order', of: [{ name: 'when', is: 'text', about: 'which week or day, one at a time' }, { name: 'what', is: 'text', about: 'one sentence of under 20 words: exactly what to do then, by name, and for how long' }] }],
    page: (g) => { const r = g as Raw; return { blocks: [block({ kind: 'list', items: pairs(r.parts, 'when', 'what') })] }; } }],
  // (told how long each sort of thing is, it writes a toast in the middle of a birthday message: it's told of only the one they want)
  ...LONG.map(([r, long]): readonly [RegExp, Made] => [r, { how: `Somebody has asked for something to be written, and will use it just as it is. Write only that, as they’d say it themselves, from its first word to its last, with nothing before or after it. ${long} Every sentence says something new. Leave no gap to fill in, like a name in [ ]. ${VOICE}`, page: (g) => ({ blocks: [block({ kind: 'wrote', text: g })] }) }]),
  [/\b(?:explain|how (?:do|does|to|can|would)|why|difference between|tell me (?:about|how|why)|what (?:does|do) .+ mean)\b|\bwhat(?:[’']s| is| are) (?:an?|the difference)\b/i, { how: `Somebody has asked for something to be explained. Say it as a friend who knows it well would: exact, with real numbers and an example. ${VOICE}`, shape: [title('the answer itself, in under 7 words'), { name: 'short', is: 'text', about: 'the answer in one or two sentences' }, { name: 'parts', is: 'list', most: 3, about: 'three short paragraphs: how it works, how it’s done, and what people get wrong' }],
    page: (g) => { const r = g as Raw; return { title: r.title, says: r.short, blocks: strings(r.parts).map((text) => block({ kind: 'words', text })) }; } }],
];
/** What to call something that's written as it is: "Write a birthday message for a friend who's turning 40" is "Birthday message for a friend". */
export const calledFor = (asked: string): string => {
  const vs = /^\W*(?:please |can you |could you )*compare (.+?) (?:with|to|and|against) ([^.?!]+)/i.exec(asked); if (vs) return cap(`${vs[1]!} and ${vs[2]!}`);
  const t = asked.replace(/^(?:please |can you |could you |help me (?:to )?|i[’']d like (?=an? |some )|i (?:want|need) (?=an? |some ))*(?:(?:write|make|plan|give|draft|create|compose|tell|suggest|recommend)(?: out\b)?(?: (?:me|us)\b)?|(?=an? |some ))(?: (?:an?|some|the)\b| ?\b(?:an?|some)\b)? */i, '').split(/[.?!,\n]| (?:who|that|because|while|saying|to say|so)\b/)[0]!, all = t.split(' '), at = all.length < 7 ? all.length : [5, 4, 3, 2].find((i) => /^(?:for|about|to|with|in|at|asking|on)$/i.test(all[i]!)) ?? 6, said = all.slice(0, at).join(' ');
  return said.charAt(0).toUpperCase() + said.slice(1);
};
/** Of anybody's body or training: what's told how to answer that is ./words.ts, which says it's no doctor, and how much is safe is InFlite's to say. (A poem about a ride is only a poem.) */
const BODY = /\b(?:train(?!s\b)(?:ing|ed)?|work ?outs?|exercis\w*|stretch\w*|fitness|fitter|tempo|intervals?|marathon|run(?:s|ning)?|rid(?:es?|ing)|swim\w*|cycling|weight|diet\w*|calories|heart\w*|sleep\w*|pains?|painful|sore|hurts?|injur\w*|sprain\w*|ill|sick|fever|nosebleed|burns?|wound|medic\w*|doctors?|pregnan\w*|symptoms?|anxi\w*|depress\w*)\b/i;
export const ofBody = (s: string): boolean => BODY.test(s);
/** What's some time in the writing, and is waited for as long as it takes. */
export const SLOW = /\b(?:write|draft|compose|speech|toast|eulogy|essay|story|letter|poem|song|note|plan)\b/i;
/** A question, which is to be answered: "How long should a wedding speech be?" wants no speech, and "How do you set a table?" no table. */
const ASKS = /^\W*(?:(?:so|and|but|ok(?:ay)?|hey|please|well)\b,? *)*(?:(?:what|how|why|which|who|whose|when|where|is|are|was|were|does|do|did|should|has|have|(?:can|could|would|will) (?!you\b))\b|(?:(?:can|could|would|will) you )?(?:please )?(?:explain|tell (?:me|us) (?:about|how|why|what|when|where|who|which|if|whether))\b|what[’'])/i;
/** And another thing as well as the first: one shape holds only the one, so a page is made that has room for both. */
export const TWO = /\band (?:then |also )?(?:(?:write|make|give|suggest)(?: (?:me|us))? )?(?:an?|some|the|your) (?:[\p{L}-]+ ){0,3}(?:(?:recipe|poem|ideas?|story|song|speech|message|toast|letter|limerick|haiku)\b|(?:table|list|plan)\b(?= (?:of|for|with|to|showing|comparing)\b))|\band (?:then |also )?(?:write|suggest|explain|make me|give me|tell me)\b/iu;
/** None: it's a plain question ("What's 15% of 240?", "Who wrote it?"), which wants a plain answer and no shape of its own. */
export const madeFor = (asked: string): Made | undefined => {
  const at = (r: RegExp) => asked.search(r), last = HOWS.at(-1)!; if (TWO.test(asked)) return undefined;
  // (of a question, only how it's explained, or what it's plainly after: a recipe, or ideas for something. Of anything else, whichever sort's said first is what it's to be, and the rest is what it's about)
  const m = ASKS.test(asked) ? HOWS.find(([r]) => r === RECIPE ? /\brecipe\b(?= for\b)/i.test(asked) || r.test(asked) && FOOD.test(asked) : r === IDEAS ? /\bideas (?:for|of)\b|\bthings to\b/i.test(asked) : r === last[0] && r.test(asked)) : HOWS.filter(([r]) => r !== ANY && r !== last[0] && (r === RECIPE ? /\brecipe\b/i.test(asked) || r.test(asked) && FOOD.test(asked) : r.test(asked))).sort((a, b) => at(a[0]) - at(b[0]))[0] ?? HOWS.find(([r]) => (r === ANY || r === last[0]) && r.test(asked)); const its = m?.[1];
  return its?.shape && BODY.test(asked) ? undefined : its;
};
/** Which sort one of them is, by its name, and each by that name. `asked`: for something to be read as it is, which has a length of its own by what it is. */
const SORTS = ['recipe', 'table', 'ideas', 'plan'] as const;
export const sortOfMade = (m: Made): SheetKind => !m.shape ? 'written' : SORTS[HOWS.findIndex(([, x]) => x === m)] ?? 'explain';
export const madeAs = (is: Exclude<SheetKind, 'answer'>, asked = ''): Made => (is === 'explain' ? HOWS.at(-1)! : is === 'written' ? HOWS.find(([r, x]) => !x.shape && (r === ANY || r.test(asked)))! : HOWS[SORTS.indexOf(is)]!)[1];
