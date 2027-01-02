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
export type NearParts = Of<'nearDay', NearDay> | Of<'nearWarn', NearWarn> | Of<'nearYes', NearYes>;
export const NEAR_KINDS: readonly NearParts['k'][] = ['nearDay', 'nearWarn', 'nearYes'];
