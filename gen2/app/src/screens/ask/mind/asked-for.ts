// Three things that hold whatever the model does. A question is answered, and nothing's put forward that nobody asked for. What's put in a diary has a name of its own, and not a day's or
// one of InFlite's. And what InFlite says to the model is never on the page: it's said to it, about them, and it hands it on when it's run out of its own. Pure.
import { flat } from '../records.ts';

/* ---- what they've asked for ---- */
/** How a question begins, once any hello's gone from the front of it. */
const ASKS = /^\W*(?:(?:hi|hey|hello|ok(?:ay)?|so|and|but|well|right|now|then|also|please|ask)[ ,]+)*(?:what|which|when|where|who|whose|how|why|is|isn[’']?t|are|aren[’']?t|am|was|wasn[’']?t|were|does|doesn[’']?t|did|didn[’']?t|has|hasn[’']?t|had|will|(?:do|don[’']?t|have|haven[’']?t) (?:i|we|you|they|people|any\w*))(?:[’'](?:s|re|ve|ll|d))?\b/i;
/** Anything that may be asking for something to be done, or for what they'd do well to do. The same words are only names after "the" or "my": "what's the plan", "what's on my list". */
const DOES = /(?<!\b(?:the|my|our|your|his|her|their|an?|any|last|that|this) )\b(?:add|put|book|schedule|make|give|build|create|write|draft|note|jot|remind(?:er)?|move|shift|swap|switch|change|rename|push|bring|cancel|remove|delete|bin|drop|skip|clear|tick|mark|send|message|text|e-?mail|tell|invite|reply|share|plan|rearrange|sort|organi[sz]e|fit|squeeze|pack|remember|forget|keep|save|set|start|stop|prepare|arrange|list|suggest|recommend|pencil|pop|stick|log|record|order|sign|pick|extend|replace|update|undo)\b|\b(?:should|could|shall|would|can (?:i|we|you)|will you|need|want|instead|how about|what about|what if|why not|worth|best|ideas?|do (?:about|with|for))\b/i;
/** Whether there's anything in it that may be asking for something to be done. */
export const doesSomething = (asked: string): boolean => DOES.test(asked);
/** They've only asked something. It's told as it is, and nothing's put forward for it. */
export const onlyAsks = (asked: string): boolean => ASKS.test(asked) && !DOES.test(asked);

/* ---- what a thing's called ---- */
const A_DAY = new Set('monday tuesday wednesday thursday friday saturday sunday mon tue tues wed weds thu thur thurs fri sat sun january february march july september october november december today tonight tomorrow yesterday morning afternoon evening day days week weekend month year next this last all on the at in'.split(' ')), MONTH = new Set(['april', 'may', 'june', 'august']);
/** What the look-ups are about and what they're made of, as the model's told of them. */
const OURS = new Set('weather people days changes finding letters money training trips picture memory event events task tasks todo to do reminder reminders session sessions thing things item items bill bills appointment diary calendar title name what when none null undefined untitled unknown'.split(' '));
/** It has no name of its own: only a day, or one of InFlite's words that they never said. */
export function noName(title: string, asked: string): boolean {
  const w = flat(title).split(' ').filter(Boolean); if (!w.length) return true; if (w.some((x) => !MONTH.has(x)) && w.every((x) => A_DAY.has(x) || MONTH.has(x) || /^\d+(?:st|nd|rd|th)?$/.test(x))) return true;
  return w.every((x) => OURS.has(x) || A_DAY.has(x)) && !` ${flat(asked)} `.includes(` ${w.join(' ')} `);
}

/* ---- what's said to the model ---- */
/** By how it's put: it's told what to do, or told of them as somebody else. Each of these is somewhere in what a look-up, or the app, says to it (./looks-change.ts, ios/App/MindShapes.swift). */
const TO_IT = /\benough looking things up\b|\banswer now,? from what\b|\blooked that up already\b|^\W*use what was found\b|\bcouldn[’']t be looked up\b|\bcarry on without it\b|\b(?:waits? for|before|once) they(?:r)?(?: say)? yes\b|\bnothing[’']s been changed(?: or sent)? yet\b|\bin a moment\. say nothing yet\b|^\W*say (?:nothing yet|so if it matters|the same thing in your title)\b|\bno such (?:group|look-up)\b|\blook-ups?\b.*\b(?:use|ask|answer|given)\b|\b(?:use|ask for) (?:another|a|the) look-up\b|^\W*ask (?:which they mean|them (?:which thing they mean|who(?: to write to)?|where|when it is|what to (?:call it|say|put on it|change about it)|how much it is|to take one|for the words, and put those in as they are|when, or look for a time that suits first))\W*$|^\W*it could be\W*$|^\W*(?:look it up, and )?use this again\b|\band use this again\b|^\W*(?:leave that out and do the rest|don[’']t (?:put it in, and don[’']t suggest|soften it))|^\W*(?:give at least two, each with|say only what they want said)|^\W*numbers for “of”|\bno room to look anything else up\b|^\W*(?:they say|they were told|they asked before|already found|what was found|waiting to be kept|that can[’']t be shown, because)\W*$/i;
/** Whether that's one of those. */
export const forIt = (s: string): boolean => TO_IT.test(s.trim());
const PIECE = /[^.!?…\n]+(?:[.!?…](?!\s|$)[^.!?…\n]*)*(?:[.!?…]+[”’")]*|$)/g;
/** What was said with none of that in it. As it was, where there's none. */
export function withoutThat(text: string): string {
  if (!text) return text; let gone = false; const lines = text.split('\n').flatMap((l) => { if (!l.trim()) return [l]; if (/^\W*worth knowing before they say yes\b/i.test(l)) { gone = true; return []; } const all = l.match(PIECE) ?? [l], left = all.filter((s) => !forIt(s)); if (left.length === all.length) return [l]; gone = true; const now = left.join('').trim(); return now ? [now] : []; });
  return gone ? lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() : text;
}
