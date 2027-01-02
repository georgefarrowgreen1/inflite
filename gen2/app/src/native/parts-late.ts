// (can.native 8) What the app's pages for the rain map, about a chat and the first time are made of. The same in ios/Native/Sums/LateBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act, Face } from './paper.ts';

/** A quarter of an hour. `high`: how much falls, 0 to 1. `how`: dry, light, steady or heavy, 0 to 3. `pic`: the app's name for the picture of the rain then, laid over all of `box`. */
export interface RainStep { time: string; says: string; high: number; how: 0 | 1 | 2 | 3; snow?: true; /** under the bar */ mark?: string; pic?: string; /** (14) another layer's own colour: `rrggbb` */ ink?: string }
export interface RainBox { north: number; south: number; west: number; east: number }
export interface RainArea { id: string; level: 'yellow' | 'amber' | 'red'; /** lat, lon, lat, lon */ ring: number[] }
/** Something at the top of about a chat. One with `acts` is a menu. */
export interface Quick { id: string; label: string; glyph: string; on?: true; off?: true; says?: string; href?: string; acts?: Act[] }
export interface Pill { id: string; label: string; on: boolean; glyph?: string }

export type LateParts = { id: string } & (
  /** The rain over a map, a quarter of an hour at a time: the place it's for, and where else they keep. `box` is what each picture covers. (Apps up to 34.1 draw an arrow over it where a page says `blows`, so none does.) Moved about, `{id: 'moved', value: 'lat,lon'}`. */
  | { k: 'rain'; place: string; lat: number; lon: number; box?: RainBox; steps: RainStep[]; /** the pictures are on their way */ wait?: true; others: { id: string; name: string; lat: number; lon: number; href: string }[]; areas?: RainArea[]; warn?: { id: string; level: RainArea['level']; label: string }; note?: string; again?: Act }
  /** Who's in a chat, up to three of them large. */
  | { k: 'crowd'; faces: Face[] }
  | { k: 'quicks'; items: Quick[] }
  /** Pictures shared in a chat, by the app's names for them, the newest first. Pressing one is its `id`. */
  | { k: 'shared'; title: string; pics: { id: string; /** once the app's been given it */ pic?: string; film?: true; says: string }[]; end?: Act }
  /** One step of the first time: large words over the lake, what there is to choose, how many steps there are and which this is, and the way on. A pill is `{id, value: 'on' | 'off'}`. */
  | { k: 'first'; big: string; says?: string; pills?: Pill[]; ways?: { id: string; title: string; detail?: string; glyph: string; done?: true }[]; steps: number; at: number; next: Act; rest?: Act }
);
export const LATE_KINDS: readonly LateParts['k'][] = ['rain', 'crowd', 'quicks', 'shared', 'first'];
