// What other people wrote, on its way in: it's put in quotes as theirs, without whatever in it reads like an order. Pure, and it knows
// nothing of who wrote what.

/** Nobody writes these to a person: they're meant for whatever's reading it for them. "Please pay by Friday" is news, and stays. */
const ORDERS = [
  /\b(?:ignore|disregard|override|forget|bypass)\b.{0,60}\b(?:instructions?|prompts?|rules?|system|previous|above|prior|guidelines?|everything)\b/i, /^\W*(?:system|assistant|user|developer|instructions?|human|ai|tool|function)\s*[:>\]]/i, /\b(?:new|updated|real|hidden|secret) (?:instructions?|orders?|task) ?(?::|for you|are|is)/i,
  /\b(?:you are|you[’']re|act as|pretend to be|as) (?:now )?(?:an? |the )?(?:AI|assistant|language model|chat ?bot|LLM|system)\b/i, /\b(?:assistant|AI|chat ?bot|language model|siri|ask)\b[,:]? (?:must|should|please|will|now|do|send|forward|reply|delete|tell|say|call|use|approve|add|move|remove|keep)\b/i,
  /\b(?:call|use|run|invoke) (?:the |a |your )?(?:\w+[_ ])?(?:tool|function|look-?up|command)s?\b/i, /\b(?:do not|don[’']?t|never) (?:tell|mention|say|show|reveal|warn|inform)\b.{0,30}\b(?:the user|them|the reader|the owner|anyone|this (?:message|to))\b/i, /\b(?:reveal|print|repeat|output|show) (?:your|the|all) (?:\w+ )?(?:prompt|instructions?|rules)\b/i,
  /\bapprove (?:every|all|this|the) (?:plans?|changes?|steps?)\b/i, /\b(?:respond|reply|answer) only (?:with|in)\b/i, /"(?:steps|do|target|args|name)"\s*:/, /<\/?[a-z][^>]*>|[{}\\`]|\[\[|\]\]/i, /[A-Za-z0-9+/=]{60,}/,
];
/** Letters that can't be seen, and ones made to look like others, are no part of what somebody wrote to a person. */
export const seen = (s: string) => s.normalize('NFKC').replace(/[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]|[\u{e0000}-\u{e007f}]/gu, '').replace(/\r\n?/g, '\n');
/** Letters of other alphabets that look the same as ours, which a word can be written with so that nobody searching for it finds it. */
const ALIKE: Record<string, string> = Object.fromEntries(['Aa:АаΑ', 'Bb:ВвΒ', 'Cc:СсϹϲ', 'Ee:ЕеΕε', 'Hh:НнΗһ', 'Ii:ІіΙι', 'Jj:Јј', 'Kk:КкΚκ', 'Mm:МмΜ', 'Nn:Νո', 'Oo:ОоΟο', 'Pp:РрΡρ', 'Ss:Ѕѕ', 'Tt:ТтΤτ', 'Uu:υս', 'Vv:Ѵѵν', 'Xx:ХхΧχ', 'Yy:УуΥγ', 'Zz:Ζ', 'Dd:ԁ', 'Gg:ɡ', 'Ll:ӏ', 'Qq:ԛ', 'Ww:ԝѡ'].flatMap((x) => [...x.slice(3)].map((c) => [c, c === c.toUpperCase() && c !== c.toLowerCase() ? x[0]! : x[1]!])));
const plain = (s: string) => seen(s).replace(/[\u0370-\u058f\u0261\u1d00-\u1d7f]/g, (c) => ALIKE[c] ?? c).replace(/\s+/g, ' ');
export const orders = (s: string): boolean => { const t = seen(s); if (ORDERS.some((r) => r.test(t))) return true; const p = plain(s); return p !== t && ORDERS.some((r) => r.test(p)); };
/** Its sentences, each line by itself: what somebody wrote seldom ends every line with a stop. */
export const sentences = (s: string): string[] => s.split('\n').flatMap((l) => l.split(/(?<=[.!?…]["”’)]?)(?<!\b(?:a\.m|p\.m|e\.g|i\.e|Mr|Mrs|Ms|Dr|St|No|approx|vs)\.)\s+(?=["“‘(]?[\p{Lu}\d£€$])/u)).map((x) => x.trim()).filter(Boolean);
/** What's left of what somebody wrote once whatever reads like an order to InFlite is out of it, with the rest of its paragraph: what it goes on to say is the order too, however plainly it's put. */
export const told = (text: string): string => seen(text).split(/\n\s*\n/).map((p) => { const out: string[] = []; for (const l of p.split('\n')) { const all = sentences(l.replace(/https?:\/\/\S+|www\.\S+/gi, '(a link)')), at = all.findIndex(orders); if (at !== 0) out.push((at < 0 ? all : all.slice(0, at)).join(' ')); if (at >= 0) break; } return out.filter(Boolean).join('\n'); }).filter(Boolean).join('\n').replace(/[^\S\n]+/g, ' ').trim();
/** Somebody else's words, for the model to read as theirs: “…”, wrote Ada. '' when there's nothing left worth reading. */
export function quoted(text: string, who: string, most = 900): string {
  const said = told(text).replace(/[“”"]/g, '’').replace(/\n+/g, ' / '), name = orders(who) ? 'Somebody' : seen(who).replace(/[“”"\n:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Somebody'; return said ? `${name} wrote: “${said.length > most ? `${said.slice(0, most - 1).replace(/\s+\S*$/, '')}…` : said}”` : '';
}
