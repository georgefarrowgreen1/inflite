// (can.native 12) What the app's Fitness is made of: seven pages side by side, each one part of its own. The same in ios/Native/Sums/FitsBits.swift, and held together by
// the made-up pages in ios/Fixtures/papers. What has to be so of all seven is in app/test/native-good.ts (`isFits`), and what's pressed in ios/Native/NATIVE.md: `page` says
// which of them is open, and a row or a button pressed as `page:ready` goes to that one, which the app does by itself.
import type { Act, Part } from './paper.ts';
import type { Bits } from './parts-plan.ts';

/** The seven, in this order, always all of them. A page's `id` is its name here. */
export type FitsId = 'all' | 'ready' | 'week' | 'shape' | 'power' | 'race' | 'ride';
/** What every page has. Always one of `got`, `none` and `waits`, and never two. */
type Of<K extends string, G> = {
  k: K; /** in the bar */ label: string; /** the bar's button, for whoever's listening */ says: string;
  got?: G; /** there's nothing to draw, and what would change that */ none?: { title: string; text?: string; acts?: Act[] }; /** it isn't known yet */ waits?: true;
  /** straight under its heading */ now?: Part[]; /** at its foot */ parts?: Part[];
};
/** A label and a figure under it, ready to be shown */ export interface FitsFig { value: string; label: string }
/** Minutes: easy, hard, and those that don't say which */ export type FitsLong = [easy: number, hard: number, plain: number];
export interface FitsAll { title: string; text?: string;
  /** what's next, drawn. `over`: when, where it isn't today */ next?: { over?: string; name: string; time: string; says: string; href?: string; bits: Bits; acts?: Act[] };
  /** the headings of the two pictures, which are drawn from the pages `week` and `shape` of this same paper */ week?: { title: string; end?: string }; shape?: { title: string; end?: string } }
export interface FitsReady { title: string; text?: string; /** `at` 0 to 1 */ score?: { value: string; at: number; says: string };
  /** what it's made of. `got` add up to the score, and `of` to 100 */ made?: { title: string; items: { id: 'sleep' | 'body' | 'legs'; label: string; got: number; of: number; value: string; text: string }[] };
  /** fourteen nights, oldest first, 0 to 1 up its own scale; null: none known. `band`: what's usual. `when`: which night the figure's of, where it isn't last night */
  nights?: { id: 'asleep' | 'rest' | 'hrv'; label: string; value: string; when?: string; dots: (number | null)[]; band?: [number, number]; says: string; href: string }[] }
export interface FitsWeek { title: string; text?: string; /** their week, whole: “Open your week” at its foot, which isn't a part of its own */ href: string;
  /** Monday first, seven of them. `was`: done. `ahead`: still to come. Neither: rest, or missed */ days: { id: string; short: string; name: string; time?: string; title: string; text?: string; was?: FitsLong; ahead?: FitsLong; missed?: true; today?: true; href: string; says: string }[];
  /** `end` is of all that's asked of the week, `askedIn` over what's done and what isn't: a run that was asked to be easy is in it, though its own minutes don't say which they were. And of what they've done besides, which is in `value` too */
  strips: { id: 'easy' | 'hard' | 'all'; label: string; value: string; end?: string; /** 0 to 1; left out where nothing was asked */ at?: number; says: string }[] }
export interface FitsSpan { id: '8w' | '6m' | '1y'; label: string; title: string; text?: string; /** which place is today: it's in every list below, and all of them are as long */ now: number;
  /** 0 to 1 across */ x: number[]; fit: number[]; tired: (number | null)[]; /** each place's day, and its two figures as they're shown */ at: string[]; said: [fitness: string, tired: string][];
  /** only on 8 weeks, and only as far as today (`now + 1` of them): what was done that day, "Load 62" or "Nothing recorded" */ did?: string[];
  /** the first and last day under it */ ends: [string, string]; /** said while the glass is past today */ later?: string; figures: FitsFig[]; says: string }
export interface FitsShape { names: [fitness: string, tired: string]; /** the first is the one it opens at */ spans: FitsSpan[] }
export interface FitsPower { title: string; text?: string; /** six, clockwise from the top. No `value`: nothing's known for it. `at`: it against the most it could be, 0 to 1 */
  petals: { id: string; label: string; value?: string; could?: string; at?: number; title: string; text?: string; says: string }[];
  /** the session that would help most */ helps?: { name: string; time: string; text?: string; says: string; href: string; bits: Bits; act?: Act } }
export interface FitsRace { days?: FitsFig; title: string; text?: string; href?: string; /** each a week, Monday first. `now`: this one. What's before it is done */ now: number;
  weeks: { id: string; minutes: number; phase?: 'steady' | 'building' | 'easing' | 'race'; title: string; text: string; says: string }[]; phases: { at: number; label: string }[];
  times?: (FitsFig & { text?: string })[] }
export interface FitsRide { title: string; text: string; href: string;
  /** the way it went, evenly by distance, 240 places at most: across and down in a box of 1000 (north up), how high 0 to 1 (left out: not known), and how hard 0 to 1 */
  way?: { x: number[]; y: number[]; up?: number[]; hard?: (number | null)[]; loop: boolean }; ends?: [string, string]; top?: { at: number; text: string };
  /** along it. `at` and `them` are places on `way`; `them` is where they were on their best at the same moment. `part`: which of `titles`. Where this ride
      is itself the quickest, “your best” is the one before it: `says` has “your best before this”, and a figure's own label is still only “185 on your best”, as drawn */
  stops?: { at: number; them?: number; gap?: string; part: number; text: string; figures: FitsFig[]; says: string }[]; titles?: string[];
  /** no way to draw (indoors): how it was made up */ bits?: Bits; figures?: FitsFig[];
  felt?: { id: string; title: string; on: string; items: { id: string; label: string }[]; /** why it can't be said just now */ off?: string } }
/** (`id` is one of the seven, in their order: a type that said so couldn't be told from every other part's by those that put one together) */
export type FitsParts = { id: string } & (Of<'fitsAll', FitsAll> | Of<'fitsReady', FitsReady> | Of<'fitsWeek', FitsWeek> | Of<'fitsShape', FitsShape> | Of<'fitsPower', FitsPower> | Of<'fitsRace', FitsRace> | Of<'fitsRide', FitsRide>);
/** Each page's own kind, in the pages' order. */
export const FITS_KINDS: readonly FitsParts['k'][] = ['fitsAll', 'fitsReady', 'fitsWeek', 'fitsShape', 'fitsPower', 'fitsRace', 'fitsRide'];
/** And their names, in the same order. */
export const FITS_IDS: readonly FitsId[] = ['all', 'ready', 'week', 'shape', 'power', 'race', 'ride'];
