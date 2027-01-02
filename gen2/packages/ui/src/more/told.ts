// What something over the whole screen, in a frame of its own or only ever shown is of, for the iPhone app, which draws it itself: none of these can be read off the page as its words and rows are. Whatever draws one says so here, and only
// app/src/native/whole.ts asks. Nothing on the page changes by it.
import type { MenuItem } from '../patterns.tsx';
import type { MapLine, MapPoint } from '../map/map.tsx';
import type { Kept, ViewItem } from './view.tsx';

export type Told =
  /** pictures and films, one at a time. `once`: seen, and then gone */
  | { is: 'view'; items: ViewItem[]; at: number; onAt(i: number): void; onClose(): void; onRetry(): void; actions: MenuItem[]; once?: boolean }
  /** a map, with a line on it and what was so at each place along that */
  | { is: 'map'; title: string; onClose(): void; of: MapOf }
  /** somebody's letter, in its frame */
  | { is: 'letter'; html: string; images: boolean; label: string }
  /** the part of a picture to keep */
  | { is: 'crop'; src: string; label: string; onChange(to: Kept): void }
  | { is: 'code'; value: string; label: string };
export interface MapOf { label: string; lines: MapLine[]; points?: MapPoint[]; /** what the colours mean */ key?: { level: number; name: string }[]; /** what they were doing at a point of the first line, by its index: the largest thing, then the rest */ stop?(i: number): { title: string; text?: string } | null }
const all = new WeakMap<Element, Told>();
/** As it's drawn: the last that was said is how it is. */
export const tellOf = (e: Element | null | undefined, what: Told): void => { if (e) all.set(e, what); };
export const toldOf = (e: Element): Told | undefined => all.get(e);
