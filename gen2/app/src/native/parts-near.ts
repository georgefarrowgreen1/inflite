// The parts of the iPhone app's own pages of a day's weather, a warning, what's waiting for a yes, the weather along a way, something being added and what's put in order, from `can.native` 14. As with the rebuilt pages' others
// (parts-deep.ts), every place a finger can land on is here already, with its words. ios/Native/Sums/NearBits.swift is the other half.
import type { Act } from './paper.ts';
import type { RainArea } from './parts-late.ts';

type Of<K extends string, T> = { id: string; k: K } & T;
/** Which of them the picture's of. */
export type NearSee = 'temp' | 'rain' | 'wind';
/** A day of weather, over the lake. */
export interface NearDay {
  /** what it's about, on glass, with the days either side of it */ turn: { label: string; text: string; before?: Act; after?: Act };
  high: string; low: string; title: string; text?: string;
  /** an hour each, in order. None: they're on their way, or `none` says why not */ stops: { /** 0 to 24 */ at: number; time: string; /** 0 to 1 up the picture */ t: number; r: number; w: number; /** how warm that is to anyone: 0 to 1 */ warm: number; says: Record<NearSee, string> }[];
  /** which of them it opens at */ rest: number; /** what the lake behind calls its first midnight: 24 for tomorrow */ lake: number; wait?: true; none?: string; again?: Act;
  facts: { id: string; label: string; value: string; text?: string }[];
  /** when it's up and down, in hours, and where it is now, today */ sun?: { up: number; down: number; now?: number; upSays: string; downSays: string; text: string };
}
/** An official warning, in the words of whoever gave it. */
export interface NearWarn {
  level: RainArea['level']; /** “Amber” */ tag: string; /** “Sunday” */ day: string; /** “27 December, 06:00 to 18:00” */ when: string;
  /** where it covers, and the place it's for. `href`: the whole map */ map?: { areas: RainArea[]; lat: number; lon: number; place: string; href: string };
  /** the day or days it's in, and how much of them is in force. Each stop is an hour of the forecast's, in the forecast's own figures */ bar: { from: number; to: number; ticks: { at: number; label: string }[]; stops: { at: number; says: string }[]; rest: number };
  title: string; by?: string; text: string[];
}
/** What's waiting for a yes: each thing with a switch, as it is and as it would be. What's pressed is told by the thing's own id, with `on` or `off`. */
export interface NearYes {
  items: { id: string; on: boolean; /** it can't be switched now */ off?: true; title: string; lines: string[]; /** quieter, under those */ under?: string; /** why it can't be said yes to as it is, or what it runs into */ bad?: string;
    /** where it is in its day now, and where it would be, each from 0 to 1 */ was?: [number, number]; will?: [number, number]; glyph?: string }[];
  /** the day it's all in, as it would be: every one of them switched on, and what's there already. What's `was` is only where something's been moved from */
  day?: { title: string; says: string; ticks: { at: number; label: string }[]; blocks: { id: string; from: number; to: number; title: string; time: string; as: 'was' | 'will' | 'there' }[] };
}
/** The weather along a route, for every time there is to leave: what one's moved to is here already. */
export interface NearWay {
  /** how high it is, 0 to 1, evenly along it. None: it isn't known, and it's drawn flat */ heights: number[]; /** “46 km” */ far: string;
  starts: { time: string; /** “back by 12:22” */ back: string; title: string; text?: string; /** what they'd miss, or that it's dark */ bad?: string; /** “24 km/h” and which way it blows to, in degrees from up */ wind?: string; to?: number;
    /** how it meets them, from the start to the end of it */ spans: { to: number; as: 'against' | 'across' | 'behind' }[]; /** “11:20, 20 km, 6°” and “Wind against you” */ stops: { at: number; says: string; under: string }[]; sums: { as: 'against' | 'across' | 'behind'; value: string; label: string }[] }[];
  /** the one it opens at, and the ride's own */ rest: number; own?: number; /** told of the one that's been moved to, so that what's under it goes by the same */ look?: string; /** what's done with one: “Leave at” is said before its time. None: nothing is, from here */ press?: string; word?: string; busy?: true;
}
/** The day something's being put in, with what's on already and the new thing in it, to be moved up and down. Each end is told as `HH:MM`, as its own field would be. */
export interface NearAdd {
  /** “Monday 28 December” */ day: string; /** in hours from its midnight: one that ends the next day goes past 24 */ from: number; to: number; title: string; there: { id: string; title: string; time: string; from: number; to: number }[];
  /** “Nothing else is on then.” Not said when something is: the sheet says what */ free?: string; press: { from: string; to: string }; wait?: true;
}
/** Things in the order someone wants them, each with a switch where it can be turned off. One that's put down somewhere else is told as `id:place`, where the place is among those that can be moved. */
export interface NearOrder { press: string; items: { id: string; title: string; detail?: string; turn?: { id: string; on: boolean; off?: boolean }; /** it's off, so it has no place */ still?: true; act?: Act }[] }
/** A month to pick a day from, or a week of one. What's pressed is told by the part's own id, with the day's. */
export interface NearMonth { heads: string[]; weeks: { id: string; /** “26” */ n: string; /** all of it in words */ said: string; /** how much is on it, 0 to 3 */ many: number; today?: true; on?: true; /** it's another month's */ out?: true }[][] }
export type NearParts = Of<'nearDay', NearDay> | Of<'nearWarn', NearWarn> | Of<'nearYes', NearYes> | Of<'nearWay', NearWay> | Of<'nearAdd', NearAdd> | Of<'nearOrder', NearOrder> | Of<'nearMonth', NearMonth>;
export const NEAR_KINDS: readonly NearParts['k'][] = ['nearDay', 'nearWarn', 'nearYes', 'nearWay', 'nearAdd', 'nearOrder', 'nearMonth'];
