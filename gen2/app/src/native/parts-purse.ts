// The parts of Money's own pages, from `can.native` 14: one large figure, the months to go along, what it went on, and a bill with how it's shared. Every amount is in words already, as the web's own sums have it, and every place a
// finger can land on is here with what it says. ios/Native/Sums/PurseBits.swift is the other half.
import type { Act, Face } from './paper.ts';

type Of<K extends string, T> = { id: string; k: K } & T;
/** What a page is about, straight on the ground: “£50”, “to pay”, “before the month ends”. */
export interface PurseTop { /** small, over it, where it's worked out and not known: “About” */ before?: string; value: string; /** beside it */ unit?: string; /** under it */ text?: string; /** smaller, under that: two at most */ side?: { id: string; value: string; label: string }[] }
/** What came in and what went out, a month at a time: two bars standing on the same line, the narrower in front, and glass on the one that's picked. */
export interface PurseMonths { /** for whoever's listening: “In and out, 6 months” */ name: string; /** oldest first, twelve at most */ stops: PurseMonth[]; /** the one it opens at and goes back to */ rest: string; /** under the words: each takes the glass to its month */ rows?: { id: string; title: string; stop: string }[] }
export interface PurseMonth {
  /** 2026-12 */ id: string; /** under it: “Dec” */ foot: string; /** how tall each is, 0 to 1 */ in: number; out: number;
  /** the large figure, what's beside it and what's under: “£412”, “left”, “in December, so far” */ value: string; unit: 'left' | 'over'; when: string; /** “£1,480” and “£1,068” */ ins: string; outs: string;
  title: string; text?: string; /** all of it in words */ said: string;
}
/** One bar in parts, in the six colours of spending, and what each came to. `ink`: as Library's Money has it, and left out it's grey. */
export interface PurseWent { title: string; items: { id: string; label: string; value: string; part: number; ink?: number; href?: string }[] }
/** A bill, a subscription, a payment or an account: whose it is and when, which go at the sheet's head with its name, what it comes to, and who shares it. */
export interface PurseBill { face: Face; /** “Due Sunday 27 December” */ text: string; late?: true; value: string; unit?: string; split?: PurseSplit }
export interface PurseSplit {
  /** “Split evenly” */ name: string; people: { id: string; /** “You” */ name: string; pic?: string; value: string; /** of it all, 0 to 1 */ part: number }[]; /** what's wrong with the parts as they are */ bad?: string;
  /** between two, whose line is pulled: every place it can be let go, and what each then pays. What's told is `press`, with the stop's id. */ hand?: { press: string; rest: string; stops: PurseStop[] };
  /** opens who shares it */ change?: Act;
}
export interface PurseStop { id: string; /** how much of it the first has, 0 to 1 */ part: number; /** what each pays */ values: [string, string]; said: string; /** it's even, and holds a finger a little */ even?: true }
export type PurseParts = Of<'purseTop', PurseTop> | Of<'purseMonths', PurseMonths> | Of<'purseWent', PurseWent> | Of<'purseBill', PurseBill>;
export const PURSE_KINDS: readonly PurseParts['k'][] = ['purseTop', 'purseMonths', 'purseWent', 'purseBill'];
/** As many places as a split's line can be let go. */
export const HANDS = 48;
