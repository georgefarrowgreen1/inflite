// What Ask's mind is made of: a model that can look things up, the look-ups it's given, and what it makes of them. The model thinks and
// writes; the looking up, the sums and anything that changes are InFlite's own, here on the page. What it writes is checked against what
// was found (./check.ts) before anyone sees it, and nothing it puts forward is done until it's kept.
import type { AnswerOf, Item, RouteName } from '@inflite/contract';
import type { Answer, Ask, CallFailed } from '@inflite/client';
import type { Area } from '../../../native/locks.ts';
import type { Block, Find, MindPicture } from '../../../native/parts-mind.ts';
import type { Reads } from '../reads.ts';
import type { Records, Step } from '../records.ts';
import type { After, Sort } from './talk-types.ts';
import type { HowOn, Trains } from '../next/how-types.ts';
import type { Asks, LetterRead, SheetOn } from '../next/whole-types.ts';
import type { Wellness } from './well.ts';
import type { FactPage } from '../next/page.ts';
import type { DayAsk } from '../next/sort.ts';

/** One thing asked for, of a look-up or of an answer. `may`: it can be left out. */
export type Field = { name: string; about: string; may?: true } & (
  | { is: 'text' | 'number' | 'yes' } | { is: 'choice'; of: readonly string[] }
  /** several, `most` at the most: words where `of` is left out, and otherwise things with those fields */ | { is: 'list'; of?: readonly Field[]; most?: number } | { is: 'thing'; of: readonly Field[] });
export type Args = Record<string, unknown>;

/** What a look-up found. */
export interface Found {
  /** for the model to read: short plain lines, 1,200 characters at the most. Anything other people wrote goes in through `quoted` (./check.ts) */ text: string;
  /** what times, amounts, dates and names may be said from: the lines they're in, as they were written */ facts: string[];
  /** shown as it's found, each with where it came from */ finds?: Find[]; picture?: MindPicture; blocks?: Block[];
  change?: Change; /** it couldn't be done, and this says so to the person */ no?: string; /** those of its facts that are how their body is: they can be said to them, and nothing's written to anybody else from them */ private?: readonly string[];
}
/** Something it would change, shown in place and done only when it's kept. */
export interface Change {
  /** what's done, as Ask's plans are: each can be undone */ steps: Step[]; /** or what only a route of its own does (time away, a plan begun). It gives back a way to undo it */ acts?: { say: string; go(): Promise<{ undo?: () => Promise<unknown> }>; /** what it does to their training (../next/gate.ts) */ trains?: Trains }[];
  /** what's on the page while it waits */ picture?: MindPicture; blocks: Block[]; /** on the button that keeps it, if the model has no better: "Keep it" */ keep: string;
  /** the day it's about */ day?: string; /** what's worth knowing before saying yes */ notes?: string[]; /** its asked-for parts, so that what's said next can change it */ parts?: unknown[]; /** somewhere to go once it's done */ go?: string; /** the things it's about, as they were when it was put forward (./step-from.ts) */ from?: Item[]; /** what they'd said that it goes against and was let, as it's what they asked for: which things they said that in (./talk-limits.ts, `letBy`) */ let?: string[];
}
export interface Look {
  /** a short snake_case verb and noun: `read_day` */ name: string; /** what it's for and when to use it, in a sentence or two. The model reads this */ about: string; takes: readonly Field[];
  /** what's said while it looks: "Looking at Saturday" */ busy(a: Args): string; run(a: Args, c: Ctx): Promise<Found>;
}
/** One of InFlite's own routes, by its name in the contract, for what the records haven't got. */
export type Read = <N extends RouteName>(name: N, ask: Ask<N>) => Promise<AnswerOf<N>>;
/** How InFlite's told of something that has been kept, by a route of its own. */
export interface Telling { call<N extends RouteName>(name: N, ask: Ask<N>): Promise<Answer<N>>; fresh(): void; code(e: unknown): CallFailed['code'] }
export interface Ctx {
  /** A look-up reads InFlite through this and never through data.ts, as the trial answers it from a life that's made up (./reading.ts has the real one). A route that gives bytes gives its Response */ read: Read;
  /** what's been found so far this time, by any look-up */ facts?: readonly string[]; /** those of them that only say nothing was found */ misses?: readonly string[]; /** those of them that are how their body is, which nothing's written for somebody else from */ hidden?: ReadonlySet<string>; /** what stands in for InFlite when a change is kept, in tests */ tell?: Telling;
  r: Reads | Records; signal: AbortSignal; /** what they said, and what was said before it */ asked: string; before: Turned[]; /** all they've asked today, first to last, whatever came of it: how they said they are still counts (./effort.ts) */ today?: readonly string[]; /** how they are, once that's been weighed (../next/how-you-are.ts): it's gone by in place of anything read here */ how?: Wellness; /** the app records a ride indoors, so that's where one begins. It's said and never looked up, as a look-up goes only by what it's handed */ inside?: true; /** where they were when they asked, as a path */ on: string; /** what's waiting to be kept, which this may change */ change?: Change;
  /** what they've told it to remember */ known: string[]; /** the words read off a picture they took, and the picture's key */ seen?: { words: string; pic: string; /** the pieces of them that were read out alone (../next/letter.ts) */ read?: LetterRead };
  /** asks the model one small thing by itself, by set choices or to copy words out (../next/small.ts). None: there's no model to ask */ small?: Asks; /** which of Apple's models that is, as the smaller one has less room */ size?: 'large' | 'small';
  /** has the model write something by itself: a message, a list. Null when it couldn't */ write(o: { about: string; from: string; shape?: readonly Field[]; loose?: true; /** a recipe's in it: its amounts are of the world */ amounts?: true; /** tokens it may take, for something long */ most?: number; /** what it's told in place of what it always is: it's written once, and whoever asked holds it to what it should be */ how?: string }): Promise<string | null>;
}
/** A turn of what's been said so far, for the model to have. */
export interface Turned { asked: string; said: string; change?: string; /** what it was answered from */ facts?: readonly string[]; /** the messages it wrote, by what they'd have said and what was kept out (../next/message.ts): for the next one, and never for the model */ wrote?: readonly { points: readonly string[]; kept: readonly string[] }[]; /** what was asked of their days, and how its title was put, where it was answered from facts (../next/page.ts): “And Friday?” is that again. It's never given to a model */ built?: { ask: DayAsk; title: string }; /** from an earlier day: what they asked then is here to go on from, and nothing's shown by it */ old?: true }

/** The model, whichever it is. The app's is Apple's (./brain.ts), and tests and the trial can put another in its place. */
export interface Brain {
  /** `large`: the 20-billion one. `room`: how many tokens it has for everything */ size: 'large' | 'small'; room: number; name: string;
  /** Runs it once, with its look-ups. With a `shape` it answers in those fields, as JSON in `json`; `live` hears that as it's written. Null when it couldn't. */
  run(o: Run): Promise<{ text: string; json?: unknown; /** there wasn't room for all of what they said */ cut?: true; /** the app still has the conversation, to be gone on with, and this many tokens are in it */ held?: number } | null>;
}
export interface Run {
  instructions: string; text: string; looks?: readonly Look[]; ctx?: Ctx; shape?: readonly Field[]; pic?: string; /** more freely, for writing something new */ loose?: true; /** something long's to be written, which is worth a longer wait */ long?: true; /** tokens it may write */ most?: number; signal: AbortSignal; /** the conversation this is of, for the app to keep. `more`: it goes on with one, saying only this, where the app has it still; `text` is what's said where it hasn't */ talk?: { id: string; more?: { text: string; used: number } };
  live?: (sofar: string) => void; /** told as each look-up starts and ends */ looking?: (l: Look, a: Args, f?: Found) => void;
}
/** What it says, all of it its own words. */
export interface Reply {
  /** a few words, large: the answer itself */ title: string; /** a sentence or two under it */ says?: string; /** a figure that's the whole of the answer: £1,960 */ figure?: string;
  /** the rest of the page, as it chose to lay it out */ blocks: Block[]; /** on the button, when there's something to keep */ keep?: string; /** what they might say next, in their words */ next: string[]; /** its set words say that it's still to be kept, so they go once it is */ waits?: true; /** something they've told it that's worth remembering, as they'd put it */ remember?: string; /** its title's still being written, so it may stop in the middle of what it was going to say */ begun?: true;
}
export type MindState = 'idle' | 'look' | 'made' | 'busy' | 'done' | 'wrong';
/** One thing that's been done of a change, and its way back. `to`: who it told. */
export interface Did { what: string; undo(): Promise<unknown>; to?: string }
/** What's done of one that couldn't all be: `went`, the acts that have gone to somebody and can't come back, and `told`, who they were; `left`, what else wouldn't go back, `steps` among it when that's the plan. */
export interface Partly { went: string[]; told: string[]; left: Did[]; plan?: string }
/** What a page put forward that isn't waiting any more, for if they'd have it after all: ./talk-back.ts. */
export interface Once { change: Change; reply?: Reply; picture?: MindPicture; day?: string }
/** One thing asked, and all that's come of it. */
export interface Minded {
  id: string; asked: string; on: string; at: number; state: MindState; /** "Looking at Saturday" */ busy?: string; finds: Find[]; reply?: Reply; picture?: MindPicture; change?: Change; /** Ask's plan for the change, in InFlite */ plan?: string; wrong?: string; undo?: () => Promise<unknown>; /** a picture that went with it */ pic?: string;
  /** the day it's about, for the page's own light and weather */ day?: string; /** InFlite's offering this itself, and wasn't asked */ first?: true;
  /** what it was answered from, the lines most use to whatever's asked next */ facts?: string[]; /** what of it is done already, from a time it couldn't all be: it isn't done twice */ part?: Partly; /** they've been told that something a message speaks of has moved since */ told?: true; /** whose it is: nobody else who signs in here sees it */ account?: string;
  /** what was locked on this iPhone and open as this was made, so what's in it may be from there: it goes as one of them shuts (./store.ts) */ locked?: Area[]; /** it says only that this is locked, and opening it asks again */ opens?: Area;
  /* (what makes several of these one talk: ./talk-types.ts) */
  /** the page they were on when they said it, by its id, and what saying it does to that */ of?: string; sort?: Sort;
  /** the words on the gold button as they pressed it, which count as something they said */ pressed?: string; /** what the page says once it's kept, by ./talk-after.ts: what it answered is still `reply` */ after?: After;
  /** what was to go to somebody and hasn't: they pressed Stop inside the ten seconds, or InFlite was shut in them. What else there was has been done */ unsent?: { to: string; why: 'stopped' | 'shut' };
  /** what it put forward, once something said since has taken its place or it's been put back */ once?: Once;
  /** it was stopped before there was an answer, and only its words are left: they're no page, and what they rule out still holds */ heard?: true;
  /** how they are, as this page has it: ../next/how-types.ts */ how?: HowOn;
  /** the general sheet that's on it, for what they say next to change: ../next/sheet.ts */ sheet?: SheetOn;
  /** the facts that its title and its lines are made of, where it was answered from those, so that a figure on it can be held to see where it's from: ../next/page.ts */ built?: FactPage;
}
