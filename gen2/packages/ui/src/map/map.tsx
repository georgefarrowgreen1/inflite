// A map: lines and points over the land, a picture until it's opened. It's a module of its own that ../index.ts never exports, because
// what draws it is large: import type { MapProps } from '@inflite/ui/map/map.tsx', and import() the rest. What goes round one is ../more/map.tsx.
import type { ComponentChildren } from 'preact';
import type { GlyphName } from '../glyphs.tsx';

export type At = [lat: number, lon: number];
/** What a line is of. Kinds of ground differ by their dashes as well; `effort1` to `effort7` are how hard, easy first. */
export type Tone = 'way' | 'other' | 'done' | 'ridden' | 'paved' | 'gravel' | 'rough' | 'unknown' | 'busy' | 'effort1' | 'effort2' | 'effort3' | 'effort4' | 'effort5' | 'effort6' | 'effort7';
export interface MapLine { id: string; line: At[]; tone?: Tone; /** pieces of it in other tones, by index in `line` */ pieces?: { from: number; to: number; tone: Tone }[]; dotted?: boolean; /** can be picked, or held to drag */ hold?: boolean }
export interface MapPoint { id: string; at: At; kind: 'start' | 'end' | 'number' | 'stop' | 'place' | 'photo' | 'person'; n?: number; glyph?: GlyphName; label: string; picked?: boolean; moves?: boolean; wrong?: boolean }
export interface MapProps {
  /** what it's a map of, for someone who can't see it */ label: string;
  lines?: MapLine[]; /** real buttons, in order, up to 60 */ points?: MapPoint[]; /** small dots, any number, with no words on them */ dots?: { id: string; at: At; tone: Tone }[];
  /** `fit` shows everything; a new `key` fits again */ view: { is: 'fit'; key?: string } | { is: 'at'; at: At; zoom: number } | { is: 'follow'; zoom?: number; turn?: boolean };
  /** where someone is: the map never asks */ me?: { at: At; near: number; course?: number }; /** a spot along something, moved by a chart */ cursor?: At;
  /** `still`: a picture until it's opened. `open`: moved and zoomed */ use: 'still' | 'open'; onOpen?: () => void;
  /** (`onMove`, and `onHold` with `done`, come once, when it's let go of) */
  onTap?: (at: At) => void; onPoint?: (id: string) => void; onMove?: (id: string, to: At) => void; onHold?: (line: string, index: number, to: At, done: boolean) => void; onHover?: (line: string, index: number | null) => void;
  /** the part hidden by a panel, so that `fit` fits what's left */ under?: { bottom?: number; left?: number };
  size: 'row' | 'card' | 'fill'; actions?: ComponentChildren; credit?: string;
  /** what's shown when there can't be a map */ instead: ComponentChildren;
}
/** It can't draw one yet, so it's what's shown instead. */
export const LandMap = ({ instead }: MapProps) => <>{instead}</>;
