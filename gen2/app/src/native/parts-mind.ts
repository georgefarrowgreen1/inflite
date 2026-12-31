// The page Ask makes to answer something: one part that's the whole of it, as recording a ride is (`can.native` 11). ios/Native/Mind draws it.
import type { Act, Face } from './paper.ts';

/** What sort of thing a line's about, which is its colour: sun (theirs, amber), rain (weather, blue), go (training, green), calm (the diary, lilac), heart (rose). */
export type Tone = 'sun' | 'rain' | 'go' | 'calm' | 'heart';
/** Something it found, and where: a quote is in the words it was written in. */
export interface Find { id: string; glyph: string; tone: Tone; title: string; detail?: string; /** `detail` is what somebody wrote, as they wrote it */ quote?: true; href?: string; /** still being worked out */ going?: true }
/** Somewhere on the day's arc. `new`: where it would go, lit. `was`: where it is now, as a ring. `found`: just looked up, lit with its time over it. */
export interface Pin { id: string; at: number; time: string; glyph: string; face?: Face; is?: 'new' | 'was' | 'found' }
export type MindPicture =
  /** A day, by the sun. Hours after midnight. `wet`: when it rains, drawn along it. */
  | { p: 'day'; pins: Pin[]; wet?: [from: number, to: number][]; wetSaid?: string; up: number; down: number; says: string }
  /** How fit they'd be, 0 to 1, evenly spaced: `was` is as it stood, dotted. `now`, `dip` and `flag` are places along it: how far, 0 to 1, or which of `points`, where any of them is past 1. */
  | { p: 'line'; points: number[]; was?: number[]; now?: number; dip?: [number, number]; flag?: { at: number; label: string }; says: string }
  /** Weeks or days as bars. `ink` 1 to 7 as Fitness's zones, or a phase: `base`, `build`, `race`, `taper`, `easier`. `missed`: dotted. */
  | { p: 'bars'; items: { part: number; ink: number | 'base' | 'build' | 'race' | 'taper' | 'easier' | 'rest'; missed?: true; label?: string }[]; flag?: true; says: string }
  /** A climb, 0 to 1 high and evenly spaced, with the hard parts of it named. */
  | { p: 'climb'; heights: number[]; marks: { from: number; to: number; label: string; hard: 1 | 2 }[]; says: string }
  /** A ride as it went: the work as bars and their heart as a line over them, both 0 to 1 and evenly spaced; null where there's none. */
  | { p: 'effort'; bars: (number | null)[]; heart: (number | null)[]; marks: { at: number; label: string }[]; says: string }
  /** Two days the other way round. */
  | { p: 'swap'; a: Side; b: Side; says: string }
  /** Ways on a map, each its own colour (1 to 7), encoded with five places. */
  | { p: 'ways'; lines: { line: string; ink: number }[]; at?: [number, number]; says: string }
  /** What they took a picture of. */
  | { p: 'photo'; pic: string; says: string };
export interface Side { day: string; glyph: string; title: string; detail?: string; on?: true }
export type Block = { id: string } & (
  | { b: 'finds'; items: Find[] }
  /** The day itself. `new`: it's lit, as it'd be if this is kept. `off`: it'd go. */
  | { b: 'rows'; items: { id: string; time: string; title: string; detail?: string; glyph?: string; face?: Face; new?: true; off?: true; href?: string }[] }
  /** What the colours in the picture are, or a trip's days. `ink` as the picture's. */
  | { b: 'keys'; items: { ink: number | 'base' | 'build' | 'race' | 'taper'; day?: string; name: string; end?: string }[] }
  /** A session's parts: `wide` 0 to 1 of it, `high` 0 to 1, `zone` 1 to 7. */
  | { b: 'blocks'; items: { wide: number; high: number; zone: number }[]; says: string }
  | { b: 'figures'; items: { value: string; label: string }[] }
  /** Its own words. `large`: a question or a heading. */
  | { b: 'words'; text: string; large?: true; quiet?: true }
  | { b: 'list'; title?: string; items: string[]; numbered?: true; /** to be ticked off */ ticks?: true }
  | { b: 'table'; title?: string; heads: string[]; rows: string[][] }
  /** What it read, as it was written, and the lines the answer's from lit. */
  | { b: 'source'; who: string; face?: Face; glyph?: string; when?: string; href?: string; lines: { text: string; lit?: true }[] }
  /** A message that'd be sent. The pen opens it to be changed: `{id: draft.id, value: the new words}`. */
  | { b: 'draft'; to: string; face?: Face; /** what a letter's called, which goes with it */ subject?: string; text: string; via: 'mail' | 'chat' }
  /** Something it's written: a note, a letter, a poem. The pen changes it, as a draft's does. */
  | { b: 'wrote'; title?: string; text: string }
  /** A line of its own among the words, as under a photo of a race: how fit they'd be, 0 to 1 and evenly spaced, with a mark on the day. `at` as a picture's `line` has it. */
  | { b: 'line'; points: number[]; flag?: { at: number; label: string }; says: string }
  | { b: 'chips'; items: Act[] });
/** What's at the foot, where the menu is on other pages. The orb's always at its end, and holding it is talking. */
export interface Pill {
  /** what it's doing, or something they might say next, which pressing says */ words?: string; /** `words` is to be pressed: its id */ press?: string; busy?: true;
  /** the gold one, and the one that puts it all back */ keep?: { id: string; label: string }; drop?: string;
  /** what's typed is told by this id. Without one there's nowhere to type */ field?: string;
}
export interface MindShown {
  state: 'ready' | 'look' | 'made' | 'done'; /** what they said, small, over the answer */ asked?: string; title?: string; says?: string; figure?: string;
  /** its words are still being written */ writing?: true; picture?: MindPicture; blocks: Block[]; pill: Pill; /** what they could ask, when nothing has been */ openers?: Act[]; /** it's offering this itself, and wasn't asked */ first?: true; /** the way back to it, once it's kept */ undo?: string;
}
export type MindParts = { k: 'mind' } & MindShown;
