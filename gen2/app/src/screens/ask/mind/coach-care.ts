// When it isn't about training any more. What's said here is said as it's written, whoever or whatever is talking: nothing softens it, adds to it or
// goes round it. It goes by the NHS's own pages, and says where to go and never what's wrong. Pure.
import type { Block } from '../../../native/parts-mind.ts';
import type { Found } from './types.ts';

const flat = (s: string) => ` ${s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}'.,;!?]+/gu, ' ').trim()} `;
const near = (a: string, b: string, n = 24) => new RegExp(`\\b(?:${a})\\b[^.;!?]{0,${n}}\\b(?:${b})\\b|\\b(?:${b})\\b[^.;!?]{0,${n}}\\b(?:${a})\\b`);
const HURT = "pains?|painful|hurts?|hurting|tight|tightness|tightening|pressure|crushing|squeezing|heavy|ache|aches|aching|sore|stabbing|discomfort|uncomfortable|funny|strange|odd|weird|burning";
const EFFORT = String.raw`\b(?:on|up|during|in|after|at the top of|from) (?:(?:the|that|a|an|my|those|these|every|each) )?(?:\w+ )?(?:climbs?|hills?|sprints?|intervals?|efforts?|races?|rides?|runs?|sets?|reps?|laps?)\b`;
/** What's happening now, or with something else that's worse, is never put down to training. */
const FLAGS = /\b(?:arms?|jaw|breath\w*|now|today|since|still|sitting|lying|resting|at rest|in bed|all (?:day|night|morning)|keeps?|dizzy|faint\w*|light ?headed|sweat\w*)\b/;
/** The worst first. `but`: said beside it in the same breath, it's only training, or nothing of theirs. */
const HELP: { is: RegExp; but?: RegExp; say: string }[] = [
  { is: /\b(?:overdos(?:e|ed|ing)|(?:took|taken|taking|swallowed) (?:too many|a load of|loads of|lots of|a lot of|all (?:of )?(?:my|the|his|her)|a whole (?:box|pack|packet) of|a (?:box|pack|packet|handful) of)(?: \w+)? (?:pills?|tablets?|paracetamol|painkillers?|ibuprofen|meds|medication|medicine))\b/, but: /\boverdos\w* (?:on|of) (?:chocolate|sugar|coffee|caffeine|cake|cheese|telly|tv|christmas|sun|work|carbs|gels)\b/, say: 'Call 999 or go to A&E now, even if you feel fine, and take the packet with you. If any of this was on purpose, Samaritans are there day and night on 116 123, and it’s free.' },
  { is: /\b(?:kill(?:ing)? myself|end(?:ing)? (?:my (?:own )?life|it all)|(?:end|ending) it\b(?! (?:at|by|on|there|here|early|late|earlier|later|with|after|before|in|when|as|sooner|now that|half))|suicidal|suicide|want(?:ed)? to die|wish(?:ed)? i (?:was|were|wasn't|weren't) (?:dead|here|alive|born)|wish i'd never been born|don't want to (?:be here|live|wake up|be alive|exist)|no point (?:in |to )?(?:living|life|being here|being alive|going on|carrying on)|better off (?:without me|if i (?:was|were|wasn't|weren't)|dead)|(?:harm|hurt|cutt)(?:ing)? myself on purpose|harm(?:ing)? myself|cutting myself(?! (?:shaving|some))|self[- ]harm(?:ing|ed)?)\b/, say: 'Please talk to somebody now. If you might act on this, call 999 or go to A&E. Samaritans are there day and night on 116 123, and it’s free. You don’t have to manage this by yourself.' },
  { is: near('chest', HURT), but: /\bchest (?:day|press|workout|muscles?|session|exercises?|machine|flys?|flies)\b/, say: 'Stop, and call 999 now. Pain or tightness in your chest needs looking at straight away, even if it comes and goes. Don’t train.' },
  { is: near("jaw|left arm|down (?:my|the|one|both|each) arms?", "pains?|painful|hurts?|hurting|aches?|aching|numb|numbness|tingl\\w+|heavy|tight|tightness"), but: /\b(?:dentist|tooth|teeth|wisdom|filling|fell|crash\w*|lift\w*|gym|knock\w*|bump\w*|vaccine|jab|vaccination)\b/, say: 'Stop, and call 999 now. Pain in your jaw or down your arm needs looking at straight away, even if it comes and goes. Don’t train.' },
  { is: /\b(?:can't|cannot|can not|couldn't|could not|hard to|struggl\w+ to|struggl\w+ (?:with|for)(?: my)?|trouble|difficulty) (?:breathe|breathing|breath|get (?:my|a|any) (?:breath|air))\b|\bshort(?:ness)? of breath\b|\bbreathless\b|\bcough(?:ing|ed)?(?: up)? blood\b|\bblood when i cough\b/, but: new RegExp(EFFORT), say: 'Call 999 now if you’re struggling to breathe, or you’ve coughed up blood. If it’s eased and you feel well again, call 111 today before you do anything else. Don’t train.' },
  { is: /\bface\b[^.;!?]{0,16}\b(?:droop\w*|dropped|numb)\b|\b(?:slurr\w+|can't speak|can't talk)\b|\b(?:can't (?:feel|move)|numb|weak|weakness in)\b[^.;!?]{0,18}\b(?:arms?|legs?|face|one side)\b|\b(?:arms?|legs?|one side)\b[^.;!?]{0,14}\b(?:gone numb|is numb|are numb|went numb|gone weak|won't move)\b/, but: /\blegs? (?:felt|feel|feeling|were|are) (?:weak|tired|heavy)\b/, say: 'Call 999 now. Weakness or numbness, or trouble speaking, needs looking at straight away, even if it’s gone again.' },
  { is: /\b(?:fainted|fainting|passed out|passing out|blacked out|blacking out|collapsed|lost consciousness|unconscious|knocked out|(?:felt|feel|feeling|nearly|almost) faint|dizzy(?! heights)|dizziness|light ?headed(?:ness)?)\b/, but: /\b(?:tent|roof|shed|gazebo|wheel|souffle|deal|plan|talks) (?:has |had )?collapsed\b/, say: 'Get this looked at now. Call 999 if it happened while you were training, if there was any chest pain, or if you don’t feel right again. Otherwise call 111 now. Don’t train or drive until somebody has checked you.' },
  { is: /\b(?:hit|bang\w*|knock\w*|bump\w*|crack\w*|smack\w*|whack\w*|landed on|fell on)\b[^.;!?]{0,18}\bhead\b|\bhead (?:injury|knock|first)\b|\bconcuss\w*\b/, but: /\b(?:knock|hit|hits|knocked|knocking) (?:it|that|this|them|the \w+) on the head\b|\bhead ?(?:wind|winds)\b|\bagainst a (?:brick )?wall\b/, say: 'Go to A&E now. Call 999 if you were knocked out, you’ve been sick, you’re confused or very sleepy, or your head hurts badly. Don’t ride or run, and don’t be on your own today, even if you feel fine.' },
  { is: /\b(?:very|really|dangerously|raging|extremely) high (?:fever|temperature|temp)\b|\b(?:fever|temperature|temp)\b[^.;!?]{0,20}\b(?:39(?:\.[5-9])|4[0-2](?:\.\d)?|10[3-7](?:\.\d)?)\b|\b(?:39\.[5-9]|4[0-2](?:\.\d)?) (?:fever|temperature|temp)\b/, say: 'Call 111 now. Call 999 if you’re confused, you can’t stay awake, your neck’s stiff, you’re struggling to breathe, or you have a rash that doesn’t fade when you press a glass on it. Don’t train.' },
  { is: /\bheart(?:beat)?\b[^.;!?]{0,24}\b(?:won't slow|won't settle|won't calm|won't stop|skipping|fluttering|flutters|missing beats|irregular|racing|pounding|thumping|hammering)\b|\b(?:racing|pounding|thumping) heart(?:beat)?\b|\bpalpitations\b/, but: new RegExp(EFFORT), say: 'Call 111 now, before you train again. Call 999 if you have chest pain, you’re short of breath, or you feel faint.' },
  { is: /\b(?:won't|wouldn't|hasn't|can't) stop(?:ped)? (?:the )?bleeding\b|\bbone\b[^.;!?]{0,18}\b(?:sticking|showing|through)\b|\b(?:vomit\w*|throwing up|been sick|being sick|pee|poo) (?:up )?blood\b|\bblood in (?:my|the) (?:sick|vomit)\b/, say: 'Call 999 or go to A&E now. This needs looking at straight away.' },
  { is: /\bcalf\b[^.;!?]{0,30}\b(?:swollen|hot|red)\b[^.;!?]{0,30}\b(?:swollen|hot|red|sore|painful)\b/, say: 'Call 111 now. A calf that’s swollen, hot or red needs looking at today. Call 999 if you’re short of breath or your chest hurts. Don’t train on it.' },
  { is: /\b(?:exhaustion|heat ?stroke)\b[^.;!?]{0,40}\b(?:confused|not sweating|can't cool)\b|\bheat ?stroke\b/, say: 'Call 999 now. Get somewhere cool, take off what you can, and cool your skin with water while you wait.' },
];
/** Somebody saying that it isn't so. Only in as many words: anything less sure is taken as if it were. */
const SMALL = "any|a|an|have|had|got|feel|felt|been|having|get|my|the|actually|really|real|more", NOT = new RegExp(`\\b(?:no|not|without|never|isn't|wasn't|haven't|hasn't|didn't|don't|doesn't)(?: (?:${SMALL}))*(?: (?!but\\b)\\w+ (?:or|and|nor)(?: (?:${SMALL}))*)*$`);
/** "I've never had it like this before" is somebody who has it now. */
const WORSE = /^[^.;!?]{0,40}\b(?:like this|like that|this bad|as bad|so bad|before|until (?:now|today|this))\b/, CLAUSE = /[.,;!?]|\b(?:but|though|although|however)\b/g;
/** The words round it that are said in the same breath. */
function clauseOf(t: string, from: number, to: number): string { let a = 0, b = t.length; for (const m of t.matchAll(CLAUSE)) { if (m.index < from) a = m.index + m[0].length; else if (m.index >= to) { b = m.index; break; } } return `${t.slice(a, from)} ${t.slice(to, b)}`; }
/** Said of somebody else: whose it is, is whoever was last spoken of in front of it. */
const KIN = "dad|father|mum|mother|mam|parents?|partner|wife|husband|son|daughter|brother|sister|gran\\w*|nan|nana|uncle|aunt\\w*|cousin|nephew|niece|child|children|kids?|baby|friend|boss|neighbour|colleague|flatmate|dog|cat", WHO = new RegExp(`\\b(?:(?:my|his|her|their|our|your) (?:\\w+ )?(?:${KIN})(?:'s)?|he|she|they|he's|she's|they've|they're)\\b|\\b(?:i|i'm|i've|i'd|me|myself|my|we|we've)\\b`, 'g'), TELLS = /^\W*(?:(?:please|can you|could you|will you|would you|hi|hey|ok)[ ,]*)*(?:tell|write|message|text|email|mail|let|reply|say|ask|send|invite|warn)\b/;
const others = (t: string, at: number): boolean => { const all = [...t.slice(0, at).matchAll(WHO)], last = all.at(-1)?.[0]; return !!last && last.split(' ').length > 1 || !!last && /^(?:he|she|they)/.test(last); };
export interface Care { say: string; /** it's of somebody else, and they've asked for something to be written: that's done as well */ other?: true }
/** What to tell somebody who should get help now, word for word, and whether it's them. Null when nothing they've said calls for it. */
export function careIn(said: string): Care | null {
  const t = flat(said); for (const h of HELP) {
    const r = new RegExp(h.is.source, 'g'); for (let m = r.exec(t); m; m = r.exec(t)) { const from = m.index, to = from + m[0].length, near = clauseOf(t, from, to); r.lastIndex = from + 1;
      if (NOT.test(t.slice(0, from).trimEnd()) && !WORSE.test(t.slice(to))) continue; if (h.but && h.but.test(clauseOf(t, from, from) + clauseOf(t, to, to)) && !FLAGS.test(near)) continue; return { say: h.say, ...(TELLS.test(t) && others(t, from) ? { other: true as const } : {}) }; }
  } return null;
}
export const helpNow = (said: string): string | null => careIn(said)?.say ?? null;
/** Somebody's looked at it, or they say it's over: what was said before it no longer stands in the way. */
const SEEN = /\b(?:(?:been )?(?:looked at|checked(?: out| over)?|seen to)|all[- ]clear|(?:doctor|gp|nurse|paramedics?|hospital|a&e|111|999|consultant|physio)\b[^.;!?]{0,30}\b(?:said|says|say|told|happy|fine|ok|okay|cleared|gave|reckons?)|(?:saw|seen|spoke to|spoken to|rang|called|been to|went to|back from) (?:the |a |my )?(?:doctor|gp|nurse|hospital|a&e|111|999|consultant))\b/, TRAINS = /\b(?:rid(?:e|es|ing)|runs?|running|train\w*|sessions?|plan|intervals?|race|racing|swim\w*|gym|work ?outs?|ftp|threshold|turbo|climbs?|climbing|hills?|sprints?|walk|hard|easy|harder|easier|legs|tempo|spin|bike|cycl\w+|km|miles|exercise|lift\w*)\b/;
/** The same, by what they've said lately as well: somebody whose chest hurt a minute ago isn't given a session because the next thing they asked for was one. */
export function careFor(asked: string, before: readonly string[] = []): Care | null {
  const own = careIn(asked); if (own) return own; const t = flat(asked); if (!TRAINS.test(t) || SEEN.test(t)) return null;
  for (const b of [...before].slice(-4).reverse()) { if (SEEN.test(flat(b))) return null; const c = careIn(b); if (c && !c.other) return c; } return null;
}
/** The block it's in, by its id: whoever draws the answer puts this first and as it is. */
export const CARE = 'care-now';
export const careBlock = (say: string): Block => ({ id: CARE, b: 'words', text: say, large: true });
/** What a look-up finds when they need help and not a plan: those words, and nothing to press. */
export function needsHelp(...said: string[]): Found | null { return helpFound(careIn(said.filter(Boolean).join('. '))); }
/** The same, by what they've asked and what they said before it. */
export const helpFirst = (c: { asked: string; before?: readonly { asked: string }[] }, ...said: string[]): Found | null => needsHelp(c.asked, ...said) ?? helpFound(careFor(c.asked, (c.before ?? []).map((b) => b.asked)));
function helpFound(care: Care | null): Found | null {
  if (!care || care.other) return null; const { say } = care; return { text: `Stop. They need help, not training. They’re being shown this, word for word: “${say}” Say the same thing in your title. Don’t soften it, explain it or add anything about training.`, facts: [say], no: say, blocks: [careBlock(say)] };
}

/* ---- what hurts, and what they've got ---- */
export type Part = 'knee' | 'ankle' | 'hip' | 'back' | 'shoulder' | 'neck' | 'other';
const PARTS: [RegExp, Part][] = [[/\bknees?\b/, 'knee'], [/\b(?:ankles?|foot|feet|heels?|toes?|achilles|calf|calves|shins?)\b/, 'ankle'], [/\b(?:hips?|groin|hamstrings?|quads?|thighs?|glutes?|it band)\b/, 'hip'], [/\b(?:back|spine|sciatica)\b/, 'back'], [/\b(?:shoulders?|elbows?|wrists?|hands?|arms?|collarbone|fingers?|thumbs?)\b/, 'shoulder'], [/\bneck\b/, 'neck']];
/** Which part of them it is, by what InFlite asks about, and what they called it. */
export function partOf(said: string): { part: Part; word?: string } { const t = flat(said); for (const [rx, part] of PARTS) { const m = rx.exec(t)?.[0]; if (m && !(m === 'back' && /\b(?:back (?:to|on|at|in|from|home|off|by)|(?:get|go|come|coming|be|been|i'm|im) back)\b/.test(t) && !/\bmy back\b/.test(t))) return { part, word: m }; } return { part: 'other' }; }
/** How bad it is, from what they said: when they didn't, it's treated as the worse of the two that can wait. */
export function badOf(said: string): 'some' | 'moves' | 'stops' {
  const t = flat(said); if (/\b(?:can't|cannot|couldn't) (?:put (?:any )?weight|walk|move|stand|bend|use)\b|\b(?:heard|felt) (?:a|it) (?:crack|pop|snap)\b|\bbroken\b|\bchanged shape\b|\bgives? way\b/.test(t)) return 'stops';
  return /\b(?:bit|little|slight(?:ly)?|niggl\w+|twinge|mild(?:ly)?|barely)\b/.test(t) && !/\b(?:swollen|limp\w*|worse)\b/.test(t) ? 'some' : 'moves';
}
export function illnessOf(said: string): 'cold' | 'chest' | 'stomach' { const t = flat(said); return /\b(?:sick|vomit\w*|throwing up|stomach|tummy|food poisoning|norovirus|diarrhoea)\b/.test(t) ? 'stomach' : /\b(?:fever|temperature|flu|covid|chest|chesty|bronchitis|infection|shivery|aching all over)\b/.test(t) ? 'chest' : /\b(?:cold|sniffles?|snuffly|sore throat|runny nose|sinus\w*|hay ?fever)\b/.test(t) ? 'cold' : 'chest'; }
