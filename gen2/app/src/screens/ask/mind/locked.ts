// What a question is of that's locked on this iPhone (../../../native/locks.ts). Asked about that, Ask says so and looks no further; where it might only have helped, it answers without, and says what it
// didn't look in. It goes by the words of the question itself, whatever was asked before it, as a page that only said there was nothing would be wrong. Only for where there's something shut.
import { AREAS, isShut, lockedSaid, locks, openSaid, type Area } from '../../../native/locks.ts';
import { doesSomething, onlyAsks } from './asked-for.ts';
import { CARE } from './coach-care.ts';
import { goesOn } from './period.ts';
import type { Minded, Reply } from './types.ts';

const MONEY = /[£€$]\s?\d|\b(?:money|bills?|ow(?:e|ed|es|ing)|spend(?:ing)?|spent|costs?|pay(?:ing|ments?)?|paid|subscriptions?|balances?|savings?|afford|budgets?|shares|invest(?:ed|ing|ments?)?|dividends?|direct debits?|standing orders?|instal?ments?)\b/i;
/** “How much is” a thing. Of their time, the rain or a ride, that's no money. */
const PRICED = /\bhow much (?:is|are|was|were)\b/i, MEASURED = /\b(?:time|rain|snow|wind|sun(?:shine)?|sleep|rest|room|space|storage|climb\w*|rid(?:e|es|ing)|runs?|running|swim\w*|walk\w*|train\w*|further|longer|left|on (?:today|tomorrow|this)|faster|better|worse|battery)\b/i;
const MAIL = /\b(?:e-?mail(?:s|ed)?|mails?|inbox|letters?|unread)\b/i, /** (that's in People) */ ADDRESS = /\be-?mail address(?:es)?\b|(?:\bwhat(?:[’']s| is| are)\b.*(?:[’']s|\bmy|\btheir|\bhis|\bher) e-?mails?\W*$)/i;
const CHATS = /\b(?:messages?|messaged|chats?|texts?|texted|dms?|whatsapps?)\b/i;
/** What somebody else has said, or hasn't yet: it's in what they wrote. Not what they said themselves, nor what the weather or a note says. */
const SAID = /\b(?:did|has|have|had|hasn[’']?t|haven[’']?t|didn[’']?t)\s+(?!(?:i|we|it|that|this|there|you|the (?:weather|forecast|notes?|plans?|news|guide|recipe|files?|documents?|coach)|my (?:notes?|coach|plans?|lists?))\b)(?:[\p{L}’'-]+\s+){1,3}?(?:say|said|repl(?:y|ied)|answer(?:ed)?|write|written|wrote|ask(?:ed)?|sen[dt]|promised?|quoted?|confirm(?:ed)?|mention(?:ed)?|tell|told|got back|get back|been in touch|respond(?:ed)?)\b|\b(?:heard|hear)\b.{0,20}?\bfrom\b|\b(?:word|news|anything|something) from (?!(?:the )?(?:week|month|year|today|yesterday|last|my|this)\b)|\bwho(?:[’']s| has)? (?:wrote|written|replied|messaged|said|asked|been in touch)\b|\bgot back to (?:me|us)\b|\b(?:what|when) (?:[\p{L}’'-]+ ){1,2}(?:said|wrote|promised|quoted)\b/iu;
/** Where it might have been, whatever else it's in. */
const MAY: Record<Area, RegExp> = {
  money: /\b(?:due|renew(?:s|al|ed)?|runs? out|running out|expir\w+|insurance|invoices?|receipts?|charged?|prices?|cheap(?:er|est)?|refund\w*)\b/i,
  mail: /\b(?:book(?:ed|ings?)|reference|confirm\w*|order(?:ed)?|deliver(?:y|ies|ed)|parcels?|tickets?|seats?|invoices?|receipts?|quotes?|prices?|refund\w*|flights?|hotel|check[- ]?in|costs?|arriv\w+|what did i (?:say|tell|write|send|promise))\b/i,
  chats: /\bwhat did i (?:say|tell|write|send|promise)\b/i,
};
/** It asks, however it's put: “show me”, “any”, or only what it's of. */
const ASKS = /^\W*(?:(?:hi|hey|hello|ok(?:ay)?|so|and|but|well|right|now|then|also|please|ask|can you|could you|would you)[ ,]+)*(?:show|list|find|see|check|read|open|look|search|tell me(?! to\b)|give me|sum(?:mar[iy][sz]e)?|add up|total|any(?:thing|one|body)?|catch me up|what|which|when|where|who|whose|how|why|is|are|was|were|do|does|did|has|have|had|(?:can|could|will|would|should) (?:i|we|it|they))\b/i, TELLS = /^\W*(?:(?:so|and|but|well|ok(?:ay)?)[ ,]+)*(?:i|we|pay|don[’']?t|my|our)\b/i;
/** It's to be done to something that's in there: a bill that's moved, an email that's answered. What's only to be remembered, or put on a list, says nothing of what's locked. */
const TO_ONE = /^\W*(?:(?:please|can you|could you|would you|and|so|ok(?:ay)?)[ ,]+)*(?:move|shift|change|rename|cancel|remove|delete|bin|tick|mark|push|bring|split|add|put|log|record|forward|reply|answer|archive)\b(?!.*\b(?:remind\w*|to-?dos?|tasks?|lists?|notes?|diary|calendar)\b)(?:\s+\S+){0,6}?\s+(?:bills?|subscriptions?|payments?|expenses?|budget|e-?mails?|letters?)\b/i;

export interface Of { asked: string; before: readonly { asked: string }[] }
/** `needs`: what it's asked of, with no answer without one of them. `may`: what might have had some of it. */
export function areasAsked({ asked, before }: Of): { needs: Area[]; may: Area[] } {
  const asks = onlyAsks(asked) || ASKS.test(asked) || !TELLS.test(asked) && !doesSomething(asked); if (!asks && !TO_ONE.test(asked)) return { needs: [], may: [] };
  const its = new Set<Area>(), may = new Set<Area>(), money = MONEY.test(asked) || PRICED.test(asked) && !MEASURED.test(asked); if (MAIL.test(asked) && !ADDRESS.test(asked)) its.add('mail'); if (asks && CHATS.test(asked)) its.add('chats');
  // (an email about a bill is an email, and the bill is only what it says)
  if (money) (its.size ? may : its).add('money'); else if (!its.size && asks && SAID.test(asked)) { its.add('mail'); may.add('chats'); }
  for (const a of AREAS) if (asks && !its.has(a) && MAY[a].test(asked)) may.add(a);
  const last = before.at(-1); if (!its.size && !may.size && last && goesOn(asked)) return areasAsked({ asked: last.asked, before: [] });
  return { needs: AREAS.filter((a) => its.has(a)), may: AREAS.filter((a) => may.has(a)) };
}
const any = (): boolean => !!locks.peek()?.shut.length;
/** What it's of, where that's all locked and so there's no answer to give. None: it can be looked for. */
export function lockedFor(o: Of): Area[] { if (!any()) return []; const { needs } = areasAsked(o); return needs.every(isShut) ? needs : []; }
/** What'll not have been looked in, for what's answered without. */
export function withoutFor(o: Of): Area[] { if (!any()) return []; const { needs, may } = areasAsked(o); return AREAS.filter((a) => isShut(a) && (needs.includes(a) || may.includes(a))); }

const it = (all: readonly Area[]): string => all.length === 1 && all[0] !== 'chats' ? 'it' : 'them';
/** “Mail is locked, so it wasn’t looked in.” */
export const notLooked = (all: readonly Area[]): string => `${lockedSaid(all)}, so ${it(all) === 'it' ? 'it wasn’t' : 'they weren’t'} looked in.`;
/** The whole of a page that says only that. */
export const lockedReply = (all: readonly Area[]): Reply => ({ title: lockedSaid(all), says: `Open ${it(all)} and ask again.`, blocks: [], next: [openSaid(locks.peek()?.how)] });
/** For whoever's to answer, so that it's never said that there's nothing where nobody looked. */
export const toldLocked = (all: readonly Area[]): string => `${notLooked(all)} Never say there’s nothing in ${it(all)}.`;
/** It found nothing, which may only be because of where it couldn't look. */
const MISSED = /^\W*(?:nothing (?:here says|(?:was|were) found|like that|(?:here )?(?:about|from|called))|there(?:[’']s| is) nothing (?:here )?(?:about|from|called|that says)|no (?:letters?|e-?mails?|bills?|messages?|record|sign) |nobody called|i (?:couldn[’']t|can[’']t) find|that (?:isn[’']t|wasn[’']t) found)/i;
/** What was made of it, with what wasn't looked in said under it, and the button that opens that and asks again. As it was, where that's nothing to it. */
export function withLocked(p: Partial<Minded>, o: Of & { all: readonly Area[] }): Partial<Minded> {
  const { reply } = p; if (!any() || !reply || p.change || p.how?.rest || p.how?.asks || reply.blocks.some((b) => b.id === CARE)) return p;
  // (Chats is never looked in for an answer, so it's only said of what somebody may have said there)
  const all = o.all.length ? o.all : MISSED.test(reply.title) && (onlyAsks(o.asked) || ASKS.test(o.asked)) ? (['money', 'mail'] as const).filter(isShut) : []; if (!all.length) return p; const open = openSaid(locks.peek()?.how);
  return { ...p, opens: all[0]!, reply: { ...reply, blocks: [...reply.blocks, { id: 'locked', b: 'words', text: notLooked(all), quiet: true }], next: [open, ...reply.next.filter((x) => x !== open)] } };
}
