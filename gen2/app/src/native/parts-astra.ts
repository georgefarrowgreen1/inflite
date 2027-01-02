// The parts only Astra's own pages have, from `can.native` 14: its world as the picture a page begins with, and what's joined to a ride. ios/Native/Sums/AstraBits.swift is the other half.
import type { Act } from './paper.ts';

type Of<K extends string, T> = { id: string; k: K } & T;
/** What a page begins with: a picture of Astra's world, going down into the page, with the page's own name large over the foot of it. First on its page, and then there's no name beside Back. */
export interface World { title: string; text?: string; /** it isn't as tall, where there's much to do under it */ low?: true; /** something's on its way: 0 to 1, or true where nobody knows how far it is */ going?: number | true }
/** Something the ride's ridden with. `on`: it's joined, and has a green dot. `off`: it isn't; left out, it isn't a thing that can be. */
export interface JoinedRow { id: string; title: string; /** at its end: “Joined, 72 bpm” */ end: string; on?: boolean; /** it opens something, and has an arrow */ press?: string; off?: boolean; /** its bike, drawn beside it in this colour (#rrggbb) */ bike?: string; /** all of it, for whoever's listening */ said: string; acts?: Act[] }
export type AstraParts = Of<'world', World> | Of<'joined', { items: JoinedRow[] }>;
export const ASTRA_KINDS = ['world', 'joined'] as const;

/* ---- over a ride (ride-glass.tsx) ---- */
/** One figure over the road, as it's read at arm's length. */
export interface GlassFig { id: string; value: string; unit: string; said: string; /** easy to all out, 1 to 7 */ zone?: number; /** pink */ heart?: true }
/** What's over the engine's picture while it's all the web page draws: a ride, a look along a road before it's ridden, or somebody's ride being watched. Said about once a second, and never kept. */
export interface Glass {
  is: 'ride' | 'look' | 'watch'; /** the road, and under it which lap, or how it is */ place: string; says?: string;
  main?: GlassFig; figs: GlassFig[];
  /** the road ahead: how high, evenly, in metres, and what's said of it */ ahead?: { points: number[]; value: string; detail: string; said: string };
  /** the part of a session that's on. `part`: how much of it's done, 0 to 1 */ step?: { title: string; left: string; next?: string };
  /** the ways at the next junction, from left to right */ ways?: { title: string; items: { id: string; label: string; says: string; turn: 'left' | 'right' | 'up'; on?: true }[] };
  /** said in passing, or for as long as it's so */ told?: string;
  /** more and less of something: how hard the session is, the watts that are made up */ dial?: { label: string; value: string; less: Act; more: Act };
  /** along a road, or through a ride that's watched */ slide?: { id: string; label: string; value: number; to: number; said: string };
  /** at its foot, where a thumb is: two or three. `held`: it's held, and not pressed */ acts: (Act & { held?: true })[]; /** everything else, in a sheet */ more: Act[]; /** and which one of a few, in the same sheet */ choose?: GlassPick[];
  /** who's on the road, as a page of its own in the same sheet: only while that's open there, which `who` is told, yes or no */ who?: GlassWho;
}
export interface GlassPick { id: string; label: string; on: string; items: { id: string; label: string }[] }
/** Those near on the road, and what can be done with them. `ink`: what they wear (#rrggbb) */
export interface GlassWho { title: string; lines: string[]; riders: { id: string; label: string; says: string; end: string; you?: true; ink?: string }[]; choose?: GlassPick[]; acts: Act[] }
