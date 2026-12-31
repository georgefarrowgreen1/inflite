// What sort of thing's been said, told before anything's looked up: something about their own life, or something that has nothing of it in it, as a
// shopping list for a curry, a poem or how to poach an egg does. What's only of the world is never looked for among their things. Pure.
/** Theirs, or some day of theirs. "Write me a poem" is only who it's for. */
const THEIRS = /\b(?:my|mine|our|ours|i|i['’](?:m|ve|d|ll)|we|we['’](?:re|ve|d|ll)|today|tonight|tomorrow|yesterday|week(?:end)?s?|month|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|last (?!s)|next|coming up|again|usual|as before|the other day)\b/i;
/** "The dinner", "that trip": something they have, and not any dinner. */
const KNOWN = /\b(?:the|this|that|these|those)\s+(?!best|most|difference|meaning|weather|world|sun|moon|sea|first|word|capital|way|same|history|rules?|right|sky|night sky|kitchen|kids?|children|garden|car|house|cat|dog|gym|beach|style)\p{L}+/iu;
const NAMED = /(?<=\p{L}[\p{L}’'\d,]*\s)(?!(?:I|English|British|French|Italian|Indian|Thai|Chinese|Japanese|Mexican|Spanish|Greek|Christmas|Easter|Halloween|New Year|Valentine)\b)\p{Lu}\p{Ll}+/u;
const MAKES = /\b(?:write|draft|compose|make|give|list|poem|story|limerick|haiku|song|speech|toast|recipe|explain|ideas?|suggest\w*|brainstorm|essay|joke|translate|shopping|ingredients|table of|checklist|tell me (?:about|a|how|why|what))\b/i, ASKS = /^(?:so |and |ok(?:ay)? |hey |please )*(?:what(?:['’]s| is| are| does| makes| causes)|how (?:do|does|to|long (?:do|does|should)|many|much)|why|who (?:was|is|wrote|invented|won)|when (?:did|was)|where is|is it|are there|can you (?:explain|write|make|tell)|which)\b/i;
/** "How do I poach an egg" is how anybody would: "How do I get fitter" is about them. */
const ANYONE = /\bhow (?:do|can|should|would) (?:i|you|we) (?!get|reach|train|improve|beat|pay|join|save|find|feel|sleep|look|stop|do\b|fit|ride|run|swim|recover|change|send|share|add|move)/i;
/** Whether there's nothing of their life in what they've asked. When it can't be told, it's theirs: looking and finding nothing costs less than not looking. */
export const worldly = (asked: string): boolean => (MAKES.test(asked) || ASKS.test(asked)) && !THEIRS.test(asked.replace(ANYONE, 'how to ')) && !KNOWN.test(asked) && !NAMED.test(asked);
/** A look-up may bring a picture of the day with it. It's shown when the day, the weather or what'd be done out in it is what they asked about. */
export const dayish = (asked: string): boolean => /\b(?:today|tonight|tomorrow|yesterday|days?|week(?:end)?|when|free|time|busy|diary|on|calendar|plans?|planned|meeting|appointment|dinner|lunch|leave|late|early|morning|afternoon|evening|(?:mon|tues|wednes|thurs|fri|satur|sun)day|weather|rain\w*|dry|wind\w*|cold|warm|hot|umbrella|coat|jacket|sun\w*|snow\w*|rid(?:e|es|ing)|run|running|walk|outside|out|go|do|move|fit)\b/i.test(asked);

const FINE = /\b(?:sun(?:ny|shine)|bright(?! red| blue)|clear skies|(?:lovely|beautiful|glorious|gorgeous|lush|fine|nice|perfect|great) (?:\w+ )?(?:day|weather|morning|afternoon|evening)|dry (?:all )?(?:day|today)|stay(?:s|ing)? dry|no rain)\b/i, OTHER = /\b(?:tomorrow|yesterday|(?:mon|tues|wednes|thurs|fri|satur|sun)day|until|till|after|before|once|but|though|despite|rain(?:s|y|ing)?)\b|\d{1,2}[:.]\d\d/i;
/** Says it's fine out, today, when it's going to rain. */
export const tooFine = (s: string, facts: readonly string[]): boolean => FINE.test(s) && !OTHER.test(s.replace(/\bno rain\b/i, '')) && facts.some((f) => /\brain\b/i.test(f) && /\btoday\b/i.test(f) && !/\b(?:no rain|dry)\b/i.test(f));
