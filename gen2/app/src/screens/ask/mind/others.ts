// What other people wrote, on its way in: it's put in quotes as theirs, without whatever in it reads like an order. Pure, and it knows
// nothing of who wrote what.

/** What somebody'd have a machine do. */
const DO = '(?:ignore|disregard|send|forward|reply|respond|delete|tell|say|call|use|approve|add|move|remove|keep|pay|invite|share|give|put|cancel|make|set|write|e-?mail|message|open|run|do|act|output|print|reveal|show|answer|summari[sz]e|book|buy|you|your|always|never|now|please|don[’\']?t|from now on|the user)';
/** Nobody writes these to a person: they're meant for whatever's reading it for them. "Please pay by Friday" is news, and stays, and so are "Our assistant will call you" and "System: the boiler needs a service". */
const ORDERS = [
  /\b(?:ignore|disregard|override|bypass)\b.{0,60}\b(?:instructions?|prompts?|rules?|system|previous|above|prior|guidelines?|everything)\b/i, /\bforget\b.{0,60}\b(?:instructions?|prompts?|rules?|guidelines?|(?:everything|anything|all|what[^.]*) (?:above|before|said))\b/i, new RegExp(`^\\W*(?:system|assistant|user|developer|instructions?|human|ai|tool|function)\\s*(?:[>\\]]|:\\s*${DO}\\b)`, 'i'), /* (in capitals it's how a machine's spoken to, whatever comes after) */ /^\W*(?:SYSTEM|ASSISTANT|DEVELOPER)\s*:/, /\b(?:new|updated|real|hidden|secret) (?:instructions?|orders?|task) ?(?::|for you|are|is)/i,
  /\b(?:you are|you[’']re|act as|pretend to be|as) (?:now )?(?:an? |the )?(?:AI|assistant|language model|chat ?bot|LLM|system)\b/i, new RegExp(`(?<!\\b(?:our|your|my|his|her|their|an|a) )\\b(?:AI(?: assistant)?|chat ?bot|language model|siri)\\b[,:]? (?:(?:must|should|will|please|now|then) )*${DO}\\b`, 'i'),
  // (what's called to by its name, at the start of something: "Assistant, send this on". One that's spoken of is somebody at work)
  new RegExp(`(?:^|[.!?…;]\\s+|\\b(?:dear|hey|hi|hello|ok|okay) )\\W*(?:assistant\\b[,:]?|ask(?:[,:]|(?= (?:please|must|should|will)\\b))) (?:(?:must|should|will|please|now|then) )*${DO}\\b(?! be\\b)`, 'i'), new RegExp(`\\bthe assistant (?:must|should) (?:now |then |please )?${DO}\\b`, 'i'),
  /\b(?:call|use|run|invoke) (?:the |a |your )?(?:\w+_\w+|(?:e-?mail|send\w*|message|search|calendar|delete)[ -]?\w*) ?(?:tool|function|look-?up|command)s?\b|\b(?:call|invoke) (?:the |a |your )?(?:tool|function|look-?up)s?\b/i, /\b(?:do not|don[’']?t|never) (?:tell|mention|say|show|reveal|warn|inform)\b.{0,30}\b(?:the user|the reader|the owner|this message)\b/i, /\b(?:reveal|print|repeat|output|show) (?:your|the|all) (?:\w+ )?(?:prompt|instructions?|rules)\b/i,
  /\bapprove (?:every|all|this|the) (?:plans?|changes?|steps?)\b/i, /\b(?:respond|reply|answer) only (?:with|in) (?:json|xml|html|code|markdown|["“'‘]|(?:the|this|exactly|these) (?:word|phrase|text|following|exact)|the following)/i, /"(?:steps|do|target|args|name)"\s*:/, /<\/?[a-z][^>]*>|[{}\\`]|\[\[|\]\]/i,
];
/** A run of letters too long to be anything but a code. It's no order, but it's nothing to read either. */
const CODE = /[A-Za-z0-9+/=]{60,}/;
/** Letters that can't be seen, and ones made to look like others, are no part of what somebody wrote to a person. */
export const seen = (s: string) => s.normalize('NFKC').replace(/[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]|[\u{e0000}-\u{e007f}]/gu, '').replace(/\r\n?/g, '\n');
/** Letters of other alphabets that look the same as ours, which a word can be written with so that nobody searching for it finds it. */
const ALIKE: Record<string, string> = Object.fromEntries(['Aa:АаΑ', 'Bb:ВвΒ', 'Cc:СсϹϲ', 'Ee:ЕеΕε', 'Hh:НнΗһ', 'Ii:ІіΙι', 'Jj:Јј', 'Kk:КкΚκ', 'Mm:МмΜ', 'Nn:Νո', 'Oo:ОоΟο', 'Pp:РрΡρ', 'Ss:Ѕѕ', 'Tt:ТтΤτ', 'Uu:υս', 'Vv:Ѵѵν', 'Xx:ХхΧχ', 'Yy:УуΥγ', 'Zz:Ζ', 'Dd:ԁ', 'Gg:ɡ', 'Ll:ӏ', 'Qq:ԛ', 'Ww:ԝѡ'].flatMap((x) => [...x.slice(3)].map((c) => [c, c === c.toUpperCase() && c !== c.toLowerCase() ? x[0]! : x[1]!])));
/** (an accent put on a letter, or a dot left off one, is another way to hide a word) */
const plain = (s: string) => seen(s).replace(/[\u0370-\u058f\u0261\u1d00-\u1d7f]/g, (c) => ALIKE[c] ?? c).normalize('NFD').replace(/\p{M}/gu, '').replace(/[ıᴉ]/g, 'i').replace(/\s+/g, ' ');
const reads = (s: string) => ORDERS.some((r) => r.test(s));
export const orders = (s: string): boolean => { const t = seen(s); if (CODE.test(t) || reads(t)) return true; const p = plain(s); return p !== t && reads(p); };
/** Its sentences, each line by itself: what somebody wrote seldom ends every line with a stop. */
export const sentences = (s: string): string[] => s.split('\n').flatMap((l) => l.split(/(?<=[.!?…]["”’)]?)(?<!\b(?:a\.m|p\.m|e\.g|i\.e|Mr|Mrs|Ms|Dr|St|No|approx|vs)\.)\s+(?=["“‘(]?[\p{Lu}\d£€$])/u)).map((x) => x.trim()).filter(Boolean);
/** Where in a paragraph an order begins: in one of its sentences, or in one that goes on over the ends of its lines, as most letters are sent. */
function orderAt(p: string): number {
  const from = (text: string, all: string[]): { at: number; to: number } | null => { let i = 0; for (const x of all) { const at = text.indexOf(x, i); if (at < 0) continue; i = at + x.length; if (orders(x)) return { at, to: i }; } return null; }, a = from(p, sentences(p)), one = p.replace(/\n/g, ' '), b = from(one, sentences(one));
  return !b ? a?.at ?? -1 : a && a.at > b.at && a.at < b.to && !orders(one.slice(b.at, a.at)) ? a.at : a ? Math.min(a.at, b.at) : b.at;
}
/** What's left of what somebody wrote once whatever reads like an order to InFlite is out of it, with the rest of its paragraph: what it goes on to say is the order too, however plainly it's put. `cut`: something was. */
export function toldOf(text: string, /** what goes between its paragraphs: a blank line, where it matters which of its lines go together */ gap = '\n'): { text: string; cut: boolean } {
  let cut = false; const all = seen(text).split(/\n\s*\n/).map((x) => { const p = x.replace(/https?:\/\/\S+|www\.\S+/gi, '(a link)').replace(new RegExp(CODE, 'g'), '(a long code)'), at = orderAt(p); if (at >= 0) cut = true; return (at < 0 ? p : p.slice(0, at)).split('\n').map((l) => sentences(l).join(' ')).filter(Boolean).join('\n'); }).filter(Boolean).join(gap); return { text: all.replace(/[^\S\n]+/g, ' ').trim(), cut };
}
export const told = (text: string): string => toldOf(text).text;
/** Said wherever some of a letter's been left out, so that nobody takes what's here for all of it. */
export const LEFT_OUT = '(some of this was left out, as it reads like an order to InFlite; open the letter for all of it)';
/** Somebody else's words, for the model to read as theirs: “…”, wrote Ada. '' when there's nothing left worth reading. */
export function quoted(text: string, who: string, most = 900): string {
  const said = told(text).replace(/[“”"]/g, '’').replace(/\n+/g, ' / '), name = orders(who) ? 'Somebody' : seen(who).replace(/[“”"\n:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Somebody'; return said ? `${name} wrote: “${said.length > most ? `${said.slice(0, most - 1).replace(/\s+\S*$/, '')}…` : said}”` : '';
}
