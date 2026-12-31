// Fitness for an app at 12 or more: seven pages side by side, in one paper (parts-fits.ts). Each page has a file of its own, which is given all of this and says only that page, so that one
// that's waiting never holds up another. What today comes to is worked out once, in ./fitness-paper.ts, and an older app's page is made of the same. Pure.
import type { AnswerOf, Check, FitBrief, Season, Session } from '@inflite/contract';
import type { Got } from '../screens/fitness/says.ts';
import type { Asked, Press } from './fitness-paper.ts';
import { allOf } from './fits-all.ts';
import type { FitsMore, MorePress } from './fits-more.tsx';
import { keptFits } from './fits-kept.ts';
import { powerOf } from './fits-power.ts';
import { raceOf } from './fits-race.ts';
import { readyPageOf } from './fits-ready.ts';
import { rideOf } from './fits-ride.ts';
import { shapeOf } from './fits-shape.ts';
import { weekOf } from './fits-week.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { FitsId, FitsParts } from './parts-fits.ts';
import type { Mood } from './parts-front.ts';

/** What today comes to, as ./fitness-paper.ts works it out for every app. Each list is empty where there's none of it to say. */
export interface Answered {
  /** today's one answer, in words */ said: { mood: Mood; title: string; says?: string }; /** what's next, where there's one to draw: today's, or with `over` when it is */ next: { s: Pick<Session, 'id' | 'workout' | 'is' | 'starts' | 'sport'>; over?: string } | null; /** what can be done about today, Start first */ can: Act[]; /** what's been done today */ did: FitBrief[];
  /** how it felt */ felt: Part[]; /** what the plan did about it, with a way to put that back */ changed: Part[]; /** the ones they planned themselves */ own: Part[]; /** it's waiting to be sent */ waits: Part[];
  /** ill or hurt */ off: Part[]; /** what they've said of themselves so far, while they're asked. Null: they aren't being */ asks: Partial<Check> | null; /** how they are, or the questions */ are: Part[]; /** they can say how they are, asked or not */ tells: boolean; /** each thing how ready they are goes by, beside what's usual for them */ why: Row[]; /** where a session that was made easier went */ moves: Part[];
  /** a connection that's stopped, or is still bringing things in */ stopped: Part[]; /** the ways to begin, with nothing here yet */ begin: Part[]; /** what's under one button in an older app's corner */ corner: Act[]; /** what each of those that's pressed does */ does: Record<string, Press>;
}
export interface FitsAsk {
  /** as fitness-paper.ts has it */ a: Asked; day: Answered; /** the six weeks' answer, always there */ six: Got | null; /** 12 months, all sports, a second later */ year: Got | null; season: Season | null; nights: AnswerOf<'fitness.nights'> | null; more: FitsMore;
  /** how much of each day's was hard, by the day, as far as the server says */ splits?: ReadonlyMap<string, { hard: number; known: number }>; /** the nights were asked for, and couldn't be read */ nightsLost?: boolean;
}
/** What a press on one of the seven does: today's, or one of what ./fits-more.tsx does. */
export type FitsPress = Press | MorePress;
/** What each page's file gives. */
export interface FitsMade { part: FitsParts; does: Record<string, FitsPress> }

/** Which of them is open, and whose. It's here and not in the maker, which is taken away whenever they go to another page: so what they come back to is there already. */
let open: { who: string; page: FitsId } | null = null;
export const opens = (who: string, page: FitsId): void => { open = { who, page }; };
/** Whether they've been here a moment already: if not, they've only just come to Fitness. */
export const wasOpen = (who: string): boolean => open?.who === who;
/** All, for somebody else's account, or until one's been said. */
export const openOf = (who: string): FitsId => open?.who === who ? open.page : 'all';

/** The seven, in their order. (All's two pictures are drawn from Week and Shape, and their headings are said by those too) */
function sevenOf(o: FitsAsk): FitsMade[] { const ready = readyPageOf(o), week = weekOf(o), shape = shapeOf(o); return [allOf(o, week, shape), ready, week, shape, powerOf(o), raceOf(o), rideOf(o)]; }
/** `kept`: the same as it may be kept to open on (./fits-kept.ts), once it's today's. `alone`: what that's made of, where some of this is of another day: the same without it. */
export function fitsPaper(o: FitsAsk, alone = o): { paper: Page; does: Record<string, FitsPress>; kept?: Page } {
  const seven = sevenOf(o);
  return { does: Object.assign({}, ...seven.map((x) => x.does)) as Record<string, FitsPress>, paper: { title: 'Fitness', look: 'plain', parts: [...o.a.notes, ...seven.map((x) => x.part)] }, ...(o.a.fresh ? { kept: keptFits(alone, alone === o ? seven : sevenOf(alone)) } : {}) };
}
