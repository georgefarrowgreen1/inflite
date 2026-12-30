// (can.native 9) What the app's Fitness begins with is made of. The same in ios/Native/Sums/FrontBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act, Face } from './paper.ts';
import type { Outing } from './parts-done.ts';
import type { Bits } from './parts-plan.ts';

/** How the sky is over it: ember when they're very tired, evening once it's done, clear when it's a day to go, still when it's one to rest, gold for a race. */
export type Mood = 'spent' | 'done' | 'fresh' | 'rest' | 'race';
export interface Door { id: string; /** what's drawn on it */ art: 'race' | 'season' | 'routes' | 'astra' | 'progress' | 'friends' | 'bikes'; title: string; says?: string; href: string; /** a route's way, across and down in turn, in a box of 100 */ shape?: number[]; /** each 0 to 1 */ bars?: number[]; faces?: Face[] }
export type FrontParts = { id: string } & (
  /** Today's one answer, over the last weeks as a range of hills: a day to a place, oldest first and today last. `part` is how high, and `light` how much was done that day, each 0 to 1. A finger along it says what a day was. */
  | { k: 'land'; mood: Mood; title: string; says?: string; /** all of it, for whoever can't see it */ about: string; href: string; days: { label: string; value: string; part: number; light: number }[] }
  /** What they've done, each as the shape it made: beside each other while there are one or two, and slid along past that. `big`: today's */
  | { k: 'outs'; title?: string; end?: Act; big?: true; items: (Outing & { /** how long */ time: string; /** when, and how far up */ detail: string })[] }
  /** The one thing that's next, drawn. `over` says when, where it isn't today. */
  | { k: 'next'; over?: string; title: string; says?: string; time: string; href?: string; bits: Bits; acts?: Act[] }
  /** How fit they are against how tired: `a` and `b`, a day to a place, 0 to 1. `at` is where they are between fresh and too much. */
  | { k: 'balance'; title: string; about: string; a: { value: string; label: string }; b: { value: string; label: string }; days: { label: string; value: string; a: number; b: number }[]; ends: [string, string]; at: number; marks: [string, string, string]; href: string }
  /** Their week, each day as the shape of what's on it. */
  | { k: 'seven'; title: string; end?: string; href: string; days: { short: string; name: string; says: string; href: string; bits: Bits; is: 'done' | 'missed' | 'ahead' | 'none'; today?: true }[] }
  /** How their body is, each beside what's usual for them: `low` to `high`, and `at`, 0 to 1 along it. */
  | { k: 'vitals'; title: string; end: string; items: { id: string; name: string; glyph: string; value: string; unit?: string; says: string; href: string; at?: number; low?: number; high?: number; off?: true }[] }
  | { k: 'doors'; title: string; items: Door[] }
);
export const FRONT_KINDS: readonly FrontParts['k'][] = ['land', 'outs', 'next', 'balance', 'seven', 'vitals', 'doors'];
